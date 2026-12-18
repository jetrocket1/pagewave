"""Crash-safe Pagewave receipts. Never persist credentials, grab URLs or approval choices."""
from contextlib import closing, contextmanager
from datetime import date
import hashlib
import json
from pathlib import Path
import sqlite3
import time

RELEASED = ("cancelled", "failed", "rejected", "blocked", "changed")
MESSAGES = {
    "sending": "Approval recorded. Awaiting a transfer ID.",
    "queued": "Accepted by Wizarrd. Waiting for the download client.",
    "downloading": "Downloading", "arrived": "Files received. Verification pending.",
    "verified": "Verified. Review the import in Activity.",
    "review": "Check the edition and verification warnings in Activity.",
    "importing": "Import approved. Checking the destination.",
    "imported": "Files imported. Waiting for Audiobookshelf.",
    "indexed": "Audiobookshelf item linked. Refresh your library.",
    "cancelled": "Cancelled. Partial files may still use space.",
    "uncertain": "Confirmation lost. Checking for a matching record. Do not resubmit.",
    "blocked": "Approval blocked before transfer.", "changed": "Selection changed. Search again.",
    "failed": "Transfer failed. Check the client and source before retrying.",
    "rejected": "Rejected during verification. Review the edition.",
    "stalled": "Waiting for peers. Review alternative recordings before cancelling.",
    "paused": "Paused in the download client.", "problem": "Check the client and storage.",
    "checking": "The download client is checking files.",
}
def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


class Ledger:
    def __init__(self, root):
        self.root = Path(root)
        self.root.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.path = self.root / "activity.sqlite3"
        with self.write() as c:
            c.executescript("""
                CREATE TABLE IF NOT EXISTS jobs(
                  ticket TEXT PRIMARY KEY, owner TEXT, book INTEGER, asin TEXT, title TEXT, release TEXT,
                  edition TEXT, recording TEXT, transfer INTEGER, floor INTEGER, state TEXT, updated INTEGER,
                  created INTEGER, claim INTEGER DEFAULT 1, scan INTEGER DEFAULT 0);
                CREATE UNIQUE INDEX IF NOT EXISTS active_book ON jobs(edition) WHERE claim=1;
                CREATE UNIQUE INDEX IF NOT EXISTS active_release ON jobs(recording) WHERE claim=1;
                CREATE TABLE IF NOT EXISTS events(
                  id INTEGER PRIMARY KEY, ticket TEXT, state TEXT, at INTEGER, message TEXT);
                CREATE INDEX IF NOT EXISTS timeline ON events(ticket,id);
                CREATE TABLE IF NOT EXISTS searches(
                  ticket TEXT PRIMARY KEY, owner TEXT, payload TEXT, state TEXT, updated INTEGER, attempts INTEGER);
                CREATE TABLE IF NOT EXISTS reviews(
                  ticket TEXT PRIMARY KEY, owner TEXT, book INTEGER, transfer INTEGER, state TEXT, updated INTEGER);
            """)

    @contextmanager
    def write(self):
        with closing(sqlite3.connect(self.path, timeout=3)) as c:
            c.row_factory = sqlite3.Row
            with c:
                c.execute("BEGIN IMMEDIATE")
                yield c

    @staticmethod
    def event(c, ticket, state, message=""):
        now = int(time.time())
        row = c.execute("SELECT state FROM jobs WHERE ticket=?", (ticket,)).fetchone()
        if not row or row[0] == state:
            return
        c.execute("UPDATE jobs SET state=?,updated=?,claim=? WHERE ticket=?",
                  (state, now, state not in RELEASED, ticket))
        c.execute("INSERT INTO events(ticket,state,at,message) VALUES(?,?,?,?)",
                  (ticket, state, now, message or MESSAGES.get(state, "Check Activity.")))

    def reserve(self, ticket, user, book, hit, floor):
        now = int(time.time())
        edition = book.get("asin") or "book-" + str(book["id"])
        try:
            with self.write() as c:
                c.execute("""INSERT INTO jobs(ticket,owner,book,asin,title,release,edition,recording,
                             floor,state,created,updated) VALUES(?,?,?,?,?,?,?,?,?,'',?,?)""",
                          (ticket,str(user),book["id"],book.get("asin") or "",book["title"][:250],
                           hit["title"][:300],edition,digest(hit["guid"]),floor,now,now))
                self.event(c,ticket,"sending")
            return True
        except sqlite3.IntegrityError:
            return False

    def change(self, ticket, state, message="", transfer=None):
        with self.write() as c:
            if transfer:
                c.execute("UPDATE jobs SET transfer=? WHERE ticket=?", (transfer,ticket))
            self.event(c,ticket,state,message)

    def review(self, ticket, user, book, transfer, state, message=""):
        with self.write() as c:
            c.execute("INSERT OR REPLACE INTO reviews VALUES (?,?,?,?,?,?)",
                      (ticket,str(user),book,transfer,state,int(time.time())))
            row=c.execute("SELECT ticket FROM jobs WHERE transfer=? AND owner=? AND claim=1",
                          (transfer,str(user))).fetchone()
            if row:
                self.event(c,row[0],"review" if state in ("changed","blocked") else state,message)

    def receipt(self, ticket, user, book, review=False):
        table="reviews" if review else "jobs"
        with self.write() as c:
            r=c.execute("SELECT state FROM "+table+" WHERE ticket=? AND owner=? AND book=?",
                        (ticket,str(user),book)).fetchone()
        if not r:
            return
        state=r[0]
        if state in ("importing","sending"):
            state="uncertain"
        if not review and state in ("arrived","verified","downloading","review","indexed","imported","importing","paused","checking","stalled"):
            state="queued"
        return dict(state=state,message=MESSAGES.get(state,"Check Activity."))

    def search(self, ticket, job, state="searching"):
        # Re-run only read requests. Cached choices never survive a service restart.
        payload={k:job[k] for k in ("book","query","identity") if k in job}
        if job.get("single"):
            payload["single"]={k:job["single"].get(k) for k in
                ("lang","asin","title","subtitle","author","narrator","release_date","runtime_min","sequence","series_all","series")}
        with self.write() as c:
            c.execute("INSERT OR REPLACE INTO searches VALUES(?,?,?,?,?,?)",
                      (ticket,str(job["user"]),json.dumps(payload),state,int(time.time()),job.get("attempts",0)))

    def complete(self, ticket, state):
        with self.write() as c:
            c.execute("UPDATE searches SET state=?,updated=? WHERE ticket=?",(state,int(time.time()),ticket))

    def searches(self, user=None):
        with self.write() as c:
            rows=c.execute("""SELECT * FROM searches WHERE updated>? AND (? IS NULL OR owner=?)
                AND state IN ('ready','catalogue','searching','failed','timeout','waiting')
                ORDER BY updated DESC,rowid DESC LIMIT 100""",(int(time.time())-86400,user,str(user))).fetchall()
        return [dict(r, payload=json.loads(r["payload"])) for r in rows]

    def history(self, user):
        with self.write() as c:
            out=[]
            for r in c.execute("SELECT * FROM jobs WHERE owner=? ORDER BY updated DESC,rowid DESC LIMIT 60",(str(user),)):
                events=[dict(e) for e in c.execute("""SELECT at,message FROM events
                    WHERE ticket=? ORDER BY id DESC LIMIT 20""",(r["ticket"],))]
                out.append(dict(title=r["title"],release=r["release"],reference=r["ticket"][:10],
                                state=r["state"],events=events))
            for r in c.execute("""SELECT * FROM reviews WHERE owner=? AND NOT EXISTS
                (SELECT 1 FROM jobs j WHERE j.transfer=reviews.transfer AND j.owner=reviews.owner)
                ORDER BY updated DESC LIMIT 20""",(str(user),)):
                out.append(dict(title="Import · book "+str(r["book"]),reference=r["ticket"][:10],
                                state=r["state"],events=[dict(at=r["updated"],message=MESSAGES.get(r["state"],"Check import."))]))
            return sorted(out,key=lambda r:r["events"][0]["at"],reverse=True)

    def reconcile(self, source, live=None):
        # Exact download ID first. After a lost response, require a new, unique
        # manual transfer for this edition AND the selected release.
        with self.write() as c:
            for r in c.execute("SELECT * FROM jobs WHERE claim=1 AND state!='indexed'").fetchall():
                matches=source.execute("""SELECT d.id,d.state,b.owned,b.abs_item_id,d.marker,d.guid
                    FROM download d JOIN book b ON b.id=d.book_id WHERE d.auto=0 AND
                    ((? IS NOT NULL AND d.id=?) OR (? IS NULL AND d.id>? AND d.release_title=?
                      AND ((?!=0 AND b.id=?) OR (?=0 AND b.asin=?))))""",
                    (r["transfer"],r["transfer"],r["transfer"],r["floor"],r["release"],
                     r["book"],r["book"],r["book"],r["asin"])).fetchall()
                if len(matches)!=1:
                    if r["state"]=="sending" and time.time()-r["created"]>120:
                        self.event(c,r["ticket"],"uncertain")
                    continue
                did,state,owned,item,marker,guid=matches[0]
                if digest(guid or "")!=r["recording"]:
                    continue
                if not r["transfer"]:
                    c.execute("UPDATE jobs SET transfer=? WHERE ticket=?",(did,r["ticket"]))
                if state in ("imported","done") and owned and item:
                    state="indexed"
                if state in ("queued","downloading"):
                    if live and marker in live:
                        state=live[marker]
                    elif r["state"] in ("paused","stalled","checking","problem"):
                        continue
                if r["state"] in ("importing","uncertain") and c.execute(
                        "SELECT 1 FROM reviews WHERE transfer=? AND state IN ('uncertain','importing')",(did,)).fetchone() and state in ("verified","review"):
                    continue
                if state in MESSAGES:
                    self.event(c,r["ticket"],state)
            for r in c.execute("SELECT ticket,transfer FROM reviews WHERE state IN ('importing','uncertain')").fetchall():
                match=source.execute("SELECT state FROM download WHERE id=?",(r[1],)).fetchone()
                if match and match[0] in ("imported","done"):
                    c.execute("UPDATE reviews SET state='imported', updated=? WHERE ticket=?",(int(time.time()),r[0]))

    def backup(self, keep=7):
        today=date.today().isoformat()
        final=self.root/("backup-"+today+".sqlite3")
        if final.exists():
            with closing(sqlite3.connect(final)) as saved:
                if saved.execute("PRAGMA quick_check").fetchone()[0]!="ok":
                    raise IOError("Backup integrity check failed")
            return final
        temp=final.with_suffix(".tmp")
        with self.write() as c:
            c.execute("DELETE FROM searches WHERE updated<?",(int(time.time())-86400,))
        with closing(sqlite3.connect(self.path)) as src, closing(sqlite3.connect(temp)) as dst:
            src.backup(dst)
            if dst.execute("PRAGMA integrity_check").fetchone()[0]!="ok":
                raise IOError("Backup verification failed")
        temp.replace(final)
        for old in sorted(self.root.glob("backup-????-??-??.sqlite3"))[:-keep]:
            old.unlink()
        return final

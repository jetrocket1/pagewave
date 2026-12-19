"""Invite-only Companion. Persist membership and social data separately from login secrets."""
import math
import hashlib
import re
import secrets
import sqlite3
import time
import sys
from contextlib import closing
from datetime import datetime, timezone

TAG = "Pagewave Friends"


class Denied(Exception):
    pass


def require(condition):
    if not condition:
        raise Denied()


def restricted(me):
    p = me.get("permissions") or {}
    return (me.get("type") == "user" and me.get("isActive") is True and not me.get("isLocked")
            and me.get("itemTagsSelected") == [TAG]
            and all(p.get(k) is False for k in ("accessAllTags", "selectedTagsNotAccessible",
                                                "download", "update", "delete", "upload", "createEreader")))


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def field(data, key, limit=120):
    value = data.get(key)
    require(isinstance(value, str) and 0 < len(value.strip()) <= limit and "\0" not in value)
    return value.strip()


def flag(data, key):
    require(type(data.get(key)) is bool)
    return int(data[key])


def profile_id(key):
    return digest("member:" + key)[:24]


def position(row, alias):
    allowed = ("currentTime","isFinished","lastUpdate","finishedAt","progress","duration")
    return dict({k:row[k] for k in allowed if k in row}, libraryItemId=alias)


def progress_update(data, before, duration):
    if set(data)=={"revision","finishedAt"}:
        stamp = data["finishedAt"]
        require(type(stamp) is int and 0<stamp<253402300800000 and before["done"])
        require(stamp%86400000==43200000 and stamp<=(time.time()+38*3600)*1000)
        return dict(finishedAt=stamp)
    require(set(data)=={"duration","currentTime","progress","isFinished","revision"})
    at, done = data["currentTime"],data["isFinished"]
    require(type(at) in (int,float) and math.isfinite(at) and 0<=at<=duration+2 and type(done) is bool)
    at = duration if done else min(at,duration)
    return dict(duration=duration,currentTime=at,progress=at/duration,isFinished=done)


def title_data(book, files=None):
    # Never include ABS paths, upstream IDs, tokens, unshared siblings or other users.
    series = book["series"]
    volume = book.get("volume")
    meta = dict(title=book["title"],authorName=book["author"],narratorName=book["narrator"],
                seriesName=series+(" #%g"%volume if volume is not None else ""),
                series=[dict(name=series,sequence=volume)] if series else [])
    media = dict(metadata=meta,duration=book["duration"])
    if files:
        media["chapters"] = [dict(title=c["title"],start=c["at"]) for c in book["chapters"]]
        media["audioFiles"] = []
        for i,(_, name) in enumerate(files):
            ext = name.rpartition(".")[2]
            if ext not in ("mp3","m4b","m4a","mp4","opus","flac","ogg","oga","wav","aac"):
                ext = "mp4"
            media["audioFiles"].append(dict(index=i,ino=str(i),duration=book["tracks"][i],
                                           filename=f"Track {i+1}.{ext}"))
    return dict(id=book["id"],media=media)


class Circle:
    def __init__(self, directory, host, bridge):
        require(re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", host))
        self.host, self.bridge = host, bridge
        self.root = directory.parent / ("statistics-" + directory.name)
        self.root.mkdir(mode=0o700, exist_ok=True)
        require(not self.root.is_symlink() and (sys.platform == "win32" or not self.root.stat().st_mode & 0o077))
        with closing(self.connect()) as db, db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS members (
                    id TEXT PRIMARY KEY, name TEXT UNIQUE, state TEXT, token TEXT, expires INTEGER,
                    requests INTEGER, social INTEGER, generation TEXT);
                CREATE TABLE IF NOT EXISTS shelves (owner TEXT, book TEXT, label TEXT, PRIMARY KEY(owner,book,label));
                CREATE TABLE IF NOT EXISTS requests (id INTEGER PRIMARY KEY, owner TEXT, title TEXT, author TEXT,
                    state TEXT, created INTEGER);
                CREATE TABLE IF NOT EXISTS clubs (id INTEGER PRIMARY KEY, title TEXT, book TEXT);
                CREATE TABLE IF NOT EXISTS seats (club INTEGER, member TEXT, PRIMARY KEY(club,member));
                CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY, owner TEXT, book TEXT, kind TEXT,
                    message TEXT, club INTEGER, gate INTEGER, created INTEGER);
                CREATE TABLE IF NOT EXISTS challenges (month TEXT PRIMARY KEY, minutes INTEGER);
                CREATE TABLE IF NOT EXISTS entrants (month TEXT, owner TEXT, PRIMARY KEY(month,owner));
                CREATE TABLE IF NOT EXISTS searches (owner TEXT, stamp INTEGER);
            """)

    def connect(self):
        db = sqlite3.connect(self.root / "circle.sqlite3", timeout=4)
        db.row_factory = sqlite3.Row
        return db

    def candidate(self, name, token, activate=None):
        """Check the invitation before touching ABS, then bind to the authenticated ID atomically."""
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT * FROM members WHERE name=?", (name,)).fetchone()
            require(row and row["id"] != self.bridge.owner)
            if row["state"] == "invited":
                require(row["expires"] > time.time() and secrets.compare_digest(row["token"], digest(token)))
            else:
                require(row["state"] == "active" and not token)
            if activate is not None:
                require(restricted(activate) and activate["id"] == row["id"] and activate["username"] == name)
                db.execute("UPDATE members SET state='active',token=NULL,expires=0 WHERE id=?", (row["id"],))
            return row["generation"]

    def member(self, user, db=None):
        if db is None:
            with closing(self.connect()) as conn:
                return self.member(user, conn)
        row = db.execute("SELECT * FROM members WHERE id=? AND name=? AND state='active' AND generation=?",
                         (user.user, user.name, user.generation)).fetchone()
        require(row and row["id"] != self.bridge.owner)
        return row

    def people(self, db):
        people = {self.bridge.owner: "Host"}
        people.update({r["id"]: r["name"] for r in db.execute(
            "SELECT id,name FROM members WHERE state='active' AND social=1")})
        return people

    def search(self, user, msg):
        query = field(msg, "query")
        require(len(query) >= 2)
        with closing(self.connect()) as db, db:
            db.execute("DELETE FROM searches WHERE stamp<?", (time.time() - 600,))
            require(self.member(user, db)["requests"])
            require(db.execute("SELECT count(*) FROM searches WHERE owner=?", (user.user,)).fetchone()[0] < 10)
            db.execute("INSERT INTO searches VALUES (?,?)", (user.user, int(time.time())))
        result = self.bridge.run(user, dict(action="catalogue", query=query))
        ticket = result.get("ticket")
        for _ in range(12):
            if result.get("state") != "searching":
                break
            time.sleep(1)
            result = self.bridge.run(user, dict(action="singleStatus", ticket=ticket))
        require(result.get("state") == "catalogue" and self.member(user)["requests"])
        return dict(results=[{k: str(r.get(k) or "")[:120] for k in ("title", "author", "narrator")}
                             for r in result.get("rows", [])[:25]])

    def create(self, user, msg, read):
        require(self.bridge.allows(user))
        name = field(msg,"name",32)
        require(re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]{2,31}",name))
        flag(msg,"social")
        flag(msg,"requests")
        users = user.get("api/users")["users"]
        require(not any(r["username"].casefold()==name.casefold() for r in users))
        password = secrets.token_urlsafe(18)
        flags = dict.fromkeys(("download","upload","update","delete","createEreader","accessAllTags",
                               "selectedTagsNotAccessible","accessExplicitContent"),False)
        new = dict(username=name,password=password,type="user",isActive=True,
                   permissions=flags,itemTagsSelected=[TAG])
        created = read(user.request("api/users","POST",new))["user"]
        require(restricted(created) and created["username"]==name and created["id"]!=user.user)
        return {**self.issue(created,msg), "password":password, "name":name}

    def issue(self, account, msg):
        target, name = account["id"],account["username"]
        token = secrets.token_urlsafe(32)
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            require(not db.execute("SELECT 1 FROM members WHERE (id=? AND state='active') OR (name=? AND id<>?)",
                                   (target,name,target)).fetchone())
            db.execute("INSERT OR REPLACE INTO members VALUES (?,?, 'invited',?,?,?,?,?)",
                       (target,name,digest(token),int(time.time())+86400,flag(msg,"requests"),
                        flag(msg,"social"),secrets.token_hex(16)))
        return dict(link="https://" + self.host + "/#invite=" + token)

    def handle(self, user, msg, admin, me):
        action = field(msg, "action", 24)
        uid = user.user
        require(admin == self.bridge.allows(user))
        if action == "search":
            require(not admin)
            return self.search(user, msg)
        if action == "accounts":
            require(admin)
            return dict(accounts=[u["username"] for u in user.get("api/users")["users"]
                                  if restricted(u) and u["id"] != uid])
        if action == "invite":
            require(admin)
            name = field(msg, "name", 100)
            match = [u for u in user.get("api/users")["users"] if u["username"] == name and restricted(u)]
            require(len(match) == 1 and match[0]["id"] != uid)
            return self.issue(match[0],msg)
        # Only current tagged titles can appear in shared views, including old reviews.
        books = {key: book for key, book in user.library_items().values() if key in user.shared}
        ids = {b["id"]: k for k,b in books.items()}
        refs = {k: b["id"] for k,b in books.items()}
        book = ids.get(msg.get("book"))
        now = int(time.time())
        month = datetime.now(timezone.utc).strftime("%Y-%m")
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            member = self.member(user, db) if not admin else {"social":1, "requests":1}
            social = bool(member["social"])
            if action in ("revoke","permissions"):
                require(admin)
                target = field(msg, "name")
                if action == "revoke":
                    db.execute("UPDATE members SET state='revoked',token=NULL,generation='' WHERE name=?", (target,))
                else:
                    db.execute("UPDATE members SET requests=?,social=? WHERE name=?",
                               (flag(msg,"requests"),flag(msg,"social"),target))
            elif action == "shelf":
                require(book)
                data = (uid, book, field(msg, "label", 40))
                if flag(msg, "remove"):
                    db.execute("DELETE FROM shelves WHERE owner=? AND book=? AND label=?", data)
                else:
                    db.execute("INSERT OR IGNORE INTO shelves VALUES (?,?,?)", data)
            elif action == "request":
                require(not admin and member["requests"])
                title, author = field(msg,"title"), field(msg,"author")
                require(db.execute("SELECT count(*) FROM requests WHERE owner=? AND created>?",
                                   (uid,now-86400)).fetchone()[0] < 20)
                if not db.execute("SELECT 1 FROM requests WHERE owner=? AND title=? AND author=? AND state='Pending'",
                                  (uid,title,author)).fetchone():
                    db.execute("INSERT INTO requests VALUES (NULL,?,?,?,'Pending',?)",(uid,title,author,now))
            elif action == "decide":
                require(admin and msg["state"] in ("Approved","Declined","Available"))
                db.execute("UPDATE requests SET state=? WHERE id=?", (msg["state"],msg["id"]))
            elif action == "club":
                require(admin and book)
                members = [k for k in self.people(db) if profile_id(k) in msg["members"] and k != uid]
                require(members)
                cid = db.execute("INSERT INTO clubs VALUES (NULL,?,?)",(field(msg,"title",60),book)).lastrowid
                db.executemany("INSERT INTO seats VALUES (?,?)", [(cid,k) for k in [uid]+members])
            elif action == "post":
                kind = field(msg,"kind")
                require(social and book and kind in ("Review","Recommendation","Update","Discussion"))
                gate, cid = 0, None
                if kind == "Discussion":
                    cid, gate = msg["club"], msg["gate"]
                    require(type(gate) is int and 0 <= gate <= 100)
                    require(db.execute("""SELECT 1 FROM clubs JOIN seats ON clubs.id=seats.club
                        WHERE seats.member=? AND clubs.id=? AND book=?""", (uid,cid,book)).fetchone())
                require(db.execute("SELECT count(*) FROM posts WHERE owner=? AND created>?",
                                   (uid,now-3600)).fetchone()[0] < 40)
                db.execute("INSERT INTO posts VALUES (NULL,?,?,?,?,?,?,?)",
                           (uid,book,kind,field(msg,"message",600),cid,gate,now))
            elif action == "remove":
                db.execute("DELETE FROM posts WHERE id=? AND (owner=? OR ?)",(msg["id"],uid,admin))
            elif action == "goal":
                require(admin and type(msg["minutes"]) is int and 1 <= msg["minutes"] <= 44640)
                db.execute("INSERT OR REPLACE INTO challenges VALUES (?,?)",(month,msg["minutes"]))
            elif action == "join":
                require(social)
                if flag(msg,"join"):
                    db.execute("INSERT OR IGNORE INTO entrants VALUES (?,?)",(month,uid))
                else:
                    db.execute("DELETE FROM entrants WHERE month=? AND owner=?",(month,uid))
            else:
                require(action == "view")
            return self.view(db, uid, admin, member, refs, books, month, me.get("mediaProgress", []))

    def view(self, db, uid, admin, member, refs, books, month, progress):
        result = dict(admin=admin, host=self.host, social=bool(member["social"]), requests=bool(member["requests"]),
                      books=list(books.values()), shelves=[], queue=[])
        if admin:
            result["members"] = [dict(r) for r in db.execute(
                "SELECT name,state,expires,requests,social FROM members ORDER BY name")]
        for row in db.execute("SELECT book,label FROM shelves WHERE owner=? ORDER BY label", (uid,)):
            if row["book"] in refs:
                result["shelves"].append(dict(label=row["label"], book=refs[row["book"]]))
        for r in db.execute("""SELECT requests.id,title,author,requests.state,name FROM requests
                JOIN members ON requests.owner=members.id WHERE requests.owner=? OR ? ORDER BY requests.id DESC LIMIT 200""",
                            (uid,admin)):
            result["queue"].append(dict(r))
        if not member["social"]:
            return result
        people = self.people(db)
        if admin:
            result["people"] = [dict(id=profile_id(k),name=v) for k,v in people.items() if k!=uid]
        levels = {}
        for row in progress:
            key = row.get("libraryItemId")
            if key in books and not row.get("episodeId"):
                levels[key] = 100 if row.get("isFinished") else min(99,int(
                    100 * float(row.get("currentTime") or 0)/books[key]["duration"]))
        clubs = {r["id"]: dict(id=r["id"],title=r["title"],book=refs[r["book"]],
                               level=levels.get(r["book"],0))
                 for r in db.execute("SELECT * FROM clubs JOIN seats ON clubs.id=seats.club WHERE member=?", (uid,))
                 if r["book"] in refs}
        result.update(clubs=list(clubs.values()),posts=[],month=month)
        for r in db.execute("SELECT * FROM posts ORDER BY id DESC LIMIT 500"):
            if r["owner"] not in people or r["book"] not in refs:
                continue
            if r["club"] is not None and (r["club"] not in clubs or levels.get(r["book"],0)<r["gate"]):
                continue
            result["posts"].append(dict(id=r["id"], name=people[r["owner"]], book=refs[r["book"]],
                                        kind=r["kind"], club=r["club"], message=r["message"], gate=r["gate"],
                                        removable=admin or r["owner"]==uid))
        goal = db.execute("SELECT minutes FROM challenges WHERE month=?", (month,)).fetchone()
        entrants = [r[0] for r in db.execute("SELECT owner FROM entrants WHERE month=?", (month,)) if r[0] in people]
        result.update(goal=goal[0] if goal else 600, joined=uid in entrants, board=[])
        stats = self.root/"listening.sqlite3"
        if stats.exists() and entrants:
            with closing(sqlite3.connect(stats.resolve().as_uri()+"?mode=ro",uri=True)) as visits:
                for person in entrants:
                    minutes = visits.execute("""SELECT coalesce(sum(elapsed),0)/60000 FROM visits
                        JOIN preferences USING(owner) WHERE owner=? AND strftime('%Y-%m',start/1000,'unixepoch')=?""",
                                             (digest(person),month)).fetchone()[0]
                    result["board"].append(dict(name=people[person],minutes=minutes))
            result["board"].sort(key=lambda row:-row["minutes"])
        return result

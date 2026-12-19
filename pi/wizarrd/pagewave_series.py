"""Owner-only series suggestions. Catalogue work never queues recordings."""
from datetime import date
import json
import re
import secrets
import threading
import time

from . import abs as shelf, audible, config, db, library
from . import pagewave_health as health, pagewave_singles as singles

ID = re.compile("[A-Z0-9]{10}")
NUMBER = re.compile(r"[0-9]{1,4}(?:\.[0-9]{1,3})?")
gate = threading.Lock()
actions = threading.Lock()
enabled = lambda: (health.store.root / "series-enabled").is_file()


def owned():
    return {r["abs_item_id"]: dict(r) for r in db.conn().execute("""
        SELECT b.id,b.abs_item_id,b.title,b.author,b.asin,b.lang,b.edition_id,b.sequence,
               b.series_all,e.name,e.monitored,e.audible_asin
        FROM book b LEFT JOIN edition e ON e.id=b.edition_id
        WHERE b.owned=1 AND b.ignored IS NULL AND b.abs_item_id IS NOT NULL
          AND (b.edition_id IS NULL OR e.monitored=0)
        ORDER BY b.id DESC""") if r["abs_item_id"]}


def fingerprint(b):
    return [b[k] for k in ("id","title","author","asin","lang")]


def cache():
    with health.store.write() as c:
        c.execute("CREATE TABLE IF NOT EXISTS pw_series(anchor TEXT PRIMARY KEY, payload TEXT NOT NULL)")
        return {r[0]:json.loads(r[1]) for r in c.execute("SELECT anchor,payload FROM pw_series")}


def save(anchor, record):
    with health.store.write() as c:
        c.execute("INSERT OR REPLACE INTO pw_series VALUES(?,?)",(anchor,json.dumps(record)))


def memberships(book):
    try:
        rows=json.loads(book.get("series_all") or "[]")
    except (TypeError, ValueError):
        return []
    result=[]
    for row in rows if isinstance(rows,list) else []:
        if not isinstance(row,list) or len(row)!=3:
            continue
        sid,name,number=row
        if (isinstance(sid,str) and ID.fullmatch(sid) and isinstance(name,str)
                and 0<len(name.strip())<=160 and "#" not in name and name.isprintable()
                and NUMBER.fullmatch(str(number))):
            result.append((sid,name.strip(),str(number)))
    return result


def confirmed(b, match):
    return bool(ID.fullmatch(b.get("asin") or "") and match.get("asin")==b["asin"]
                and db.norm(b["title"])==db.norm(match.get("title") or "")
                and b.get("author") and db.norm(b["author"])==db.norm(match.get("author") or "")
                and match.get("language")==config.AUDIBLE_LANG[b["lang"]]
                and not library.is_bundle(match))


def inspect_book(b):
    lang=b["lang"]
    if ID.fullmatch(b.get("asin") or ""):
        matches=[audible.brief(p,lang) for p in audible.products(lang,[b["asin"]]) if p.get("asin")==b["asin"]]
        if len(matches)!=1:
            return []
        match=matches[0]
    else:
        if not b.get("author"):
            return []
        product=audible.lookup_book(lang,b["title"],b["author"])
        match=audible.brief(product,lang) if product else None
    if not match or not match.get("title") or not ID.fullmatch(match.get("asin") or "") or library.is_bundle(match):
        return []
    options=memberships(match)
    original=memberships(b)
    result=[]
    for sid,name,number in options[:5]:
        if b.get("name") and (db.series_key(b["name"])!=db.series_key(name)
                              or b.get("audible_asin") not in (None,"",sid)):
            continue
        if b.get("sequence") and db.parse_seq(str(b["sequence"]))!=db.parse_seq(number):
            continue
        _,children=audible.series_children(lang,sid)
        volumes={}
        for row in children:
            seq=str(row.get("sequence") or "")
            if (not NUMBER.fullmatch(seq) or row.get("language")!=config.AUDIBLE_LANG[lang]
                    or not ID.fullmatch(row.get("asin") or "") or not row.get("title")
                    or not row.get("author") or library.is_bundle(row)):
                continue
            preferred=volumes.get(db.parse_seq(seq))
            if not preferred or row["asin"]==match["asin"] or (
                    preferred["asin"]!=match["asin"] and (row.get("release_date") or "9999") <
                    (preferred.get("release_date") or "9999")):
                volumes[db.parse_seq(seq)]=dict(row,sequence=seq)
        anchor=volumes.get(db.parse_seq(number))
        if not anchor or anchor["asin"]!=match["asin"]:
            continue
        exact=(confirmed(b,match) and confirmed(b,anchor) and len(options)==1
               and len(json.loads(match["series_all"]))==1
               and (not b.get("series_all") or original==options))
        result.append(dict(ticket=secrets.token_hex(16),series=name,sid=sid,volume=number,
                           exact=exact,volumes=[volumes[k] for k in sorted(volumes)]))
    return result


def scan():
    # One bounded worker, no HTTP in Activity or a download approval.
    with gate:
        saved=cache()
        books=owned()
        for key,b in books.items():
            rec=saved.get(key,{})
            same=rec.get("identity")==fingerprint(b)
            if same and rec.get("next",0)>time.time():
                continue
            if b["edition_id"] and not rec and b["sequence"]:
                continue
            try:
                matches=inspect_book(b)
                new=dict(identity=fingerprint(b),matches=matches,next=time.time()+7*86400)
            except Exception:
                new=dict(rec if same else {},identity=fingerprint(b),next=time.time()+1800,failed=True)
            save(key,new)
            time.sleep(1)
        with health.store.write() as c:
            c.executemany("DELETE FROM pw_series WHERE anchor=?",[(k,) for k in saved.keys()-books.keys()])


def schedule():
    if enabled() and not gate.locked():
        threading.Thread(target=scan,name="pagewave-series",daemon=True).start()


def candidates():
    saved=cache()
    for key,b in owned().items():
        rec=saved.get(key,{})
        if rec.get("identity")!=fingerprint(b):
            continue
        for match in rec.get("matches",[]):
            if b.get("sequence") and db.parse_seq(str(b["sequence"]))!=db.parse_seq(match["volume"]):
                continue
            if b["edition_id"] and (db.series_key(b["name"])!=db.series_key(match["series"])
                                    or b["audible_asin"] not in (None,"",match["sid"])):
                continue
            yield b,match


def summary(b,m):
    return dict(anchor=b["abs_item_id"],title=b["title"],author=b["author"],series=m["series"],
                volume=m["volume"],ticket=m["ticket"],exact=m["exact"],
                linked=bool(b["edition_id"] and b["sequence"]))


def report():
    if not enabled():
        return []
    return [summary(b,m) for b,m in candidates()][:100]

def listing(b,m):
    known=db.conn().execute("""SELECT b.asin,b.owned,b.sequence,e.audible_asin FROM book b
        LEFT JOIN edition e ON b.edition_id=e.id WHERE b.owned=1 OR b.ignored IS NOT NULL
        OR EXISTS(SELECT 1 FROM download d WHERE d.book_id=b.id AND d.state IN
        ('queued','downloading','arrived','verified','review','imported'))""").fetchall()
    out=[]
    for row in m["volumes"]:
        seq=row["sequence"]
        present=[r for r in known if r["asin"]==row["asin"] or
                 (r["audible_asin"]==m["sid"] and r["sequence"] and db.parse_seq(r["sequence"])==db.parse_seq(seq))]
        if any(r["owned"] for r in present) or seq==m["volume"]:
            status="owned"
        elif present or singles.duplicate(row):
            status="listed"
        elif (row.get("release_date") or "")>date.today().isoformat():
            status="upcoming"
        else:
            status="missing"
        out.append(dict(title=row["title"],author=row["author"],series=m["series"],volume=seq,
                        date=row.get("release_date") or "",status=status))
    return out


def catalogue(user,b,m):
    from . import pagewave_approvals as api
    rows,choices=[],{}
    for info,book in zip(listing(b,m),m["volumes"]):
        if info["status"]=="missing":
            key=secrets.token_hex(16)
            choices[key]=book
            rows.append(dict(info,choice=key,status="available"))
    with api.LOCK:
        if len(api.JOBS)>=api.MAX_RESULTS:
            old=[k for k,j in api.JOBS.items() if j["state"] in ("changed","cancelled","failed","catalogue","timeout")]
            if not old:
                return dict(state="busy")
            del api.JOBS[old[0]]
        ticket=secrets.token_hex(16)
        api.JOBS[ticket]=dict(state="catalogue",book=0,user=user,query=m["series"],ticket=ticket,
                              choices=choices,rows=rows,until=time.monotonic()+api.TTL)
        return dict(state="catalogue",ticket=ticket,rows=rows)


def reserve(b,m):
    """Wizarrd otherwise treats the first owned volume as permission to monitor."""
    c=db.conn()
    c.execute("BEGIN IMMEDIATE")
    try:
        existing=shelf.find_edition(c,b["lang"],db.series_key(m["series"]))
        eid=shelf.get_edition(c,b["lang"],m["series"])
        ed=c.execute("""SELECT e.*,s.auto FROM edition e JOIN series s ON s.id=e.series_id
                        WHERE e.id=?""",(eid,)).fetchone()
        if ed["audible_asin"] not in (None,"",m["sid"]) or ed["name"].casefold()!=m["series"].casefold():
            raise ValueError()
        if not existing:
            c.execute("UPDATE edition SET monitored=0,audible_asin=? WHERE id=?",(m["sid"],eid))
            if c.execute("SELECT count(*) FROM edition WHERE series_id=?",(ed["series_id"],)).fetchone()[0]==1:
                c.execute("UPDATE series SET auto=0 WHERE id=?",(ed["series_id"],))
        elif ed["monitored"] is None and not c.execute(
                "SELECT 1 FROM book WHERE edition_id=? AND owned=1",(eid,)).fetchone():
            c.execute("UPDATE edition SET monitored=0 WHERE id=?",(eid,))
        c.commit()
        return eid
    except Exception:
        c.rollback()
        raise


def linked(b,m):
    from urllib.parse import quote
    with shelf._client() as client:
        response=client.get("/api/items/"+quote(b["abs_item_id"],safe=""),timeout=6)
        item=response.raise_for_status().json()
    md=item["media"]["metadata"]
    series=md.get("series") or []
    return (item["id"]==b["abs_item_id"] and md["title"]==b["title"]
            and (md.get("asin") or "")==(b.get("asin") or "") and len(series)==1
            and series[0]["name"]==m["series"] and str(series[0].get("sequence"))==m["volume"])


def perform(op,user,ticket):
    if not enabled():
        return dict(state="disabled")
    found=next(((b,m) for b,m in candidates() if m["ticket"]==ticket),None)
    if not found:
        return dict(state="changed")
    b,m=found
    if op=="seriesView":
        return dict(state="seriesView",item=summary(b,m),rows=listing(b,m))
    if op=="seriesSearch":
        return catalogue(user,b,m)
    with actions:
        if op in ("seriesApply","seriesAuto"):
            if op=="seriesAuto" and not m["exact"]:
                return dict(state="changed")
            reserve(b,m)
            return dict(state="seriesTarget",asin=b.get("asin") or "",**summary(b,m))
        if not linked(b,m):
            return dict(state="changed")
        eid=reserve(b,m)
        c=db.conn()
        if op=="seriesConfirm":
            result=c.execute("""UPDATE book SET edition_id=?,sequence=?,seq=?
                WHERE id=? AND abs_item_id=? AND owned=1 AND (edition_id IS NULL OR edition_id=?)
                AND (sequence IS NULL OR sequence='' OR sequence=?)""",
                (eid,m["volume"],db.parse_seq(m["volume"]),b["id"],b["abs_item_id"],eid,m["volume"]))
            return dict(state="seriesLinked" if result.rowcount else "changed")
        if op!="seriesMonitor" or b["edition_id"]!=eid:
            return dict(state="changed")
        ed=c.execute("SELECT e.*,s.auto FROM edition e JOIN series s ON e.series_id=s.id WHERE e.id=?",(eid,)).fetchone()
        if ed["auto"]!=0 or ed["monitored"]!=0 or ed["audible_asin"]!=m["sid"]:
            return dict(state="blocked")
        # Populate missing volumes through the pinned importer. Do not set wanted,
        # override automation policy or change an existing catalogue on refresh.
        c.execute("BEGIN IMMEDIATE")
        try:
            if not ed["synced_at"]:
                audible._merge(c,ed,m["sid"],m["volumes"])
            c.execute("UPDATE edition SET monitored=1,synced_at=? WHERE id=?",
                      (audible._now(),eid))
            c.commit()
        except Exception:
            c.rollback()
            raise
        return dict(state="seriesMonitored")


def handle(msg,user):
    try:
        return perform(msg["op"],user,msg["ticket"])
    except Exception:
        return dict(state="unavailable")

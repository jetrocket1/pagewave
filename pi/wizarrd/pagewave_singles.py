"""Explicit, one-recording catalogue requests. Never call watchlist.add or schedule a search."""
import base64
import json
from concurrent.futures import ThreadPoolExecutor, wait
from functools import lru_cache
import httpx
from datetime import date
import re
import secrets

from . import audible, config, db, library, search, torrent


def marked(row):
    return not row["auto"] and db.conn().execute(
        "SELECT 1 FROM setting WHERE key=? AND value=?",
        ("pagewave_single_"+str(row["marker"]), str(row["book_id"]))).fetchone() is not None


def retry_id(b):
    # Only reuse a previous Pagewave manual request. A cancelled book can be
    # searched again without re-enrolling it or creating another library row.
    row = db.conn().execute("""
        SELECT b.id FROM book b JOIN download d ON d.book_id=b.id
        JOIN setting s ON s.key='pagewave_single_'||d.marker AND s.value=CAST(b.id AS TEXT)
        WHERE b.asin=? AND b.author=? AND b.title=? AND b.owned=0 AND b.ignored IS NULL
          AND b.edition_id IS NULL AND b.wanted IS NULL AND d.auto=0
          AND d.state IN ('cancelled','failed','rejected')
          AND d.id=(SELECT MAX(id) FROM download WHERE book_id=b.id)
    """, (b["asin"], b["author"], b["title"])).fetchone()
    return row[0] if row and not search.active_download(row[0]) else None


def distinct_volumes(left, right):
    # Series-prefixed titles often share every word before the colon. Only
    # relax that fallback when both records identify different volumes.
    if db.norm(left["title"]) == db.norm(right["title"]):
        return False
    for book in (left,right):
        name, number = series_info(book, "")
        if not name or not re.fullmatch(r"[0-9]+(?:\.[0-9]+)?",number):
            return False
        if book is left:
            series, volume = db.series_key(name), db.parse_seq(number)
        else:
            return bool(series and series==db.series_key(name) and volume is not None
                        and db.parse_seq(number) not in (None,volume))
    return False


def duplicate(b):
    title = db.norm(b["title"].split(":")[0])
    author = db.norm(b["author"])
    for r in db.conn().execute("""SELECT id,asin,author,title,series_all,sequence FROM book WHERE asin=? OR owned=1
            OR EXISTS(SELECT 1 FROM download WHERE book_id=book.id
                      AND state IN ('queued','downloading','arrived','verified','review','imported'))""", (b["asin"],)):
        if r["asin"] == b["asin"] and r["id"] == retry_id(b):
            continue
        if r["asin"] == b["asin"] or (db.norm(r["title"].split(":")[0]) == title
                                     and db.norm(r["author"] or "") == author and not distinct_volumes(b, dict(r))):
            return True
    return False


# A catalogue entry is not a trusted URL. Only accept an Amazon image ID
# and construct a fixed HTTPS thumbnail request. Never follow redirects.
IMAGE = re.compile(r"https://m\.media-amazon\.com/images/I/([a-zA-Z0-9+-]{5,64})(?:\._[a-zA-Z0-9_,]+_)?\.jpg")
POOL = ThreadPoolExecutor(max_workers=5, thread_name_prefix="pagewave-cover")


@lru_cache(maxsize=192)
def thumbnail(image):
    url = f"https://m.media-amazon.com/images/I/{image}._SL180_.jpg"
    with httpx.stream("GET", url, headers={"Accept-Encoding": "identity"}, timeout=2.5,
                      follow_redirects=False, trust_env=False) as res:
        if res.status_code != 200 or res.headers.get("content-type", "").split(";")[0] != "image/jpeg":
            return ""
        data = bytearray()
        for chunk in res.iter_raw():
            if len(data) + len(chunk) > 24576:
                return ""
            data.extend(chunk)
        if data.startswith(b"\xff\xd8\xff") and data.endswith(b"\xff\xd9"):
            return base64.b64encode(data).decode("ascii")
    return ""


def illustrate(rows):
    # Bound latency, signed response size and work even for broad searches.
    pending = {}
    for row in rows:
        match = IMAGE.fullmatch(row.pop("_image") or "")
        if match and len(pending) < 32:
            pending[POOL.submit(thumbnail, match[1])] = row
    if pending:
        done, late = wait(pending, timeout=4)
        for future in late:
            future.cancel()
        for future in done:
            if not future.cancelled() and not future.exception() and future.result():
                pending[future]["cover"] = future.result()


def series_info(b, target):
    # Audible can put the same book in both a subseries and a larger sequence.
    # Use the numbering from the series the listener searched for.
    name = b.get("series") or ""
    number = b.get("sequence")
    if b.get("series_all"):
        try:
            for _, title, volume in json.loads(b["series_all"]):
                if title and (not name or db.series_key(title) == target):
                    name, number = title, volume
                    if db.series_key(title) == target:
                        break
        except (ValueError, TypeError):
            pass
    return name, str(number).strip() if name and number is not None else ""


def catalogue(query):
    target = db.series_key(query)
    choices, rows, seen = {}, [], set()
    for lang in config.LANGS:
        for b in audible.search(query, lang):
            asin = b.get("asin") or ""
            if (asin in seen or not re.fullmatch("[A-Z0-9]{10}", asin) or not b.get("title")
                    or not b.get("author")
                    or library.is_bundle(b)):
                continue
            name, volume = series_info(b, target)
            if volume and volume != b.get("sequence") and library.is_bundle(dict(b, sequence=volume)):
                continue
            seen.add(asin)
            state = ("listed" if duplicate(b) else "upcoming" if
                     (b.get("release_date") or "") > date.today().isoformat() else "available")
            key = secrets.token_hex(16) if state == "available" else ""
            if key:
                choices[key] = b
            rows.append(dict(choice=key, title=b["title"], author=b["author"], narrator=b.get("narrator"),
                             series=name, volume=volume,
                             minutes=b.get("runtime_min"), lang=lang, date=b.get("release_date"), status=state,
                             subtitle=b.get("subtitle") or "", genres=(b.get("genres") or [])[:3],
                             rating=b.get("rating"), ratings=b.get("ratings"), _image=b.get("cover_url")))
    # Keep marketplace relevance for title/author searches and alternate editions.
    def order(row):
        if not row["series"] or db.series_key(row["series"]) != target:
            return (1, 0)
        seq = db.parse_seq(row["volume"])
        return (0, seq if seq is not None else float("inf"))
    rows.sort(key=order)
    illustrate(rows)
    return dict(state="catalogue", choices=choices, rows=rows)


def context(b):
    # Release scoring expects the same fields as search.book_ctx. No database
    # entry exists until a particular recording has been approved.
    base = {r[1]: None for r in db.conn().execute("PRAGMA table_info(book)")}
    base.update(b, id=0, owned=0, edition_id=None, drama_series=None)
    base["seq"] = db.parse_seq(b.get("sequence"))
    return base, []


def queue(b, release):
    from .pagewave_approvals import Changed, acceptable
    if not acceptable(release) or not torrent.known(release["guid"]) or duplicate(b):
        raise Changed()
    c = db.conn()
    fields = ("lang","asin","title","subtitle","author","narrator","release_date","runtime_min","cover_url",
              "sequence","series_all")
    # Store bibliographic metadata only. Never create a monitored edition or wanted flag.
    retry = retry_id(b)
    bid = retry or c.execute("""INSERT INTO book(lang,asin,title,subtitle,author,narrator,release_date,runtime_min,cover_url,
                       sequence,series_all,seq) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
                       (*[b.get(k) for k in fields], db.parse_seq(b.get("sequence")))).lastrowid
    try:
        did = search.grab(bid, release, auto=False)
    except Exception:
        if retry:
            raise
        c.execute("""DELETE FROM book WHERE id=? AND owned=0 AND edition_id IS NULL AND wanted IS NULL
                     AND NOT EXISTS (SELECT 1 FROM download WHERE book_id=?)""", (bid, bid))
        raise
    row = c.execute("SELECT marker FROM download WHERE id=? AND book_id=? AND auto=0", (did, bid)).fetchone()
    if not row or not row[0]:
        raise RuntimeError()
    c.execute("INSERT INTO setting(key,value) VALUES(?,?)", ("pagewave_single_"+row[0], str(bid)))
    return did

"""Explicit, one-recording catalogue requests. Never call watchlist.add or schedule a search."""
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


def duplicate(b):
    title = db.norm(b["title"].split(":")[0])
    author = db.norm(b["author"])
    for r in db.conn().execute("""SELECT id,asin,author,title FROM book WHERE asin=? OR owned=1
            OR EXISTS(SELECT 1 FROM download WHERE book_id=book.id
                      AND state IN ('queued','downloading','arrived','verified','review','imported'))""", (b["asin"],)):
        if r["asin"] == b["asin"] and r["id"] == retry_id(b):
            continue
        if r["asin"] == b["asin"] or (db.norm(r["title"].split(":")[0]) == title
                                     and db.norm(r["author"] or "") == author):
            return True
    return False


def catalogue(query):
    choices, rows, seen = {}, [], set()
    for lang in config.LANGS:
        for b in audible.search(query, lang):
            asin = b.get("asin") or ""
            if (asin in seen or not re.fullmatch("[A-Z0-9]{10}", asin) or not b.get("title")
                    or not b.get("author") or b.get("series_asin") or b.get("series") or b.get("series_all")
                    or library.is_bundle(b)):
                continue
            seen.add(asin)
            state = ("listed" if duplicate(b) else "upcoming" if
                     (b.get("release_date") or "") > date.today().isoformat() else "available")
            key = secrets.token_hex(16) if state == "available" else ""
            if key:
                choices[key] = b
            rows.append(dict(choice=key, title=b["title"], author=b["author"], narrator=b.get("narrator"),
                             minutes=b.get("runtime_min"), lang=lang, date=b.get("release_date"), status=state))
    return dict(state="catalogue", choices=choices, rows=rows)


def context(b):
    # Release scoring expects the same fields as search.book_ctx. No database
    # entry exists until a particular recording has been approved.
    base = {r[1]: None for r in db.conn().execute("PRAGMA table_info(book)")}
    base.update(b, id=0, owned=0, edition_id=None, drama_series=None)
    return base, []


def queue(b, release):
    from .pagewave_approvals import Changed, acceptable
    if not acceptable(release) or not torrent.known(release["guid"]) or duplicate(b):
        raise Changed()
    c = db.conn()
    fields = ("lang","asin","title","subtitle","author","narrator","release_date","runtime_min","cover_url")
    # No wanted flag, series, priority search or automatic retry.
    retry = retry_id(b)
    bid = retry or c.execute("""INSERT INTO book(lang,asin,title,subtitle,author,narrator,release_date,runtime_min,cover_url)
                       VALUES(?,?,?,?,?,?,?,?,?)""", tuple(b.get(k) for k in fields)).lastrowid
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

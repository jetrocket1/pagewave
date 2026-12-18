"""Disposable, network-disabled test. Never run against a production database."""
import sqlite3
import time
from abw import config, db, search, torrent, audible, pagewave_approvals as a, pagewave_singles as singles

c = sqlite3.connect(":memory:", isolation_level=None, check_same_thread=False)
c.row_factory = sqlite3.Row
db.conn().backup(c)
db.conn = lambda: c
config.reload(c)
assert a.gaps(1)["rows"]
item = dict(title="An Amber Window", author="Della Grove", narrator="Lee Moss",
            asin="B0000000ZX", lang="en", runtime_min=630, release_date="2020-07-07")
item.update(cover_url="https://m.media-amazon.com/images/I/Book456._SL500_.jpg",
            genres=["Fantasy"], rating=4.7, ratings=123, subtitle="A novel")
assert not singles.IMAGE.fullmatch("http://127.0.0.1/Book456.jpg")
assert not singles.IMAGE.fullmatch("https://m.media-amazon.com/images/I/../secret.jpg")
singles.thumbnail = lambda token: "fixture" if token == "Book456" else ""
volume = dict(item, asin="B0000000ZY", title="The Violet Harbour", series="Amber Coast",
              series_asin="B0000000AA", sequence="2",series_all='[["B0000000AA","Amber Coast","2"]]')
audible.search = lambda q, lang: [item, dict(volume, asin="B0000000ZV", title="Last Light", sequence="10", series_all=None),
    dict(volume, asin="B0000000ZW", title="Side Story", series="Coast Tales", sequence="1",
         series_all='[["B0000000BB","Coast Tales","1"],["B0000000AA","Amber Coast","2.5"]]'),
    volume, volume, dict(volume, asin="B0000000ZU", title="The Complete Series", sequence="1-3"),
    dict(volume, asin="B0000000ZT", title="Firelight", sequence="11",series_all=None,release_date="2999-01-01")]
hit = dict(title="An Amber Window - Della Grove [M4B]", guid="test-only",
           indexer="Test source", source="audiobookbay", size=320000000)
torrent.config.TORRENT_INDEXER_IDS = [1]
torrent.locks = lambda: {}
torrent.name = lambda i: "Test source"
search.usenet.abb_queries = lambda book: ["test"]
a.lookup = lambda *args: [dict(hit)]
torrent.known = lambda guid: guid == "test-only"


from abw import space
space.check = lambda: None
torrent.submit = lambda guid, marker: "a"*40
def run(op, **options):
    msg = dict(book=0, op=op, **options)
    reply = a.handle(msg, 1)
    ticket = reply.get("ticket", msg.get("ticket"))
    for _ in range(300):
        if reply["state"] not in ("searching","sending"):
            return ticket, reply
        time.sleep(.02)
        reply = a.handle(dict(op="singleStatus",book=0,ticket=ticket), 1)
    raise AssertionError()


before = c.execute("SELECT COUNT(*) FROM book").fetchone()[0]
series_ticket, series = run("catalogue",query="Amber Coast")
assert [r["volume"] for r in series["rows"]] == ["2","2.5","10","11",""], series
assert series["rows"][1]["series"] == "Amber Coast"
assert series["rows"][3]["status"] == "upcoming" and not series["rows"][3]["choice"]
hit["title"] = "Della Grove - Amber Coast 2 - The Violet Harbour [M4B]"
ticket, versions = run("recordings",ticket=series_ticket,choice=series["rows"][0]["choice"])
assert versions["state"]=="ready" and len(versions["rows"])==1, versions
assert c.execute("SELECT COUNT(*) FROM book").fetchone()[0] == before
assert run("approveSingle",ticket=ticket,choice=versions["rows"][0]["choice"])[1]["state"]=="queued"
saved = c.execute("SELECT * FROM book WHERE asin=?", (volume["asin"],)).fetchone()
assert saved["edition_id"] is None and saved["wanted"] is None and saved["seq"]==2
assert saved["series_all"]==volume["series_all"] and not search.pagewave_eligible(saved["id"])
assert singles.duplicate(volume) and a.activity()["rows"][0]["single"]
c.execute("UPDATE download SET state='cancelled' WHERE book_id=?", (saved["id"],))
assert singles.retry_id(volume)==saved["id"]
print("PASS unowned series, volume order, subseries, bundles, future releases and manual-only approval")
before += 1
hit["title"] = "An Amber Window - Della Grove [M4B]"
catalog, matches = run("catalogue",query="Amber Window")
assert matches["state"] == "catalogue" and len(matches["rows"])==5, matches
r = matches["rows"][0]
assert r["subtitle"] == "A novel" and r["genres"] == ["Fantasy"] and r["rating"] == 4.7
assert r["cover"] == "fixture" and "_image" not in r and "cover_url" not in r
ticket, hits = run("recordings",ticket=catalog,choice=matches["rows"][0]["choice"])
assert hits["state"] == "ready" and len(hits["rows"])==1, hits
assert c.execute("SELECT COUNT(*) FROM book").fetchone()[0] == before
req = dict(ticket=ticket,choice=hits["rows"][0]["choice"])
assert run("approveSingle",**req)[1]["state"] == "queued"
try:
    run("approveSingle",**req)
    raise AssertionError()
except a.Changed:
    pass
assert c.execute("SELECT wanted FROM book WHERE asin=?", (item["asin"],)).fetchone()[0] is None
assert singles.duplicate(item)
assert a.activity()["rows"][0]["single"]
bid = c.execute("SELECT id FROM book WHERE asin=?", (item["asin"],)).fetchone()[0]
assert not search.pagewave_eligible(bid)
c.execute("UPDATE download SET state='cancelled' WHERE book_id=?", (bid,))
assert not singles.duplicate(item) and singles.retry_id(item)==bid
c.execute("UPDATE download SET state='queued' WHERE book_id=?", (bid,))
c.execute("UPDATE download SET marker='other' WHERE book_id=?",(bid,))
assert not a.activity()["rows"]
print("PASS standalone catalogue, real scoring, manual approval, replay, scope and no automatic enrolment")

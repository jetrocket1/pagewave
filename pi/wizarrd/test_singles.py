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
audible.search = lambda q, lang: [item, dict(item, asin="B0000000ZY",series="Saga")]
hit = dict(title="An Amber Window - Della Grove [M4B]", guid="test-only",
           indexer="Test source", source="audiobookbay", size=320000000)
search._ask = lambda *args, **kwargs: ([dict(hit)], [], [])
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
catalog, matches = run("catalogue",query="Amber Window")
assert matches["state"] == "catalogue" and len(matches["rows"])==1, matches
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

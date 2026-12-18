"""Run against a disposable Wizarrd database with networking disabled."""
import json
import time
import secrets
from abw import config, db, search, torrent, api
from abw import pagewave_approvals as adapter

import sqlite3
c = sqlite3.connect(":memory:", isolation_level=None, check_same_thread=False)
c.row_factory = sqlite3.Row
db.conn().backup(c)
db.conn = lambda: c
config.reload(c)
book_id = c.execute("""select b.id from book b join edition e on b.edition_id=e.id
 where b.owned=0 and b.ignored is null and b.release_date<date('now')
 and coalesce(e.monitored,1)=1 and exists(select 1 from book o where o.edition_id=e.id and o.owned=1)
 limit 1""").fetchone()[0]
book, _ = adapter.missing(book_id)
msg = dict(op="start", book=book_id, asin=book["asin"] or "")
calls = []
hit = dict(title=book["title"], guid="test-only", indexer="Test source", source="audiobookbay", size=123456)
torrent.config.TORRENT_INDEXER_IDS = [1]
torrent.locks = lambda: {}
torrent.name = lambda i: "Test source"
search.usenet.abb_queries = lambda book: ["test"]
adapter.lookup = lambda *args: [dict(hit)]
search.scoring.score = lambda *args: dict(score=99, verdict="sicher", bundle=None, reasons=[])
torrent.known = lambda guid: guid == hit["guid"]
search.grab = lambda bid, selected, auto: calls.append((bid, selected["guid"], auto))
def wait(ticket, who=1):
    for _ in range(160):
        result = adapter.handle(dict(msg, op="poll", ticket=ticket), who)
        if result["state"] not in ("searching","sending"):
            return result
        time.sleep(0.05)
    raise AssertionError("Worker timed out")

def denied(req, who=1):
    try:
        adapter.handle(req, who)
    except adapter.Changed:
        return
    raise AssertionError("Should refuse stale or invalid choice")

raw = json.dumps(dict(op="ping", nonce=secrets.token_hex(16), time=int(time.time()))).encode()
assert adapter.dispatch(raw, "invalid", 1).status_code == 403
assert adapter.dispatch(raw, adapter.sign(raw), 1).status_code == 200
assert adapter.dispatch(raw, adapter.sign(raw), 1).status_code == 400
assert not adapter.acceptable(dict(hit, verdict="sicher", bundle=[1,2]))
assert not adapter.acceptable(dict(hit, verdict="verworfen"))
denied(dict(msg, asin="changed"))
ticket = adapter.handle(msg, 1)["ticket"]
result = wait(ticket)
assert result["state"] == "ready" and len(result["rows"]) == 1, result["state"]
assert "guid" not in result["rows"][0] and not calls
assert adapter.handle(msg,1)["ticket"] == ticket
req = dict(msg, op="approve", ticket=ticket, choice=result["rows"][0]["choice"])
denied(req, 2)
denied(dict(req, choice="forged"))
denied(dict(req, book=book_id+1))
assert not calls
assert adapter.handle(req, 1)["state"] == "sending"
denied(req)
assert wait(ticket)["state"]=="queued" and calls==[(book_id, "test-only", False)]
adapter.health.store.change(ticket,"cancelled")
ticket = adapter.handle(msg, 1)["ticket"]
req.update(ticket=ticket, choice=wait(ticket)["rows"][0]["choice"])
c.execute("update book set owned=1 where id=?", (book_id,))
assert adapter.handle(req, 1)["state"] == "sending"
assert wait(ticket)["state"]=="changed" and len(calls)==1
denied(msg)
print("PASS signed requests, replay prevention, ownership, one-time manual approval and stale selection")

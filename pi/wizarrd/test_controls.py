"""Run only in disposable /data and a private, network-disabled qBittorrent fixture."""
import base64
import hashlib
import json
import os
import secrets
import time

import httpx
from abw import config, db, dlclients, search, torrent, cleanup, pagewave_approvals as adapter, pagewave_controls as controls

if os.getenv("PAGEWAVE_ISOLATED_FIXTURE") != "1":
    raise RuntimeError("Requires disposable Wizarrd and qBittorrent instances")
config.reload(db.conn())
bid = db.conn().execute("""select b.id from book b join edition e on b.edition_id=e.id
 where b.owned=0 and b.lang='en' and b.ignored is null and b.release_date<date('now')
 and coalesce(e.monitored,1)=1 and exists(select 1 from book o where o.edition_id=e.id and o.owned=1 and o.abs_item_id is not null)
 limit 1""").fetchone()[0]
marker = f"abw-{bid}-12345678"
config.QBIT_CATEGORY = "pagewave"
config.QBIT_SAVE_ROOT = "/torrent-complete"
dlclients.torrent_client = lambda: "qbittorrent"


def local(self):
    self.http = httpx.Client(base_url="http://127.0.0.1:8080", trust_env=False)


torrent.Qbit.__init__ = local


def request(op, ticket=""):
    data = json.dumps(dict(book=bid, op=op, ticket=ticket, nonce=secrets.token_hex(16),
                           time=int(time.time()))).encode()
    response = adapter.dispatch(data, adapter.sign(data), 1)
    assert adapter.dispatch(data, adapter.sign(data), 1).status_code == 400
    reply = json.loads(response.body)
    raw = base64.b64decode(reply["data"])
    assert adapter.sign(raw) == reply["mac"]
    return json.loads(raw)


def snapshot():
    return next(r for r in request("activity")["rows"] if r["book"] == str(bid))


with torrent.Qbit() as q:
    assert q.http.get("/api/v2/torrents/info").json() == []
    info = (b"d6:lengthi32768e4:name10:sample.mp312:piece lengthi16384e6:pieces40:"
            + hashlib.sha1(b"x"*16384).digest()*2+b"e")
    key = hashlib.sha1(info).hexdigest()
    q.add({"file": b"d4:info"+info+b"e"}, marker)
    for _ in range(60):
        t = q.by_tag(marker)
        if t and t["state"] in controls.RUNNING:
            break
        time.sleep(.1)
    assert t and t["hash"] == key, t and t["state"]
    c = db.conn()
    did = c.execute("""insert into download(book_id,source,release_title,state,marker,client_id,auto,created,updated)
        values(?,'audiobookbay','Test recording','downloading',?,?,0,'test','test')""", (bid,marker,key)).lastrowid
    row = c.execute("select * from download where id=?", (did,)).fetchone()
    for change in (dict(category="other"), dict(tags="other"), dict(hash="all"), dict(save_path="/other"),
                   dict(progress=1), dict(state="checkingDL"), dict(state="uploading")):
        assert not controls.ticket(row, dict(t, **change))
    assert request("cancelTransfer", "f"*32)["state"] == "changed"
    assert controls.control(bid+1, "cancelTransfer", controls.ticket(row, t))["state"] == "changed"
    assert not controls.ticket(dict(row, replaces=1), t)
    assert not controls.ticket(dict(row, bundle="[1,2]"), t)
    assert not controls.ticket(dict(row, state="imported"), t)
    assert not controls.ticket(dict(row, client_id="a"*40), t)
    active = snapshot()
    assert key not in str(active) and marker not in str(active)
    assert request("pauseTransfer", active["control"])["state"] == "paused"
    paused = snapshot()
    assert paused["status"] == "paused"
    assert request("cancelTransfer", active["control"])["state"] == "changed"
    original = torrent.Qbit.by_tag

    def aged(self, tag):
        return dict(original(self, tag), added_on=1, last_activity=1)

    torrent.Qbit.by_tag = aged
    search.track()
    assert snapshot()["status"] == "paused"
    assert request("resumeTransfer", paused["control"])["state"] == "resumed"
    search.track()
    torrent.Qbit.by_tag = original
    assert q.by_hash(key)["state"] in controls.RUNNING
    print("Signed pause and resume passed including simulated long pause and stale request")
    token = snapshot()["control"]
    # Simulate a completion between the stop and the final pre-delete check.
    real_change = controls.change
    def finish(client, selected, action):
        assert action == "stop"
        controls.read = lambda q, r: dict(t, state="stoppedUP", progress=1)

    original_read = controls.read
    controls.change = finish
    assert request("cancelTransfer", token)["state"] == "changed"
    controls.change = real_change
    controls.read = original_read
    assert q.by_hash(key)
    assert request("cancelTransfer", token)["state"] == "cancelled"
    assert request("cancelTransfer", token)["state"] == "changed"
    assert q.by_hash(key) is None
    assert c.execute("select state from download where id=?", (did,)).fetchone()[0] == "cancelled"
    assert "cancelled" in cleanup.ACTIVE and not search.active_download(bid)
    assert not search.pagewave_eligible(bid)
    assert not request("activity")["rows"]
    adapter.missing(bid)
    print("Cancellation, replay, manual re-search and cleanup guards passed")

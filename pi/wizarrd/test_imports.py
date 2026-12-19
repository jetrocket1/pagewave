"""Isolated integration test with a generated M4B, tmpfs and an in-memory database."""
import json
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import time
from abw import abs as abs_mod, config, db, importer, libraries, notify
from abw import pagewave_approvals as adapter

c = sqlite3.connect(":memory:", isolation_level=None, check_same_thread=False)
c.row_factory = sqlite3.Row
db.conn().backup(c)
db.conn = lambda: c
config.reload(c)
temp = tempfile.TemporaryDirectory(dir="/data")
root = Path(temp.name)
dest = root / "imports"
dest.mkdir()
config.IMPORT_ENABLED = True
config.LIBRARY_ROOT = {"en": dest}
config.TORRENT_COMPLETE_ROOT = root / "incoming"
libraries.root = lambda book: dest
scans = []
abs_mod.scan = lambda lang, target: scans.append(target)
notify.send = lambda *args: None
import os
if os.environ.get("PAGEWAVE_TEST_SINGLE") == "1":
    bid = c.execute("""INSERT INTO book(lang,asin,title,author,narrator,release_date,runtime_min)
        VALUES('en','B0000000ZX','An Amber Window','Della Grove','Lee Moss','2020-07-07',630)""").lastrowid
else:
    bid = c.execute("""select b.id from book b join edition e on b.edition_id=e.id
 where b.owned=0 and b.lang='en' and b.ignored is null and b.release_date<date('now')
 and coalesce(e.monitored,1)=1 and exists(select 1 from book o where o.edition_id=e.id and o.owned=1)
 limit 1""").fetchone()[0]
src = config.TORRENT_COMPLETE_ROOT / "sample"
src.mkdir(parents=True)
audio = src / "sample.m4b"
subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i","sine=frequency=440:duration=1",
                "-c:a","aac","-f","ipod",str(audio)],check=True)
checks = json.dumps([dict(name="Sprecher", status="ok", text="Test"),
                     dict(name="Laufzeit", status="warn", text="Different edition")])
did = c.execute("""insert into download(book_id,source,release_title,state,checks,marker,auto,created,updated,verified_at)
 values(?,'audiobookbay','Test recording','review',?,'sample',0,'test','test','test')""", (bid,checks)).lastrowid


if os.environ.get("PAGEWAVE_TEST_SINGLE") == "1":
    if hasattr(importer, "pagewave_grouped"):
        c.execute("UPDATE book SET title=?, series_all=? WHERE id=?",
                  ("Amber: An Amber Window (2 of 2) (Dramatized Adaptation)",
                   json.dumps([["test", "Summer Library", "3"]]), bid))
    assert not adapter.activity(1)["rows"]
    c.execute("INSERT INTO setting(key,value) VALUES('pagewave_single_sample',?)",(str(bid),))


def ask(op, **params):
    return adapter.handle(dict(book=bid,op=op,**params),1)


def wait(ticket):
    for _ in range(300):
        out = ask("importStatus",ticket=ticket)
        if out["state"] not in ("checking","importing"):
            return out
        time.sleep(0.03)
    raise AssertionError("Worker timed out")


def review(expected="review"):
    ticket = ask("reviewImport")["ticket"]
    out = wait(ticket)
    assert out["state"] == expected, out["state"]
    if expected=="review":
        assert out["details"]["warning"] and out["details"]["audio"]==1
        assert out["details"]["checks"][0]["name"]=="Narrator"
        if os.environ.get("PAGEWAVE_TEST_SINGLE") == "1" and hasattr(importer, "pagewave_grouped"):
            assert out["details"]["series"] == "Summer Library (GraphicAudio)"
            assert out["details"]["volume"] == "3.2"
        return dict(ticket=ticket,choice=out["choice"])


def change(field, value):
    c.execute("update download set "+field+"=? where id=?", (value,did))


# Watch an isolated transfer without polling or mutating a real download client.
from abw import dlclients, torrent
dlclients.torrent_client = lambda: "qbittorrent"
class Client:
    def __init__(self):
        self.http = self
        self.offline = False
        self.sample = dict(tags="extra, sample", progress=0.42, size=10000000,
                           state="downloading", dlspeed=321000, name="private")
    def get(self, path, timeout):
        assert path == "/api/v2/torrents/info"
        if self.offline:
            raise OSError()
        return self
    def raise_for_status(self):
        return self
    def json(self):
        return [self.sample, dict(tags="unrelated", name="private")]
    def close(self):
        pass


client = Client()
torrent.Qbit = lambda: client
def snapshot():
    reply = adapter.handle({"op":"activity"}, 1)
    assert "private" not in json.dumps(reply)
    return reply["rows"][0]


change("state","downloading")
before = c.total_changes
live = snapshot()
assert live["progress"]==0.42 and live["speed"]==321000 and live["live"]
assert live["status"]=="downloading" and not live.get("ready")
client.sample.update(state="pausedDL")
assert snapshot()["status"]=="paused"
client.offline=True
assert not snapshot()["live"]
client.offline=False
client.sample.update(state="uploading", progress=1)
assert snapshot()["status"]=="arrived" and not snapshot().get("ready")
assert before == c.total_changes
change("state","review")
assert snapshot()["ready"] and not scans
change("state","verified")
change("auto",1)
db.set_setting("auto_import","1")
assert not adapter.activity(1)["rows"] if os.environ.get("PAGEWAVE_TEST_SINGLE") == "1" else not snapshot()["ready"]
change("auto",0)
change("state","review")
print("PASS live progress, pause, offline fallback, verification, import eligibility and no writes")

for field, value, original in [("replaces",1,None),("bundle","[1,2]",None),
                               ("state","downloading","review"),("checks","[]",checks),
                               ("checks",checks.replace("warn","fail"),checks)]:
    change(field,value)
    review("blocked")
    change(field,original)

change("state","verified")
c.execute("UPDATE book SET runtime_min=NULL WHERE id=?",(bid,))
change("checks",checks.replace("warn","ok"))
ticket = ask("reviewImport")["ticket"]
clean = wait(ticket)
assert clean["state"]=="review" and not clean["details"]["warning"]
assert clean["details"]["checks"][-1]["name"]=="Audio samples"
from abw import pagewave_imports
pagewave_imports.JOBS[ticket]["until"] = 0
assert ask("approveImport",ticket=ticket,choice=clean["choice"])["state"]=="changed"
change("state","review")
change("checks",checks)
approval = review()
assert not list(dest.iterdir()) and not scans
assert ask("approveImport",ticket=approval["ticket"],choice="forged")["state"]=="changed"
assert adapter.handle(dict(op="approveImport",book=bid,**approval),2)["state"]=="changed"
assert adapter.handle(dict(op="approveImport",book=bid+1,**approval),1)["state"]=="changed"
audio.touch()
ask("approveImport",**approval)
assert wait(approval["ticket"])["state"]=="changed" and not scans
approval = review()
assert ask("approveImport",**approval)["state"]=="importing"
assert ask("approveImport",**approval)["state"]=="changed"
assert wait(approval["ticket"])["state"]=="imported" and len(scans)==1
assert (Path(scans[0])/audio.name).read_bytes()==audio.read_bytes()
if os.environ.get("PAGEWAVE_TEST_SINGLE") == "1" and hasattr(importer, "pagewave_grouped"):
    saved = json.loads((Path(scans[0])/"metadata.json").read_text())
    assert "Amber - An Amber Window" in Path(scans[0]).name
    assert "Amber: An Amber Window" in saved["title"]
    assert saved["series"] == ["Summer Library (GraphicAudio) #3.2"]
    assert saved["asin"] == "B0000000ZX" and saved["authors"] == ["Della Grove"]
    print("PASS GraphicAudio import preview matches metadata before scan")
assert c.execute("select state from download where id=?", (did,)).fetchone()[0]=="imported"
review("blocked")
change("state","verified")
review("blocked")  # Never merge or overwrite the existing destination.
print("PASS expired choice, clean and warning previews, generated audio, review, blocked states, stale choices, single import, scan request and existing files")

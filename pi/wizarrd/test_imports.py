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
        return dict(ticket=ticket,choice=out["choice"])


def change(field, value):
    c.execute("update download set "+field+"=? where id=?", (value,did))


for field, value, original in [("replaces",1,None),("bundle","[1,2]",None),
                               ("state","downloading","review"),("checks","[]",checks),
                               ("checks",checks.replace("warn","fail"),checks)]:
    change(field,value)
    review("blocked")
    change(field,original)

change("state","verified")
change("checks",checks.replace("warn","ok"))
ticket = ask("reviewImport")["ticket"]
clean = wait(ticket)
assert clean["state"]=="review" and not clean["details"]["warning"]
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
assert c.execute("select state from download where id=?", (did,)).fetchone()[0]=="imported"
review("blocked")
change("state","verified")
review("blocked")  # Never merge or overwrite the existing destination.
print("PASS expired choice, clean and warning previews, generated audio, review, blocked states, stale choices, single import, scan request and existing files")

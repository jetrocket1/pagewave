"""Run on Linux with python3 -B tests/cleanup.py. All files and services are fixtures."""
import os
import sys
import sqlite3
import tempfile
import threading
import types
from pathlib import Path
from unittest.mock import Mock

if os.name!="posix":
    print("Cleanup filesystem checks require Linux")
    sys.exit()
if "module_text" not in globals():
    module_text=(Path(__file__).resolve().parents[1]/"pi/wizarrd/pagewave_cleanup.py").read_text()
c=sqlite3.connect(":memory:",isolation_level=None)
c.row_factory=sqlite3.Row
c.executescript("""
CREATE TABLE setting(key TEXT PRIMARY KEY,value TEXT);
CREATE TABLE book(id,title,abs_item_id,owned,lang);
CREATE TABLE download(id,marker,client_id,state,source,bundle,replaces,updated,imported_to,book_id);
CREATE TABLE ebook_job(marker,client_id);
INSERT INTO book VALUES(2,'Fixture','item',1,'en');
""")
q=Mock()
abw=types.ModuleType("abw")
abw.config=cfg=Mock(QBIT_SAVE_ROOT="/done",QBIT_CATEGORY="pagewave",ABS_URL="http://fixture",LIBS=["lib"])
abw.db=Mock(conn=lambda:c)
abw.torrent=Mock()
cfg.abs_token.return_value="fixture"
from contextlib import nullcontext
abw.torrent.Qbit.return_value=nullcontext(q)
abw.pagewave_controls=Mock(LOCK=threading.Lock())
sys.modules["abw"]=abw
sys.modules["httpx"]=http=Mock()
m=types.ModuleType("cleanup")
exec(module_text,m.__dict__)
def refused(fn,*args):
    try:
        fn(*args)
    except m.Keep:
        return
    raise AssertionError("expected a safety stop")

with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp).resolve()
    cfg.TORRENT_COMPLETE_ROOT=root/"stage"
    cfg.LIBRARY_ROOT={"en":root/"library"}
    cfg.lib_root.return_value=root/"library"
    marker="abw-2-aaaaaaaa"
    key="b"*40
    src=root/"stage"/marker
    dst=root/"library"/"fixture"
    (src/"sub").mkdir(parents=True)
    dst.mkdir(parents=True)
    original=src/"sub"/"a.m4b"
    copy=dst/"b.m4b"
    original.write_bytes(b"abc")
    copy.write_bytes(b"abc")
    item=dict(id="item",libraryId="lib",path="/books/fixture",
              media=dict(audioFiles=[dict(metadata=dict(filename="b.m4b",size=3))]))
    http.get.return_value.raise_for_status.return_value.json.return_value=item
    c.execute("INSERT INTO download VALUES(1,?,?,'done','audiobookbay',0,0,'2020-01-01T00:00:00Z',?,2)",(marker,key,str(dst)))
    t=dict(hash=key,tags=marker,category="pagewave",save_path="/done/"+marker,state="stoppedUP",progress=1,amount_left=0,upspeed=0)
    items=[t]
    q.http.get.return_value.raise_for_status.return_value.json.return_value=items
    row=m.record(marker)
    assert m.retention()==24
    refused(m.snapshot,row,24)
    for field,value in dict(state="uploading",progress=.9,upspeed=1,amount_left=1,tags="x",category="other",save_path="/done").items():
        old=t[field]
        t[field]=value
        refused(m.inspect_client,q,row)
        t[field]=old
    items.append(dict(t))
    refused(m.inspect_client,q,row)
    items.pop()
    item["isMissing"]=True
    refused(m.verify,row,0)
    item["isMissing"]=False
    extra=src/"extra"
    extra.symlink_to(copy)
    refused(m.snapshot,row,0)
    extra.unlink()
    extra.write_bytes(b"unmatched")
    refused(m.verify,row,0)
    extra.unlink()
    review=m.verify(row,0)
    copy.write_bytes(b"xyz")
    refused(m.verify,row,0)
    refused(m.erase_verified,review[1])
    copy.write_bytes(b"abc")
    jobs=[]
    m.POOL.submit=lambda *args:jobs.append(args)
    def run():
        fn,*args=jobs.pop()
        fn(*args)
    m.schedule()
    run()
    assert not m.CHECKED
    assert m.handle(dict(op="cleanupHours",book=-1),7)["state"]=="changed"
    m.handle(dict(op="cleanupHours",book=0),7)
    run()
    def ticket():
        return dict(op="approveCleanup",ticket=m.handle(dict(op="cleanupList"),7)["rows"][0]["ticket"])
    req=ticket()
    m.handle(dict(op="cleanupHours",book=24),7)
    run()
    assert m.handle(req,7)["state"]=="changed" and m.retention()==24
    m.handle(dict(op="cleanupHours",book=0),7)
    run()
    req=ticket()
    assert m.handle(req,8)["state"]=="changed"
    m.handle(req,7)
    assert m.handle(req,7)["state"]=="changed"
    t["state"]="stalledUP"
    run()
    assert not q.http.post.called and original.exists()
    t["state"]="stoppedUP"
    m.worker(0,None)
    m.handle(ticket(),7)
    extra.write_bytes(b"late arrival")
    run()
    assert not q.http.post.called and extra.exists()
    extra.unlink()
    m.worker(0,None)
    def delete(path,data,timeout):
        assert path=="/api/v2/torrents/delete" and data==dict(hashes=key,deleteFiles="false")
        items.clear()
        return Mock()
    q.http.post.side_effect=delete
    m.handle(ticket(),7)
    run()
    assert q.http.post.call_count==1 and not src.exists() and copy.read_bytes()==b"abc" and not items
    print("Cleanup checks passed with isolated files and mock services")

"""Isolated v10 failure tests. No network or installed services needed."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import ModuleType
from unittest.mock import Mock, patch
import importlib
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest

ROOT = Path(__file__).resolve().parents[1]/"pi"/"wizarrd"
sys.path.insert(0,str(ROOT))
from pagewave_ledger import Ledger


class Reliability(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.store=Ledger(self.root)
        self.source=sqlite3.connect(":memory:",isolation_level=None)
        self.addCleanup(self.source.close)
        self.source.executescript("""
            CREATE TABLE book(id,asin,title,author,owned,abs_item_id,ignored);
            INSERT INTO book VALUES(1,'edition','Title','Author',0,NULL,NULL);
            CREATE TABLE download(id,book_id,auto,release_title,guid,state,marker,updated);
        """)
        self.meta=dict(id=1,asin="edition",title="Title")
        self.hit=dict(title="recording",guid="private-source-link")
        abw=ModuleType("abw")
        abw.__path__=[str(ROOT)]
        abw.db=Mock()
        abw.db.conn.return_value=self.source
        abw.torrent=Mock()
        abw.torrent.IndexerLocked=ValueError
        abw.config=abw.torrent.config
        abw.config.TORRENT_COMPLETE_ROOT=self.root
        abw.search=Mock()
        abw.pagewave_singles=Mock()
        abw.pagewave_controls=Mock(ACTIONS=set())
        abw.pagewave_controls.ACTIONS=set()
        modules=patch.dict(sys.modules,{"abw":abw,"fastapi.responses":Mock()})
        modules.start()
        self.addCleanup(modules.stop)
        with patch.dict(os.environ,PAGEWAVE_MAINTENANCE="0",PAGEWAVE_LEDGER=str(self.root)):
            old=Path.read_text
            with patch.object(Path,"read_text",lambda p,*a,**kw:"0"*64 if p.name=="pagewave-approvals" else old(p,*a,**kw)):
                self.a=importlib.import_module("abw.pagewave_approvals")
        self.h=self.a.health

    def test_track_numbers_and_archive_detection(self):
        paths=[self.root/f"Example {i:03} of 308.mp3" for i in range(1,309)]
        self.assertEqual(self.h.track_checks(paths),[])
        paths.pop(125)
        self.assertIn("126",self.h.track_checks(paths)[0])
        self.assertIn("Duplicate",self.h.track_checks(paths+[paths[1]])[0])
        self.assertIn("2",self.h.track_checks([Path("01 - start.mp3"),Path("03 - end.mp3")])[0])
        checks=[dict(status="warn",name="Files",text="There are still some archive files in the folder"),
                dict(status="warn",name="Runtime",text="Short")]
        (self.root/"repair.PAR2").touch()
        self.h.archive_checks(self.root,checks)
        self.assertEqual([(x["name"],x["status"]) for x in checks],[("Runtime","warn"),("Recovery files","ok")])
        (self.root/"disc.7z.001").touch()
        checks=[]
        self.h.archive_checks(self.root,checks)
        self.assertEqual(checks[0]["status"],"warn")

    def test_match_evidence_and_source_quality(self):
        hit=dict(title="Example M4B",score=85,verdict="sicher",seeders=4,
                 reasons=[dict(text=t) for t in ("Titel passt","Autor genannt","Sprecher genannt (Person)","private-url")])
        row=self.a.match_info(hit)
        self.assertTrue(row["confident"])
        self.assertEqual(row["matchScore"],85)
        self.assertIn("Title and author match",row["matchDetails"])
        self.assertIn("M4B",row["matchDetails"])
        self.assertNotIn("private",str(row))
        self.assertFalse(self.a.match_info(dict(hit,seeders=0))["confident"])
        self.assertFalse(self.a.match_info(dict(hit,reasons=hit["reasons"][:1]))["confident"])
        self.assertFalse(self.a.match_info(dict(hit,verdict="unsicher"))["confident"])

    def test_verification_cache_and_approval(self):
        abw=sys.modules["abw"]
        abw.verify=Mock(AUDIO={".mp3"})
        abw.libraries=Mock()
        abw.importer=Mock()
        abw.i18n=Mock()
        m=importlib.import_module("abw.pagewave_imports")
        details=dict(title="Fixture",checks=[],warning=False)
        def stamp(change=0):
            return (dict(id=9),"asin",None,"target",[("A.mp3",change)],self.root,{},details)
        job=dict(ticket="t",book=2,user=1,state="checking",until=time.monotonic()+600)
        m.JOBS["t"]=job
        def simulate(paths,book,progress):
            progress(125,308)
            job["started"]=time.monotonic()-125
            status=m.progress_for(1,2)
            self.assertEqual((status["track"],status["total"],status["eta"]),(126,308,183))
            self.assertIsNone(m.progress_for(2,2))
            self.assertEqual(m.handle(dict(op="reviewImport",book=2),1)["ticket"],"t")
            return [dict(name="Edition",status="warn",text="Check")]
        with patch.object(m,"preview",return_value=(details,stamp())) as preview, \
             patch.object(self.h,"audio_checks",side_effect=simulate) as probe, \
             patch.object(self.h.store,"review"):
            m.worker(job,False)
            self.assertEqual(job["state"],"review")
            self.assertFalse(job["details"]["cached"])
            self.assertTrue(m.notices(1)[0]["warning"])
            self.assertFalse(m.notices(2))
            job.update(state="checking")
            m.worker(job,False)
            self.assertTrue(job["details"]["cached"])
            self.assertEqual(probe.call_count,1)
            self.assertIsNone(m.cached(job,stamp(1)))
            m.search.import_download.assert_not_called()
            preview.return_value=(details,stamp(2))
            m.worker(job,True)
            self.assertEqual(job["state"],"changed")
            m.search.import_download.assert_not_called()
            job.update(state="checking")
            m.worker(job,False)
            self.assertEqual(probe.call_count,2)
            m.worker(job,True)
            self.assertEqual(probe.call_count,2)
            m.search.import_download.assert_called_once_with(9,overwrite=False)
            self.assertFalse(m.notices(1))

    def test_cross_device_atomic_claim(self):
        def claim(i):
            return self.store.reserve(str(i),1,self.meta,self.hit,0)
        with ThreadPoolExecutor(6) as pool:
            self.assertEqual(sum(pool.map(claim,range(12))),1)
        self.assertFalse(self.store.reserve("new",1,dict(self.meta,asin="other"),self.hit,0))
        self.assertFalse(self.store.history(2))
        self.assertNotIn("private-source-link",self.store.path.read_bytes().decode("ascii","ignore"))

    def test_restart_exact_reconciliation_and_backup(self):
        self.store.reserve("one",1,self.meta,self.hit,0)
        self.store.change("one","uncertain")
        store=Ledger(self.root)
        self.source.execute("INSERT INTO download VALUES(1,1,0,'recording','wrong','queued','m','2020-01-01')")
        store.reconcile(self.source)
        self.assertEqual(store.history(1)[0]["state"],"uncertain")
        self.source.execute("UPDATE download SET guid='private-source-link'")
        store.reconcile(self.source)
        self.assertEqual(store.receipt("one",1,1)["state"],"queued")
        self.assertIsNone(store.receipt("one",2,1))
        store.review("two",1,1,1,"importing")
        self.source.execute("UPDATE download SET state='done'")
        self.source.execute("UPDATE book SET owned=1,abs_item_id='linked'")
        store.reconcile(self.source)
        self.assertEqual(store.history(1)[0]["state"],"indexed")
        self.assertEqual(store.receipt("two",1,1,True)["state"],"imported")
        for day in range(1,10):
            (self.root/f"backup-2000-01-{day:02}.sqlite3").touch()
        saved=store.backup()
        self.assertEqual(len(list(self.root.glob("backup-*"))),7)
        with sqlite3.connect(saved) as c:
            self.assertEqual(c.execute("SELECT state FROM jobs").fetchone()[0],"indexed")
        c.close()

    def test_lost_reply_and_no_automatic_resubmission(self):
        a=self.a
        a.singles.context.return_value=({},[])
        a.singles.queue.side_effect=TimeoutError()
        a.JOBS["x"]=dict(user=1,ticket="x",book=0,state="ready",single=self.meta,choices={"y":dict(self.hit,size=42)},until=time.monotonic()+60)
        msg=dict(op="approveSingle",book=0,ticket="x",choice="y")
        with patch.object(a,"vpn_status",return_value="offline"):
            self.assertEqual(a.handle(msg,1)["state"],"blocked")
        with patch.object(self.h,"space",return_value=False):
            self.assertEqual(a.handle(msg,1)["state"],"blocked")
        self.assertFalse(a.singles.queue.called)
        with patch.object(a,"reason",return_value="timeout"):
            self.assertEqual(a.handle(msg,1)["state"],"sending")
            for _ in range(200):
                if a.JOBS["x"]["state"]!="sending":
                    break
                time.sleep(.01)
        a.JOBS.clear()
        self.assertEqual(a.handle(dict(msg,op="singleStatus"),1)["state"],"uncertain")
        a.restore_queue()
        self.assertEqual(a.singles.queue.call_count,1)
        self.assertFalse(self.store.reserve("z",1,self.meta,self.hit,0))

    def test_series_recovery_is_read_only(self):
        a=self.a
        a.JOBS["cat"]=dict(user=1,ticket="cat",state="catalogue",until=time.monotonic()+100,
            choices={"secret":self.meta},rows=[dict(choice="secret",series="One")])
        msg=dict(op="queueSeries",query="One",ticket="cat")
        with self.assertRaises(a.Changed):
            a.handle(msg,2)
        self.assertEqual(a.handle(msg,1)["count"],1)
        self.assertEqual(a.handle(msg,1)["count"],0)
        self.assertNotIn("secret",json.dumps(self.store.searches()))
        a.JOBS.clear()
        a.singles.duplicate.return_value=False
        with patch.object(a,"RECORDINGS") as pool:
            a.restore_queue()
            a.restore_queue()
            self.assertEqual(pool.submit.call_count,1)
            self.assertEqual(len(pool.submit.call_args.args),2)
            self.assertEqual(len(a.JOBS),1)
        self.assertFalse(a.singles.queue.called)
        self.assertFalse(a.search.grab.called)
        self.assertFalse(a.search.import_download.called)

    def test_diagnostics_bad_upstream_shape(self):
        self.assertFalse(self.h.space(self.root,2**62))
        with patch.object(self.h,"client",side_effect=KeyError("secret")),patch.object(self.h,"inventory",return_value="8 books"):
            checks,_=self.h.diagnostics(lambda exc:"unavailable")
        self.assertNotIn("secret",str(checks))
        self.assertIn("Unavailable",str(checks))
        self.source.execute("UPDATE book SET title='Star (2 of 2)',owned=1")
        self.assertIn("missing 1",str(self.h.discrepancies()))

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"Install ffmpeg for real audio probes")
    def test_corrupt_and_valid_samples(self):
        audio=self.root/"Part 2 of 2.m4b"
        audio.write_bytes(b"bad audio")
        with self.assertRaises(subprocess.CalledProcessError):
            self.h.audio_checks([audio],{})
        subprocess.run(["ffmpeg","-y","-v","error","-f","lavfi","-i","sine=duration=4","-c:a","aac","-f","ipod",str(audio)],check=True)
        checks=self.h.audio_checks([audio],dict(runtime_min=400))
        self.assertEqual([c["status"] for c in checks],["ok","warn","warn"])


if __name__=="__main__":
    unittest.main(verbosity=2)

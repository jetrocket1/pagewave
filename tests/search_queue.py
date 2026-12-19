"""Offline regression tests for the Pagewave search queue. Run with python -B tests/search_queue.py."""
import importlib.util
from pathlib import Path
import sys
import threading
from types import SimpleNamespace
import time
import unittest
from unittest.mock import Mock, patch


def adapter():
    # Load the real request handler with no server, credentials, DB or network.
    spec = importlib.util.spec_from_file_location("abw.pagewave_approvals",
        Path(__file__).resolve().parents[1] / "pi/wizarrd/pagewave_approvals.py")
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {"abw": Mock(), "fastapi.responses": Mock()}), \
            patch.object(Path, "read_text", return_value="0"*64):
        with patch.dict("os.environ",PAGEWAVE_MAINTENANCE="0"):
            spec.loader.exec_module(module)
    module.pagewave_controls.ACTIONS = set()
    return module


a = adapter()


def catalogue(query, user=1):
    return a.handle(dict(op="catalogue", book=0, query=query), user)


def wait(job, user=1):
    for _ in range(300):
        status = a.handle(dict(op="singleStatus", book=0, ticket=job["ticket"]), user)
        if status["state"] != "searching":
            return status
        time.sleep(.01)
    raise AssertionError("Search failed to complete")


class Allowance(unittest.TestCase):
    def setUp(self):
        self.item = dict(id=2,fields=[dict(name="baseSettings.grabLimit",value=2),
                                      dict(name="baseSettings.limitsUnit",value=0)])
        self.now = 1735776000  # 2025-01-02 UTC

    def test_rolling_window_and_lowered_cap(self):
        def event(t):
            return dict(indexerId=2,eventType="releaseGrabbed",date=t)
        records = [event("2025-01-01T00:05:00Z"),event("2025-01-01T00:00:00Z"),
                   event("2025-01-01T23:00:00-00:00"),event("2025-01-01T00:00:05Z")]
        read = Mock(return_value=records)
        self.assertEqual(a.quota(self.item,read,self.now),
                         dict(status="limited",limit=2,hours=24,left=0,nextIn=300))
        read.assert_called_once_with(2,2)
        self.assertEqual(a.quota(self.item,read,self.now+300)["left"],1)
        self.item["fields"][1]["value"]=1
        self.assertEqual(a.quota(self.item,read,self.now)["nextIn"],0)
        self.assertEqual(a.quota(self.item,read,self.now)["left"],2)
        records[0]["indexerId"]=5
        with self.assertRaises(ValueError):
            a.quota(self.item,read,self.now)

    def test_unlimited_and_unknown(self):
        self.item["fields"][0]["value"]=None
        self.assertEqual(a.quota(self.item,None,self.now),dict(status="uncapped"))
        with patch.object(a,"allowances",side_effect=RuntimeError("private URL")):
            self.assertEqual(a.handle(dict(op="allowance"),2),dict(state="unavailable"))

    def test_limited_fetch_is_not_an_uncertain_handoff(self):
        class IndexerLocked(ValueError):pass
        job=dict(ticket="limit",state="sending",book=0,single={"title":"Test"})
        with patch.object(a.torrent,"IndexerLocked",IndexerLocked), \
             patch.object(a.singles,"context",return_value=({},[])), \
             patch.object(a.singles,"queue",side_effect=IndexerLocked("private URL")) as send:
            a.worker(job,{"title":"Test"})
            self.assertEqual(send.call_count,1)
            self.assertEqual(a.snapshot(job)["state"],"blocked")
            self.assertEqual(a.snapshot(job)["issue"],"limited")
            self.assertNotIn("private",str(a.snapshot(job)))


class Cooldowns(unittest.TestCase):
    def setUp(self):
        a.JOBS.clear()
        a.HELD.clear()
        a._WATCH.clear()
        a._RECENT.clear()
        a.torrent.config.TORRENT_INDEXER_IDS=[4]
        self.row=dict(sourceId=4,source="Demo",availability="paused",cooldown=300,status="limited",left=15)
        self.hit=dict(sourceId=4,indexer="Demo",guid="private-guid",title="Edition",size=12345,
                      verdict="sicher",source="audiobookbay")
        a.torrent._releases={"private-guid":(time.time(),dict(indexerId=4,downloadUrl="private-url"))}
        a.JOBS["t"]=dict(book=0,user=1,state="ready",ticket="t",single=dict(asin="abc",title="Book",author="Author"),
                         choices={"c":self.hit},until=time.monotonic()+600)
        self.msg=dict(book=0,ticket="t",choice="c")

    def test_cause_and_recovery(self):
        states=[dict(indexerId=4,disabledTill="2025-01-02T00:05:00Z",mostRecentFailure="2025-01-02T00:00:00Z")]
        client=Mock()
        event=dict(indexerId=4,date="2025-01-02T00:00:00Z",successful=False,
                   data=dict(message="private-url timed out secret"))
        client.get.return_value.raise_for_status.return_value.json.return_value=[event]
        paused=a.source_status(client,4,states,1735776000)
        self.assertEqual(paused,dict(availability="paused",cooldown=300,reason="Source timed out"))
        self.assertEqual(a.source_status(client,4,states,1735776300)["availability"],"ready")
        a.observe([self.row])
        for fields in (dict(availability="unknown"),dict(availability="ready",left=0)):
            row=dict(self.row,**fields)
            a.observe([row])
            self.assertNotIn("recovery",row)
        ready=dict(self.row,availability="ready")
        a.observe([ready])
        key=ready.pop("recovery")
        a.observe([ready])
        self.assertEqual(ready["recovery"],key)

    def test_pause_saves_without_submitting(self):
        with patch.object(a,"allowances",return_value=[self.row]),patch.object(a.singles,"queue") as send:
            reply=a.handle(dict(self.msg,op="approveSingle"),1)
            self.assertEqual(reply["state"],"blocked")
            self.assertIn("Saved recordings",reply["message"])
            self.assertFalse(send.called)
            saved=a.handle(dict(op="allowance"),1)["saved"]
            self.assertEqual(a.saved_list(2),[])
            self.assertNotIn("private",str(saved))
            req=dict(op="resumeRecording",ticket=saved[0]["ticket"])
            with self.assertRaises(a.Changed):
                a.handle(req,2)
            a.singles.duplicate.return_value=False
            a.singles.context.return_value=(dict(id=0,title="Book",author="Author",asin="abc"),[])
            a.search.scoring.score.return_value={}
            a.JOBS.clear()
            result=a.handle(req,1)
            self.assertEqual(result["rows"][0]["title"],"Edition")
            self.assertNotIn("private",str(result))
            self.assertFalse(send.called)
            self.assertEqual(a.handle(dict(req,op="forgetRecording"),1)["state"],"forgotten")
            self.assertFalse(a.saved_list(1))

    def test_expiry(self):
        self.assertEqual(a.handle(dict(self.msg,op="saveRecording"),1)["state"],"saved")
        next(iter(a.HELD.values()))["until"]=0
        self.assertEqual(a.saved_list(1),[])


class Searches(unittest.TestCase):
    def setUp(self):
        a.JOBS.clear()
        a.search.rejected_reasons.return_value=[]
        a.singles.catalogue = Mock(return_value=dict(state="catalogue", choices={}, rows=[]))

    def test_partial_recording_search_can_recover(self):
        single=dict(asin="fixture")
        a.JOBS["old"]=dict(state="ready",partial=True,rows=[],single=single,user=1,until=time.monotonic()+100)
        a.JOBS["cat"]=dict(state="catalogue",choices={"pick":single},user=1,until=time.monotonic()+100)
        with patch.object(a.singles,"duplicate",return_value=False),patch.object(a,"start_search",return_value={"state":"searching"}) as start:
            self.assertEqual(a.handle(dict(op="recordings",ticket="cat",choice="pick",book=0),1)["state"],"searching")
            start.assert_called_once()

    def test_monitor_privacy_and_expiry(self):
        import json
        monitor=Mock()
        monitor.read_bytes.return_value=json.dumps(dict(status="busy",updated=1000,server="UK#7",site=True,
            last="switched",at=900,**{"from":"private-url","credential":"secret"})).encode()
        with patch.object(a,"MONITOR",monitor),patch.object(a.time,"time",return_value=1010) as now:
            result=a.vpn_report()
            self.assertIn("UK#7",result["vpnDetail"])
            self.assertIn("Waiting",result["vpnDetail"])
            self.assertNotIn("secret",str(result))
            self.assertNotIn("private-url",str(result))
            now.return_value=1300
            self.assertIn("overdue",a.vpn_report()["vpnDetail"])

    def test_reopened_search_and_independent_queries(self):
        started, release = threading.Event(), threading.Event()
        def slow(query):
            if query=="Amber":
                started.set()
                release.wait(4)
            return dict(state="catalogue", choices={}, rows=[query])
        a.singles.catalogue.side_effect = slow
        first = catalogue("Amber")
        try:
            self.assertTrue(started.wait(1))
            self.assertEqual(catalogue(" Amber "), first)
            second = catalogue("Blue")
            self.assertEqual(wait(second)["rows"], ["Blue"])
            private = catalogue("Amber", 2)
            self.assertNotEqual(private["ticket"], first["ticket"])
            with self.assertRaises(a.Changed):
                a.handle(dict(op="singleStatus", book=0, ticket=first["ticket"]), 2)
        finally:
            release.set()
            wait(first)
        wait(private, 2)
        self.assertEqual(a.singles.catalogue.call_count, 3)

    def test_completed_history_does_not_lock_search_or_discard_active_tickets(self):
        deadline = time.monotonic()+600
        a.JOBS["approval"]=dict(user=1,book=0,state="sending",until=deadline)
        for i in range(39):
            a.JOBS[str(i)]=dict(user=1,book=0,state="catalogue",until=deadline+i,choices={})
        fresh=catalogue("Fresh")
        self.assertEqual(fresh["state"],"searching")
        self.assertEqual(wait(fresh)["state"],"catalogue")
        self.assertIn("approval",a.JOBS)
        self.assertIn("38",a.JOBS)
        self.assertLessEqual(len(a.JOBS),40)

    def test_mixed_catalogue_and_missing_volume(self):
        a.JOBS["old"]=dict(user=1,book=0,state="catalogue",until=time.monotonic()+600)
        book=dict(id=41,asin="fixture",edition_id=2,title="Ocean",author="Lee",sequence="1")
        with patch.object(a,"missing",return_value=(book,[])), patch.object(a,"recordings",return_value=dict(state="ready",rows=[],choices={},partial=False)):
            a.search._ask.return_value=([],[],[])
            response=a.handle(dict(op="start", book=41, asin="fixture"),1)
            self.assertEqual(response["state"],"searching")
            for _ in range(100):
                data=a.handle(dict(op="poll",book=41,ticket=response["ticket"]),1)
                if data["state"]!="searching":
                    break
                time.sleep(.01)
            self.assertEqual(data["state"],"ready")


    def test_partial_timeout_and_selective_retry(self):
        book=dict(id=77,asin="test",edition_id=4,title="Amber",author="Test",sequence="1")
        started,release=threading.Event(),threading.Event()
        calls=[]
        def lookup(job,i,*args):
            calls.append(i)
            if i==2 and calls.count(2)==1:
                started.set()
                release.wait(3)
                job["sources"][i]["status"]="timeout"
                return []
            job["sources"][i]["status"]="done"
            return [dict(source="audiobookbay",guid=str(i),title="Edition "+str(i),size=10)]
        t=SimpleNamespace(config=SimpleNamespace(TORRENT_INDEXER_IDS=[1,2]),locks=lambda:{},
                          name=lambda i:"Source "+str(i),known=lambda g:True)
        with patch.object(a,"missing",return_value=(book,[])),patch.object(a,"torrent",t),patch.object(a,"lookup",lookup):
            a.search.scoring.score.return_value=dict(verdict="sicher")
            a.search._rank.side_effect=lambda row:row["title"]
            result=a.handle(dict(op="start",book=77,asin="test"),1)
            msg=dict(book=77,ticket=result["ticket"],op="poll")
            try:
                self.assertTrue(started.wait(1))
                for _ in range(100):
                    info=a.handle(msg,1)
                    if info.get("rows"):break
                    time.sleep(.01)
                self.assertEqual(info["state"],"searching")
                self.assertNotIn("choice",info["rows"][0])
                self.assertNotIn("guid",info["rows"][0])
                with patch.object(a,"service_check",return_value={}):
                    self.assertFalse(a.handle(dict(op="searchHealth"),2)["rows"])
                with self.assertRaises(a.Changed):
                    a.handle(dict(msg,op="stopSearch"),2)
            finally:
                release.set()
            def finish():
                for _ in range(100):
                    state=a.handle(msg,1)
                    if state["state"]!="searching":return state
                    time.sleep(.01)
                self.fail("Search unfinished")
            self.assertTrue(finish()["partial"])
            msg["ticket"]=a.handle(dict(msg,op="retrySources"),1)["ticket"]
            final=finish()
            self.assertEqual(len(final["rows"]),2)
            self.assertFalse(final["partial"])
            self.assertEqual(calls.count(1),1)
            self.assertEqual(calls.count(2),2)

    def test_source_request_privacy_and_pacing(self):
        job=dict(deadline=time.monotonic()+2,state="searching",sources={4:dict(name="Test")})
        config=SimpleNamespace(TORRENT_PACED_IDS=[4],secret=lambda k:"fixture",PROWLARR_URL="http://fixture")
        t=SimpleNamespace(config=config,_slot=Mock(return_value=None),remember=Mock())
        http=Mock()
        http.TimeoutException=TimeoutError
        http.NetworkError=ConnectionError
        client=http.Client.return_value
        client.__enter__=Mock(return_value=client)
        client.__exit__=Mock(return_value=False)
        client.get.return_value.raise_for_status.return_value.json.return_value=[
            dict(indexerId=4,protocol="torrent",guid="private",title="Edition",downloadUrl="private-url"),
            dict(indexerId=7,protocol="torrent",guid="invalid",title="Other")]
        with patch.dict(sys.modules,{"httpx":http}),patch.object(a,"torrent",t),patch.object(a,"source_paused",return_value=False),patch.dict(a.SOURCE_GATES,{},clear=True),patch.object(a,"SEARCH_GAP",0):
            hits=a.lookup(job,4,["first","second"],lambda rows:True)
            self.assertEqual(len(hits),1)
            self.assertEqual(client.get.call_args.kwargs["params"]["indexerIds"],[4])
            t._slot.assert_called_once()
            self.assertNotIn("private",str(job))
            err=Exception("sensitive URL")
            err.response=SimpleNamespace(status_code=429)
            client.get.side_effect=err
            a.lookup(job,4,["term"],lambda rows:False)
            self.assertEqual(job["sources"][4]["status"],"limited")
            self.assertNotIn("sensitive",str(job))

    def test_shared_source_gate_and_cache(self):
        config=SimpleNamespace(TORRENT_PACED_IDS=[],secret=lambda k:"fixture",PROWLARR_URL="http://fixture")
        t=SimpleNamespace(config=config,remember=Mock(),known=lambda g:True)
        http=Mock()
        client=http.Client.return_value
        client.__enter__=Mock(return_value=client)
        client.__exit__=Mock(return_value=False)
        searches=[]
        first=threading.Event()
        release=threading.Event()
        def request(url,**kw):
            reply=Mock()
            data=[]
            if url.endswith("/search"):
                searches.append(kw["params"]["query"])
                first.set()
                release.wait(2)
                data=[dict(indexerId=14,protocol="torrent",guid="id",title="Book")]
            reply.raise_for_status.return_value.json.return_value=data
            return reply
        client.get.side_effect=request
        def run():
            job=dict(deadline=time.monotonic()+4,state="searching",sources={14:dict(name="Test")})
            return a.lookup(job,14,["Book"," BOOK  "],lambda rows:False)
        from concurrent.futures import ThreadPoolExecutor
        with patch.dict(sys.modules,{"httpx":http}),patch.object(a,"torrent",t),patch.dict(a.SOURCE_GATES,{},clear=True),ThreadPoolExecutor(2) as pool:
            one=pool.submit(run)
            self.assertTrue(first.wait(2))
            two=pool.submit(run)
            release.set()
            first_hit=one.result()[0]
            first_hit["verdict"]="changed"
            self.assertNotIn("verdict",two.result()[0])
            self.assertEqual(searches,["Book"])
            self.assertGreater(a.source_gate(14).next_at,time.monotonic())

    def test_search_timeout_is_not_replayed_and_pause_is_not_empty(self):
        config=SimpleNamespace(TORRENT_PACED_IDS=[],secret=lambda k:"fixture",PROWLARR_URL="http://fixture")
        http=Mock()
        http.TimeoutException=TimeoutError
        http.NetworkError=ConnectionError
        client=http.Client.return_value
        client.__enter__=Mock(return_value=client)
        client.__exit__=Mock(return_value=False)
        def run():
            job=dict(deadline=time.monotonic()+90,state="searching",sources={11:dict(name="Test")})
            self.assertEqual(a.lookup(job,11,["term","other"],lambda rows:False),[])
            return job["sources"][11]["status"]
        def reply(data):
            r=Mock()
            r.raise_for_status.return_value.json.return_value=data
            return r
        with patch.dict(sys.modules,{"httpx":http}),patch.object(a,"torrent",SimpleNamespace(config=config)),patch.dict(a.SOURCE_GATES,{},clear=True):
            paused=reply([dict(indexerId=11,disabledTill="2099-01-01T00:05:00Z")])
            client.get.side_effect=[reply([]),TimeoutError("sensitive"),paused,reply([]),reply([]),paused]
            self.assertEqual(run(),"timeout")
            self.assertEqual(run(),"timeout")
            self.assertEqual(client.get.call_count,2)
            a.source_gate(11).next_at=0
            self.assertEqual(run(),"paused")
            self.assertEqual(run(),"paused")
            self.assertEqual(client.get.call_count,6)
            self.assertEqual(a.cause(dict(message="Connection reset by peer")),"Source connection reset")

    def test_expiry_and_cancel_ignore_late_results(self):
        done=threading.Event()
        a.singles.catalogue.side_effect=lambda q: done.wait(3) and {"state":"catalogue","rows":[q]}
        try:
            for action,expected in [("stopSearch","cancelled"),("singleStatus","timeout")]:
                ticket=catalogue(action)["ticket"]
                if expected=="timeout":
                    a.JOBS[ticket]["deadline"]=time.monotonic()-1
                self.assertEqual(a.handle(dict(op=action,ticket=ticket,book=0),1)["state"],expected)
        finally:
            done.set()
        time.sleep(.04)
        self.assertEqual({j["state"] for j in a.JOBS.values()},{"cancelled","timeout"})


class Guidance(unittest.TestCase):
    def test_current_checks(self):
        good=dict(manager="online",vpn="healthy",monitor="ok",vpnDetail="Status")
        self.assertIsNone(a.attention(good))
        self.assertIn("VPN",a.attention(dict(good,vpn="offline"))[0])
        self.assertIn("monitor",a.attention(dict(good,monitor="hold"))[0])
        self.assertIn("Prowlarr",a.attention(dict(good,manager="auth"))[0])
        self.assertIn("paused",a.attention(good,[dict(name="test",text="Cooldown")])[0])
        self.assertIn("Library",a.attention(good,issues=[{}])[0])


if __name__=="__main__":
    unittest.main()
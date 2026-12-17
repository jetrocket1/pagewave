"""Offline regression tests for the Pagewave search queue. Run with python -B tests/search_queue.py."""
import importlib.util
from pathlib import Path
import sys
import threading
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


class Searches(unittest.TestCase):
    def setUp(self):
        a.JOBS.clear()
        a.singles.catalogue = Mock(return_value=dict(state="catalogue", choices={}, rows=[]))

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
        with patch.object(a,"missing",return_value=(book,[])):
            a.search._ask.return_value=([],[],[])
            response=a.handle(dict(op="start", book=41, asin="fixture"),1)
            self.assertEqual(response["state"],"searching")
            for _ in range(100):
                data=a.handle(dict(op="poll",book=41,ticket=response["ticket"]),1)
                if data["state"]!="searching":
                    break
                time.sleep(.01)
            self.assertEqual(data["state"],"ready")


if __name__=="__main__":
    unittest.main()
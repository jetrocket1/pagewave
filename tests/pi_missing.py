"""Loopback-only Wizarrd fixture for Companion tests."""
import base64
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import threading

from missing import Bridge

CONFIG = dict(api="abw_"+"x"*43, pair="ab"*32, owner="user", username="reader")


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        raw = self.rfile.read(int(self.headers["Content-Length"]))
        bridge = self.server.bridge
        assert self.path == "/api/pagewave/release"
        assert self.headers["X-Api-Key"] == CONFIG["api"]
        assert hmac.compare_digest(bridge.sign(raw), self.headers["X-Pagewave-Signature"])
        msg = json.loads(raw)
        data = json.dumps(dict(self.result(msg), nonce=msg["nonce"])).encode()
        payload = json.dumps(dict(data=base64.b64encode(data).decode(), mac=bridge.sign(data))).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def result(self, msg):
        op = msg["op"]
        if op in ("saveRecording","resumeRecording","forgetRecording"):
            assert msg["ticket"]=="7"*32
            if op=="saveRecording":
                assert msg["book"]==0 and msg["choice"]=="8"*32
            return dict(state=op)
        if op=="cleanupStatus":
            return dict(state=op,cleanup=dict(ids=["fixture-ready"],size=1048576))
        if op=="approveCleanupBatch":
            assert msg["ticket"]=="d"*32
            return dict(state="cleanup",busy=True)
        if op=="cleanupList":
            return dict(state="cleanup",hours=24,rows=[])
        if op=="cleanupHours":
            assert msg["book"]==72
            return dict(state="cleanup",hours=msg["book"])
        if op=="approveCleanup":
            assert msg["ticket"]=="c"*32
            return dict(state="cleanup",busy=True)
        if op == "allowance":
            return dict(state="allowance",rows=[dict(source="Test source",status="limited",
                        availability="ready",left=16,limit=24,hours=24,nextIn=3662)])
        if op == "gaps":
            return dict(state="gaps", rows=[
                dict(anchors=["story"], series="The Glasshouse", books=[
                    dict(book="12", volume="2", title="A Green Door", author="A Writer", status="missing", asin="B000000012"),
                    dict(book="13", volume="3", title="The Orchard", status="upcoming", date="2099-01-01")]),
                dict(anchors=["private"], series="Hidden", books=[])])
        if op == "activity":
            return dict(state="activity", rows=self.server.rows)
        if op == "catalogue":
            assert msg["query"] == "Amber"
            return dict(state="catalogue", ticket="a"*32, rows=[
                dict(title="An Amber Window", author="Della Grove", narrator="Lee Moss", lang="en",
                     series="Amber Coast", volume="2.5", minutes=630, choice="b"*32, genres=["Fantasy"], rating=4.7, ratings=123,
                     subtitle="A novel", cover="/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDTooor+RD9dP/Z")])
        if op == "start":
            assert msg["book"] == 12 and msg["asin"] == "B000000012"
            return dict(state="ready", ticket="a"*32, rows=[
                dict(title="A Green Door", confident=True, size=200000000, source="Demo", choice="a"*32)])
        if op == "recordings":
            assert msg["choice"] == "b"*32 and msg["ticket"] == "a"*32
            return dict(state="ready", ticket="c"*32, rows=[
                dict(title="An Amber Window <M4B>", confident=True, matchScore=85, matchDetails="Title and author match", size=320000000, source="Demo", choice="d"*32)])
        if op == "approveSingle":
            assert msg["choice"] == "d"*32 and msg["ticket"] == "c"*32 and not self.server.rows
            self.server.rows.append(dict(book="34", single=True, title="An Amber Window",
                                         author="Della Grove", status="verified", ready=True))
            return dict(state="queued")
        if op == "reviewImport":
            assert msg["book"] == 34
            return dict(state="checking",ticket="e"*32,track=126,total=308,eta=121)
        if op == "importStatus":
            assert msg["book"]==34 and msg["ticket"]=="e"*32
            return dict(state="review", ticket="e"*32, choice="f"*32,
                        details=dict(title="An Amber Window", author="Della Grove", narrator="Lee Moss",
                                     release="Unabridged", cached=True, size=320000000, files=1, audio=1, warning=True,
                                     destination="Della Grove/An Amber Window", source="Demo",
                                     checks=[dict(status="warn",name="Runtime",text="Check this edition")]))
        if op == "approveImport":
            assert msg["ticket"] == "e"*32 and msg["choice"] == "f"*32 and msg["book"] == 34
            self.server.rows.clear()
            return dict(state="imported")
        raise AssertionError(op)


def setup():
    server = ThreadingHTTPServer(("127.0.0.1", 0), Fixture)
    server.bridge = Bridge(CONFIG, server.server_port)
    server.rows = []
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server.bridge

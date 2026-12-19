"""Loopback Audiobookshelf and Pagewave integration tests. Use --ui after build.ps1 -Test."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import http.client
import json
import ipaddress
import os
import re
import subprocess
import sys
import threading
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, os.environ.get("PAGEWAVE_PI_PACKAGE", str(ROOT / "pi")))
import pagewave
import extra_source


def public_fixture(query):
    if query:
        assert query == "An Amber Window"
        return "ok", []
    return "ok", [dict(title="An Amber Window <sample>", format="M4B", size=1048576)]


extra_source._fetch = public_fixture


class Shelf(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def send(self, obj, code=200):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/login":
            login = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            if login != {"username": "reader", "password": "fixture"}:
                return self.send({}, 401)
            return self.send({"user": {"id":"user", "username":"reader", "accessToken":"expired",
                                       "refreshToken":"privateRefresh"}})
        if self.path == "/auth/refresh":
            # Consume the POST before closing the loopback connection. An unread
            # body can cause a TCP reset on Windows during repeated restarts.
            assert json.loads(self.rfile.read(int(self.headers["Content-Length"]))) == {}
            if self.headers.get("x-refresh-token") != getattr(self.server, "refresh", "privateRefresh"):
                return self.send({}, 401)
            if getattr(self.server, "offline", False):
                return self.send({}, 503)
            user = dict(id=getattr(self.server, "identity", "user"), username="reader", accessToken="privateAccess")
            if getattr(self.server, "rotate", False):
                self.server.refresh = user["refreshToken"] = self.server.refresh + "R"
            return self.send({"user": user})
        if self.headers.get("Authorization") != "Bearer privateAccess":
            return self.send({}, 401)
        if self.path == "/api/me":
            return self.send({"id":"user","username":"reader","mediaProgress":[self.server.row]})
        if self.path == "/api/me/progress/story":
            if self.command == "PATCH":
                data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                if "finishedAt" in data:
                    assert set(data) == {"finishedAt"}
                    self.server.row.update(data, lastUpdate=self.server.row["lastUpdate"]+1)
                else:
                    self.server.row = dict(data, libraryItemId="story", lastUpdate=self.server.row["lastUpdate"]+1)
            return self.send(self.server.row)
        if self.path == "/api/libraries":
            return self.send({"libraries":[{"id":"a","mediaType":"book"},{"id":"b","mediaType":"podcast"}]})
        if self.path.startswith("/api/libraries/a/items?"):
            return self.send({"total":1,"results":[{"id":"story","media":{"coverPath":None,"duration":84,"metadata":{
                "title":"The Glasshouse","seriesName":"The Archive #4","authorName":"A Writer","narratorName":"L Banks"}}}]})
        if self.path == "/api/items/story?expanded=1":
            return self.send({"media":{"audioFiles":[{"ino":"second","index":2,"duration":42},
                                                       {"ino":"first","index":1,"duration":42}],
                                       "chapters":[{"title":"Beginning","start":0},{"title":"Return","start":42}]}})
        if self.path in ("/api/items/story/file/first","/api/items/story/file/second"):
            data = self.server.audio
            span = self.headers.get("Range")
            self.send_response(206 if span else 200)
            self.send_header("Content-Type","audio/mp4")
            self.send_header("Accept-Ranges","bytes")
            if span:
                a,b = span[6:].split("-")
                start,end = int(a or 0), min(len(data)-1,int(b or len(data)-1))
                self.send_header("Content-Range",f"bytes {start}-{end}/{len(data)}")
                data = data[start:end+1]
            self.send_header("Content-Length",str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        self.send({},404)

    do_POST = do_PATCH = do_GET


def main():
    upstream = ThreadingHTTPServer(("127.0.0.1",0),Shelf)
    upstream.audio = (ROOT/"build/fixtures/Glasshouse #1.m4b").read_bytes() if "--ui" in sys.argv else b"0123456789"
    upstream.row = dict(libraryItemId="story",currentTime=15,isFinished=False,lastUpdate=1764100000000)
    storage = tempfile.TemporaryDirectory()
    directory = Path(storage.name) / "sessions"
    def companion():
        return pagewave.HomeServer(("127.0.0.1",0),upstream.server_port,ipaddress.ip_network("127.0.0.0/8"), directory)

    server = companion()
    import pi_missing
    server.bridge = pi_missing.setup()
    for s in (server,upstream):
        threading.Thread(target=s.serve_forever,daemon=True).start()
    cookie = ""
    origin = "http://"+server.authority

    def call(path, body=None, expect=200, **extra):
        nonlocal cookie
        c = http.client.HTTPConnection(*server.server_address,timeout=6)
        c.request("POST" if body is not None else "GET",path,body,{"Origin":origin,"Cookie":cookie,**extra})
        res = c.getresponse()
        data = res.read()
        assert res.status == expect,(path,res.status,expect)
        if res.getheader("Set-Cookie"):
            cookie = res.getheader("Set-Cookie").split(";")[0]
        if not path.startswith("/audio/"):
            assert b"privateAccess" not in data and b"privateRefresh" not in data
        c.close()
        return data

    import gzip
    c = http.client.HTTPConnection(*server.server_address, timeout=6)
    c.request("GET", "/companion.js", headers={"Accept-Encoding": "br, gzip"})
    r = c.getresponse()
    tag = r.getheader("ETag")
    packed = r.read()
    c.close()
    raw = call("/companion.js")
    assert tag and r.getheader("Vary") == "Accept-Encoding" and r.getheader("Content-Encoding") == "gzip"
    assert gzip.decompress(packed) == raw and len(packed) < len(raw)
    assert call("/companion.js", **{"Accept-Encoding": "gzip;q=0"}) == raw
    assert call("/companion.js", expect=304, **{"If-None-Match": tag}) == b""
    print("PASS Companion JS bytes", len(raw), "gzip", len(packed), "unchanged response body 0")

    def native(expect, action="gaps", route="/native-missing", fields=None, **headers):
        c = http.client.HTTPConnection(*server.server_address, timeout=6)
        c.request("POST", route, json.dumps(dict(action=action, **(fields or {}))),
                  {"Content-Type": "application/json", "Authorization": "Bearer privateAccess", **headers})
        res = c.getresponse()
        data = res.read()
        assert res.status == expect, (action, res.status, expect)
        assert not res.getheader("Set-Cookie") and b"privateAccess" not in data
        c.close()
        return json.loads(data)

    assert len(native(200)["rows"]) == 1 and not server.sessions
    native(401, Authorization="Bearer expired")
    native(401, Authorization="")
    native(403, Origin=origin)
    native(403, Cookie="x=y")
    native(403, Host="wrong.test")
    native(403, **{"Sec-Fetch-Site":"same-origin"})
    native(400, "unknown")
    lookup = dict(query="An Amber Window", live=False)
    native(400, "externalSearch", fields=dict(lookup, choice="untrusted"))
    native(400, "externalSearch", fields=dict(lookup, live=1))
    assert native(200, "externalSearch", fields=lookup)["rows"][0]["format"] == "M4B"
    assert native(200, "externalSearch", fields=dict(lookup, live=True)) == dict(state="external", rows=[])
    print("PASS owner-only native shelf and live lookup")
    assert native(200,"cleanupList")["hours"]==24
    assert native(200,"cleanupHours",fields=dict(book=72))["hours"]==72
    native(400,"cleanupHours",fields=dict(book=False))
    native(400,"approveCleanup",fields=dict(ticket="../bad"))
    assert native(200,"approveCleanup",fields=dict(ticket="c"*32))["busy"]
    assert native(200,"cleanupStatus")["cleanup"]["ids"]==["fixture-ready"]
    native(400,"approveCleanupBatch",fields=dict(ticket="all"))
    assert native(200,"approveCleanupBatch",fields=dict(ticket="d"*32))["busy"]
    for action in ("saveRecording","resumeRecording","forgetRecording"):
        native(400,action,fields=dict(ticket="bad"))
        assert native(200,action,fields=dict(ticket="7"*32,choice="8"*32))["state"]==action
    print("PASS signed recording choices and cleanup requests")
    server.bridge.name = "someone"
    native(403, "externalSearch", fields=lookup)
    native(403)
    server.bridge.name = "reader"
    server.bridge.owner = "other"
    native(403,"approveCleanup",fields=dict(ticket="c"*32))
    native(403)
    server.bridge.owner = "user"
    call("/books/owner",expect=401)
    call("/",Host="wrong.test",expect=403)
    assert json.loads(call("/login","{}",403,Origin="null")) == {"error":"origin"}
    call("/login","{}",403,Origin="http://wrong.test")
    call("/login","{}",403,**{"Sec-Fetch-Site":"cross-site"})
    call("/login",'{"username":"reader","password":"incorrect"}',401)
    call("/login",'{"username":"reader","password":"fixture"}')
    entry = json.loads(call("/books/owner"))[0]
    assert entry["series"] == "The Archive" and entry["volume"] == 4
    alias = entry["id"]
    def shared(action, **kwargs):
        return json.loads(call("/journey", json.dumps(dict(action=action, **kwargs))))
    def phone_journal(edit=None, rev=""):
        return shared("journal", books=[[alias, rev]], edit=edit)["journals"][0]

    def pc_journal(edit=None):
        return native(200, "journal", "/native-journey", dict(books=[["story", ""]],edit=edit))["journals"][0]

    assert phone_journal() is None
    mark = dict(id="a"*32, at=15750, created=123, note="A note")
    seed = dict(mark, op="seed", nonce="1"*32, excerpt="keep private", section=2, word=32)
    assert pc_journal(seed)["marks"] == [mark]
    assert phone_journal()["marks"] == [mark]
    later = dict(mark, op="put", note="later edit", nonce="2"*32)
    edited = phone_journal(later)
    assert phone_journal(rev=edited["rev"]) is None
    pc_journal(dict(mark, op="put", note="newest", nonce="3"*32))
    assert phone_journal(later)["marks"][0]["note"] == "newest"
    assert phone_journal(dict(op="dnf",value=True,nonce="4"*32))["dnf"]
    assert not pc_journal(dict(op="dnf",value=False,nonce="5"*32))["dnf"]
    assert not phone_journal(dict(op="initial",value=True,nonce="6"*32))["dnf"]
    assert pc_journal(dict(op="delete",id=mark["id"],nonce="7"*32))["marks"] == []
    assert phone_journal(dict(seed,nonce="8"*32))["marks"] == []
    native(400,"journal","/native-journey",dict(books=[["story",""]],edit=dict(later,nonce="9"*32,note="x"*501)))
    call("/journey", json.dumps(dict(action="journal",books=[["story",""]])),404)
    print("PASS bookmark merge, note privacy, retries, DNF, undo and tombstones")

    def phone_rating(score, base=0, rev=""):
        return shared("ratings", rows=[[alias, score, base, rev]])["rows"][0]

    def pc_rating(score, base=0, rev=""):
        fields = dict(rows=[["story", score, base, rev]])
        return native(200, "ratings", "/native-journey", fields)["rows"][0]

    assert phone_rating(0) == [0, "", False]
    first = pc_rating(17)
    assert first[0] == 17 and first[1] and not first[2]
    assert phone_rating(0) == first == pc_rating(17)
    assert phone_rating(18) == [17, first[1], True]
    agreed = phone_rating(18, 17, first[1])
    assert agreed[0] == 18 and not agreed[2]
    assert pc_rating(17, 17, first[1]) == agreed
    assert pc_rating(19, 17, first[1]) == [18, agreed[1], True]
    cleared = pc_rating(0, 18, agreed[1])
    assert cleared[0] == 0 and cleared[1] and not cleared[2]
    assert phone_rating(18, 18, agreed[1]) == cleared
    assert phone_rating(18) == [0, cleared[1], True]
    for bad in (-1, 25, 1.5, True, "9"):
        call("/journey", json.dumps(dict(action="ratings", rows=[[alias, bad, 0, ""]])),400)
    call("/journey", json.dumps(dict(action="ratings", rows=[[alias, 24, 0, cleared[1]],
                                                             ["unknown", 1, 0, ""]])),404)
    assert pc_rating(0) == cleared
    assert not shared("status")["enabled"]
    stamp = shared("enable")["since"]
    visit = dict(id="a"*32, book=alias, elapsed=2500, media=3750, start=stamp)
    shared("record", **visit)
    shared("record", **visit)
    shared("record", **dict(visit, elapsed=2000))
    totals = shared("report")
    assert totals["devices"][0]["elapsed"] == 2500 and totals["devices"][0]["device"] == "Companion"
    assert "book" not in totals["top"][0]
    native(403, "report", "/native-journey", Origin=origin)
    native(401, "report", "/native-journey", Authorization="Bearer expired")
    for i, device in enumerate(["Android", "Fire TV", "Windows"]):
        fields = dict(visit, id=str(i)*32, device=device, book="server-book")
        assert native(200, "record", "/native-journey", fields)["enabled"]
    assert len(shared("report")["devices"]) == 4
    assert len(native(200, "report", "/native-journey")["devices"]) == 4
    call("/journey", json.dumps(dict(visit,action="record",media=-1)),400)
    call("/journey", json.dumps(dict(visit,action="record",book="unknown")),404)
    call("/journey", '{"action":"report"}',403,Origin="null")
    assert not shared("disable")["enabled"]
    assert not shared("record", **visit)["enabled"]
    shared("enable")
    assert shared("report")["devices"][0]["sessions"] == 1
    assert not shared("erase")["enabled"]
    assert pc_rating(0) == cleared
    assert json.loads(call("/book/"+alias))["pos"] == 15000
    assert len(json.loads(call("/missing",'{"action":"gaps"}'))["rows"]) == 1
    call("/missing",'{"action":"gaps"}',403,Origin="null")
    call("/missing",'{"action":"unknown"}',400)
    server.bridge.owner = "unrelated"
    call("/journey", '{"action":"report"}',403)
    call("/missing",'{"action":"gaps"}',403)
    assert not json.loads(call("/profiles"))[0]["missing"]
    server.bridge.owner = "user"
    assert json.loads(call("/missing",'{"action":"start","book":"99"}'))["state"]=="changed"
    server.bridge = None
    call("/missing",'{"action":"gaps"}',403)
    assert b"/missing.js" not in call("/")
    server.bridge = pi_missing.setup()
    call("/audio/"+alias+"/2",expect=404)
    assert call("/audio/"+alias+"/1",expect=206,Range="bytes=0-1") == upstream.audio[:2]
    call("/audio/"+alias+"/0",expect=416,Range="bytes=0-1,2-3")
    endpoint = "/position/"+alias
    call(endpoint,"15000,19000,0,1764100000000,0",403,Origin="null")
    assert upstream.row["currentTime"] == 15
    call(endpoint,"15000,19000,0,1764100000000,0")
    assert upstream.row["currentTime"] == 19
    call(endpoint,"15000,10000,0,1764100000000,0",409)
    assert upstream.row["currentTime"] == 19
    call(endpoint,"19000,84000,1,1764100000001,0")
    assert upstream.row["isFinished"] and upstream.row["progress"] == 1
    upstream.row["ebookProgress"] = .42
    edit = "/finish/"+alias
    fields = dict(expected=0, revision=1764100000002, date="2024-02-29")
    call(edit, json.dumps(fields), 403, Origin="null")
    call(edit, json.dumps(dict(fields,date="2024-02-30")), 400)
    call(edit, json.dumps(dict(fields,date="2999-01-02")), 400)
    call(edit, json.dumps(dict(fields,expected=1)), 409)
    changed = json.loads(call(edit,json.dumps(fields)))
    assert changed["finishedAt"] == 1709208000000 and changed["done"]
    assert upstream.row["currentTime"] == 84 and upstream.row["ebookProgress"] == .42
    call(edit,json.dumps(fields),409)
    assert json.loads(call("/books/owner"))[0]["finishedAt"] == changed["finishedAt"]
    call(endpoint,"84000,15000,0,1764100000003,1")
    call(edit,json.dumps(fields),409)
    assert not upstream.row["isFinished"]
    old = cookie
    call("/leave","")
    call("/session",expect=401,Cookie=old)
    print("Pi API, session renewal, media, rewinds, stale writes, finishes and logout passed")
    def restart():
        nonlocal server, origin, cookie
        server.shutdown()
        server.server_close()
        server = companion()
        server.bridge = pi_missing.setup()
        threading.Thread(target=server.serve_forever,daemon=True).start()
        origin = "http://" + server.authority
        # The fixture gets a random port each time. Keep the same cookie value.
        cookie = server.cookie + "=" + cookie.split("=", 1)[1]

    def signin(remember=True, expect=200):
        upstream.refresh = "privateRefresh"
        call("/login",json.dumps(dict(username="reader",password="fixture",remember=remember)), expect)

    server.storage = None
    signin(True, 422)
    call("/session", expect=401)
    server.storage = directory
    signin("true", 400)
    signin(False)
    assert not list(directory.iterdir())
    restart()
    call("/profiles",expect=401)
    signin()
    record, = directory.iterdir()
    secret = cookie.split("=", 1)[1]
    assert secret not in record.name and secret not in record.read_text()
    first = json.loads(record.read_bytes())
    assert first == dict(user="user",refresh="privateRefresh",until=first["until"])
    assert 0 < first["until"] - time.time() <= pagewave.TTL
    if os.name == "posix":
        assert not (record.stat().st_mode & 0o077 or directory.stat().st_mode & 0o077)
    upstream.rotate = True
    restart()
    upstream.offline = True
    call("/profiles",expect=502)
    assert record.exists()
    upstream.offline = False
    assert json.loads(call("/profiles"))[0]["name"] == "reader"
    assert json.loads(record.read_bytes()) == dict(first, refresh="privateRefreshR")
    restart()
    call("/books/owner")
    assert upstream.refresh == "privateRefreshRR"
    call("/leave","",403,Origin="null")
    assert record.exists()
    restart()
    upstream.offline = True
    call("/leave","")
    assert not record.exists()
    restart()
    call("/session",expect=401,Cookie=server.cookie+"="+secret)
    upstream.offline = upstream.rotate = False
    for kind in ("revoked", "wrong user", "expired", "corrupt", "opt out"):
        signin()
        record, = directory.iterdir()
        if kind == "revoked":
            upstream.refresh = "invalid"
        if kind == "wrong user":
            upstream.identity = "different"
        if kind == "expired":
            record.write_bytes(pagewave.encode(dict(first,until=int(time.time())-1)))
        if kind == "corrupt":
            record.write_bytes(b"{")
        if kind == "opt out":
            signin(False)
        restart()
        call("/profiles",expect=401)
        upstream.identity = "user"
        if kind == "corrupt":
            record.unlink()
        assert not record.exists()
    signin()
    pending = next(iter(server.sessions.values()))
    call("/leave","")
    try:
        pending.persist()
        raise AssertionError("Late rotation recreated a removed session")
    except pagewave.Problem as err:
        assert err.status == 401 and not list(directory.iterdir())
    print("PASS opt-in, restart, rotation, offline recovery, logout, revocation, identity and expiry")
    if "--android" in sys.argv:
        android = ROOT/"build/android"
        cp = os.pathsep.join(map(str, [android/"test", android/"json.jar"]))
        subprocess.run(["java", "-cp", cp, "app.pagewave.tv.BookRequestsTest", str(server.server_port)],
                       timeout=30, check=True)
    if "--webkit" in sys.argv:
        # WebKit's media process can bypass Playwright's request interception.
        import io, wave
        with io.BytesIO() as buf:
            with wave.open(buf, "wb") as wav:
                wav.setparams((1, 2, 8000, 4000, "NONE", ""))
                wav.writeframes(bytes(8000))
            short_audio = buf.getvalue()
        with io.BytesIO() as buf:
            with wave.open(buf, "wb") as wav:
                wav.setparams((1, 2, 8000, 480000, "NONE", ""))
                wav.writeframes(bytes(960000))
            long_audio = buf.getvalue()

        class MediaFixture(pagewave.Companion):
            def do_GET(self):
                if self.path not in ("/audio/ga1/0", "/audio/ga1/1", "/audio/ga2/0", "/audio/ga3/0"):
                    return super().do_GET()
                silence = long_audio if self.path == "/audio/ga3/0" else short_audio
                span = self.headers.get("Range")
                start, stop = span[6:].split("-") if span else ("0", "")
                start, stop = int(start), min(len(silence)-1, int(stop or len(silence)-1))
                self.send_response(206 if span else 200)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Type", "audio/wav")
                if span:
                    self.send_header("Content-Range", f"bytes {start}-{stop}/{len(silence)}")
                self.send_header("Content-Length", str(stop-start+1))
                self.end_headers()
                self.wfile.write(silence[start:stop+1])

        server.RequestHandlerClass = MediaFixture
        upstream.row.update(isFinished=True, currentTime=84, finishedAt=1709208000000, ebookProgress=.42)
        subprocess.run(["node", str(ROOT/"tests/pi_webkit.cjs")], check=True,
                       env=dict(os.environ, TEST_PORT=str(server.server_port)), timeout=105)
        assert upstream.row["finishedAt"] == 1709294400000 and upstream.row["currentTime"] == 84
        assert upstream.row["ebookProgress"] == .42
        upstream.row.update(isFinished=False,currentTime=15,finishedAt=None)
    if "--ui" in sys.argv:
        p = subprocess.run([str(ROOT/"build/preview/Pagewave.exe"),"pi"],
                           env=dict(os.environ,TEST_PORT=str(server.server_port)),timeout=60)
        if p.returncode:
            print((ROOT/"build/preview/failure.txt").read_text()[:1200])
            sys.exit(1)
        assert upstream.row["currentTime"] == 48
        print("Companion mobile playback and shared progress passed")


if __name__ == "__main__":
    main()

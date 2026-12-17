"""Pagewave Companion for a Pi running Audiobookshelf. Python 3.9+, stdlib only."""
import argparse
from datetime import date, datetime, timezone, timedelta
import missing
import hashlib
import http.client
import ipaddress
import json
import math
import re
import secrets
import threading
import time
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

VERSION = "7.18.0"
ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "app" if (ROOT / "app").is_dir() else ROOT.parent / "app"
FILES = {"requests.js": "text/javascript", "requests.css": "text/css", "tv.js": "text/javascript", "welcome.js": "text/javascript", "portraits.js": "text/javascript",
         "tv.css": "text/css", "companion.webmanifest": "application/manifest+json",
         "pagewave.svg": "image/svg+xml", "companion.png": "image/png"}
LIMIT = 16 * 1024 * 1024
TTL = 30 * 86400
GUARD = threading.Lock()
WRITES = [threading.Lock() for _ in range(32)]


class Problem(Exception):
    def __init__(self, status):
        self.status = status


def segment(value):
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,180}", str(value or "")):
        raise Problem(502)
    return str(value)


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()


def read_json(response):
    with response:
        if response.status not in (200, 201, 204):
            raise Problem(response.status if response.status in (401, 403, 404, 429) else 502)
        data = response.read(LIMIT + 1)
        if len(data) > LIMIT:
            raise Problem(502)
        return json.loads(data) if data else {}


def upstream(port, path, method="GET", body=None, headers=None):
    # The browser never supplies a URL. No redirects, ambient cookies or proxies.
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=25)
    fields = {"Connection": "close", "User-Agent": "Pagewave-Companion/" + VERSION, **(headers or {})}
    if body is not None:
        body = encode(body)
        fields["Content-Type"] = "application/json"
    try:
        conn.request(method, "/" + path, body, fields)
        return conn.getresponse()
    finally:
        conn.close()


def progress(row, duration):
    if row is None:
        return {"pos": 0, "done": False, "played": 0}
    done = row["isFinished"]
    at = duration if done else float(row["currentTime"])
    stamp = int(row["lastUpdate"])
    if not isinstance(done, bool) or not math.isfinite(at) or at < 0 or stamp <= 0:
        raise Problem(502)
    return {"pos": round(min(at, duration) * 1000), "done": done, "played": stamp,
            "finishedAt": int(row.get("finishedAt") or 0) if done else 0}


class Listener:
    def __init__(self, port, login):
        self.port = port
        self.lock = threading.Lock()
        self.expires = time.monotonic() + TTL
        self.user = self.refresh = ""
        self.tokens(login)
        self.books = {}
        self.files = {}

    def tokens(self, login):
        user = login["user"]
        identity = segment(user["id"])
        token = user.get("accessToken") or user.get("token")
        if not isinstance(token, str) or not token or (self.user and identity != self.user):
            raise Problem(401)
        self.user = identity
        self.name = user.get("username") or "Reader"
        self.access = token
        self.refresh = user.get("refreshToken", self.refresh)
        self.issued = time.monotonic()

    def renew(self):
        data = read_json(upstream(self.port, "auth/refresh", "POST", {},
                                  {"x-return-tokens": "true", "x-refresh-token": self.refresh}))
        self.tokens(data)

    def request(self, path, method="GET", body=None, headers=None):
        with self.lock:
            if self.refresh and time.monotonic() - self.issued >= 540:
                self.renew()
            token = self.access

        def send(bearer):
            return upstream(self.port, path, method, body, {"Authorization": "Bearer " + bearer, **(headers or {})})

        response = send(token)
        if response.status != 401 or not self.refresh or method != "GET":
            return response
        response.close()
        with self.lock:
            if token == self.access:
                self.renew()
            token = self.access
        return send(token)

    def get(self, path):
        return read_json(self.request(path))

    def library_items(self):
        items = {}
        for lib in self.get("api/libraries")["libraries"]:
            if lib.get("mediaType", "book") != "book":
                continue
            base = "api/libraries/" + segment(lib["id"]) + "/items?limit=100&minified=1&page="
            count = 0
            for page in range(1000):
                response = self.get(base + str(page))
                rows = response["results"]
                for item in rows:
                    media = item["media"]
                    duration = float(media.get("duration") or 0)
                    if item.get("isMissing") or item.get("isInvalid") or not 0 < duration < 1e9:
                        continue
                    key = segment(item["id"])
                    meta = media.get("metadata") or {}
                    # Aliases are scoped to this account and never accepted as upstream IDs.
                    alias = hashlib.sha256((self.user + ":" + key).encode()).hexdigest()[:32]
                    series = (meta.get("seriesName") or "").strip()
                    suffix = re.search(r"\s*#(\d+(?:\.\d+)?)$", series)
                    volume = float(suffix[1]) if suffix else None
                    if suffix:
                        series = series[:suffix.start()].strip()
                    book = dict(id=alias, title=meta.get("title") or "Untitled", author=meta.get("authorName") or "",
                                narrator=meta.get("narratorName") or "", series=series, volume=volume,
                                cover=bool(media.get("coverPath", True)), duration=duration, speed=1,
                                chapters=[{"title": "Audiobook", "at": 0}])
                    items[alias] = (key, book)
                count += len(rows)
                if not rows or count >= response.get("total", count):
                    break
        return items

    def catalogue(self):
        items = self.library_items()
        me = self.get("api/me")
        if me.get("id") != self.user:
            raise Problem(401)
        by_id = {r["libraryItemId"]: r for r in me["mediaProgress"] if not r.get("episodeId")}
        result = []
        for key, book in items.values():
            place = progress(by_id.get(key), book["duration"])
            result.append({**book, **place, "from": "Audiobookshelf" if place["pos"] and not place["done"] else ""})
        self.books = items
        return result

    def current(self, key, duration):
        try:
            row = self.get("api/me/progress/" + key)
        except Problem as e:
            if e.status != 404:
                raise
            row = None
        if row is not None and (row.get("libraryItemId", key) != key or row.get("episodeId")):
            raise Problem(502)
        return progress(row, duration)

    def prepare(self, key, book):
        media = self.get("api/items/" + key + "?expanded=1")["media"]
        files = [f for f in (media.get("audioFiles") or media.get("tracks") or []) if not f.get("exclude")]
        files.sort(key=lambda f: int(f.get("index") or 0))
        lengths = [float(f["duration"]) for f in files]
        duration = sum(lengths)
        if not files or not 0 < duration < 1e9 or min(lengths) <= 0:
            raise Problem(422)
        parts = sorted([dict(title=c.get("title") or "Chapter", at=float(c["start"]))
                        for c in (media.get("chapters") or []) if 0 <= float(c["start"]) < duration],
                       key=lambda p: p["at"])
        if not parts or parts[0]["at"] > 0:
            parts.insert(0, {"title": "Opening", "at": 0})
        place = self.current(key, duration)
        self.files[key] = ([(segment(f["ino"]), str((f.get("metadata") or {}).get("filename") or f.get("filename") or "").lower())
                            for f in files], duration)
        return dict(book, duration=duration, tracks=lengths, chapters=parts, **place)

    def edit_finish(self, key, duration, body):
        try:
            data = json.loads(body)
            chosen = date.fromisoformat(data["date"])
            expected = data["expected"]
            revision = data["revision"]
            if (chosen.isoformat() != data["date"] or chosen.year < 1000
                    or chosen > (datetime.now(timezone.utc) + timedelta(hours=14)).date()
                    or type(expected) is not int or type(revision) is not int):
                raise Problem(400)
            stamp = int(datetime(chosen.year, chosen.month, chosen.day, 12, tzinfo=timezone.utc).timestamp()*1000)
        except (KeyError, ValueError, TypeError, OverflowError):
            raise Problem(400)
        with WRITES[hash((self.user, key)) % len(WRITES)]:
            before = self.current(key, duration)
            if not before["done"] or before["played"] != revision or before["finishedAt"] != expected:
                raise Problem(409)
            with self.request("api/me/progress/" + key, "PATCH", {"finishedAt": stamp}) as response:
                if not 200 <= response.status < 300:
                    raise Problem(401 if response.status == 401 else 502)
            after = self.current(key, duration)
            if not after["done"] or after["finishedAt"] != stamp:
                raise Problem(409)
            return after

    def save(self, key, data):
        if key not in self.files:
            raise Problem(409)
        duration = self.files[key][1]
        expected, position, finished, revision, previous_done = map(int, data.split(","))
        end = round(duration * 1000)
        if position > end + 1 or (finished and position < end - 1):
            raise Problem(400)
        position = min(end, position)
        # Serialise companion writers. Check against ABS before writing and confirm
        # the new revision afterwards, including intentional rewinds and replays.
        with WRITES[hash((self.user, key)) % len(WRITES)]:
            before = self.current(key, duration)
            if before["pos"] == position and before["done"] == bool(finished):
                return before
            if (before["pos"], before["done"], before["played"]) != (expected, bool(previous_done), revision):
                raise Problem(409)
            payload = dict(duration=duration, currentTime=position / 1000, isFinished=bool(finished),
                           progress=1 if finished else position / 1000 / duration)
            with self.request("api/me/progress/" + key, "PATCH", payload) as response:
                if not 200 <= response.status < 300:
                    raise Problem(401 if response.status == 401 else 502)
            after = self.current(key, duration)
            if abs(after["pos"] - position) > 10 or after["done"] != bool(finished):
                raise Problem(409)
            return after


class Companion(BaseHTTPRequestHandler):
    server_version = "Pagewave/" + VERSION
    sys_version = ""
    protocol_version = "HTTP/1.1"

    def log_message(self, *_):
        pass  # No request URLs, login data or access logs.

    def begin(self, code, mime, size, fields=None):
        self.sent = True
        self.send_response(code)
        for name, value in {
            "Content-Length": str(size), "Content-Type": mime, "Connection": "close",
            "Cache-Control": "no-store", "Referrer-Policy": "same-origin",
            "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin",
            "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; object-src 'none'; "
                                       "img-src 'self' data:; base-uri 'none'; form-action 'none'",
            **(fields or {})
        }.items():
            self.send_header(name, value)
        self.end_headers()

    def reply(self, obj, status=200, fields=None, mime="application/json"):
        data = obj if isinstance(obj, bytes) else encode(obj)
        self.begin(status, mime, len(data), fields)
        if self.command != "HEAD":
            self.wfile.write(data)

    def stream(self, user, path, cover, filename=""):
        headers = {}
        requested = self.headers.get("Range")
        if requested and not cover:
            if not re.fullmatch(r"bytes=(?:\d{1,16}-\d{0,16}|-\d{1,16})", requested):
                raise Problem(416)
            headers["Range"] = requested
        with user.request(path, headers=headers) as response:
            if response.status not in (200, 206):
                raise Problem(response.status if response.status in (401, 403, 404, 416) else 502)
            mime = response.headers.get_content_type()
            if cover:
                if mime not in ("image/jpeg", "image/png", "image/webp"):
                    raise Problem(502)
                data = response.read(6291457)
                if len(data) > 6291456:
                    raise Problem(502)
                return self.reply(data, mime=mime)
            if filename.endswith((".m4b", ".m4a", ".mp4")) or mime in ("audio/x-m4b", "audio/x-m4a"):
                mime = "audio/mp4"
            elif not mime.startswith("audio/"):
                mime = "audio/mp4" if mime in ("video/mp4", "application/mp4") else "application/octet-stream"
            fields = {"Accept-Ranges": "bytes"}
            length = int(response.headers["Content-Length"])
            if response.status == 206:
                span = response.headers.get("Content-Range", "")
                if not re.fullmatch(r"bytes \d+-\d+/\d+", span):
                    raise Problem(502)
                fields["Content-Range"] = span
            self.begin(response.status, mime, length, fields)
            if self.command == "HEAD":
                return
            while length and time.monotonic() < user.expires:
                data = response.read(min(65536, length))
                if not data:
                    break
                self.wfile.write(data)
                length -= len(data)

    def session(self):
        jar = SimpleCookie(self.headers.get("Cookie", ""))
        token = jar[self.server.cookie].value if self.server.cookie in jar else ""
        with GUARD:
            user = self.server.sessions.get(token)
            if not user or user.expires <= time.monotonic():
                self.server.sessions.pop(token, None)
                raise Problem(401)
        return token, user

    def set_cookie(self, token, age):
        return {"Set-Cookie": f"{self.server.cookie}={token}; Max-Age={age}; HttpOnly; SameSite=Strict; Path=/"}

    def login(self, data):
        credentials = json.loads(data)
        name, password = credentials["username"], credentials["password"]
        if not isinstance(name, str) or not isinstance(password, str) or not name or not password:
            raise Problem(400)
        ip, now = self.client_address[0], time.monotonic()
        with GUARD:
            for t, s in list(self.server.sessions.items()):
                if s.expires <= now:
                    del self.server.sessions[t]
            tries = [v for v in self.server.attempts.get(ip, []) if now - v < 60]
            if len(tries) >= 6 or len(self.server.sessions) >= 32:
                raise Problem(429)
            self.server.attempts[ip] = tries + [now]
        auth = read_json(upstream(self.server.port, "login", "POST", {"username": name, "password": password},
                                  {"x-return-tokens": "true"}))
        user = Listener(self.server.port, auth)
        token = secrets.token_urlsafe(32)
        with GUARD:
            self.server.attempts.pop(ip, None)
            self.server.sessions[token] = user
        self.reply({}, fields=self.set_cookie(token, TTL))

    def native_missing(self):
        # Native requests never use a browser session. Verify the short-lived
        # access token against our own Audiobookshelf, never a supplied address.
        bridge = self.server.bridge
        if (not bridge or any(name in self.headers for name in ("Origin", "Cookie", "Sec-Fetch-Site"))
                or self.headers.get_all("Content-Type") != ["application/json"]):
            raise Problem(403)
        auth = self.headers.get_all("Authorization", [])
        if len(auth) != 1 or not re.fullmatch(r"Bearer [A-Za-z0-9._~+/=-]{1,8192}", auth[0]):
            raise Problem(401)
        if self.headers.get("Expect") or len(self.headers.get_all("Content-Length", [])) != 1:
            raise Problem(400)
        try:
            size = int(self.headers["Content-Length"])
            if not 0 < size <= 4096:
                raise Problem(400)
            msg = json.loads(self.rfile.read(size))
            if not isinstance(msg, dict):
                raise Problem(400)
            me = read_json(upstream(self.server.port, "api/me", headers={"Authorization": auth[0]}))
            if (me.get("id") != bridge.owner or me.get("username") != bridge.name
                    or me.get("isActive") is False):
                raise Problem(403)
            user = Listener(self.server.port, {"user": dict(id=me["id"], username=me["username"],
                                                           accessToken=auth[0][7:])})
            # Only actions filtered by library membership need the current book list.
            if msg["action"] in ("gaps", "activity", "start", "approve", "reviewImport", "approveImport",
                                 "pauseTransfer", "resumeTransfer", "cancelTransfer"):
                user.books = user.library_items()
            return self.reply(bridge.run(user, msg))
        except (ValueError, TypeError, KeyError):
            raise Problem(400)

    def route(self):
        post = self.command == "POST"
        if (self.headers.get_all("Host") != [self.server.authority] or self.headers.get("Transfer-Encoding")
                or self.headers.get("Sec-Fetch-Site") == "cross-site" and self.path != "/"):
            return self.reply({"error": "origin"}, 403)
        if post and self.path == "/native-missing":
            return self.native_missing()
        if post:
            # WebKit sends Origin: null on same-origin POSTs under no-referrer.
            # Keep requiring the exact origin on every write, including login.
            if self.headers.get_all("Origin") != ["http://" + self.server.authority]:
                return self.reply({"error": "origin"}, 403)
            size = int(self.headers.get("Content-Length", "-1"))
            if not 0 <= size <= 4096:
                raise Problem(400)
            body = self.rfile.read(size).decode()
            if self.path == "/login":
                return self.login(body)
        elif self.path == "/":
            html = (ASSETS / "tv.html").read_text("utf-8")
            marker = '<section id="pairing" hidden>'
            html = html.replace(marker, marker + (ROOT / "login.html").read_text("utf-8"))
            if self.server.bridge:
                html = html.replace("</head>", '<link rel="stylesheet" href="/requests.css">'
                                    '<script defer src="/requests.js"></script>'
                                    '<script defer src="/missing.js"></script></head>')
            return self.reply(html.encode(), mime="text/html; charset=utf-8")
        elif self.path[1:] in FILES and self.path.startswith("/"):
            name = self.path[1:]
            return self.reply((ASSETS / name).read_bytes(), mime=FILES[name])
        elif self.path == "/missing.js" and self.server.bridge:
            return self.reply((ROOT / "missing.js").read_bytes(), mime="text/javascript")
        elif self.path == "/health":
            return self.reply({"pagewave": VERSION})
        token, user = self.session()
        bridge = self.server.bridge
        if post and self.path == "/missing":
            if not bridge or not bridge.allows(user):
                raise Problem(403)
            try:
                msg = json.loads(body)
                if not isinstance(msg, dict):
                    raise Problem(400)
                me = user.get("api/me")
                if (me.get("id") != user.user or me.get("username") != user.name
                        or me.get("isActive") is False or user.expires <= time.monotonic()):
                    raise Problem(403)
                return self.reply(bridge.run(user, msg))
            except (ValueError, TypeError, KeyError):
                raise Problem(400)
        if post and self.path == "/leave":
            user.expires = 0
            with GUARD:
                self.server.sessions.pop(token, None)
            return self.reply({}, fields=self.set_cookie("", 0))
        if not post:
            if self.path == "/profiles":
                return self.reply([dict(id="owner", name=user.name, avatar="library", tone="Cosy", room="day",
                                        searchScope=hashlib.sha256(('search:' + user.user).encode()).hexdigest()[:24],
                                        missing=bool(bridge and bridge.allows(user)))])
            if self.path == "/session":
                return self.reply({})
            if self.path == "/books/owner":
                return self.reply(user.catalogue())
        match = re.fullmatch(r"/(book|audio|cover|position|finish)/([a-f0-9]{32})(?:/([0-9]{1,6}))?", self.path)
        if not match or match[2] not in user.books:
            raise Problem(404)
        action, alias, index = match.groups()
        key, book = user.books[alias]
        if post:
            if action == "finish" and not index:
                return self.reply(user.edit_finish(key, book["duration"], body))
            if action != "position" or index or not re.fullmatch(r"\d{1,13},\d{1,13},[01],\d{1,16},[01]", body):
                raise Problem(400)
            return self.reply(user.save(key, body))
        if action == "book" and not index:
            return self.reply(user.prepare(key, book))
        if action == "cover" and not index:
            return self.stream(user, "api/items/" + key + "/cover?width=640&format=jpeg", True)
        if action == "audio" and index and key in user.files:
            files, _ = user.files[key]
            if int(index) < len(files):
                ino, filename = files[int(index)]
                return self.stream(user, f"api/items/{key}/file/{ino}", False, filename)
        raise Problem(404)

    def do_GET(self):
        self.close_connection = True
        self.sent = False
        try:
            self.route()
        except Exception as error:
            if not self.sent:
                try:
                    self.reply({}, error.status if isinstance(error, Problem) else 502)
                except OSError:
                    pass

    do_POST = do_HEAD = do_GET


class HomeServer(ThreadingHTTPServer):
    def __init__(self, address, port, network):
        self.port = port
        self.network = network
        self.bridge = missing.configured()
        self.sessions = {}
        self.attempts = {}
        self.slots = threading.BoundedSemaphore(24)
        super().__init__(address, Companion)
        self.authority = "%s:%d" % self.server_address

    def verify_request(self, sock, client):
        sock.settimeout(30)
        return ipaddress.ip_address(client[0]) in self.network and self.slots.acquire(False)

    def process_request_thread(self, sock, client):
        try:
            super().process_request_thread(sock, client)
        finally:
            self.slots.release()

    def handle_error(self, *_):
        pass

    @property
    def cookie(self):
        return "pwpi" + str(self.server_port)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--bind", required=True, type=ipaddress.IPv4Interface, help="Pi IPv4 with subnet prefix")
    parser.add_argument("--port", type=int, default=46328)
    parser.add_argument("--abs-port", type=int, default=13378)
    opts = parser.parse_args()
    if not any(opts.bind.network.subnet_of(ipaddress.ip_network(cidr))
               for cidr in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.0/8")):
        parser.error("Choose the private home network interface")
    with HomeServer((str(opts.bind.ip), opts.port), opts.abs_port, opts.bind.network) as server:
        server.serve_forever()

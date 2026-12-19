"""Pagewave Companion for a Pi running Audiobookshelf. Python 3.9+, stdlib only."""
import argparse
import gzip
from functools import lru_cache
from contextlib import closing
import sqlite3
from datetime import date, datetime, timezone, timedelta
import missing
import circle
import hashlib
import http.client
import ipaddress
import json
import math
import os
import stat
import tempfile
import re
import secrets
import threading
import time
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

VERSION = "12.1.0"
ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "app" if (ROOT / "app").is_dir() else ROOT.parent / "app"
FILES = {"journal.js": "text/javascript", "rating-sync.js": "text/javascript", "fox.js": "text/javascript", "fox.css": "text/css", "series-picker.js": "text/javascript", "requests.js": "text/javascript", "requests.css": "text/css", "tv.js": "text/javascript", "welcome.js": "text/javascript", "portraits.js": "text/javascript",
         "tv.css": "text/css", "companion.webmanifest": "application/manifest+json",
         "pagewave.svg": "image/svg+xml", "companion.png": "image/png"}
LIMIT = 16 * 1024 * 1024
TTL = 30 * 86400
GUARD = threading.Lock()
WRITES = [threading.Lock() for _ in range(32)]


class Problem(Exception):
    def __init__(self, status):
        self.status = status


@lru_cache(maxsize=32)
def static_asset(path):
    # Only fixed, public installation files reach this cache. Deployments restart the service.
    raw = path.read_bytes()
    packed = gzip.compress(raw, compresslevel=5, mtime=0)
    return raw, packed, 'W/"' + hashlib.sha256(raw).hexdigest() + '"'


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


def valid_refresh(value):
    return isinstance(value, str) and bool(re.fullmatch(r"[!-~]{1,8192}", value))


def session_key(token):
    return hashlib.sha256(token.encode()).hexdigest()


class Listener:
    def __init__(self, port, login=None):
        self.port = port
        self.lock = threading.Lock()
        self.expires = time.monotonic() + TTL
        self.until = int(time.time()) + TTL
        self.user = self.access = self.refresh = ""
        self.persist = None
        if login:
            self.tokens(login)
        self.remote = self.device = False
        self.shared = set()
        self.books = {}
        self.files = {}

    def tokens(self, login):
        user = login["user"]
        identity = segment(user["id"])
        token = user.get("accessToken") or user.get("token")
        if (not isinstance(token, str) or not token or user.get("isActive") is False
                or (self.user and identity != self.user)):
            raise Problem(401)
        refresh = user.get("refreshToken") or self.refresh
        if refresh and not valid_refresh(refresh):
            raise Problem(502)
        self.user = identity
        self.name = user.get("username") or "Reader"
        self.access = token
        self.refresh = refresh
        self.issued = time.monotonic()

    def renew(self):
        try:
            data = read_json(upstream(self.port, "auth/refresh", "POST", {},
                                      {"x-return-tokens": "true", "x-refresh-token": self.refresh}))
            self.tokens(data)
        except Problem as error:
            if error.status in (401, 403):
                self.expires = 0
                if self.persist:
                    self.persist()
                raise Problem(401)
            raise
        if self.persist:
            self.persist()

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
        items, shared = {}, set()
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
                    if circle.TAG in (media.get("tags") or []):
                        shared.add(key)
                    elif self.remote:
                        continue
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
        self.shared = shared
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


def sync_ratings(storage, account, rows, aliases):
    """Compare each local score with its last agreed value and the Pi revision.
    A cleared score has its own revision so old devices cannot revive it.
    """
    if not isinstance(rows, list) or not 1 <= len(rows) <= 16:
        raise Problem(400)
    seen, result = set(), []
    with closing(sqlite3.connect(storage / "ratings.sqlite3", timeout=4)) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS ratings
          (owner TEXT, book TEXT, score INTEGER, revision TEXT, PRIMARY KEY(owner,book))""")
        db.execute("BEGIN IMMEDIATE")
        for row in rows:
            if not isinstance(row, list) or len(row) != 4:
                raise Problem(400)
            book, score, base, expected = row
            if (not isinstance(book, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,180}", book)
                    or any(type(q) is not int or not 0 <= q <= 24 for q in (score, base))
                    or not isinstance(expected, str) or not re.fullmatch(r"(?:[0-9a-f]{16})?", expected)
                    or (not expected and base != 0)):
                raise Problem(400)
            if aliases is not None:
                if book not in aliases:
                    raise Problem(404)
                book = aliases[book][0]
            if book in seen:
                raise Problem(400)
            seen.add(book)
            key = hashlib.sha256(book.encode()).hexdigest()
            current = db.execute("SELECT score,revision FROM ratings WHERE owner=? AND book=?",
                                 (account, key)).fetchone()
            remote, revision = current or (0, "")
            conflict = False
            if current is None and score or score != base and score != remote:
                if current is not None and expected != revision:
                    conflict = True
                elif current is not None or score:
                    remote, revision = score, secrets.token_hex(8)
                    db.execute("INSERT OR REPLACE INTO ratings VALUES (?,?,?,?)",
                               (account, key, remote, revision))
            result.append([remote, revision, conflict])
    return {"rows": result}


def sync_journal(storage, account, data, aliases):
    """Serialise changes per account. Polling never writes a stale local snapshot."""
    entries = data.get("books")
    edit = data.get("edit")
    if (not isinstance(entries, list) or not 1 <= len(entries) <= 16
            or edit is not None and (len(entries) != 1 or not isinstance(edit, dict))):
        raise Problem(400)
    result = []
    with closing(sqlite3.connect(storage / "journal.sqlite3", timeout=4)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS volumes (owner TEXT, book TEXT, rev TEXT, dnf INTEGER, PRIMARY KEY(owner,book))")
        db.execute("""CREATE TABLE IF NOT EXISTS marks
            (owner TEXT, book TEXT, id TEXT, at INTEGER, created INTEGER, note TEXT,
             PRIMARY KEY(owner,book,id))""")
        # Receipts contain no text. A lost response must never replay an old
        # edit after another device has changed or deleted that bookmark.
        db.execute("CREATE TABLE IF NOT EXISTS receipts (owner TEXT, nonce TEXT, PRIMARY KEY(owner,nonce))")
        db.execute("BEGIN IMMEDIATE")
        for entry in entries:
            if not isinstance(entry, list) or len(entry) != 2:
                raise Problem(400)
            book, known = entry
            if (not isinstance(book, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,180}", book)
                    or not isinstance(known, str) or not re.fullmatch(r"(?:[a-f0-9]{16})?", known)):
                raise Problem(400)
            if aliases is not None:
                if book not in aliases:
                    raise Problem(404)
                book = aliases[book][0]
            key = hashlib.sha256(book.encode()).hexdigest()
            pair = (account, key)
            rev, dnf = db.execute("SELECT rev,dnf FROM volumes WHERE owner=? AND book=?", pair).fetchone() or ("", None)
            if edit is not None:
                op, nonce = edit.get("op"), edit.get("nonce")
                if (op not in ("seed", "put", "delete", "dnf", "initial")
                        or not isinstance(nonce, str) or not re.fullmatch(r"[a-f0-9-]{32,36}", nonce)):
                    raise Problem(400)
                if db.execute("INSERT OR IGNORE INTO receipts VALUES (?,?)", (account, nonce)).rowcount:
                    if op in ("dnf", "initial"):
                        if type(edit.get("value")) is not bool:
                            raise Problem(400)
                        if op == "dnf" or dnf is None:
                            dnf = int(edit["value"])
                    else:
                        mid = edit.get("id")
                        if not isinstance(mid, str) or not re.fullmatch(r"[a-f0-9-]{32,36}", mid):
                            raise Problem(400)
                        mark = (account, key, mid)
                        if op == "delete":
                            # A tombstone blocks seed imports from older library copies.
                            db.execute("INSERT OR REPLACE INTO marks VALUES (?,?,?,NULL,NULL,NULL)", mark)
                        else:
                            at, created, note = edit.get("at"), edit.get("created"), edit.get("note")
                            if (type(at) is not int or not 0 <= at <= 10**11 or type(created) is not int
                                    or not 0 <= created < 10**14 or not isinstance(note, str)
                                    or len(note) > 500 or len(note.encode()) > 2000):
                                raise Problem(400)
                            if op == "put" or not db.execute("SELECT 1 FROM marks WHERE owner=? AND book=? AND id=?", mark).fetchone():
                                db.execute("INSERT OR REPLACE INTO marks VALUES (?,?,?,?,?,?)", mark + (at, created, note))
                    rev = secrets.token_hex(8)
                    db.execute("INSERT OR REPLACE INTO volumes VALUES (?,?,?,?)", pair + (rev, dnf))
            if known == rev and edit is None:
                result.append(None)
            else:
                marks = [dict(id=mid, at=at, created=created, note=note)
                         for mid, at, created, note in db.execute(
                             "SELECT id,at,created,note FROM marks WHERE owner=? AND book=? AND at IS NOT NULL ORDER BY at,id", pair)]
                result.append(dict(rev=rev, dnf=bool(dnf), marks=marks))
    return {"journals": result}


def journey(directory, owner, data, aliases=None):
    """Store cumulative visits, never progress positions or credentials."""
    if not directory or not isinstance(data, dict):
        raise Problem(400)
    account = hashlib.sha256(owner.encode()).hexdigest()
    action = data.get("action")
    if action not in ("status", "enable", "disable", "record", "report", "erase", "ratings", "journal"):
        raise Problem(400)
    storage = directory.parent / ("statistics-" + directory.name)
    storage.mkdir(mode=0o700, exist_ok=True)
    info = storage.lstat()
    if not stat.S_ISDIR(info.st_mode) or (os.name == "posix" and
            (info.st_uid != os.getuid() or info.st_mode & 0o077)):
        raise Problem(403)
    if action == "journal":
        return sync_journal(storage, account, data, aliases)
    if action == "ratings":
        return sync_ratings(storage, account, data.get("rows"), aliases)
    with closing(sqlite3.connect(storage / "listening.sqlite3", timeout=4)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS preferences (owner TEXT PRIMARY KEY, since INTEGER)")
        db.execute("""CREATE TABLE IF NOT EXISTS visits
          (owner TEXT, id TEXT, device TEXT, book TEXT, start INTEGER, elapsed INTEGER, media INTEGER,
           PRIMARY KEY(owner,id))""")
        db.execute("BEGIN IMMEDIATE")
        now = int(time.time() * 1000)
        if action == "enable":
            db.execute("INSERT OR IGNORE INTO preferences VALUES (?,?)", (account, now))
        if action in ("disable", "erase"):
            db.execute("DELETE FROM preferences WHERE owner=?", (account,))
        if action == "erase":
            db.execute("DELETE FROM visits WHERE owner=?", (account,))
        row = db.execute("SELECT since FROM preferences WHERE owner=?", (account,)).fetchone()
        result = dict(enabled=bool(row), since=row[0] if row else 0)
        if not row:
            return result
        if action == "record":
            key, device, book = (data.get(k, "") for k in ("id", "device", "book"))
            start, elapsed, media = (data.get(k) for k in ("start", "elapsed", "media"))
            if (not isinstance(key, str) or not re.fullmatch("[a-f0-9-]{24,64}", key)
                    or device not in ("Windows", "Companion", "Android", "Fire TV")
                    or not isinstance(book, str) or not re.fullmatch("[A-Za-z0-9_-]{1,255}", book)
                    or not all(type(n) is int for n in (start, elapsed, media))
                    or not 0 < elapsed <= 86400000 or not elapsed * .49 <= media <= elapsed * 2.01
                    or start + elapsed > now + 300000 or start < now - 90*86400000):
                raise Problem(400)
            if start >= row[0]:
                db.execute("""INSERT INTO visits VALUES (?,?,?,?,?,?,?)
                    ON CONFLICT(owner,id) DO UPDATE SET elapsed=excluded.elapsed, media=excluded.media
                    WHERE visits.start=excluded.start AND visits.book=excluded.book AND visits.device=excluded.device
                    AND visits.elapsed < excluded.elapsed""", (account, key, device, book, start, elapsed, media))
        if action == "report":
            result["devices"] = [dict(device=d, elapsed=t, media=m, sessions=n, longest=longest)
                for d,t,m,n,longest in db.execute("""SELECT device,SUM(elapsed),SUM(media),COUNT(*),MAX(elapsed)
                    FROM visits WHERE owner=? GROUP BY device ORDER BY SUM(elapsed) DESC""", (account,))]
            result["top"] = [dict(book=b, elapsed=t) for b,t in db.execute("""SELECT book,SUM(elapsed)
                FROM visits WHERE owner=? GROUP BY book ORDER BY SUM(elapsed) DESC LIMIT 10""", (account,))]
            result["days"] = [dict(day=d, elapsed=t) for d,t in db.execute("""SELECT date(start/1000,'unixepoch','localtime'),SUM(elapsed)
                FROM visits WHERE owner=? AND start>=? GROUP BY 1 ORDER BY 1""", (account,now-28*86400000))]
        return result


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

    def asset(self, path, mime):
        raw, packed, tag = static_asset(path)
        headers = {"Cache-Control": "private, no-cache", "ETag": tag, "Vary": "Accept-Encoding"}
        if self.headers.get("If-None-Match") == tag:
            self.send_response(304)
            for name, value in headers.items():
                self.send_header(name, value)
            self.send_header("Connection", "close")
            self.end_headers()
            return
        encodings = self.headers.get("Accept-Encoding", "").lower().split(",")
        if len(packed) < len(raw) and "gzip" in (s.strip() for s in encodings):
            headers["Content-Encoding"] = "gzip"
            raw = packed
        self.reply(raw, fields=headers, mime=mime)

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
            recheck = time.monotonic()+10
            while length and time.monotonic() < user.expires:
                if user.remote and time.monotonic() >= recheck:
                    self.server.circle.member(user)
                    me = user.get("api/me")
                    circle.require(circle.restricted(me) and me["id"] == user.user and me["username"] == user.name)
                    self.check_title(user, path.split("/")[2])
                    recheck = time.monotonic()+10
                data = response.read(min(65536, length))
                if not data:
                    break
                self.wfile.write(data)
                length -= len(data)

    def cookie_key(self):
        if self.device:
            auth = self.headers.get_all("Authorization") or []
            match = re.fullmatch(r"Bearer ([A-Za-z0-9_-]{43})",auth[0]) if len(auth)==1 else None
            return session_key(match[1]) if match else None
        jar = SimpleCookie(self.headers.get("Cookie", ""))
        token = jar[self.server.cookie].value if self.server.cookie in jar else ""
        return session_key(token) if re.fullmatch(r"[A-Za-z0-9_-]{43}", token) else None

    def session(self):
        key = self.cookie_key()
        with GUARD:
            user = self.server.sessions.get(key)
            if user and self.device != user.device:
                raise Problem(401)
            if not user or user.expires <= time.monotonic() or user.until <= time.time():
                self.server.forget(key)
                raise Problem(401)
        # After a restart, verify identity with Audiobookshelf before returning
        # even the profile name. Concurrent tabs share one token rotation.
        with user.lock:
            if user.expires <= time.monotonic():
                raise Problem(401)
            if not user.access:
                user.renew()
        if user.expires <= time.monotonic():
            raise Problem(401)
        if self.server.remote:
            try:
                self.server.circle.member(user)
            except circle.Denied:
                with GUARD:
                    self.server.forget(key)
                raise
            me = user.get("api/me")
            circle.require(circle.restricted(me) and me["id"] == user.user and me["username"] == user.name)
            self.me = me
        return user

    def check_title(self, user, key):
        item = user.get("api/items/" + key)
        circle.require(item["id"] == key and circle.TAG in (item["media"].get("tags") or []))

    def set_cookie(self, token, age=None):
        lifetime = "" if age is None else f"; Max-Age={age}"
        if self.server.remote:
            lifetime += "; Secure"
        return {"Set-Cookie": f"{self.server.cookie}={token}{lifetime}; HttpOnly; SameSite=Strict; Path=/"}

    def throttle(self, old=None):
        ip, now = self.client_address[0], time.monotonic()
        with GUARD:
            self.server.prune()
            tries = [v for v in self.server.attempts.get(ip, []) if now - v < 60]
            if len(tries) >= 6 or (len(self.server.sessions) >= 32 and old not in self.server.sessions):
                raise Problem(429)
            self.server.attempts[ip] = tries + [now]

    def authenticate(self, credentials):
        name, password = credentials["username"], credentials["password"]
        if not isinstance(name, str) or not isinstance(password, str) or not name or not password:
            raise Problem(400)
        if self.server.remote:
            invite = credentials.get("invite", "")
            circle.require(isinstance(invite, str))
            self.server.circle.candidate(name, invite)
        auth = read_json(upstream(self.server.port, "login", "POST", {"username": name, "password": password},
                                  {"x-return-tokens": "true"}))
        user = Listener(self.server.port, auth)
        if self.server.remote:
            user.remote = True
            user.generation = self.server.circle.candidate(name, invite, auth["user"])
        return user

    def login(self, data):
        credentials = json.loads(data)
        remember = credentials.get("remember", False)
        if not isinstance(remember, bool) or (remember and self.server.remote):
            raise Problem(400)
        old = self.cookie_key()
        self.throttle(old)
        user = self.authenticate(credentials)
        self.grant(user, remember, old)

    def grant(self, user, remember, old=None):
        token = secrets.token_urlsafe(32)
        key = session_key(token)
        with GUARD:
            self.server.attempts.pop(self.client_address[0], None)
            if len(self.server.sessions) >= 32 and old not in self.server.sessions:
                raise Problem(429)
            if remember and (not user.refresh or not self.server.storage):
                raise Problem(422)
            self.server.forget(old)
            if remember:
                self.server.remember(key, user)
            self.server.sessions[key] = user
        if self.device:
            return self.reply(dict(user=dict(id=circle.profile_id(user.user), accessToken=token,
                                             username=user.name), pagewave=VERSION))
        self.reply({}, fields=self.set_cookie(token, TTL if remember else None))

    def pair_code(self, browser, msg):
        self.throttle()
        # A separate login keeps phone and device refresh-token rotation independent.
        user = self.authenticate(dict(username=browser.name, password=msg.get("password")))
        circle.require(user.user == browser.user and user.generation == browser.generation)
        with GUARD:
            self.server.prune()
            code = "%08d" % secrets.randbelow(100000000)
            self.server.codes[user.user] = (session_key(code), time.monotonic()+300, user)
        self.reply(dict(code=code))

    def device_route(self):
        """Allowlisted, tag-filtered projection for the existing native playback engines."""
        if any(k in self.headers for k in ("Cookie","Origin","Sec-Fetch-Site")):
            raise Problem(403)
        post = self.command == "POST"
        data = {}
        if post:
            size = int(self.headers.get("Content-Length", "-1"))
            if not 0 < size <= 16384:
                raise Problem(400)
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise Problem(400)
        path = self.path[len("/pw/v1/"):]
        if post and path == "login":
            self.throttle()
            if "code" in data:
                code = data["code"]
                circle.require(isinstance(code,str) and re.fullmatch(r"[0-9]{8}",code))
                with GUARD:
                    found = next((k for k,v in self.server.codes.items()
                                  if secrets.compare_digest(v[0],session_key(code)) and v[1]>time.monotonic()), None)
                    circle.require(found is not None)
                    user = self.server.codes.pop(found)[2]
                self.server.circle.member(user)
            else:
                user = self.authenticate(dict(username=data["username"],password=data["password"]))
            user.device = True
            return self.grant(user, bool(user.refresh))
        user = self.session()
        if post and path == "logout":
            with GUARD:
                self.server.forget(self.cookie_key())
            return self.reply({})
        if not post and path == "api/libraries":
            return self.reply(dict(libraries=[dict(id="friends",name="Shared library",mediaType="book")]))
        if not post and re.fullmatch(r"api/libraries/friends/items\?(?:[A-Za-z0-9.=&]+)",path):
            page = re.search(r"[?&]page=(\d{1,5})(?:&|$)",path)
            start = int(page[1])*100 if page else 0
            rows = user.library_items()
            user.books = rows
            return self.reply(dict(total=len(rows),results=[circle.title_data(book)
                              for _, book in list(rows.values())[start:start+100]]))
        if not post and path == "api/me":
            user.books = user.library_items()
            reverse = {key:alias for alias,(key,_) in user.books.items()}
            return self.reply(dict(id=circle.profile_id(user.user), mediaProgress=[
                circle.position(r,reverse[r["libraryItemId"]]) for r in self.me["mediaProgress"]
                if r.get("libraryItemId") in reverse and not r.get("episodeId")]))
        if post and path == "journey":
            if not user.books:
                user.books = user.library_items()
            if data.get("action") == "record":
                alias = data.get("book")
                circle.require(alias in user.books)
                data["book"] = user.books[alias][0]
            result = journey(self.server.profiles, user.user, data, user.books)
            reverse = {key:alias for alias,(key,_) in user.books.items()}
            for row in result.get("top",[]):
                row["book"] = reverse.get(row["book"],"")
            return self.reply(result)
        match = re.fullmatch(r"api/(items|me/progress)/([a-f0-9]{32})(\?expanded=1|/file/[0-9]{1,6}|/cover\?width=800&format=jpeg)?",path)
        if not match:
            raise Problem(404)
        kind, alias, suffix = match.groups()
        if alias not in user.books:
            user.books = user.library_items()
        if alias not in user.books:
            raise Problem(404)
        key, book = user.books[alias]
        self.check_title(user,key)
        if kind == "me/progress" and suffix is None:
            if post:
                with WRITES[hash((user.user,key)) % len(WRITES)]:
                    before = user.current(key,book["duration"])
                    if data.get("revision") != before["played"]:
                        raise Problem(409)
                    payload = circle.progress_update(data,before,book["duration"])
                    with user.request("api/me/progress/"+key,"PATCH",payload) as response:
                        if not 200 <= response.status < 300:
                            raise Problem(502)
                return self.reply({})
            row = user.get("api/me/progress/"+key)
            circle.require(row.get("libraryItemId",key)==key and not row.get("episodeId"))
            return self.reply(circle.position(row,alias))
        if post or kind != "items":
            raise Problem(404)
        if suffix == "?expanded=1":
            info = user.prepare(key,book)
            return self.reply(circle.title_data(info,user.files[key][0]))
        if suffix and suffix.startswith("/cover?"):
            return self.stream(user,"api/items/"+key+suffix,True)
        if suffix and suffix.startswith("/file/"):
            if key not in user.files:
                user.prepare(key,book)
            files = user.files[key][0]
            i = int(suffix.split("/")[-1])
            if 0 <= i < len(files):
                ino, filename = files[i]
                return self.stream(user,f"api/items/{key}/file/{ino}",False,filename)
        raise Problem(404)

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
            if self.path == "/native-journey":
                if msg.get("device") == "Companion":
                    raise Problem(400)
                return self.reply(journey(self.server.storage, user.user, msg))
            # Only actions filtered by library membership need the current book list.
            if msg["action"] in ("seriesView","seriesSearch","seriesApply","seriesAuto","seriesMonitor","gaps", "activity", "start", "approve", "reviewImport", "approveImport",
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
        self.device = self.server.remote and self.path.startswith("/pw/v1/")
        if self.device:
            return self.device_route()
        if post and self.path in ("/native-missing", "/native-journey"):
            if self.server.remote:
                raise Problem(404)
            return self.native_missing()
        if post:
            # WebKit sends Origin: null on same-origin POSTs under no-referrer.
            # Keep requiring the exact origin on every write, including login.
            if self.headers.get_all("Origin") != [("https://" if self.server.remote else "http://") + self.server.authority]:
                return self.reply({"error": "origin"}, 403)
            size = int(self.headers.get("Content-Length", "-1"))
            if not 0 <= size <= 4096:
                raise Problem(400)
            body = self.rfile.read(size).decode()
            if self.path == "/login":
                return self.login(body)
            if self.path == "/leave":
                with GUARD:
                    self.server.forget(self.cookie_key())
                return self.reply({}, fields=self.set_cookie("", 0))
        elif self.path == "/":
            html = (ASSETS / "tv.html").read_text("utf-8")
            marker = '<section id="pairing" hidden>'
            form = (ROOT / "login.html").read_text("utf-8")
            if self.server.remote:
                form = re.sub(r'<label class="consent">.*?</label>', '', form)
                form = form.replace("Welcome back", "Your private library").replace(
                    "Sign in to Audiobookshelf to pick up where you left off on your PC or TV.",
                    'Use your invited Audiobookshelf account.<input type="hidden" id="rememberDevice">')
            html = html.replace(marker, marker + form)
            if self.server.circle:
                html = html.replace("</head>", '<link rel="stylesheet" href="/circle.css">'
                                    '<script defer src="/circle.js"></script></head>')
            if self.server.bridge:
                html = html.replace("</head>", '<link rel="stylesheet" href="/requests.css">'
                                    '<script defer src="/requests.js"></script>'
                                    '<script defer src="/series-picker.js"></script>'
                                    '<script defer src="/missing.js"></script></head>')
            html = html.replace("</head>", '<link rel="stylesheet" href="/companion.css">'
                                '<script defer src="/rating-sync.js"></script><script defer src="/journal.js"></script><script defer src="/companion.js"></script></head>')
            return self.reply(html.encode(), mime="text/html; charset=utf-8")
        elif self.path in ("/companion.js", "/companion.css", "/circle.js", "/circle.css"):
            mime = "text/css" if self.path.endswith(".css") else "text/javascript"
            return self.asset(ROOT / self.path[1:], mime)
        elif self.path[1:] in FILES and self.path.startswith("/"):
            name = self.path[1:]
            return self.asset(ASSETS / name, FILES[name])
        elif self.path == "/missing.js" and self.server.bridge:
            return self.asset(ROOT / self.path[1:], "text/javascript")
        elif self.path == "/health":
            return self.reply({"pagewave": VERSION})
        user = self.session()
        bridge = self.server.bridge
        if post and self.path == "/circle" and self.server.circle:
            if not self.server.remote and not (bridge and bridge.allows(user)):
                raise Problem(403)
            me = self.me if self.server.remote else user.get("api/me")
            circle.require(me["id"] == user.user and me["username"] == user.name and me.get("isActive"))
            msg = json.loads(body)
            circle.require(isinstance(msg, dict))
            if self.server.remote and msg.get("action")=="pair":
                return self.pair_code(user,msg)
            if not self.server.remote and msg.get("action")=="create":
                return self.reply(self.server.circle.create(user,msg,read_json))
            return self.reply(self.server.circle.handle(user, msg, not self.server.remote, me))
        if post and self.path in ("/missing", "/journey"):
            if not (self.server.remote and self.path == "/journey") and (not bridge or not bridge.allows(user)):
                raise Problem(403)
            try:
                msg = json.loads(body)
                if not isinstance(msg, dict):
                    raise Problem(400)
                me = user.get("api/me")
                if (me.get("id") != user.user or me.get("username") != user.name
                        or me.get("isActive") is False or user.expires <= time.monotonic()):
                    raise Problem(403)
                if self.path == "/journey":
                    if msg.get("action") == "record":
                        alias = msg.get("book")
                        if alias not in user.books:
                            raise Problem(404)
                        msg.update(book=user.books[alias][0], device="Companion")
                    result = journey(self.server.profiles, user.user, msg, user.books)
                    titles = {key: book.get("title", "") for key, book in user.books.values()}
                    for item in result.get("top", []):
                        item["title"] = titles.get(item.pop("book"), "Unavailable book")
                    return self.reply(result)
                return self.reply(bridge.run(user, msg))
            except (ValueError, TypeError, KeyError):
                raise Problem(400)
        if not post:
            if self.path == "/profiles":
                return self.reply([dict(id="owner", name=user.name, avatar="library", tone="Cosy", room="day",
                                        searchScope=hashlib.sha256(('search:' + user.user).encode()).hexdigest()[:24],
                                        circle=bool(self.server.circle and (self.server.remote or bridge and bridge.allows(user))),
                                        guest=self.server.remote, missing=bool(bridge and bridge.allows(user)))])
            if self.path == "/session":
                return self.reply({})
            if self.path == "/books/owner":
                return self.reply(user.catalogue())
        match = re.fullmatch(r"/(book|audio|cover|position|finish)/([a-f0-9]{32})(?:/([0-9]{1,6}))?", self.path)
        if not match or match[2] not in user.books:
            raise Problem(404)
        action, alias, index = match.groups()
        key, book = user.books[alias]
        if self.server.remote:
            self.check_title(user, key)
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
        except circle.Denied:
            if not self.sent:
                self.reply({}, 403)
        except Exception as error:
            if not self.sent:
                try:
                    self.reply({}, error.status if isinstance(error, Problem) else 502)
                except OSError:
                    pass

    do_POST = do_HEAD = do_GET


class HomeServer(ThreadingHTTPServer):
    def __init__(self, address, port, network, session_dir=None):
        self.port = port
        self.network = network
        self.remote = False
        self.circle = None
        self.bridge = missing.configured()
        self.sessions = {}
        self.storage = None
        self.next_prune = 0
        if session_dir:
            self.restore(session_dir)
        self.codes = {}
        self.profiles = self.storage
        self.attempts = {}
        self.slots = threading.BoundedSemaphore(24)
        super().__init__(address, Companion)
        self.authority = "%s:%d" % self.server_address

    def restore(self, directory):
        # Only a digest of the browser secret names a file. Never persist
        # passwords, access tokens, library data or the cookie itself.
        try:
            directory.mkdir(parents=True, mode=0o700, exist_ok=True)
            info = directory.lstat()
            if not stat.S_ISDIR(info.st_mode) or (os.name == "posix" and
                    (info.st_uid != os.getuid() or info.st_mode & 0o077)):
                return
            paths = list(directory.glob("*.json"))
        except OSError:
            return
        self.storage = directory
        for path in paths:
            if not re.fullmatch("[0-9a-f]{64}", path.stem):
                continue
            try:
                info = path.lstat()
                if (not stat.S_ISREG(info.st_mode) or info.st_size > 20000 or
                        (os.name == "posix" and (info.st_uid != os.getuid() or info.st_mode & 0o077))):
                    continue
                record = json.loads(path.read_bytes())
                until = record["until"]
                if type(until) is not int or not time.time() < until <= time.time() + TTL:
                    path.unlink()
                    continue
                if not valid_refresh(record["refresh"]) or len(self.sessions) >= 32:
                    continue
                user = Listener(self.port)
                if self.remote:
                    if not re.fullmatch("[0-9a-f]{32}",record.get("generation","")):
                        continue
                    user.remote = user.device = True
                    user.generation = record["generation"]
                user.user = segment(record["user"])
                user.refresh = record["refresh"]
                user.until = until
                user.expires = time.monotonic() + (until - time.time())
                self.remember(path.stem, user, restored=True)
                self.sessions[path.stem] = user
            except (Problem, OSError, KeyError, TypeError, ValueError, RecursionError):
                continue

    def remember(self, key, user, restored=False):
        path = self.storage / (key + ".json")

        def save():
            temp = tempfile.NamedTemporaryFile(dir=self.storage, delete=False)
            try:
                with temp:
                    record = dict(user=user.user, refresh=user.refresh, until=user.until)
                    if user.device:
                        record["generation"] = user.generation
                    temp.write(encode(record))
                os.replace(temp.name, path)
            finally:
                Path(temp.name).unlink(missing_ok=True)

        def after_refresh():
            with GUARD:
                # Sign-out can race the network call. Never restore a removed grant.
                if self.sessions.get(key) is not user:
                    raise Problem(401)
                if user.expires <= time.monotonic() or user.until <= time.time():
                    self.forget(key)
                    raise Problem(401)
                save()

        if not restored:
            try:
                save()
            except OSError:
                raise Problem(422)
        user.persist = after_refresh

    def forget(self, key):
        user = self.sessions.get(key)
        if user:
            user.expires = 0
            if user.persist:
                (self.storage / (key + ".json")).unlink(missing_ok=True)
            del self.sessions[key]

    def prune(self):
        self.codes = {k:v for k,v in self.codes.items() if v[1]>time.monotonic()}
        for key, user in list(self.sessions.items()):
            if user.expires <= time.monotonic() or user.until <= time.time():
                self.forget(key)

    def service_actions(self):
        if time.monotonic() >= self.next_prune:
            self.next_prune = time.monotonic() + 3600
            with GUARD:
                try:
                    self.prune()
                except OSError:
                    pass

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
        return "__Host-pwfriend" if self.remote else "pwpi" + str(self.server_port)


def backup_profile(directory):
    """Back up profiles and Friends data, excluding sessions, raw invitations and media."""
    source=directory.parent/("statistics-"+directory.name)
    files=[source/(name+".sqlite3") for name in ("listening","ratings","journal","circle")]
    if not any(p.is_file() for p in files):
        return
    root=source/"backups"
    root.mkdir(mode=0o700,exist_ok=True)
    for dbfile in files:
        if not dbfile.is_file() or dbfile.is_symlink():
            continue
        final=root/(dbfile.stem+"-"+date.today().isoformat()+".sqlite3")
        if final.exists():
            continue
        fd, temp=tempfile.mkstemp(dir=root)
        os.close(fd)
        try:
            with closing(sqlite3.connect(dbfile.resolve().as_uri()+"?mode=ro",uri=True)) as db, closing(sqlite3.connect(temp)) as target:
                db.backup(target,pages=128)
                if target.execute("PRAGMA integrity_check").fetchone()[0]!="ok":
                    raise IOError("Profile snapshot could not be verified")
            os.replace(temp,final)
        finally:
            Path(temp).unlink(missing_ok=True)
        for stale in sorted(root.glob(dbfile.stem+"-????-??-??.sqlite3"))[:-7]:
            stale.unlink()


def snapshot_loop(directory):
    while True:
        try:
            backup_profile(directory)
        except (OSError,sqlite3.Error):
            print("Profile backup pending. Check disk space and permissions.",flush=True)
        time.sleep(3600)


def friends_server(home, host, port=46329):
    circle.require(home.storage and home.bridge)
    space = circle.Circle(home.storage, host, home.bridge)
    remote = HomeServer(("127.0.0.1", port), home.port, ipaddress.ip_network("127.0.0.1/32"))
    remote.remote = True
    remote.bridge = None
    remote.authority = host
    remote.profiles = home.storage
    remote.restore(home.storage.parent/("devices-"+home.storage.name+"-"+circle.digest(host)[:16]))
    remote.circle = home.circle = space
    return remote


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--bind", required=True, type=ipaddress.IPv4Interface, help="Pi IPv4 with subnet prefix")
    parser.add_argument("--port", type=int, default=46328)
    parser.add_argument("--abs-port", type=int, default=13378)
    opts = parser.parse_args()
    if not any(opts.bind.network.subnet_of(ipaddress.ip_network(cidr))
               for cidr in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.0/8")):
        parser.error("Choose the private home network interface")
    directory = Path.home() / ".local/share/pagewave-companion" / f"sessions-{opts.port}-{opts.abs_port}"
    with HomeServer((str(opts.bind.ip), opts.port), opts.abs_port, opts.bind.network, directory) as server:
        config = Path.home()/".config/pagewave-companion/friends-host"
        if config.is_file():
            remote = friends_server(server, config.read_text("ascii").strip())
            threading.Thread(target=remote.serve_forever, daemon=True).start()
        threading.Thread(target=snapshot_loop,args=(directory,),daemon=True).start()
        server.serve_forever()

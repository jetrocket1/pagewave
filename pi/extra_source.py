"""Owner-initiated, metadata-only lookups for I Am Going To Read."""
import http.client
import json
import re
import threading
import time
import unicodedata
from urllib.parse import quote

_HOST = "books.165-227-9-167.nip.io"
_lock = threading.Lock()
_cache = {}
_next = {}


def _words(text):
    folded = unicodedata.normalize("NFKD", text.casefold())
    return " ".join(re.findall(r"[^\W_]+", "".join(c for c in folded if not unicodedata.combining(c))))


def _label(value):
    if not isinstance(value, str) or re.search(r"(?i)://|magnet:|www\.|[a-f0-9]{32,}|[\\\u202a-\u202e\u2066-\u2069]", value):
        return ""
    return " ".join(value.split())[:200]


def _row(item, live):
    if not isinstance(item, dict):
        return None
    title = _label(item.get("title"))
    if not title or item.get("isAudio") is False:
        return None
    if live:
        categories = str(item.get("categories", ""))[:300]
        if re.search(r"e-?book|\bepub\b", categories+" "+title, re.I) and not re.search(r"audio", categories, re.I):
            return None
        text = title
    else:
        if item.get("isAudio") is not True or not item.get("audioCount"):
            return None
        files = item.get("files")
        text = " ".join(str(f.get("name", ""))[-12:] for f in files[:100] if isinstance(f, dict)) if isinstance(files, list) else ""
    formats = sorted(set(re.findall(r"(?i)\b(?:m4b|mp3|m4a|aac|flac|ogg|opus|wav)\b", text.upper())))
    size = item.get("size" if live else "audioSize")
    return dict(title=title, author=_label(item.get("author")), format=", ".join(formats),
                size=size if type(size) is int and 0 < size < 2**44 else 0)


def _fetch(query):
    # Never follow redirects or use URLs, cookies or tokens from the client or listings.
    live = bool(query)
    path = "/api/search?q="+quote(query, safe="") if live else "/api/library"
    limit = (2 if live else 16)*1024*1024
    conn = http.client.HTTPSConnection(_HOST, timeout=20)
    try:
        conn.request("GET", path, headers={"Accept": "application/json", "User-Agent": "Pagewave/12.2"})
        with conn.getresponse() as res:
            if res.status == 429:
                return "limited", []
            if res.status != 200 or res.headers.get_content_type() != "application/json":
                return "unavailable", []
            body = res.read(limit+1)
            if len(body) > limit:
                return "unavailable", []
            data = json.loads(body)
            items = data.get("results" if live else "books") if isinstance(data, dict) else None
            if not isinstance(items, list):
                return "unavailable", []
            return "ok", [r for r in (_row(item, live) for item in items) if r]
    finally:
        conn.close()


def search(title, live=False):
    if not isinstance(title, str) or type(live) is not bool or not 1 <= len(title) <= 200 or not _words(title):
        raise ValueError()
    title = " ".join(title.split())
    key = _words(title) if live else ""
    # One refresh at a time. Cache only display metadata, in memory on this Pi.
    if not _lock.acquire(False):
        return dict(state="busy", rows=[])
    try:
        now = time.monotonic()
        if key not in _cache or _cache[key][0] <= now:
            if _next.get("limit", 0) > now:
                return dict(state="limited", rows=[])
            if _next.get(live, 0) > now:
                return dict(state="busy", rows=[])
            _next[live] = now + 5
            try:
                state, rows = _fetch(title if live else "")
            except TimeoutError:
                return dict(state="timeout", rows=[])
            except (OSError, ValueError, http.client.HTTPException, RecursionError):
                return dict(state="unavailable", rows=[])
            if state != "ok":
                if state == "limited":
                    _next["limit"] = time.monotonic()+300
                return dict(state=state, rows=[])
            if len(_cache) >= 32 and key not in _cache:
                del _cache[next(k for k in _cache if k)]
            _cache[key] = (time.monotonic()+(120 if live else 900), rows[:30] if live else rows)
        rows = _cache[key][1]
        if not live:
            needle = " "+_words(title)+" "
            rows = [r for r in rows if needle in " "+_words(r["title"])+" "]
        return dict(state="external", rows=rows[:20])
    finally:
        _lock.release()

"""Owner controls for one verified, incomplete Pagewave qBittorrent transfer."""
import hmac
import re
import secrets
import threading
import time

from . import config, db, dlclients, torrent

LOCK = threading.Lock()  # Shared with the single-process Wizarrd tracker.
_SECRET = secrets.token_bytes(32)
PAUSED = {"stoppedDL", "pausedDL"}
RUNNING = {"downloading", "forcedDL", "stalledDL", "queuedDL", "metaDL", "forcedMetaDL"}
ACTIONS = {"pauseTransfer", "resumeTransfer", "cancelTransfer"}


def ticket(row, t):
    if not getattr(torrent, "PAGEWAVE_CONTROLS", False):
        return None
    from . import cleanup, search
    if not getattr(search, "PAGEWAVE_CONTROLS", False) or "cancelled" not in cleanup.ACTIVE:
        return None
    marker = row["marker"] or ""
    key = t.get("hash") or ""
    phase = t.get("state")
    if (row["source"] != "audiobookbay" or row["state"] not in ("queued", "downloading")
            or row["bundle"] or row["replaces"] or not re.fullmatch(rf'abw-{row["book_id"]}-[0-9a-f]{{8}}', marker)
            or not re.fullmatch(r"[a-f0-9]{40}(?:[a-f0-9]{24})?", key) or key != row["client_id"]
            or t.get("tags") != marker or t.get("category") != "pagewave" or config.QBIT_CATEGORY != "pagewave"
            or t.get("save_path", "").rstrip("/") != f"{config.QBIT_SAVE_ROOT}/{marker}"
            or phase not in PAUSED | RUNNING or not 0 <= t.get("progress", 1) < 1):
        return None
    data = (row["id"], row["created"], marker, key, phase in PAUSED)
    return hmac.digest(_SECRET, repr(data).encode(), "sha256").hex()[:32]


def timer(marker):
    row = db.conn().execute("SELECT value FROM setting WHERE key=?", ("pagewave_timer_"+marker,)).fetchone()
    return int(row[0]) if row else 0


def remember(marker, value):
    db.conn().execute("INSERT OR REPLACE INTO setting(key,value) VALUES(?,?)",
                      ("pagewave_timer_"+marker, str(value)))


def read(q, row):
    matches = q.http.get("/api/v2/torrents/info", params={"tag": row["marker"]},
                         timeout=2).raise_for_status().json()
    if not isinstance(matches, list) or len(matches) > 1:
        raise ValueError()
    return matches[0] if matches else {}


def change(q, row, action):
    key = row["client_id"]
    data = {"hashes": key}
    if action == "delete":
        data["deleteFiles"] = "false"
    q.http.post("/api/v2/torrents/"+action, data=data, timeout=2).raise_for_status()
    until = time.monotonic()+1.5
    while time.monotonic() < until:
        t = read(q, row)
        if action == "delete":
            if not t and q.by_hash(key) is None:
                return
        elif ticket(row, t) and (t["state"] in PAUSED) == (action == "stop"):
            return
        time.sleep(.1)
    raise TimeoutError()


def control(book, op, supplied):
    if op not in ACTIONS or not isinstance(supplied, str) or not re.fullmatch("[a-f0-9]{32}", supplied):
        return {"state": "changed"}
    if not LOCK.acquire(timeout=.5):
        return {"state": "busy"}
    try:
        rows = db.conn().execute("""
            SELECT d.* FROM download d JOIN book b ON b.id=d.book_id LEFT JOIN edition e ON e.id=b.edition_id
             WHERE b.id=? AND b.owned=0 AND b.ignored IS NULL AND coalesce(e.monitored,1)=1
               AND d.state IN ('queued','downloading','arrived','review','verified','imported')
               AND (EXISTS(SELECT 1 FROM book WHERE edition_id=e.id AND owned=1 AND abs_item_id IS NOT NULL)
                    OR (b.edition_id IS NULL AND d.auto=0 AND EXISTS(SELECT 1 FROM setting
                         WHERE key='pagewave_single_'||d.marker AND value=CAST(b.id AS TEXT))))
        """, (book,)).fetchall()
        if len(rows) != 1 or dlclients.torrent_client() != "qbittorrent":
            return {"state": "changed"}
        row = rows[0]
        marker = row["marker"]
        with torrent.Qbit() as q:
            t = read(q, row)
            if not hmac.compare_digest(ticket(row, t) or "", supplied):
                return {"state": "changed"}
            paused = t["state"] in PAUSED
            if op == "resumeTransfer":
                if not paused:
                    return {"state": "changed"}
                remember(marker, int(time.time()))
                change(q, row, "start")
                return {"state": "resumed"}
            if not paused:
                change(q, row, "stop")
            if op == "pauseTransfer":
                return {"state": "paused"}
            # Never remove a transfer that finished during the stop request.
            stopped = read(q, row)
            if not ticket(row, stopped) or stopped["state"] not in PAUSED:
                return {"state": "changed"}
            # A lost reply must not turn a cancellation into a retryable failure.
            remember(marker, -1)
            change(q, row, "delete")
            from . import search
            updated = db.conn().execute("""
                UPDATE download SET state='cancelled', updated=?
                 WHERE id=? AND marker=? AND client_id=? AND state IN ('queued','downloading')
            """, (search._now(), row["id"], marker, row["client_id"]))
            return {"state": "cancelled" if updated.rowcount == 1 else "uncertain"}
    except Exception:
        return {"state": "uncertain"}
    finally:
        LOCK.release()

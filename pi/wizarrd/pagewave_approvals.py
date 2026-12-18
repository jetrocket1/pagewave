"""Narrow manual download interface for AudioBook Wizarrd 0.15.31."""
import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import hmac
import json
from pathlib import Path
import secrets
from . import pagewave_singles as singles
import threading
import time

from fastapi.responses import JSONResponse
from . import db, search, torrent, pagewave_controls

KEY = bytes.fromhex(Path("/run/secrets/pagewave-approvals").read_text().strip())
if len(KEY) != 32:
    raise ValueError("Invalid Pagewave pairing secret")
LOCK = threading.Lock()
JOBS = {}
NONCES = {}
TTL = 600
# Keep slow source lookups off the catalogue workers. Only read jobs enter
# these bounded queues. An approval still runs exactly once under its ticket.
CATALOGUE = ThreadPoolExecutor(max_workers=2, thread_name_prefix="catalogue")
RECORDINGS = ThreadPoolExecutor(max_workers=1, thread_name_prefix="recordings")
MAX_RESULTS = 40
MAX_PENDING = 6


class Changed(Exception):
    pass


def missing(book_id):
    book, siblings = search.book_ctx(book_id)
    if (book["owned"] or book["ignored"] or not book["edition_id"] or
            (book["release_date"] or "") > date.today().isoformat() or
            search.active_download(book_id)):
        raise Changed()
    ok = db.conn().execute("""
        SELECT 1 FROM edition e WHERE e.id=? AND coalesce(e.monitored,1)=1
        AND EXISTS(SELECT 1 FROM book WHERE edition_id=e.id AND owned=1 AND abs_item_id IS NOT NULL)
        AND NOT EXISTS(SELECT 1 FROM download WHERE book_id=? AND state='imported')
    """, (book["edition_id"], book_id)).fetchone()
    if not ok:
        raise Changed()
    return book, siblings


def identity(book):
    return tuple(book[k] for k in ("id", "edition_id", "asin", "title", "author", "sequence"))


def acceptable(hit):
    return (hit.get("source") == "audiobookbay" and hit.get("guid") and
            hit.get("verdict") in ("sicher", "unsicher") and not hit.get("bundle")
            and not hit.get("hidden_until") and not hit.get("declined")
            and 0 < (hit.get("size") or 0) <= 4 * 1024**3)


def worker(job, release=None):
    try:
        single = job.get("single")
        if single:
            book, siblings = singles.context(single)
        elif job["book"]:
            book, siblings = missing(job["book"])
            if identity(book) != job["identity"]:
                raise Changed()
        if not job["book"] and not single:
            update = singles.catalogue(job["query"])
        elif release is not None and single:
            singles.queue(single, release)
            update = {"state": "queued"}
        elif release is not None:
            if not acceptable(release) or not torrent.known(release["guid"]):
                raise Changed()
            # Keep the server's checks for duplicates, blocked releases and free space.
            search.grab(book["id"], release, auto=False)
            update = {"state": "queued"}
        else:
            # Read the configured torrent sources only. Do not run an automation
            # task or change the results used by scheduled searches.
            def enough(rows):
                return search._sure_single(book, siblings, rows, set(search.rejected_reasons(book["id"])),
                                           search.wrong_takes(book["id"]))
            hits, warnings, _ = search._ask("audiobookbay", book, enough=enough)
            for hit in hits:
                hit.update(search.scoring.score(book, hit, siblings))
            search._mark_blocked(book["id"], hits)
            choices = {}
            rows = []
            for hit in sorted(hits, key=search._rank):
                if not acceptable(hit) or not torrent.known(hit["guid"]):
                    continue
                choice = secrets.token_hex(16)
                choices[choice] = hit
                rows.append(dict(choice=choice, title=str(hit["title"])[:360],
                                 source=str(hit.get("indexer") or "Torrent")[:96],
                                 size=int(hit["size"]), confident=hit["verdict"] == "sicher"))
                if len(rows) >= 40:
                    break
            update = dict(state="ready", choices=choices, rows=rows, partial=bool(warnings))
    except (Changed, LookupError):
        update = {"state": "changed"}
    except Exception:
        # Never expose upstream errors, source URLs or credentials.
        update = {"state": "uncertain" if release is not None else "failed"}
    with LOCK:
        job.update(update, until=time.monotonic()+TTL)


# Read snapshots only. Wizarrd's normal torrent tracker may stop completed
# torrents, so it must never be invoked by a progress request.
ACTIVITY_LOCK = threading.Lock()
_client = None
_checked = {}


def live_transfers(rows):
    from . import dlclients
    global _client
    active = {r["marker"] for r in rows if r["source"] == "audiobookbay"
              and r["state"] in ("queued", "downloading") and r["marker"]}
    if not active or dlclients.torrent_client() != "qbittorrent":
        if _client:
            _client.http.close()
            _client = None
        return {}
    try:
        if _client is None:
            _client = torrent.Qbit()
        transfers = _client.http.get("/api/v2/torrents/info", timeout=4).raise_for_status().json()
        return {tag.strip(): t for t in transfers for tag in (t.get("tags") or "").split(",")
                if tag.strip() in active}
    except Exception:
        if _client:
            _client.http.close()
            _client = None
        return {}


def activity():
    from . import pagewave_imports
    with ACTIVITY_LOCK:
        rows = db.conn().execute("""
            SELECT d.id,d.book_id,d.marker,d.created,d.state,d.updated,d.progress,d.size,
                   d.source,d.auto,d.client_id,d.bundle,d.replaces,b.title,b.author,b.edition_id
              FROM download d JOIN book b ON b.id=d.book_id LEFT JOIN edition e ON e.id=b.edition_id
             WHERE d.state IN ('queued','downloading','arrived','review','verified','imported')
               AND b.owned=0 AND b.ignored IS NULL AND coalesce(e.monitored,1)=1
             ORDER BY d.id DESC
        """).fetchall()
        live = live_transfers(rows)
        snapshots = []
        seen = set()
        keep = set()
        for r in rows:
            bid = r["book_id"]
            if bid in seen:
                continue
            seen.add(bid)
            anchors = [x[0] for x in db.conn().execute("""
                SELECT abs_item_id FROM book WHERE edition_id=? AND owned=1 AND abs_item_id IS NOT NULL
            """, (r["edition_id"],))]
            single = not r["edition_id"] and singles.marked(r)
            if not anchors and not single:
                continue
            state = r["state"]
            item = dict(book=str(bid), transfer=str(r["id"])+"@"+r["created"],
                        title=r["title"], anchors=anchors, status=state)
            if single:
                item.update(single=True, author=r["author"])
            if state in ("queued", "downloading"):
                t = live.get(r["marker"], {})
                control = pagewave_controls.ticket(r, t)
                if control:
                    item["control"] = control
                fraction = max(0, min(1, t.get("progress", r["progress"] or 0)))
                size = max(0, int(t.get("size") or r["size"] or 0))
                speed = max(0, int(t.get("dlspeed") or 0))
                phase = t.get("state")
                if phase in ("error", "missingFiles"):
                    state = "problem"
                elif phase in ("checkingDL", "checkingUP", "checkingResumeData", "moving"):
                    state = "checking"
                elif fraction >= 1:
                    state = "arrived"
                elif phase in ("pausedDL", "stoppedDL"):
                    state = "paused"
                elif phase == "stalledDL":
                    state = "stalled"
                elif phase == "queuedDL":
                    state = "queued"
                elif speed or fraction:
                    state = "downloading"
                item.update(status=state, live=bool(t), progress=fraction, size=size, speed=speed)
            elif state in ("verified", "review"):
                # Only alert when the same checks used by Review import succeed.
                key = (r["id"], r["updated"], state, db.setting("auto_import"))
                keep.add(key)
                cached = _checked.get(key)
                if not cached or cached[0] <= time.monotonic():
                    try:
                        pagewave_imports.preview(bid)
                        ready = True
                    except Exception:
                        ready = False
                    cached = _checked[key] = (time.monotonic()+30, ready)
                item["ready"] = cached[1]
            snapshots.append(item)
        for key in list(_checked):
            if key not in keep:
                del _checked[key]
        return dict(state="activity", rows=snapshots)


def gaps(user):
    from . import api
    groups = []
    for s in api.load(user).values():
        if not s["owned"]:
            continue
        for e in api.public(s, True, user)["editions"]:
            if not e["monitored"] or not e["owned"]:
                continue
            anchors = [b["abs_item_id"] for b in e["books"] if b.get("abs_item_id") and b["state"] == "owned"]
            books = []
            for b in e["books"]:
                state = b["state"]
                if state not in ("missing", "upcoming", "searching") or b.get("download"):
                    continue
                books.append(dict(book=str(b["id"]), asin=b.get("asin") or "", title=b["title"],
                                  author=b.get("author"), date=b.get("release_date"), volume=b.get("sequence"),
                                  status="upcoming" if state == "upcoming" else "missing"))
            if anchors and books:
                groups.append(dict(series=e["name"], anchors=anchors, books=books))
    return dict(state="gaps", rows=groups)


def start_search(job, fingerprint, parent=None):
    # Called under LOCK. Same-user reopens follow the original in-flight search.
    catalogue = "query" in job
    pending = 0
    for ticket, prior in JOBS.items():
        if prior["state"] != "searching":
            continue
        if prior["user"] == job["user"] and prior.get("fingerprint") == fingerprint:
            return dict(state="searching", ticket=ticket)
        if ("query" in prior) == catalogue:
            pending += 1
    if pending >= MAX_PENDING:
        return dict(state="busy")

    # An old result may expire early under pressure. Never evict work in
    # progress, an approval receipt, or the catalogue this selection came from.
    if len(JOBS) >= MAX_RESULTS:
        candidates = [key for key, old in JOBS.items() if key != parent and
                      old["state"] in ("catalogue", "ready", "failed", "changed")]
        if not candidates:
            return dict(state="busy")
        del JOBS[min(candidates, key=lambda key: JOBS[key]["until"])]
    ticket = secrets.token_hex(16)
    job["fingerprint"] = fingerprint
    JOBS[ticket] = job
    try:
        (CATALOGUE if catalogue else RECORDINGS).submit(worker, job)
    except RuntimeError:
        del JOBS[ticket]
        return dict(state="busy")
    return dict(state="searching", ticket=ticket)


def handle(msg, user):
    op = msg["op"]
    if op == "gaps":
        return gaps(user)
    if op == "activity":
        return activity()
    if op == "epubs":
        try:
            report = json.loads(Path("/data/pagewave-epubs/results.json").read_text(encoding="utf-8"))
            if report["state"] == "epubs":
                report.pop("providers", None)
                report.pop("feeds", None)
                for row in report["rows"]:
                    row.pop("digest", None)
                return report
        except (OSError, KeyError, ValueError, TypeError):
            pass
        return {"state": "unavailable"}
    if op == "ping":
        return {"state": "paired"}
    if op in ("reviewImport", "approveImport", "importStatus"):
        from . import pagewave_imports
        return pagewave_imports.handle(msg, user)
    book_id = int(msg["book"])
    solo = op in ("catalogue", "recordings", "singleStatus", "approveSingle")
    if (book_id < 1 and not solo) or (solo and book_id != 0):
        raise Changed()
    if op in pagewave_controls.ACTIONS:
        return pagewave_controls.control(book_id, op, msg.get("ticket"))
    with LOCK:
        now = time.monotonic()
        for key in list(JOBS):
            if JOBS[key]["until"] <= now and JOBS[key]["state"] not in ("sending", "searching"):
                del JOBS[key]
        if op in ("catalogue", "recordings"):
            job = dict(book=0, user=user, state="searching", until=now+1200)
            if op == "catalogue":
                query = msg.get("query")
                if not isinstance(query, str) or not 2 <= len(query.strip()) <= 120:
                    raise Changed()
                job["query"] = query.strip()
                return start_search(job, ("catalogue", job["query"].casefold()))
            else:
                prior = JOBS.get(msg["ticket"])
                if not prior or prior["state"] != "catalogue" or prior["user"] != user:
                    raise Changed()
                single = prior["choices"].get(msg["choice"])
                if not single or singles.duplicate(single):
                    raise Changed()
                job["single"] = single
            return start_search(job, ("recordings", single["asin"]), msg["ticket"])
        if op == "start":
            book, _ = missing(book_id)
            if (book["asin"] or "") != msg["asin"]:
                raise Changed()
            for key, job in JOBS.items():
                if (job["user"] == user and job["book"] == book_id and job["identity"] == identity(book)
                        and job["state"] == "ready" and job["rows"]):
                    return dict(state="ready", ticket=key, rows=job["rows"], partial=job["partial"])
            for key, job in JOBS.items():
                if job["state"] == "sending" and job["book"] == book_id:
                    if job["user"] == user:
                        return dict(state="sending", ticket=key)
                    return {"state": "busy"}
            job = dict(book=book_id, identity=identity(book), user=user,
                       state="searching", until=now+1200)
            return start_search(job, ("start", job["identity"]))
        job = JOBS.get(msg["ticket"])
        if not job or job["user"] != user or job["book"] != book_id:
            raise Changed()
        if op in ("approve", "approveSingle"):
            if job["state"] != "ready" or msg["choice"] not in job["choices"]:
                raise Changed()
            if any(j["state"] == "sending" for j in JOBS.values()):
                return {"state": "busy"}
            selected = job["choices"][msg["choice"]]
            # Invalidate every alternative, including previous searches for this book.
            for other in JOBS.values():
                if (other["book"] == book_id and other["state"] == "ready" and
                        (book_id or other["single"]["asin"] == job["single"]["asin"])):
                    other.update(state="changed", choices={}, rows=[])
            job.update(state="sending", until=now+1200)
            threading.Thread(target=worker, args=(job, selected), daemon=True).start()
        elif op not in ("poll", "singleStatus"):
            raise Changed()
        return {k: job[k] for k in ("state", "rows", "partial") if k in job}


def sign(data):
    return hmac.digest(KEY, data, "sha256").hex()


def dispatch(body, signature, user):
    if not signature.isascii() or not hmac.compare_digest(sign(body), signature):
        return JSONResponse({}, 403)
    try:
        msg = json.loads(body)
        nonce = msg["nonce"]
        now = time.time()
        if not isinstance(nonce, str) or len(nonce) != 32 or abs(int(msg["time"])-now) > 90:
            raise ValueError()
        with LOCK:
            for old in list(NONCES):
                if NONCES[old] < now:
                    del NONCES[old]
            if nonce in NONCES or len(NONCES) >= 1000:
                raise ValueError()
            NONCES[nonce] = now+181
        try:
            result = handle(msg, user)
        except (LookupError, Changed, ValueError):
            result = {"state": "changed"}
        data = json.dumps(dict(result, nonce=nonce)).encode()
        return JSONResponse({"data": base64.b64encode(data).decode(), "mac": sign(data)},
                            headers={"Cache-Control": "no-store"})
    except (TypeError, ValueError, KeyError):
        return JSONResponse({}, 400)

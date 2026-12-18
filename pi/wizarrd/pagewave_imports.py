"""Review one completed Wizarrd transfer and explicitly approve a new folder."""
from datetime import date
import json
from pathlib import Path
import secrets
import threading
import time

from . import config, db, i18n, importer, libraries, search, verify

from . import pagewave_health as health

LOCK = threading.Lock()
JOBS = {}
TTL = 600


class Blocked(Exception):
    """Only fixed, safe messages may be shown to the owner."""


def preview(book_id):
    book, _ = search.book_ctx(book_id)
    c = db.conn()
    if (book["owned"] or book["ignored"] or
            (book["release_date"] or "") > date.today().isoformat() or
            (book["edition_id"] and not c.execute("""SELECT 1 FROM edition e WHERE e.id=? AND coalesce(e.monitored,1)=1
              AND EXISTS(SELECT 1 FROM book WHERE edition_id=e.id AND owned=1
                         AND abs_item_id IS NOT NULL)""", (book["edition_id"],)).fetchone())):
        raise Blocked("The book or its series has changed. Refresh Activity.")
    rows = c.execute("""SELECT * FROM download WHERE book_id=? AND state IN
        ('queued','downloading','arrived','verified','review','imported')""", (book_id,)).fetchall()
    if len(rows) != 1 or rows[0]["state"] not in ("verified", "review"):
        raise Blocked("There is no single completed download ready to review. Refresh Activity.")
    d = dict(rows[0])
    if not book["edition_id"]:
        from .pagewave_singles import marked
        if not marked(d):
            raise Blocked("This recording was not requested through Pagewave.")
    if not config.IMPORT_ENABLED:
        raise Blocked("Imports are disabled on the server.")
    if d["auto"] and d["state"] == "verified" and db.setting("auto_import") == "1":
        raise Blocked("Wizarrd is handling this automatic import. Refresh Activity shortly.")
    checks = json.loads(d["checks"] or "[]")
    if d["source"] != "audiobookbay" or d["bundle"] or d["replaces"] or d["misfit"] or any(
            x.get("kind") == "pack" for x in checks):
        raise Blocked("Only single recordings from the configured torrent client can be imported here. Bundles and replacements need separate review.")
    if (not d["verified_at"] or d["error"] or not checks or
            any(x.get("status") not in ("ok", "warn") for x in checks)):
        raise Blocked("Verification is incomplete or a check failed. This recording cannot be imported.")
    # Mirror Wizarrd's alternate-edition handling before showing the destination.
    alt = next((x for x in checks if x.get("kind") == "edition"), None)
    if alt:
        book.update(asin=alt["asin"], narrator=alt.get("narrator") or book.get("narrator"))
        if alt.get("year"):
            book["release_date"] = str(alt["year"])+"-01-01"
    if book.get("asin") and c.execute("SELECT 1 FROM book WHERE asin=? AND owned=1", (book["asin"],)).fetchone():
        raise Blocked("This recording is already in the library.")
    root = Path(libraries.root(book))
    source = importer.source_dir(d)
    if (root != Path(config.LIBRARY_ROOT[book["lang"]]) or root.resolve() != root
            or source.parent != Path(config.TORRENT_COMPLETE_ROOT) or source.resolve() != source
            or not source.is_dir() or not root.is_dir()):
        raise Blocked("The download or import folder is unavailable.")
    plan = importer.plan(book, d)
    target = Path(plan["target"])
    if (plan["problems"] or plan["merge"] or target.exists() or target.is_symlink()
            or target.resolve() != target or root not in target.parents or importer.busy(target)):
        raise Blocked("The destination is unavailable or conflicts with an existing book. Pagewave will not overwrite it.")
    files = []
    names = set()
    audio = 0
    for rel in sorted(plan["files"]):
        path = source / rel
        if (not path.is_file() or path.resolve() != path or source not in path.parents or
                path.name.casefold() in names):
            raise Blocked("There are conflicting or unavailable files in this recording.")
        names.add(path.name.casefold())
        stat = path.stat()
        files.append((rel, stat.st_dev, stat.st_ino, stat.st_size, stat.st_mtime_ns, stat.st_ctime_ns))
        audio += path.suffix.lower() in verify.AUDIO
    if not audio or plan["bytes"] <= 0:
        raise Blocked("No audio files were found.")
    # Only the optional GraphicAudio importer changes the new sidecar.
    tags = importer.pagewave_grouped(book) if hasattr(importer, "pagewave_grouped") else book
    details = dict(title=book["title"], author=book["author"], narrator=book.get("narrator"),
                   series=tags.get("series"), volume=tags.get("sequence"), release=d["release_title"],
                   source=d["indexer"], size=plan["bytes"], audio=audio, files=len(files),
                   destination=target.relative_to(root).as_posix(), warning=d["state"] == "review"
                   or any(x["status"] == "warn" for x in checks),
                   checks=[dict(name=i18n.tr(x["name"], "en"), status=x["status"],
                                text=i18n.tr(x["text"], "en")) for x in checks])
    if not health.space(root,plan["bytes"]):
        raise Blocked("Not enough space for this import. Check storage in System health.")
    health.archive_checks(source,details["checks"])
    details["warning"]=any(x["status"]=="warn" for x in details["checks"]) or (
        d["state"]=="review" and not any(x["status"]=="warn" for x in checks))
    # Never accept paths, transfer IDs or override flags from Windows.
    stamp = (d, book.get("asin"), book.get("edition_id"), str(target), files, source, dict(book), details)
    return details, stamp


# A completed probe can be reused for an hour, but never without a fresh
# destination, metadata, transfer and filesystem check. Tickets stay short-lived.
CACHE={}
CACHE_TTL=3600


def cached(job,stamp):
    with LOCK:
        item=CACHE.get((job["user"],job["book"]))
        if item and item["expires"]>time.monotonic() and item["stamp"]==stamp:
            return item


def notices(user):
    with LOCK:
        return [dict(id=item["id"],book=str(book),title=item["stamp"][-1]["title"],
                     warning=any(c["status"]=="warn" for c in item["checks"]) or item["stamp"][-1]["warning"])
                for (owner,book),item in CACHE.items()
                if owner==user and item["expires"]>time.monotonic()]


def status(job):
    state=job["state"]
    reply=dict(state=state)
    if state=="review":
        reply.update(details=job["details"],choice=job["choice"])
    elif job.get("message"):
        reply["message"]=job["message"]
    if state=="checking" and "total" in job:
        done=job["done"]
        total=job["total"]
        reply.update(track=done+1,total=total)
        if done>=2:
            elapsed=time.monotonic()-job["started"]
            reply["eta"]=max(1,round(elapsed*(total-done)/done))
    return reply


def progress_for(user,book):
    with LOCK:
        for job in JOBS.values():
            if job["book"]==book and job["user"]==user and job["state"]=="checking":
                return status(job)


def worker(job, commit):
    key=(job["user"],job["book"])
    def progress(done,total):
        with LOCK:
            job.setdefault("started",time.monotonic())
            job.update(done=done,total=total)
    try:
        details, stamp = preview(job["book"])
        if commit:
            if stamp != job["stamp"]:
                update = dict(state="changed")
            else:
                search.import_download(stamp[0]["id"], overwrite=False)
                update = dict(state="imported")
            with LOCK:
                CACHE.pop(key,None)
        else:
            item=cached(job,stamp)
            reuse=item is not None
            if not reuse:
                with LOCK:
                    CACHE.pop(key,None)
                try:
                    extra=health.audio_checks([stamp[5] / f[0] for f in stamp[4]
                              if Path(f[0]).suffix.lower() in verify.AUDIO], stamp[6], progress)
                except Exception:
                    raise Blocked("Could not read track "+str(job.get("done",0)+1)+
                                  ". Check the recording and server media tools.")
                if preview(job["book"])[1]!=stamp:
                    raise Blocked("Files or destination changed during verification. Review again.")
                item=dict(stamp=stamp,checks=extra,id=secrets.token_hex(12),expires=time.monotonic()+CACHE_TTL)
                with LOCK:
                    if len(CACHE)>=64:
                        del CACHE[min(CACHE,key=lambda k:CACHE[k]["expires"])]
                    CACHE[key]=item
            details=dict(details,checks=details["checks"]+item["checks"],cached=reuse,
                         warning=details["warning"] or any(x["status"]=="warn" for x in item["checks"]))
            update = dict(state="review", details=details, stamp=stamp, choice=secrets.token_hex(16))
    except Blocked as exc:
        update = dict(state="blocked", message=str(exc))
    except Exception:
        update = dict(state="uncertain" if commit else "failed")
    if commit:
        try:
            health.store.review(job["ticket"],job["user"],job["book"],job["stamp"][0]["id"],update["state"],update.get("message",""))
        except Exception:
            update=dict(state="uncertain")
    with LOCK:
        job.update(update, until=time.monotonic()+TTL)


def handle(msg, user):
    book = int(msg["book"])
    op = msg["op"]
    with LOCK:
        now = time.monotonic()
        for key in list(JOBS):
            if JOBS[key]["until"] < now and JOBS[key]["state"] not in ("checking","importing"):
                del JOBS[key]
        if op == "reviewImport":
            for key, other in list(JOBS.items()):
                if other["book"] == book and other["user"] == user:
                    if other["state"] in ("checking", "importing"):
                        return dict(status(other),ticket=key)
                    del JOBS[key]
            if len(JOBS) >= 64 or sum(j["state"] == "checking" for j in JOBS.values()) >= 3:
                return dict(state="busy")
            ticket = secrets.token_hex(16)
            job = dict(ticket=ticket,book=book, user=user, state="checking", until=now+TTL)
            JOBS[ticket] = job
            threading.Thread(target=worker, args=(job, False), daemon=True).start()
            return dict(state="checking", ticket=ticket)
        job = JOBS.get(msg["ticket"])
        if not job and op=="importStatus":
            return health.store.receipt(msg["ticket"],user,book,True) or dict(state="changed")
        if not job or job["user"] != user or job["book"] != book:
            return dict(state="changed")
        if op == "approveImport":
            if job["state"] != "review" or msg.get("choice") != job["choice"]:
                return dict(state="changed")
            if any(j["state"] == "importing" for j in JOBS.values()):
                return dict(state="busy")
            health.store.review(msg["ticket"],user,book,job["stamp"][0]["id"],"importing")
            job["state"] = "importing"
            threading.Thread(target=worker, args=(job, True), daemon=True).start()
        elif op != "importStatus":
            return dict(state="changed")
        return status(job)

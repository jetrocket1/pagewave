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
from . import db, search, torrent, pagewave_controls, pagewave_health as health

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
RECORDINGS = ThreadPoolExecutor(max_workers=2, thread_name_prefix="recordings")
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


def match_info(hit):
    """Translate only known signals from the pinned scorer. Never forward raw reasons."""
    import re
    reasons=[str(r.get("text") or "") for r in hit.get("reasons",[])]
    title="Titel passt" in reasons
    author="Autor genannt" in reasons
    narrator=any(r.startswith("Sprecher genannt") for r in reasons)
    seeders=hit.get("seeders")
    evidence=[]
    if title and author:
        evidence.append("Title and author match")
    elif title:
        evidence.append("Title matches")
    elif "Titel passt teilweise" in reasons:
        evidence.append("Partial title")
    if not author and "Autor nicht genannt" in reasons:
        evidence.append("Author unconfirmed")
    if narrator:
        evidence.append("Narrator listed")
    if "Serienname genannt" in reasons:
        evidence.append("Series matches")
    if "Gekürzte Fassung" in reasons:
        evidence.append("Abridged")
    fmt=re.search(r"\b(m4b|mp3|m4a|flac|aac|ogg|opus)\b",hit["title"],re.I)
    if fmt:
        evidence.append(fmt[1].upper())
    if type(seeders)==int and seeders>=0:
        evidence.append(f"{seeders} seeder"+("" if seeders==1 else "s")+" reported")
    score=max(0,min(100,int(hit.get("score") or 0)))
    strong=hit["verdict"]=="sicher" and title and author and seeders!=0 and score>=70
    return dict(confident=strong,matchScore=score,matchDetails=" · ".join(evidence))


def ranking(hit):
    return (not match_info(hit)["confident"], *search._rank(hit))


def score_id(book,job):
    if not job.get("single"):
        return book["id"]
    # Catalogue hits have a synthetic ID. Honour previous rejections on a retry.
    return singles.retry_id(job["single"]) or book["id"]


def acceptable(hit):
    return (hit.get("source") == "audiobookbay" and hit.get("guid") and
            hit.get("verdict") in ("sicher", "unsicher") and not hit.get("bundle")
            and not hit.get("hidden_until") and not hit.get("declined")
            and 0 < (hit.get("size") or 0) <= 4 * 1024**3)


# A source owns only its own query. Results are scored and authorised by
# the existing worker, never by the HTTP client or the UI.
SOURCES = ThreadPoolExecutor(max_workers=4, thread_name_prefix="indexer")
LIMIT = 90
FAILED = {"timeout", "limited", "unavailable", "paused", "network", "auth", "failed"}


def progress(job, **fields):
    with LOCK:
        if not active(job):
            return False
        job.update(fields)
        return True


def active(job):
    return job["state"] == "searching" and time.monotonic() < job["deadline"]


def reason(exc):
    try:
        import httpx
    except ImportError:
        return "unavailable"
    code = getattr(getattr(exc, "response", None), "status_code", None)
    if code in (401, 403):
        return "auth"
    if code == 429:
        return "limited"
    if isinstance(exc, (TimeoutError, httpx.TimeoutException)):
        return "timeout"
    if isinstance(exc, httpx.NetworkError):
        return "network"
    return "unavailable"


# The only data sent to listeners are display names, counts and relative times.
# Prowlarr's settings and grab history may contain credentials and private URLs.
_ALLOWANCE_LOCK = threading.Lock()
_allowance = None


def quota(indexer, history, now):
    from datetime import datetime
    from math import ceil
    fields = {f["name"].split(".")[-1]: f.get("value") for f in indexer["fields"]}
    limit = fields["grabLimit"]
    if limit is None:
        return dict(status="uncapped")
    unit = fields["limitsUnit"]
    if type(limit) is not int or not 1 <= limit <= 1000 or unit not in (0, 1):
        raise ValueError()
    hours = 1 if unit == 1 else 24
    # The most recent N grabs suffice even if a previously higher cap was lowered.
    # Count releaseGrabbed events only, as Prowlarr does. Searches cost no slots.
    events = history(indexer["id"], limit)
    if not isinstance(events, list):
        raise ValueError()
    expiries = []
    for event in events:
        if event["eventType"] != "releaseGrabbed" or event["indexerId"] != indexer["id"]:
            raise ValueError()
        stamp = datetime.fromisoformat(event["date"].replace("Z", "+00:00"))
        if stamp.tzinfo is None or stamp.timestamp() > now + 30:
            raise ValueError()
        expiry = stamp.timestamp() + hours * 3600
        if expiry > now:
            expiries.append(expiry)
    slots = sorted(expiries, reverse=True)[:limit]
    return dict(status="limited", limit=limit, hours=hours, left=limit-len(slots),
                nextIn=ceil(min(slots)-now) if slots else 0)


# Never pass through Prowlarr messages. Exceptions can contain credentials or download URLs.
def cause(data):
    text=" ".join(str(data.get(k) or "")[:500] for k in
                  ("errorMessage","message","failureReason","reason","statusCode")).lower()
    for tokens,label in [
        (("429","too many requests","rate limit"),"Rate limit reported"),
        (("query limit","search limit"),"Search limit reached"),
        (("grab limit","download limit"),"Download limit reached"),
        (("401","403","unauthorized","forbidden"),"Access refused"),
        (("timed out","timeout"),"Source timed out"),
        (("name resolution","dns"),"Name resolution failed"),
        (("connection reset by peer","connection reset"),"Source connection reset"),
        (("ssl connection","tls handshake"),"Secure source connection failed"),
        (("connection refused",),"Connection refused"),
        (("502","503","504"),"Upstream service unavailable")]:
        if any(t in text for t in tokens):
            return label
    return ""


def timestamp(value):
    from datetime import datetime
    dt=datetime.fromisoformat(value.replace("Z","+00:00"))
    if dt.tzinfo is None:
        raise ValueError()
    return dt.timestamp()


def source_status(client,ident,states,now):
    from math import ceil
    if not isinstance(states,list):
        return dict(availability="unknown")
    item=next((r for r in states if r["indexerId"]==ident),{})
    if not item.get("disabledTill") or timestamp(item["disabledTill"])<=now:
        return dict(availability="ready")
    why=cause(item)
    if not why and item.get("mostRecentFailure"):
        try:
            failed=timestamp(item["mostRecentFailure"])
            events=client.get("history/indexer",params=dict(indexerId=ident,limit=8),timeout=2).raise_for_status().json()
            for event in events:
                if (event.get("indexerId")==ident and event.get("successful") is False
                        and abs(timestamp(event["date"])-failed)<=10):
                    why=cause(event.get("data") or {}) or {
                        "indexerAuth":"Source sign-in failed","indexerQuery":"Search request failed",
                        "indexerRss":"Feed refresh failed","releaseGrabbed":"Recording request failed"
                    }.get(event.get("eventType"),"")
                    if why:
                        break
        except Exception:
            pass
    return dict(availability="paused",cooldown=ceil(timestamp(item["disabledTill"])-now),
                reason=why or ("Prowlarr recorded a source failure" if item.get("mostRecentFailure")
                               else "Prowlarr did not report a reason"))


def blocked(row):
    return row.get("availability")=="paused" or row.get("left")==0


# A single server-side transition ID lets each device suppress duplicate banners.
_WATCH={}
_RECENT={}
def observe(rows):
    now=time.monotonic()
    for row in rows:
        key=row["sourceId"]
        if blocked(row):
            _WATCH[key]=True
            _RECENT.pop(key,None)
        elif (row.get("availability")=="ready" and row["status"]!="unknown"
              and _WATCH.pop(key,False)):
            _RECENT[key]=(now,secrets.token_hex(12),row["source"])
        if key in _RECENT and now-_RECENT[key][0]>=3600:
            del _RECENT[key]
        if key in _RECENT and row.get("availability")=="ready" and row["status"]!="unknown":
            row["recovery"]=_RECENT[key][1]


def recoveries():
    if not _allowance or time.monotonic()-_allowance[0]>90:
        return []
    return [dict(id=r["recovery"],source=r["source"]) for r in _allowance[1] if r.get("recovery")]


def allowances(force=False):
    import httpx
    import re
    global _allowance
    with _ALLOWANCE_LOCK:
        if _allowance and not force:
            at, rows = _allowance
            age = int(time.monotonic()-at)
            if 0 <= age < 8 and not any(0 < r.get(k,0) <= age for r in rows for k in ("nextIn","cooldown")):
                return [dict(r,**{k:r[k]-age for k in ("nextIn","cooldown") if r.get(k)}) for r in rows]
        ids = list(dict.fromkeys(torrent.config.TORRENT_INDEXER_IDS))
        rows = []
        started = time.monotonic()
        with httpx.Client(base_url=torrent.config.PROWLARR_URL.rstrip("/")+"/api/v1/",
                          headers={"X-Api-Key": torrent.config.secret("PROWLARR_API_KEY")},
                          follow_redirects=False, timeout=3, trust_env=False) as client:
            try:
                states=client.get("indexerstatus").raise_for_status().json()
            except Exception:
                states=None
            def history(ident, limit):
                return client.get("history/indexer", params=dict(indexerId=ident,
                                  eventType="releaseGrabbed", limit=limit)).raise_for_status().json()
            for ident in ids:
                row = dict(source="Indexer "+str(int(ident)),sourceId=ident,status="unknown",availability="unknown")
                rows.append(row)
                if time.monotonic()-started >= 5:
                    continue
                try:
                    row.update(source_status(client,ident,states,time.time()))
                    data = client.get("indexer/"+str(int(ident))).raise_for_status().json()
                    if data["id"] != ident:
                        continue
                    label = data["name"]
                    if re.fullmatch(r"[\w .()&+-]{1,60}", label) and not re.search(r"[\w-]{24,}", label):
                        row["source"] = label
                    if data.get("enable") is False:
                        row.update(availability="unknown",reason="Source disabled in Prowlarr")
                    row.update(quota(data, history, time.time()))
                except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError, OverflowError):
                    pass
        observe(rows)
        _allowance = (started, rows)
        return [dict(r) for r in rows]


def clear_allowance():
    global _allowance
    _allowance = None


def service_check():
    # Query only the configured local manager. Never return upstream text,
    # indexer configuration, URLs, credentials or HTTP headers.
    started = time.monotonic()
    try:
        import httpx
        config = torrent.config
        response = httpx.get(config.PROWLARR_URL+"/api/v1/indexerstatus", timeout=3,
                             headers={"X-Api-Key":config.secret("PROWLARR_API_KEY")})
        status = response.raise_for_status().json()
        if not isinstance(status, list):
            raise ValueError()
        state = "online" if config.TORRENT_INDEXER_IDS else "unconfigured"
    except Exception as exc:
        state = reason(exc)
    result = dict(manager=state, latency=int(1000*(time.monotonic()-started)), vpn=vpn_status())
    result.update(vpn_report())
    return result


MONITOR = Path("/data/pagewave-search/monitor.json")


def vpn_report():
    """Only fixed labels, server identifiers and times cross the owner bridge."""
    import re
    try:
        if not MONITOR.exists():
            return {}
        data = json.loads(MONITOR.read_bytes()[:2048])
        now = int(time.time())
        if not 0 <= now-int(data["updated"]) <= 210:
            return dict(vpnDetail="Monitor overdue · check the Pi timer")
        def server(key):
            name = data.get(key, "")
            return name if re.fullmatch(r"[A-Z]{2}(?:-[A-Z0-9]{1,6})?#[0-9]{1,6}",name) else ""
        status = data["status"]
        mode = "Tunnel and source monitoring" if data.get("site") else "Tunnel monitoring"
        reason = "Source connection" if data.get("kind")=="site" else "VPN tunnel"
        label = {
            "ok":mode, "switching":"Switching server · downloads held",
            "starting":"VPN starting", "offline":"VPN stopped · check the Pi",
            "route":"Tunnel route could not be verified",
            "unknown":"Check Pi monitor configuration",
            "paused":"Source checks paused · monitoring the tunnel",
            "inconclusive":"Source check inconclusive · no switch",
            "busy":"Waiting for transfers or imports to finish",
            "hold":"Switch limit reached · monitoring continues",
            "restored":"Previous server restored", "manual":"Check VPN recovery on the Pi",
            "confirming":reason+" failed "+str(max(0,min(3,int(data.get("failures",0)))))+" of 3 checks"
        }[status]
        out = dict(monitor=status,vpnDetail=" · ".join(filter(None,[server("server"),label,
                   "checked "+str(now-int(data["updated"]))+"s ago"])))
        if data.get("last") in ("switched","restored") and server("from"):
            action = "Switched from " if data["last"]=="switched" else "Restored "
            at = time.strftime("%d %b %H:%M UTC",time.gmtime(int(data["at"])))
            out["vpnHistory"] = action+server("from")+" · "+at
        if status in ("switching","manual","route"):
            out["vpn"] = "starting" if status=="switching" else "unhealthy"
        return out
    except (ValueError,OSError,KeyError,TypeError,AttributeError,OverflowError):
        return dict(vpnDetail="VPN monitor unavailable")


def vpn_status():
    path = Path("/data/pagewave-search/vpn")
    vpn = "unknown"
    try:
        if 0 <= time.time()-path.stat().st_mtime < 120:
            value = path.read_text()[:16].strip()
            if value in ("healthy","unhealthy","starting","offline"):
                vpn = value
    except (OSError, ValueError):
        pass
    return vpn


# One outstanding search per indexer across the listener's devices. A timed
# out client may leave Jackett working for another minute. Never replay it.
SEARCH_GAP = 10
SOURCE_GATES = {}
GATES_LOCK = threading.Lock()


class SourceGate:
    def __init__(self):
        self.lock = threading.Lock()
        self.next_at = 0
        self.failure = None
        self.cache = {}


def source_gate(ident):
    with GATES_LOCK:
        return SOURCE_GATES.setdefault(ident, SourceGate())


def source_paused(client, ident):
    # Wizarrd's normal lock cache can lag behind a failure or recovery by a
    # minute. Consult the local manager before spending a search slot.
    states = client.get(torrent.config.PROWLARR_URL+"/api/v1/indexerstatus",
                        timeout=3).raise_for_status().json()
    if not isinstance(states, list):
        raise ValueError()
    return any(row.get("indexerId")==ident and row.get("disabledTill")
               and timestamp(row["disabledTill"]) > time.time() for row in states)


def source_query(client, job, ident, term, gate, mark):
    now = time.monotonic()
    gate.cache = {k:v for k,v in gate.cache.items() if v[0] > now}
    key = " ".join(term.split()).casefold()
    cached = gate.cache.get(key)
    if cached and all(torrent.known(hit["guid"]) for hit in cached[1]):
        return [dict(hit) for hit in cached[1]]
    if gate.failure and now < gate.next_at:
        mark(gate.failure)
        return None
    while active(job) and gate.next_at > time.monotonic():
        mark("pacing")
        time.sleep(max(0,min(.25, gate.next_at-time.monotonic())))
    if not active(job):
        return None
    if source_paused(client, ident):
        clear_allowance()
        mark("paused")
        return None
    if ident in torrent.config.TORRENT_PACED_IDS:
        mark("pacing")
        if torrent._slot():
            mark("limited")
            return None
    if not active(job):
        return None
    gate.failure = None
    gate.next_at = time.monotonic()+SEARCH_GAP
    mark("waiting")
    rows = client.get(torrent.config.PROWLARR_URL+"/api/v1/search",
                      params={"query":term,"indexerIds":[ident],"categories":[3030]},
                      timeout=max(1,min(60,job["deadline"]-time.monotonic()))).raise_for_status().json()
    if not isinstance(rows,list):
        raise ValueError()
    if not rows and source_paused(client,ident):
        # The manager can return HTTP 200 with [] after disabling a source.
        clear_allowance()
        mark("paused")
        return None
    hits = []
    for raw in rows:
        if not active(job):
            return None
        if (raw.get("protocol")!="torrent" or raw.get("indexerId")!=ident or
                not raw.get("guid") or not raw.get("title")):
            continue
        torrent.remember(raw)
        hits.append(dict(guid=raw["guid"],source="audiobookbay",title=raw["title"],
            indexer=job["sources"][ident]["name"],sourceId=ident,size=raw.get("size"),
            age_days=raw.get("age"),grabs=raw.get("grabs"),seeders=raw.get("seeders"),
            info_url=raw.get("infoUrl")))
    # Only unscored candidates are reusable. Always recompute scores,
    # rejections and approval tickets against the requested book.
    if hits and len(hits)<=100:
        if len(gate.cache)>=32:
            del gate.cache[next(iter(gate.cache))]
        gate.cache[key]=(time.monotonic()+180,[dict(hit) for hit in hits])
    return hits


def lookup(job, ident, queries, enough):
    import httpx
    started = time.monotonic()
    gate = source_gate(ident)
    found = {}
    attempt = 0
    def mark(state):
        with LOCK:
            if active(job):
                job["sources"][ident].update(status=state, count=len(found), attempt=attempt,
                                             ms=int(1000*(time.monotonic()-started)))
    terms = {}
    for term in queries:
        if term.strip():
            terms.setdefault(" ".join(term.split()).casefold(),term)
    with httpx.Client(headers={"X-Api-Key":torrent.config.secret("PROWLARR_API_KEY")},
                      follow_redirects=False,trust_env=False) as client:
        for attempt,term in enumerate(list(terms.values())[:3],1):
            while active(job):
                if gate.lock.acquire(timeout=.25):
                    break
                mark("pacing")
            else:
                break
            try:
                if not active(job):
                    break
                hits=source_query(client,job,ident,term,gate,mark)
            except Exception as exc:
                problem=reason(exc)
                gate.failure=problem
                gate.next_at=time.monotonic()+{"timeout":75,"network":30,"limited":60}.get(problem,15)
                clear_allowance()
                mark(problem)
                break
            finally:
                gate.lock.release()
            if hits is None:
                break
            for hit in hits:
                found.setdefault(hit["guid"],hit)
            if found and enough(list(found.values())):
                mark("done")
                break
        else:
            mark("done")
    return list(found.values())


def recordings(job, book, siblings, enough):
    import re
    from concurrent.futures import wait, FIRST_COMPLETED
    ids = list(dict.fromkeys(torrent.config.TORRENT_INDEXER_IDS))
    if not ids:
        return dict(state="failed",issue="unavailable")
    progress(job, stage="prowlarr")
    retry = job.get("retry")
    sources = {}
    for i in ids:
        if not active(job):
            return {}
        label = str(torrent.name(i))
        if not re.fullmatch(r"[\w .()&+-]{1,60}", label) or re.search(r"[\w-]{24,}", label):
            label = "Indexer "+str(i)
        sources[i] = dict(name=label, status="queued", ms=0, count=0)
    if retry:
        sources.update({i:dict(row) for i,row in retry.items() if i in ids and row["status"]=="done"})
    if not progress(job, stage="sources", sources=sources):
        return {}
    queries = search.usenet.abb_queries(book)
    # Purge stale indexer rows using the same retention as the built-in search.
    for guid, (stamp, _) in list(getattr(torrent, "_releases", {}).items()):
        if time.time()-stamp > 3600:
            torrent._releases.pop(guid,None)
    pending = {SOURCES.submit(lookup, job, i, queries, enough): i for i in ids if sources[i]["status"]=="queued"}
    hits = dict(job.get("saved", {}))
    choices, rows = {}, []
    while active(job):
        if pending:
            done, _ = wait(pending, timeout=.3, return_when=FIRST_COMPLETED)
            if not done:
                continue
            for future in done:
                ident = pending.pop(future)
                for hit in future.result():
                    hits.setdefault(hit["guid"], hit)
        progress(job, stage="scoring")
        results = list(hits.values())
        for hit in results:
            hit.update(search.scoring.score(book, hit, siblings))
        search._mark_blocked(score_id(book,job), results)
        choices, rows = {}, []
        for hit in sorted(results, key=ranking):
            if not acceptable(hit) or not torrent.known(hit["guid"]):
                continue
            choice = secrets.token_hex(16)
            choices[choice] = hit
            rows.append(dict(choice=choice, title=str(hit["title"])[:360],
                             source=str(hit.get("indexer") or "Torrent")[:96],sourceId=hit.get("sourceId"),
                             size=int(hit["size"]), **match_info(hit)))
            if len(rows) >= 40:
                break
        progress(job, stage="sources" if pending else "scoring", rows=rows, choices=choices,
                 saved=dict(hits))
        if not pending:
            break
    for future in pending:
        future.cancel()
    return dict(state="ready", choices=choices, rows=rows, partial=any(
        s["status"]!="done" for s in sources.values()))


def expire(job, now):
    if job["state"]=="searching" and now >= job.get("deadline", float("inf")):
        for row in job.get("sources", {}).values():
            if row["status"] not in FAILED | {"done"}:
                row["status"]="timeout"
        job.update(state="ready" if job.get("rows") else "timeout", partial=True,
                   finished=now, until=now+TTL)


def snapshot(job):
    result={k:job[k] for k in ("state","rows","partial","issue","message") if k in job}
    if "created" not in job:
        return result
    stage=job.get("stage", "queued") if job["state"]=="searching" else job["state"]
    before=sum(1 for other in JOBS.values() if other["state"]=="searching" and
               ("query" in other)==("query" in job) and other.get("created",0)<job["created"])
    result.update(stage=stage, ahead=before if stage=="queued" else 0,
                  seconds=int(job.get("finished",time.monotonic())-job["created"]),
                  sources=[dict(s) for s in job.get("sources",{}).values()])
    if job["state"]=="searching":
        result["rows"]=[{k:v for k,v in row.items() if k!="choice"} for row in job.get("rows",[])]
    return result


def worker(job, release=None):
    transfer=None
    if release is None:
        with LOCK:
            expire(job, time.monotonic())
            if not active(job):
                return
            job["stage"]="catalogueSearch" if "query" in job else "checking"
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
            transfer=singles.queue(single, release)
            update = {"state": "queued"}
        elif release is not None:
            if not acceptable(release) or not torrent.known(release["guid"]):
                raise Changed()
            # Keep the server's checks for duplicates, blocked releases and free space.
            transfer=search.grab(book["id"], release, auto=False)
            update = {"state": "queued"}
        else:
            # Read the configured torrent sources only. Do not run an automation
            # task or change the results used by scheduled searches.
            rejected = set(search.rejected_reasons(book["id"]))
            takes = search.wrong_takes(book["id"])
            def enough(rows):
                return search._sure_single(book, siblings, rows, rejected, takes)
            update = recordings(job, book, siblings, enough)
    except (Changed, LookupError):
        update = {"state": "changed"}
    except torrent.IndexerLocked:
        # Wizarrd raises this during fetch, before handing anything to the client.
        update=dict(state="blocked",issue="limited",message="Prowlarr refused this request (HTTP 429). Nothing was sent.")
        if release and release.get("sourceId") and release.get("guid"):
            with LOCK:
                update=hold_reply(job,release,"Prowlarr refused this request (HTTP 429).")
    except Exception as exc:
        # Never expose upstream errors, source URLs or credentials.
        update = {"state": "uncertain" if release is not None else "failed", "issue":reason(exc)}
    if release is not None:
        if update["state"]=="uncertain":
            explanation={"timeout":"Timed out","network":"Connection lost","auth":"Service refused access",
                         "limited":"Source limited the request"}.get(update.get("issue"),"Transfer unconfirmed")
            update["message"]=explanation+". Checking for a matching transfer. Do not resubmit."
        clear_allowance()
        try:
            health.store.change(job["ticket"],update["state"],update.get("message",""),transfer)
        except Exception:
            update=dict(state="uncertain")
    with LOCK:
        now=time.monotonic()
        expire(job, now)
        if release is not None or job["state"]=="searching":
            if update.get("state")=="ready" and job["book"]:
                for prior in JOBS.values():
                    if (prior is not job and prior["book"]==job["book"] and prior["user"]==job["user"]
                            and prior["state"]=="ready"):
                        prior.update(state="changed",choices={},rows=[])
            if release and update["state"]=="queued":
                for k,v in list(HELD.items()):
                    if v["user"]==job["user"] and v["hit"]["guid"]==release.get("guid"):
                        del HELD[k]
            job.update(update, finished=now, until=now+TTL)
        health.store.complete(job["ticket"],job["state"])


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


def activity(user):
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
        phases={}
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
                progress=pagewave_imports.progress_for(user,bid)
                if progress:
                    item["verification"]=progress
            snapshots.append(item)
            if item.get("live"):
                phases[r["marker"]]=item["status"]
        health.store.reconcile(db.conn(),phases)
        for key in list(_checked):
            if key not in keep:
                del _checked[key]
        from . import pagewave_cleanup
        try:
            from . import pagewave_series
            discoveries=pagewave_series.report()
        except Exception:
            discoveries=[]
        return dict(state="activity",rows=snapshots,discoveries=discoveries,cleanup=pagewave_cleanup.summary(),
                    recoveries=recoveries(),reviews=pagewave_imports.notices(user))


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
                      old["state"] in ("catalogue", "ready", "failed", "changed", "timeout", "cancelled")]
        if not candidates:
            return dict(state="busy")
        del JOBS[min(candidates, key=lambda key: JOBS[key]["until"])]
    ticket = secrets.token_hex(16)
    job["ticket"]=ticket
    job["fingerprint"] = fingerprint
    health.store.search(ticket,job)
    JOBS[ticket] = job
    try:
        now=time.monotonic()
        job.update(created=now,deadline=now+LIMIT,stage="queued")
        (CATALOGUE if catalogue else RECORDINGS).submit(worker, job)
    except RuntimeError:
        del JOBS[ticket]
        return dict(state="busy")
    return dict(state="searching", ticket=ticket)


def reopen(ticket,user):
    # Recover metadata only, never an approval. Use fresh server choices after expiry.
    for item in health.store.searches(user):
        if item["ticket"]!=ticket:
            continue
        job=item["payload"]
        if job["book"]:
            job["identity"]=tuple(job["identity"])
            book,_=missing(job["book"])
            if job["identity"]!=identity(book):
                raise Changed()
            key=("start",job["identity"])
        elif "single" in job:
            if singles.duplicate(job["single"]):
                raise Changed()
            key=("recordings",job["single"]["asin"])
        else:
            key=("catalogue",job["query"].casefold())
        with LOCK:
            prior=JOBS.get(ticket)
            if prior and prior["user"]==user and prior["until"]>time.monotonic() and prior["state"] in ("ready","catalogue","searching"):
                return dict(snapshot(prior),ticket=ticket)
            job.update(user=user,state="searching",until=time.monotonic()+1200,attempts=item["attempts"]+int(item["state"]=="searching"))
            result=start_search(job,key)
            if result.get("ticket"):
                health.store.complete(ticket,"superseded")
            return result
    raise Changed()


def attention(service, checks=(), issues=()):
    """Give all clients the same next action without probing the source again."""
    manager = service.get("manager")
    vpn = service.get("vpn")
    if vpn in ("unhealthy","offline","starting"):
        if vpn=="starting":
            return "VPN is connecting", "Wait for the tunnel to connect, then refresh."
        return "VPN needs attention", "Check the VPN on the Pi before searching again."
    if manager!="online":
        return {
            "auth": ("Prowlarr sign-in failed", "Check the Prowlarr credentials in Wizarrd."),
            "limited": ("Prowlarr rate limit", "Wait for the limit to clear before searching again."),
            "unconfigured": ("No sources configured", "Connect a source in Prowlarr and select it in Wizarrd."),
        }.get(manager, ("Prowlarr unavailable", "Check Prowlarr on the Pi, then refresh."))
    for check in checks:
        name, text = check["name"],check["text"]
        if text=="Cooldown":
            return "A source is paused", "Open Search health to check the countdown."
        if text.startswith(("Check ","Unavailable","Timed out","Rate limited","Status unavailable")):
            return name+" needs attention", text
    if vpn!="healthy":
        return "VPN status unknown", "Check the tunnel on the Pi, then refresh."
    if service.get("vpnDetail") and service.get("monitor") not in ("ok","restored"):
        return "Check VPN monitoring", "Review the latest monitor report below before retrying."
    if issues:
        return "Library review needed", "Check the flagged records below before submitting another import."
    return None


def system_health(user):
    health.store.reconcile(db.conn())
    checks,issues=health.diagnostics(reason)
    service=service_check()
    checks=checks+[dict(name="Prowlarr",text=service["manager"],ms=service["latency"]),
                   dict(name="VPN",text=service["vpn"])]
    if service.get("vpnDetail"):
        checks.append(dict(name="VPN monitoring",text=" · ".join(filter(None,[
            service["vpnDetail"],service.get("vpnHistory")]))))
    try:
        locked=torrent.locks()
        for ident in torrent.config.TORRENT_INDEXER_IDS:
            label=str(torrent.name(ident))
            import re
            if not re.fullmatch(r"[\w .()&+-]{1,60}",label) or re.search(r"[\w-]{24,}",label):
                label="Indexer "+str(int(ident))
            checks.append(dict(name=label,text="Cooldown" if ident in locked else "Configured · see Search health for recent responses"))
    except Exception:
        checks.append(dict(name="Indexers",text="Status unavailable"))
    backlog=[]
    with LOCK:
        for record in health.store.searches(user):
            job=record["payload"]
            book=job.get("single",{})
            if job["book"]:
                ident=job["identity"]
                book=dict(book=str(job["book"]),asin=ident[2],title=ident[3],author=ident[4])
            current=JOBS.get(record["ticket"])
            valid=current and current["until"]>time.monotonic() and current["state"] in ("ready","catalogue","searching")
            backlog.append(dict(ticket=record["ticket"],query=job.get("query",""),state=current["state"] if valid else ("waiting" if record["state"]=="waiting" else "expired"),
                                book={k:book.get(k) for k in ("title","author","narrator","lang","book","asin") if book.get(k)}))
    return dict(state="reliability",attention=attention(service,checks,issues),checks=checks,issues=issues,history=health.store.history(user),pending=backlog)


def schedule_series(msg,user):
    name=msg.get("query","").strip().casefold()
    if not 1<=len(name)<=180:
        raise Changed()
    ticket=msg.get("ticket")
    if ticket:
        with LOCK:
            parent=JOBS.get(ticket)
            if not parent or parent["state"]!="catalogue" or parent["user"]!=user or parent["until"]<time.monotonic():
                raise Changed()
            jobs=[dict(book=0,single=parent["choices"][r["choice"]]) for r in parent["rows"]
                  if r.get("choice") and r["series"].strip().casefold()==name]
    else:
        groups=[g for g in gaps(user)["rows"] if g["series"].strip().casefold()==name
                and any(b["book"]==str(msg["book"]) for b in g["books"])]
        if len(groups)!=1:
            raise Changed()
        jobs=[]
        for row in groups[0]["books"]:
            if row["status"]=="missing":
                book,_=missing(int(row["book"]))
                jobs.append(dict(book=book["id"],identity=identity(book)))
    with LOCK:
        previous=health.store.searches(user)
        def key(job):
            return job["book"] or job.get("single",{}).get("asin")
        seen={key(r["payload"]) for r in previous if r["state"] in ("waiting","searching","ready")}
        count=0
        for job in jobs:
            if key(job) in seen:
                continue
            if len(seen)>=40:
                return dict(state="scheduled",count=count,full=True)
            seen.add(key(job))
            job.update(user=user)
            health.store.search(secrets.token_hex(16),job,"waiting")
            count+=1
        return dict(state="scheduled",count=count)


def restore_queue():
    for row in reversed(health.store.searches()):
        if row["state"] not in ("waiting","searching") or row["attempts"]>=2:
            continue
        if row["state"]=="searching" and time.time()-row["updated"]>3600:
            continue
        with LOCK:
            if row["ticket"] in JOBS:
                continue
            if sum(j["state"]=="searching" for j in JOBS.values())>=2:
                return
        try:
            if reopen(row["ticket"],int(row["owner"]))["state"]=="busy":
                break
        except (Changed,LookupError,ValueError):
            health.store.complete(row["ticket"],"changed")


def background():
    next_check=0
    while True:
        try:
            if time.monotonic()>=next_check:
                health.maintain()
                try:
                    from . import pagewave_cleanup
                    pagewave_cleanup.schedule()
                    from . import pagewave_series
                    pagewave_series.schedule()
                    if _WATCH or _RECENT:
                        allowances()
                except Exception:
                    pass  # Cleanup must not block search recovery.
                next_check=time.monotonic()+60
            restore_queue()
        except Exception:
            health.backup_state="Recovery paused. Check storage and Wizarrd."
        time.sleep(10)



# Account-scoped, in-memory only. No links or approval tokens are written to disk.
HELD={}


def prune_saved():
    now=time.monotonic()
    for key in list(HELD):
        if HELD[key]["until"]<=now:
            del HELD[key]


def remember(job,hit):
    prune_saved()
    raw=getattr(torrent,"_releases",{}).get(hit["guid"])
    if not raw or raw[1].get("indexerId")!=hit.get("sourceId"):
        return False
    for key,item in list(HELD.items()):
        if item["user"]==job["user"] and item["hit"]["guid"]==hit["guid"]:
            del HELD[key]
    if len(HELD)>=100:
        return False
    metadata={k:job[k] for k in ("book","user","identity","single") if k in job}
    HELD[secrets.token_hex(16)]=dict(**metadata,until=time.monotonic()+86400,hit=dict(hit),raw=dict(raw[1]))
    return True


def saved_list(user):
    prune_saved()
    return [dict(ticket=k,title=v["hit"]["title"][:360],source=v["hit"]["indexer"],
                 sourceId=v["hit"]["sourceId"],size=v["hit"]["size"])
            for k,v in reversed(list(HELD.items())) if v["user"]==user]


def restore_saved(msg,user):
    prune_saved()
    key=msg["ticket"]
    item=HELD.get(key)
    if not item or item["user"]!=user:
        raise Changed()
    if msg["op"]=="forgetRecording":
        del HELD[key]
        return dict(state="forgotten")
    hit=dict(item["hit"])
    if hit["sourceId"] not in torrent.config.TORRENT_INDEXER_IDS:
        raise Changed()
    if item["book"]:
        book,siblings=missing(item["book"])
        if identity(book)!=item["identity"]:
            raise Changed()
    else:
        if singles.duplicate(item["single"]):
            raise Changed()
        book,siblings=singles.context(item["single"])
    hit.update(search.scoring.score(book,hit,siblings))
    search._mark_blocked(score_id(book,item),[hit])
    if not acceptable(hit):
        raise Changed()
    if len(JOBS)>=MAX_RESULTS:
        candidates=[k for k,v in JOBS.items() if v["state"] in ("ready","changed","catalogue","failed","cancelled","timeout")]
        if not candidates:
            return dict(state="busy")
        del JOBS[min(candidates,key=lambda k:JOBS[k]["until"])]
    torrent.remember(dict(item["raw"]))
    ticket,choice=secrets.token_hex(16),secrets.token_hex(16)
    row=dict(choice=choice,title=hit["title"][:360],source=hit["indexer"],sourceId=hit["sourceId"],
             size=int(hit["size"]),**match_info(hit))
    meta=dict(title=book["title"],author=book["author"],asin=book["asin"])
    if item["book"]:
        meta["book"]=str(item["book"])
    job={k:item[k] for k in ("book","user","identity","single") if k in item}
    JOBS[ticket]=dict(job,ticket=ticket,until=time.monotonic()+TTL,state="ready",choices={choice:hit},rows=[row])
    return dict(state="ready",ticket=ticket,bookInfo=meta,rows=[row])


def hold_reply(job,hit,message):
    saved=remember(job,hit)
    return dict(state="blocked",issue="limited",message=message+" Nothing was sent."+
                (" Find this choice in Saved recordings." if saved else ""))


def handle(msg, user):
    op = msg["op"]
    if op in ("seriesView","seriesSearch","seriesApply","seriesAuto","seriesConfirm","seriesMonitor"):
        from . import pagewave_series
        return pagewave_series.handle(msg,user)
    if op in ("cleanupList","cleanupStatus","cleanupHours","approveCleanup","approveCleanupBatch"):
        from . import pagewave_cleanup
        response=pagewave_cleanup.handle(msg,user)
        if op=="cleanupStatus":
            from . import pagewave_imports
            response["recoveries"]=recoveries()
            response["reviews"]=pagewave_imports.notices(user)
        return response
    if op in ("resumeRecording","forgetRecording"):
        with LOCK:
            for key,item in list(JOBS.items()):
                if item["until"]<=time.monotonic() and item["state"] not in ("searching","sending"):
                    del JOBS[key]
            return restore_saved(msg,user)
    if op=="queueSeries":
        return schedule_series(msg,user)
    if op=="reliability":
        return system_health(user)
    if op=="reopenSearch":
        return reopen(msg["ticket"],user)
    if op == "gaps":
        return gaps(user)
    if op == "activity":
        return activity(user)
    if op in ("epubs","epubDownload","epubPreview","epubImport","epubDiscard"):
        try:
            report = json.loads(Path("/data/pagewave-epubs/results.json").read_text(encoding="utf-8"))
            if report["state"] == "epubs":
                report.pop("providers", None)
                report.pop("feeds", None)
                from . import pagewave_epub_review
                return pagewave_epub_review.handle(msg, user, KEY, report)
        except (OSError, KeyError, ValueError, TypeError):
            pass
        return {"state": "unavailable"}
    if op == "ping":
        return {"state": "paired"}
    if op in ("reviewImport", "approveImport", "importStatus"):
        from . import pagewave_imports
        return pagewave_imports.handle(msg, user)
    if op == "allowance":
        try:
            rows=allowances()
            with LOCK:
                return dict(state=op,rows=rows,saved=saved_list(user))
        except Exception:
            return dict(state="unavailable")
    if op == "searchHealth":
        service=service_check()
        with LOCK:
            recent=[]
            now=time.monotonic()
            for job in reversed(list(JOBS.values())):
                expire(job,now)
                if job["user"] != user or "created" not in job or job["until"] <= now:
                    continue
                info=snapshot(job)
                info.pop("rows",None)
                info.update(kind="Catalogue" if "query" in job else "Recordings",
                            age=int(now-job["created"]))
                recent.append(info)
            return dict(state=op,rows=recent[:12],attention=attention(service),**service)
    book_id = int(msg["book"])
    solo = op in ("catalogue", "recordings", "singleStatus", "approveSingle")
    if op in ("approve","approveSingle"):
        # Fetch manager state outside the job lock. Fresh checks also protect older clients.
        try:
            source_rows=allowances(force=True)
        except Exception:
            source_rows=[]
    if op in ("retrySources","stopSearch","saveRecording"):
        solo=book_id==0
    if (book_id < 1 and not solo) or (solo and book_id != 0):
        raise Changed()
    if op in pagewave_controls.ACTIONS:
        return pagewave_controls.control(book_id, op, msg.get("ticket"))
    with LOCK:
        now = time.monotonic()
        for key in list(JOBS):
            expire(JOBS[key], now)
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
            for key, prior in JOBS.items():
                if (prior["user"]==user and prior["state"]=="ready" and not prior.get("partial")
                        and prior.get("single",{}).get("asin")==single["asin"]):
                    return dict(snapshot(prior),ticket=key)
            return start_search(job, ("recordings", single["asin"]), msg["ticket"])
        if op == "start":
            book, _ = missing(book_id)
            if (book["asin"] or "") != msg["asin"]:
                raise Changed()
            for key, job in JOBS.items():
                if (job["user"] == user and job["book"] == book_id and job["identity"] == identity(book)
                        and job["state"] == "ready" and job["rows"] and not job.get("partial")):
                    return dict(snapshot(job),ticket=key)
            for key, job in JOBS.items():
                if job["state"] == "sending" and job["book"] == book_id:
                    if job["user"] == user:
                        return dict(state="sending", ticket=key)
                    return {"state": "busy"}
            job = dict(book=book_id, identity=identity(book), user=user,
                       state="searching", until=now+1200)
            return start_search(job, ("start", job["identity"]))
        job = JOBS.get(msg["ticket"])
        if not job and op in ("poll","singleStatus"):
            receipt=health.store.receipt(msg["ticket"],user,book_id)
            if receipt:
                return receipt
        if not job or job["user"] != user or job["book"] != book_id:
            raise Changed()
        if op=="stopSearch":
            if job["state"]=="searching":
                job.update(state="cancelled",finished=now,until=now+TTL,rows=[],choices={})
                health.store.complete(job["ticket"],"cancelled")
            return snapshot(job)
        if op=="retrySources":
            if job["state"] not in ("ready","timeout","failed") or not job.get("partial") and job["state"]=="ready":
                raise Changed()
            retry={k:job[k] for k in ("user","book","query","identity","single") if k in job}
            retry.update(state="searching",until=now+1200,retry=job.get("sources"),
                         saved={g:dict(h) for g,h in job.get("saved",{}).items()})
            if retry.get("single") and singles.duplicate(retry["single"]):
                raise Changed()
            return start_search(retry,job["fingerprint"],msg["ticket"])
        if op=="saveRecording":
            choice=job.get("choices",{}).get(msg["choice"])
            if job["state"]!="ready" or not choice or not remember(job,choice):
                raise Changed()
            return dict(state="saved")
        if op in ("approve", "approveSingle"):
            if job["state"] != "ready" or msg["choice"] not in job["choices"]:
                raise Changed()
            if any(j["state"] == "sending" for j in JOBS.values()):
                return {"state": "busy"}
            selected = job["choices"][msg["choice"]]
            if selected.get("sourceId"):
                ident=selected["sourceId"]
                row=next((r for r in source_rows if r["sourceId"]==ident),None)
                if not row or row["availability"]=="unknown" or row["status"]=="unknown":
                    return hold_reply(job,selected,"Could not verify source availability.")
                if blocked(row):
                    return hold_reply(job,selected,"Prowlarr has paused this source." if row["availability"]=="paused"
                                      else "No local download slots remain.")
                raw=torrent._releases.get(selected["guid"])
                if not raw or raw[1].get("indexerId")!=ident:
                    raise Changed()
            if vpn_report().get("vpn",vpn_status()) in ("unhealthy","starting","offline"):
                return dict(state="blocked",message="The VPN is not ready. Check System health before approving. Nothing was sent.")
            if not health.space(torrent.config.TORRENT_COMPLETE_ROOT,selected["size"]):
                return dict(state="blocked",message="Check storage. Not enough staging space or the folder is unavailable.")
            c=db.conn()
            if c.execute("SELECT 1 FROM download WHERE guid=? AND state NOT IN ('cancelled','failed','rejected')",
                         (selected["guid"],)).fetchone():
                return dict(state="blocked",message="This recording already has a transfer. Check Activity.")
            meta=dict(job["single"],id=0) if not book_id else dict(id=book_id,asin=job["identity"][2],title=job["identity"][3])
            health.store.reconcile(c)
            floor=c.execute("SELECT coalesce(max(id),0) FROM download").fetchone()[0]
            if not health.store.reserve(job["ticket"],user,meta,selected,floor):
                return dict(state="blocked",message="Already requested. Check System health for the original receipt.")
            health.store.complete(job["ticket"],"sending")
            # Invalidate every alternative, including previous searches for this book.
            for other in JOBS.values():
                if (other["book"] == book_id and other["state"] == "ready" and
                        (book_id or other["single"]["asin"] == job["single"]["asin"])):
                    other.update(state="changed", choices={}, rows=[])
            job.update(state="sending", until=now+1200)
            threading.Thread(target=worker, args=(job, selected), daemon=True).start()
        elif op not in ("poll", "singleStatus"):
            raise Changed()
        return snapshot(job)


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


# One instance per pinned single-process server. Test fixtures opt out.
import os
if os.environ.get("PAGEWAVE_MAINTENANCE","1")=="1":
    threading.Thread(target=background,name="pagewave-maintenance",daemon=True).start()

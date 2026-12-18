"""Read-only diagnostics for the pinned, single-owner Wizarrd deployment."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import threading
import time
from urllib.parse import quote

from . import config, db, torrent
from .pagewave_ledger import Ledger

store = Ledger(os.environ.get("PAGEWAVE_LEDGER", "/data/pagewave-reliability"))
backup_state = "Waiting for first check"
cache = None
gate = threading.Lock()


def space(folder, size):
    try:
        return shutil.disk_usage(folder).free >= size
    except OSError:
        return False


def track_checks(paths):
    """Check explicit totals, or runs with an unambiguous track prefix in one folder."""
    groups={}
    for path in paths:
        stem=path.stem
        m=re.search(r"(?i)(?<!\d)(\d{1,5})\s*(?:of|/)\s*(\d{1,5})(?!\d)",stem)
        if m:
            key=(path.parent,"total",int(m[2]))
        else:
            m=re.search(r"(?i)(?:^|\b(?:part|disc|cd|track|chapter)[ ._-]*)(\d{1,3})(?!\d)",stem)
            if m is None:
                m=re.search(r"(?<!\d)(\d{2,3})$",stem)
            if not m:
                continue
            key=(path.parent,stem[:m.start(1)].casefold(),0)
        groups.setdefault(key,[]).append(int(m[1]))
    warnings=[]
    for (_,_,declared),nums in groups.items():
        if not declared and len(nums)<2:
            continue
        if len(set(nums))!=len(nums):
            warnings.append("Duplicate track numbers. Check the running order.")
        start=0 if not declared and min(nums)==0 else 1
        end=declared or max(nums)
        if end>10000 or max(nums)>end or min(nums)<start:
            warnings.append("Track numbers disagree with the stated total.")
        else:
            seen=set(nums)
            missing=[str(n) for n in range(start,end+1) if n not in seen]
            if missing:
                warnings.append("Possible missing tracks: "+", ".join(missing[:8])+(" …" if len(missing)>8 else "")+".")
    return list(dict.fromkeys(warnings))[:6]


def archive_checks(source,checks):
    """Inspect filenames only. Never expand untrusted archives in the library."""
    parts=[]
    parity=0
    def fail(exc):
        raise exc
    for parent,dirs,names in os.walk(source,onerror=fail):
        for name in names:
            if name.lower().endswith(".par2"):
                parity+=1
            elif re.search(r"(?i)\.(?:rar|zip|7z|tar|tgz|gz|bz2|xz|r\d\d|z\d\d|0\d\d|[1-9]\d\d)$",name):
                parts.append(name)
    if parts:
        checks.append(dict(name="Extraction",status="warn",
            text=f"{len(parts)} archive or split files remain. Check for unextracted tracks before importing."))
    elif parity:
        checks[:]=[c for c in checks if not (c["name"]=="Files" and c["status"]=="warn" and
                   c["text"].startswith("There are still some archive files in the folder"))]
        checks.append(dict(name="Recovery files",status="ok",
            text=f"{parity} PAR2 files contain repair data. No archive parts detected."))


def audio_checks(paths, book, progress=None):
    """Bound probes to local files, exclude playlists and sample both ends."""
    total = 0
    warnings = track_checks(paths)
    cover = False
    chapters = 0
    for index,path in enumerate(paths):
        if progress:
            progress(index,len(paths))
        args = ["-v","error","-protocol_whitelist","file","-format_whitelist",
                "mov,mp3,ogg,flac,aac,wav,asf,matroska,webm,mp4,m4a,3gp,3g2,mj2"]
        probe=subprocess.run(["ffprobe",*args,"-show_entries",
            "stream=codec_type:format=duration:format_tags=title,artist,narrator:chapter=id",
            "-of","json",str(path)],timeout=15,check=True,capture_output=True)
        info=json.loads(probe.stdout)
        kinds={s["codec_type"] for s in info["streams"]}
        duration=float(info["format"]["duration"])
        if "audio" not in kinds or not 0 < duration < 1e7:
            raise ValueError()
        total+=duration
        chapters+=len(info.get("chapters",[]))
        cover |= "video" in kinds
        if len(paths)==1:
            tags=info["format"].get("tags",{})
            for field in ("title","narrator"):
                if tags.get(field) and book.get(field) and str(book[field]).casefold() not in tags[field].casefold():
                    warnings.append("Check the embedded "+field+".")
        for offset in {0,max(0,int(duration)-2)}:
            sample=subprocess.run(["ffmpeg","-nostdin","-xerror",*args,"-ss",str(offset),"-i",str(path),
                        "-map","0:a:0","-t","1","-ar","8000","-ac","1","-f","s16le","-"],
                        capture_output=True,timeout=20,check=True)
            if not sample.stdout:
                raise ValueError()
    minutes=book.get("runtime_min") or book.get("audible_min")
    if minutes and abs(total-float(minutes)*60)>max(180, float(minutes)*6):
        warnings.append("Duration differs from the catalogue. Check this edition.")
    summary=f"{len(paths)} files · {round(total/60)} min · {chapters} chapters · " + (
        "embedded artwork" if cover else "no embedded artwork detected")
    return [dict(name="Audio samples",status="ok",text=summary)]+[
        dict(name="Edition",status="warn",text=s) for s in warnings]


def storage():
    root=Path(config.TORRENT_COMPLETE_ROOT)
    disk=shutil.disk_usage(root)
    destinations={Path(config.LIBRARY_ROOT[lang]) for lang in config.LANGS if config.LIBRARY_ROOT.get(lang)}
    if not all(p.is_dir() and os.access(p,os.W_OK) for p in destinations):
        return "Check access to the import folder"
    known={r[0] for r in db.conn().execute("SELECT marker FROM download WHERE state NOT IN ('cancelled','failed','rejected','done')")}
    stale=[p for p in root.iterdir() if re.fullmatch(r"abw-\d+-[a-f0-9]{8}",p.name)
           and p.name not in known and not p.is_symlink() and time.time()-p.stat().st_mtime>86400]
    return f"{disk.free/2**30:.1f} of {disk.total/2**30:.1f} GiB free · {len(stale)} old folders to review"


def inventory():
    import httpx
    count=0
    with httpx.Client(timeout=3,trust_env=False) as client:
        for lib in config.LIBS:
            reply=client.get(config.ABS_URL.rstrip("/")+"/api/libraries/"+quote(lib,safe="")+"/items",
                             params={"limit":1},headers={"Authorization":"Bearer "+config.abs_token()})
            count+=int(reply.raise_for_status().json()["total"])
    if not config.LIBS:
        return "No libraries configured"
    return str(count)+" indexed items"


def client():
    known={r[0] for r in db.conn().execute("SELECT marker FROM download")}
    with torrent.Qbit() as q:
        items=q.http.get("/api/v2/torrents/info",params={"category":"pagewave"},timeout=4).raise_for_status().json()
    extra=sum(1 for t in items if t.get("category")=="pagewave" and t.get("tags") not in known)
    return f"{len(items)} transfers · {extra} unmatched" if extra else f"{len(items)} Pagewave transfers"


def discrepancies():
    c=db.conn()
    problem=[]
    queries=[
        ("Awaiting indexing · check the Audiobookshelf scan", """SELECT b.title FROM book b JOIN download d ON b.id=d.book_id
           WHERE d.state='imported' AND b.owned=0 AND julianday('now')-julianday(d.updated)>0.01042"""),
        ("Same edition listed more than once", """SELECT min(title) FROM book WHERE owned=1 AND coalesce(asin,'')!=''
            GROUP BY asin HAVING count(DISTINCT abs_item_id)>1"""),
        ("Check ownership match", """SELECT DISTINCT a.title FROM book a JOIN book b ON a.asin=b.asin
           WHERE a.owned=0 AND b.owned=1 AND a.ignored IS NULL AND a.asin!=''"""),
        ("Retained files possible · review in staging", """SELECT b.title FROM book b JOIN download d ON b.id=d.book_id
           WHERE d.state='cancelled' AND d.id=(SELECT max(id) FROM download WHERE book_id=b.id)
           AND b.owned=0""")]
    for message,sql in queries:
        for row in c.execute(sql+" LIMIT 8"):
            problem.append(dict(name=str(row[0])[:150],text=message))
    groups={}
    for title,author in c.execute("SELECT title,author FROM book WHERE owned=1 AND title LIKE '% of %'"):
        m=re.search(r"(?i)(.+?)\s*[\[(](?:part\s*)?(\d+)\s+of\s+(\d+)[\])]",title)
        if m and 1<int(m[3])<=30:
            groups.setdefault((m[1],author,int(m[3])),set()).add(int(m[2]))
    for (title,author,n),parts in groups.items():
        if len(parts)<n:
            problem.append(dict(name=title[:150],text="Check parts · missing "+", ".join(str(i) for i in range(1,n+1) if i not in parts)))
    return problem[:30]


def diagnostics(reason):
    global cache
    def check(label, fn):
        start=time.monotonic()
        try:
            value=fn()
        except Exception as exc:
            value={"auth":"Check service credentials","timeout":"Timed out · check connectivity",
                   "limited":"Rate limited · wait for the next slot"}.get(reason(exc),"Unavailable · check configuration")
        return dict(name=label,text=value,ms=int((time.monotonic()-start)*1000))
    with gate:
        if cache and time.monotonic()-cache[0]<8:
            return cache[1]
        checks=[("Wizarrd","Signed request verified"),("Daily backup",backup_state)]
        rows=[dict(name=k,text=v) for k,v in checks]
        with ThreadPoolExecutor(3) as pool:
            tasks=[pool.submit(check,k,v) for k,v in (("Audiobookshelf",inventory),("qBittorrent",client),("Storage",storage))]
            rows.extend(task.result() for task in tasks)
        try:
            findings=discrepancies()
        except Exception:
            findings=[dict(name="Library",text="Could not compare records. Check the Wizarrd version.")]
        cache=(time.monotonic(),(rows,findings))
        return cache[1]


def maintain():
    global backup_state
    try:
        store.reconcile(db.conn())
        backup_state="Verified · "+store.backup().stem[7:]
    except Exception:
        backup_state="Check storage and database access"

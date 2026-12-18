"""Review duplicate staging files after an import. Only explicit approvals can remove them."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime
import hashlib
import os
from pathlib import Path
import re
import secrets
import stat
import threading
import time
from urllib.parse import quote

from abw import config, db, torrent, pagewave_controls

AUDIO={".m4b",".m4a",".mp3",".aac",".flac",".ogg",".opus",".wav",".mp4",".wma"}
MARKER=re.compile(r"abw-\d+-[0-9a-f]{8}")
OPTIONS=(0, 24, 72, 168, 336, 720)
POLICY="pagewave_cleanup_hours"
LOCK=threading.Lock()
POOL=ThreadPoolExecutor(1,thread_name_prefix="cleanup")
REVIEWS={}
CHECKED={}
ROWS=[]
LAST=0
BUSY=False
NOTICE=""
SQL="""SELECT d.id,d.marker,d.client_id,d.state,d.source,d.bundle,d.replaces,d.updated,d.imported_to,
              b.id AS book_id,b.title,b.abs_item_id,b.owned,b.lang
       FROM download d JOIN book b ON b.id=d.book_id WHERE d.marker=?"""


class Keep(Exception):
    pass


def require(ok, message="Files or ownership changed. Refresh the review."):
    if not ok:
        raise Keep(message)


def retention():
    row=db.conn().execute("SELECT value FROM setting WHERE key=?",(POLICY,)).fetchone()
    value=row[0] if row else None
    return int(value) if str(value) in {str(n) for n in OPTIONS} else 24


def record(marker):
    require(MARKER.fullmatch(marker))
    c=db.conn()
    rows=c.execute(SQL,(marker,)).fetchall()
    require(len(rows)==1,"No unique download record.")
    row=dict(rows[0])
    require(marker.startswith("abw-"+str(row["book_id"])+"-") and row["state"]=="done"
            and row["owned"] and row["abs_item_id"] and row["imported_to"]
            and row["source"]=="audiobookbay" and not row["bundle"] and not row["replaces"],
            "Requires a completed, indexed single recording.")
    key=row["client_id"] or ""
    require(re.fullmatch(r"[a-f0-9]{40}(?:[a-f0-9]{24})?",key),"Missing transfer identity.")
    require(not c.execute("SELECT 1 FROM download WHERE client_id=? AND id<>? AND state NOT IN ('cancelled','failed','rejected')",
                          (key,row["id"])).fetchone() and not c.execute(
                          "SELECT 1 FROM ebook_job WHERE marker=? OR client_id=?",(marker,key)).fetchone(),
            "Another record uses this transfer.")
    return row


def inspect_client(q,row,removed=False):
    marker,key=row["marker"],row["client_id"]
    items=q.http.get("/api/v2/torrents/info",timeout=8).raise_for_status().json()
    require(isinstance(items,list) and all(isinstance(t,dict) and t.get("hash") for t in items),
            "Cannot verify the download client.")
    matches=[t for t in items if key in (t.get("hash"),t.get("infohash_v1"),t.get("infohash_v2"))
             or marker in (t.get("tags") or "") or any(marker in (t.get(k) or "")
             for k in ("name","save_path","download_path","content_path","root_path"))]
    if removed:
        return not matches
    require(len(matches)==1,"No unique transfer. Keep the folder for review.")
    t=matches[0]
    root=Path(config.TORRENT_COMPLETE_ROOT)
    require(t["hash"]==key and t.get("tags")==marker and t.get("category")==config.QBIT_CATEGORY=="pagewave"
            and config.QBIT_SAVE_ROOT and t.get("save_path","").rstrip("/")==config.QBIT_SAVE_ROOT+"/"+marker
            and root.is_absolute(),"Transfer identity or save location changed.")
    require(t.get("state") in ("stoppedUP","pausedUP") and t.get("progress")==1
            and t.get("amount_left")==0 and t.get("upspeed")==0,
            "Keep · still active, seeding or incomplete.")


def stamp(s):
    return (s.st_dev,s.st_ino,s.st_mode,s.st_size,s.st_mtime_ns,s.st_ctime_ns,s.st_nlink)


def tree(folder):
    require(folder.is_absolute() and folder.is_dir() and folder.resolve()==folder and not folder.is_mount())
    paths={():stamp(folder.lstat())}
    def fail(exc):
        raise exc
    for parent,dirs,files in os.walk(folder,onerror=fail,followlinks=False):
        for name in dirs+files:
            path=Path(parent)/name
            status=path.lstat()
            require((stat.S_ISREG(status.st_mode) or stat.S_ISDIR(status.st_mode))
                    and status.st_dev==paths[()][0] and not path.is_mount(),
                    "Keep · linked, mounted or special files.")
            paths[path.relative_to(folder).parts]=stamp(status)
    return paths


def indexed(row,target,library):
    import httpx
    item=row["abs_item_id"]
    result=httpx.get(config.ABS_URL.rstrip("/")+"/api/items/"+quote(item,safe=""),
        headers={"Authorization":"Bearer "+config.abs_token()},timeout=8,trust_env=False).raise_for_status().json()
    lib=result.get("libraryId")
    require(result.get("id")==item and lib in config.LIBS and not any(result.get(k)
            for k in ("isInvalid","isMissing","isFile")),"Audiobookshelf has not confirmed this import.")
    root=Path(config.lib_root(lib,row["lang"]))
    relative=target.relative_to(root)
    require(root.is_absolute() and root!=Path("/") and relative.parts
            and Path(result["path"]).parts[-len(relative.parts):]==relative.parts,
            "Library location does not match the import.")
    tracks=Counter((f["metadata"]["filename"],int(f["metadata"]["size"])) for f in result["media"]["audioFiles"])
    require(tracks and tracks==Counter((p[-1],s[3]) for p,s in library.items() if p and
            stat.S_ISREG(s[2]) and Path(p[-1]).suffix.lower() in AUDIO),"Audio tracks no longer match the indexed book.")


def snapshot(row,hours):
    source=Path(config.TORRENT_COMPLETE_ROOT)/row["marker"]
    target=Path(row["imported_to"])
    require(source.parent!=Path("/") and target.is_absolute() and
            any(Path(root) in target.parents for root in config.LIBRARY_ROOT.values() if root and str(root)!="/")
            and source.parent not in target.parents and target not in source.parents and source!=target)
    src,dst=tree(source),tree(target)
    require(src[()][:2]!=dst[()][:2])
    files=[p for p,s in src.items() if stat.S_ISREG(s[2])]
    require(files and any(Path(p[-1]).suffix.lower() in AUDIO for p in files),"No audio in staging.")
    require(all(src[p][6]==1 for p in files),"Keep · linked files need separate review.")
    completed=datetime.fromisoformat(row["updated"].replace("Z","+00:00"))
    require(completed.tzinfo is not None)
    newest=max(completed.timestamp(),max(s[4] for s in src.values())/1e9)
    require(time.time()>=newest+hours*3600,"Waiting for the retention period.")
    require(os.access(source.parent,os.W_OK) and all(os.access(source.joinpath(*p),os.W_OK)
            for p,s in src.items() if stat.S_ISDIR(s[2])),"Staging folder is read-only.")
    return source,target,src,dst


def digest(path,expected):
    with open(path,"rb",opener=lambda p,f:os.open(p,f|os.O_NOFOLLOW)) as stream:
        require(stamp(os.fstat(stream.fileno()))==expected)
        sha=hashlib.sha256()
        for data in iter(lambda:stream.read(1024*1024),b""):
            sha.update(data)
        require(stamp(os.fstat(stream.fileno()))==expected)
        return sha.digest()


def compare(proof):
    source,target,src,dst=proof
    used=set()
    for p,s in src.items():
        if not stat.S_ISREG(s[2]):
            continue
        audio=Path(p[-1]).suffix.lower() in AUDIO
        choices=[k for k,t in dst.items() if stat.S_ISREG(t[2]) and s[3]==t[3] and k not in used
                 and s[:2]!=t[:2] and (Path(k[-1]).suffix.lower() in AUDIO)==audio]
        require(choices,"Keep · a file has no matching library copy.")
        expected=digest(source.joinpath(*p),s)
        for k in sorted(choices,key=lambda k:k[-1]!=p[-1]):
            if digest(target.joinpath(*k),dst[k])==expected:
                used.add(k)
                break
        else:
            raise Keep("Keep · file contents differ from the library copy.")


def verify(row,hours,previous=None):
    with torrent.Qbit() as q:
        inspect_client(q,row)
    proof=snapshot(row,hours)
    indexed(row,proof[1],proof[3])
    if previous!=(row,proof):
        compare(proof)
    require(record(row["marker"])==row and snapshot(row,hours)==proof)
    with torrent.Qbit() as q:
        inspect_client(q,row)
    return row,proof


@contextmanager
def directory(parent,parts,src):
    fd=os.dup(parent)
    try:
        for i,name in enumerate(parts):
            child=os.open(name,os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
            os.close(fd)
            fd=child
            require(stamp(os.fstat(fd))[:2]==src[parts[:i+1]][:2])
        yield fd
    finally:
        os.close(fd)


def erase_verified(proof):
    # Only unlink individually verified entries relative to pinned Linux directory handles.
    # rmdir fails safely if a new file has appeared. Never recursively delete a tree.
    source,target,src,dst=proof
    require(tree(source)==src and tree(target)==dst)
    parent=os.open(source.parent,os.O_DIRECTORY|os.O_NOFOLLOW)
    try:
        with directory(parent,(source.name,),{(source.name,):src[()]}) as base:
            for parts in sorted(src,key=len,reverse=True):
                if not parts:
                    continue
                with directory(base,parts[:-1],src) as fd:
                    current=stamp(os.stat(parts[-1],dir_fd=fd,follow_symlinks=False))
                    if stat.S_ISDIR(src[parts][2]):
                        require(current[:3]==src[parts][:3])
                        os.rmdir(parts[-1],dir_fd=fd)
                    else:
                        require(current==src[parts] and tree(target)==dst)
                        os.unlink(parts[-1],dir_fd=fd)
            require(stamp(os.stat(source.name,dir_fd=parent,follow_symlinks=False))[:2]==src[()][:2])
            os.rmdir(source.name,dir_fd=parent)
    finally:
        os.close(parent)


def remove(review,hours):
    row,proof=review
    marker=row["marker"]
    require(retention()==hours and record(marker)==row and snapshot(row,hours)==proof)
    # Rehash after approval, even if a recent scan found this copy identical.
    compare(proof)
    with pagewave_controls.LOCK, torrent.Qbit() as q:
        require(retention()==hours and record(marker)==row and snapshot(row,hours)==proof)
        indexed(row,proof[1],proof[3])
        inspect_client(q,row)
        try:
            q.http.post("/api/v2/torrents/delete",data={"hashes":row["client_id"],"deleteFiles":"false"},
                        timeout=8).raise_for_status()
            for _ in range(20):
                if inspect_client(q,row,removed=True):
                    break
                time.sleep(.25)
            else:
                raise TimeoutError()
            require(record(marker)==row and snapshot(row,hours)==proof)
            indexed(row,proof[1],proof[3])
            require(inspect_client(q,row,removed=True))
            erase_verified(proof)
            require(not os.path.lexists(proof[0]) and tree(proof[1])==proof[3])
            indexed(row,proof[1],proof[3])
            require(inspect_client(q,row,removed=True))
        except Exception as exc:
            raise Keep("Removal incomplete or unconfirmed. Check the client and staging folder before retrying.") from exc


def scan(hours):
    root=Path(config.TORRENT_COMPLETE_ROOT)
    require(root.is_absolute() and root!=Path("/") and root.resolve()==root)
    ready={}
    rows=[]
    for folder in sorted(root.iterdir()):
        marker=folder.name
        if not MARKER.fullmatch(marker):
            continue
        title="Unverified folder"
        try:
            row=record(marker)
            title=row["title"]
            review=verify(row,hours,CHECKED.get(marker))
            files=[s[3] for s in review[1][2].values() if stat.S_ISREG(s[2])]
            ready[marker]=review
            rows.append(dict(title=title,marker=marker,size=sum(files),count=len(files),
                             detail="Stopped · verified library copy"))
            continue
        except Keep as exc:
            reason=str(exc)
        except Exception:
            reason="Cannot verify both copies and the download client."
        rows.append(dict(title=title,detail=reason))
    return ready,rows


def summary():
    # Read the last completed scan without issuing approval tickets or touching disk.
    with LOCK:
        if BUSY or not LAST:
            return None
        ids=[hashlib.sha256((r["marker"]+r["client_id"]).encode()).hexdigest()[:24]
             for r,_ in CHECKED.values()]
        return dict(ids=ids,size=sum(row.get("size",0) for row in ROWS))


def batch_result(reviews,hours):
    removed=0
    kept=[]
    for review in reviews:
        try:
            remove(review,hours)
            removed+=1
        except Keep as exc:
            if exc.__cause__ is not None:
                return f"Removed {removed} of {len(reviews)}. Stopped at {review[0]['title']}. {exc}"
            kept.append(review[0]["title"])
        except Exception:
            return f"Removed {removed} of {len(reviews)}. Stopped at {review[0]['title']}. Check the client and staging folder."
    text=f"Removed {removed} of {len(reviews)} duplicates and their stopped transfers."
    if kept:
        text+=" Kept after rechecking: "+", ".join(kept)+"."
    return text


def worker(hours,review):
    global CHECKED,ROWS,BUSY,LAST,NOTICE
    notice=""
    if isinstance(review,list):
        notice=batch_result(review,hours)
    elif review:
        try:
            remove(review,hours)
            notice="Removed duplicate and stopped transfer for "+review[0]["title"]+". Library copy verified."
        except Keep as exc:
            notice=str(exc)
        except Exception:
            notice="Cleanup unconfirmed. Check the client and staging folder before retrying."
    try:
        ready,rows=scan(hours)
    except Exception:
        ready,rows={},[]
        notice+=" Cannot read the staging folder."
    with LOCK:
        CHECKED,ROWS=ready,rows
        REVIEWS.clear()
        LAST=time.monotonic()
        BUSY=False
        if notice:
            NOTICE=notice.strip()


def start(hours,review=None):
    global BUSY
    REVIEWS.clear()
    POOL.submit(worker,hours,review)
    BUSY=True


def schedule():
    with LOCK:
        if not BUSY and (not LAST or time.monotonic()-LAST>=900):
            start(retention())


def handle(msg,user):
    global NOTICE
    op=msg["op"]
    if op=="cleanupStatus":
        return dict(state=op,cleanup=summary())
    with LOCK:
        now=time.monotonic()
        hours=retention()
        for key,item in list(REVIEWS.items()):
            if item[0]<=now:
                del REVIEWS[key]
        if op in ("approveCleanup","approveCleanupBatch"):
            entry=REVIEWS.get(msg.get("ticket"))
            if (BUSY or not entry or entry[1]!=user or entry[2]!=hours
                    or isinstance(entry[3],list)!=(op=="approveCleanupBatch")):
                return dict(state="changed")
            NOTICE=""
            start(hours,entry[3])
        elif op=="cleanupHours":
            hours=msg.get("book")
            if BUSY or type(hours)!=int or hours not in OPTIONS:
                return dict(state="changed")
            db.conn().execute("INSERT OR REPLACE INTO setting(key,value) VALUES(?,?)",(POLICY,str(hours)))
            NOTICE=""
            start(hours)
        elif op=="cleanupList":
            if not BUSY and (not LAST or now-LAST>=60):
                start(hours)
        else:
            return dict(state="changed")
        result=dict(state="cleanup",busy=BUSY,hours=hours,rows=[],notice=NOTICE)
        if not BUSY:
            for row in ROWS:
                data=row.copy()
                marker=data.pop("marker",None)
                if marker in CHECKED:
                    review=CHECKED[marker]
                    ticket=next((k for k,v in REVIEWS.items() if v[1]==user and v[3] is review),None)
                    if not ticket:
                        ticket=secrets.token_hex(16)
                        REVIEWS[ticket]=(now+600,user,hours,review)
                    data["ticket"]=ticket
                result["rows"].append(data)
            if len(CHECKED)>1:
                # Bind this approval to exactly the verified copies shown in this scan.
                ticket=next((k for k,v in REVIEWS.items() if v[1]==user and isinstance(v[3],list)),None)
                if not ticket:
                    ticket=secrets.token_hex(16)
                    REVIEWS[ticket]=(now+600,user,hours,list(CHECKED.values()))
                result["batchTicket"]=ticket
        return result

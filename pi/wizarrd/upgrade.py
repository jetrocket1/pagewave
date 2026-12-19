"""Upgrade a pinned Pagewave 10.6 Wizarrd overlay and optionally Companion."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import urllib.request

HERE = Path(__file__).resolve().parent
NAME = "pagewave-wizarrd"
PREVIOUS = ("pagewave_approvals", "pagewave_imports", "pagewave_singles",
           "pagewave_ledger", "pagewave_health", "pagewave_cleanup")


MODULES = (*PREVIOUS, "pagewave_series")


def check(ok, message):
    if not ok:
        raise RuntimeError(message)


def run(*cmd, text=None, timeout=90):
    p=subprocess.run(cmd,input=text,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout)
    check(p.returncode==0,"Check "+str(cmd[0])+" ("+str(cmd[1])+") and the installed service version.")
    return p.stdout.strip()


# Preview and execution share this planner. Leave metadata and existing folders intact.
def portable_planner(source):
    marker = "    series_dir, name = target_rel(book)\n"
    check(source.count(marker)==1 and "# Pagewave portable folders" not in source
          and "def execute(" in source, "Unrecognised import planner. No settings changed.")
    return source.replace(marker, marker + r"""    # Pagewave portable folders
    def portable(part):
        return re.sub(r"\s*:\s*", " - ", part).strip()
    if not (root / series_dir / name).exists():
        if ":" in series_dir and not (root / series_dir).exists():
            series_dir = "/".join(portable(part) for part in series_dir.split("/"))
        name = portable(name) if ":" in name else name
""")


def overlay(source, folder):
    # Preserve other Compose configuration, including custom policy and volumes.
    pattern=r"(?m)^([ \t]*)-[ \t]*[^\n]*?:/app/abw/(api|importer|pagewave_(?:approvals|imports|singles|ledger|health|cleanup))\.py:ro[\"']?[ \t]*(?:#.*)?$"
    source=source.replace("\r\n","\n")
    found=re.findall(pattern,source)
    expected={"api","importer",*PREVIOUS}
    check({name for _,name in found}==expected and len(found)==8 and len({i for i,_ in found})==1,
          "Expected the existing eight read-only Pagewave API mounts. No settings changed.")
    def substitute(match):
        name=match[2]
        line=f"{match[1]}- ./{folder}/{name}.py:/app/abw/{name}.py:ro"
        if name=="pagewave_singles":
            line+=f"\n{match[1]}- ./{folder}/pagewave_series.py:/app/abw/pagewave_series.py:ro"
        return line
    return re.sub(pattern,substitute,source)


def replace(path, data):
    tmp=path.parent/(path.name+".pagewave-tmp")
    with tmp.open("xb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    shutil.copymode(path,tmp)
    tmp.replace(path)


def health(ip):
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open("http://"+ip+":46328/health",timeout=5) as reply:
        return json.load(reply)["pagewave"]


def main(args):
    os.umask(0o077)
    check(__debug__, "Run with Python assertions enabled.")
    check(os.getuid()!=0,"Run as your regular Pi user.")
    if args.companion:
        import ipaddress
        check(ipaddress.IPv4Address(args.ip).is_private,"Use the local Pi address.")
        check(health(args.ip)=="10.6.1","Expected Companion 10.6.1 before the combined upgrade.")
    info=json.loads(run("docker","inspect",NAME))[0]
    labels=info["Config"]["Labels"]
    service=labels["com.docker.compose.service"]
    path=Path(labels["com.docker.compose.project.config_files"])
    check(service=="wizarrd" and path.is_file() and not path.is_symlink() and path.is_absolute()
          and path.parent==Path(labels["com.docker.compose.project.working_dir"]),
          "Expected one Compose file for the Pagewave Wizarrd service.")
    os.chdir(path.parent)
    command=["docker","compose","-p",labels["com.docker.compose.project"],"-f",str(path)]
    old=path.read_bytes()
    check(any(m.get("Destination","").endswith("/pagewave_cleanup.py") for m in info.get("Mounts",[])),
          "Install the v10.6 integration first.")
    work=Path(tempfile.mkdtemp(prefix="pagewave-v10-",dir=path.parent))
    api=run("docker","exec",NAME,"cat","/app/abw/api.py")
    check("pagewave_approvals.dispatch" in api and api.count("def pagewave_recover(")==1
          and '@app.on_event("startup")' in api,"Unrecognised API. Check the installed version.")
    (work/"api.py").write_text(api+"\n")
    importer=run("docker","exec",NAME,"cat","/app/abw/importer.py")
    check("# Pagewave portable folders" in importer,"Expected the 10.6.1 folder planner.")
    (work/"importer.py").write_text(importer+"\n")
    for module in MODULES:
        shutil.copyfile(HERE/(module+".py"),work/(module+".py"))
    for p in work.glob("*.py"):
        compile(p.read_text(),str(p),"exec")
        p.chmod(0o644)
    # Bind mounts reference only these source files. Backups stay private.
    backup=work/"backup"
    backup.mkdir(mode=0o700)
    (backup/"compose.original").write_bytes(old)
    for name in ("api","importer",*PREVIOUS):
        (backup/(name+".py")).write_text(run("docker","exec",NAME,"cat","/app/abw/"+name+".py")+"\n")
    new=overlay(old.decode(),work.name).encode()
    candidate=work/"candidate.yml"
    candidate.write_bytes(new)
    preview=command[:-1]+[str(candidate),"--project-directory",str(path.parent)]
    rendered=json.loads(run(*preview,"config","--format","json"))
    mounts=rendered["services"][service]["volumes"]
    for mod in ("api","importer",*MODULES):
        check(any(v["target"]=="/app/abw/"+mod+".py" and v.get("read_only")
                  and Path(v["source"])==work/(mod+".py") for v in mounts),"Mount validation failed.")
    check(rendered["services"][service]["image"]==info["Config"]["Image"],"Wizarrd image has changed.")
    check(run("docker","image","inspect","--format","{{.Id}}",info["Config"]["Image"])==info["Image"],
          "The configured local image has changed.")
    def inside(script, *args):
        return run("docker","exec","-i","-e","PAGEWAVE_MAINTENANCE=0","-e","PYTHONPATH=/app",NAME,
                   "python","-B","-",*args,text=script)
    preflight="""
import sqlite3, shutil, sys, os
from abw import config, __version__
assert __debug__ and str(__version__).lstrip("v")=="0.15.31" and shutil.which("ffmpeg") and shutil.which("ffprobe")
assert os.access(config.DATA_DIR,os.W_OK)
c=sqlite3.connect(config.DB_PATH.resolve().as_uri()+'?mode=ro',uri=True)
assert not c.execute("SELECT 1 FROM download WHERE state IN ('queued','downloading','arrived','importing')").fetchone()
if len(sys.argv)>1:
    os.umask(0o077)
    folder=config.DATA_DIR/sys.argv[1]
    folder.mkdir(mode=0o700)
    dst=sqlite3.connect(folder/'before.sqlite3')
    for table in ("setting","user","notify_pref","follow","user_progress"):
        schema=c.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?",(table,)).fetchone()
        if not schema:
            continue
        dst.execute(schema[0])
        rows=c.execute("SELECT * FROM "+table)
        dst.executemany("INSERT INTO "+table+" VALUES("+",".join("?" for _ in rows.description)+")",rows)
    dst.commit()
    assert dst.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
    dst.close()
"""
    print("Checking pinned version, media tools, storage and active transfers…",flush=True)
    inside(preflight,work.name)
    print("Verified settings and profiles in /data/"+work.name+". Configuration backup in "+str(backup),flush=True)
    unit=Path.home()/".config/systemd/user/pagewave-companion.service"
    if args.companion:
        check(unit.is_file() and not unit.is_symlink() and unit.read_text().startswith("# Pagewave Companion managed unit"),
              "Expected the managed Companion service.")
        shutil.copyfile(unit,backup/"previous.service")
    if args.check:
        print("Preflight passed. No restart requested.")
        return
    def restart():
        run(*command,"up","-d","--no-deps","--force-recreate","--pull","never",service,timeout=180)
    if args.companion:
        import sys
        sys.path.insert(0,args.companion)
        from missing import configured
        import pagewave
        pagewave.backup_profile(Path.home()/".local/share/pagewave-companion/sessions-46328-13378")
        bridge=configured()
        check(bridge and bridge.signed("ping").get("state")=="paired","Check Companion owner pairing.")
    check(path.read_bytes()==old,"The Compose file changed during preflight.")
    inside(preflight)
    touched=False
    replace(path,new)
    try:
        restart()
        for _ in range(30):
            try:
                inside("""
from abw import db,config,pagewave_approvals as a
config.reload(db.conn())
from abw import pagewave_cleanup
assert pagewave_cleanup.retention() in pagewave_cleanup.OPTIONS
assert a.health.store.backup().is_file()
assert a.health.store.history(-1)==[]
a.health.discrepancies()
assert a.handle(dict(op='ping'),-1)=={'state':'paired'}
""")
                if args.companion:
                    check({"recoveries","reviews"}.issubset(bridge.signed("cleanupStatus")),"Check source and verification service.")
                    check(bridge.signed("reliability").get("state")=="reliability","Check the upgrade.")
                else:
                    try:
                        urllib.request.urlopen("http://127.0.0.1:8790/",timeout=3)
                    except urllib.error.HTTPError as err:
                        check(err.code<500,"No response from Wizarrd.")
                break
            except Exception:
                time.sleep(2)
        else:
            raise RuntimeError("Wizarrd did not pass its startup checks.")
        if args.companion:
            touched=True
            run("sh",str(Path(args.companion).resolve()/"install.sh"),args.ip)
            check(health(args.ip)=="10.7.0","Companion health check failed.")
        if getattr(args,"discover",False):
            inside("""
from abw import pagewave_series as s
s.cache()
(s.health.store.root/"series-enabled").touch(mode=0o600)
""")
    except BaseException:
        print("Update failed. Restoring previous service definitions.",flush=True)
        replace(path,old)
        try:
            restart()
        finally:
            if touched:
                replace(unit,(backup/"previous.service").read_bytes())
                run("systemctl","--user","daemon-reload")
                run("systemctl","--user","restart","pagewave-companion.service")
        raise
    print("Ready. Reopen Pagewave and check Find a book > System health.")


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--discover",action="store_true",help="Enable series catalogue checks and exact-match tagging by signed-in clients")
    p.add_argument("--check",action="store_true")
    p.add_argument("--ip")
    p.add_argument("--companion",type=lambda s:str(Path(s).resolve()))
    main(p.parse_args())

"""Bundle the incremental Wizarrd overlay with an exact copy of the packaged Companion."""
import hashlib
import io
from pathlib import Path
import tarfile
import sys

sys.dont_write_bytecode=True
from upgrade import MODULES
root=Path(__file__).resolve().parent
out=root.parents[1]/"build"/"release"
version="10.6.1"
companion=out/f"Pagewave-{version}-Pi.tar.gz"
target=out/f"Pagewave-{version}-Wizarrd.tar.gz"
if Path(str(companion)+".sha256").read_text().split()[0]!=hashlib.sha256(companion.read_bytes()).hexdigest():
    raise ValueError("Check the packaged Pi release")
with tarfile.open(target,"w:gz") as bundle:
    for module in (*MODULES,"upgrade","vpn_watch","README"):
        name=module+(".md" if module=="README" else ".py")
        data=(root/name).read_bytes().replace(b"\r\n",b"\n")
        if name.endswith(".py"):
            compile(data,name,"exec")
        entry=tarfile.TarInfo(name)
        entry.size=len(data)
        bundle.addfile(entry,io.BytesIO(data))
    with tarfile.open(companion) as source:
        for entry in source:
            if not entry.isfile() or entry.name.startswith("/") or ".." in entry.name.split("/"):
                raise ValueError("Unexpected Companion file")
            stream=source.extractfile(entry)
            entry.name="companion/"+entry.name
            bundle.addfile(entry,stream)
digest=hashlib.sha256(target.read_bytes()).hexdigest()
Path(str(target)+".sha256").write_bytes(f"{digest}  {target.name}\n".encode("ascii"))
print(target.name, digest)

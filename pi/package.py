"""Bundle the Pi-only release. No local libraries, settings or credentials."""
import hashlib
import io
import tarfile
import sys
from pathlib import Path

sys.dont_write_bytecode = True
import pagewave

root = Path(__file__).resolve().parent
out = root.parent / "build/release"
out.mkdir(parents=True, exist_ok=True)
package = out / f"Pagewave-{pagewave.VERSION}-Pi.tar.gz"
with tarfile.open(package, "w:gz") as tar:
    for name in ["pagewave.py", "circle.py", "circle.js", "circle.css", "missing.py", "extra_source.py", "missing.js", "companion.js", "companion.css", "login.html", "install.sh", "README.md",
                 "app/tv.html", *("app/" + file for file in pagewave.FILES)]:
        path = root.parent / name if name.startswith("app/") else root / name
        data = path.read_bytes()
        if not name.endswith(".png"):
            data = data.replace(b"\r\n", b"\n")
        entry = tarfile.TarInfo(name)
        entry.size = len(data)
        entry.mode = 0o755 if name == "install.sh" else 0o644
        tar.addfile(entry, io.BytesIO(data))
digest = hashlib.sha256(package.read_bytes()).hexdigest()
Path(str(package)+".sha256").write_bytes(f"{digest}  {package.name}\n".encode("ascii"))
print(package.name, digest)

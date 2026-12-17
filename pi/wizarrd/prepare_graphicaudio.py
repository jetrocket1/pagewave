"""Build a read-only overlay from the original Wizarrd 0.15.31 importer."""
from hashlib import sha256
from pathlib import Path
import sys


def prepare(source):
    if sha256(source).hexdigest() != "cdef71429f4bdd0515c95375b2f0984f825e4fd43afb9c858304226871abf5c9":
        raise ValueError("Unexpected importer.py. Check the Wizarrd version and existing overlays.")
    # Hook only the creation of a new sidecar. Leave plan, merge, overwrite,
    # replacement and existing metadata untouched.
    before = '''    if not (tmp / "metadata.json").exists():
        (tmp / "metadata.json").write_text(json.dumps(metadata(book),'''
    after = '''    if not (tmp / "metadata.json").exists():
        tags = pagewave_grouped(book) if bin_dir is None and not overwrite else book
        (tmp / "metadata.json").write_text(json.dumps(metadata(tags),'''
    code = source.decode("utf-8")
    if code.count(before) != 1:
        raise ValueError("Unexpected importer structure")
    code = code.replace(before, after)
    code += "\nfrom .pagewave_graphicaudio import grouped as pagewave_grouped\n"
    compile(code, "importer.py", "exec")
    return code


if __name__ == "__main__":
    result = prepare(Path(sys.argv[1]).read_bytes())
    with Path(sys.argv[2]).open("x", encoding="utf-8", newline="\n") as f:
        f.write(result)

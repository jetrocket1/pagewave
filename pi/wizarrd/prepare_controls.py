"""Build overlays from the installed 0.15.31 Pagewave future-only files in base/."""
from pathlib import Path
from hashlib import sha256

root = Path(__file__).resolve().parent


def patch(name, digest, changes):
    data = (root / "base" / name).read_bytes()
    if sha256(data).hexdigest() != digest:
        raise RuntimeError(f"Review {name} before adapting a different tracker")
    code = data.decode()
    for before, after in changes:
        if code.count(before) != 1:
            raise RuntimeError(f"Unexpected {name} structure")
        code = code.replace(before, after)
    compile(code, name, "exec")
    (root / name).write_text(code)


patch("search.py", "15c3c750f3d6e2912909895851ef1a90f2447c3f632788e72b7a1a20f63bd26c", [
    ("def track(progress=lambda msg: None) -> str:", """PAGEWAVE_CONTROLS = True


def track(progress=lambda msg: None) -> str:
    from . import pagewave_controls
    with pagewave_controls.LOCK:
        return _track(progress)


def _track(progress=lambda msg: None) -> str:"""),
    ("def pagewave_eligible(book_id):", """PAGEWAVE_SCOPE += " AND NOT EXISTS (SELECT 1 FROM download held WHERE held.book_id=b.id AND held.state='cancelled')"


def pagewave_eligible(book_id):""")
])

patch("torrent.py", "48b1f9671bbd698cf58550f3ed5c9d81d77ca11133cae8c21e472ea9bb0fe9f1", [
    ("def status(rows:", "PAGEWAVE_CONTROLS = True\n\ndef status(rows:"),
    ('''            t = q.by_tag(r["marker"])
            if not t:''', '''            from . import pagewave_controls
            t = q.by_tag(r["marker"])
            resumed = pagewave_controls.timer(r["marker"])
            if not t and resumed == -1:
                out[r["id"]] = {"state": "cancelled"}
                continue
            if t and t.get("progress", 0) < 1 and t.get("state") in pagewave_controls.PAUSED:
                continue
            if t and resumed > 0:
                t = dict(t, added_on=max(resumed, t.get("added_on") or 0))
            if not t:''')
])

patch("cleanup.py", "b2b62227f2ae6619c72b0f462a93f2f6d254376c82fb7d4057bf3f307d963cb7", [
    ('ACTIVE = ("queued",', 'ACTIVE = ("cancelled", "queued",')
])

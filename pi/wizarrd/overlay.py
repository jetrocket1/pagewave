"""Generate an API overlay from the server's pinned version. No in-place edits."""
from pathlib import Path
import sys

source = Path(sys.argv[1]).read_text()
marker = '            request.state.user = user\n            if user["role"] != "admin"'
previous = '            if user["name"]=="pagewave-desktop-760" and not (request.method=="GET" and re.fullmatch(r"/api/series(?:/[0-9]+)?",path)):\n                return JSONResponse({"detail":"Series read access only"},status_code=403)\n'
if source.count(marker) != 1 or "pagewave_approvals" in source:
    raise SystemExit("Expected an unmodified or Pagewave 7.6 API for Wizarrd 0.15.31")
guard = '''            if user["name"] == "pagewave-desktop-760":
                if on and user["role"] == "user" and request.method == "POST" and path == "/api/pagewave/release":
                    from . import pagewave_approvals
                    data = bytearray()
                    async for chunk in request.stream():
                        if len(data) + len(chunk) > 2048:
                            return JSONResponse({}, status_code=413)
                        data.extend(chunk)
                    return await run_in_threadpool(pagewave_approvals.dispatch, bytes(data),
                        request.headers.get("x-pagewave-signature", ""), user["id"])
                if not (request.method == "GET" and re.fullmatch(r"/api/series(?:/[0-9]+)?",path)):
                    return JSONResponse({"detail":"Series read access only"},status_code=403)
'''
source = source.replace(previous, "").replace(marker, guard+marker)
source += '\n@app.on_event("startup")\ndef pagewave_recover():\n    from . import pagewave_approvals\n'
compile(source, "api.py", "exec")
with Path(sys.argv[2]).open("x") as out:
    out.write(source)

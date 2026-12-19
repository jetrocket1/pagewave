"""Optional owner-only bridge to the local Pagewave Wizarrd integration."""
import extra_source
import base64
import hashlib
import hmac
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import stat
import time


class Unavailable(Exception):
    pass


class Bridge:
    def __init__(self, config, port=8790):
        self.owner = config["owner"]
        self.name = config["username"]
        self.api = config["api"]
        self.key = bytes.fromhex(config["pair"])
        if (not self.owner or not self.name or len(self.key) != 32
                or not re.fullmatch(r"abw_[\w-]{43}", self.api, re.ASCII)):
            raise ValueError()
        self.port = port

    def allows(self, user):
        return self.owner == user.user and self.name == user.name

    def sign(self, data):
        return hmac.digest(self.key, data, hashlib.sha256).hex()

    def signed(self, op, **params):
        nonce = secrets.token_hex(16)
        data = json.dumps(dict(op=op, nonce=nonce, time=int(time.time()), **params),
                          ensure_ascii=False, separators=(",", ":")).encode()
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=25)
        try:
            conn.request("POST", "/api/pagewave/release", data, {
                "X-Api-Key": self.api, "X-Pagewave-Signature": self.sign(data),
                "Content-Type": "application/json", "Connection": "close"})
            with conn.getresponse() as response:
                if response.status != 200:
                    raise Unavailable()
                envelope = json.loads(response.read(4*1024*1024))
            raw = base64.b64decode(envelope["data"], validate=True)
            if not hmac.compare_digest(self.sign(raw), envelope["mac"]):
                raise Unavailable()
            reply = json.loads(raw)
            if reply.pop("nonce") != nonce:
                raise Unavailable()
            return reply
        finally:
            conn.close()

    def visible(self, user, op):
        reply = self.signed(op)
        allowed = {key for key, _ in user.books.values()}
        if reply["state"] != op:
            raise Unavailable()
        return [r for r in reply["rows"] if (op == "activity" and r.get("single"))
                or allowed.intersection(r["anchors"])]

    def discovery(self,user,op,ticket):
        if not isinstance(ticket,str) or not re.fullmatch("[0-9a-f]{32}",ticket):
            raise ValueError()
        allowed={key for key,_ in user.books.values()}
        # Never accept a book ID, series name or volume from the device.
        view=self.signed("seriesView",ticket=ticket)
        target=view.get("item") or {}
        if target.get("anchor") not in allowed or target.get("ticket")!=ticket:
            return dict(state="changed")
        if op=="seriesView":
            return view
        reply=self.signed(op,ticket=ticket)
        if op not in ("seriesApply","seriesAuto") or reply.get("state")!="seriesTarget":
            return reply
        if (reply.get("anchor")!=target["anchor"] or reply.get("ticket")!=ticket
                or op=="seriesAuto" and not reply.get("exact")):
            return dict(state="changed")
        anchor=reply["anchor"]
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,255}",anchor):
            raise ValueError()
        path="api/items/"+anchor
        item=user.get(path)
        media=item["media"]
        md=media["metadata"]
        existing=md.get("series")
        name=reply["series"]
        volume=reply["volume"]
        if (item["id"]!=anchor or md.get("title")!=reply["title"] or (md.get("asin") or "")!=reply["asin"]
            or not isinstance(existing,list) or len(existing)>1 or existing and
            (existing[0].get("name")!=name or existing[0].get("sequence") not in (None,"",volume))):
            return dict(state="protected")
        if not existing or not existing[0].get("sequence"):
            if any("series" in (m.get("lockedFields") or []) for m in (md,media)):
                return dict(state="protected")
            body=json.dumps(dict(metadata=dict(series=[dict(name=name,sequence=volume)]))).encode()
            with user.request(path+"/media","PATCH",body,{"Content-Type":"application/json"}) as res:
                if res.status not in (200,204):
                    return dict(state="protected")
        return self.signed("seriesConfirm",ticket=ticket)

    def run(self, user, msg):
        op = msg["action"]
        if op == "externalSearch":
            if not self.allows(user) or set(msg) != {"action", "query", "live"}:
                raise ValueError()
            return extra_source.search(msg["query"], msg["live"])
        if op in ("seriesView","seriesSearch","seriesMonitor","seriesApply","seriesAuto"):
            return self.discovery(user,op,msg.get("ticket"))
        if op in ("saveRecording","resumeRecording","forgetRecording"):
            ticket=msg.get("ticket","")
            if not isinstance(ticket,str) or not re.fullmatch("[0-9a-f]{32}",ticket):
                raise ValueError()
            if op=="saveRecording":
                choice=msg.get("choice","")
                if not isinstance(choice,str) or not re.fullmatch("[0-9a-f]{32}",choice):
                    raise ValueError()
                return self.signed(op,ticket=ticket,book=int(msg.get("book",0)),choice=choice)
            return self.signed(op,ticket=ticket)
        if op in ("cleanupList","cleanupStatus"):
            report=self.signed(op)
            if report.get("reviews"):
                allowed={r["book"] for r in self.visible(user,"activity") if r.get("ready")}
                report["reviews"]=[r for r in report["reviews"] if r["book"] in allowed]
            return report
        if op=="cleanupHours":
            hours=msg.get("book")
            if type(hours)!=int or hours not in (0,24,72,168,336,720):
                raise ValueError()
            return self.signed(op,book=hours)
        if op in ("approveCleanup","approveCleanupBatch"):
            ticket=msg.get("ticket")
            if not isinstance(ticket,str) or not re.fullmatch("[0-9a-f]{32}",ticket):
                raise ValueError()
            return self.signed(op,ticket=ticket)
        if op=="reliability":
            result=self.signed(op)
            if result.get("state")==op:
                result["checks"].insert(0,dict(name="Pi Companion",text="Connected · signed in"))
            return result
        if op in ("searchHealth","allowance"):
            return self.signed(op)
        if op=="queueSeries":
            name=msg["query"]
            ticket=msg.get("ticket","")
            book=int(msg.get("book",0))
            if not isinstance(name,str) or not 1<=len(name)<=180:
                raise ValueError()
            if ticket:
                if not re.fullmatch("[0-9a-f]{32}",ticket):
                    raise ValueError()
            elif not any(str(book)==b["book"] for g in self.visible(user,"gaps") for b in g["books"]):
                return dict(state="changed")
            return self.signed(op,book=book,query=name,ticket=ticket)
        if op in ("stopSearch","retrySources","reopenSearch"):
            ticket=msg["ticket"]
            if not isinstance(ticket,str) or not re.fullmatch("[0-9a-f]{32}",ticket):
                raise ValueError()
            return self.signed(op,book=int(msg.get("book",0)),ticket=ticket)
        if op in ("gaps", "activity"):
            if op=="activity":
                reply=self.signed(op)
                if reply.get("state")!=op:
                    raise Unavailable()
                allowed={key for key,_ in user.books.values()}
                rows=[r for r in reply["rows"] if r.get("single") or allowed.intersection(r["anchors"])]
                for row in rows:
                    row.pop("anchors",None)
                return dict(state=op,rows=rows,discoveries=[r for r in reply.get("discoveries",[]) if r["anchor"] in allowed])
            rows = self.visible(user, op)
            for row in rows:
                row.pop("anchors", None)
            return dict(state=op, rows=rows)
        if op not in ("catalogue", "recordings", "singleStatus", "approveSingle", "start",
                      "poll", "approve", "reviewImport", "importStatus", "approveImport",
                      "pauseTransfer", "resumeTransfer", "cancelTransfer"):
            raise ValueError()
        single = op in ("catalogue", "recordings", "singleStatus", "approveSingle")
        book = 0 if single else int(msg["book"])
        query = msg.get("query", "") if op == "catalogue" else ""
        if op == "catalogue" and (not isinstance(query, str) or not 2 <= len(query.strip()) <= 120):
            raise ValueError()
        ticket = "" if op in ("start", "reviewImport", "catalogue") else msg["ticket"]
        choice = msg["choice"] if op in ("approve", "approveSingle", "recordings", "approveImport") else ""
        for value in (ticket, choice):
            if value != "" and not re.fullmatch("[0-9a-f]{32}", value):
                raise ValueError()
        asin = ""
        if not single:
            if book <= 0:
                raise ValueError()
            if op in ("start", "approve"):
                match = next((b for r in self.visible(user, "gaps") for b in r["books"]
                              if b["book"] == str(book) and b["status"] == "missing"), None)
                if not match:
                    return {"state": "changed"}
                asin = match["asin"]
            elif op not in ("poll", "importStatus"):
                if not any(r["book"] == str(book) for r in self.visible(user, "activity")):
                    return {"state": "changed"}
        return self.signed(op, book=book, asin=asin, ticket=ticket, choice=choice, query=query)


def configured():
    path = Path.home()/".config/pagewave-companion/missing.json"
    try:
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_mode & 0o077 or info.st_uid != os.getuid():
            return None
        return Bridge(json.loads(path.read_text("utf-8")))
    except (OSError, ValueError, KeyError, TypeError):
        return None

"""Exercise both Companion listeners with temporary profiles and a loopback ABS fixture."""
from contextlib import closing
import http.client
import ipaddress
import json
import os
import subprocess
import sys
import ssl
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, os.environ.get("PAGEWAVE_PI_PACKAGE",str(ROOT/"pi")))
import pagewave
import circle

shared = True
permissions = dict.fromkeys(("update","download","delete","upload","accessAllTags",
                              "createEreader","selectedTagsNotAccessible"), False)
levels = {"alice":20,"bob":100,"host":100}


def account(name):
    return dict(id=name, username=name, accessToken=name, refreshToken="fixture-"+name, type="root" if name=="host" else "user",
                isActive=True, itemTagsSelected=[circle.TAG], permissions=permissions,
                mediaProgress=[dict(libraryItemId="novel",currentTime=levels[name],
                                    isFinished=levels[name]==100, lastUpdate=1000)])


class Shelf(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def do_GET(self):
        name = self.headers.get("Authorization","").split(" ")[-1]
        story = dict(id="novel",media=dict(tags=[circle.TAG] if shared else [],duration=100,
                     metadata=dict(title="The Orchard",authorName="Noor"),coverPath=None,
                     audioFiles=[dict(ino="31",duration=100,filename="story.m4b")]))
        if self.path=="/login":
            data=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            result=dict(user=account(data["username"]))
        elif self.path=="/auth/refresh":
            self.rfile.read(int(self.headers["Content-Length"]))
            result=dict(user=account(self.headers["x-refresh-token"].split("-")[1]))
        elif self.path=="/api/users" and name=="host":
            if self.command=="POST":
                spec=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                assert spec["type"]=="user" and spec["itemTagsSelected"]==[circle.TAG] and spec["isActive"]
                assert not any(spec["permissions"].values()) and len(spec["password"])>=24
                levels[spec["username"]]=0
                result=dict(user=account(spec["username"]))
            else:
                result=dict(users=[account(k) for k in levels])
        elif self.path=="/api/me":
            result=account(name)
        elif self.path=="/api/libraries":
            result=dict(libraries=[dict(id="all")])
        elif self.path.startswith("/api/libraries/all/items?"):
            result=dict(results=[story,dict(id="secret",media=dict(duration=60,metadata=dict(title="Private")))])
        elif self.path.startswith("/api/items/novel/file/"):
            result=b"audio"
        elif self.path.startswith("/api/items/novel"):
            result=story
        elif self.path=="/api/me/progress/novel":
            if self.command=="PATCH":
                payload=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                levels[name]=payload["currentTime"]
            result=account(name)["mediaProgress"][0]
        else:
            return self.send_error(404)
        body=result if isinstance(result,bytes) else json.dumps(result).encode()
        self.send_response(200)
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_POST=do_PATCH=do_GET


class Bridge:
    owner="host"

    def allows(self,user):
        return user.user==user.name=="host"

    def run(self,user,msg):
        assert msg["action"]=="catalogue"
        return dict(state="catalogue",ticket="secret",rows=[dict(title="Sunrise",author="Nia",choice="private")])


class Client:
    def __init__(self,server):
        self.server=server
        self.cookie=""

    def call(self,path,body=None,status=200,origin=None):
        server=self.server
        headers=dict(Host=server.authority,Cookie=self.cookie,
                     Origin=origin or ("https://" if server.remote else "http://")+server.authority)
        conn=http.client.HTTPConnection(*server.server_address,timeout=6)
        conn.request("GET" if body is None else "POST",path,None if body is None else json.dumps(body),headers)
        res=conn.getresponse()
        raw=res.read()
        assert res.status==status,(path,res.status,status)
        if res.getheader("Set-Cookie"):
            cookie=res.getheader("Set-Cookie")
            if server.remote:
                assert cookie.startswith("__Host-") and "Secure" in cookie and "SameSite=Strict" in cookie
            self.cookie=cookie.split(";")[0]
        conn.close()
        return json.loads(raw) if raw.startswith((b"{",b"[")) else raw

    def login(self,name,token="",status=200):
        self.call("/login",dict(username=name,password="fixture",invite=token),status)

    def send(self,action,status=200,**params):
        return self.call("/circle",dict(action=action,**params),status)


with tempfile.TemporaryDirectory() as temp:
    server=ThreadingHTTPServer(("127.0.0.1",0), Shelf)
    home=pagewave.HomeServer(("127.0.0.1",0),server.server_port,ipaddress.ip_network("127.0.0.0/8"),Path(temp)/"sessions")
    home.bridge=Bridge()
    remote=pagewave.friends_server(home,"listen.example.org",0)
    for s in (server,home,remote):
        threading.Thread(target=s.serve_forever,daemon=True).start()
    owner,alice,bob=Client(home),Client(remote),Client(remote)
    owner.login("host")
    assert owner.send("accounts")["accounts"]==["alice","bob"]

    def invite(name):
        return owner.send("invite",name=name,requests=True,social=True)["link"].split("#invite=")[1]

    alice.login("host",status=403)
    expired=invite("alice")
    with closing(home.circle.connect()) as db, db:
        db.execute("UPDATE members SET expires=1")
    alice.login("alice",expired,403)
    token=invite("alice")
    bob.login("bob",token,403)
    alice.login("alice",token)
    Client(remote).login("alice",token,403)
    bob.login("bob",invite("bob"))
    alice.call("/circle",{"action":"view"},403,"https://other.example.org")
    alice.call("/native-journey",{},404)
    alice.call("/missing",{},403)
    alice.send("invite",403,name="bob")
    alice.send("decide",403,state="Approved",id=1)
    assert not alice.call("/profiles")[0]["missing"]
    books=alice.call("/books/owner")
    assert [b["title"] for b in books]==["The Orchard"]
    key=books[0]["id"]
    assert alice.call("/book/"+key)["tracks"]==[100]
    assert alice.call("/audio/"+key+"/0")==b"audio"
    alice.send("shelf",book=key,label="Holiday",remove=False)
    assert not bob.send("view")["shelves"]
    assert "private" not in str(alice.send("search",query="Sunrise"))
    alice.send("request",title="Sunrise",author="Nia")
    assert not bob.send("view")["queue"]
    owner.send("decide",id=1,state="Approved")
    assert alice.send("view")["queue"][0]["state"]=="Approved"
    hostbook=owner.send("view")["books"][0]["id"]
    owner.send("club",book=hostbook,title="Orchard",members=[circle.profile_id("alice")])
    owner.send("post",book=hostbook,kind="Discussion",club=1,gate=50,message="Ending")
    assert not alice.send("view")["posts"]
    levels["alice"]=65
    assert alice.send("view")["posts"][0]["message"]=="Ending"
    assert not bob.send("view")["posts"] and not bob.send("view")["clubs"]
    alice.call("/journey",{"action":"enable"})
    alice.call("/journey",dict(action="record",book=key,start=int(time.time()*1000)+10,
                               id="f"*32,elapsed=60000,media=60000))
    assert not bob.send("view")["board"]
    assert alice.send("join",join=True)["board"]==[dict(name="alice",minutes=1)]
    owner.send("permissions",name="alice",requests=False,social=False)
    alice.send("search",403,query="Sunrise")
    assert "board" not in alice.send("view")
    permissions["accessAllTags"]=True
    alice.call("/profiles",status=403)
    permissions["accessAllTags"]=False
    shared=False
    alice.call("/audio/"+key+"/0",status=403)
    assert not owner.send("view")["books"]
    shared=True
    owner.send("revoke",name="alice")
    alice.call("/profiles",status=403)
    token=invite("alice")
    Client(remote).login("alice",token)
    alice.call("/profiles",status=401)
    pagewave.backup_profile(home.storage)
    assert list(home.circle.root.glob("backups/circle-*.sqlite3"))
    print("PASS invite scope, sessions, permissions, requests, private shelves, spoiler gates, challenges, media removal and revocation")
    issued=owner.send("create",name="reader3",requests=False,social=False)
    assert issued["name"]=="reader3" and len(issued["password"])>=24
    assert issued["password"] not in str(owner.send("view"))
    owner.send("create",403,name="host",requests=True,social=True)
    bob.send("create",403,name="reader4",requests=True,social=True)
    def device(path,body=None,token=None,status=200):
        conn=http.client.HTTPConnection(*remote.server_address, timeout=8)
        headers={"Host":remote.authority}
        if token:
            headers["Authorization"]="Bearer "+token
        conn.request("GET" if body is None else "POST","/pw/v1/"+path,None if body is None else json.dumps(body),headers)
        r=conn.getresponse()
        raw=r.read()
        assert r.status==status,(path,r.status,status)
        assert not r.getheader("Set-Cookie")
        conn.close()
        return raw if raw==b"audio" else json.loads(raw)
    device("login",dict(username="reader3",password=issued["password"]),status=403)
    device("login",dict(username="host",password="fixture"),status=403)
    device("api/me",token=bob.cookie.split("=")[1],status=401)
    expired_code=bob.send("pair",password="fixture")["code"]
    entry=remote.codes["bob"]
    remote.codes["bob"]=(entry[0],time.monotonic()-1,entry[2])
    device("login",dict(code=expired_code),status=403)
    code=bob.send("pair",password="fixture")["code"]
    grant=device("login",dict(code=code))["user"]
    device("login",dict(code=code),status=403)
    bearer=grant["accessToken"]
    assert "refreshToken" not in grant and bearer!="bob"
    listing=device("api/libraries/friends/items?limit=100&page=0",token=bearer)
    assert listing["total"]==1 and "Private" not in str(listing) and "novel" not in str(listing)
    alias=listing["results"][0]["id"]
    assert device("api/items/"+alias+"/file/0",token=bearer)==b"audio"
    device("api/users",token=bearer,status=404)
    device("api/items/"+alias+"/file/0/download",token=bearer,status=404)
    device("api/me/progress/"+alias,dict(revision=0),bearer,409)
    device("api/me/progress/"+alias,dict(revision=1000,admin=True),bearer,403)
    shared=False
    device("api/items/"+alias+"/file/0",token=bearer,status=403)
    shared=True
    assert device("journey",dict(action="status"),bearer)["enabled"] is False
    remote.sessions.clear()
    remote.restore(remote.storage)
    assert device("api/me",token=bearer)["id"]==grant["id"]
    owner.send("revoke",name="bob")
    device("api/me",token=bearer,status=403)
    print("PASS device restore after restart and immediate revocation")
    print("PASS owner-only restricted user creation, invite requirement, pairing, token isolation and scoped device API")
    if "--windows" in sys.argv:
        old=remote.authority
        remote.authority="127.0.0.1:"+str(remote.server_port)
        exe=ROOT/"build/preview/Pagewave.exe"
        subprocess.run([str(exe),"friends","abs"],env={**os.environ,"PAGEWAVE_FRIENDS_FIXTURE":str(remote.server_port)},
                       check=True,timeout=65)
        assert levels["alice"]==70
        levels["alice"]=65
        remote.authority=old
        print("PASS Windows Pagewave Server UI, scoped library and progress")
    if "--ui" in sys.argv or "--android" in sys.argv:
        owner.send("revoke",name="bob")
        invitation=invite("bob")
        key, cert = str(Path(temp)/"key.pem"), str(Path(temp)/"cert.pem")
        git_ssl = Path(r"C:\Program Files\Git\usr\bin\openssl.exe")
        subprocess.run([str(git_ssl) if git_ssl.exists() else "openssl", "req", "-x509", "-newkey", "rsa:2048",
                        "-nodes", "-keyout", key, "-out", cert, "-days", "1", "-subj", "/CN=127.0.0.1","-addext","subjectAltName=IP:127.0.0.1"],
                       check=True, stderr=subprocess.DEVNULL)
    if "--ui" in sys.argv:
        subprocess.run(["node",str(ROOT/"tests/friends.cjs"),str(home.server_port),
                        str(remote.server_port),key,cert],check=True,env={**os.environ,"FIXTURE_INVITE":invitation})
    if "--android" in sys.argv:
        remote.shutdown()
        ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(cert,key)
        remote.socket=ctx.wrap_socket(remote.socket,server_side=True)
        remote.authority="127.0.0.1:"+str(remote.server_port)
        threading.Thread(target=remote.serve_forever,daemon=True).start()
        trust=Path(temp)/"fixture.jks"
        subprocess.run(["keytool","-importcert","-noprompt","-keystore",str(trust),"-file",cert,
                        "-storepass","fixture"],check=True)
        cp=os.pathsep.join(map(str,[ROOT/"build/android/test",ROOT/"build/android/json.jar"]))
        subprocess.run(["java","-Djavax.net.ssl.trustStore="+str(trust),"-Djavax.net.ssl.trustStorePassword=fixture",
                        "-cp",cp,"app.pagewave.tv.ProviderTest","friends",str(remote.server_port)],check=True,timeout=30)
    for s in (server,home,remote):
        s.shutdown()
        s.server_close()

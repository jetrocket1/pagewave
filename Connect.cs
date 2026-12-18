using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Net.NetworkInformation;
using System.Net.Http.Headers;
using System.Net.Http;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Text;
using System.Text.RegularExpressions;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Windows.Forms;

sealed partial class Bookrest {
    NotifyIcon shareTray;
    void ShowDesktop(){
        Show();
        if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
        Activate();
    }
    void StopSharing(){
        if(connect!=null)connect.Dispose();
        connect=null;
        if(shareTray!=null){
            shareTray.Visible=false;
            shareTray.ContextMenuStrip.Dispose();
            shareTray.Dispose();shareTray=null;
        }
    }
    void TrayIcon(){
#if !TEST
        var menu=new ContextMenuStrip();
        menu.Items.Add("Open Pagewave",null,(s,e)=>ShowDesktop());
        menu.Items.Add("Stop sharing",null,(s,e)=>{
            ShowDesktop();
            StopSharing();
            Send(new {type="sharingStopped"});
        });
        shareTray=new NotifyIcon{Icon=Icon,Text="Pagewave Connect · Sharing on the home network",ContextMenuStrip=menu};
        shareTray.MouseClick+=(s,e)=>{if(e.Button==MouseButtons.Left)ShowDesktop();};
        shareTray.Visible=true;
#endif
    }
    object Sharing(string op,Dictionary<string,object> args){
        if(op=="shareStart"){
            if(connect!=null)throw new InvalidOperationException("Already sharing.");
            bool relay=Sources.S(args,"relay")=="True";
            var host=new ConnectServer(home,DesktopQuery,data,(relay?"abs:":"")+Sources.S(args,"scope"));
            if(relay)host.openStream=(src,range)=>{
                var next=new TaskCompletionSource<HttpResponseMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
                BeginInvoke((Action)(async ()=>{
                    try{
                        if(connect!=host||closing||!ready)throw new InvalidOperationException();
                        next.SetResult(await sources.OpenSharedAudio(src,range));
                    }catch(Exception e){next.SetException(e);}
                }));
                return next.Task;
            };
            host.Start(Sources.S(args,"address"));
            connect=host;
            try{TrayIcon();}catch{StopSharing();throw;}
        }else if(op=="shareBackground"){
#if !TEST
            using(var run=Microsoft.Win32.Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")){
                if(Sources.S(args,"enabled")=="True")run.SetValue("PagewaveConnect","\""+Application.ExecutablePath+"\" --connect");
                else run.DeleteValue("PagewaveConnect",false);
            }
#endif
        }else if(op=="shareSend"&&connect!=null)connect.SendTo(Sources.S(args,"device"),Sources.S(args,"book"));
        else if(op=="shareTrust"&&connect!=null)connect.Trust(Sources.S(args,"device"));
        else if(op=="shareStop"&&connect!=null){
            StopSharing();
        }else if(op=="shareTray"&&connect!=null){
            Hide();
        }else if(op=="sharePair"&&connect!=null)connect.NewCode(Sources.S(args,"profiles"));
        else if(op=="shareRevoke"&&connect!=null)connect.Remove(Sources.S(args,"device"));
        if(connect!=null)return connect.Status();
        return new {running=false,addresses=ConnectServer.Addresses().Select(a=>new {address=a.ip.ToString(),name=a.name}).ToArray()};
    }

    // Marshal each read/update to the existing desktop library owner. Never write
    // library.json from a second thread or accept script text from a browser.
    Task<string> DesktopQuery(ConnectServer owner,string expression){
        var result=new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
        BeginInvoke((Action)(async ()=>{
            try{
                if(connect!=owner||closing||!ready)throw new InvalidOperationException();
                result.TrySetResult(await web.ExecuteScriptAsync(expression));
            }catch(Exception ex){result.TrySetException(ex);}
        }));
        return result.Task;
    }
}

// Deliberately small, one request per connection. Only literal UI resources,
// selected library IDs and numeric track indexes can be addressed by a client.
sealed class ConnectServer : IDisposable {
    internal class Adapter {public IPAddress ip,mask; public string name;}
    static bool Local(IPAddress address){
        byte[] b=address.GetAddressBytes();
        return b.Length==4&&(b[0]==10||(b[0]==192&&b[1]==168)||(b[0]==172&&b[1]>=16&&b[1]<=31));
    }
    internal static IEnumerable<Adapter> Addresses(){
#if TEST
        yield return new Adapter{ip=IPAddress.Loopback,mask=IPAddress.Parse("255.255.255.255"),name="Test library"};
#else
        foreach(var nic in NetworkInterface.GetAllNetworkInterfaces()){
            if(nic.OperationalStatus!=OperationalStatus.Up||
                (nic.NetworkInterfaceType!=NetworkInterfaceType.Ethernet&&nic.NetworkInterfaceType!=NetworkInterfaceType.Wireless80211))continue;
            foreach(var ip in nic.GetIPProperties().UnicastAddresses)
                if(Local(ip.Address)&&ip.IPv4Mask!=null&&!ip.IPv4Mask.Equals(IPAddress.Any))
                    yield return new Adapter{ip=ip.Address,mask=ip.IPv4Mask,name=nic.Name};
        }
#endif
    }
    bool SameNetwork(IPAddress peer){
#if TEST
        return peer.Equals(IPAddress.Loopback);
#else
        if(!Local(peer))return false;
        var left=peer.GetAddressBytes();var right=adapter.ip.GetAddressBytes();var mask=adapter.mask.GetAddressBytes();
        for(int i=0;i<4;i++)if((left[i]&mask[i])!=(right[i]&mask[i]))return false;
        return true;
#endif
    }
    sealed class Device {
        internal string[] profiles;
        internal string id,ip,media;
        internal string offer;
        internal DateTime offered,lastSeen;
        internal DateTime until;
    }
    readonly Dictionary<string,Device> devices=new Dictionary<string,Device>();
    readonly Dictionary<TcpClient,Device> clients=new Dictionary<TcpClient,Device>();
    readonly object gate=new object();
    readonly string root,trustFile,scope,frames;
    internal void Trust(string id){
        lock(gate){
            var item=devices.FirstOrDefault(x=>x.Value.id==id&&x.Value.media!=null);
            if(item.Key==null||item.Value.until<=DateTime.UtcNow)return;
            var old=item.Value.until;
            item.Value.until=DateTime.MaxValue;
            try{Persist();}catch{item.Value.until=old;throw;}
        }
    }
    void Persist(){
        var list=devices.Where(x=>x.Value.until==DateTime.MaxValue)
            .Select(x=>new[]{x.Key,x.Value.id,x.Value.ip,x.Value.media,String.Join(",",x.Value.profiles)}).ToArray();
        var bytes=Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(list));
        File.WriteAllBytes(trustFile,ProtectedData.Protect(bytes,Encoding.UTF8.GetBytes(scope),DataProtectionScope.CurrentUser));
    }
    void Restore(){
        if(!File.Exists(trustFile))return;
        var bytes=ProtectedData.Unprotect(File.ReadAllBytes(trustFile),Encoding.UTF8.GetBytes(scope),DataProtectionScope.CurrentUser);
        foreach(var row in new JavaScriptSerializer().Deserialize<string[][]>(Encoding.UTF8.GetString(bytes)))
            devices[row[0]]=new Device{id=row[1],ip=row[2],media=row[3],profiles=Grants(row.Length>4?row[4]:"owner"),until=DateTime.MaxValue};
    }
#if !TEST
    async Task Announce(){
        var target=adapter.ip.GetAddressBytes();var mask=adapter.mask.GetAddressBytes();
        for(int i=0;i<4;i++)target[i]=(byte)(target[i]|~mask[i]);
        var endpoint=new IPEndPoint(new IPAddress(target),46328);
        var packet=Encoding.ASCII.GetBytes("Pagewave Connect 1");
        using(var udp=new UdpClient(new IPEndPoint(adapter.ip,0))){
            udp.EnableBroadcast=true;
            while(!stopped){
                try{await udp.SendAsync(packet,packet.Length,endpoint);}catch(SocketException){return;}
                await Task.Delay(3000);
            }
        }
    }
#endif
    internal Func<string,RangeHeaderValue,Task<HttpResponseMessage>> openStream;
    readonly Func<ConnectServer,string,Task<string>> desktop;
    TcpListener listener;
    Adapter adapter;
    string authority,code;
    DateTime expires;
    int attempts;
    volatile bool stopped;
    public ConnectServer(string home,Func<ConnectServer,string,Task<string>> query,string data,string shelf){
        root=Path.Combine(home,"app");
        frames=Path.GetFullPath(Path.Combine(data,"Frames"));
        scope=shelf;
        using(var hash=SHA256.Create())trustFile=Path.Combine(data,"Connect-"+BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(scope)))+".bin");
        desktop=query;
    }
    public void Start(string address){
        try{Restore();}catch(CryptographicException){devices.Clear();}
        adapter=Addresses().FirstOrDefault(x=>x.ip.ToString()==address);
        if(adapter==null)throw new InvalidOperationException("Choose an available home network.");
#if TEST
        bool emulator=Environment.GetEnvironmentVariable("PAGEWAVE_TEST_AVD")=="1";
        int port=emulator?46327:0;
#else
        const int port=46327;
#endif
        listener=new TcpListener(adapter.ip,port);
        listener.ExclusiveAddressUse=true;
        try{listener.Start(16);}
        catch(SocketException){listener.Stop();throw new InvalidOperationException("Could not open the sharing port. Check the connection or close another Pagewave preview.");}
        authority=listener.LocalEndpoint.ToString();
#if TEST
        // The Android emulator maps this address to Windows loopback.
        if(emulator)authority="10.0.2.2:46327";
#endif
        NewCode();
        Task.Run((Func<Task>)Accept);
#if !TEST
        Task.Run((Func<Task>)Announce);
#endif
    }
    static byte[] RandomBytes(int n){
        byte[] b=new byte[n];
        using(var rng=RandomNumberGenerator.Create())rng.GetBytes(b);
        return b;
    }
    string[] pending;
    static string[] Grants(string ids){
        var profiles=(ids??"").Split(',').Distinct().ToArray();
        if(profiles.Any(s=>!Regex.IsMatch(s,@"\A(owner|[a-f0-9-]{36})\z")))throw new InvalidOperationException("Select a listener first.");
        return profiles;
    }
    public void NewCode(string ids="owner"){
        lock(gate){
            pending=Grants(ids);
            code=(BitConverter.ToUInt32(RandomBytes(4),0)%1000000).ToString("D6");
            expires=DateTime.UtcNow.AddMinutes(5);attempts=0;
        }
    }
    internal void SendTo(string id,string book){
        lock(gate){
            var target=devices.Values.FirstOrDefault(d=>d.id==id&&d.media!=null&&d.lastSeen>DateTime.UtcNow.AddSeconds(-15));
            if(target==null||!target.profiles.SequenceEqual(new[]{"owner"})||!Regex.IsMatch(book,@"\A[a-f0-9-]{36}\z"))throw new InvalidOperationException("Open the device library and try again.");
            target.offer=book;target.offered=DateTime.UtcNow;
        }
    }
    public object Status(){
        lock(gate){
            foreach(var item in devices.Where(x=>x.Value.until<=DateTime.UtcNow).ToArray())Remove(item.Value.id);
            int seconds=(int)Math.Ceiling((expires-DateTime.UtcNow).TotalSeconds);
            return new {running=!stopped,url="http://"+authority,code=seconds>0?code:null,seconds,profiles=pending,
                devices=devices.Values.Select(d=>new {id=d.id,ip=d.ip,profiles=d.profiles,tv=d.media!=null,online=d.lastSeen>DateTime.UtcNow.AddSeconds(-15),trusted=d.until==DateTime.MaxValue}).ToArray()};
        }
    }
    public void Remove(string id){
        lock(gate){
            var token=devices.FirstOrDefault(x=>x.Value.id==id).Key;
            if(token==null)return;
            bool permanent=devices[token].until==DateTime.MaxValue;
            devices.Remove(token);
            foreach(var c in clients.Where(p=>p.Value!=null&&p.Value.id==id).ToArray())c.Key.Close();
            if(permanent)Persist();
        }
    }
    public void Dispose(){
        lock(gate){
            stopped=true;
            listener.Stop();
            foreach(var client in clients.Keys.ToArray())client.Close();
            devices.Clear();code=null;
        }
    }
    async Task Accept(){
        while(!stopped){
            TcpClient client;
            try{client=await listener.AcceptTcpClientAsync();}
            catch(ObjectDisposedException){break;}
            catch(SocketException){client=null;}
            if(client==null){if(stopped)break;await Task.Delay(500);continue;}
            lock(gate){
                if(stopped||clients.Count>=24||!SameNetwork(((IPEndPoint)client.Client.RemoteEndPoint).Address)){
                    client.Close();continue;
                }
                clients.Add(client,null);
            }
            Serve(client);
        }
    }
    const string Policy="Cache-Control: no-store\r\nConnection: close\r\nX-Content-Type-Options: nosniff\r\n"+
        "Referrer-Policy: no-referrer\r\nX-Frame-Options: DENY\r\nCross-Origin-Resource-Policy: same-origin\r\n"+
        "Permissions-Policy: camera=(), microphone=(), geolocation=()\r\n"+
        "Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'\r\n";
    sealed class Response {
        internal NetworkStream stream;
        internal bool head,sent;
        internal async Task Header(string status,string type,long length,string extra="",byte[] body=null){
            sent=true;
            var data=Encoding.ASCII.GetBytes("HTTP/1.1 "+status+"\r\n"+Policy+"Content-Type: "+type+"\r\nContent-Length: "+length+"\r\n"+extra+"\r\n");
            if(body!=null&&!head){
                int offset=data.Length;
                Array.Resize(ref data,offset+body.Length);
                Buffer.BlockCopy(body,0,data,offset,body.Length);
            }
            await stream.WriteAsync(data,0,data.Length);
        }
        internal async Task Reply(string status,string text="",string extra=""){
            var bytes=Encoding.UTF8.GetBytes(text);
            await Header(status,"application/json; charset=utf-8",bytes.Length,extra,bytes);
        }
    }
    sealed class Request {
        internal string method,path,body;
        internal Dictionary<string,string> headers=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        internal string Get(string name){string s;return headers.TryGetValue(name,out s)?s:"";}
    }
    static async Task<Request> Read(NetworkStream stream){
        byte[] data=new byte[16384];
        int n=0,end=-1;
        while(end<0&&n<data.Length){
            int read=await stream.ReadAsync(data,n,data.Length-n);
            if(read==0)return null;
            int from=Math.Max(0,n-3);
            n+=read;
            for(int i=from;i+3<n;i++){
                if(data[i]==13&&data[i+1]==10&&data[i+2]==13&&data[i+3]==10){end=i;break;}
            }
        }
        if(end<0)return null;
        string[] lines=Encoding.ASCII.GetString(data,0,end).Split(new[]{"\r\n"},StringSplitOptions.None);
        var first=lines[0].Split(' ');
        if(first.Length!=3||first[2]!="HTTP/1.1"||first[1].Length>128)return null;
        var req=new Request{method=first[0],path=first[1]};
        foreach(var line in lines.Skip(1)){
            int split=line.IndexOf(':');
            if(split<1)return null;
            string name=line.Substring(0,split);
            if(!Regex.IsMatch(name,@"\A[0-9a-zA-Z!#$%&'*+.^_`|~-]+\z")||req.headers.ContainsKey(name))return null;
            req.headers.Add(name,line.Substring(split+1).Trim());
        }
        if(req.headers.ContainsKey("Transfer-Encoding"))return null;
        int length=0;
        if(req.headers.ContainsKey("Content-Length")&&(!int.TryParse(req.Get("Content-Length"),System.Globalization.NumberStyles.None,
            System.Globalization.CultureInfo.InvariantCulture,out length)||length>4096))return null;
        if(req.method!="POST"&&length!=0)return null;
        if(end+4+length>data.Length)return null;
        while(n<end+4+length){
            int read=await stream.ReadAsync(data,n,end+4+length-n);
            if(read==0)return null;
            n+=read;
        }
        req.body=Encoding.ASCII.GetString(data,end+4,length);
        return req;
    }
    async void Serve(TcpClient client){
        var res=new Response();
        try{
            using(var timeout=new System.Threading.Timer(_=>client.Close(),null,10000,Timeout.Infinite)){
                res.stream=client.GetStream();
                var req=await Read(res.stream);
                if(req==null||req.Get("Host")!=authority){await res.Reply("400 Bad Request");return;}
                bool post=req.method=="POST";
                res.head=req.method=="HEAD";
                if(!post&&!res.head&&req.method!="GET"){await res.Reply("405 Method Not Allowed");return;}
                string path=req.path,origin=req.Get("Origin"),tvToken=null,media=null;
                // Native clients never need a browser origin, cookies or CORS.
                // MediaPlayer gets a separate read-only key, never the write token.
                bool tv=path.StartsWith("/tv/",StringComparison.Ordinal);
                if(tv){
                    if(req.headers.ContainsKey("Origin")||req.headers.ContainsKey("Cookie")){await res.Reply("403 Forbidden");return;}
                    if(post){
                        path=path.Substring(3);
                        if(path=="/pair"){
                            if(!Regex.IsMatch(req.body,@"\A[0-9]{6}\z")){await res.Reply("400 Bad Request");return;}
                        }else{
                            var parts=req.body.Split(new[]{':'},2);
                            if(parts.Length!=2){await res.Reply("401 Unauthorized");return;}
                            tvToken=parts[0];req.body=parts[1];
                            if(path=="/books"||path.StartsWith("/books/",StringComparison.Ordinal)||path=="/profiles"||path=="/session")post=false;
                            else if(path!="/leave"&&!path.StartsWith("/portrait/",StringComparison.Ordinal)&&!path.StartsWith("/position/",StringComparison.Ordinal)&&!path.StartsWith("/change/",StringComparison.Ordinal)){
                                await res.Reply("404 Not Found");return;
                            }
                        }
                    }else{
                        var asset=Regex.Match(path,@"\A/tv/([A-F0-9]{48})(/(?:audio|cover)/.+)\z");
                        if(!asset.Success){await res.Reply("404 Not Found");return;}
                        media=asset.Groups[1].Value;path=asset.Groups[2].Value;
                    }
                }else if(req.Get("Sec-Fetch-Site")=="cross-site"||((post||origin!="")&&origin!="http://"+authority)){
                    await res.Reply("403 Forbidden");return;
                }
                if(!post&&(path=="/"||path=="/fox.js"||path=="/fox.css"||path=="/tv.js"||path=="/welcome.js"||path=="/portraits.js"||path=="/tv.css"||path=="/pagewave.svg"||path=="/companion.png"||path=="/companion.webmanifest")){
                    string file=path=="/"?"tv.html":path.Substring(1);
                    string type=path=="/"?"text/html; charset=utf-8":path.EndsWith(".js",StringComparison.Ordinal)?"application/javascript; charset=utf-8":
                        path=="/companion.webmanifest"?"application/manifest+json":path=="/companion.png"?"image/png":
                        (path=="/tv.css"||path=="/fox.css")?"text/css; charset=utf-8":"image/svg+xml";
                    var bytes=File.ReadAllBytes(Path.Combine(root,file));
                    await res.Header("200 OK",type,bytes.Length);
                    if(!res.head)await res.stream.WriteAsync(bytes,0,bytes.Length);
                    return;
                }
                string ip=((IPEndPoint)client.Client.RemoteEndPoint).Address.ToString();
                string cookie="pw"+((IPEndPoint)listener.LocalEndpoint).Port+"=";
                if(post&&path=="/pair"){
                    string session=null;
                    lock(gate){
                        if(!stopped&&code!=null&&DateTime.UtcNow<expires&&++attempts<=5&&devices.Count<8&&req.body==code){
                            code=null;
                            session=BitConverter.ToString(RandomBytes(32)).Replace("-","");
                            if(tv)media=BitConverter.ToString(RandomBytes(24)).Replace("-","");
                            devices[session]=new Device{id=Guid.NewGuid().ToString("N"),ip=ip,media=media,profiles=pending,until=DateTime.UtcNow.AddHours(12)};
                        }
                        if(attempts>=5)code=null;
                    }
                    if(session==null)await res.Reply("403 Forbidden");
                    else if(tv)await res.Reply("200 OK",new JavaScriptSerializer().Serialize(new {session,media}));
                    else await res.Reply("200 OK","{}","Set-Cookie: "+cookie+session+"; HttpOnly; SameSite=Strict; Path=/\r\n");
                    return;
                }
                var value=req.Get("Cookie").Split(';').Select(x=>x.Trim()).FirstOrDefault(x=>x.StartsWith(cookie,StringComparison.Ordinal));
                string token=value==null?"":value.Substring(cookie.Length);
                Device device;
                lock(gate){
                    if(media!=null)device=devices.Values.FirstOrDefault(d=>d.media==media);
                    else devices.TryGetValue(tvToken??token,out device);
                    if(device==null||(device.media!=null)!=tv||device.ip!=ip||DateTime.UtcNow>=device.until)device=null;
                    else {clients[client]=device;device.lastSeen=DateTime.UtcNow;}
                }
                if(device==null){await res.Reply("401 Unauthorized");return;}
                var grants=new JavaScriptSerializer().Serialize(device.profiles);
                // Browser images use the paired cookie. App requests use the native session token.
                if(((tv&&post)||(!tv&&!post))&&path.StartsWith("/portrait/",StringComparison.Ordinal)){
                    string person=path.Substring(10);
                    if(!tv)person=Regex.Replace(person,@"\?v=[0-9]{1,16}\z","");
                    if(!device.profiles.Contains(person)){await res.Reply("403 Forbidden");return;}
                    var result=await desktop(this,"window.connectPortrait('"+person+"',"+grants+")");
                    var image=Portrait(new JavaScriptSerializer().Deserialize<string>(result));
                    if(image==null){await res.Reply("404 Not Found");return;}
                    await res.Header("200 OK","image/jpeg",image.Length,"",image);return;
                }
                if(!post&&path=="/profiles"){
                    var names=await desktop(this,"window.connectProfiles("+grants+",true)");
                    if(!names.StartsWith("["))throw new InvalidOperationException();
                    await res.Reply("200 OK",names);return;
                }
                if(!post&&(path=="/books"||path.StartsWith("/books/",StringComparison.Ordinal))){
                    var profile=path=="/books"?device.profiles[0]:path.Substring(7);
                    if(!device.profiles.Contains(profile)){await res.Reply("403 Forbidden");return;}
                    var books=await desktop(this,"window.connectBooks("+(tv?"true":"false")+",'"+profile+"',"+grants+",'"+device.id+"')");
                    if(!books.StartsWith("["))throw new InvalidOperationException();
                    await res.Reply("200 OK",books);return;
                }
                if(!post&&path=="/session"){
                    string play=null;
                    lock(gate){
                        if(device.offered>DateTime.UtcNow.AddSeconds(-15))play=device.offer;
                        device.offer=null;
                    }
                    await res.Reply("200 OK",play==null?"{}":new JavaScriptSerializer().Serialize(new {play}));return;
                }
                if(tv&&post&&Regex.IsMatch(path,@"\A/change/[a-f0-9-]{36}\z")&&Regex.IsMatch(req.body,@"\A[A-Za-z0-9+/=]{1,4000}\z")){
                    var result=await desktop(this,"window.connectChange('"+path.Substring(8)+"','"+req.body+"',"+grants+")");
                    if(result!="true"){await res.Reply("409 Conflict");return;}
                    await res.Reply("200 OK","{}");return;
                }
                if(post&&path=="/leave"){
                    lock(gate)clients[client]=null;
                    Remove(device.id);
                    await res.Reply("200 OK","{}",tv?"":"Set-Cookie: "+cookie+"; Max-Age=0; HttpOnly; SameSite=Strict; Path=/\r\n");return;
                }
                var m=Regex.Match(path,@"\A/(audio|cover|position)/([a-f0-9-]{36})(?:/([0-9]{1,6}))?\z");
                if(!m.Success){await res.Reply("404 Not Found");return;}
                string action=m.Groups[1].Value,id=m.Groups[2].Value,index=m.Groups[3].Value;
                if(post&&action=="position"&&index==""){
                    var fields=Regex.Match(req.body,@"\A([0-9]{1,13}),([0-9]{1,13}),([01])\z");
                    if(!fields.Success){await res.Reply("400 Bad Request");return;}
                    string arguments=String.Join(",",fields.Groups.Cast<Group>().Skip(1).Select(g=>Int64.Parse(g.Value).ToString()));
                    string source=tv?(req.Get("X-Pagewave-Device")=="Fire TV"?"Fire TV":req.Get("X-Pagewave-Device")=="Android"?"Android":"Pagewave Connect"):
                        req.Get("User-Agent").Contains("iPhone")?"iPhone":"browser";
                    string result=await desktop(this,"window.connectPosition('"+id+"',"+arguments+","+grants+",'"+device.id+"','"+source+"')");
                    if(result=="null"||result=="false"){await res.Reply("409 Conflict");return;}
                    await res.Reply("200 OK",result);return;
                }
                if(post||action=="position"||(action=="audio")!=(index!="")){await res.Reply("404 Not Found");return;}
                int track=index==""?-1:Int32.Parse(index);
                var raw=await desktop(this,"window.connectFile('"+id+"',"+track+","+grants+")");
                var src=new JavaScriptSerializer().Deserialize<string>(raw);
                if(track>=0&&openStream!=null&&src!=null&&src.StartsWith(Sources.Origin,StringComparison.Ordinal)){
                    await Relay(src,req.Get("Range"),res,timeout,device);
                    return;
                }
                Uri uri;
                if(!Uri.TryCreate(src,UriKind.Absolute,out uri)||!uri.IsFile||uri.IsUnc||uri.Host!=""||
                    !Regex.IsMatch(uri.LocalPath,@"^[A-Za-z]:\\[^:]+$")){await res.Reply("404 Not Found");return;}
                string mime=Mime(Path.GetExtension(uri.LocalPath).ToLowerInvariant(),track<0);
                if(mime==null){await res.Reply("404 Not Found");return;}
                await Transfer(uri.LocalPath,mime,req.Get("Range"),res,timeout,device);
            }
        }catch(Exception){
            if(!res.sent&&res.stream!=null)try{
                var bytes=Encoding.ASCII.GetBytes("HTTP/1.1 503 Unavailable\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
                res.stream.WriteTimeout=1000;
                res.stream.Write(bytes,0,bytes.Length);
            }catch(Exception){}
        }finally{
            lock(gate)clients.Remove(client);
            try{var socket=client.Client;if(socket!=null)socket.Shutdown(SocketShutdown.Send);}catch(SocketException){}catch(ObjectDisposedException){}
            client.Close();
        }
    }
    static string Mime(string ext,bool image){
        if(image){
            if(ext==".jpg"||ext==".jpeg")return "image/jpeg";
            if(ext==".png"||ext==".webp")return "image/"+ext.Substring(1);
            return null;
        }
        switch(ext){
            case ".mp3":return "audio/mpeg";
            case ".mp4":case ".m4a":case ".m4b":return "audio/mp4";
            case ".ogg":case ".oga":case ".opus":return "audio/ogg";
            case ".wav":case ".aac":case ".flac":return "audio/"+ext.Substring(1);
            default:return null;
        }
    }
    // A profile can only share a centred thumbnail of a Pagewave-managed photo.
    byte[] Portrait(string src){
        Uri uri;
        if(!Uri.TryCreate(src,UriKind.Absolute,out uri)||!uri.IsFile||uri.IsUnc)return null;
        string file=Path.GetFullPath(uri.LocalPath);
        if(!String.Equals(Path.GetDirectoryName(file),frames,StringComparison.OrdinalIgnoreCase)
            ||!Regex.IsMatch(Path.GetFileName(file),@"\A[a-f0-9]{32}\.jpg\z")||!File.Exists(file))return null;
        using(var image=System.Drawing.Image.FromFile(file))
        using(var thumb=new System.Drawing.Bitmap(256,256))
        using(var output=new MemoryStream()){
            int side=Math.Min(image.Width,image.Height);
            using(var g=System.Drawing.Graphics.FromImage(thumb)){
                g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                g.DrawImage(image,new System.Drawing.Rectangle(0,0,256,256),(image.Width-side)/2,(image.Height-side)/2,side,side,System.Drawing.GraphicsUnit.Pixel);
            }
            thumb.Save(output,System.Drawing.Imaging.ImageFormat.Jpeg);
            return output.ToArray();
        }
    }
    async Task Relay(string src,string range,Response response,System.Threading.Timer timeout,Device device){
        RangeHeaderValue request=null;
        if(range!=""&&(!RangeHeaderValue.TryParse(range,out request)||request.Unit!="bytes"||request.Ranges.Count!=1)){
            await response.Reply("416 Range Not Satisfiable");return;
        }
        using(var upstream=await openStream(src,request)){
            if(upstream.StatusCode==HttpStatusCode.RequestedRangeNotSatisfiable){
                await response.Reply("416 Range Not Satisfiable");return;
            }
            var headers=upstream.Content.Headers;
            var span=headers.ContentRange;
            long left=headers.ContentLength??-1;
            string extra="Accept-Ranges: bytes\r\n";
            if(request!=null){
                var r=request.Ranges.First();
                if(upstream.StatusCode!=HttpStatusCode.PartialContent||span==null||span.Unit!="bytes"||
                    !span.Length.HasValue||!span.From.HasValue||!span.To.HasValue||
                    span.From.Value!=(r.From??Math.Max(0,span.Length.Value-r.To.Value))||
                    span.To.Value!=(r.From.HasValue&&r.To.HasValue?Math.Min(r.To.Value,span.Length.Value-1):span.Length.Value-1))
                    throw new InvalidDataException();
                left=span.To.Value-span.From.Value+1;
                extra+="Content-Range: bytes "+span.From+"-"+span.To+"/"+span.Length+"\r\n";
            }else if(upstream.StatusCode!=HttpStatusCode.OK)throw new InvalidDataException();
            if(left<=0||DateTime.UtcNow>=device.until)throw new InvalidDataException();
            using(var stream=await upstream.Content.ReadAsStreamAsync()){
                if(device.media!=null&&request!=null&&left<=65536&&!response.head){
                    byte[] block=new byte[(int)left];
                    for(int offset=0;offset<block.Length;){
                        int got=await stream.ReadAsync(block,offset,block.Length-offset);
                        if(got==0)throw new EndOfStreamException();
                        offset+=got;
                    }
                    using(var hash=SHA256.Create())extra+="X-Pagewave-Hash: "+Convert.ToBase64String(hash.ComputeHash(block))+"\r\n";
                    await response.Header("206 Partial Content","application/octet-stream",left,extra,block);return;
                }
                await response.Header(request==null?"200 OK":"206 Partial Content",headers.ContentType.MediaType,left,extra);
                if(response.head)return;
                var buffer=new byte[65536];
                while(left>0&&DateTime.UtcNow<device.until){
                    timeout.Change(60000,Timeout.Infinite);
                    int n=await stream.ReadAsync(buffer,0,(int)Math.Min(left,buffer.Length));
                    if(n==0)throw new EndOfStreamException();
                    await response.stream.WriteAsync(buffer,0,n);
                    left-=n;
                }
            }
        }
    }
    static async Task Transfer(string path,string mime,string range,Response response,System.Threading.Timer timeout,Device device){
        using(var file=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read|FileShare.Delete,65536,true)){
            long size=file.Length,start=0,end=size-1;
            string extra="Accept-Ranges: bytes\r\n";
            if(range!=""){
                RangeHeaderValue parsed;
                if(RangeHeaderValue.TryParse(range,out parsed)&&parsed.Unit=="bytes"&&parsed.Ranges.Count==1){
                    var r=parsed.Ranges.First();
                    start=r.From??Math.Max(0,size-r.To.Value);
                    if(r.From.HasValue&&r.To.HasValue)end=Math.Min(end,r.To.Value);
                }else start=size;
                if(start>end){
                    await response.Reply("416 Range Not Satisfiable","","Content-Range: bytes */"+size+"\r\n");return;
                }
                extra+="Content-Range: bytes "+start+"-"+end+"/"+size+"\r\n";
            }
            long left=end-start+1;
            // The native extractor requests small blocks. Verify each one before
            // caching so a broken transfer can't silently corrupt a book index.
            if(device.media!=null&&range!=""&&left<=65536&&!response.head){
                var bytes=new byte[(int)left];
                file.Position=start;
                for(int offset=0;offset<bytes.Length;){
                    int count=await file.ReadAsync(bytes,offset,bytes.Length-offset);
                    if(count==0)throw new EndOfStreamException();
                    offset+=count;
                }
                using(var hash=SHA256.Create())extra+="X-Pagewave-Hash: "+Convert.ToBase64String(hash.ComputeHash(bytes))+"\r\n";
                await response.Header("206 Partial Content","application/octet-stream",left,extra,bytes);
                return;
            }
            await response.Header(range==""?"200 OK":"206 Partial Content",mime,left,extra);
            if(response.head)return;
            file.Position=start;
            byte[] buffer=new byte[65536];
            while(left>0&&DateTime.UtcNow<device.until){
                timeout.Change(60000,Timeout.Infinite);
                int n=await file.ReadAsync(buffer,0,(int)Math.Min(left,buffer.Length));
                if(n==0)break;
                await response.stream.WriteAsync(buffer,0,n);
                left-=n;
            }
        }
    }
}

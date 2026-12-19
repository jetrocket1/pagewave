using System;
using System.IO;
using System.Diagnostics;
using System.Linq;
using System.Collections;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Map=System.Collections.Generic.Dictionary<string,object>;

sealed class Sources {
    public class Account {
        public string kind, server, token, user, client, secret, refresh, key, device;
        public DateTime expires;
        public bool friends;
    }
    readonly string root;
    readonly Covers covers;
    readonly Action<object> send;
    readonly JavaScriptSerializer json=new JavaScriptSerializer{ MaxJsonLength=int.MaxValue };
    readonly Dictionary<string,Account> accounts=new Dictionary<string,Account>();
    // Only metadata calls buffer full responses. Audio and artwork use ResponseHeadersRead.
    readonly HttpClient http=new HttpClient(new HttpClientHandler { AllowAutoRedirect=false,UseCookies=false,MaxConnectionsPerServer=12 }) {
        Timeout=TimeSpan.FromSeconds(75),MaxResponseContentBufferSize=24*1024*1024
    };
    readonly SemaphoreSlim refreshing=new SemaphoreSlim(1);
    public const string Origin="https://stream.pagewave.invalid/";
    const string Drive="https://www.googleapis.com/drive/v3/";
    const string OAuth="https://oauth2.googleapis.com/token";
    static string Encode(string s){return Uri.EscapeDataString(s);}
    static byte[] Utf(string s){return Encoding.UTF8.GetBytes(s);}
    static string Hash(string s){using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(Utf(s))).Replace("-","").ToLowerInvariant();}
    public static string S(Map m,string name){return m!=null && m.ContainsKey(name)?Convert.ToString(m[name]):"";}
    static Map Obj(Map m,string name){return m!=null && m.ContainsKey(name)?m[name] as Map:null;}
    static string Segment(string s) {
        if(!Regex.IsMatch(s??"",@"^[a-zA-Z0-9_-]{1,255}$"))throw new InvalidDataException("Invalid library identifier.");
        return s;
    }
    public Sources(string data,Action<object> post,Covers covers) {
        this.covers=covers;
        root=Path.Combine(data,"Connections");
        send=post;
        Directory.CreateDirectory(root);
        foreach(string path in Directory.GetFiles(root,"*.bin")){
            try {
                var bytes=ProtectedData.Unprotect(File.ReadAllBytes(path),null,DataProtectionScope.CurrentUser);
                var a=json.Deserialize<Account>(Encoding.UTF8.GetString(bytes));
                accounts[a.kind]=a;
            } catch { /* User can reconnect if the Windows profile changed. */ }
        }
    }
    void Save(Account a) {
        File.WriteAllBytes(Path.Combine(root,a.kind+".bin"),ProtectedData.Protect(Utf(json.Serialize(a)),null,DataProtectionScope.CurrentUser));
        accounts[a.kind]=a;
    }
    // Only check services on the already trusted, direct Audiobookshelf host.
    // Do not reuse authenticated library requests, cookies or system proxies.
    static readonly HttpClient health=new HttpClient(new HttpClientHandler{
        UseCookies=false,UseProxy=false,AllowAutoRedirect=false
    }){Timeout=TimeSpan.FromSeconds(4),MaxResponseContentBufferSize=16384};
    internal static string DashboardHost(string server) {
        Uri uri;
        if(!Uri.TryCreate(server,UriKind.Absolute,out uri)||uri.Scheme!="http"||uri.Port!=13378||
            uri.AbsolutePath!="/"||uri.UserInfo!=""||uri.Query!=""||uri.Fragment!=""||
            uri.HostNameType!=UriHostNameType.IPv4)return null;
        var b=IPAddress.Parse(uri.Host).GetAddressBytes();
        return b[0]==10||b[0]==192&&b[1]==168||b[0]==172&&b[1]>=16&&b[1]<=31?uri.Host:null;
    }
    internal static string ServiceState(int port,Map data) {
        object value;
        if(data==null)return "unknown";
        if(port==13378&&data.TryGetValue("isInit",out value)&&value is bool)
            return (bool)value?"ready":"setup";
        if(port==46328&&Regex.IsMatch(S(data,"pagewave"),@"^\d{1,4}\.\d{1,4}\.\d{1,4}\z"))
            return "v"+S(data,"pagewave");
        if(port==8790&&data.TryGetValue("enabled",out value)&&value is bool&&
            data.ContainsKey("authenticated")&&data["authenticated"] is bool)
            return (bool)value?"protected":"open";
        return "unknown";
    }
    static async Task<string> Probe(string host,int port,string path) {
        try {
            using(var r=await health.GetAsync("http://"+host+":"+port+path)){
                if(r.StatusCode!=HttpStatusCode.OK)return "unknown";
                var body=await r.Content.ReadAsStringAsync();
                try{return ServiceState(port,new JavaScriptSerializer{RecursionLimit=12}.Deserialize<Map>(body));}
                catch(Exception){return "unknown";}
            }
        } catch(TaskCanceledException){return "offline";}
          catch(HttpRequestException){return "offline";}
    }
    async Task<object> Dashboard() {
        Account account;
        string host=accounts.TryGetValue("abs",out account)?DashboardHost(account.server):null;
        if(host==null)throw new InvalidOperationException("Use a direct home network connection to Audiobookshelf on port 13378.");
        var results=await Task.WhenAll(Probe(host,13378,"/status"),Probe(host,46328,"/health"),Probe(host,8790,"/api/auth/state"));
        return new {host,abs=results[0],companion=results[1],wizarrd=results[2]};
    }
    // Never send the monitoring key to an ABS endpoint, a redirect or the renderer.
    static readonly HttpClient monitor=new HttpClient(new HttpClientHandler{
        UseCookies=false,UseProxy=false,AllowAutoRedirect=false,MaxConnectionsPerServer=3
    }){Timeout=TimeSpan.FromSeconds(12),MaxResponseContentBufferSize=4*1024*1024};
    static async Task<T> SeriesRequest<T>(string url,string token,CancellationToken cancel) {
        using(var req=new HttpRequestMessage(HttpMethod.Get,url)){
            req.Headers.Add("X-Api-Key",token);
            using(var res=await monitor.SendAsync(req,cancel)){
                if(res.StatusCode==HttpStatusCode.Unauthorized||res.StatusCode==HttpStatusCode.Forbidden)
                    throw new InvalidOperationException("Wizarrd declined the key. Check its series permissions or connect again.");
                if(res.StatusCode!=HttpStatusCode.OK)throw new InvalidOperationException("Could not read the Wizarrd catalogue. Try refreshing.");
                var parser=new JavaScriptSerializer{MaxJsonLength=4194304,RecursionLimit=36};
                return parser.Deserialize<T>(await res.Content.ReadAsStringAsync());
            }
        }
    }
    string ApprovalPath {get{return Path.Combine(root,"wizarrd.approval");}}
    string ApprovalKey(string binding) {
        if(!File.Exists(ApprovalPath))return "";
        var stored=Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(ApprovalPath),null,DataProtectionScope.CurrentUser));
        return stored.StartsWith(binding,StringComparison.Ordinal)?stored.Substring(binding.Length):"";
    }
    static string Sign(byte[] key,byte[] message) {
        using(var mac=new HMACSHA256(key))return BitConverter.ToString(mac.ComputeHash(message)).Replace("-","").ToLowerInvariant();
    }
    static bool SameMac(string expected,string given) {
        if(given.Length!=expected.Length)return false;
        int mismatch=0;
        for(int i=0;i<expected.Length;i++)mismatch|=expected[i]^given[i];
        return mismatch==0;
    }
    async Task<object> ReleaseAction(Account account,string url,string token,string binding,Map p) {
        string op=S(p,"action"),ticket=S(p,"ticket"),choice=S(p,"choice");
        int book;
        bool ping=op=="ping";
        if(!Int32.TryParse(S(p,"book"),out book))book=0;
        string query=S(p,"query").Trim();
        bool single=op=="catalogue"||op=="recordings"||op=="singleStatus"||op=="approveSingle";
        bool begin=op=="start"||op=="reviewImport"||op=="catalogue";
        if(op=="queueSeries"){
            if(query.Length<1||query.Length>180 || (ticket.Length==0?book<1:!Regex.IsMatch(ticket,@"^[0-9a-f]{32}\z")))
                throw new InvalidDataException("Refresh this series.");
            begin=true;single=book==0;
        }
        bool approve=op=="approve"||op=="approveImport"||op=="recordings"||op=="approveSingle";
        if(op=="catalogue"&&(query.Length<2||query.Length>120))throw new InvalidDataException("Enter a title, author or series.");
        bool control=op=="pauseTransfer"||op=="resumeTransfer"||op=="cancelTransfer";
        if(op=="epubPreview"||op=="epubDownload"||op=="epubImport"||op=="epubDiscard"){
            if(book<1||!Regex.IsMatch(ticket,@"^[0-9a-f]{32}\z")||
                (op!="epubPreview"&&!Regex.IsMatch(choice,@"^[0-9a-f]{32}\z")))
                throw new InvalidDataException("Refresh the EPUB report before reviewing this edition.");
            approve=op!="epubPreview";
        }
        if(op=="saveRecording")approve=true;
        bool searchControl=op=="resumeRecording"||op=="forgetRecording"||op=="saveRecording"||op=="stopSearch"||op=="retrySources"||op=="reopenSearch";
        if(searchControl&&book==0)single=true;
        bool discovery=op=="seriesAuto"||op=="seriesApply"||op=="seriesConfirm"||op=="seriesView"||op=="seriesSearch"||op=="seriesMonitor";
        if(discovery&&!Regex.IsMatch(ticket,@"^[0-9a-f]{32}\z"))throw new InvalidDataException("Refresh the series list.");
        bool cleanup=op=="cleanupList"||op=="cleanupHours"||op=="approveCleanup"||op=="approveCleanupBatch";
        if((op=="cleanupHours"&&!Regex.IsMatch(S(p,"book"),@"^(0|24|72|168|336|720)\z"))||
           ((op=="approveCleanup"||op=="approveCleanupBatch")&&!Regex.IsMatch(ticket,@"^[0-9a-f]{32}\z")))
            throw new InvalidDataException("Refresh the cleanup review.");
        if(!discovery&&!cleanup&&!ping&&op!="activity"&&op!="epubs"&&op!="searchHealth"&&op!="reliability"&&op!="allowance"&&((!begin&&!approve&&!control&&!single&&!searchControl&&op!="epubPreview"&&op!="poll"&&op!="importStatus")||(single?book!=0:book<1)||
            (!begin&&!Regex.IsMatch(ticket,@"^[0-9a-f]{32}\z"))||
            (approve&&!Regex.IsMatch(choice,@"^[0-9a-f]{32}\z"))))
            throw new InvalidDataException("Select a fresh search result.");
        string pairing=ping?S(p,"pairing").Trim():ApprovalKey(binding);
        if(!Regex.IsMatch(pairing,@"^[0-9a-fA-F]{64}\z"))throw new InvalidOperationException("Pair this PC with the Wizarrd approval service first.");
        byte[] key=Enumerable.Range(0,32).Select(n=>Convert.ToByte(pairing.Substring(2*n,2),16)).ToArray();
        string nonce=Guid.NewGuid().ToString("N");
        var data=Utf(json.Serialize(new {op,book,ticket,choice,query,asin=S(p,"asin"),nonce,time=DateTimeOffset.UtcNow.ToUnixTimeSeconds()}));
        using(var req=new HttpRequestMessage(HttpMethod.Post,url+"api/pagewave/release")){
            req.Headers.Add("X-Api-Key",token);
            req.Headers.Add("X-Pagewave-Signature",Sign(key,data));
            req.Content=new ByteArrayContent(data);
            using(var res=await monitor.SendAsync(req)){
                if(res.StatusCode!=HttpStatusCode.OK)throw new InvalidOperationException("Check the Wizarrd approval service, pairing key and clocks on both devices.");
                var envelope=json.Deserialize<Map>(await res.Content.ReadAsStringAsync());
                var bytes=Convert.FromBase64String(S(envelope,"data"));
                if(!SameMac(Sign(key,bytes),S(envelope,"mac")))throw new InvalidDataException("Could not verify the server reply.");
                var reply=json.Deserialize<Map>(Encoding.UTF8.GetString(bytes));
                Account current;
                if(S(reply,"nonce")!=nonce||!accounts.TryGetValue("abs",out current)||current!=account)
                    throw new InvalidOperationException("Connection changed. Refresh your series.");
                if((op=="seriesAuto"||op=="seriesApply")&&S(reply,"state")=="seriesTarget"){
                    if(S(reply,"ticket")!=ticket||op=="seriesAuto"&&!Convert.ToBoolean(reply["exact"]))
                        throw new InvalidDataException("Refresh the edition.");
                    if(!await FillSeries(account,reply))return new {state="protected"};
                    return await ReleaseAction(account,url,token,binding,new Map{{"action","seriesConfirm"},{"ticket",ticket}});
                }
                if(ping&&S(reply,"state")=="paired")
                    File.WriteAllBytes(ApprovalPath,ProtectedData.Protect(Utf(binding+pairing),null,DataProtectionScope.CurrentUser));
                return reply;
            }
        }
    }
    // The target comes exclusively from a signed suggestion. Re-read the
    // library record and send only the missing field, never a full book.
    async Task<bool> FillSeries(Account a,Map target) {
        string id=Segment(S(target,"anchor")),path="api/items/"+id;
        string name=S(target,"series"),volume=S(target,"volume");
        var item=await Json(await Request(a,path));
        var media=Obj(item,"media");var md=Obj(media,"metadata");
        if(S(item,"id")!=id||S(md,"title")!=S(target,"title")||S(md,"asin")!=S(target,"asin")||
           md==null||!md.ContainsKey("series")||md["series"]==null||name.Length==0||volume.Length==0)return false;
        var existing=json.ConvertToType<Map[]>(md["series"]);
        if(existing.Length>1||existing.Length==1&&S(existing[0],"name")!=name)return false;
        if(existing.Length==1&&S(existing[0],"sequence")!="")return S(existing[0],"sequence")==volume;
        if(new[]{md,media}.Any(m=>m.ContainsKey("lockedFields")&&json.Serialize(m["lockedFields"]).Contains("\"series\"")))return false;
        Account current;
        if(!accounts.TryGetValue("abs",out current)||current!=a)return false;
        var patch=new {metadata=new {series=new[]{new {name,sequence=volume}}}};
        using(var req=await Request(a,path+"/media",new StringContent(json.Serialize(patch),Encoding.UTF8,"application/json"))){
            req.Method=new HttpMethod("PATCH");
            using(var res=await http.SendAsync(req))Success(res);
        }
        return true;
    }
    static string SeriesBookState(Map b) {
        string state=S(b,"state"),transfer=S(Obj(b,"download"),"state");
        if(state=="owned"||state=="ignored")return state;
        switch(transfer){
            case "arrived":case "verified":case "review":case "imported":return transfer;
            case "queued":case "downloading":return "downloading";
            default:return state=="searching"&&transfer==""?"missing":state;
        }
    }
    async Task<object> MissingBooks(Account a,Map p,string op) {
        var host=DashboardHost(a.server);
        if(host==null||a.key!=S(p,"account"))throw new InvalidOperationException("Connect directly to your home Audiobookshelf server on port 13378 first.");
        var path=Path.Combine(root,"wizarrd.key");
        var url="http://"+host+":8790/";
        if(op=="wizOpen"){
            string reference=S(p,"reference");
            if(reference!=""){
                if(Regex.IsMatch(reference,@"^ia:[A-Za-z0-9_-][A-Za-z0-9_.-]{0,159}\z"))
                    url="https://archive.org/details/"+reference.Substring(3);
                else if(Regex.IsMatch(reference,@"^apple-gb:[0-9]{1,16}\z"))
                    url="https://books.apple.com/gb/book/id"+reference.Substring(9);
                else if(Regex.IsMatch(reference,@"^[0-9]{1,8}\z"))url="https://www.gutenberg.org/ebooks/"+reference;
                else if(reference.Length<=400&&Regex.IsMatch(reference,@"^[a-z0-9_-]+(?:/[a-z0-9_-]+){1,5}\z"))
                    url="https://standardebooks.org/ebooks/"+reference;
                else throw new InvalidDataException("Invalid catalogue reference.");
            }
            Process.Start(new ProcessStartInfo(url){UseShellExecute=true});return true;
        }
        if(op=="wizRemove"){File.Delete(ApprovalPath);File.Delete(path);return true;}
        string prefix=host+"\n"+a.key+"\n", token=S(p,"token").Trim();
        bool save=token.Length>0&&op=="wizSeries";
        if(!save){
            if(!File.Exists(path))return new {linked=false};
            string stored=Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(path),null,DataProtectionScope.CurrentUser));
            if(!stored.StartsWith(prefix,StringComparison.Ordinal))return new {linked=false};
            token=stored.Substring(prefix.Length);
        }
        if(!Regex.IsMatch(token,@"^abw_[A-Za-z0-9_-]{43}\z"))throw new InvalidOperationException("Enter a Wizarrd API key.");
        string binding=prefix+Hash(token)+"\n";
        if(op=="wizStatus")return new {linked=true,paired=ApprovalKey(binding).Length==64};
        if(op=="wizRelease"&&S(p,"action")=="activity"&&!File.Exists(ApprovalPath))return new {paired=false};
        if(op=="wizRelease")return await ReleaseAction(a,url,token,binding,p);
        if(await Probe(host,8790,"/api/auth/state")!="protected")
            throw new InvalidOperationException("Check that Wizarrd is running on port 8790 and sign-in is enabled.");
        using(var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(35))){
            var endpoint=url+"api/series";
            var list=await SeriesRequest<Map[]>(endpoint,token,timeout.Token);
            var ids=list.Where(row=>Convert.ToInt32(row["owned"])>0).Select(row=>Convert.ToInt32(row["id"])).Distinct().ToArray();
            if(ids.Length>500||ids.Any(id=>id<=0))throw new InvalidDataException("Unexpected Wizarrd series list.");
            var editions=new List<object>();
            for(int i=0;i<ids.Length;i+=3){
                var batch=await Task.WhenAll(ids.Skip(i).Take(3).Select(id=>SeriesRequest<Map>(endpoint+"/"+id,token,timeout.Token)));
                foreach(var series in batch){
                    foreach(var ed in json.ConvertToType<Map[]>(series["editions"])){
                        if(!Convert.ToBoolean(ed["monitored"])||Convert.ToInt32(ed["owned"])<1)continue;
                        editions.Add(new {name=S(ed,"name"),stale=S(ed,"sync_error")!="",
                            books=json.ConvertToType<Map[]>(ed["books"]).Select(b=>new {
                                title=S(b,"title"),author=S(b,"author"),volume=S(b,"sequence"),
                                book=S(b,"id"),asin=S(b,"asin"),date=S(b,"release_date"),status=SeriesBookState(b),item=S(b,"abs_item_id")
                            }).ToArray()});
                    }
                }
            }
            Account current;
            if(!accounts.TryGetValue("abs",out current)||current!=a)throw new InvalidOperationException("Audiobookshelf account changed.");
            if(save)File.WriteAllBytes(path,ProtectedData.Protect(Utf(prefix+token),null,DataProtectionScope.CurrentUser));
            return new {linked=true,editions,paired=ApprovalKey(binding).Length==64};
        }
    }
    public object Summary(){
        return accounts.Values.Select(a=>new {a.kind,a.key,a.friends,dashboard=a.kind=="abs"&&DashboardHost(a.server)!=null,server=a.kind=="drive"?"Google Drive":a.friends?new Uri(a.server).Host:a.server}).ToArray();
    }
#if TEST
    public void DemoDrive(string url) {
        accounts["drive"]=new Account {kind="drive",server=url+"drive/",token="test",key="drive"+Guid.NewGuid().ToString("N"),expires=DateTime.UtcNow.AddHours(1)};
    }
#endif
    static void Success(HttpResponseMessage res) {
        if(!res.IsSuccessStatusCode)throw new InvalidOperationException(
            res.StatusCode==HttpStatusCode.Unauthorized?"Sign-in expired or credentials rejected. Reconnect this service.":
            res.StatusCode==HttpStatusCode.Forbidden?"Access denied. Check permissions for this library or file.":
            ((int)res.StatusCode>=300&&(int)res.StatusCode<400)?"Use the final server address without redirects.":
            "The service returned HTTP "+(int)res.StatusCode+". Check the address and file.");
    }
    async Task<Map> Json(HttpRequestMessage req) {
        using(req)
        using(var response=await http.SendAsync(req)){
            Success(response);
            var text=await response.Content.ReadAsStringAsync();
            if(!text.TrimStart().StartsWith("{"))throw new InvalidDataException("Expected a library response. Check the server address.");
            if(text.Length>65536)return await Task.Run(()=>new JavaScriptSerializer{MaxJsonLength=24*1024*1024}.Deserialize<Map>(text));
            return json.Deserialize<Map>(text);
        }
    }
    async Task<HttpRequestMessage> Request(Account a,string path,HttpContent body=null) {
        if(!String.IsNullOrEmpty(a.refresh)&&a.expires<DateTime.UtcNow.AddMinutes(1)){
            await refreshing.WaitAsync();
            try {
                if(a.expires<DateTime.UtcNow.AddMinutes(1)){
                    if(a.kind=="abs")await AbsLogin(a,null);
                    else await Token(a,new Dictionary<string,string>{{"grant_type","refresh_token"},{"refresh_token",a.refresh}});
                    if(accounts.ContainsKey(a.kind)&&accounts[a.kind]==a) Save(a);
                }
            } finally{refreshing.Release();}
        }
        var req=new HttpRequestMessage(body==null?HttpMethod.Get:HttpMethod.Post,a.server+path);
        req.Content=body;
        if(a.kind=="jelly"){
            var auth="MediaBrowser Client=\"Pagewave\", Device=\"Windows\", DeviceId=\""+a.device+"\", Version=\"1.0.0\"";
            if(!String.IsNullOrEmpty(a.token))auth+=", Token=\""+Segment(a.token)+"\"";
            req.Headers.TryAddWithoutValidation("Authorization",auth);
        } else req.Headers.Authorization=new AuthenticationHeaderValue("Bearer",a.token);
        return req;
    }
    async Task AbsLogin(Account a,Map credentials) {
        var req=new HttpRequestMessage(HttpMethod.Post,a.server+(credentials==null?"auth/refresh":"login"));
        req.Headers.Add("x-return-tokens","true");
        if(credentials==null)req.Headers.Add("x-refresh-token",a.refresh);
        else req.Content=new StringContent(json.Serialize(new{username=S(credentials,"user"),password=S(credentials,"pass")}),Encoding.UTF8,"application/json");
        var response=await Json(req);
        if(a.friends&&S(response,"pagewave")=="")throw new InvalidDataException("Expected Pagewave Server. Check your invitation.");
        var user=Obj(response,"user");
        var token=S(user,"accessToken");
        if(token=="")token=S(user,"token");
        if(token=="")throw new InvalidDataException("No login token returned. Check the server and your sign-in method.");
        string identity=Segment(S(user,"id"));
        if(credentials==null&&a.user!=identity)throw new InvalidDataException("Audiobookshelf account changed. Sign in again.");
        a.user=identity;
        string nextRefresh=S(user,"refreshToken");
        if(nextRefresh!=""||credentials!=null)a.refresh=nextRefresh;
        a.token=token;
        a.expires=DateTime.UtcNow.AddMinutes(10);
        // Only use the server-issued expiry to schedule refreshes.
        try{
            var payload=token.Split('.')[1].Replace('-','+').Replace('_','/');
            var claims=json.Deserialize<Map>(Encoding.UTF8.GetString(Convert.FromBase64String(payload.PadRight((payload.Length+3)/4*4,'='))));
            if(claims.ContainsKey("exp"))a.expires=new DateTime(1970,1,1,0,0,0,DateTimeKind.Utc).AddSeconds(Convert.ToDouble(claims["exp"]));
        }catch(FormatException){}catch(IndexOutOfRangeException){}catch(ArgumentException){}
    }
    static string B64(byte[] b){return Convert.ToBase64String(b).TrimEnd('=').Replace('+','-').Replace('/','_');}
    async Task Token(Account a,Dictionary<string,string> values) {
        values["client_id"]=a.client;
        if(!String.IsNullOrEmpty(a.secret))values["client_secret"]=a.secret;
        var result=await Json(new HttpRequestMessage(HttpMethod.Post,OAuth){Content=new FormUrlEncodedContent(values)});
        a.token=S(result,"access_token");
        if(S(result,"refresh_token")!="")a.refresh=S(result,"refresh_token");
        if(String.IsNullOrEmpty(a.refresh)||String.IsNullOrEmpty(a.token))throw new InvalidDataException("Google did not grant offline access. Reconnect and approve read access.");
        a.expires=DateTime.UtcNow.AddSeconds(Convert.ToInt32(result["expires_in"]));
    }
    async Task Google(Account a,string path) {
        if(path==null||new FileInfo(path).Length>65536)throw new InvalidDataException("Choose the desktop OAuth client JSON from Google Cloud.");
        var installed=Obj(json.Deserialize<Map>(File.ReadAllText(path)),"installed");
        a.client=S(installed,"client_id");a.secret=S(installed,"client_secret");
        if(!a.client.EndsWith(".apps.googleusercontent.com"))throw new InvalidDataException("Choose a Google Desktop app OAuth client JSON.");
        a.server=Drive;
        var listener=new TcpListener(IPAddress.Loopback,0);
        listener.Start();
        try {
            var redirect="http://127.0.0.1:"+((IPEndPoint)listener.LocalEndpoint).Port+"/";
            var nonce=Guid.NewGuid().ToString("N");
            byte[] bytes=new byte[48];using(var rng=RandomNumberGenerator.Create())rng.GetBytes(bytes);
            var verifier=B64(bytes);
            string challenge;
            using(var sha=SHA256.Create())challenge=B64(sha.ComputeHash(Utf(verifier)));
            var url="https://accounts.google.com/o/oauth2/v2/auth?client_id="+Encode(a.client)+"&redirect_uri="+Encode(redirect)+
                "&response_type=code&scope="+Encode("https://www.googleapis.com/auth/drive.readonly")+
                "&access_type=offline&prompt=consent&code_challenge_method=S256&code_challenge="+challenge+"&state="+nonce;
            Process.Start(new ProcessStartInfo(url){UseShellExecute=true});
            var timeout=Task.Delay(TimeSpan.FromMinutes(4));
            while(true){
                var pending=listener.AcceptTcpClientAsync();
                if(await Task.WhenAny(pending,timeout)!=pending)throw new TimeoutException("Google sign-in timed out. Please retry.");
                using(var client=await pending)
                using(var stream=client.GetStream()){
                    var line=new StreamReader(stream).ReadLineAsync();
                    if(await Task.WhenAny(line,Task.Delay(5000))!=line)continue;
                    var request=(await line??"").Split(' ');
                    if(request.Length<2||!request[1].StartsWith("/?"))continue;
                    var args=HttpUtility.ParseQueryString(request[1].Substring(2));
                    if(args["state"]!=nonce)continue;
                    var message=Utf("HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\nReturn to Pagewave to check your connection. You can close this tab.");
                    await stream.WriteAsync(message,0,message.Length);
                    if(String.IsNullOrEmpty(args["code"]))throw new InvalidOperationException("Google sign-in was cancelled.");
                    await Token(a,new Dictionary<string,string>{{"grant_type","authorization_code"},{"redirect_uri",redirect},{"code",args["code"]},{"code_verifier",verifier}});
                    return;
                }
            }
        }finally{listener.Stop();}
    }

    async Task Connect(string kind,Map p,string file) {
        var a=new Account{kind=kind,device=Guid.NewGuid().ToString("N")};
        if(kind=="abs"&&S(p,"friends")=="yes"){
            string host=Regex.Replace(S(p,"server").Trim().ToLowerInvariant(),"^https://","").TrimEnd('/');
            if(host.Length>253||!Regex.IsMatch(host,@"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\z"))
                throw new InvalidOperationException("Use the HTTPS domain from your invitation.");
            a.server="https://"+host+"/pw/v1/";
#if TEST
            ushort port;
            if(host=="listen.example.test"&&UInt16.TryParse(Environment.GetEnvironmentVariable("PAGEWAVE_FRIENDS_FIXTURE"),out port))
                a.server="http://127.0.0.1:"+port+"/pw/v1/";
#endif
            a.friends=true;
            Account existing;
            if(accounts.TryGetValue(kind,out existing)&&(!existing.friends||existing.server!=a.server))
                throw new InvalidOperationException("Disconnect the current server before switching.");
            await AbsLogin(a,p);
            if(existing!=null&&existing.user!=a.user)throw new InvalidOperationException("Disconnect the current listener before switching.");
        }else if(kind=="drive"){
            await Google(a,file);
            var info=await Json(await Request(a,"about?fields=user(permissionId)"));
            a.user=Segment(S(Obj(info,"user"),"permissionId"));
        } else {
            Uri uri;
            if(!Uri.TryCreate(S(p,"server").Trim(),UriKind.Absolute,out uri)||uri.UserInfo!=""||uri.Query!=""||uri.Fragment!=""||
                (uri.Scheme!="https"&&uri.Scheme!="http"))throw new InvalidDataException("Enter the server address including https:// and any base path.");
            if(uri.Scheme=="http"&&!uri.IsLoopback&&S(p,"insecure")!="yes")throw new InvalidDataException("Use HTTPS or confirm the unencrypted connection for a trusted network.");
            a.server=uri.AbsoluteUri.TrimEnd('/')+"/";
            if(kind=="jelly"){
                var body=new StringContent(json.Serialize(new{Username=S(p,"user"),Pw=S(p,"pass")}),Encoding.UTF8,"application/json");
                var result=await Json(await Request(a,"Users/AuthenticateByName",body));
                a.token=Segment(S(result,"AccessToken"));
                a.user=Segment(S(Obj(result,"User"),"Id"));
            } else if(!String.IsNullOrWhiteSpace(S(p,"user"))){
                await AbsLogin(a,p);
            } else {
                a.token=S(p,"pass").Trim();
                if(a.token=="")throw new InvalidDataException("Enter an Audiobookshelf API token.");
                await Json(await Request(a,"api/libraries"));
            }
        }
        a.key=Hash(a.kind+"|"+a.server+"|"+a.user).Substring(0,24);
        Save(a);
    }
    async Task<Map> Browse(Account a,Map p) {
        string id=S(p,"folder"),next=S(p,"next");
        if(id!="")Segment(id);
        int start=0;
        if(a.kind!="drive"&&next!=""&&(!int.TryParse(next,out start)||start<0))throw new InvalidDataException();
        string path;
        if(a.kind=="drive"){
            string query="trashed = false and '"+(id==""?"root":id)+"' in parents";
            path="files?pageSize=250&orderBy=folder,name_natural&fields=nextPageToken,files(id,name,mimeType,size)&q="+Encode(query)+(next==""?"":"&pageToken="+Encode(next));
        }else if(a.kind=="abs"){
            path=id==""?"api/libraries":"api/libraries/"+id+"/items?limit=100&page="+start+"&minified=1&sort=media.metadata.title";
        }else{
            path=id==""?"UserViews?UserId="+a.user:"Items?UserId="+a.user+"&Limit=150&StartIndex="+start+"&Fields=Chapters,MediaSources&SortBy=SortName&SortOrder=Ascending&ParentId="+id;
        }
        return await Json(await Request(a,path));
    }

    class Media {
        public Account account;
        public string path, mime, ext;
    }
    static readonly Dictionary<string,string> types=new Dictionary<string,string>{{"mp3","audio/mpeg"},{"mp4","audio/mp4"},{"m4b","audio/mp4"},{"m4a","audio/mp4"},{"aac","audio/aac"},{"ogg","audio/ogg"},{"opus","audio/ogg"},{"oga","audio/ogg"},{"wav","audio/wav"},{"flac","audio/flac"}};
    Media Lookup(string address,bool download){
        if(!address.StartsWith(Origin,StringComparison.Ordinal))throw new InvalidDataException();
        var parts=address.Substring(Origin.Length).Split('/');
        if(parts.Length!=4)throw new InvalidDataException();
        var a=accounts.Values.FirstOrDefault(x=>x.key==parts[0]);
        if(a==null)throw new InvalidOperationException("Reconnect the original account in Connections.");
        if(download&&a.friends)throw new InvalidOperationException("Shared titles are streaming only.");
        string id=Segment(parts[1]), ext=parts[3];
        if(!types.ContainsKey(ext))throw new InvalidDataException("Unsupported audio format.");
        var path=a.kind=="abs"?"api/items/"+id+"/file/"+Segment(parts[2])+(download?"/download":""):
            a.kind=="drive"?"files/"+id+"?alt=media":download?"Items/"+id+"/Download":"Audio/"+id+"/stream?static=true";
        return new Media{account=a,path=path,mime=types[ext],ext=ext};
    }

    // Only resolve an internal address returned by the shared shelf. Credentials
    // and upstream headers stay on the PC, even on errors and redirects.
    public async Task<HttpResponseMessage> OpenSharedAudio(string address,RangeHeaderValue range){
        var media=Lookup(address,false);
        if(media.account.kind!="abs"||media.account.friends)throw new InvalidDataException();
        using(var req=await Request(media.account,media.path)){
            req.Headers.Range=range;
            var response=await http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead);
            response.Content.Headers.ContentType=new MediaTypeHeaderValue(media.mime);
            return response;
        }
    }

    // Web Audio needs a CORS-readable source. Only the trusted Pagewave page
    // registers a playing track. The random address lives in this WebView only.
    readonly Dictionary<string,string> studioTracks=new Dictionary<string,string>();
    public void StudioTrack(string id,string src){
        if(!Regex.IsMatch(id,@"\A[a-f0-9-]{36}\z"))return;
        string key=Origin+"studio/"+id;
        if(String.IsNullOrEmpty(src))studioTracks.Remove(key);
        else studioTracks[key]=src;
    }
    const string StudioHeaders="Access-Control-Allow-Origin: null\r\nAccess-Control-Allow-Headers: Range\r\nAccess-Control-Expose-Headers: Content-Range, Accept-Ranges\r\n";
    async Task<CoreWebView2WebResourceResponse> LocalAudio(CoreWebView2 web,CoreWebView2WebResourceRequestedEventArgs e,string address){
        var uri=new Uri(address);
        string path=uri.LocalPath,mime;
        if(!uri.IsFile||!types.TryGetValue(Path.GetExtension(path).TrimStart('.').ToLowerInvariant(),out mime))throw new InvalidDataException();
        long start=0,end=long.MaxValue;
        if(e.Request.Headers.Contains("Range")){
            var range=RangeHeaderValue.Parse(e.Request.Headers.GetHeader("Range")).Ranges.First();
            start=range.From??0;end=range.To??long.MaxValue;
        }
        using(var input=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete,65536,true)){
            long size=input.Length;
            if(start>=size||end<start)throw new InvalidDataException();
            int count=(int)Math.Min(2*1024*1024,Math.Min(end,size-1)-start+1);
            var bytes=new byte[count];
            input.Position=start;
            for(int pos=0;pos<count;){
                int got=await input.ReadAsync(bytes,pos,count-pos);
                if(got==0)throw new EndOfStreamException();
                pos+=got;
            }
            string headers=StudioHeaders+"Content-Type: "+mime+"\r\nAccept-Ranges: bytes\r\nCache-Control: no-store\r\nContent-Length: "+count+
                "\r\nContent-Range: bytes "+start+"-"+(start+count-1)+"/"+size;
            return web.Environment.CreateWebResourceResponse(new MemoryStream(bytes),206,"Partial Content",headers);
        }
    }
    public async void Stream(object sender,CoreWebView2WebResourceRequestedEventArgs e) {
        var web=(CoreWebView2)sender;
        using(var hold=e.GetDeferral()){
            try {
                string address=e.Request.Uri;
                bool studio=address.StartsWith(Origin+"studio/",StringComparison.Ordinal);
                if(studio){
                    string target;
                    if(!studioTracks.TryGetValue(address,out target)){
                        await Task.Delay(60);
                        if(!studioTracks.TryGetValue(address,out target)){
                            e.Response=web.Environment.CreateWebResourceResponse(null,404,"No track","");return;
                        }
                    }
                    if(e.Request.Method=="OPTIONS"){
                        e.Response=web.Environment.CreateWebResourceResponse(null,204,"No Content",StudioHeaders);return;
                    }
                    address=target;
                    if(address.StartsWith("file:",StringComparison.OrdinalIgnoreCase)){
                        e.Response=await LocalAudio(web,e,address);return;
                    }
                }
                var media=Lookup(address,false);
                using(var req=await Request(media.account,media.path)){
                    long start=0,end=long.MaxValue;
                    if(e.Request.Headers.Contains("Range")){
                        var range=RangeHeaderValue.Parse(e.Request.Headers.GetHeader("Range")).Ranges.First();
                        start=range.From??0;end=range.To??long.MaxValue;
                    }
                    req.Headers.Range=new RangeHeaderValue(start,Math.Min(end,start+2*1024*1024-1));
                    using(var res=await http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead)){
                        Success(res);
                        var range=res.Content.Headers.ContentRange;
                        long? total=range==null?res.Content.Headers.ContentLength:range.Length;
                        if((range==null&&start!=0)||(range!=null&&range.From!=start)||!total.HasValue)
                            throw new InvalidDataException("This server does not support seeking. Download for offline listening.");
                        int length=(int)Math.Min(Math.Min(total.Value-1,end)-start+1,2*1024*1024);
                        if(range!=null&&range.To.HasValue)length=(int)Math.Min(length,range.To.Value-start+1);
                        if(length<=0)throw new InvalidDataException();
                        var buffer=new byte[length];
                        using(var stream=await res.Content.ReadAsStreamAsync()){
                            int read=0;
                            while(read<length){
                                int n=await stream.ReadAsync(buffer,read,length-read);
                                if(n==0)throw new EndOfStreamException();
                                read+=n;
                            }
                        }
                        string headers="Content-Type: "+media.mime+"\r\nAccept-Ranges: bytes\r\nCache-Control: no-store\r\nContent-Length: "+length+
                            "\r\nContent-Range: bytes "+start+"-"+(start+length-1)+"/"+total.Value;
                        e.Response=web.Environment.CreateWebResourceResponse(new MemoryStream(buffer),206,"Partial Content",(studio?StudioHeaders:"")+headers);
                    }
                }
            }catch(Exception ex){
                try{
                    e.Response=web.Environment.CreateWebResourceResponse(null,502,"Unavailable","");
                    send(new{type="sourceError",message=ex.Message});
                }catch{ /* Window closed. */ }
            }
        }
    }
    readonly HashSet<string> busy=new HashSet<string>();
    async Task<object> Download(string address) {
        var media=Lookup(address,true);
        string dir=Path.Combine(Path.GetDirectoryName(root),"Downloads");
        Directory.CreateDirectory(dir);
        var file=Path.Combine(dir,Hash(address)+"."+media.ext);
        if(!busy.Add(file))throw new InvalidOperationException("A download is already in progress.");
        var temp=file+".partial";
        try {
            if(!File.Exists(file)){
                using(var req=await Request(media.account,media.path))
                using(var res=await http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead)){
                    Success(res);
                    var mime=res.Content.Headers.ContentType;
                    if(mime!=null&&(mime.MediaType.StartsWith("text/")||mime.MediaType.Contains("json")))throw new InvalidDataException("This is not an audio download.");
                    using(var output=new FileStream(temp,FileMode.Create,FileAccess.Write,FileShare.None,65536,true)){
                        var expected=res.Content.Headers.ContentLength;
                        using(var input=await res.Content.ReadAsStreamAsync()){
                            var bytes=new byte[131072];
                            var watch=Stopwatch.StartNew();
                            int count;
                            while((count=await input.ReadAsync(bytes,0,bytes.Length))>0){
                                await output.WriteAsync(bytes,0,count);
                                if(watch.ElapsedMilliseconds<600)continue;
                                watch.Restart();
                                send(new {type="downloadProgress",loaded=output.Length,total=expected});
                            }
                        }
                        if(output.Length==0||(expected.HasValue&&expected!=output.Length))throw new InvalidDataException("Download incomplete. Please retry.");
                    }
                    File.Move(temp,file);
                }
            }
            var result=await Task.Run(()=>Audio.Local(file,Path.Combine(Path.GetDirectoryName(root),"Covers")));
            return result;
        }finally{
            busy.Remove(file);
            if(File.Exists(temp))File.Delete(temp);
        }
    }
    // Only touch an asset derived from its original stream ID inside the managed cache.
    string DownloadPath(string address){
        if(!address.StartsWith(Origin,StringComparison.Ordinal))throw new InvalidDataException("Missing stream ID.");
        var parts=address.Substring(Origin.Length).Split('/');
        if(parts.Length!=4||!new[]{"mp3","mp4","m4a","m4b","aac","ogg","opus","oga","wav","flac"}.Contains(parts[3]))
            throw new InvalidDataException("Unknown download format.");
        string folder=Path.Combine(Path.GetDirectoryName(root),"Downloads");
        if(Directory.Exists(folder)&&(File.GetAttributes(folder)&FileAttributes.ReparsePoint)!=0)
            throw new IOException("The download directory is a link.");
        return Path.Combine(folder,Hash(address)+"."+parts[3]);
    }
    object ManageDownloads(string[] addresses,bool remove){
        var paths=addresses.Distinct().Select(DownloadPath).ToArray();
        if(paths.Any(busy.Contains))throw new IOException("Wait for the download to finish.");
        if(!remove)return paths.Select(path=>File.Exists(path)?new FileInfo(path).Length:0).ToArray();
        var moved=new Dictionary<string,string>();
        try{
            foreach(var path in paths.Where(File.Exists)){
                string temp=path+"."+Guid.NewGuid().ToString("N")+".removed";
                File.Move(path,temp);
                moved.Add(path,temp);
            }
        }catch{
            foreach(var pair in moved)File.Move(pair.Value,pair.Key);
            throw;
        }
        foreach(string temp in moved.Values)File.Delete(temp);
        return true;
    }
    async Task<object> AbsEpub(Account a,Map p){
        if(a.key!=S(p,"account"))throw new InvalidOperationException("Reconnect Audiobookshelf.");
        string path="api/items/"+Segment(S(p,"item"))+"/file/"+Segment(S(p,"ino"));
        string tmp=Path.Combine(root,Guid.NewGuid().ToString("N")+".epub");
        try{
            using(var req=await Request(a,path))
            using(var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(45)))
            using(var res=await http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead,timeout.Token)){
                Success(res);
                using(var stream=await res.Content.ReadAsStreamAsync())
                using(var file=File.Create(tmp)){
                    var chunk=new byte[32768];
                    int n;
                    while((n=await stream.ReadAsync(chunk,0,chunk.Length,timeout.Token))>0){
                        if(file.Length+n>48*1024*1024)throw new InvalidDataException("EPUB exceeds 48 MiB.");
                        file.Write(chunk,0,n);
                    }
                }
            }
            return await Task.Run(()=>Epub.Parse(tmp,Path.GetDirectoryName(root)));
        }finally{File.Delete(tmp);}
    }
    async Task<object> AbsCover(Account a,Map p){
        if(a.key!=S(p,"account"))throw new InvalidOperationException("Audiobookshelf account changed.");
        string path="api/items/"+Segment(S(p,"item"))+"/cover?width=800&format=jpeg";
        string cached=covers.CachedAbs(S(p,"hash"));
        if(cached!=null&&S(p,"fresh")=="True")return new {src=cached,unchanged=true};
        using(var req=await Request(a,path))
        using(var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(15))){
            EntityTagHeaderValue tag;
            if(cached!=null&&EntityTagHeaderValue.TryParse(S(p,"etag"),out tag))req.Headers.IfNoneMatch.Add(tag);
            using(var res=await http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead,timeout.Token)){
                if(res.StatusCode==HttpStatusCode.NotFound)return null;
                if(res.StatusCode==HttpStatusCode.NotModified&&cached!=null)return new {src=cached,unchanged=true};
                Success(res);
                const int limit=5*1024*1024;
                if(res.Content.Headers.ContentLength>limit)throw new InvalidDataException("Cover too large.");
                string etag=Convert.ToString(res.Headers.ETag);
                using(var stream=await res.Content.ReadAsStreamAsync())
                using(var buffer=new MemoryStream()){
                    var chunk=new byte[32768];
                    int n;
                    while((n=await stream.ReadAsync(chunk,0,chunk.Length,timeout.Token))>0){
                        if(buffer.Length+n>limit)throw new InvalidDataException("Cover too large.");
                        buffer.Write(chunk,0,n);
                    }
                    return await Task.Run(()=>{
                        string hash;
                        var src=covers.StoreAbs(buffer.ToArray(),out hash);
                        return new {src,hash,etag};
                    });
                }
            }
        }
    }
    // Never pass the full /me object (which can contain tokens) into the WebView.
    async Task<object> AbsProgress(Account a,Map p){
        if(a.key!=S(p,"account"))throw new InvalidOperationException("Reconnect the original Audiobookshelf account.");
        if(S(p,"op")=="absRead"){
            var me=await Json(await Request(a,"api/me"));
            string user=Segment(S(me,"id"));
            if(!String.IsNullOrEmpty(a.user)&&user!=a.user)throw new InvalidDataException("Audiobookshelf account changed.");
            if(!(me["mediaProgress"] is IList))throw new InvalidDataException("Missing Audiobookshelf progress.");
            return new {user,progress=me["mediaProgress"]};
        }
        if(String.IsNullOrEmpty(a.user)){
            var me=await Json(await Request(a,"api/me"));
            if(S(me,"id")!=Segment(S(p,"user")))throw new InvalidOperationException("Audiobookshelf account changed.");
        }else if(a.user!=S(p,"user"))throw new InvalidOperationException("Audiobookshelf account changed.");
        var path="api/me/progress/"+Segment(S(p,"item"));
        if(S(p,"op")=="absFinish"){
            long stamp=Convert.ToInt64(p["finishedAt"]),expected=Convert.ToInt64(p["expected"]);
            var selected=DateTimeOffset.FromUnixTimeMilliseconds(stamp);
            if(selected.Year<1000||selected.TimeOfDay!=TimeSpan.FromHours(12)||selected.Date>DateTime.Today)
                throw new InvalidDataException("Choose a valid finish date up to today.");
            for(int attempt=0;attempt<2;attempt++){
                var row=await Json(await Request(a,path));
                if(!row.ContainsKey("isFinished")||!Convert.ToBoolean(row["isFinished"]))return false;
                long current=row.ContainsKey("finishedAt")?Convert.ToInt64(row["finishedAt"]):0;
                if(current==stamp)return true;
                if(attempt!=0||current!=expected||S(row,"lastUpdate")==""||S(row,"lastUpdate")!=S(p,"revision"))return false;
                using(var req=await Request(a,path,new StringContent(json.Serialize(a.friends?(object)new {finishedAt=stamp,revision=Convert.ToInt64(p["revision"])}:new {finishedAt=stamp}),Encoding.UTF8,"application/json"))){
                    if(!a.friends)req.Method=new HttpMethod("PATCH");
                    using(var res=await http.SendAsync(req))Success(res);
                }
            }
            return false;
        }
        if(S(p,"op")=="absReading"){
            int value=Convert.ToInt32(p["value"]),expected=Convert.ToInt32(p["expected"]);
            if(value<0||value>1000000)throw new InvalidDataException("Invalid reading progress.");
            for(int attempt=0;attempt<2;attempt++){
                double fraction=0;
                using(var get=await Request(a,path))
                using(var res=await http.SendAsync(get)){
                    if(res.StatusCode!=HttpStatusCode.NotFound){
                        Success(res);
                        var row=json.Deserialize<Map>(await res.Content.ReadAsStringAsync());
                        if(row.ContainsKey("ebookProgress"))fraction=Convert.ToDouble(row["ebookProgress"]);
                    }
                }
                if(!(fraction>=0&&fraction<=1))throw new InvalidDataException("Invalid reading position.");
                var current=Math.Round(fraction*1000000);
                if(Math.Abs(current-value)<=1)return true;
                if(attempt>0||Math.Abs(current-expected)>1)return false;
                var page=new {ebookProgress=value/1000000.0};
                using(var req=await Request(a,path,new StringContent(json.Serialize(page),Encoding.UTF8,"application/json"))){
                    if(!a.friends)req.Method=new HttpMethod("PATCH");
                    using(var res=await http.SendAsync(req))Success(res);
                }
            }
            return false;
        }
        double duration=Convert.ToDouble(p["duration"]),currentTime=Convert.ToDouble(p["pos"]);
        bool isFinished=Convert.ToBoolean(p["done"]);
        if(!(duration>0&&currentTime>=0&&currentTime<=duration))throw new InvalidDataException("Invalid position.");
        // Recheck immediately before a write in case another device advanced since the last poll.
        using(var get=await Request(a,path))
        using(var res=await http.SendAsync(get)){
            if(res.StatusCode==HttpStatusCode.NotFound){
                if(S(p,"revision")!="")return false;
            }else{
                Success(res);
                var row=json.Deserialize<Map>(await res.Content.ReadAsStringAsync());
                if(S(row,"lastUpdate")==""||S(row,"lastUpdate")!=S(p,"revision"))return false;
            }
        }
        object payload=new {duration,currentTime,isFinished,progress=isFinished?1:currentTime/duration};
        if(a.friends)payload=new {duration,currentTime,isFinished,progress=isFinished?1:currentTime/duration,
            revision=S(p,"revision")==""?0L:Convert.ToInt64(p["revision"])};
        using(var req=await Request(a,path,new StringContent(json.Serialize(payload),Encoding.UTF8,"application/json"))){
            if(!a.friends)req.Method=new HttpMethod("PATCH");
            using(var res=await http.SendAsync(req))Success(res);
        }
        return true;
    }
    // Only inspect the Pagewave data directory and local audio referenced by the
    // library. Don't traverse junctions or follow network paths from imports.
    static long DiskBytes(FileSystemInfo entry,ref bool partial){
        try{
            if((entry.Attributes&FileAttributes.ReparsePoint)!=0)return 0;
            var file=entry as FileInfo;
            if(file!=null)return file.Length;
            long size=0;
            foreach(var child in ((DirectoryInfo)entry).EnumerateFileSystemInfos())
                size+=DiskBytes(child,ref partial);
            return size;
        }catch(IOException){partial=true;}
        catch(UnauthorizedAccessException){partial=true;}
        return 0;
    }
    static object Volume(DriveInfo drive,string name){
        return new {name,total=drive.TotalSize,free=drive.AvailableFreeSpace};
    }
    object LocalStorage(string[] tracks){
        var dir=new DirectoryInfo(Path.GetDirectoryName(root));
        long downloads=0,art=0,other=0,imported=0;
        bool partial=false;
        foreach(var entry in dir.EnumerateFileSystemInfos()){
            long size=DiskBytes(entry,ref partial);
            switch(entry.Name){
                case "Downloads":downloads+=size;break;
                case "Covers":case "Reader":case "Waveforms":case "Frames":art+=size;break;
                default:other+=size;break;
            }
        }
        var local=new HashSet<string>(DriveInfo.GetDrives().Where(d=>d.DriveType==DriveType.Fixed||d.DriveType==DriveType.Removable)
            .Select(d=>d.Name),StringComparer.OrdinalIgnoreCase);
        var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        int unavailable=0;
        foreach(var src in tracks){
            Uri uri;
            if(!Uri.TryCreate(src,UriKind.Absolute,out uri)||!uri.IsFile||uri.IsUnc||uri.Host!=""){unavailable++;continue;}
            string path=uri.LocalPath;
            if(!seen.Add(path))continue;
            try{
                if(!local.Contains(Path.GetPathRoot(path))||!types.ContainsKey(Path.GetExtension(path).TrimStart('.').ToLowerInvariant())||
                    path.StartsWith(dir.FullName+"\\",StringComparison.OrdinalIgnoreCase)){unavailable++;continue;}
                imported+=new FileInfo(path).Length;
            }catch(IOException){unavailable++;}
            catch(UnauthorizedAccessException){unavailable++;}
            catch(ArgumentException){unavailable++;}
            catch(NotSupportedException){unavailable++;}
        }
        var drive=new DriveInfo(dir.Root.FullName);
        return new {downloads,art,other,imported,partial,unavailable,volume=Volume(drive,drive.Name.TrimEnd('\\'))};
    }
    // A volume can contain files outside a library. Only show active drive
    // mappings to this server and report their capacity independently.
    [System.Runtime.InteropServices.DllImport("mpr.dll",CharSet=System.Runtime.InteropServices.CharSet.Unicode)]
    static extern int WNetGetConnection(string drive,StringBuilder remote,ref int length);
    static object NetworkStorage(string host){
        var result=new List<object>();
        foreach(var drive in DriveInfo.GetDrives()){
            string letter=drive.Name.TrimEnd('\\');
            var remote=new StringBuilder(1024);
            int length=remote.Capacity;
            if(WNetGetConnection(letter,remote,ref length)!=0)continue;
            var unc=remote.ToString();
            if(!unc.StartsWith(@"\\"+host+@"\",StringComparison.OrdinalIgnoreCase))continue;
            string name=unc.Split('\\')[3]+" ("+letter+")";
            try{result.Add(Volume(drive,name));}
            catch(IOException){result.Add(new {name});}
            catch(UnauthorizedAccessException){result.Add(new {name});}
        }
        return result;
    }
    async Task<object> JellyStorage(Account a,string[] ids){
        var sizes=new Dictionary<string,long>();
        var unique=ids.Select(Segment).Distinct().ToArray();
        for(int i=0;i<unique.Length;i+=40){
            var batch=unique.Skip(i).Take(40).ToArray();
            var data=await Json(await Request(a,"Items?UserId="+Segment(a.user)+"&Ids="+String.Join(",",batch)+"&Fields=MediaSources"));
            foreach(Map row in (IList)data["Items"]){
                string id=S(row,"Id");
                if(!batch.Contains(id)||!row.ContainsKey("MediaSources"))continue;
                var sources=row["MediaSources"] as IList;
                long bytes;
                if(sources!=null&&sources.Count>0&&Int64.TryParse(S(sources[0] as Map,"Size"),out bytes)&&bytes>=0)sizes[id]=bytes;
            }
        }
        return new {bytes=sizes.Values.Sum(),count=sizes.Count,missing=unique.Length-sizes.Count};
    }
    public async Task<object> Call(Map p,string file) {
        string op=S(p,"op"),kind=S(p,"kind");
        if(op=="summary")return Summary();
        if(op=="serverDashboard")return await Dashboard();
        if(op=="friends"){
            string name=S(p,"host")??"";
            string address;
            if(name==""){
                Account account;
                string host=accounts.TryGetValue("abs",out account)?DashboardHost(account.server):null;
                if(host==null)throw new InvalidOperationException("Connect to your home Audiobookshelf first.");
                address="http://"+host+":46328/#friends";
            }else{
                if(name.Length>253||!Regex.IsMatch(name,@"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\z"))
                    throw new InvalidOperationException("Enter just the domain from your invitation.");
                address="https://"+name+"/";
            }
            Process.Start(new ProcessStartInfo(address){UseShellExecute=true});
            return true;
        }
        if(op=="localStorage"){
            var tracks=json.ConvertToType<string[]>(p["tracks"]);
            return await Task.Run(()=>LocalStorage(tracks));
        }
        if(op=="downloadSizes"||op=="removeDownloads")
            return ManageDownloads(new JavaScriptSerializer().ConvertToType<string[]>(p["addresses"]),op=="removeDownloads");
        if(op=="download")return await Download(S(p,"src"));
        if(kind!="abs"&&kind!="drive"&&kind!="jelly")throw new InvalidDataException("Unknown service.");
        if(op=="connect"){
            await Connect(kind,p,file);
            return Summary();
        }
        if(op=="disconnect"){
            Account prior;
            if(accounts.TryGetValue(kind,out prior)&&prior.friends){
                try{
                    using(var cancel=new CancellationTokenSource(TimeSpan.FromSeconds(4)))
                    using(var req=await Request(prior,"logout",new StringContent("{}",Encoding.UTF8,"application/json")))
                    using(var res=await http.SendAsync(req,cancel.Token)){}
                }catch(HttpRequestException){}catch(OperationCanceledException){}
                if(!accounts.ContainsKey(kind)||accounts[kind]!=prior)return Summary();
            }
            File.Delete(Path.Combine(root,kind+".bin"));
            if(kind=="abs"){File.Delete(ApprovalPath);File.Delete(Path.Combine(root,"wizarrd.key"));}
            accounts.Remove(kind);
            return Summary();
        }
        if(!accounts.ContainsKey(kind))throw new InvalidOperationException("Reconnect this service first.");
        var a=accounts[kind];
        if(a.friends&&(op.StartsWith("wiz")||op=="mappedStorage"||op=="storage"||op=="absReading"||op=="absEpub"))
            throw new InvalidOperationException("This feature is unavailable for shared titles.");
        bool external=op=="wizRelease"&&S(p,"action")=="externalSearch";
        if(kind=="abs"&&(op=="journey"||external)){
            string host=DashboardHost(a.server);
            if((host==null&&!a.friends)||a.key!=S(p,"account"))throw new InvalidOperationException("Check your home Audiobookshelf connection.");
            var payload=external?json.Serialize(new {action="externalSearch",query=S(p,"query"),live=p.ContainsKey("live")&&true.Equals(p["live"])}):S(p,"message");
            var content=new StringContent(payload,Encoding.UTF8,"application/json");
            content.Headers.ContentType.CharSet=null;
            using(var req=await Request(a,"api/me",content)){
                req.RequestUri=new Uri(a.friends?a.server+"journey":"http://"+host+":46328/"+(external?"native-missing":"native-journey"));
                // Companion accepts a small, length-delimited POST without a 100-continue handshake.
                req.Headers.ExpectContinue=false;
                using(var stop=new CancellationTokenSource(TimeSpan.FromSeconds(external?30:9)))
                using(var res=await http.SendAsync(req,stop.Token)){
                    Success(res);
                    return json.Deserialize<Map>(await res.Content.ReadAsStringAsync());
                }
            }
        }
        if(kind=="abs"&&(op=="wizStatus"||op=="wizRelease"||op=="wizSeries"||op=="wizRemove"||op=="wizOpen"))return await MissingBooks(a,p,op);
        if(op=="mappedStorage"&&(kind=="abs"||kind=="jelly"))
            return await Task.Run(()=>NetworkStorage(new Uri(a.server).Host));
        if(op=="storage"){
            if(a.key!=S(p,"account"))throw new InvalidOperationException("Connection changed. Refresh storage.");
            if(kind=="abs"){
                var stats=await Json(await Request(a,"api/libraries/"+Segment(S(p,"library"))+"/stats"));
                return new {size=S(stats,"totalSize"),count=S(stats,"totalItems")};
            }
            if(kind=="drive")return Obj(await Json(await Request(a,"about?fields=storageQuota")),"storageQuota");
            if(kind=="jelly")return await JellyStorage(a,json.ConvertToType<string[]>(p["items"]));
        }
        if(kind=="abs"&&op=="absEpub")return await AbsEpub(a,p);
        if(kind=="abs"&&op=="absCover")return await AbsCover(a,p);
        if(kind=="abs"&&(op=="absRead"||op=="absWrite"||op=="absReading"||op=="absFinish"))return await AbsProgress(a,p);
        if(op=="browse")return await Browse(a,p);
        if(op=="item"&&kind=="abs")return await Json(await Request(a,"api/items/"+Segment(S(p,"item"))+"?expanded=1"));
        throw new InvalidOperationException("Unknown request.");
    }
}

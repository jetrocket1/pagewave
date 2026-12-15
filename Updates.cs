using System;
using System.IO;
using System.Diagnostics;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Web.Script.Serialization;

// Only the native host selects a repository, asset, filename or process to launch.
sealed class Updates {
    const string Repo="https://github.com/jetrocket1/pagewave";
    const int Limit=64*1024*1024;
    readonly string root;
    readonly Version current=typeof(Updates).Assembly.GetName().Version;
    readonly HttpClient http=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false}){
        Timeout=TimeSpan.FromSeconds(90),MaxResponseContentBufferSize=Limit
    };
    readonly HttpClient metadata=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false}){
        Timeout=TimeSpan.FromSeconds(30),MaxResponseContentBufferSize=2*1024*1024
    };
    readonly string api="https://api.github.com/repos/jetrocket1/pagewave/releases/";
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    class Asset { public long id,size; public string name,digest,state; }
    class Release { public string tag_name,body; public bool draft,prerelease; public Asset[] assets; }
    Asset asset;
    byte[] downloaded;
    string latest,notes;
    bool busy;
#if TEST
    public string Scenario="same";
#endif
    public Updates(string data) {
        root=Path.Combine(data,"Updates");
#if TEST
        api="http://127.0.0.1:"+(Environment.GetEnvironmentVariable("TEST_PORT")??"1")+"/releases/";
#endif
        // Setup may still be finishing when Pagewave restarts. Retry cleanup next launch.
        try {
            if(Directory.Exists(root))foreach(var file in Directory.GetFiles(root,"Pagewave-*-Setup-x64.exe"))
                File.Delete(file);
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    public object Status() {
        return new {current=current.ToString(3),latest,notes,
            available=asset!=null,bytes=asset==null?0:asset.size,prepared=downloaded!=null};
    }
    static bool TrustedRedirect(Uri uri) {
        if(uri==null||!uri.IsAbsoluteUri||uri.UserInfo!="")return false;
#if TEST
        if(uri.Scheme=="http"&&uri.Host=="127.0.0.1"&&uri.Port.ToString()==Environment.GetEnvironmentVariable("TEST_PORT"))return true;
#endif
        return uri.Scheme=="https"&&uri.IsDefaultPort&&
            (uri.Host=="release-assets.githubusercontent.com"||uri.Host=="objects.githubusercontent.com"||uri.Host=="github-releases.githubusercontent.com");
    }
    async Task<byte[]> Get(string path,bool binary) {
        var uri=new Uri(api+path);
        for(int i=0;i<3;i++){
            using(var req=new HttpRequestMessage(HttpMethod.Get,uri)){
                req.Headers.UserAgent.ParseAdd("Pagewave/"+current.ToString(3));
#if TEST
                req.Headers.Add("X-Test-Scenario",Scenario);
#endif
                req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue(binary?"application/octet-stream":"application/vnd.github+json"));
                using(var res=await (binary?http:metadata).SendAsync(req)){
                    int code=(int)res.StatusCode;
                    if(binary&&code>=300&&code<400&&TrustedRedirect(res.Headers.Location)){
                        uri=res.Headers.Location;
                        continue;
                    }
                    if(code==429||(code==403&&res.Headers.Contains("X-RateLimit-Remaining")&&res.Headers.GetValues("X-RateLimit-Remaining").FirstOrDefault()=="0"))
                        throw new InvalidDataException("GitHub’s request limit was reached. Try again later.");
                    if(code!=200)throw new InvalidDataException("GitHub could not provide the update (HTTP "+code+"). Try again later.");
                    return await res.Content.ReadAsByteArrayAsync();
                }
            }
        }
        throw new InvalidDataException("GitHub redirected the download too many times.");
    }
    async Task Check() {
        var bytes=await Get("latest",false);
        Release release;
        try { release=json.Deserialize<Release>(Encoding.UTF8.GetString(bytes)); }
        catch(ArgumentException){throw new InvalidDataException("Invalid GitHub release information.");}
        Version version;
        if(release==null||release.draft||release.prerelease||!Regex.IsMatch(release.tag_name??"",@"\Av\d+\.\d+\.\d+\z")||
            !Version.TryParse(release.tag_name.Substring(1),out version)||release.tag_name!="v"+version)
            throw new InvalidDataException("No stable Pagewave release was found.");
        Asset next=null;
        if(version>new Version(current.ToString(3))){
            string expected="Pagewave-"+version+"-Setup-x64.exe";
            var matches=(release.assets??new Asset[0]).Where(a=>a!=null&&a.name==expected&&a.state=="uploaded").Take(2).ToArray();
            if(matches.Length!=1)throw new InvalidDataException("Expected one Windows installer for this release.");
            next=matches[0];
            if(next==null||next.id<=0||next.size<=0||next.size>Limit||!Regex.IsMatch(next.digest??"",@"\Asha256:[a-fA-F0-9]{64}\z"))
                throw new InvalidDataException("The latest release has no verifiable Windows installer. Check again later.");
        }
        latest=version.ToString();
        notes=release.body??"";
        asset=next;
        downloaded=null;
    }
    void Verify(Stream stream){
        using(var sha=SHA256.Create()){
            string hash="sha256:"+BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","");
            if(stream.Length!=asset.size||!hash.Equals(asset.digest,StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("The installer failed SHA-256 verification. Nothing was installed. Check again.");
        }
    }
    public async Task<object> Call(string op) {
        if(busy)throw new InvalidOperationException("An update operation is already running.");
        busy=true;
        try {
            switch(op){
                case "updateCheck":
                    asset=null;downloaded=null;latest=null;notes=null;
                    await Check();
                    break;
                case "updateDownload":
                    if(asset==null)throw new InvalidOperationException("Check for updates first.");
                    var bytes=await Get("assets/"+asset.id,true);
                    using(var stream=new MemoryStream(bytes))Verify(stream);
                    downloaded=bytes;
                    break;
                case "updateNotes":
#if !TEST
                    Process.Start(new ProcessStartInfo(Repo+"/releases/latest"){UseShellExecute=true});
#endif
                    break;
                default:throw new InvalidOperationException("Unknown update action.");
            }
            return Status();
        }catch(HttpRequestException){throw new InvalidDataException("Could not reach GitHub. Check your connection and try again.");}
        catch(TaskCanceledException){throw new InvalidDataException("GitHub timed out. Try again later.");}
        finally{busy=false;}
    }
    public void Launch() {
        if(busy||asset==null||downloaded==null)throw new InvalidOperationException("Download and verify the update first.");
        Directory.CreateDirectory(root);
        string path=Path.Combine(root,asset.name);
        if(File.Exists(path))File.Delete(path);
        using(var file=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None))file.Write(downloaded,0,downloaded.Length);
        using(var file=File.Open(path,FileMode.Open,FileAccess.Read,FileShare.Read)){
            Verify(file);
#if !TEST
            using(var setup=Process.Start(new ProcessStartInfo(path){UseShellExecute=false,WorkingDirectory=root})){
                if(setup==null)throw new IOException("Windows could not open the installer.");
            }
#endif
        }
    }
}

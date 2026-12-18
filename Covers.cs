using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Map = System.Collections.Generic.Dictionary<string,object>;

// Only explicit searches reach the catalogue. The web view never supplies a URL or output path.
sealed class Covers {
    const string catalogue="https://openlibrary.org", images="https://covers.openlibrary.org";
    readonly HttpClient http;
    readonly string directory;
    readonly SemaphoreSlim pace=new SemaphoreSlim(1);
    DateTime next;
    readonly Dictionary<int,byte[]> previews=new Dictionary<int,byte[]>();
    readonly HashSet<int> matches=new HashSet<int>();
    int searchNumber;

    // Only sample the app's own cover cache, never arbitrary local files.
    public int[] Tint(string src){
        Uri uri;
        if(!Uri.TryCreate(src,UriKind.Absolute,out uri)||!uri.IsFile||uri.IsUnc)return null;
        string file=uri.LocalPath;
        if(!String.Equals(Path.GetDirectoryName(file),directory,StringComparison.OrdinalIgnoreCase) ||
           !Regex.IsMatch(Path.GetFileName(file),@"^[a-zA-Z0-9_-]+\.(jpg|jpeg|png)$",RegexOptions.IgnoreCase))return null;
        var info=new FileInfo(file);
        if(!info.Exists||info.Length>16*1024*1024||(info.Attributes&FileAttributes.ReparsePoint)!=0)return null;
        using(var image=Image.FromFile(file))
        using(var tile=new Bitmap(image,24,24)){
            var bins=new int[64,4];
            int best=0;
            for(int y=0;y<24;y++)for(int x=0;x<24;x++){
                var c=tile.GetPixel(x,y);
                int weight=Math.Max(c.R,Math.Max(c.G,c.B))-Math.Min(c.R,Math.Min(c.G,c.B));
                if(c.A<200||weight<24)continue;
                int i=(c.R>>6)*16+(c.G>>6)*4+(c.B>>6);
                bins[i,0]+=weight;bins[i,1]+=c.R*weight;bins[i,2]+=c.G*weight;bins[i,3]+=c.B*weight;
                if(bins[i,0]>bins[best,0])best=i;
            }
            int n=bins[best,0];
            return n==0?null:new[]{bins[best,1]/n,bins[best,2]/n,bins[best,3]/n};
        }
    }

    public Covers(string data){
        directory=Path.Combine(data,"Covers");
        http=new HttpClient(new HttpClientHandler { AllowAutoRedirect=false, UseCookies=false,
            AutomaticDecompression=DecompressionMethods.GZip|DecompressionMethods.Deflate });
        http.MaxResponseContentBufferSize=5*1024*1024;
        http.DefaultRequestHeaders.UserAgent.ParseAdd("Pagewave/"+typeof(Covers).Assembly.GetName().Version+" (+https://github.com/jetrocket1/pagewave)");
    }

    async Task<byte[]> Get(string url){
        await pace.WaitAsync();
        try{
            var wait=next-DateTime.UtcNow;
            if(wait>TimeSpan.FromSeconds(2))throw new InvalidOperationException("Open Library is busy. Wait a minute and try again.");
            if(wait>TimeSpan.Zero)await Task.Delay(wait);
            next=DateTime.UtcNow.AddSeconds(1.1);
        }finally{pace.Release();}
        var uri=new Uri(url);
#if TEST
        uri=new Uri("http://127.0.0.1:"+(Environment.GetEnvironmentVariable("TEST_PORT")??"1")+uri.PathAndQuery);
#endif
        using(var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(15))){
            for(int i=0;i<6;i++){
                using(var response=await http.GetAsync(uri,timeout.Token)){
                    int code=(int)response.StatusCode;
                    if(code==429){
                        next=DateTime.UtcNow.AddMinutes(1);
                        throw new InvalidOperationException("Open Library is busy. Wait a minute and try again.");
                    }
                    if(code>=300 && code<400 && response.Headers.Location!=null){
                        uri=new Uri(uri,response.Headers.Location);
                        if(uri.Scheme!="https" || !uri.IsDefaultPort || uri.UserInfo.Length!=0 ||
                            !(uri.Host=="covers.openlibrary.org" || uri.Host=="openlibrary.org" ||
                              uri.Host=="archive.org" || uri.Host.EndsWith(".archive.org",StringComparison.OrdinalIgnoreCase)))
                            throw new InvalidDataException("Unexpected cover address.");
                        continue;
                    }
                    response.EnsureSuccessStatusCode();
                    return await response.Content.ReadAsByteArrayAsync();
                }
            }
        }
        throw new InvalidDataException("Too many redirects.");
    }

    sealed class SearchPage { public Work[] docs; }
    sealed class Work {
        public int? cover_i;
        public string title, key;
        public string[] author_name;
        public int[] covers;
    }
    async Task<T> Read<T>(string path) {
        var bytes=await Get(catalogue+path);
        return new JavaScriptSerializer().Deserialize<T>(System.Text.Encoding.UTF8.GetString(bytes));
    }
    static string Query(string input){
        input=input.Trim();
        if(input.Length>180)throw new ArgumentException("Shorten the title or author.");
        return Uri.EscapeDataString(input);
    }
    async Task<object> Search(string title,string author){
        if(String.IsNullOrWhiteSpace(title))throw new ArgumentException("Enter a book title.");
        int request=++searchNumber;
        var page=await Read<SearchPage>("/search.json?title="+Query(title)+
            (String.IsNullOrWhiteSpace(author)?"":"&author="+Query(author))+
            "&fields=key,title,author_name,cover_i&limit=12");
        var rows=new List<object>();
        if(request!=searchNumber)return rows;
        var ids=new HashSet<int>();
        Action<Work,int> add=(work,id)=>{
            if(rows.Count<6 && id>0 && ids.Add(id))
                rows.Add(new { coverId=id, title=work.title, author=String.Join(", ",(work.author_name??new string[0]).Take(3)) });
        };
        var first=page.docs.FirstOrDefault();
        if(first!=null){
            add(first,first.cover_i??0);
            // Search groups editions by work. Include alternate jackets for the best match.
            if(Regex.IsMatch(first.key??"", @"^/works/OL[0-9]{1,12}W\z")){
                try{
                    var work=await Read<Work>(first.key+".json");
                    foreach(int id in work.covers??new int[0]){
                        add(first,id);
                        if(rows.Count>=4 && page.docs.Skip(1).Any(w=>w.cover_i>0))break;
                    }
                }catch(Exception){ /* Search results can still be used without edition data. */ }
            }
        }
        foreach(var w in page.docs)add(w,w.cover_i??0);
        // A cancelled dialog may still have a request in flight when another search finishes.
        if(request!=searchNumber)return new object[0];
        matches.Clear();
        matches.UnionWith(ids);
        foreach(var id in previews.Keys.Except(ids).ToList())previews.Remove(id);
        return rows;
    }

    static byte[] Jpeg(byte[] bytes,bool local=false){
        using(var input=new MemoryStream(bytes))
        using(var picture=Image.FromStream(input,false,false)){
            if(local && !picture.RawFormat.Equals(ImageFormat.Jpeg) && !picture.RawFormat.Equals(ImageFormat.Png))
                throw new InvalidDataException("Choose a JPEG or PNG image.");
            if(picture.Width<32 || picture.Height<32 || (long)picture.Width*picture.Height>(local?50000000:16000000))
                throw new InvalidDataException("Choose a cover at least 32 pixels on each side and up to 50 megapixels.");
            if(local && picture.PropertyIdList.Contains(274)){
                int orientation=picture.GetPropertyItem(274).Value[0];
                var flips=new[]{0,0,4,2,6,5,1,7,3};
                if(orientation<flips.Length)picture.RotateFlip((RotateFlipType)flips[orientation]);
            }
            double scale=Math.Min(1,1200.0/Math.Max(picture.Width,picture.Height));
            using(var bmp=new Bitmap(Math.Max(1,(int)(picture.Width*scale)),Math.Max(1,(int)(picture.Height*scale))))
            using(var g=Graphics.FromImage(bmp))
            using(var output=new MemoryStream()){
                g.Clear(Color.White);
                g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                g.DrawImage(picture,0,0,bmp.Width,bmp.Height);
                bmp.Save(output,ImageFormat.Jpeg);
                return output.ToArray();
            }
        }
    }
    // Preview the exact bytes we will keep. Cancelling never writes to the profile.
    byte[] pendingImage;
    string pendingKey;
    int localRequest;
    public async Task<object> PreviewLocal(string path){
        int request=++localRequest;
        pendingImage=null;
        if(path==null || !new[]{".png",".jpg",".jpeg"}.Contains(Path.GetExtension(path),StringComparer.OrdinalIgnoreCase))
            throw new InvalidDataException("Choose a JPEG or PNG image.");
        byte[] bytes;
        try{
            bytes=await Task.Run(()=>{
                using(var file=File.OpenRead(path)){
                    if(file.Length>25*1024*1024)throw new InvalidDataException("Choose a picture up to 25 MB.");
                    using(var reader=new BinaryReader(file))return Jpeg(reader.ReadBytes((int)file.Length),true);
                }
            });
        }catch(InvalidDataException){throw;}
        catch(Exception){throw new IOException("Couldn’t read that image. Try another JPEG or PNG.");}
        if(request!=localRequest)throw new OperationCanceledException();
        pendingImage=bytes;
        using(var hash=System.Security.Cryptography.SHA256.Create())
            pendingKey=BitConverter.ToString(hash.ComputeHash(bytes)).Replace("-","");
        return new {key=pendingKey,src="data:image/jpeg;base64,"+Convert.ToBase64String(bytes)};
    }
    public string SaveLocal(string key){
        if(pendingImage==null || key!=pendingKey)throw new InvalidOperationException("Choose the picture again.");
        string path=Store(Path.Combine(directory,"local-"+pendingKey+".jpg"),pendingImage);
        pendingImage=null;
        return path;
    }
    async Task<byte[]> Picture(int id,string size){
        var bytes=await Get(images+"/b/id/"+id+"-"+size+".jpg?default=false");
        return await Task.Run(()=>Jpeg(bytes));
    }

    public async Task<object> Call(string op,Map args){
        if(op=="coverSearch"){
            try{return await Search(Sources.S(args,"title"),Sources.S(args,"author"));}
            catch(InvalidOperationException){throw;}
            catch(Exception){throw new IOException("Could not search Open Library. Check your connection and try again.");}
        }
        int id;
        if(!Int32.TryParse(Sources.S(args,"coverId"),out id) || !matches.Contains(id))
            throw new ArgumentException("Search again to choose a cover.");
        byte[] bytes;
        if(op=="coverPreview"){
            if(!previews.TryGetValue(id,out bytes)){
                bytes=await Picture(id,"M");
                if(matches.Contains(id))previews[id]=bytes;
            }
            return "data:image/jpeg;base64,"+Convert.ToBase64String(bytes);
        }
        if(op!="coverSave" || !previews.TryGetValue(id,out bytes))throw new ArgumentException("Choose an available cover.");
        string file=Path.Combine(directory,"openlibrary-"+id+".jpg");
        if(!File.Exists(file)){
            try{bytes=await Picture(id,"L");}
            catch(Exception){ /* Use the preview when the larger edition is unavailable. */ }
        }
        return Store(file,bytes);
    }
    public string CachedAbs(string hash){
        if(!Regex.IsMatch(hash,@"\A[0-9a-f]{64}\z"))return null;
        string file=Path.Combine(directory,"abs-"+hash+".jpg");
        return File.Exists(file)?new Uri(file).AbsoluteUri:null;
    }
    // Content-addressed files keep old snapshots valid and invalidate WebView's
    // image cache when the server replaces the artwork for the same book ID.
    public string StoreAbs(byte[] bytes,out string hash){
        using(var sha=System.Security.Cryptography.SHA256.Create())
            hash=BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-","").ToLowerInvariant();
        return CachedAbs(hash)??Store(Path.Combine(directory,"abs-"+hash+".jpg"),Jpeg(bytes));
    }
    string Store(string file,byte[] bytes){
        if(!File.Exists(file)){
            Directory.CreateDirectory(directory);
            string temp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
            try{
                File.WriteAllBytes(temp,bytes);
                try{File.Move(temp,file);}
                catch(IOException){if(!File.Exists(file))throw;}
            }finally{if(File.Exists(temp))File.Delete(temp);}
        }
        return new Uri(file).AbsoluteUri;
    }
}

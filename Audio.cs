using System;
using System.IO;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;
using System.Security.Cryptography;
using System.Threading;

static class Audio {
    static readonly string[] formats = { ".mp3",".m4a",".m4b",".flac",".wav",".ogg",".opus",".oga",".mp4",".aac" };
    public class Tags { public string title, album, artist, album_artist, track, disc, composer; }
    public class Chapter { public string start_time; public Tags tags; }
    public class Format { public string duration; public Dictionary<string,string> tags; }
    public class StreamInfo { public string codec_type; public int index; public Dictionary<string,int> disposition; }
    public class AudioInfo { public Format format; public Chapter[] chapters; public StreamInfo[] streams; }

    static string Tool(string name) {
        string local = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, name+".exe");
        if (File.Exists(local)) return local;
        var parts = (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';').ToList();
        var winget = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Microsoft","WinGet","Packages");
        if (Directory.Exists(winget))
            foreach (var dir in Directory.GetDirectories(winget,"Gyan.FFmpeg_*"))
                parts.AddRange(Directory.GetDirectories(dir,"ffmpeg-*").Select(x=>Path.Combine(x,"bin")));
        foreach(string dir in parts) {
            string path = Path.Combine(dir.Trim().Trim('"'),name+".exe");
            if (Path.IsPathRooted(path) && File.Exists(path)) return path;
        }
        return null;
    }
    static string Run(string exe,string args) {
        var setup = new ProcessStartInfo(exe,args) {
            UseShellExecute=false, RedirectStandardOutput=true, CreateNoWindow=true, StandardOutputEncoding=Encoding.UTF8
        };
        using (var process = Process.Start(setup)) {
            var output = process.StandardOutput.ReadToEndAsync();
            if (!process.WaitForExit(30000)) {
                process.Kill();
                throw new TimeoutException();
            }
            if (process.ExitCode!=0) throw new InvalidDataException();
            return output.Result;
        }
    }

    static double Seconds(string value) {
        double n;
        return double.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture,out n) && n>0 && !double.IsInfinity(n) ? n : 0;
    }

    static string UriOf(string path) { return path == null ? null : new Uri(path).AbsoluteUri; }

    // Ten-minute tiles let a listener open a book hours in without first decoding
    // the preceding chapters. Store 20 level readings per second, never PCM.
    const int TileSeconds=600, FramesPerSecond=20, SampleRate=4000;
    static int cachedTiles;
    public static string CheckAudio(string source,CancellationToken cancel) {
        Uri uri;
        if(!Uri.TryCreate(source,UriKind.Absolute,out uri)||!uri.IsFile||uri.IsUnc||uri.Host.Length!=0)return "skipped";
        var path=uri.LocalPath;
        if(path.Length<4||path[1]!=':'||path[2]!='\\'||path.Any(Char.IsControl)||path.Contains("\"")||
           path.IndexOf(':',2)>=0||!formats.Contains(Path.GetExtension(path),StringComparer.OrdinalIgnoreCase))return "skipped";
        var drive=new DriveInfo(path.Substring(0,1));
        if(drive.DriveType!=DriveType.Fixed&&drive.DriveType!=DriveType.Removable)return "skipped";
        if(!File.Exists(path))return "missing";
        var exe=Tool("ffmpeg");
        if(String.IsNullOrEmpty(exe))return "unavailable";
        if(cancel.IsCancellationRequested)return "cancelled";
        // Decode to a null output. No metadata, book or cache writes.
        var options="-nostdin -v error -xerror -threads 1 -protocol_whitelist file -i \""+path+"\" -map 0:a:0 -f null -";
        using(var child=Process.Start(new ProcessStartInfo(exe,options){UseShellExecute=false,CreateNoWindow=true})){
            var elapsed=Stopwatch.StartNew();
            while(!child.WaitForExit(250)){
                if(!cancel.IsCancellationRequested&&elapsed.Elapsed.TotalMinutes<30)continue;
                try{child.Kill();}catch(InvalidOperationException){}
                return cancel.IsCancellationRequested?"cancelled":"timeout";
            }
            return child.ExitCode==0?"ok":"decode";
        }
    }

    public static string Waveform(string source,int tile,string folder,CancellationToken cancel) {
        Uri uri;
        if(tile<0||tile>100000||!Uri.TryCreate(source,UriKind.Absolute,out uri)||!uri.IsFile||uri.IsUnc||
           !String.IsNullOrEmpty(uri.Host)||!formats.Contains(Path.GetExtension(uri.LocalPath),StringComparer.OrdinalIgnoreCase))
            return null;
        var file=new FileInfo(uri.LocalPath);
        if(!file.Exists||file.FullName.Contains("\""))return null;
        string stamp=file.FullName+"|"+file.Length+"|"+file.LastWriteTimeUtc.Ticks+"|"+tile;
        string path;
        using(var hash=SHA256.Create())
            path=Path.Combine(folder,BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(stamp))).Replace("-","")+".levels");
        cancel.ThrowIfCancellationRequested();
        var cached=new FileInfo(path);
        if(cached.Exists&&cached.Length>0&&cached.Length<=TileSeconds*FramesPerSecond)
            return Convert.ToBase64String(File.ReadAllBytes(path));
        var exe=Tool("ffmpeg");
        if(exe==null)return null;
        const int samples=SampleRate/FramesPerSecond;
        var levels=new List<byte>(TileSeconds*FramesPerSecond);
        string args="-nostdin -v error -threads 1 -filter_threads 1 -protocol_whitelist file -ss "+
            (tile*TileSeconds)+" -i \""+file.FullName+"\" -t "+TileSeconds+
            " -map 0:a:0 -vn -sn -dn -ac 1 -ar "+SampleRate+" -f s16le pipe:1";
        using(var limit=CancellationTokenSource.CreateLinkedTokenSource(cancel))
        using(var process=Process.Start(new ProcessStartInfo(exe,args){
            UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true
        })){
            limit.CancelAfter(60000);
            using(limit.Token.Register(()=>{try{if(!process.HasExited)process.Kill();}catch{}})){
                try{process.PriorityClass=ProcessPriorityClass.BelowNormal;}catch{}
                var buffer=new byte[16384];
                int count=0,low=-1,read;
                long energy=0;
                var stream=process.StandardOutput.BaseStream;
                while((read=stream.Read(buffer,0,buffer.Length))>0){
                    limit.Token.ThrowIfCancellationRequested();
                    for(int i=0;i<read;i++){
                        if(low<0){low=buffer[i];continue;}
                        int value=(short)(low|(buffer[i]<<8));low=-1;
                        energy+=(long)value*value;
                        if(++count==samples){
                            levels.Add((byte)Math.Min(255,Math.Round(Math.Sqrt(energy/(double)count)/128)));
                            energy=0;count=0;
                        }
                    }
                }
                process.WaitForExit();
                limit.Token.ThrowIfCancellationRequested();
                if(process.ExitCode!=0)return null;
                if(count>0&&levels.Count<TileSeconds*FramesPerSecond)
                    levels.Add((byte)Math.Min(255,Math.Round(Math.Sqrt(energy/(double)count)/128)));
            }
        }
        if(levels.Count==0)return null;
        var result=levels.ToArray();
        try{
            Directory.CreateDirectory(folder);
            if(Interlocked.Increment(ref cachedTiles)%128==1){
                long used=0;
                foreach(var entry in new DirectoryInfo(folder).GetFiles("*.levels").OrderByDescending(x=>x.LastWriteTimeUtc)){
                    used+=entry.Length;
                    if(used>32*1024*1024)entry.Delete();
                }
            }
            File.WriteAllBytes(path,result);
        }catch(IOException){}catch(UnauthorizedAccessException){}
        return Convert.ToBase64String(result);
    }

    static string Cover(FileInfo file,AudioInfo audio,string cache,string ffmpeg) {
        foreach (string stem in new[]{ Path.GetFileNameWithoutExtension(file.Name),"cover","folder","front" })
            foreach (string ext in new[]{".jpg",".jpeg",".png",".webp"}) {
                string image = Path.Combine(file.DirectoryName,stem+ext);
                if (File.Exists(image)) return image;
            }
        var art = audio.streams.FirstOrDefault(s=>s.codec_type=="video" && s.disposition!=null &&
            s.disposition.ContainsKey("attached_pic") && s.disposition["attached_pic"]==1);
        if (art==null || ffmpeg==null) return null;
        using (var hash = SHA256.Create()) {
            var bytes = hash.ComputeHash(Encoding.UTF8.GetBytes(file.FullName+file.LastWriteTimeUtc.Ticks));
            var path = Path.Combine(cache,BitConverter.ToString(bytes).Replace("-","")+".jpg");
            if (!File.Exists(path)) {
                Directory.CreateDirectory(cache);
                Run(ffmpeg,"-nostdin -v error -protocol_whitelist file -i \""+file.FullName+
                    "\" -map 0:"+art.index+" -frames:v 1 -vf scale=600:600:force_original_aspect_ratio=decrease -y \""+path+"\"");
            }
            return path;
        }
    }

    static object Inspect(string path,string probe,string ffmpeg,string cache) {
        var file = new FileInfo(path);
        var arg = "-v error -protocol_whitelist file -show_entries format=duration:format_tags=title,artist,album,album_artist,composer,track,disc,series,series_index,series-part,seriesnumber,series_sequence,show,episode_sort:chapter=start_time:chapter_tags=title:stream=index,codec_type:stream_disposition=attached_pic -of json \""+file.FullName+"\"";
        var audio = new JavaScriptSerializer().Deserialize<AudioInfo>(Run(probe,arg));
        if (!audio.streams.Any(s=>s.codec_type=="audio") || Seconds(audio.format.duration)==0)
            throw new InvalidDataException();
        string cover = null;
        try { cover = Cover(file,audio,cache,ffmpeg); } catch { /* Artwork is optional. */ }
        var tags = new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        if(audio.format.tags!=null)foreach(var pair in audio.format.tags)tags[pair.Key]=pair.Value;
        Func<string,string> tag = key => tags.ContainsKey(key) ? tags[key] : null;
        return new {
            src=UriOf(file.FullName), name=Path.GetFileNameWithoutExtension(path), ext=file.Extension.ToLowerInvariant(),
            dir=file.DirectoryName, folder=file.Directory.Name, cover=UriOf(cover),
            title=tag("title"), album=tag("album"), author=tag("album_artist") ?? tag("artist") ?? tag("composer"),
            narrator=tag("narrator") ?? tag("narrated_by") ?? tag("narrated by") ?? tag("reader"),
            series=tag("series") ?? tag("show"), volume=tag("series_index") ?? tag("series-part") ?? tag("seriesnumber") ?? tag("series_sequence") ?? tag("episode_sort"),
            track=tag("track"), disc=tag("disc"), seconds=Seconds(audio.format.duration),
            chapters=(audio.chapters ?? new Chapter[0]).Select(c=>new { start=Seconds(c.start_time), title=c.tags==null?null:c.tags.title })
        };
    }

    public static object Local(string path,string cache) {
        return Inspect(path,Tool("ffprobe"),Tool("ffmpeg"),cache);
    }

    public static object Scan(string[] paths,string cache,IProgress<int[]> progress,HashSet<string> known=null) {
        var files = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var visited = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var failed = new List<string>();
        var queue = new Queue<string>(paths);
        while(queue.Count>0) {
            string item = queue.Dequeue();
            try {
                if (Directory.Exists(item)) {
                    if(!visited.Add(item))continue;
                    foreach(string entry in Directory.EnumerateFileSystemEntries(item))
                        if ((File.GetAttributes(entry) & (FileAttributes.Directory|FileAttributes.ReparsePoint)) !=
                            (FileAttributes.Directory|FileAttributes.ReparsePoint)) queue.Enqueue(entry);
                } else if (!File.Exists(item))failed.Add(Path.GetFileName(item));
                else if (formats.Contains(Path.GetExtension(item).ToLowerInvariant()) &&
                    (known==null||!known.Contains(UriOf(item))))files.Add(item);
            } catch { failed.Add(Path.GetFileName(item)); }
        }
        string probe=Tool("ffprobe"), ffmpeg=Tool("ffmpeg");
        if (probe==null) throw new FileNotFoundException("FFprobe is missing. Install FFmpeg, then reopen Bookrest.");
        var tracks = new List<object>();
        int done=0;
        foreach(string path in files) {
            if(progress!=null)progress.Report(new[]{done++,files.Count});
            try { tracks.Add(Inspect(path,probe,ffmpeg,cache)); }
            catch { failed.Add(Path.GetFileName(path)); }
        }
        return new { tracks, failed };
    }
}

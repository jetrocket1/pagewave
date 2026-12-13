using System;
using System.IO;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;
using System.Security.Cryptography;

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

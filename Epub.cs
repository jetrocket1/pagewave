using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Xml;
using System.Xml.Linq;
using System.Web;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Web.Script.Serialization;

static class Epub {
    static string Attr(XElement el,string key) { return el==null ? null : (string)el.Attribute(key); }
    static string Resolve(string from,string name) {
        if (String.IsNullOrWhiteSpace(name)) return "";
        var uri=new Uri(new Uri("https://epub.invalid/"+from),name);
        return uri.Host=="epub.invalid" ? Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')) : "";
    }
    static XDocument Read(ZipArchive zip,string name,ref long budget) {
        var entry=zip.GetEntry(name)??zip.GetEntry(name.Replace('/','\\'));
        if(entry==null || entry.Length>12*1024*1024 || (budget-=entry.Length)<0)
            throw new InvalidDataException("Missing or oversized EPUB section.");
        // Bound actual output too, including repeated spine references.
        var bytes=new byte[(int)entry.Length];
        using(var source=entry.Open()){
            for(int offset=0;offset<bytes.Length;){
                int n=source.Read(bytes,offset,bytes.Length-offset);
                if(n==0)throw new InvalidDataException("Incomplete EPUB section.");
                offset+=n;
            }
            if(source.ReadByte()!=-1)throw new InvalidDataException("Oversized EPUB section.");
        }
        using(var input=new StreamReader(new MemoryStream(bytes),Encoding.UTF8,true)) {
            var raw=Regex.Replace(input.ReadToEnd(),@"&[a-zA-Z][a-zA-Z0-9]+;",m=>{
                string v=HttpUtility.HtmlDecode(m.Value);
                return v.Length==1 ? "&#"+(int)v[0]+";" : m.Value;
            });
            using (var reader=XmlReader.Create(new StringReader(raw),new XmlReaderSettings{
                DtdProcessing=DtdProcessing.Ignore, XmlResolver=null, MaxCharactersInDocument=16000000
            }))return XDocument.Load(reader);
        }
    }
    static string Clean(string s){return Regex.Replace(s,@"\s+"," ").Trim();}
    static readonly string[] blockNames={"h1","h2","h3","h4","h5","h6","p","li","blockquote","pre","div","figcaption","td","section","article","body"};
    static readonly string[] ignore={"script","style","noscript","iframe","object","svg","audio","video","nav","template"};
    public static string Parse(string path,string data) {
        var sections=new List<object>();
        int characters=0,spine=0;
        long budget=128L*1024*1024;
        using(var zip=ZipFile.OpenRead(path)) {
            if(zip.Entries.Count>20000 || zip.Entries.Sum(x=>x.Length)>512L*1024*1024)
                throw new InvalidDataException("This EPUB is too large.");
            var container=Read(zip,"META-INF/container.xml",ref budget);
            var opf=Attr(container.Descendants().First(x=>x.Name.LocalName=="rootfile"),"full-path");
            var package=Read(zip,opf,ref budget);
            var manifest=package.Descendants().Where(x=>x.Name.LocalName=="item"&&Attr(x,"id")!=null)
                .ToDictionary(x=>Attr(x,"id"),x=>Resolve(opf,Attr(x,"href")));
            foreach(var item in package.Descendants().Where(x=>x.Name.LocalName=="itemref")) {
                if(++spine>20000)throw new InvalidDataException("Too many EPUB sections.");
                string file;
                if(!manifest.TryGetValue(Attr(item,"idref")??"",out file))continue;
                if(file.EndsWith(".svg",StringComparison.OrdinalIgnoreCase)) continue;
                var doc=Read(zip,file,ref budget);
                var body=doc.Descendants().FirstOrDefault(x=>x.Name.LocalName=="body");
                if(body==null)continue;
                body.Descendants().Where(x=>ignore.Contains(x.Name.LocalName.ToLowerInvariant())).ToList().ForEach(x=>x.Remove());
                foreach(var br in body.Descendants().Where(x=>x.Name.LocalName=="br").ToArray())br.ReplaceWith(new XText(" "));
                var blocks=new List<object>();
                string title=null;
                foreach(var group in body.DescendantNodes().OfType<XText>()
                    .GroupBy(n=>n.Ancestors().First(x=>blockNames.Contains(x.Name.LocalName)))) {
                    string text=Clean(string.Concat(group.Select(n=>n.Value)));
                    if(text.Length==0)continue;
                    characters+=text.Length;
                    if(characters>12000000)throw new InvalidDataException("This book exceeds the reader's text limit.");
                    bool heading=group.Key.Name.LocalName.StartsWith("h");
                    if(heading&&title==null)title=text;
                    blocks.Add(new {text,heading});
                }
                if(blocks.Count==0)continue;
                if(String.IsNullOrEmpty(title)){
                    var el=doc.Descendants().FirstOrDefault(x=>x.Name.LocalName=="title");
                    title=el==null?"":Clean(el.Value);
                    if(title=="") title="Section "+(sections.Count+1);
                }
                sections.Add(new {title=title.Substring(0,Math.Min(120,title.Length)),blocks});
            }
        }
        if(sections.Count==0)throw new InvalidDataException("No readable text found. Choose an unencrypted text EPUB.");
        string id=Guid.NewGuid().ToString("N");
        string root=Path.Combine(data,"Reader");
        Directory.CreateDirectory(root);
        File.WriteAllText(Path.Combine(root,id+".json"),new JavaScriptSerializer { MaxJsonLength=int.MaxValue }.Serialize(sections));
        return id;
    }
    public static string Load(string id,string data) {
        if(!Regex.IsMatch(id??"",@"^[a-f0-9]{32}$"))throw new InvalidDataException("Unknown reader file.");
        return File.ReadAllText(Path.Combine(data,"Reader",id+".json"));
    }
}

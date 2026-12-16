package app.pagewave.tv;

import java.io.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.*;
import javax.xml.parsers.SAXParserFactory;
import org.xml.sax.*;
import org.xml.sax.helpers.DefaultHandler;

// Read only the package and spine. Never unpack paths or render active HTML.
final class Epub {
    static final int MAX_FILE=48*1024*1024;
    final List<Section> sections=new ArrayList<>();
    int length;
    private int remaining=24*1024*1024;
    static final class Section {
        final String title,text;
        final int start;
        Section(String title,String text,int start){this.title=title;this.text=text;this.start=start;}
    }
    int section(int pos){
        int i=0;
        while(i+1<sections.size()&&sections.get(i+1).start<=pos)i++;
        return i;
    }
    // Follow media time, including seeks and speed changes. Never run a second clock.
    int passage(long time,long duration,long[] chapters){
        long start=0,end=duration;
        int offset=0,span=length;
        if(chapters.length==sections.size()&&chapters.length>0){
            int i=Connect.Book.at(chapters,time);
            Section s=sections.get(i);
            offset=s.start;span=s.text.length();
            start=chapters[i];end=i+1==chapters.length?duration:chapters[i+1];
        }
        return offset+(int)Math.min(span-1,Math.max(0,(time-start)*(double)span/Math.max(1,end-start)));
    }
    int fraction(int at){return (int)Math.round(at*1000000d/length);}
    int position(int fraction){return Math.max(0,Math.min(length-1,(int)Math.round(fraction*(double)length/1000000d)));}
    private static final class Handler extends DefaultHandler {
        final Map<String,String> items=new HashMap<>();
        final List<String> spine=new ArrayList<>();
        final StringBuilder text=new StringBuilder();
        String opf,title;
        int body,skip,depth,heading=-1;
        public InputSource resolveEntity(String publicId,String systemId)throws SAXException{
            throw new SAXException("External reference");
        }
        public void startElement(String ns,String name,String q,Attributes a)throws SAXException{
            if(++depth>128)throw new SAXException("Deep XML");
            if(name.equals("rootfile")&&opf==null)opf=a.getValue("full-path");
            if(name.equals("item")&&a.getValue("id")!=null)items.put(a.getValue("id"),a.getValue("href"));
            if(name.equals("itemref"))spine.add(a.getValue("idref"));
            if(items.size()>20000||spine.size()>4096)throw new SAXException("Large package");
            if(name.equals("body"))body=depth;
            if(body==0||skip!=0)return;
            switch(name){
                case "script":case "style":case "svg":case "iframe":case "noscript":case "audio":case "video":
                    skip=depth;return;
                case "br":case "p":case "div":case "li":case "blockquote":case "section":boundary();break;
                case "h1":case "h2":case "h3":case "h4":case "h5":case "h6":
                    boundary();heading=text.length();break;
            }
        }
        public void characters(char[] chars,int start,int n){
            if(body==0||skip!=0)return;
            for(int i=start;i<start+n;i++){
                char c=chars[i];
                if(Character.isWhitespace(c)||c=='\u00a0'){
                    if(text.length()>0&&text.charAt(text.length()-1)>' ')text.append(' ');
                }else text.append(c);
            }
        }
        void boundary(){
            int n=text.length();
            if(n>0&&text.charAt(n-1)==' ')text.setLength(--n);
            if(n>0&&text.charAt(n-1)!='\n')text.append('\n');
        }
        public void endElement(String ns,String name,String q){
            if(body!=0&&skip==0){
                if(heading>=0&&name.length()==2&&name.startsWith("h")){
                    if(title==null&&heading<text.length())title=text.substring(heading,Math.min(text.length(),heading+100)).trim();
                    heading=-1;boundary();
                }
                switch(name){case "p":case "div":case "li":case "blockquote":case "section":boundary();}
            }
            if(depth==skip)skip=0;
            if(depth==body)body=0;
            depth--;
        }
    }
    private Handler read(ZipFile zip,String path)throws Exception{
        ZipEntry entry=zip.getEntry(path);
        if(entry==null)entry=zip.getEntry(path.replace('/','\\'));
        if(entry==null||entry.getSize()>4*1024*1024)throw new IOException("Missing or large section");
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        try(InputStream in=zip.getInputStream(entry)){
            byte[] chunk=new byte[8192];int n;
            while((n=in.read(chunk))!=-1){
                if((remaining-=n)<0||bytes.size()+n>4*1024*1024)throw new IOException("Text exceeds limit");
                bytes.write(chunk,0,n);
            }
        }
        String xml=new String(bytes.toByteArray(),StandardCharsets.UTF_8);
        if(xml.startsWith("\ufeff"))xml=xml.substring(1);
        xml=xml.replaceFirst("<!DOCTYPE[^\\[>]*>","");
        if(xml.contains("<!DOCTYPE")||xml.contains("<!ENTITY"))throw new IOException("Unsafe XML");
        xml=xml.replace("&nbsp;"," ").replace("&mdash;","—").replace("&ndash;","–")
            .replace("&rsquo;","’").replace("&lsquo;","‘").replace("&ldquo;","“").replace("&rdquo;","”")
            .replace("&hellip;","…").replace("&copy;","©");
        Handler h=new Handler();
        SAXParserFactory factory=SAXParserFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.newSAXParser().parse(new InputSource(new StringReader(xml)),h);
        return h;
    }
    Epub(File file)throws Exception{
        if(file.length()>MAX_FILE)throw new IOException("Large EPUB");
        try(ZipFile zip=new ZipFile(file)){
            if(zip.size()>20000)throw new IOException("Large archive");
            String opf=read(zip,"META-INF/container.xml").opf;
            Handler pack=read(zip,opf);
            URI base=new URI(null,null,"/"+opf,null);
            for(String id:pack.spine){
                String href=pack.items.get(id);
                if(href==null)continue;
                URI link=base.resolve(href.replace(" ","%20")).normalize();
                if(link.isAbsolute()||link.getAuthority()!=null||!link.getPath().startsWith("/")||link.getPath().contains("/../"))
                    throw new IOException("Bad spine reference");
                String path=link.getPath().substring(1);
                if(path.toLowerCase(Locale.ROOT).endsWith(".svg"))continue;
                Handler h=read(zip,path);
                String text=h.text.toString().trim();
                if(text.isEmpty())continue;
                if(length+text.length()>6000000)throw new IOException("Large book");
                String title=h.title==null||h.title.isEmpty()?"Section "+(sections.size()+1):h.title;
                sections.add(new Section(title,text,length));
                length+=text.length();
            }
        }
        if(length==0)throw new IOException("Empty EPUB");
    }
}

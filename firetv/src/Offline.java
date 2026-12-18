package app.pagewave.tv;

import java.util.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

// Device-private, complete downloads only. Metadata contains no URLs, sessions
// or passwords. A directory rename makes a multi-file book visible atomically.
final class Offline extends Connect {
    private final File root;
    interface Progress {boolean more(long bytes);}
    interface Encoder {String encode(byte[] bytes);}
    private final Encoder encoder;
    Offline(File root,Encoder encoder){super("");this.root=root;this.encoder=encoder;root.mkdirs();}
    void cleanup(){
        File[] entries=root.listFiles();
        if(entries!=null)for(File f:entries)if(f.getName().matches("[a-f0-9-]{36}[.]partial"))
            try{discard(f);}catch(IOException ignored){}
    }
    private File dir(String id){
        if(!id.matches("[a-f0-9-]{36}"))throw new IllegalArgumentException();
        return new File(root,id);
    }
    static byte[] read(File f)throws IOException{
        if(f.length()>12000000)throw new IOException("Too large");
        byte[] data=new byte[(int)f.length()];
        try(DataInputStream in=new DataInputStream(new FileInputStream(f))){in.readFully(data);}
        return data;
    }
    private static void write(File dir,JSONObject row)throws IOException{
        File file=new File(dir,"meta.tmp");
        try(FileOutputStream os=new FileOutputStream(file)){
            os.write(row.toString().getBytes(StandardCharsets.UTF_8));os.getFD().sync();
        }
        File destination=new File(dir,"meta.json");
        // Android replaces the old file atomically with rename. Windows Java
        // refuses to replace it, so use NIO there (unavailable on API 25).
        if(File.separatorChar=='\\')Windows.replace(file,destination);
        else if(!file.renameTo(destination))throw new IOException("Cannot save download");
    }
    private static final class Windows {
        static void replace(File src,File dst)throws IOException{
            java.nio.file.Files.move(src.toPath(),dst.toPath(),java.nio.file.StandardCopyOption.ATOMIC_MOVE,
                java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        }
    }
    boolean has(String id){return new File(dir(id),"meta.json").isFile();}
    File audio(Book b,int part){return new File(dir(b.id),part+".audio");}
    File ebook(Book b){return new File(dir(b.id),"primary.epub");}
    long size(Book b){
        File[] files=dir(b.id).listFiles();long bytes=0;
        if(files!=null)for(File f:files)bytes+=f.length();
        return bytes;
    }
    private static void discard(File folder)throws IOException{
        File[] files=folder.listFiles();
        if(files!=null)for(File f:files)if(f.isFile()&&!f.delete())throw new IOException("Remove failed");
        if(folder.exists()&&!folder.delete())throw new IOException("Cannot remove book");
    }
    void remove(Book b)throws IOException{discard(dir(b.id));}
    void download(Connect c,Book b,Progress progress)throws Exception{
        if(has(b.id))return;
        File tmp=new File(root,b.id+".partial");
        discard(tmp);
        if(!tmp.mkdir())throw new IOException("No storage");
        try{
            long total=0;
            int maximum=c instanceof Provider?1048576:65536;
            byte[] buf=new byte[maximum];
            for(int i=0;i<b.tracks.length;i++){
                String url=c.asset("audio/"+b.id+"/"+i);
                long pos=0,length=-1;
                int retries=0,block=maximum;
                try(OutputStream out=new BufferedOutputStream(new FileOutputStream(new File(tmp,i+".audio")))){
                    while(pos!=length){
                        if(!progress.more(total))throw new InterruptedException();
                        HttpURLConnection conn=c.connection(url);
                        conn.setConnectTimeout(6000);conn.setReadTimeout(12000);
                        conn.setRequestProperty("Accept-Encoding","identity");
                        conn.setRequestProperty("Range","bytes="+pos+"-"+(pos+block-1));
                        try{
                            if(conn.getResponseCode()!=206)throw new IOException("Server must support ranges");
                            String range=conn.getHeaderField("Content-Range");
                            if(range==null||!range.startsWith("bytes "+pos+"-"))throw new IOException("Unexpected range");
                            long size=Long.parseLong(range.substring(range.lastIndexOf('/')+1));
                            if(size<=pos||length>=0&&size!=length)throw new IOException("Track changed");
                            length=size;
                            int count=(int)Math.min(block,length-pos);
                            if(!range.equals("bytes "+pos+"-"+(pos+count-1)+"/"+size))throw new IOException("Invalid response");
                            if(root.getUsableSpace()<count+16*1024*1024)throw new IOException("Storage full");
                            try(DataInputStream in=new DataInputStream(conn.getInputStream())){in.readFully(buf,0,count);}
                            if(!(c instanceof Provider)){
                                java.security.MessageDigest digest=java.security.MessageDigest.getInstance("SHA-256");
                                digest.update(buf,0,count);
                                if(!encoder.encode(digest.digest()).equals(conn.getHeaderField("X-Pagewave-Hash")))throw new ProtocolException();
                            }
                            out.write(buf,0,count);pos+=count;total+=count;retries=0;
                            block=Math.min(maximum,block*2);
                        }catch(EOFException|ProtocolException|SocketException|SocketTimeoutException e){
                            block=Math.max(8192,block/2);
                            if(++retries>=5)throw e;
                        }finally{conn.disconnect();}
                    }
                }
            }
            JSONObject meta=new JSONObject(b.source.toString()).put("pos",b.pos).put("done",b.done)
                    .put("lastSynced",b.pos).put("lastDone",b.done).put("direct",c instanceof Provider);
            if(c instanceof Provider&&b.source.optBoolean("hasEpub")){
                File file=new File(tmp,"primary.epub");
                try{
                    ((Provider)c).downloadEpub(b,file);
                    new Epub(file);
                }catch(Exception bad){
                    file.delete();meta.remove("epub");meta.put("hasEpub",false);
                }
            }
            meta.remove("marks");meta.remove("rating");
            if(b.cover)try{writeCover(tmp,c.cover(b));}
            catch(IOException ex){meta.put("cover",false);}
            if(!progress.more(total))throw new InterruptedException();
            write(tmp,meta);
            if(!tmp.renameTo(dir(b.id)))throw new IOException("Cannot finish download");
        }finally{if(tmp.exists())discard(tmp);}
    }
    private Book readBook(File folder)throws IOException,JSONException{
        JSONObject row=new JSONObject(new String(read(new File(folder,"meta.json")),StandardCharsets.UTF_8));
        row.put("cover",new File(folder,"cover").length()>0);
        Book book=new Book(row);
        if(!book.id.equals(folder.getName()))throw new IOException("Download ID mismatch");
        return book;
    }
    @Override List<Book> books(){
        List<Book> list=new ArrayList<>();
        File[] entries=root.listFiles();
        if(entries!=null)for(File d:entries)if(d.isDirectory()&&d.getName().matches("[a-f0-9-]{36}")){
                try{list.add(readBook(d));}catch(Exception ignored){}
        }
        Collections.sort(list,(a,b)->Long.compare(b.played,a.played));return list;
    }
    @Override byte[] cover(Book b)throws IOException{return read(new File(dir(b.id),"cover"));}
    // Replace only the artwork, without rewriting progress or re-downloading tracks.
    void refreshCover(Book b,byte[] bytes)throws IOException{
        if(has(b.id))writeCover(dir(b.id),bytes);
    }
    private static void writeCover(File folder,byte[] bytes)throws IOException{
        if(bytes.length==0||bytes.length>12000000)throw new IOException("Invalid cover size");
        File target=new File(folder,"cover");
        if(target.length()==bytes.length&&Arrays.equals(read(target),bytes))return;
        File temp=File.createTempFile("cover-",".tmp",folder);
        try{
            try(FileOutputStream out=new FileOutputStream(temp)){out.write(bytes);}
            if(File.separatorChar=='\\')Windows.replace(temp,target);
            else if(!temp.renameTo(target))throw new IOException("Cannot save cover");
        }finally{temp.delete();}
    }
    @Override String post(String path,String body){return "{}";}
    @Override void save(Book b,long position,boolean done)throws IOException{
        try{
            b.source.put("pos",position).put("done",done).put("played",System.currentTimeMillis()).put("changed",true);
            write(dir(b.id),b.source);b.pos=position;b.done=done;
        }catch(JSONException e){throw new IOException(e);}
    }
    int reconcile(Connect online,List<Book> shared){
        return reconcile(online,shared,books());
    }
    int reconcile(Connect online,List<Book> shared,List<Book> copies){
        Provider abs=online instanceof Provider&&!((Provider)online).jelly?(Provider)online:null;
        Map<String,Book> map=new HashMap<>();
        for(Book b:shared)map.put(b.id,b);
        int conflicts=0;
        for(Book local:copies){
            Book remote=map.get(local.id);
            if(remote==null||local.source.optBoolean("direct")!=(online instanceof Provider))continue;
            if(abs!=null&&abs.choices.containsKey(remote.id))continue;
            try{
                boolean differs=remote.pos!=local.pos||remote.done!=local.done;
                if(local.source.optBoolean("changed")&&differs){
                    if(remote.pos!=local.source.optLong("lastSynced")||remote.done!=local.source.optBoolean("lastDone")){
                        if(abs!=null)abs.choices.put(remote.id,new Provider.Difference(remote,
                            new Provider.Spot(local.pos,local.done),new Provider.Spot(remote.pos,remote.done),true));
                        conflicts++;continue;
                    }
                    online.save(remote,local.pos,local.done);
                }
                if(differs||local.source.optBoolean("changed"))
                    write(dir(local.id),local.source.put("lastSynced",remote.pos).put("lastDone",remote.done).put("changed",false)
                          .put("pos",remote.pos).put("done",remote.done));
            }catch(Exception e){conflicts++;}
        }
        return conflicts;
    }
    void accept(Book b)throws Exception{
        if(!has(b.id))return;
        File folder=dir(b.id);
        Book copy=readBook(folder);
        write(folder,copy.source.put("lastSynced",b.pos).put("lastDone",b.done).put("changed",false)
            .put("pos",b.pos).put("done",b.done));
    }
}

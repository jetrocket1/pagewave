package app.pagewave.tv;
import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
public class ProviderTest {
    public static void main(String[] args)throws Exception{
        HttpServer server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/",e->{
            String p=e.getRequestURI().getPath();
            String auth=e.getRequestHeaders().getFirst("Authorization");
            String body=new String(e.getRequestBody().readAllBytes(),StandardCharsets.UTF_8);
            String data=null;
            if(p.equals("/login")&&body.contains("\"password\":\"sample\""))data="{user:{id:'1',accessToken:'abs-test'}}";
            if(p.equals("/Users/AuthenticateByName")&&body.contains("\"Pw\":\"sample\""))data="{User:{Id:'2'},AccessToken:'jelly-test'}";
            if("Bearer abs-test".equals(auth)){
                if(p.equals("/api/libraries"))data="{libraries:[{id:'lib'}]}";
                if(p.equals("/api/libraries/lib/items"))data="{results:[{id:'abc',media:{duration:30,metadata:{title:'Test'}}}]}";
                if(p.equals("/api/items/abc"))data="{media:{audioFiles:[{index:2,ino:123,duration:20},{index:1,ino:122,duration:10}]}}";
                if(p.equals("/api/items/abc/file/122"))data="audio";
                if(p.equals("/api/items/abc/file/123"))data="audio";
            }
            if(auth!=null&&auth.contains("Token=\"jelly-test\"")){
                if(p.equals("/UserViews"))data="{Items:[{Id:'lib',CollectionType:'books'}]}";
                if(p.equals("/Items"))data="{Items:[{Name:'Test',Id:'abc',RunTimeTicks:300000000}]}";
                if(p.equals("/Audio/abc/stream"))data="audio";
            }
            if(data==null)e.sendResponseHeaders(403,-1);
            else{
                byte[] bytes=data.getBytes(StandardCharsets.UTF_8);
                if(data.equals("audio"))e.getResponseHeaders().set("Content-Range","bytes 0-4/5");
                e.sendResponseHeaders(data.equals("audio")?206:200,bytes.length);e.getResponseBody().write(bytes);
            }
            e.close();
        });
        server.start();
        Map<String,String> places=new HashMap<>();
        try{
            for(boolean jelly:new boolean[]{true,false}){
                Provider c=new Provider(jelly,"http://127.0.0.1:"+server.getAddress().getPort(),true,"reader","sample","device",new Provider.Places(){
                    public String get(String k){return places.get(k);}
                    public void put(String k,String v){places.put(k,v);}
                });
                Connect.Book b=c.prepare(c.books().get(0));
                FireTest.check(b.pos==0&&b.duration==30000&&(jelly||b.tracks[1]==10000));
                HttpURLConnection conn=c.connection(c.asset("audio/"+b.id+"/0"));
                FireTest.check(conn.getResponseCode()==206);conn.disconnect();
                c.save(b,7300,false);
                FireTest.check(c.books().get(0).pos==7300);
                java.io.File folder=java.nio.file.Files.createTempDirectory("pagewave-provider").toFile();
                Offline shelf=new Offline(folder,Base64.getEncoder()::encodeToString);
                shelf.download(c,b,n->true);
                Connect.Book copy=shelf.books().get(0);
                FireTest.check(copy.pos==7300&&shelf.audio(copy,jelly?0:1).length()==5);
                FireTest.check(!copy.source.toString().contains("-test")&&!copy.source.toString().contains("127.0.0.1"));
                shelf.save(copy,14200,false);
                List<Connect.Book> online=c.books();
                FireTest.check(shelf.reconcile(c,online)==0&&c.prepare(online.get(0)).pos==14200);
                shelf.remove(copy);FireTest.check(folder.delete());
            }
            System.out.println("Direct provider tests passed");
        }finally{server.stop(0);}
    }
}

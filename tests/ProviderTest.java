package app.pagewave.tv;
import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import java.net.http.*;
import org.json.JSONObject;
public class ProviderTest {
    private static Provider client(boolean jelly,String url,Map<String,String> places,String bearer)throws Exception{
        return new Provider(jelly,url,true,"reader","sample","device",new Provider.Places(){
            public String get(String k){return places.get(k);}
            public void put(String k,String v){places.put(k,v);}
        }){
            // Desktop HttpURLConnection rejects PATCH. Use the JDK client for the test transport.
            @Override void patch(String path,JSONObject data)throws java.io.IOException{
                try{
                    HttpRequest req=HttpRequest.newBuilder(URI.create(base+path)).header("Authorization","Bearer "+bearer)
                        .method("PATCH",HttpRequest.BodyPublishers.ofString(data.toString())).build();
                    FireTest.check(HttpClient.newHttpClient().send(req,HttpResponse.BodyHandlers.discarding()).statusCode()==200);
                }catch(InterruptedException e){throw new java.io.IOException(e);}
            }
        };
    }
    public static void main(String[] args)throws Exception{
        FireTest.check("https://listen.example.org/pw/v1/".equals(Provider.pagewaveUrl("Listen.example.org/")));
        for(String invalid:new String[]{"http://listen.example.org","https://abc@listen.example.org","listen.example.org/path","listen.example.org#invite=123"}){
            try{Provider.pagewaveUrl(invalid);throw new AssertionError();}catch(java.io.IOException expected){}
        }
        if(args.length==2&&args[0].equals("friends")){
            String url="https://127.0.0.1:"+Integer.parseInt(args[1])+"/pw/v1/";
            Provider.Places storage=new Provider.Places(){
                final Map<String,String> items=new HashMap<>();
                public String get(String k){return items.get(k);}
                public void put(String k,String v){items.put(k,v);}
            };
            Provider first=new Provider(false,url,false,"alice","fixture","test",storage);
            FireTest.check(first.friends()&&first.books().size()==1);
            Connect.Book title=first.prepare(first.books().get(0));
            FireTest.check(title.title.equals("The Orchard")&&title.pos==65000);
            first.save(title,71000,false);
            FireTest.check(first.journey(first.companionScope(),new JSONObject().put("action","status")).has("enabled"));
            String[] saved={""};
            first.remember(value->saved[0]=value);
            Provider again=new Provider(saved[0],storage,value->{});
            FireTest.check(again.friends()&&again.prepare(again.books().get(0)).pos==71000);
            again.post("leave","");
            try{first.books();throw new AssertionError();}catch(Connect.Failure e){FireTest.check(e.status==401);}
            System.out.println("PASS native Pagewave HTTPS, scoped library, playback position, statistics, restore and logout");
            return;
        }
        if(args.length==1){
            String url="http://127.0.0.1:"+Integer.parseInt(args[0])+"/abs";
            Provider phone=client(false,url,new HashMap<>(),"test");
            Connect.Book first=phone.prepare(phone.books().get(0));
            FireTest.check(first.pos==13000&&phone.readingPlace(first)==210000);
            FireTest.check(phone.saveReading(first,210000,340000));
            phone.save(first,16000,false);
            Provider tv=client(false,url,new HashMap<>(),"test");
            Connect.Book second=tv.prepare(tv.books().get(0));
            FireTest.check(second.pos==16000&&tv.readingPlace(second)==340000);
            FireTest.check(tv.saveReading(second,340000,540000));
            tv.save(second,18000,false);
            Connect.Book resumed=phone.books().get(0);
            FireTest.check(resumed.pos==18000&&resumed.from.equals("Audiobookshelf"));
            FireTest.check(phone.books().get(0).from.equals("Audiobookshelf"));
            FireTest.check(!Connect.offer(resumed,resumed.played+8*86400000L));
            return;
        }
        HttpServer server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        JSONObject[] progress={null};
        var picture=new java.util.concurrent.atomic.AtomicReference<>("first-cover");
        byte[] sample=new byte[3*1024*1024+17];
        new Random(17).nextBytes(sample);
        var requests=new java.util.concurrent.atomic.AtomicInteger();
        var invalidBook=new java.util.concurrent.atomic.AtomicBoolean();
        server.createContext("/",e->{
            String p=e.getRequestURI().getPath();
            String auth=e.getRequestHeaders().getFirst("Authorization");
            String body=new String(e.getRequestBody().readAllBytes(),StandardCharsets.UTF_8);
            String data=null;
            if(p.equals("/response")){
                byte[] payload="abcdef".getBytes(StandardCharsets.UTF_8);
                e.sendResponseHeaders(200,"chunked".equals(e.getRequestURI().getQuery())?0:payload.length);
                e.getResponseBody().write(payload);e.close();return;
            }
            if(p.equals("/login")&&body.contains("\"password\":\"sample\""))data="{user:{id:'1',accessToken:'abs-test'}}";
            if(p.equals("/Users/AuthenticateByName")&&body.contains("\"Pw\":\"sample\""))data="{User:{Id:'2'},AccessToken:'jelly-test'}";
            if("Bearer abs-test".equals(auth)){
                if(p.equals("/api/items/abc/cover")&&"width=800&format=jpeg".equals(e.getRequestURI().getQuery()))data=picture.get();
                if(p.equals("/api/me"))data="{id:'1',mediaProgress:["+(progress[0]==null?"":progress[0])+"]}";
                if(p.equals("/api/me/progress/abc")){
                    if("PATCH".equals(e.getRequestMethod())){
                        JSONObject change=new JSONObject(body);
                        if(change.has("ebookProgress")){
                            if(change.length()!=1)throw new AssertionError("Reading changed audio");
                            progress[0].put("ebookProgress",change.getDouble("ebookProgress"));
                        }else if(change.has("finishedAt")){
                            FireTest.check(change.length()==1);
                            progress[0].put("finishedAt",change.getLong("finishedAt")).put("lastUpdate",progress[0].getLong("lastUpdate")+1);
                        }else progress[0]=change.put("lastUpdate",System.currentTimeMillis()).put("libraryItemId","abc");
                        data="{}";
                    }else if(progress[0]!=null)data=progress[0].toString();
                    else{e.sendResponseHeaders(404,-1);e.close();return;}
                }
                if(p.equals("/api/libraries"))data="{libraries:[{id:'lib'}]}";
                if(p.equals("/api/libraries/lib/items"))data="{results:[{id:'abc',media:{duration:30,ebookFileFormat:'epub',metadata:{title:'Test'}}}]}";
                if(p.equals("/api/items/abc"))data="{media:{ebookFile:{ino:124,metadata:{ext:'.EPUB'}},audioFiles:[{index:2,ino:123,duration:20},{index:1,ino:122,duration:10}]}}";
                if(p.equals("/api/items/abc/file/124")){
                    byte[] file=invalidBook.get()?new byte[]{1,2,3}:java.nio.file.Files.readAllBytes(java.nio.file.Path.of("build/fixtures/read.epub"));
                    e.sendResponseHeaders(200,file.length);e.getResponseBody().write(file);e.close();return;
                }
                if(p.equals("/api/items/abc/file/122"))data="audio";
                if(p.equals("/api/items/abc/file/123")){
                    String[] range=e.getRequestHeaders().getFirst("Range").substring(6).split("-");
                    int from=Integer.parseInt(range[0]),to=Math.min(sample.length-1,Integer.parseInt(range[1]));
                    requests.incrementAndGet();
                    e.getResponseHeaders().set("Content-Range","bytes "+from+"-"+to+"/"+sample.length);
                    e.sendResponseHeaders(206,to-from+1);
                    e.getResponseBody().write(sample,from,to-from+1);e.close();return;
                }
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
            for(String query:new String[]{"fixed","chunked"}){
                String url="http://127.0.0.1:"+server.getAddress().getPort()+"/response?"+query;
                FireTest.check(Connect.fetch(url,null,6).length==6);
                try{Connect.fetch(url,null,5);throw new AssertionError("Exceeded limit");}
                catch(java.io.IOException expected){}
            }
            for(boolean jelly:new boolean[]{true,false}){
                Provider c=client(jelly,"http://127.0.0.1:"+server.getAddress().getPort(),places,"abs-test");
                Connect.Book b=c.prepare(c.books().get(0));
                FireTest.check(jelly?c.ratingId(b)==null:"abc".equals(c.ratingId(b)));
                FireTest.check(b.source.optString("epub","").equals(jelly?"":"124"));
                FireTest.check(Provider.primaryEpub(new JSONObject("{ebookFile:{ino:'../x',ebookFormat:'epub'}}")).isEmpty());
                FireTest.check(Provider.primaryEpub(new JSONObject("{ebookFile:{ino:23,ebookFormat:'pdf'}}")).isEmpty());
                FireTest.check(Connect.lead(List.of(b))==b);
                FireTest.check(Connect.nextVolume(List.of(b),b)==null);
                FireTest.check(Connect.fitTime(b,2f)==(jelly?15000:5000));
                Connect.Wrapped report=new Connect.Wrapped(List.of(b),java.util.Map.of(
                    "day:2026-02-01",42000L,"book:2026-02-01:"+b.id,42000L,"monthHour:2026-02:8",42000L,
                    "day:2026-03-02",9000L,"finish:2026:"+b.id,"2026-02-01"),"2026-02");
                FireTest.check(report.days==1&&report.total==42000&&report.finished==1&&report.timeline().contains(b.title)&&report.summary().contains("8:00"));
                FireTest.check(Connect.awards(List.of(b),java.util.Map.of("hour:2026:21",1800000L,"fast:2026",1800000L)).contains("★  Night Owl"));
                FireTest.check(Connect.fit(List.of(b),1)==b&&Connect.fitTime(b)==(jelly?30000:10000));
                FireTest.check(Connect.prompt("Cosy",b,0).contains("comfortable"));
                FireTest.check(b.pos==0&&b.duration==30000&&(jelly||b.tracks[1]==10000));
                HttpURLConnection conn=c.connection(c.asset("audio/"+b.id+"/0"));
                FireTest.check(!conn.getUseCaches()&&!conn.getInstanceFollowRedirects());
                FireTest.check(conn.getResponseCode()==206);conn.disconnect();
                c.save(b,7300,false);
                FireTest.check(c.books().get(0).pos==7300);
                java.io.File folder=java.nio.file.Files.createTempDirectory("pagewave-provider").toFile();
                Offline shelf=new Offline(folder,Base64.getEncoder()::encodeToString);
                shelf.download(c,b,n->true);
                Connect.Book copy=shelf.books().get(0);
                FireTest.check(copy.pos==7300&&shelf.audio(copy,0).length()==5);
                if(!jelly){
                    Epub doc=new Epub(shelf.ebook(copy));
                    FireTest.check(doc.sections.size()==2&&doc.section(doc.length-1)==1);
                    FireTest.check(doc.sections.get(0).title.equals("The invitation")&&!doc.sections.get(0).text.contains("testLeak"));
                    long[] starts={0,12000};
                    FireTest.check(doc.passage(0,42000,starts)==0&&doc.passage(12000,42000,starts)==doc.sections.get(1).start);
                    FireTest.check(doc.passage(42000,42000,starts)==doc.length-1&&doc.passage(21000,42000,new long[0])==doc.length/2);
                    FireTest.check(doc.position(doc.fraction(88))==88);
                    FireTest.check(c.saveReading(b,0,456789));
                    Provider another=client(false,"http://127.0.0.1:"+server.getAddress().getPort(),new HashMap<>(),"abs-test");
                    Connect.Book resumed=another.prepare(another.books().get(0));
                    FireTest.check(another.readingPlace(resumed)==456789&&resumed.pos==7300);
                    FireTest.check(another.saveReading(resumed,456789,234567));
                    FireTest.check(!c.saveReading(b,456789,771234)&&c.readingPlace(b)==234567);
                    FireTest.check(requests.get()==4);
                    FireTest.check(Arrays.equals(sample,java.nio.file.Files.readAllBytes(shelf.audio(copy,1).toPath())));
                    FireTest.check(copy.cover&&Arrays.equals(shelf.cover(copy),"first-cover".getBytes(StandardCharsets.UTF_8)));
                    picture.set("replacement");
                    shelf.refreshCover(b,c.cover(b));
                    picture.set(null);
                    FireTest.fails(403,()->c.cover(b));
                    try{shelf.refreshCover(b,new byte[0]);throw new AssertionError("Empty artwork");}
                    catch(java.io.IOException expected){}
                    FireTest.check(Arrays.equals(shelf.cover(copy),"replacement".getBytes(StandardCharsets.UTF_8)));
                    FireTest.check(shelf.books().get(0).pos==7300);
                }
                FireTest.check(!copy.source.toString().contains("-test")&&!copy.source.toString().contains("127.0.0.1"));
                shelf.save(copy,14200,false);
                List<Connect.Book> online=c.books();
                FireTest.check(shelf.reconcile(c,online)==0&&c.prepare(online.get(0)).pos==14200);
                if(!jelly){
                    FireTest.check(progress[0].getDouble("currentTime")==14.2&&progress[0].getDouble("duration")==30);
                    progress[0].put("currentTime",8.2);
                    online=c.books();
                    FireTest.check(online.get(0).pos==8200);
                    shelf.save(shelf.books().get(0),16900,false);
                    FireTest.check(shelf.reconcile(c,online)==1&&c.choices.get(b.id).download);
                    Provider.Difference diff=c.choices.get(b.id);
                    c.resolve(diff,true);shelf.accept(diff.book);
                    FireTest.check(c.books().get(0).pos==16900&&shelf.books().get(0).pos==16900);
                    progress[0].put("currentTime",20);
                    try{c.save(b,18500,false);throw new AssertionError("Stale save");}catch(java.io.IOException expected){}
                    FireTest.check(progress[0].getDouble("currentTime")==20);
                    c.books();c.resolve(c.choices.get(b.id),false);
                    FireTest.check(c.books().get(0).pos==20000);
                    c.save(b,30000,true);
                    FireTest.check(c.books().get(0).done&&progress[0].getBoolean("isFinished"));
                    Connect.Book doneBook=c.books().get(0);
                    long stamp=1709208000000L,rev=doneBook.source.getLong("finishRevision");
                    progress[0].put("ebookProgress",0.87);
                    FireTest.check(c.saveFinish(doneBook,0,rev,stamp));
                    FireTest.check(!c.saveFinish(doneBook,0,rev,stamp-86400000L));
                    FireTest.check(c.books().get(0).source.getLong("finishedAt")==stamp);
                    FireTest.check(progress[0].getDouble("currentTime")==30&&progress[0].getDouble("ebookProgress")==0.87);
                    places.put(b.id,"24000,false,1000");
                    c.books();FireTest.check(c.choices.containsKey(b.id));
                }
                shelf.remove(copy);
                if(!jelly){
                    invalidBook.set(true);
                    shelf.download(c,b,n->true);
                    Connect.Book audioOnly=shelf.books().get(0);
                    FireTest.check(!audioOnly.source.optBoolean("hasEpub")&&!shelf.ebook(audioOnly).exists());
                    FireTest.check(shelf.audio(audioOnly,0).length()==5);
                    shelf.remove(audioOnly);
                }
                FireTest.check(folder.delete());
            }
            System.out.println("Direct provider tests passed");
        }finally{server.stop(0);}
    }
}

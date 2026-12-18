package app.pagewave.tv;

import java.io.*;
import java.net.*;
import java.util.*;
import app.pagewave.tv.Connect.Book;

public final class FireTest {
    static void check(boolean ok) { if(!ok)throw new AssertionError(); }
    interface Call {void run() throws Exception;}
    static void fails(int status, Call c) throws Exception {
        try{c.run();throw new AssertionError("Expected "+status);}
        catch(Connect.Failure e){check(e.status==status);}
    }
    static Book part(String title)throws Exception{
        return new Book(new org.json.JSONObject().put("id",UUID.randomUUID().toString())
            .put("title",title).put("series","Red Rising (GraphicAudio)").put("author","Pierce Brown")
            .put("duration",300).put("tracks",new org.json.JSONArray().put(300)).put("chapters",new org.json.JSONArray()));
    }
    public static void main(String[] args) throws Exception {
        check(TVShelf.sample(800,800,320)==2);
        check(TVShelf.sample(800,800,800)==1);
        check(TVShelf.sample(200,200,320)==1);
        check(TVShelf.sample(4096,3072,320)==8);
        check(TVShelf.clock(-10).equals("00:00"));
        check(TVShelf.clock(3599999).equals("59:59"));
        check(TVShelf.clock(3601000).equals("1:00:01"));
        check(TVShelf.clock(360010000).equals("100:00:10"));
        System.out.println("PASS shelf sample sizes and player clocks");
        Book first=part("Morning Star (Part 1 of 2) (Dramatized Adaptation)");
        Book second=part("Morning Star (2 of 2) (Dramatized Adaptation)");
        Book other=part("Another Book (2 of 2)");
        check(Connect.nextPart(Arrays.asList(other,second,first),first)==second);
        check(Connect.nextPart(Arrays.asList(first,second),second)==null);
        check(Connect.nextPart(Arrays.asList(other,part("Morning Star (2 of 3)")),first)==null);
        check(Connect.nextPart(Arrays.asList(part("Morning Star Pt. 2"),second),first)==null);
        second.done=true;
        check(Connect.nextPart(Arrays.asList(second),first)==null);
        second.done=false;second.source.put("dnf",true);
        check(Connect.nextPart(Arrays.asList(second),first)==null);
        System.out.println("PASS GraphicAudio exact continuation, final part, conflicting totals, duplicated, finished and DNF");

        check("192.168.1.20".equals(ServerHealth.host("http://192.168.1.20:13378/")));
        for(String url:new String[]{"http://localhost:13378/","http://127.0.0.1:13378/","http://10.1.2.3:13377/",
                "https://10.1.2.3:13378/","http://10.1.2.3:13378/abs/","http://user@10.1.2.3:13378/"})
            check(ServerHealth.host(url)==null);
        org.json.JSONObject response=new org.json.JSONObject().put("enabled",true).put("authenticated",false)
            .put("pagewave","7.4.0").put("isInit",true);
        check("Sign-in enabled".equals(ServerHealth.state(8790,response)));
        check("Ready".equals(ServerHealth.state(13378,response)));
        check("v7.4.0".equals(ServerHealth.state(46328,response)));
        check("Unexpected reply".equals(ServerHealth.state(8790,response.put("enabled","true"))));
        check("Unexpected reply".equals(ServerHealth.state(46328,response.put("pagewave","invalid"))));
        ReadingPages pages=new ReadingPages();
        pages.addAll(Arrays.asList(0,110,235,300,417));
        check(pages.locate(109)==0&&pages.locate(110)==1&&pages.locate(490)==4);
        for(int i=0;i<pages.size();i++){
            int left=ReadingPages.first(i,true);
            check(left%2==0&&(i==left||i==left+1));
            check(ReadingPages.step(i,1,true)==left+2&&ReadingPages.step(i,-1,true)==left-2);
            check(ReadingPages.step(i,1,false)==i+1&&ReadingPages.step(i,-1,false)==i-1);
        }
        check(ReadingPages.step(pages.locate(312),1,true)==4);
        check(ReadingPages.step(4,1,true)>=pages.size()&&ReadingPages.step(1,-1,true)<0);
        System.out.println("EPUB spread, right-page position and odd section boundary checks passed");
        List<Book> shelf=new ArrayList<>();
        for(int n=0;n<24;n++){
            Book sample=new Book(new org.json.JSONObject().put("id",UUID.randomUUID().toString())
                .put("title","Book "+n).put("series","Archive").put("volume",n+1)
                .put("duration",3660).put("pos",n==0?60000:0)
                .put("tracks",new org.json.JSONArray().put(3660)).put("chapters",new org.json.JSONArray()));
            shelf.add(sample);
            TVShelf selected=new TVShelf(shelf,false,0,0,sample.id);
            check(selected.at(selected.focus)==sample&&selected.page==n/5&&selected.focus==n%5);
        }
        check(new TVShelf(Collections.emptyList(),false,7,3,null).count==0);
        TVShelf filtered=new TVShelf(shelf,true,3,4,null);
        check(filtered.count==1&&filtered.page==0&&filtered.focus==0);
        check(TVShelf.timeLeft(filtered.at(0)).equals("1 h 0 min left"));
        TVShelf last=new TVShelf(shelf,false,9,4,null);
        check(last.count==4&&last.focus==3&&last.page==4);
        Collections.swap(shelf,1,20);
        List<Book> picks=TVShelf.picks(shelf,shelf.get(0));
        check(picks.size()==4&&!picks.contains(shelf.get(0))&&picks.get(0)==shelf.get(20));
        shelf.get(0).pos=0;
        shelf.get(3).done=true;shelf.get(3).played=42;
        check(Connect.lead(shelf)==shelf.get(4)&&Connect.nextVolume(shelf,shelf.get(3))==shelf.get(4));
        shelf.get(4).source.put("dnf",true);
        check(Connect.nextVolume(shelf,shelf.get(3))==shelf.get(5));
        System.out.println("TV library paging, return focus, progress filter and next volume passed");
        for(boolean phone:new boolean[]{true,false})for(int count=2;count<=32;count++){
            for(int focus=0;focus<count;focus++){
                ProfileGrid grid=new ProfileGrid(phone,count,focus);
                check(grid.start<=focus&&focus<grid.end&&grid.end<=count);
                check(grid.headingY>=(phone?57:64));
                for(int i=grid.start;i<grid.end;i++){
                    check(grid.x(i)>=12&&grid.x(i)+grid.cardWidth<=grid.width-12);
                    check(grid.y(i)+grid.cardHeight<=(phone?628:465));
                    if(i>grid.start&&grid.y(i)==grid.y(i-1))check(grid.x(i)>grid.x(i-1)+grid.cardWidth);
                }
            }
        }
        for(String ip:new String[]{"192.168.1.3","10.0.0.23","172.16.5.1","172.31.255.1"})
            check(Connect.homeAddress(ip));
        for(String ip:new String[]{"","127.0.0.1","1.1.1.1","172.32.1.1","192.168.1.256","10.0.0.1:80","10.0.0.01","10.0.0.1/","192.168.1.1@example.org"})
            check(!Connect.homeAddress(ip));
        String pc="192.168.1.3";
        Connect original=new Connect(Connect.server(pc),"F".repeat(64),"A".repeat(48));
        String saved=original.pairingState();
        Connect restored=Connect.paired(saved,pc);
        check(restored.base.equals(original.base)&&restored.token.equals(original.token)&&restored.media.equals(original.media));
        try{Connect.paired(saved,"192.168.1.4");throw new AssertionError("Different PC");}
        catch(IllegalArgumentException expected){}
        try{Connect.paired(saved.substring(0,saved.length()-1),pc);throw new AssertionError("Incomplete pairing");}
        catch(IllegalArgumentException expected){}
        check(Connect.greeting("River","Cosy",8).equals("Good morning, River"));
        check(Connect.greeting("","Cosy",18).equals("Good evening"));
        long[] tracks={0,5000,10000};
        check(Book.at(tracks,0)==0&&Book.at(tracks,4999)==0&&Book.at(tracks,5000)==1&&Book.at(tracks,11000)==2);
        System.out.println("Fire TV address and track checks passed");
        if(args.length==0)return;
        check(args[0].matches("http://127\\.0\\.0\\.1:[0-9]+"));
        String url=args[0]+"/tv/";
        BufferedReader stdin=new BufferedReader(new InputStreamReader(System.in));
        String code=stdin.readLine(),hidden=stdin.readLine();
        fails(401,()->Connect.fetch(url+"books","unknown:",4096));
        Connect c=Connect.pair(url,code);
        fails(403,()->Connect.pair(url,code));
        check(c.chooseListener()&&c.listeners.size()==2&&c.listeners.containsValue("River"));
        c.listener=c.listeners.keySet().stream().filter(x->!x.equals("owner")).findFirst().get();
        check("moon".equals(c.avatars.get(c.listener))&&c.photos.contains(c.listener));
        check("library".equals(c.avatars.get("owner"))&&!c.photos.contains("owner"));
        byte[] photo=c.portrait(c.listener);
        java.awt.image.BufferedImage thumb=javax.imageio.ImageIO.read(new ByteArrayInputStream(photo));
        check(thumb.getWidth()==256&&thumb.getHeight()==256);
        fails(403,()->c.post("portrait/"+UUID.randomUUID(),""));
        fails(404,()->c.post("portrait/owner",""));
        System.out.println("PROFILE ART PASS");
        check(c.books().size()==1);
        Book personal=c.books().get(0);
        check(personal.pos==0);
        c.save(personal,5500,false);
        c.post("change/"+personal.id,Base64.getEncoder().encodeToString("{\"action\":\"rate\",\"rating\":3.75}".getBytes()));
        check(c.books().get(0).rating==3.75);
        c.listener="owner";
        List<Book> books=c.books();
        check(books.size()==8);
        Book b=books.stream().filter(x->x.title.contains("Glasshouse")).findFirst().get();
        Book stale=c.books().stream().filter(x->x.id.equals(b.id)).findFirst().get();
        check(b.pos==24000&&b.chapters.length>1);
        check(books.stream().noneMatch(x->x.id.equals(hidden)));
        String stream=c.asset("audio/"+b.id+"/0");
        check(!stream.contains(c.token));
        fails(404,()->Connect.fetch(c.asset("audio/"+hidden+"/0"),null,100));
        fails(401,()->Connect.fetch(url+"books",c.media+":",100));
        HttpURLConnection get=(HttpURLConnection)new URL(stream).openConnection();
        get.setRequestProperty("Range","bytes=5-41");
        check(get.getResponseCode()==206);
        byte[] audio=get.getInputStream().readAllBytes();
        check(audio.length==37&&Base64.getEncoder().encodeToString(java.security.MessageDigest.getInstance("SHA-256").digest(audio)).equals(get.getHeaderField("X-Pagewave-Hash")));
        get.disconnect();
        Book art=books.stream().filter(x->x.cover).findFirst().get();
        check(Connect.fetch(c.asset("cover/"+art.id),null,6291456).length>10);
        File folder=java.nio.file.Files.createTempDirectory("pagewave-test").toFile();
        Offline local=new Offline(folder,Base64.getEncoder()::encodeToString);
        try{local.download(c,b,n->n==0);throw new AssertionError("Expected cancellation");}
        catch(InterruptedException expected){check(folder.list().length==0);}
        local.download(c,b,n->true);
        Book copy=local.books().get(0);
        check(local.size(copy)>41&&copy.pos==24000);
        try(RandomAccessFile file=new RandomAccessFile(local.audio(copy,0),"r")){
            byte[] block=new byte[37];file.seek(5);file.readFully(block);check(Arrays.equals(audio,block));
        }
        local.save(copy,18500,false);
        check(local.reconcile(c,books,local.books())==0&&b.pos==18500);
        local.save(local.books().get(0),12345,false);
        check(local.reconcile(c,List.of(stale))==1&&local.books().get(0).pos==12345&&stale.pos==24000);
        local.remove(copy);check(!local.has(copy.id)&&folder.delete());
        for(String payload:List.of("{\"action\":\"rate\",\"rating\":6}","{\"action\":\"mark\",\"at\":18500,\"note\":\"Voice & wave\"}","{\"action\":\"listen\",\"seconds\":5}"))
            c.post("change/"+b.id,Base64.getEncoder().encodeToString(payload.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        Book changed=c.books().stream().filter(x->x.id.equals(b.id)).findFirst().get();
        check(changed.rating==6&&changed.marks.getJSONObject(0).getString("note").equals("Voice & wave"));
        fails(409,()->c.post("change/"+hidden,Base64.getEncoder().encodeToString("{\"action\":\"rate\",\"rating\":1}".getBytes())));
        fails(409,()->c.save(stale,20000,false));
        check(stale.stale);
        check(c.books().stream().anyMatch(x->x.id.equals(b.id)&&x.pos==18500));
        c.save(b,b.duration,true);
        check(c.books().stream().anyMatch(x->x.id.equals(b.id)&&x.done));
        c.post("session","");
        c.post("leave","");
        fails(401,c::books);
        fails(401,()->Connect.fetch(stream,null,1024));
        System.out.println("FIRE TV PASS");
    }
}

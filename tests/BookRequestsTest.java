package app.pagewave.tv;

import java.net.*;
import java.util.*;
import org.json.*;
import static app.pagewave.tv.FireTest.*;

public final class BookRequestsTest {
    static JSONObject run(BookRequests.Api api,String op,String book,JSONObject job,JSONObject choice)throws Exception{
        return BookRequests.run(api,()->true,op,book,job==null?"":job.getString("ticket"),
                choice==null?"":choice.getString("choice")," Amber ");
    }
    static void batchTest()throws Exception{
        List<String> sent=new ArrayList<>();
        BookRequests.Api api=m->{
            String op=m.getString("action");
            sent.add(op);
            if(op.equals("catalogue"))return new JSONObject("{state:'catalogue',ticket:'cat',rows:["+
                "{title:'One',series:'Coast',volume:'1',choice:'a'},{title:'Other',series:'Coast',volume:'1',choice:'b'},"+
                "{title:'Two',series:'Coast',volume:'2',choice:'c'},{series:'Coast',status:'listed'},"+
                "{series:'Other',choice:'x'},{series:'Coast',choice:'y',status:'upcoming'}]}");
            if(op.equals("recordings")||op.equals("start")){
                String id=op.equals("start")?m.getString("book"):m.getString("choice");
                return new JSONObject("{state:'ready',rows:[{choice:'r',size:1048576}]}").put("ticket",id);
            }
            if(op.equals("approveSingle")){
                check(m.getString("choice").equals("r"));
                check(Arrays.asList("b","c").contains(m.getString("ticket")));
                return new JSONObject().put("state",m.getString("ticket").equals("b")?"sending":"changed");
            }
            if(op.equals("singleStatus"))return new JSONObject("{state:'queued'}");
            check(op.equals("approve")&&m.getString("book").equals("42"));
            throw new java.io.IOException();
        };
        BookRequests.Batch batch=new BookRequests.Batch("Coast",null);
        batch.find(api,()->true,text->{});
        check(batch.matches.size()==3&&sent.size()==4);
        for(BookRequests.Match m:batch.matches)batch.select(m,BookRequests.rows(m.result).get(0));
        check(batch.count()==2&&batch.total().endsWith("2 MiB")&&batch.matches.get(0).selected==null);
        check(batch.send(api,()->true,text->{}).startsWith("1 of 2 queued."));
        check(sent.size()==7);
        try{batch.send(api,()->true,text->{});throw new AssertionError();}catch(IllegalStateException expected){}
        batch=new BookRequests.Batch("Mine",BookRequests.rows(new JSONObject("{rows:[{book:'42',volume:1,status:'missing'},"+
            "{book:'43',volume:2,status:'missing'},{book:'44',status:'upcoming'}]}")));
        batch.find(api,()->true,text->{});
        for(BookRequests.Match m:batch.matches)batch.select(m,BookRequests.rows(m.result).get(0));
        check(batch.send(api,()->true,text->{}).contains("1 not sent.")&&sent.size()==10);
        System.out.println("PASS native series eligibility, choices, approvals and interrupted batch");
    }
    public static void main(String[] args)throws Exception{
        JSONObject prepared=new JSONObject("{state:'catalogue',ticket:'sample',rows:["+
            "{series:'Amber',status:'owned',volume:'1'}, {series:'Amber',status:'upcoming',volume:'3'},"+
            "{title:'Rain',series:'Amber',status:'available',volume:'2',choice:'two'}]}");
        BookRequests.Batch found=new BookRequests.Batch("Amber",null,prepared);
        found.find(msg->{
            check("recordings".equals(msg.optString("action"))&&"two".equals(msg.optString("choice")));
            return new JSONObject("{state:'ready',rows:[]}");
        },()->true,text->{});
        check(found.matches.size()==1);
        JSONObject health=new JSONObject("{manager:'online',vpn:'healthy',rows:[]}");
        JSONObject slot=new JSONObject("{status:'limited',availability:'paused',left:15}");
        List<JSONObject> slots=Collections.singletonList(slot);
        check(BookRequests.healthSummary(health,slots)[0].equals("Source paused"));
        slot.put("availability","ready").put("left",0);
        check(BookRequests.healthSummary(health,slots)[0].equals("Download limit reached"));
        slot.put("left",3);
        check(BookRequests.healthSummary(health,slots)[0].equals("Ready to search"));
        health.put("rows",new JSONArray("[{stage:'ready',partial:true}]"));
        check(BookRequests.healthSummary(health,slots)[0].equals("Last search incomplete"));
        health.put("attention",new JSONArray("['Check VPN','Wait']"));
        check(BookRequests.healthSummary(health,slots)[1].equals("Wait"));
        JSONObject allowance=new JSONObject("{source:'Test',status:'limited',left:16,limit:24,hours:24,nextIn:3662}");
        check(BookRequests.allowance(allowance,1).equals("16 of 24 downloads left · Next slot in 01:01:01\nTest · Rolling 24h"));
        check(BookRequests.allowance(allowance.put("left",0),3662).contains("00:00:00"));
        check(!BookRequests.allowance(allowance.put("nextIn",0),0).contains("Next slot"));
        check(BookRequests.allowance(allowance.put("status","unknown"),0).contains("unavailable"));
        JSONObject pause=new JSONObject("{sourceId:3,source:'Demo',availability:'paused',reason:'Source timed out',cooldown:125,status:'limited',hours:24,limit:24,left:15,nextIn:3662}");
        JSONObject selected=new JSONObject("{sourceId:3}");
        String timers=BookRequests.allowance(pause,1);
        check(timers.contains("00:02:04")&&timers.contains("01:01:01")&&timers.contains("Source timed out"));
        check(!BookRequests.canApprove(java.util.Arrays.asList(pause),java.util.Arrays.asList(selected)));
        pause.put("availability","ready").put("left",1);
        check(BookRequests.canApprove(java.util.Arrays.asList(pause),java.util.Arrays.asList(selected)));
        check(!BookRequests.canApprove(java.util.Arrays.asList(pause),java.util.Arrays.asList(selected,selected)));
        pause.put("status","unknown");
        check(!BookRequests.canApprove(java.util.Arrays.asList(pause),java.util.Arrays.asList(selected)));
        System.out.println("PASS allowance, separate cooldown, recovery and series limits");
        JSONObject progress=new JSONObject("{track:126,total:308,eta:121}");
        check(BookRequests.progressText(progress).equals("Checking track 126 of 308 · About 3 min left"));
        check(BookRequests.progressText(progress.put("eta",24)).contains("Under a minute"));
        check(BookRequests.matchText(new JSONObject("{confident:true,matchScore:85,matchDetails:'Title and author match'}"))
                .equals("Strong match · 85/100 · Title and author match"));
        BookRequests.Filters filters=new BookRequests.Filters();
        List<JSONObject> listings=Arrays.asList(new JSONObject("{title:'Example MP3'}"),new JSONObject("{title:'Example [M4B] Unabridged',confident:true}"),new JSONObject("{title:'Example'}"));
        filters.format="prefer";
        check(filters.recordings(listings).get(0)==listings.get(1)&&filters.recordings(listings).size()==3);
        filters.format="MP3";
        check(filters.recordings(listings).size()==1);
        filters.strong=true;
        check(filters.recordings(listings).isEmpty());
        filters.format="unknown";filters.strong=false;
        check(filters.recordings(listings).get(0)==listings.get(2));
        filters.format="";filters.unabridged=true;
        check(filters.recordings(listings).size()==1);
        filters.narrator="moss";filters.runtime="10:30";
        check(filters.edition(new JSONObject("{narrator:'Lee Moss',minutes:630}")));
        check(!filters.edition(new JSONObject("{narrator:'Lee Moss',minutes:631}")));
        check(BookRequests.Filters.minutes("22:15")==1335&&BookRequests.Filters.minutes("22:65")==-1);
        batchTest();
        BookRequests.History memory=new BookRequests.History();
        JSONObject results=new JSONObject().put("ticket","memory-only");
        memory.remember("Amber",results,100);
        check(memory.catalogue==results&&memory.fresh(600099)&&!memory.fresh(600100));
        check(BookRequests.History.terms("['River','amber','Ocean','Coast','Sky','Sea','Night']","Amber")
            .equals(Arrays.asList("Amber","River","Ocean","Coast","Sky","Sea")));
        check(BookRequests.History.terms("bad history",null).isEmpty());
        memory.remember("",null,0);
        check(memory.catalogue==null&&memory.query.isEmpty());
        check(BookRequests.seriesLine(new JSONObject()).isEmpty());
        check(BookRequests.seriesLine(new JSONObject().put("series","Coast")).equals("Coast"));
        check(BookRequests.seriesLine(new JSONObject().put("series","Coast").put("volume","0")).equals("Coast · Book 0"));
        check(BookRequests.metadata(new JSONObject()).isEmpty());
        check(BookRequests.metadata(new JSONObject("{rating:4.7,ratings:1250,genres:['Fantasy','Mystery']}"))
            .equals("★ 4.7 (1,250 ratings)  ·  Fantasy  ·  Mystery"));
        String saved=new JSONObject().put("base","http://192.168.1.20:13378/").put("user","id")
            .put("access","fake").put("refresh","").put("device","phone").put("issued",1L)
            .put("jelly",false).put("trustedHttp",true).toString();
        Provider p=new Provider(saved,ProviderSessionTest.places,null);
        check(p.companionScope().equals("http://192.168.1.20:13378/#id"));
        fails(403,()->p.missing(null,new JSONObject()));
        fails(403,()->p.missing(p.companionScope()+"2",new JSONObject()));
        check(new Provider(saved.replace("13378","13377"),ProviderSessionTest.places,null).companionScope()==null);
        check(new Provider(new JSONObject(saved).put("jelly",true).toString(),ProviderSessionTest.places,null).companionScope()==null);
        for(String[] test:new String[][]{{"approveSingle","singleStatus"},{"approve","poll"},{"approveImport","importStatus"},
                {"start","poll"},{"reviewImport","importStatus"},{"recordings","singleStatus"}}){
            List<String> seen=new ArrayList<>();
            JSONObject result=BookRequests.run(msg->{
                seen.add(msg.getString("action"));
                if(seen.size()==1)return new JSONObject().put("state","sending").put("ticket","replacement");
                check(msg.getString("ticket").equals("replacement")&&!msg.has("choice"));
                return new JSONObject().put("state","changed");
            },()->true,test[0],test[1].equals("singleStatus")?"0":"22","old","item","");
            check(seen.equals(Arrays.asList(test))&&result.getString("ticket").equals("replacement"));
        }
        for(String action:Arrays.asList("catalogue","recordings","start","approveSingle","approve","approveImport")){
            int[] attempts={0};
            JSONObject reply=BookRequests.run(msg->new JSONObject().put("state",++attempts[0]==1?"busy":"ready"),
                ()->true,action,"0","","","Amber");
            check(attempts[0]==(BookRequests.change(action)?1:2));
            check(reply.getString("state").equals(BookRequests.change(action)?"busy":"ready"));
        }
        int[] cancelled={0};
        try{
            BookRequests.run(msg->{cancelled[0]++;return new JSONObject().put("state","busy");},
                ()->false,"catalogue","0","","","Amber");
            throw new AssertionError("Should cancel retry");
        }catch(java.io.InterruptedIOException expected){check(cancelled[0]==1);}
        for(String action:Arrays.asList("pauseTransfer","resumeTransfer","cancelTransfer")){
            check(BookRequests.change(action));
            BookRequests.run(msg->{
                check(msg.getString("book").equals("22")&&msg.getString("ticket").equals("control"));
                return new JSONObject().put("state","changed");
            },()->false,action,"22","control","","");
        }
        JSONObject gaps=new JSONObject("{rows:[{series:'Dark',books:[{book:'11',status:'missing'},{book:'12',status:'upcoming'}]}]}");
        JSONObject live=new JSONObject("{rows:[{book:'11'}]}");
        check(BookRequests.filter(gaps,live,"missing").isEmpty());
        check(BookRequests.filter(gaps,live,"upcoming").get(0).getString("series").equals("Dark"));
        check(BookRequests.filter(gaps,live,"activity").size()==1);
        System.out.println("PASS companion scope, tab membership, polling and transfer tickets");
        if(args.length==0)return;
        URL url=new URL("http://127.0.0.1:"+Integer.parseInt(args[0])+"/native-missing");
        BookRequests.Api api=msg->BookRequests.send((HttpURLConnection)url.openConnection(Proxy.NO_PROXY),"privateAccess",msg);
        JSONObject lookup=new JSONObject().put("action","externalSearch").put("query","An Amber Window").put("live",false);
        JSONObject shelfMatch=BookRequests.rows(api.ask(lookup)).get(0);
        check(shelfMatch.getString("format").equals("M4B")&&!shelfMatch.has("choice")&&!shelfMatch.has("url"));
        check(BookRequests.rows(api.ask(lookup.put("live",true))).isEmpty());
        System.out.println("PASS Android and TV read-only shelf and live lookup");
        gaps=run(api,"gaps","0",null,null);
        check(BookRequests.rows(gaps).size()==1);
        check(run(api,"start","12",null,null).getString("state").equals("ready"));
        check(run(api,"start","13",null,null).getString("state").equals("changed"));
        JSONObject cat=run(api,"catalogue","0",null,null);
        JSONObject book=BookRequests.rows(cat).get(0);
        check(BookRequests.seriesLine(book).equals("Amber Coast · Book 2.5"));
        check(book.getString("cover").startsWith("/9j/")&&BookRequests.metadata(book).contains("Fantasy"));
        JSONObject available=run(api,"recordings","0",cat,BookRequests.rows(cat).get(0));
        check(BookRequests.rows(run(api,"activity","0",null,null)).isEmpty());
        check(run(api,"approveSingle","0",available,BookRequests.rows(available).get(0)).getString("state").equals("queued"));
        JSONObject item=BookRequests.rows(run(api,"activity","0",null,null)).get(0);
        JSONObject preview=run(api,"reviewImport",item.getString("book"),null,null);
        check(preview.getJSONObject("details").getBoolean("warning"));
        check(run(api,"approveImport",item.getString("book"),preview,preview).getString("state").equals("imported"));
        check(BookRequests.rows(run(api,"activity","0",null,null)).isEmpty());
        System.out.println("PASS Android client through Pi, series and standalone search, download and separate import");
    }
}

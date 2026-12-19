package app.pagewave.tv;

import java.io.*;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

// The Pi owns authorisation, release tickets and transfer IDs. No raw URLs,
// destination paths or source keys are accepted from the UI.
final class BookRequests {
    interface Api { JSONObject ask(JSONObject message)throws Exception; }
    interface Wait { boolean next()throws InterruptedException; }

    // One instance per signed-in provider. Only the six terms are persisted.
    static final class Pending {
        final String action,id,ticket,choice,term,title;
        final JSONObject book;
        volatile boolean background,cancel;
        boolean started;
        JSONObject result,last;
        java.util.function.Consumer<JSONObject> update;
        Runnable finish;
        Pending(String action,String id,String ticket,String choice,String term,JSONObject book){
            this.action=action;this.id=id;this.ticket=ticket;this.choice=choice;this.term=term;this.book=book;
            this.title=book==null?term:book.optString("title");
        }
        Pending retry(){return new Pending(action,id,ticket,choice,term,book);}
    }
    static final class History {
        final List<Pending> pending=new ArrayList<>();
        String query="";
        JSONObject catalogue;
        long until;
        int offset;
        String focus="";
        boolean fresh(long now){return catalogue!=null&&now<until;}
        void remember(String term,JSONObject result,long now){
            query=term;catalogue=result;until=now+600000L;offset=0;focus="";
        }
        static List<String> terms(String saved,String latest){
            List<String> items=new ArrayList<>();
            if(latest!=null)items.add(latest);
            try{
                JSONArray rows=new JSONArray(saved);
                for(int i=0;i<rows.length()&&items.size()<6;i++){
                    String value=rows.optString(i,"").trim();
                    if(value.length()>=2&&value.length()<=120&&!value.equalsIgnoreCase(latest))items.add(value);
                }
            }catch(JSONException ignored){}
            return items;
        }
    }

    static String seriesLine(JSONObject book){
        String series=book.optString("series","").trim(),number=book.optString("volume","").trim();
        return series.isEmpty()||number.isEmpty()?series:series+" · Book "+number;
    }

    static JSONObject send(HttpURLConnection c,String token,JSONObject message)throws Exception{
        try{
            c.setConnectTimeout(6000);c.setReadTimeout(35000);
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);
            c.setRequestMethod("POST");c.setDoOutput(true);
            c.setRequestProperty("Content-Type","application/json");
            c.setRequestProperty("Authorization","Bearer "+token);
            byte[] data=message.toString().getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(data.length);
            try(OutputStream stream=c.getOutputStream()){stream.write(data);}
            return new JSONObject(new String(Connect.readResponse(c,4194304),StandardCharsets.UTF_8));
        }finally{c.disconnect();}
    }

    static String metadata(JSONObject b){
        List<String> parts=new ArrayList<>();
        double score=b.optDouble("rating",0);
        int ratings=b.optInt("ratings");
        if(score>0&&score<=5)parts.add(String.format(Locale.US,"★ %.1f",score)
            +(ratings>0?String.format(Locale.US," (%,d ratings)",ratings):""));
        JSONArray genres=b.optJSONArray("genres");
        if(genres!=null)for(int i=0;i<Math.min(3,genres.length());i++){
            String genre=genres.optString(i,"");
            if(!genre.isEmpty())parts.add(genre);
        }
        StringBuilder text=new StringBuilder();
        for(String part:parts){if(text.length()>0)text.append("  ·  ");text.append(part);}
        return text.toString();
    }
    static final class Filters {
        static final String[] FORMATS={"","prefer","M4B","MP3","M4A","AAC","FLAC","OGG","OPUS","unknown"};
        static final java.util.regex.Pattern TAG=java.util.regex.Pattern.compile("\\b(M4B|MP3|M4A|AAC|FLAC|OGG|OPUS)\\b",java.util.regex.Pattern.CASE_INSENSITIVE);
        static final java.util.regex.Pattern FULL=java.util.regex.Pattern.compile("\\bunabridged\\b",java.util.regex.Pattern.CASE_INSENSITIVE);
        static final java.util.regex.Pattern SHORT=java.util.regex.Pattern.compile("\\babridged\\b",java.util.regex.Pattern.CASE_INSENSITIVE);
        String format="",narrator="",runtime="";
        boolean strong,unabridged;
        static String formatLabel(String code){
            return code.isEmpty()?"All formats":code.equals("prefer")?"Prefer M4B":
                code.equals("unknown")?"Format unknown":code+" only";
        }
        static int minutes(String value){
            if(value.isEmpty())return 0;
            if(!value.matches("[0-9]{1,3}:[0-5][0-9]"))return -1;
            int split=value.indexOf(':');
            int result=Integer.parseInt(value.substring(0,split))*60+Integer.parseInt(value.substring(split+1));
            return result>0?result:-1;
        }
        boolean edition(JSONObject book){
            return (narrator.isEmpty()||(!book.isNull("narrator")&&book.optString("narrator").toLowerCase(Locale.ROOT).contains(narrator.toLowerCase(Locale.ROOT))))&&
                (runtime.isEmpty()||book.optInt("minutes")==minutes(runtime));
        }
        List<JSONObject> recordings(List<JSONObject> all){
            List<JSONObject> first=new ArrayList<>(),others=new ArrayList<>();
            for(JSONObject row:all){
                String title=row.optString("title","").replace('_',' ');
                if(strong&&!row.optBoolean("confident"))continue;
                if(unabridged&&(!FULL.matcher(title).find()||SHORT.matcher(title).find()))continue;
                java.util.regex.Matcher match=TAG.matcher(title);
                boolean known=false,exact=false,m4b=false;
                while(match.find()){
                    known=true;
                    exact|=format.equalsIgnoreCase(match.group());
                    m4b|="M4B".equalsIgnoreCase(match.group());
                }
                if(format.equals("prefer")&&m4b)first.add(row);
                else if(format.isEmpty()||format.equals("prefer")||exact||!known&&format.equals("unknown"))others.add(row);
            }
            first.addAll(others);
            return first;
        }
    }
    static String progressText(JSONObject r){
        if(r==null||r.optInt("total")<1)return "Checking the recording…";
        int sec=r.optInt("eta");
        String remaining=sec<=0?"":sec<60?" · Under a minute left":" · About "+((sec+59)/60)+" min left";
        return "Checking track "+r.optInt("track")+" of "+r.optInt("total")+remaining;
    }
    static String matchText(JSONObject r){
        String verdict=r.optBoolean("confident")?"Strong match":"Check edition";
        return verdict+(r.has("matchScore")?" · "+r.optInt("matchScore")+"/100":"")+
            (r.optString("matchDetails").isEmpty()?"":" · "+r.optString("matchDetails"));
    }
    static boolean change(String action){
        return action.startsWith("approve")||action.endsWith("Transfer");
    }
    static JSONObject run(Api api,Wait wait,String action,String book,String ticket,String choice,String query)throws Exception{
        boolean single="0".equals(book);
        String poll=action.endsWith("Import")?"importStatus":single?"singleStatus":"poll";
        JSONObject request=new JSONObject().put("action",action).put("book",book);
        if(!ticket.isEmpty())request.put("ticket",ticket);
        if(!choice.isEmpty())request.put("choice",choice);
        if("catalogue".equals(action))request.put("query",query.trim());
        JSONObject reply=api.ask(request);
        // Busy before a search is accepted is safe to retry. Never resubmit an approval.
        if(Arrays.asList("catalogue","recordings","start").contains(action)){
            for(int retry=1;retry<=4&&"busy".equals(reply.optString("state"));retry++){
                for(int n=0;n<retry;n++)if(!wait.next())throw new InterruptedIOException();
                reply=api.ask(request);
            }
        }
        ticket=reply.optString("ticket",ticket);
        long start=System.nanoTime();
        while(Arrays.asList("searching","checking","sending","importing").contains(reply.getString("state"))){
            if(ticket.isEmpty()||System.nanoTime()-start>("searching".equals(reply.optString("state"))?105000000000L:600000000000L)||!wait.next())
                throw new InterruptedIOException();
            // Only repeat status reads. An interrupted approval is never replayed.
            reply=api.ask(new JSONObject().put("action",poll).put("book",book).put("ticket",ticket));
        }
        return reply.put("ticket",ticket);
    }

    static boolean canApprove(List<JSONObject> limits,List<JSONObject> selections){
        Map<Integer,Integer> needed=new HashMap<>();
        for(JSONObject selection:selections){
            int id=selection.optInt("sourceId",-1);
            int count=needed.containsKey(id)?needed.get(id)+1:1;
            needed.put(id,count);
            boolean found=false;
            for(JSONObject r:limits){
                if(id<0?!r.optString("source").equals(selection.optString("source")):r.optInt("sourceId",-2)!=id)continue;
                found=true;
                if("paused".equals(r.optString("availability"))||"unknown".equals(r.optString("availability"))||
                        "unknown".equals(r.optString("status"))||r.optInt("left",Integer.MAX_VALUE)<count)return false;
            }
            if(!found&&id>=0)return false;
        }
        return true;
    }
    static String[] healthSummary(JSONObject data,List<JSONObject> slots){
        JSONArray advice=data.optJSONArray("attention");
        if(advice!=null&&advice.length()==2)return new String[]{advice.optString(0),advice.optString(1)};
        if("reliability".equals(data.optString("state"))){
            JSONArray issues=data.optJSONArray("issues");
            if(issues!=null&&issues.length()>0)return new String[]{"Library review needed","Review the flagged records below."};
            return new String[]{"Checks complete","Review service responses and library checks below."};
        }
        if(!"online".equals(data.optString("manager")))return new String[]{"Check Prowlarr","Check the service and its sources on the Pi, then refresh."};
        if(!"healthy".equals(data.optString("vpn")))return new String[]{"Check the VPN","Confirm that the tunnel is connected, then refresh."};
        if(slots==null)return new String[]{"Checking sources…","Waiting for the download allowance."};
        if(slots.isEmpty())return new String[]{"Sources unconfirmed","Refresh to check your configured sources."};
        boolean unknown=false,empty=false;
        for(JSONObject slot:slots){
            String availability=slot.optString("availability");
            if("paused".equals(availability))return new String[]{slots.size()==1?"Source paused":"Some sources are paused",
                "Wait for the source countdown before retrying. Download slots are separate."};
            unknown|=!"ready".equals(availability)||"unknown".equals(slot.optString("status"));
            empty|=slot.optInt("left",-1)==0;
        }
        if(unknown)return new String[]{"Source status unclear","Refresh before approving a download."};
        if(empty)return new String[]{"Download limit reached","You can search now. Wait for a new slot on that source to download."};
        List<JSONObject> recent=rows(data);
        if(!recent.isEmpty()){
            JSONObject last=recent.get(0);
            if(last.optBoolean("partial")||!last.optString("issue").isEmpty()||
                    Arrays.asList("failed","timeout").contains(last.optString("stage")))
                return new String[]{"Last search incomplete","Services are online. Check the latest search below before retrying."};
        }
        return new String[]{"Ready to search",recent.isEmpty()?"No recent searches. Try a title to check results.":"Prowlarr and the VPN are online."};
    }

    static String allowance(JSONObject r,long elapsed){
        String prefix="";
        if("paused".equals(r.optString("availability"))){
            long wait=Math.max(0,r.optLong("cooldown")-elapsed);
            prefix=String.format(Locale.ROOT,"Source paused · recheck in %02d:%02d:%02d\n",wait/3600,wait/60%60,wait%60)
                +r.optString("reason","Prowlarr paused this source")+"\n";
        }else if("unknown".equals(r.optString("availability")))prefix=r.optString("reason","Source status unavailable")+"\n";
        else if(r.has("recovery"))prefix="Source available again\n";
        return prefix+budget(r,elapsed);
    }
    private static String budget(JSONObject r,long elapsed){
        String name=r.optString("source","Indexer");
        if("uncapped".equals(r.optString("status")))return name+" · No local download limit";
        int left=r.optInt("left",-1),limit=r.optInt("limit",-1),hours=r.optInt("hours",-1);
        int next=r.optInt("nextIn",-1);
        if(!"limited".equals(r.optString("status"))||left<0||limit<1||left>limit||
                (hours!=1&&hours!=24)||next<0)return name+" · Allowance unavailable";
        long seconds=Math.max(0,next-elapsed);
        String timer=next>0?String.format(Locale.ROOT," · Next slot in %02d:%02d:%02d",
                seconds/3600,seconds/60%60,seconds%60):"";
        return left+" of "+limit+" downloads left"+timer+"\n"+name+" · Rolling "+hours+"h";
    }
    static List<JSONObject> rows(JSONObject reply){
        List<JSONObject> list=new ArrayList<>();
        JSONArray rows=reply.optJSONArray("rows");
        if(rows!=null)for(int i=0;i<rows.length();i++){
            JSONObject row=rows.optJSONObject(i);
            if(row!=null)list.add(row);
        }
        return list;
    }
    static final class Match {
        final JSONObject book, result;
        final String volume;
        JSONObject selected;
        Match(JSONObject book,JSONObject result){
            this.book=book;this.result=result;
            String n=book.optString("volume","").trim();
            volume=n.isEmpty()?"title:"+book.optString("title").trim().toLowerCase(Locale.ROOT):"v:"+n;
        }
        String title(){
            String n=book.optString("volume","").trim();
            return (n.isEmpty()?"":"#"+n+"   ")+book.optString("title");
        }
    }
    static final class Batch {
        final String name;
        final List<JSONObject> tracked;
        final List<Match> matches=new ArrayList<>();
        boolean submitted;
        final JSONObject prepared;
        Batch(String name,List<JSONObject> tracked){this(name,tracked,null);}
        Batch(String name,List<JSONObject> tracked,JSONObject prepared){
            this.name=name;this.tracked=tracked;this.prepared=prepared;
        }
        void find(Api api,Wait wait,java.util.function.Consumer<String> progress)throws Exception{
            JSONObject cat=prepared!=null?prepared:tracked==null?run(api,wait,"catalogue","0","","",name):null;
            if(cat!=null&&!"catalogue".equals(cat.optString("state")))throw new IOException();
            List<JSONObject> eligible=new ArrayList<>();
            Set<String> seen=new HashSet<>();
            for(JSONObject b:cat==null?tracked:rows(cat)){
                String id=b.optString(cat==null?"book":"choice","");
                String status=b.optString("status");
                if(cat==null?!"missing".equals(status):!name.equalsIgnoreCase(b.optString("series","").trim())
                    ||"upcoming".equals(status)||"listed".equals(status))continue;
                if(!id.isEmpty()&&seen.add(id))eligible.add(b);
            }
            for(JSONObject b:eligible){
                progress.accept("Searching "+(matches.size()+1)+" of "+eligible.size()+" · "+b.optString("title"));
                JSONObject result=cat==null?run(api,wait,"start",b.getString("book"),"","",""):
                    run(api,wait,"recordings","0",cat.getString("ticket"),b.getString("choice"),"");
                matches.add(new Match(b,result));
            }
        }
        void select(Match match,JSONObject recording){
            for(Match other:matches)if(match.volume.equals(other.volume))other.selected=null;
            match.selected=recording;
        }
        int count(){
            int n=0;for(Match m:matches)if(m.selected!=null)n++;
            return n;
        }
        String total(){
            long bytes=0;
            for(Match m:matches)if(m.selected!=null)bytes+=m.selected.optLong("size");
            return count()+" selected · "+Math.round(bytes/1048576.0)+" MiB";
        }
        String send(Api api,Wait wait,java.util.function.Consumer<String> progress)throws Exception{
            if(submitted||count()==0)throw new IllegalStateException();
            submitted=true;
            int queued=0,attempted=0;
            StringBuilder problems=new StringBuilder();
            for(Match m:matches){
                if(m.selected==null)continue;
                progress.accept("Sending "+(++attempted)+" of "+count()+" · "+m.title());
                String state;
                try{
                    JSONObject reply=run(api,wait,tracked==null?"approveSingle":"approve",m.book.optString("book","0"),
                        m.result.getString("ticket"),m.selected.getString("choice"),"");
                    state=reply.optString("state");
                    if("blocked".equals(state)&&"limited".equals(reply.optString("issue"))){
                        problems.append("\n").append(m.title()).append(" · Source limit reached");
                        break;
                    }
                }catch(IOException e){state="uncertain";}
                if("queued".equals(state))queued++;
                else if(Arrays.asList("changed","busy","blocked").contains(state))
                    problems.append("\n").append(m.title()).append(" · Not queued");
                else{
                    problems.append("\n").append(m.title()).append(" · Unconfirmed. Check Activity before retrying.");
                    break;
                }
            }
            if(attempted<count())problems.append("\n").append(count()-attempted).append(" not sent.");
            return queued+" of "+count()+" queued."+problems;
        }
    }
    static List<JSONObject> filter(JSONObject gaps,JSONObject activity,String tab){
        List<JSONObject> active=rows(activity);
        if("activity".equals(tab))return active;
        Set<String> ids=new HashSet<>();
        for(JSONObject item:active)ids.add(item.optString("book"));
        List<JSONObject> list=new ArrayList<>();
        int groupIndex=0;
        for(JSONObject group:rows(gaps)){
            groupIndex++;
            JSONArray books=group.optJSONArray("books");
            if(books==null)continue;
            for(int i=0;i<books.length();i++){
                JSONObject b=books.optJSONObject(i);
                if(b==null||!tab.equals(b.optString("status"))||ids.contains(b.optString("book")))continue;
                try{b.put("series",group.optString("series")).put("groupIndex",groupIndex);}catch(JSONException ignored){continue;}
                list.add(b);
            }
        }
        return list;
    }
}

package app.pagewave.tv;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.json.*;

// Passwords are only used for login. Devices can retain the resulting session.
class Provider extends Connect {
    final BookRequests.History searches=new BookRequests.History();
    interface Places {String get(String id);void put(String id,String value);}
    interface SessionWriter {void save(String session);}
    private SessionWriter writer;
    private long issued=System.currentTimeMillis();
    final boolean jelly;
    private final Places places;
    private String user, auth="", refresh="";
    private final String device;
    private final Map<String,String> ids=new ConcurrentHashMap<>(), urls=new ConcurrentHashMap<>();
    private final Map<String,JSONObject> rows=new HashMap<>();

    static String pagewaveUrl(String raw)throws IOException{
        String name=raw.trim().toLowerCase(Locale.ROOT).replaceFirst("^https://","").replaceFirst("/$","");
        if(name.length()>253||!name.matches("(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}"))
            throw new IOException("Use the domain from the invitation");
        return "https://"+name+"/pw/v1/";
    }
    boolean friends(){return !jelly&&base.startsWith("https://")&&base.endsWith("/pw/v1/");}
    private final ThreadLocal<Long> revision=new ThreadLocal<>();
    String friendName="";
    static String serverUrl(String raw,boolean insecure)throws IOException{
        URL u=new URL(raw.trim());
        if(u.getHost().isEmpty()||u.getUserInfo()!=null||u.getQuery()!=null||u.getRef()!=null||
            !(u.getProtocol().equals("https")||insecure&&u.getProtocol().equals("http")&&
            (homeAddress(u.getHost())||u.getHost().equals("127.0.0.1"))))
            throw new IOException("Use HTTPS or confirm a private IPv4 address");
        return u.toString().replaceAll("/+$","")+"/";
    }
    static String segment(String id)throws IOException{
        if(!id.matches("[a-zA-Z0-9_-]{1,255}"))throw new IOException("Invalid server identifier");
        return id;
    }
    Provider(boolean jelly,String raw,boolean insecure,String name,String pass,String device,Places places)throws Exception{
        super(serverUrl(raw,insecure));this.jelly=jelly;this.places=places;this.device=segment(device);
        JSONObject credentials=new JSONObject().put(jelly?"Username":"username",name).put(jelly?"Pw":"password",pass);
        if(friends()&&name.isEmpty()){
            if(!pass.matches("[0-9]{8}"))throw new IOException("Enter an eight-digit code");
            credentials=new JSONObject().put("code",pass);
        }
        JSONObject result=json(jelly?"Users/AuthenticateByName":"login",credentials);
        if(jelly){
            user=segment(result.getJSONObject("User").getString("Id"));
            auth=segment(result.getString("AccessToken"));
        }else{
            if(friends()){
                if(!result.has("pagewave"))throw new IOException("Expected Pagewave Server");
                friendName=result.getJSONObject("user").getString("username");
            }
            absTokens(result);
        }
    }
    Provider(String saved,Places places,SessionWriter writer)throws Exception{
        this(new JSONObject(saved),places,writer);
    }
    private Provider(JSONObject state,Places places,SessionWriter writer)throws Exception{
        super(serverUrl(state.getString("base"),state.getBoolean("trustedHttp")));
        this.places=places;this.writer=writer;
        jelly=state.getBoolean("jelly");device=segment(state.getString("device"));
        user=segment(state.getString("user"));issued=state.getLong("issued");
        auth=validToken(state.getString("access"));
        refresh=state.getString("refresh");
        if(!refresh.isEmpty())validToken(refresh);
        if(jelly)segment(auth);
        if(friends())friendName=state.optString("friendName","");
    }
    synchronized void remember(SessionWriter sink)throws IOException{
        writer=sink;
        try{
            writer.save(new JSONObject().put("base",base).put("trustedHttp",base.startsWith("http://"))
                .put("jelly",jelly).put("device",device).put("user",user).put("issued",issued)
                .put("friendName",friendName).put("access",auth).put("refresh",refresh).toString());
        }catch(JSONException ex){throw new IOException(ex);}
    }
    private static String validToken(String value)throws Failure{
        if(value.isEmpty()||value.contains("\n")||value.contains("\r"))throw new Failure(401);
        return value;
    }
    private void absTokens(JSONObject json)throws Exception{
        JSONObject u=json.getJSONObject("user");
        String id=segment(u.getString("id"));
        if(user!=null&&!user.equals(id))throw new Failure(401);
        String token=validToken(u.optString("accessToken",u.optString("token","")));
        String next=u.optString("refreshToken",refresh);
        if(!next.isEmpty())validToken(next);
        user=id;auth=token;refresh=next;
        issued=System.currentTimeMillis();
        if(writer!=null)remember(writer);
    }
    String companionScope(){
        return jelly||!friends()&&ServerHealth.host(base)==null?null:base+"#"+user;
    }
    JSONObject missing(String consent,JSONObject message)throws Exception{
        if(friends())throw new Failure(403);
        return companion(consent,message,"native-missing");
    }
    String ratingId(Book b){return jelly?null:ids.get(b.id);}
    JSONObject journey(String consent,JSONObject message)throws Exception{
        if(friends()){
            if(!companionScope().equals(consent))throw new Failure(403);
            if("record".equals(message.optString("action")))message.put("book",segment(ids.get(message.getString("book"))));
            return json("journey",message);
        }
        return companion(consent,message,"native-journey");
    }
    private JSONObject companion(String consent,JSONObject message,String route)throws Exception{
        String token;
        synchronized(this){
            if(consent==null||!consent.equals(companionScope()))throw new Failure(403);
            long age=System.currentTimeMillis()-issued;
            if(!refresh.isEmpty()&&(age<0||age>=540000))renew();
            token=auth;
        }
        // This Companion service on the same private IPv4 host is the only exception
        // to open()'s same-origin rule. Never forward a refresh token or password.
        String endpoint="http://"+ServerHealth.host(base)+":46328/"+route;
        return BookRequests.send(super.connection(endpoint),token,message);
    }
    private synchronized HttpURLConnection open(String url)throws IOException{
        if(!url.startsWith(base))throw new IOException("Server mismatch");
        HttpURLConnection c=super.connection(url);
        c.setConnectTimeout(6500);c.setReadTimeout(15000);
        if(jelly)c.setRequestProperty("Authorization","MediaBrowser Client=\"Pagewave\", Device=\"Android\", DeviceId=\""+device+
            "\", Version=\"1.0\""+(auth.isEmpty()?"":", Token=\""+auth+"\""));
        else if(!auth.isEmpty()&&!url.equals(base+"auth/refresh"))c.setRequestProperty("Authorization","Bearer "+auth);
        return c;
    }
    private synchronized void renew()throws IOException{
        try{absTokens(json("auth/refresh",new JSONObject()));}
        catch(IOException e){throw e;}
        catch(Exception e){throw new IOException("Unable to refresh session",e);}
    }
    @Override synchronized HttpURLConnection connection(String url)throws IOException{
        long age=System.currentTimeMillis()-issued;
        if(!jelly&&!refresh.isEmpty()&&(age<0||age>=540000))renew();
        return open(url);
    }
    private byte[] request(String path,JSONObject body)throws IOException{
        String sent;
        HttpURLConnection c;
        synchronized(this){
            c=path.equals("auth/refresh")?open(base+path):connection(base+path);
            sent=auth;
        }
        try{return send(c,path,body);}
        catch(Failure e){
            if(jelly||body!=null||e.status!=401)throw e;
            synchronized(this){
                if(refresh.isEmpty())throw e;
                if(auth.equals(sent))renew();
            }
            return send(open(base+path),path,null);
        }
    }
    private byte[] send(HttpURLConnection c,String path,JSONObject body)throws IOException{
        try{
            if(body!=null){
                if(!jelly)c.setRequestProperty("x-return-tokens","true");
                if(path.equals("auth/refresh"))c.setRequestProperty("x-refresh-token",refresh);
                c.setRequestProperty("Content-Type","application/json");
                c.setDoOutput(true);
                try(OutputStream out=c.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}
            }
            return readResponse(c,path.contains("/cover?")||path.contains("/Images/Primary?")?6291456:12582912);
        }finally{c.disconnect();}
    }
    private JSONObject json(String path,JSONObject body)throws Exception{
        return new JSONObject(new String(request(path,body),StandardCharsets.UTF_8));
    }
    @Override String personalKey(){return stable("personal");}
    String defaultName(String user){return friends()?friendName:jelly?"":user;}
    private String stable(String id){
        return UUID.nameUUIDFromBytes((base+"|"+jelly+"|"+user+"|"+id).getBytes(StandardCharsets.UTF_8)).toString();
    }
    // Positions are milliseconds on Android and seconds in Audiobookshelf.
    // Preserve the old three-field local record until the first reconciliation.
    static final class Spot {
        final long pos;
        final boolean done;
        Spot(long at,boolean finished){pos=at;done=finished;}
        boolean matches(Spot other){return other!=null&&done==other.done&&(done||Math.abs(pos-other.pos)<250);}
        boolean empty(){return !done&&pos==0;}
        String encode(){return pos+","+done;}
    }
    static final class Difference {
        final Book book;
        final Spot here,there;
        final boolean download;
        Difference(Book b,Spot local,Spot remote,boolean offline){
            book=b;here=local;there=remote;download=offline;
        }
    }
    final Map<String,Difference> choices=new LinkedHashMap<>();
    private final Map<String,JSONObject> progress=new HashMap<>();
    private void progressList()throws Exception{
        JSONObject me=json("api/me",null);
        if(!user.equals(me.getString("id")))throw new Failure(401);
        JSONArray list=me.getJSONArray("mediaProgress");
        progress.clear();choices.clear();
        for(int i=0;i<list.length();i++){
            JSONObject row=list.getJSONObject(i);
            if(row.isNull("episodeId"))progress.put(row.getString("libraryItemId"),row);
        }
    }
    private Spot spot(Book b,JSONObject row)throws Exception{
        if(row==null)return new Spot(0,false);
        boolean done=row.getBoolean("isFinished");
        double time=row.optDouble("currentTime",done?0:Double.NaN);
        if(!(time>=0&&time<1e10))throw new IOException("Invalid progress");
        return new Spot(done?b.duration:Math.min(b.duration,Math.round(time*1000)),done);
    }
    private Spot latest(Book b)throws Exception{
        try{
            JSONObject row=json("api/me/progress/"+segment(ids.get(b.id)),null);
            revision.set(row.optLong("lastUpdate",0));
            return spot(b,row);
        }catch(Failure error){if(error.status==404){revision.set(0L);return new Spot(0,false);}throw error;}
    }
    // Use a date-only PATCH so an edit cannot rewind audio or move an EPUB.
    boolean saveFinish(Book b,long expected,long revision,long stamp)throws Exception{
        if(jelly||!b.done||!ids.containsKey(b.id)||stamp==0||stamp>System.currentTimeMillis()+86400000L)
            return false;
        String path="api/me/progress/"+segment(ids.get(b.id));
        JSONObject before=json(path,null);
        if(!before.optBoolean("isFinished")||before.optLong("finishedAt")!=expected||
                before.getLong("lastUpdate")!=revision)return false;
        this.revision.set(revision);
        patch(path,new JSONObject().put("finishedAt",stamp));
        JSONObject after=json(path,null);
        return after.optBoolean("isFinished")&&after.optLong("finishedAt")==stamp;
    }
    int readingPlace(Book b)throws Exception{
        try{
            JSONObject row=json("api/me/progress/"+segment(ids.get(b.id)),null);
            double value=row.isNull("ebookProgress")?0:row.getDouble("ebookProgress");
            if(!(value>=0&&value<=1))throw new IOException("Invalid reading progress");
            return (int)Math.round(value*1000000);
        }catch(Failure error){if(error.status==404)return 0;throw error;}
    }
    // Partial PATCH. Keep audio and any location used by the server's own reader intact.
    boolean saveReading(Book b,int expected,int value)throws Exception{
        if(jelly||value<0||value>1000000)throw new IOException("Invalid bookmark");
        int current=readingPlace(b);
        if(Math.abs(current-value)<=1)return true;
        if(Math.abs(current-expected)>1)return false;
        patch("api/me/progress/"+segment(ids.get(b.id)),new JSONObject().put("ebookProgress",value/1000000d));
        return Math.abs(readingPlace(b)-value)<=1;
    }
    void patch(String path,JSONObject data)throws IOException{
        if(friends()){
            try{
                if(revision.get()==null)throw new IOException("Refresh your position");
                request(path,data.put("revision",revision.get()));
                return;
            }catch(JSONException e){throw new IOException(e);}
        }
        HttpURLConnection c=connection(base+path);
        try{
            c.setRequestMethod("PATCH");c.setDoOutput(true);
            c.setRequestProperty("Content-Type","application/json");
            try(OutputStream out=c.getOutputStream()){out.write(data.toString().getBytes(StandardCharsets.UTF_8));}
            int status=c.getResponseCode();
            if(status<200||status>=300)throw new Failure(status);
        }finally{c.disconnect();}
    }
    private void publish(Book b,Spot local)throws Exception{
        patch("api/me/progress/"+segment(ids.get(b.id)),new JSONObject()
            .put("duration",b.duration/1000.0).put("currentTime",local.pos/1000.0)
            .put("progress",local.done?1.0:(double)local.pos/b.duration).put("isFinished",local.done));
    }
    private void cache(Book b,Spot local,Spot base,long played){
        b.pos=local.pos;b.done=local.done;b.played=played;
        String value=local.encode()+","+played+(base==null?"":","+base.encode()+("Audiobookshelf".equals(b.from)?",remote":""));
        if(!value.equals(places.get(b.id)))places.put(b.id,value);
    }
    private Spot baseline(String key){
        String value=places.get(key);
        if(value==null)return null;
        String[] fields=value.split(",");
        return fields.length>=5?new Spot(Long.parseLong(fields[3]),Boolean.parseBoolean(fields[4])):null;
    }
    private void merge(Book b,Spot remote,boolean fresh)throws Exception{
        Spot local=new Spot(b.pos,b.done),base=baseline(b.id);
        if(local.matches(remote)||places.get(b.id)==null||base==null&&local.empty()||
            local.matches(base)&&!remote.empty()){
            if(!local.matches(remote)){
                JSONObject item=progress.get(ids.get(b.id));
                b.from="Audiobookshelf";
                b.played=item==null?0:item.optLong("lastUpdate",0);
            }
            cache(b,remote,remote,b.played);choices.remove(b.id);
        }else if(remote.matches(base)||base==null&&remote.empty()){
            if(!fresh){merge(b,latest(b),true);return;}
            publish(b,local);cache(b,local,local,b.played);choices.remove(b.id);
        }else choices.put(b.id,new Difference(b,local,remote,false));
    }
    void resolve(Difference diff,boolean keepDevice)throws Exception{
        Book b=diff.book;
        Spot remote=latest(b);
        if(!remote.matches(diff.there))throw new IOException("Position changed. Refresh and review again.");
        Spot choice=keepDevice?diff.here:remote;
        if(keepDevice)publish(b,choice);
        b.from="";cache(b,choice,choice,System.currentTimeMillis());choices.remove(b.id);
    }
    @Override List<Book> books()throws Exception{
        if(!jelly)progressList();
        List<Book> result=new ArrayList<>();
        Set<String> listed=new HashSet<>();
        JSONArray libs=json(jelly?"UserViews?UserId="+user:"api/libraries",null).getJSONArray(jelly?"Items":"libraries");
        for(int i=0;i<libs.length();i++){
            JSONObject lib=libs.getJSONObject(i);
            if(!jelly&&!lib.optString("mediaType","book").equals("book"))continue;
            String id=segment(lib.getString(jelly?"Id":"id"));
            String type=lib.optString("CollectionType","");
            if(jelly&&!type.isEmpty()&&!Arrays.asList("books","music","audiobooks","mixed").contains(type))continue;
            int start=0;
            for(int page=0;page<1000;page++){
                String url=jelly?"Items?UserId="+user+"&ParentId="+id+"&Recursive=true&IncludeItemTypes=Audio,AudioBook&Fields=Chapters&SortBy=SortName&Limit=100&StartIndex="+start:
                    "api/libraries/"+id+"/items?limit=100&minified=1&page="+page;
                JSONObject response=json(url,null);
                JSONArray items=response.getJSONArray(jelly?"Items":"results");
                for(int j=0;j<items.length();j++){
                    Book b=summary(items.getJSONObject(j));
                    if(b!=null&&listed.add(b.id))result.add(b);
                }
                start+=items.length();
                if(items.length()==0||start>=response.optInt(jelly?"TotalRecordCount":"total",start))break;
            }
        }
        // Prepared tracks are still needed for downloads after a shelf refresh.
        ids.keySet().retainAll(listed);
        rows.keySet().retainAll(listed);
        for(String path:urls.keySet()){
            String id=path.substring("audio/".length(),path.lastIndexOf('/'));
            if(!listed.contains(id))urls.remove(path);
        }
        Collections.sort(result,(a,b)->Long.compare(b.done?0:b.played,a.done?0:a.played));return result;
    }
    static String primaryEpub(JSONObject media){
        JSONObject f=media.optJSONObject("ebookFile");
        if(f==null)return "";
        JSONObject meta=f.optJSONObject("metadata");
        String format=f.optString("ebookFormat","");
        if(format.isEmpty()&&meta!=null)format=meta.optString("ext",meta.optString("filename",""));
        String ino=f.isNull("ino")?"":f.optString("ino","");
        return (format.equalsIgnoreCase("epub")||format.toLowerCase(Locale.ROOT).endsWith(".epub"))
            &&ino.matches("[a-zA-Z0-9_-]{1,255}")?ino:"";
    }
    private Book summary(JSONObject item)throws Exception{
        String id=segment(item.getString(jelly?"Id":"id")),key=stable(id);
        JSONObject media=jelly?item:item.getJSONObject("media");
        JSONObject meta=jelly?item:media.getJSONObject("metadata");
        double seconds=jelly?item.optDouble("RunTimeTicks",0)/1e7:media.optDouble("duration",0);
        if(seconds<=0&&jelly)return null;
        seconds=Math.max(1,seconds);
        JSONObject row=new JSONObject().put("id",key).put("title",meta.optString(jelly?"Name":"title","Untitled"))
            .put("author",meta.optString(jelly?"AlbumArtist":"authorName","")).put("duration",seconds)
            .put("narrator",meta.optString("narratorName",""))
            .put("series",meta.optString(jelly?"Album":"seriesName","").replaceFirst("\\s*#[0-9.]+$",""))
            .put("cover",true).put("tracks",new JSONArray().put(seconds)).put("chapters",new JSONArray());
        if(!jelly)row.put("hasEpub",!primaryEpub(media).isEmpty()||"epub".equalsIgnoreCase(media.optString("ebookFileFormat","")));
        JSONArray genres=meta.optJSONArray(jelly?"Genres":"genres");
        if(genres!=null&&genres.length()>0)row.put("genre",genres.optString(0,""));
        String series=meta.optString("seriesName","");
        if(series.matches(".*#[0-9.]+$"))row.put("volume",series.substring(series.lastIndexOf('#')+1));
        JSONObject data=item.optJSONObject(jelly?"UserData":"userMediaProgress");
        if(data!=null)row.put("pos",jelly?data.optLong("PlaybackPositionTicks")/10000:Math.round(data.optDouble("currentTime",0)*1000))
            .put("done",data.optBoolean(jelly?"Played":"isFinished"));
        String local=places.get(key);
        if(local!=null){
            String[] fields=local.split(",");
            if(fields.length>5&&fields[5].equals("remote"))row.put("from","Audiobookshelf");
            row.put("pos",Long.parseLong(fields[0])).put("done",Boolean.parseBoolean(fields[1])).put("played",Long.parseLong(fields[2]));
        }
        ids.put(key,id);rows.put(key,row);
        if(jelly){
            urls.put("audio/"+key+"/0","Audio/"+id+"/stream?static=true");
            row.put("chapters",chapters(item.optJSONArray("Chapters")));
        }
        if(!jelly){
            JSONObject server=progress.get(id);
            if(server!=null){
                if(local==null)row.put("played",server.optLong("lastUpdate"));
                if(server.optBoolean("isFinished"))row.put("finishedAt",server.optLong("finishedAt"))
                    .put("finishRevision",server.optLong("lastUpdate"));
            }
            Book b=new Book(row);
            if(seconds>1)merge(b,spot(b,server),false);
            return b;
        }
        return new Book(row);
    }
    private JSONArray chapters(JSONArray input)throws JSONException{
        JSONArray list=new JSONArray();
        if(input!=null)for(int i=0;i<input.length();i++){
            JSONObject p=input.getJSONObject(i);
            list.put(new JSONObject().put("title",p.optString(jelly?"Name":"title","Chapter "+(i+1)))
                .put("at",jelly?p.optDouble("StartPositionTicks",0)/1e7:p.optDouble("start",0)));
        }
        return list;
    }
    @Override Book prepare(Book b)throws Exception{
        if(jelly)return b;
        String id=ids.get(b.id);
        JSONObject media=json("api/items/"+id+"?expanded=1",null).getJSONObject("media");
        JSONArray files=media.optJSONArray("audioFiles");
        if(files==null||files.length()==0)files=media.getJSONArray("tracks");
        List<JSONObject> sorted=new ArrayList<>();
        for(int i=0;i<files.length();i++)if(!files.getJSONObject(i).optBoolean("exclude"))sorted.add(files.getJSONObject(i));
        Collections.sort(sorted,(a,c)->Integer.compare(a.optInt("index"),c.optInt("index")));
        JSONArray durations=new JSONArray();double sum=0;
        for(JSONObject f:sorted){
            urls.put("audio/"+b.id+"/"+durations.length(),"api/items/"+id+"/file/"+segment(String.valueOf(f.get("ino"))));
            double duration=f.getDouble("duration");durations.put(duration);sum+=duration;
        }
        String epub=primaryEpub(media);
        Book ready=new Book(rows.get(b.id).put("epub",epub).put("hasEpub",!epub.isEmpty()).put("pos",b.pos).put("done",b.done).put("duration",sum)
            .put("tracks",durations).put("chapters",chapters(media.optJSONArray("chapters"))));
        merge(ready,latest(ready),true);
        return ready;
    }
    @Override String asset(String path){return base+urls.get(path);}
    void downloadEpub(Book b,File target)throws IOException{
        String id=ids.get(b.id);
        if(jelly||id==null)throw new IOException("No server book");
        String path="api/items/"+segment(id)+"/file/"+segment(b.source.optString("epub",""));
        HttpURLConnection c=connection(base+path);
        try{
            int code=c.getResponseCode();
            if(code!=200)throw new Failure(code);
            if(c.getContentLengthLong()>Epub.MAX_FILE)throw new IOException("Large EPUB");
            try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(target)){
                int count=0,n;
                byte[] buf=new byte[32768];
                while((n=in.read(buf))!=-1){
                    if((count+=n)>Epub.MAX_FILE)throw new IOException("Large EPUB");
                    out.write(buf,0,n);
                }
            }
        }finally{c.disconnect();}
    }
    @Override byte[] cover(Book b)throws IOException{
        String id=ids.get(b.id);
        if(id==null)throw new IOException("Unknown book");
        return request(jelly?"Items/"+id+"/Images/Primary?maxWidth=600":"api/items/"+id+"/cover?width=800&format=jpeg",null);
    }
    @Override String post(String path,String data){
        if(friends()&&path.equals("leave"))try{request("logout",new JSONObject());}catch(IOException ignored){}
        return "{}";
    }
    @Override void save(Book b,long pos,boolean done)throws IOException{
        if(jelly){
            b.pos=pos;b.done=done;places.put(b.id,pos+","+done+","+System.currentTimeMillis());return;
        }
        Spot local=new Spot(Math.max(0,Math.min(pos,b.duration)),done),base=baseline(b.id);
        long now=System.currentTimeMillis();
        b.from="";cache(b,local,base,now);
        try{
            Spot remote=latest(b);
            if(!local.matches(remote)){
                if(!remote.matches(base)){
                    choices.put(b.id,new Difference(b,local,remote,false));
                    b.stale=true;throw new IOException("Choose a position in the library");
                }
                publish(b,local);
            }
            cache(b,local,local,now);
        }catch(IOException e){throw e;}catch(Exception e){throw new IOException(e);}
    }
}

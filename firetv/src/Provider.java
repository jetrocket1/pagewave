package app.pagewave.tv;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.json.*;

// Direct providers run entirely on the device. Passwords are used once for
// login. A session remains in memory until the user leaves or the process ends.
final class Provider extends Connect {
    interface Places {String get(String id);void put(String id,String value);}
    final boolean jelly;
    private final Places places;
    private String user, auth="", refresh="";
    private final String device;
    private final Map<String,String> ids=new ConcurrentHashMap<>(), urls=new ConcurrentHashMap<>();
    private final Map<String,JSONObject> rows=new HashMap<>();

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
        JSONObject result=json(jelly?"Users/AuthenticateByName":"login",credentials);
        if(jelly){
            user=segment(result.getJSONObject("User").getString("Id"));
            auth=segment(result.getString("AccessToken"));
        }else absTokens(result);
    }
    private void absTokens(JSONObject json)throws Exception{
        JSONObject u=json.getJSONObject("user");
        user=segment(u.getString("id"));
        auth=u.optString("accessToken",u.optString("token",""));
        refresh=u.optString("refreshToken",refresh);
        if(auth.isEmpty()||auth.contains("\n")||auth.contains("\r"))throw new Failure(401);
    }
    private synchronized HttpURLConnection open(String url)throws IOException{
        if(!url.startsWith(base))throw new IOException("Server mismatch");
        HttpURLConnection c=super.connection(url);
        c.setConnectTimeout(6500);c.setReadTimeout(15000);
        if(jelly)c.setRequestProperty("Authorization","MediaBrowser Client=\"Pagewave\", Device=\"Android\", DeviceId=\""+device+
            "\", Version=\"1.0\""+(auth.isEmpty()?"":", Token=\""+auth+"\""));
        else if(!auth.isEmpty())c.setRequestProperty("Authorization","Bearer "+auth);
        return c;
    }
    private long refreshed=System.nanoTime();
    @Override synchronized HttpURLConnection connection(String url)throws IOException{
        if(!jelly&&!refresh.isEmpty()&&System.nanoTime()-refreshed>540000000000L){
            try{absTokens(json("auth/refresh",new JSONObject()));refreshed=System.nanoTime();}
            catch(Exception ex){throw new Failure(401);}
        }
        return open(url);
    }
    private byte[] request(String path,JSONObject body)throws IOException{
        HttpURLConnection c=path.equals("auth/refresh")?open(base+path):connection(base+path);
        try{
            if(body!=null){
                if(!jelly)c.setRequestProperty("x-return-tokens","true");
                if(path.equals("auth/refresh"))c.setRequestProperty("x-refresh-token",refresh);
                c.setRequestProperty("Content-Type","application/json");
                c.setDoOutput(true);
                try(OutputStream out=c.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}
            }
            if(c.getResponseCode()!=200)throw new Failure(c.getResponseCode());
            try(InputStream in=c.getInputStream()){
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                byte[] buf=new byte[16384];int n;
                while((n=in.read(buf))!=-1){
                    if(out.size()+n>12582912)throw new IOException("Response too large");
                    out.write(buf,0,n);
                }
                return out.toByteArray();
            }
        }finally{c.disconnect();}
    }
    private JSONObject json(String path,JSONObject body)throws Exception{
        return new JSONObject(new String(request(path,body),StandardCharsets.UTF_8));
    }
    private String stable(String id){
        return UUID.nameUUIDFromBytes((base+"|"+jelly+"|"+user+"|"+id).getBytes(StandardCharsets.UTF_8)).toString();
    }
    @Override List<Book> books()throws Exception{
        List<Book> result=new ArrayList<>();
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
                    if(b!=null)result.add(b);
                }
                start+=items.length();
                if(items.length()==0||start>=response.optInt(jelly?"TotalRecordCount":"total",start))break;
            }
        }
        Collections.sort(result,(a,b)->Long.compare(b.done?0:b.played,a.done?0:a.played));return result;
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
            .put("cover",true).put("tracks",new JSONArray().put(seconds)).put("chapters",new JSONArray());
        JSONObject data=item.optJSONObject(jelly?"UserData":"userMediaProgress");
        if(data!=null)row.put("pos",jelly?data.optLong("PlaybackPositionTicks")/10000:Math.round(data.optDouble("currentTime",0)*1000))
            .put("done",data.optBoolean(jelly?"Played":"isFinished"));
        String local=places.get(key);
        if(local!=null){
            String[] fields=local.split(",");
            row.put("pos",Long.parseLong(fields[0])).put("done",Boolean.parseBoolean(fields[1])).put("played",Long.parseLong(fields[2]));
        }
        ids.put(key,id);rows.put(key,row);
        if(jelly){
            urls.put("audio/"+key+"/0","Audio/"+id+"/stream?static=true");
            row.put("chapters",chapters(item.optJSONArray("Chapters")));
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
        return new Book(rows.get(b.id).put("pos",b.pos).put("done",b.done).put("duration",sum)
            .put("tracks",durations).put("chapters",chapters(media.optJSONArray("chapters"))));
    }
    @Override String asset(String path){return base+urls.get(path);}
    @Override byte[] cover(Book b)throws IOException{
        String id=ids.get(b.id);
        return request(jelly?"Items/"+id+"/Images/Primary?maxWidth=600":"api/items/"+id+"/cover?width=600",null);
    }
    @Override String post(String path,String data){return "{}";}
    @Override void save(Book b,long pos,boolean done){
        b.pos=pos;b.done=done;
        places.put(b.id,pos+","+done+","+System.currentTimeMillis());
    }
}

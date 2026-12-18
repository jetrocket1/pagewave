package app.pagewave.tv;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

// Used by the Activity and the Windows loopback integration test.
class Connect {
    final String base, token, media;
    Connect(String server){base=server;token=media="";}
    Book prepare(Book b)throws Exception{return b;}
    HttpURLConnection connection(String url)throws IOException{
        HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection(Proxy.NO_PROXY);
        c.setUseCaches(false);
        c.setInstanceFollowRedirects(false);return c;
    }
    byte[] cover(Book b)throws IOException{return fetch(asset("cover/"+b.id),null,6291456);}
    static String discover(){
        try(DatagramSocket socket=new DatagramSocket(46328)){
            long end=System.nanoTime()+4500000000L;
            socket.setSoTimeout(4600);
            while(System.nanoTime()<end){
                DatagramPacket packet=new DatagramPacket(new byte[64],64);
                socket.receive(packet);
                String ip=packet.getAddress().getHostAddress();
                if(homeAddress(ip)&&new String(packet.getData(),0,packet.getLength(),StandardCharsets.US_ASCII).equals("Pagewave Connect 1"))return ip;
            }
        }catch(IOException ignored){}
        return null;
    }

    static boolean homeAddress(String address) {
        String[] groups = address.split("\\.", -1);
        if (groups.length != 4) return false;
        for (String s : groups)
            if (!s.matches("0|[1-9][0-9]{0,2}") || Integer.parseInt(s) > 255) return false;
        int a = Integer.parseInt(groups[0]), b = Integer.parseInt(groups[1]);
        return a == 10 || a == 192 && b == 168 || a == 172 && b >= 16 && b < 32;
    }

    static String server(String ip) {
        if (!homeAddress(ip)) throw new IllegalArgumentException();
        return "http://" + ip + ":46327/tv/";
    }

    Connect(String base, String token, String media) {
        if (!token.matches("[A-F0-9]{64}") || !media.matches("[A-F0-9]{48}"))
            throw new IllegalArgumentException();
        this.base = base;
        this.token = token;
        this.media = media;
    }

    String pairingState() {
        return "pc|"+base+"|"+token+"|"+media;
    }
    static Connect paired(String saved,String host) {
        String[] fields=saved.split("\\|",-1);
        if(fields.length!=4||!"pc".equals(fields[0])||!server(host).equals(fields[1]))
            throw new IllegalArgumentException("Pairing address changed");
        return new Connect(fields[1],fields[2],fields[3]);
    }

    static final class Failure extends IOException {
        final int status;
        Failure(int status) { super("Connect " + status); this.status = status; }
    }

    static byte[] readResponse(HttpURLConnection c,int limit)throws IOException {
        int status=c.getResponseCode();
        if(status!=200)throw new Failure(status);
        long size=c.getContentLengthLong();
        if(size>limit)throw new IOException("Response too large");
        try(InputStream in=c.getInputStream()){
            if(size>=0&&c.getContentEncoding()==null){
                byte[] data=new byte[(int)size];
                new DataInputStream(in).readFully(data);
                return data;
            }
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            byte[] buf=new byte[16384];
            int n;
            while((n=in.read(buf))!=-1){
                if(out.size()+n>limit)throw new IOException("Response too large");
                out.write(buf,0,n);
            }
            return out.toByteArray();
        }
    }
    String deviceKind="Pagewave Connect";
    static byte[] fetch(String url, String body, int limit) throws IOException {
        return fetch(url,body,limit,null);
    }
    private static byte[] fetch(String url,String body,int limit,String device)throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection(Proxy.NO_PROXY);
        c.setConnectTimeout(4500);
        c.setReadTimeout(6500);
        c.setUseCaches(false);
        c.setInstanceFollowRedirects(false);
        try {
            if (body != null) {
                byte[] data = body.getBytes(StandardCharsets.UTF_8);
                c.setRequestProperty("Content-Type", "text/plain");
                if(device!=null)c.setRequestProperty("X-Pagewave-Device",device);
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(data.length);
                try (OutputStream out = c.getOutputStream()) { out.write(data); }
            }
            return readResponse(c,limit);
        } finally { c.disconnect(); }
    }

    static Connect pair(String base, String code) throws Exception {
        if (!code.matches("[0-9]{6}")) throw new IllegalArgumentException();
        JSONObject json = new JSONObject(new String(fetch(base+"pair", code, 1024), StandardCharsets.UTF_8));
        return new Connect(base, json.getString("session"), json.getString("media"));
    }

    String post(String path, String data) throws IOException {
        return new String(fetch(base + path, token + ":" + data, 8388608,deviceKind), StandardCharsets.UTF_8);
    }

    volatile String listener="";
    final Map<String,String> listeners=new LinkedHashMap<>(),nicknames=new HashMap<>(),tones=new HashMap<>();
    final Map<String,String> rooms=new HashMap<>();
    final Set<String> dimmed=new HashSet<>();
    String personalKey(){return base+"|"+listener;}
    static long fitTime(Book b){return fitTime(b,b.speed);}
    static long fitTime(Book b,float speed){
        long boundary=b.duration;
        for(long start:b.chapters.length>1?b.chapters:b.tracks)if(start>b.pos){boundary=start;break;}
        return Math.round((boundary-b.pos)/(double)speed);
    }
    static Book fit(List<Book> books,int minutes){return fit(books,minutes,b->b.speed);}
    static Book fit(List<Book> books,int minutes,java.util.function.Function<Book,Float> speed){
        Book found=null;long longest=0;
        for(Book b:books)if(!b.done){
            long next=fitTime(b,speed.apply(b));
            if(next>longest&&next<=minutes*60000L){found=b;longest=next;}
        }
        return found;
    }
    static Book lead(List<Book> books){
        Book best=null;
        for(Book b:books)if(!b.done&&!b.source.optBoolean("dnf")&&b.pos>0&&(best==null||best.played<b.played))best=b;
        if(best!=null)return best;
        Book finished=null;
        for(Book b:books)if(b.done&&b.source.has("volume")&&(finished==null||b.played>finished.played))finished=b;
        if(finished!=null){
            Book next=nextVolume(books,finished);
            if(next!=null)return next;
        }
        for(Book b:books)if(!b.done&&!b.source.optBoolean("dnf"))return b;
        return books.get(0);
    }
    static boolean offer(Book b,long now){
        return b.pos>0&&b.pos<b.duration&&!b.done&&!b.stale&&!b.from.isEmpty()&&now-b.played>=-300000&&now-b.played<=604800000;
    }
    static String prompt(String tone,Book b,long now){
        if(offer(b,now))return "Last heard on "+b.from;
        long days=(now-b.played)/86400000;
        if("Minimal".equals(tone))return b.author;
        if(b.played>0&&days>=2&&b.pos>0&&!b.done)return "Welcome back after "+days+" days away.";
        if("Adventurous".equals(tone))return "Ready for the next adventure?";
        if("Playful".equals(tone))return "Just one more chapter?";
        return b.pos>0&&!b.done?"Settle in. Your place is saved.":"Make yourself comfortable.";
    }
    static String greeting(String name,String tone,int hour){
        String time=hour<12?"morning":hour<18?"afternoon":"evening";
        String hello="Minimal".equals(tone)?"Hello":"Adventurous".equals(tone)?"Onward":"Playful".equals(tone)?"Hey":"Good "+time;
        return hello+(name.isEmpty()?"":", "+name);
    }
    final Map<String,String> avatars=new HashMap<>();
    final Set<String> photos=new HashSet<>(),children=new HashSet<>();
    byte[] portrait(String id) throws IOException {
        if(!photos.contains(id))throw new IOException("No profile photo");
        return fetch(base+"portrait/"+id,token+":",262144);
    }
    boolean chooseListener() throws Exception {
        if(!listener.isEmpty())return false;
        rooms.clear();dimmed.clear();listeners.clear();avatars.clear();children.clear();photos.clear();
        JSONArray rows;
        try{rows=new JSONArray(post("profiles",""));}
        catch(Failure e){if(e.status==404){listener="legacy";return false;}throw e;}
        for(int i=0;i<rows.length();i++){
            JSONObject item=rows.getJSONObject(i);
            String id=item.getString("id");
            if(!id.matches("owner|[a-f0-9-]{36}"))throw new IOException("Invalid listener");
            listeners.put(id,item.getString("name"));
            rooms.put(id,item.optString("room","day"));
            if(item.optBoolean("night"))dimmed.add(id);
            nicknames.put(id,item.optString("nickname",listeners.get(id)));
            tones.put(id,item.optString("tone","Cosy"));
            avatars.put(id,item.optString("avatar",id.equals("owner")?"library":"phones"));
            if(item.optBoolean("photo"))photos.add(id);
            if(item.optBoolean("child"))children.add(id);
        }
        if(listeners.isEmpty())throw new IOException("Pair again for access to profiles.");
        if(listeners.size()>1)return true;
        listener=listeners.keySet().iterator().next();
        return false;
    }
    boolean owner(){return listener.isEmpty()||listener.equals("owner")||listener.equals("legacy");}
    List<Book> books() throws Exception {
        String path=listener.isEmpty()||listener.equals("legacy")?"books":"books/"+listener;
        JSONArray json = new JSONArray(post(path, ""));
        List<Book> result = new ArrayList<>();
        for (int i=0; i<json.length(); i++) result.add(new Book(json.getJSONObject(i)));
        Collections.sort(result, (a,b) -> Long.compare(b.done ? 0 : b.played, a.done ? 0 : a.played));
        return result;
    }

    String asset(String path) { return base + media + "/" + path; }

    // One serial executor owns the acknowledged position. A stale writer stays
    // blocked until the user refreshes the shelf and gets a new Book instance.
    void save(Book book, long position, boolean finished) throws IOException {
        if (book.stale) throw new Failure(409);
        if (book.pos == position && (!finished || book.done)) return;
        try {
            String result = post("position/"+book.id, book.pos+","+position+","+(finished ? 1 : 0));
            book.pos = Long.parseLong(result);book.from="";book.played=System.currentTimeMillis();
            book.done = finished;
        } catch (Failure e) {
            if (e.status == 409) book.stale = true;
            throw e;
        }
    }

    // Keep in step with Welcome.nextPart. Recommendations can skip gaps, autoplay cannot.
    private static final java.util.regex.Pattern GRAPHIC=java.util.regex.Pattern.compile(
        "\\b(?:graphic[\\s-]*audio|dramati[sz]ed\\s+adaptation)\\b");
    private static final java.util.regex.Pattern PART=java.util.regex.Pattern.compile(
        "\\b(?:part|pt)\\.?\\s*#?\\s*(\\d{1,2})(?:\\s*(?:of|/)\\s*(\\d{1,2}))?\\b|\\b(\\d{1,2})\\s*(?:of|/)\\s*(\\d{1,2})\\b(?![./]\\d)");
    private static String partKey(String value){
        return value.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+"," ");
    }
    private static final class Part {
        String base,series;
        int number,total;
        Part(Book b){
            String title=partKey(b.title);
            series=partKey(b.source.optString("series",""));
            if(!GRAPHIC.matcher(title).find()&&!GRAPHIC.matcher(series).find())return;
            java.util.regex.Matcher match=PART.matcher(title);
            if(!match.find()||(match.start()>0&&"./".indexOf(title.charAt(match.start()-1))>=0))return;
            int group=match.group(1)==null?3:1;
            number=Integer.parseInt(match.group(group));
            total=match.group(group+1)==null?0:Integer.parseInt(match.group(group+1));
            if(match.find()||number==0||(total>0&&number>total))return;
            String text=GRAPHIC.matcher(match.replaceAll("")).replaceAll("");
            text=partKey(text.replaceAll("[()\\[\\]:,;.\\s–—-]+"," "));
            if(!text.isEmpty())base=text;
        }
    }
    static Book nextPart(List<Book> books,Book b){
        Part from=new Part(b);
        if(from.base==null||from.number==from.total)return null;
        Book next=null;
        for(Book candidate:books){
            if(candidate.id.equals(b.id)||!partKey(b.author).equals(partKey(candidate.author))
                    ||!from.series.equals(partKey(candidate.source.optString("series",""))))continue;
            Part to=new Part(candidate);
            if(!from.base.equals(to.base)||to.number!=from.number+1||
                    (from.total>0&&to.total>0&&from.total!=to.total))continue;
            if(next!=null)return null;
            next=candidate;
        }
        return next==null||next.stale||next.done||next.source.optBoolean("dnf")?null:next;
    }

    static Book nextVolume(List<Book> books,Book b){
        String series=b.source.optString("series","");
        double number=b.source.optDouble("volume",Double.NaN),best=Double.MAX_VALUE;
        Book next=null;
        if(!series.isEmpty())for(Book candidate:books){
            double n=candidate.source.optDouble("volume",Double.NaN);
            if(!candidate.done&&!candidate.source.optBoolean("dnf")&&!candidate.id.equals(b.id)&&series.equalsIgnoreCase(candidate.source.optString("series",""))&&n>number&&n<best){
                best=n;next=candidate;
            }
        }
        return next;
    }
    static String awards(List<Book> books,Map<String,?> log){
        long night=0,fast=0,longest=0,fantasy=0;
        Map<String,Long> totals=new HashMap<>();
        Set<String> genres=new HashSet<>(),finished=new HashSet<>(),series=new HashSet<>();
        boolean sequels=false;
        for(Map.Entry<String,?> e:log.entrySet()){
            String k=e.getKey();
            if(k.startsWith("finish:"))finished.add(k.substring(k.lastIndexOf(':')+1));
            if(!(e.getValue() instanceof Long))continue;
            long ms=(Long)e.getValue();
            if(k.startsWith("book:")){
                String id=k.substring(k.lastIndexOf(':')+1);
                totals.put(id,totals.getOrDefault(id,0L)+ms);
            }else if(k.startsWith("long:"))longest=Math.max(longest,ms);
            else if(k.startsWith("fast:"))fast+=ms;
            else if(k.startsWith("hour:")){
                int hour=Integer.parseInt(k.substring(k.lastIndexOf(':')+1));
                if(hour>=21||hour<6)night+=ms;
            }
        }
        for(Book b:books){
            String genre=b.source.optString("genre","").trim().toLowerCase(Locale.ROOT);
            String name=b.source.optString("series","").trim().toLowerCase(Locale.ROOT);
            if(!genre.isEmpty()&&totals.containsKey(b.id)){
                genres.add(genre);
                if(genre.contains("fantasy"))fantasy+=totals.get(b.id);
            }
            if(!name.isEmpty()&&finished.contains(b.id)&&!series.add(name))sequels=true;
        }
        boolean[] earned={night>=1800000,fantasy>=1800000,fast>=1800000,sequels,longest>=3600000,genres.size()>=3};
        String[] titles={"Night Owl  ·  30 min at night","Fantasy Explorer  ·  30 min","Speed Reader  ·  30 min at 1.5×+","Series Devourer  ·  2 volumes","Marathon Listener  ·  1 hour","World Traveller  ·  3 genres"};
        StringBuilder result=new StringBuilder();
        for(int i=0;i<titles.length;i++)result.append(earned[i]?"★  ":"☆  ").append(titles[i]).append("\n\n");
        return result.toString().trim();
    }

    static final class Wrapped {
        long total,longest;
        int finished,days;
        final Map<String,Long> authors=new TreeMap<>(),voices=new TreeMap<>(),series=new TreeMap<>(),hours=new TreeMap<>(),week=new TreeMap<>();
        final Map<String,String> journal=new TreeMap<>(Collections.reverseOrder());
        private void add(Map<String,Long> values,String k,long n){
            if(!k.trim().isEmpty())values.put(k,values.getOrDefault(k,0L)+n);
        }
        static String top(Map<String,Long> values){
            return values.isEmpty()?"—":Collections.max(values.entrySet(),Map.Entry.comparingByValue()).getKey();
        }
        static String time(long ms){
            if(ms<60000)return ms/1000+" sec";
            return (ms>=3600000?ms/3600000+" hr ":"")+ms/60000%60+" min";
        }
        Wrapped(List<Book> books,Map<String,?> log,String period){
            Map<String,Book> titles=new HashMap<>();
            for(Book b:books)titles.put(b.id,b);
            for(Map.Entry<String,?> e:log.entrySet()){
                String k=e.getKey();
                if(k.startsWith("finish:")&&e.getValue() instanceof String){
                    String date=(String)e.getValue();
                    if(date.startsWith(period)){
                        finished++;
                        Book b=titles.get(k.substring(k.lastIndexOf(':')+1));
                        journal.put(date,journal.getOrDefault(date,"")+"\nFinished · "+(b==null?"Book removed":b.title));
                    }
                    continue;
                }
                if(!(e.getValue() instanceof Long))continue;
                long n=(Long)e.getValue();
                if(k.startsWith("book:"+period)){
                    String date=k.substring(5,15);
                    Book b=titles.get(k.substring(16));
                    if(b==null)continue;
                    add(authors,b.author,n);add(voices,b.source.optString("narrator",""),n);add(series,b.source.optString("series",""),n);
                    journal.put(date,journal.getOrDefault(date,"")+"\n"+b.title+" · "+time(n));
                }else if(k.startsWith("day:"+period)){
                    total+=n;days++;
                    String date=k.substring(4);
                    Calendar c=Calendar.getInstance();
                    c.set(Integer.parseInt(date.substring(0,4)),Integer.parseInt(date.substring(5,7))-1,Integer.parseInt(date.substring(8)),12,0);
                    add(week,c.getDisplayName(Calendar.DAY_OF_WEEK,Calendar.LONG,Locale.getDefault()),n);
                    journal.put(date," · "+time(n)+journal.getOrDefault(date,""));
                }else if(k.startsWith((period.length()==4?"hour:":"monthHour:")+period+":")){
                    add(hours,k.substring(k.lastIndexOf(':')+1)+":00",n);
                }else if(k.equals("long:"+period)||k.equals("monthLong:"+period))longest=Math.max(longest,n);
            }
        }
        String summary(){
            if(days==0&&finished==0)return "No listens recorded on this device yet.";
            return time(total)+" listened\n"+finished+" finished  ·  "+days+" listening day"+(days==1?"":"s")+"\n\n"+
                "Top author   "+top(authors)+"\nTop narrator   "+top(voices)+"\nTop series   "+top(series)+
                "\nFavourite day   "+top(week)+"\nListening hour   "+top(hours)+"\nLongest session   "+time(longest);
        }
        String timeline(){
            StringBuilder text=new StringBuilder();
            for(Map.Entry<String,String> e:journal.entrySet())text.append(e.getKey()).append(e.getValue()).append("\n\n");
            return text.length()>0?text.toString().trim():"No entries yet.";
        }
    }

    static final class Book {
        final JSONArray marks;
        double rating;
        final JSONObject source;
        final String id, title, author;
        final boolean cover;
        final long duration;
        long played;
        String from;
        final long[] tracks, chapters;
        final String[] names;
        final float speed;
        volatile long pos;
        volatile boolean done, stale;

        Book(JSONObject row) throws JSONException {
            source=row;
            marks=row.optJSONArray("marks")==null?new JSONArray():row.getJSONArray("marks");
            rating=row.optDouble("rating",0);
            id = row.getString("id");
            if (!id.matches("[a-f0-9-]{36}")) throw new JSONException("Invalid book");
            title = row.getString("title");
            author = row.optString("author","");
            cover = row.optBoolean("cover");
            done = row.optBoolean("done");
            played = row.optLong("played");
            from=row.optString("from","");
            duration = Math.round(row.getDouble("duration")*1000);
            pos = row.optLong("pos");
            speed = (float)Math.max(.5, Math.min(2,row.optDouble("speed",1)));
            JSONArray files = row.getJSONArray("tracks"), parts = row.getJSONArray("chapters");
            if (files.length()==0 || duration<1) throw new JSONException("Missing audio");
            tracks = new long[files.length()];
            double offset = 0;
            for (int i=0; i<tracks.length; i++) {
                tracks[i] = Math.round(offset*1000);
                offset += files.getDouble(i);
            }
            names = new String[Math.max(1,parts.length())];
            chapters = new long[names.length];
            names[0] = "Audiobook";
            for (int i=0; i<parts.length(); i++) {
                JSONObject p = parts.getJSONObject(i);
                names[i] = p.optString("title", "Chapter "+(i+1));
                chapters[i] = Math.round(p.getDouble("at")*1000);
            }
        }
        static int at(long[] starts, long millis) {
            int i = Arrays.binarySearch(starts, millis);
            return i >= 0 ? i : Math.max(0,-i-2);
        }
    }
}

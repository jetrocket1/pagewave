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
    static final class History {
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
            if(ticket.isEmpty()||System.nanoTime()-start>600000000000L||!wait.next())
                throw new InterruptedIOException();
            // Only repeat status reads. An interrupted approval is never replayed.
            reply=api.ask(new JSONObject().put("action",poll).put("book",book).put("ticket",ticket));
        }
        return reply.put("ticket",ticket);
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
    static List<JSONObject> filter(JSONObject gaps,JSONObject activity,String tab){
        List<JSONObject> active=rows(activity);
        if("activity".equals(tab))return active;
        Set<String> ids=new HashSet<>();
        for(JSONObject item:active)ids.add(item.optString("book"));
        List<JSONObject> list=new ArrayList<>();
        for(JSONObject group:rows(gaps)){
            JSONArray books=group.optJSONArray("books");
            if(books==null)continue;
            for(int i=0;i<books.length();i++){
                JSONObject b=books.optJSONObject(i);
                if(b==null||!tab.equals(b.optString("status"))||ids.contains(b.optString("book")))continue;
                try{b.put("series",group.optString("series"));}catch(JSONException ignored){continue;}
                list.add(b);
            }
        }
        return list;
    }
}

package app.pagewave.tv;

import java.util.*;
import org.json.*;

final class BookJournal {
    interface Cache {
        String get(String id);
        void save(String id,String value);
    }
    interface Api {JSONObject send(JSONObject message)throws Exception;}
    private final Cache cache;
    BookJournal(Cache cache){this.cache=cache;}

    JSONObject get(String key)throws JSONException{
        return new JSONObject(cache.get(key));
    }
    static JSONObject note(JSONObject mark,String text,long at)throws JSONException{
        return new JSONObject().put("op","put").put("note",text)
            .put("at",mark==null?at:mark.getLong("at"))
            .put("created",mark==null?System.currentTimeMillis():mark.getLong("created"))
            .put("id",mark==null?UUID.randomUUID().toString():mark.getString("id"));
    }
    // All queues share a lock across Activity recreation. Never hold it
    // while waiting on an HTTP request.
    void change(String key,JSONObject edit)throws JSONException{
        synchronized(BookJournal.class){
            JSONObject state=get(key);
            edit.put("nonce",UUID.randomUUID().toString());
            JSONArray pending=state.optJSONArray("pending");
            if(pending==null)pending=new JSONArray();
            state.put("pending",pending.put(edit));
            if(edit.getString("op").equals("dnf"))state.put("dnf",edit.getBoolean("value"));
            else{
                JSONArray old=state.optJSONArray("marks"),next=new JSONArray();
                if(old!=null)for(int i=0;i<old.length();i++){
                    JSONObject m=old.getJSONObject(i);
                    if(!edit.getString("id").equals(m.getString("id")))next.put(m);
                }
                if(edit.getString("op").equals("put"))next.put(edit);
                state.put("marks",next);
            }
            cache.save(key,state.toString());
        }
    }
    void sync(Map<String,String> ids,Api api)throws Exception{
        ArrayList<String> keys=new ArrayList<>(ids.keySet());
        for(String key:keys){
            for(int step=0;step<20;step++){
                JSONObject state=get(key);
                JSONArray pending=state.optJSONArray("pending");
                if(pending==null||pending.length()==0)break;
                JSONObject edit=pending.getJSONObject(0);
                JSONArray books=new JSONArray().put(new JSONArray().put(ids.get(key)).put(state.optString("rev","")));
                JSONObject result=api.send(new JSONObject().put("action","journal").put("books",books).put("edit",edit))
                    .getJSONArray("journals").getJSONObject(0);
                synchronized(BookJournal.class){
                    JSONObject latest=get(key);
                    JSONArray queue=latest.getJSONArray("pending");
                    if(queue.length()==0||!queue.getJSONObject(0).getString("nonce").equals(edit.getString("nonce")))break;
                    queue.remove(0);
                    if(queue.length()==0)latest=result;
                    cache.save(key,latest.toString());
                }
            }
        }
        for(int start=0;start<keys.size();start+=16){
            JSONArray books=new JSONArray();
            List<String> batch=keys.subList(start,Math.min(keys.size(),start+16));
            for(String key:batch)books.put(new JSONArray().put(ids.get(key)).put(get(key).optString("rev","")));
            JSONArray results=api.send(new JSONObject().put("action","journal").put("books",books)).getJSONArray("journals");
            if(results.length()!=batch.size())throw new java.io.IOException();
            for(int i=0;i<batch.size();i++){
                String key=batch.get(i);
                if(results.isNull(i))continue;
                synchronized(BookJournal.class){
                    JSONObject latest=get(key);
                    if(latest.has("pending")||!latest.optString("rev","").equals(books.getJSONArray(i).getString(1)))continue;
                    cache.save(key,results.getJSONObject(i).toString());
                }
            }
        }
    }
}

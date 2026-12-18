package app.pagewave.tv;

import java.util.*;
import org.json.*;

public final class BookJournalTest {
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    public static void main(String[] args)throws Exception{
        Map<String,String> store=new HashMap<>();
        BookJournal.Cache cache=new BookJournal.Cache(){
            public String get(String key){return store.getOrDefault(key,"{}");}
            public void save(String key,String value){store.put(key,value);}
        };
        BookJournal device=new BookJournal(cache);
        Map<String,String> ids=Collections.singletonMap("device","abs");
        JSONObject mark=BookJournal.note(null,"Remember",12345);
        device.change("device",mark);
        try{device.sync(ids,msg->{throw new java.io.IOException();});throw new AssertionError();}
        catch(java.io.IOException expected){}
        BookJournal restarted=new BookJournal(cache);
        JSONObject current=restarted.get("device").getJSONArray("marks").getJSONObject(0);
        check(current.getString("nonce").equals(mark.getString("nonce")));
        restarted.change("device",BookJournal.note(current,"Revised",20000));
        restarted.change("device",new JSONObject().put("op","dnf").put("value",true));
        int[] calls={0};
        restarted.sync(ids,msg->{
            check(msg.getJSONArray("books").getJSONArray(0).getString(0).equals("abs"));
            if(!msg.has("edit"))return new JSONObject().put("journals",new JSONArray().put(JSONObject.NULL));
            JSONObject op=msg.getJSONObject("edit");
            if(++calls[0]==2)check(op.getLong("at")==12345&&op.getString("note").equals("Revised"));
            return new JSONObject().put("journals",new JSONArray().put(new JSONObject().put("rev","updated")
                .put("marks",new JSONArray().put(mark)).put("dnf",true)));
        });
        check(calls[0]==3&&!restarted.get("device").has("pending")&&restarted.get("device").getBoolean("dnf"));
        restarted.change("device",new JSONObject().put("op","delete").put("id",mark.getString("id")));
        check(restarted.get("device").getJSONArray("marks").length()==0);
        System.out.println("PASS native bookmark timestamp, offline restart, receipt, edit, delete and DNF");
    }
}

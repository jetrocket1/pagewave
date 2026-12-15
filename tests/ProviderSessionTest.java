package app.pagewave.tv;

import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.*;
import org.json.JSONObject;
import static app.pagewave.tv.FireTest.check;

public final class ProviderSessionTest {
    static final Provider.Places places=new Provider.Places(){
        public String get(String id){return null;}
        public void put(String id,String value){}
    };
    public static void main(String[] args)throws Exception{
        HttpServer server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        AtomicInteger logins=new AtomicInteger(),renewals=new AtomicInteger(),status=new AtomicInteger(200);
        AtomicReference<String> access=new AtomicReference<>("first"),refresh=new AtomicReference<>("abc");
        server.createContext("/",e->{
            String path=e.getRequestURI().getPath(),auth=e.getRequestHeaders().getFirst("Authorization");
            e.getRequestBody().readAllBytes();
            String body="{}";int result=200;
            if(path.equals("/login")){
                logins.incrementAndGet();
                body="{user:{id:'reader',accessToken:'first',refreshToken:'abc'}}";
            }else if(path.equals("/Users/AuthenticateByName")){
                logins.incrementAndGet();
                body="{User:{Id:'reader'},AccessToken:'jelly-session'}";
            }else if(path.equals("/auth/refresh")){
                int n=renewals.incrementAndGet();
                if(auth!=null||!refresh.get().equals(e.getRequestHeaders().getFirst("x-refresh-token")))result=401;
                else if(status.get()!=200)result=status.get();
                else{
                    access.set("new"+n);refresh.set("next"+n);
                    body="{user:{id:'reader',accessToken:'"+access.get()+"',refreshToken:'"+refresh.get()+"'}}";
                }
            }else if(path.equals("/UserViews")&&auth!=null&&auth.contains("jelly-session"))body="{Items:[]}";
            else if(!("Bearer "+access.get()).equals(auth))result=401;
            else if(path.equals("/api/me"))body="{id:'reader',mediaProgress:[]}";
            else if(path.equals("/api/libraries"))body="{libraries:[]}";
            else result=404;
            byte[] bytes=body.getBytes(StandardCharsets.UTF_8);
            e.sendResponseHeaders(result,bytes.length);e.getResponseBody().write(bytes);e.close();
        });
        server.start();
        try{
            String url="http://127.0.0.1:"+server.getAddress().getPort();
            AtomicReference<String> saved=new AtomicReference<>();
            for(boolean jelly:new boolean[]{true,false}){
                Provider direct=new Provider(jelly,url,true,"reader","one-use-pass","device",places);
                direct.remember(saved::set);
                check(!saved.get().contains("one-use-pass"));
                Provider reopened=new Provider(saved.get(),places,saved::set);
                check(reopened.base.equals(url+"/")&&reopened.jelly==jelly&&reopened.books().isEmpty());
            }
            check(logins.get()==2&&renewals.get()==0);
            access.set("expired");
            new Provider(saved.get(),places,saved::set).books();
            check(renewals.get()==1&&saved.get().contains("next1"));
            String aged=new JSONObject(saved.get()).put("issued",0).toString();
            Provider restart=new Provider(aged,places,saved::set);
            status.set(503);
            FireTest.fails(503,()->restart.books());
            check(saved.get().contains("next1"));
            status.set(200);
            restart.books();
            check(saved.get().contains("next3"));
            new Provider(saved.get(),places,saved::set).books();
            check(logins.get()==2&&renewals.get()==3);
            access.set("expired-again");status.set(401);
            FireTest.fails(401,()->new Provider(saved.get(),places,saved::set).books());
            check(renewals.get()==4&&logins.get()==2);
            try{
                new Provider(new JSONObject(saved.get()).put("trustedHttp",false).toString(),places,saved::set);
                throw new AssertionError("HTTP consent required");
            }catch(java.io.IOException expected){}
            System.out.println("Direct session restore, rotation, offline retry and expiry passed");
        }finally{server.stop(0);}
    }
}

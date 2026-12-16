package app.pagewave.tv;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import org.json.JSONObject;

// A direct, trusted home server only. Never reuse a Provider's authentication.
final class ServerHealth {
    static String host(String server){
        try{
            URL u=new URL(server);
            if("http".equals(u.getProtocol())&&u.getPort()==13378&&Connect.homeAddress(u.getHost())
                    &&u.getUserInfo()==null&&u.getQuery()==null&&u.getRef()==null
                    &&(u.getPath().equals("/")||u.getPath().isEmpty()))return u.getHost();
        }catch(MalformedURLException ignored){}
        return null;
    }
    static String state(int port,JSONObject body){
        if(port==13378&&body.opt("isInit") instanceof Boolean)
            return body.optBoolean("isInit")?"Ready":"Setup needed";
        if(port==46328&&body.optString("pagewave").matches("[0-9]{1,4}\\.[0-9]{1,4}\\.[0-9]{1,4}"))
            return "v"+body.optString("pagewave");
        if(port==8790&&body.opt("enabled") instanceof Boolean&&body.opt("authenticated") instanceof Boolean)
            return body.optBoolean("enabled")?"Sign-in enabled":"Sign-in disabled";
        return "Unexpected reply";
    }
    private static String probe(String ip,int port,String path){
        HttpURLConnection c=null;
        try{
            c=(HttpURLConnection)new URL("http://"+ip+":"+port+path).openConnection(Proxy.NO_PROXY);
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(2300);
            c.setReadTimeout(2300);
            if(c.getResponseCode()!=200)return "Unexpected reply";
            return state(port,new JSONObject(new String(Connect.readResponse(c,16384),StandardCharsets.UTF_8)));
        }catch(IOException e){return "Unreachable";}
        catch(Exception e){return "Unexpected reply";}
        finally{if(c!=null)c.disconnect();}
    }
    static String[] check(String ip){
        if(!Connect.homeAddress(ip))throw new IllegalArgumentException();
        ExecutorService pool=Executors.newFixedThreadPool(3);
        String[] result={"Unreachable","Unreachable","Unreachable"};
        try{
            java.util.List<Callable<String>> tasks=java.util.Arrays.asList(
                ()->probe(ip,13378,"/status"),()->probe(ip,46328,"/health"),()->probe(ip,8790,"/api/auth/state"));
            int i=0;
            for(Future<String> reply:pool.invokeAll(tasks,5,TimeUnit.SECONDS)){
                if(!reply.isCancelled())result[i]=reply.get();
                i++;
            }
        }catch(InterruptedException e){Thread.currentThread().interrupt();}
        catch(ExecutionException ignored){}
        finally{pool.shutdownNow();}
        return result;
    }
}

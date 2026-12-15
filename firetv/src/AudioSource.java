package app.pagewave.tv;

import android.media.MediaDataSource;
import java.io.*;
import java.net.*;
import java.security.*;
import java.util.*;

// Android's HTTP player can reject short end-of-file reads when an M4B has
// its index at the end. Give the extractor precise random access instead.
final class AudioSource extends MediaDataSource {
    private final int blockSize;
    private final String url;
    private final Connect client;
    private final LinkedHashMap<Long,byte[]> chunks=new LinkedHashMap<Long,byte[]>(8,.75f,true){
        protected boolean removeEldestEntry(Map.Entry<Long,byte[]> e){return size()>2097152/blockSize;}
    };
    private long length=-1;
    private long correction=-1;
    private boolean inspected;
    private volatile boolean closed;
    AudioSource(Connect client,String source){
        this.client=client;url=source;
        // Providers can serve large M4B indexes in fewer round trips.
        // Connect signs ranges of up to 64 KiB.
        blockSize=client instanceof Provider?262144:65536;
    }

    private byte[] block(long start) throws IOException{
        if(closed)throw new IOException("Closed");
        byte[] bytes=chunks.get(start);
        if(bytes!=null)return bytes;
        // Retry the whole block if the response is truncated or altered.
        int failures=0;
        while(true){
            HttpURLConnection c=client.connection(url);
            try{
                long pos=start;
                c.setConnectTimeout(4500);c.setReadTimeout(6500);
                c.setUseCaches(false);c.setInstanceFollowRedirects(false);
                c.setRequestProperty("Range","bytes="+pos+"-"+(start+blockSize-1));
                c.setRequestProperty("Accept-Encoding","identity");
                if(c.getResponseCode()!=206)throw new IOException("Track unavailable");
                String range=c.getHeaderField("Content-Range");
                if(range==null||!range.matches("bytes [0-9]+-[0-9]+/[0-9]{1,16}"))throw new IOException("Missing audio range");
                long total=Long.parseLong(range.substring(range.indexOf('/')+1));
                int size=(int)Math.min(blockSize,total-start);
                if(size<=0||!range.equals("bytes "+pos+"-"+(start+size-1)+"/"+total)||(length!=-1&&length!=total))
                    throw new IOException("Track changed");
                bytes=new byte[size];
                try(DataInputStream input=new DataInputStream(c.getInputStream())){input.readFully(bytes);}
                if(!(client instanceof Provider)){
                    byte[] digest=MessageDigest.getInstance("SHA-256").digest(bytes);
                    if(!android.util.Base64.encodeToString(digest,android.util.Base64.NO_WRAP).equals(c.getHeaderField("X-Pagewave-Hash")))
                        throw new ProtocolException("Audio block checksum mismatch");
                }
                length=total;
                chunks.put(start,bytes);return bytes;
            }catch(NoSuchAlgorithmException e){
                throw new IOException(e);
            }catch(ProtocolException|EOFException|SocketException|IllegalArgumentException ex){
                if(closed||++failures>=4)throw ex;
                android.util.Log.w("Pagewave","Retrying audio block");
            }finally{c.disconnect();}
        }
    }
    @Override public synchronized long getSize() throws IOException{
        if(length==-1)block(0);
        return length;
    }
    @Override public synchronized int readAt(long pos,byte[] data,int offset,int count) throws IOException{
        if(count==0)return 0;
        if(pos<0||pos>=getSize())return -1;
        if(!inspected){
            correction=AacHeader.correction(length,this::readRaw);
            inspected=true;
        }
        int used=readRaw(pos,data,offset,count);
        // Only patch the bytes returned to the decoder, after verifying the original range.
        if(correction>=pos&&correction-pos<used)data[offset+(int)(correction-pos)]&=~2;
        return used;
    }
    private int readRaw(long pos,byte[] data,int offset,int count)throws IOException{
        int used=0;
        while(used<count&&pos<length){
            int within=(int)(pos%blockSize);
            byte[] bytes=block(pos-within);
            int n=Math.min(count-used,bytes.length-within);
            System.arraycopy(bytes,within,data,offset+used,n);
            pos+=n;used+=n;
        }
        return used;
    }
    @Override public void close(){closed=true;}
}

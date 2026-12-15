package app.pagewave.tv;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

public class AacHeaderTest {
    private static byte[] box(String name,int padding,byte[] data){
        int length=8+padding+data.length;
        ByteBuffer b=ByteBuffer.allocate(length);
        b.putInt(length).put(name.getBytes(StandardCharsets.US_ASCII));
        b.position(8+padding);
        return b.put(data).array();
    }
    private static byte[] descriptor(int tag,byte[] header,byte[] payload){
        return ByteBuffer.allocate(5+header.length+payload.length)
            .put((byte)tag).putInt(0x80808000+header.length+payload.length)
            .put(header).put(payload).array();
    }
    private static byte[] book(int... config){
        byte[] info=new byte[config.length];
        for(int i=0;i<info.length;i++)info[i]=(byte)config[i];
        byte[] decoder=new byte[13];decoder[0]=0x40;decoder[1]=0x15;
        byte[] es=descriptor(3,new byte[3],descriptor(4,decoder,descriptor(5,new byte[0],info)));
        byte[] data=box("stsd",8,box("mp4a",28,box("esds",4,es)));
        for(String name:new String[]{"stbl","minf","mdia","trak","moov"})data=box(name,0,data);
        byte[] ftyp=box("ftyp",0,"M4A ".getBytes(StandardCharsets.US_ASCII));
        byte[] audio=box("mdat",0,new byte[]{0x12,0x12});
        return ByteBuffer.allocate(ftyp.length+audio.length+data.length).put(ftyp).put(audio).put(data).array();
    }
    private static long locate(byte[] bytes)throws Exception{
        return AacHeader.correction(bytes.length,(pos,dst,off,n)->{
            System.arraycopy(bytes,(int)pos,dst,off,n);return n;
        });
    }
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    public static void main(String[] args)throws Exception{
        byte[] broken=book(0x12,0x12),original=broken.clone();
        check(locate(broken)==broken.length-1);
        check(Arrays.equals(original,broken));
        check(locate(book(0x12,0x10))==-1);
        check(locate(book(0x12,0x12,0x00,0x00))==-1);
        check(locate(book(0x12,0x11))==-1);
        check(locate(box("mdat",0,broken))==-1);
        for(int n=0;n<broken.length;n++)check(locate(Arrays.copyOf(broken,n))==-1);
        broken[broken.length-3]=127;
        check(locate(broken)==-1);
        System.out.println("M4B AAC header checks passed");
    }
}

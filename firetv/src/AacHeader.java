package app.pagewave.tv;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

// Some M4Bs have a two-byte AAC-LC AudioSpecificConfig with dependsOnCoreCoder
// set but no room for the required 14-bit delay. Android rejects the whole track.
// Locate that flag in the first audio sample entry. Never search the audio payload.
final class AacHeader {
    interface Reader {int read(long pos,byte[] dest,int offset,int length)throws IOException;}

    static long correction(long length,Reader reader)throws IOException{
        byte[] head=new byte[16];
        long pos=0;
        for(int i=0;i<16&&length-pos>=8;i++){
            if(reader.read(pos,head,0,8)!=8)return -1;
            ByteBuffer box=ByteBuffer.wrap(head);
            long size=box.getInt()&0xffffffffL;
            String type=new String(head,4,4,StandardCharsets.US_ASCII);
            if(i==0&&!type.equals("ftyp"))return -1;
            int header=8;
            if(size==1){
                if(length-pos<16||reader.read(pos+8,head,8,8)!=8)return -1;
                size=box.getLong(8);header=16;
            }
            if(size<header||size>length-pos)return -1;
            if(type.equals("moov")){
                byte[] prefix=new byte[(int)Math.min(size-header,65536)];
                if(reader.read(pos+header,prefix,0,prefix.length)!=prefix.length)return -1;
                int flag=find(ByteBuffer.wrap(prefix),0,size-header,0);
                return flag<0?-1:pos+header+flag;
            }
            if(!type.equals("ftyp")&&!type.equals("free")&&!type.equals("skip")&&
               !type.equals("wide")&&!type.equals("mdat"))return -1;
            pos+=size;
        }
        return -1;
    }

    private static final String[] PATH={"trak","mdia","minf","stbl","stsd","mp4a","esds"};
    private static int find(ByteBuffer b,int start,long end,int level){
        for(int i=start;i+8<=Math.min(end,b.limit());){
            int size=b.getInt(i);
            if(size<8||size>end-i)return -1;
            long next=(long)i+size;
            if(PATH[level].equals(new String(b.array(),i+4,4,StandardCharsets.US_ASCII))){
                if(level==PATH.length-1){
                    if(next>b.limit()||size<12)return -1;
                    return config(b,i+12,(int)next);
                }
                // stsd has a full-box header and entry count. mp4a has a sound sample entry.
                int skip=level==4?8:level==5?28:0;
                int found=find(b,i+8+skip,next,level+1);
                if(found>=0)return found;
            }
            if(next>b.limit())break;
            i=(int)next;
        }
        return -1;
    }

    private static int config(ByteBuffer b,int pos,int end){
        // ES_Descriptor, DecoderConfigDescriptor, DecoderSpecificInfo.
        for(int tag=3;tag<=5;tag++){
            if(pos>=end||(b.get(pos++)&255)!=tag)return -1;
            int length=0;
            for(int n=0;;n++){
                if(n==4||pos>=end)return -1;
                int v=b.get(pos++)&255;
                length=(length<<7)|(v&127);
                if(v<128)break;
            }
            if(length>end-pos)return -1;
            end=pos+length;
            if(tag==3){
                if(length<3||(b.get(pos+2)&0xe0)!=0)return -1;
                pos+=3;
            }else if(tag==4){
                if(length<13||b.get(pos)!=0x40||((b.get(pos+1)&255)>>2)!=5)return -1;
                pos+=13;
            }else if(length==2&&b.getShort(pos)==0x1212){
                // Only the observed stereo 44.1 kHz AAC-LC signature, never a longer valid config.
                return pos+1;
            }
        }
        return -1;
    }
}

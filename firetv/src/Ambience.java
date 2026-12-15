package app.pagewave.tv;

import android.media.*;

// A loop in memory, mixed independently of the audiobook and its speed.
final class Ambience {
    private AudioTrack sound;
    int scene;
    static final String[] NAMES={"Off","Rain","Surf","Hearth","Forest"};
    void choose(int which){
        close();scene=which;
        if(which==0)return;
        try{
            short[] pcm=texture(which);
            sound=new AudioTrack(AudioManager.STREAM_MUSIC,16000,AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_16BIT,pcm.length*2,AudioTrack.MODE_STATIC);
            if(sound.write(pcm,0,pcm.length)!=pcm.length||sound.setLoopPoints(0,pcm.length,-1)<0)throw new IllegalStateException();
        }catch(RuntimeException e){close();scene=0;}
    }
    private short[] texture(int kind){
        int length=16000*12,blend=8000;
        short[] data=new short[length];double low=0,mid=0,ember=0;
        java.util.Random random=new java.util.Random(kind);
        for(int i=0;i<length+blend;i++){
            double t=i/16000.,w=random.nextDouble()*2-1;
            low+=.032*(w-low);mid+=.26*(w-mid);
            ember=random.nextDouble()<.0004?random.nextDouble()*.5:ember*.965;
            double v=kind==1?mid*.42+w*.05:kind==2?(low+.25*mid)*(.6-.36*Math.cos(Math.PI*t/3)):
                     kind==3?low+.6*ember*w:low*.63+.06*Math.sin(t*(3600+5*Math.sin(t*7)))*Math.pow(Math.max(0,Math.sin(Math.PI*t/2)),12);
            v*=17500;
            if(i>=length){
                double ratio=(i-length)/(double)blend;
                v=(1-ratio)*v+ratio*data[i-length];
            }
            data[i%length]=(short)v;
        }
        return data;
    }
    void mix(boolean playing,float gain){
        if(sound==null)return;
        sound.setVolume(gain*.26f);
        if(playing&&sound.getPlayState()!=AudioTrack.PLAYSTATE_PLAYING)sound.play();
        if(!playing&&sound.getPlayState()==AudioTrack.PLAYSTATE_PLAYING)sound.pause();
    }
    void close(){if(sound!=null){sound.release();sound=null;}}
}

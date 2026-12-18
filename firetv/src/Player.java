package app.pagewave.tv;

import android.content.Context;
import android.media.*;
import android.media.session.*;
import android.os.*;
import app.pagewave.tv.Connect.Book;

// MediaPlayer callbacks and all playback state belong to the main thread.
// A fresh player per track makes late callbacks from a previous seek harmless.
final class Player implements AudioManager.OnAudioFocusChangeListener {
    private final Main ui;
    private final Book book;
    private final Connect pc;
    private final AudioManager audio;
    private final MediaSession session;
    boolean continuePart;
    final Ambience ambience=new Ambience();
    private float gain=1;
    private boolean audible, buffering, hasPlayed;
    boolean listening(){return audible&&wantsPlay&&ready&&!closed&&!seeking&&!buffering;}
    boolean resting(){return hasPlayed&&!closed&&!ended&&ready&&!wantsPlay;}
    private android.media.audiofx.Equalizer eq;
    private boolean voice;
    void remix(){ambience.mix(audible,gain);}
    void volume(float value){
        if(gain==value)return;
        gain=value;
        if(mp!=null&&ready)mp.setVolume(value,value);
        ambience.mix(audible,value);
    }
    boolean voice(boolean enabled){
        voice=enabled;
        try{
            if(mp==null)return voice;
            if(eq==null&&enabled)eq=new android.media.audiofx.Equalizer(0,mp.getAudioSessionId());
            if(eq!=null){
                for(short i=0;i<eq.getNumberOfBands();i++){
                    int hz=eq.getCenterFreq(i)/1000;
                    int level=hz>=800&&hz<=4000?350:hz<300?-300:0;
                    eq.setBandLevel(i,(short)Math.max(eq.getBandLevelRange()[0],Math.min(eq.getBandLevelRange()[1],level)));
                }
                eq.setEnabled(enabled);
            }
        }catch(RuntimeException e){voice=false;ui.message("Voice EQ is unavailable on this device.");}
        return voice;
    }
    private MediaPlayer mp;
    private boolean ready, seeking, focus, ended, closed;
    private int part;
    private long target, lastSave;
    private long measuredAt,measuredPos,heard;
    boolean wantsPlay;
    float speed;

    Player(Main ui,Book book,Connect pc,MediaSession previous) {
        this.ui=ui;this.book=book;this.pc=pc;
        speed=ui.preferredSpeed(book);
        audio=(AudioManager)ui.getSystemService(Context.AUDIO_SERVICE);
        session=previous==null?new MediaSession(ui,"Pagewave"):previous;
        session.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE,book.title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST,book.author)
            .putLong(MediaMetadata.METADATA_KEY_DURATION,book.duration).build());
        session.setCallback(new MediaSession.Callback(){
            public void onPlay(){resume();}
            public void onPause(){pause();}
            public void onStop(){pause();}
            public void onSkipToNext(){chapter(1);}
            public void onSkipToPrevious(){chapter(-1);}
            public void onFastForward(){skip(15000);}
            public void onRewind(){skip(-15000);}
            public void onSeekTo(long millis){seek(millis);}
        });
    }
    void prime(){target=book.done?0:book.pos;ui.message("");ui.update();}
    void start(){wantsPlay=true;seek(book.done?0:book.pos);}
    private void playbackState(boolean playing){
        if(closed)return;
        if(playing)hasPlayed=true;
        audible=playing;ambience.mix(playing,gain);
        session.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY_PAUSE|PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_PLAY|
                PlaybackState.ACTION_FAST_FORWARD|PlaybackState.ACTION_REWIND|PlaybackState.ACTION_SEEK_TO|
                PlaybackState.ACTION_SKIP_TO_NEXT|PlaybackState.ACTION_SKIP_TO_PREVIOUS|PlaybackState.ACTION_STOP)
            .setState(playing?PlaybackState.STATE_PLAYING:PlaybackState.STATE_PAUSED,position(),playing?speed:0).build());
        session.setActive(playing||ui.phone);
        if(playing)ui.background(session.getSessionToken());
        ui.update();
    }
    private void abandon(){
        if(focus)audio.abandonAudioFocus(this);
        focus=false;
    }
    @Override public void onAudioFocusChange(int change){if(change<0&&!closed)pause();}
    long position(){
        if(ended)return book.duration;
        if(ready&&!seeking&&mp!=null){
            try{return Math.max(0,Math.min(book.duration,book.tracks[part]+mp.getCurrentPosition()));}
            catch(IllegalStateException ignored){}
        }
        return target;
    }
    private void report(){report(position());}
    private void report(long pos){
        if(!ready||seeking||ended)return;
        lastSave=SystemClock.elapsedRealtime();
        ui.sync(pos,false);
        flushHeard();
    }
    private void flushHeard(){
        if(heard>0){ui.change(book,"listen",heard,"",0);heard=0;}
    }
    long tick(){
        long now=SystemClock.elapsedRealtime(),pos=position();
        if(audible&&ready&&!seeking){
            long elapsed=now-measuredAt;
            if(measuredAt>0&&elapsed<1500&&pos>measuredPos&&pos-measuredPos<elapsed*speed+300)
                heard+=Math.min(elapsed,Math.round((pos-measuredPos)/speed));
            measuredAt=now;measuredPos=pos;
        }else measuredAt=0;
        if(heard>=5000)flushHeard();
        if(wantsPlay&&now-lastSave>=5000)report(pos);
        return pos;
    }
    void pause(){
        if(closed)return;
        continuePart=false;
        boolean wasPlaying=wantsPlay;
        wantsPlay=false;
        if(ready&&mp!=null){
            try{if(mp.isPlaying())mp.pause();}catch(IllegalStateException ignored){}
            if(wasPlaying)report();
        }
        abandon();playbackState(false);
    }
    void toggle(){if(wantsPlay)pause();else resume();}
    void resume(){
        if(closed||book.stale)return;
        wantsPlay=true;
        if(ended||mp==null){seek(ended?0:target);return;}
        if(ready&&!seeking)play();
        ui.update();
    }
    private void play(){
        if(book.stale||!wantsPlay||closed)return;
        if(!focus)focus=audio.requestAudioFocus(this,AudioManager.STREAM_MUSIC,
            AudioManager.AUDIOFOCUS_GAIN)==AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        if(!focus){pause();ui.message("Another app has audio focus. Select Play to try again.");return;}
        try{
            mp.setVolume(gain,gain);mp.start();ui.resumedBook(book);
            try{mp.setPlaybackParams(new PlaybackParams().setPitch(1).setSpeed(speed));}
            catch(IllegalArgumentException ex){speed=1;ui.message("This track only supports normal speed.");}
            lastSave=SystemClock.elapsedRealtime();playbackState(true);
        }catch(IllegalStateException e){failed();}
    }
    void rate(){
        speed=speed>=2?0.5f:(float)(Math.floor(speed*4)+1)/4;
        ui.rememberSpeed(book,speed);
        if(ready&&wantsPlay&&!seeking)play();
        ui.update();
    }
    void skip(long ms){seek(position()+ms);}
    void chapter(int delta){
        int i=Book.at(book.chapters,position())+delta;
        if(i<book.chapters.length)seek(book.chapters[Math.max(0,i)]);
    }
    private void releaseTrack(){
        if(eq!=null){eq.release();eq=null;}
        ready=seeking=buffering=false;
        if(mp!=null){MediaPlayer old=mp;mp=null;old.release();}
        abandon();
    }
    private void failed(){
        target=position();
        releaseTrack();wantsPlay=false;
        playbackState(false);
        ui.message("Cannot play this file. Check sharing or try an MP3. Select Play to retry.");
    }
    void seek(long millis){
        if(book.stale||closed)return;
        ended=false;continuePart=false;
        target=Math.min(Math.max(0,millis),book.duration-1);
        int next=Book.at(book.tracks,target);
        if(mp!=null&&part==next){
            if(ready)seekInTrack();
            ui.update();return;
        }
        releaseTrack();part=next;
        playbackState(false);ui.message("Opening audio…");
        mp=new MediaPlayer();
        mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        mp.setOnInfoListener((p,what,extra)->{
            if(p==mp&&(what==MediaPlayer.MEDIA_INFO_BUFFERING_START||what==MediaPlayer.MEDIA_INFO_BUFFERING_END)){
                buffering=what==MediaPlayer.MEDIA_INFO_BUFFERING_START;
                ui.update();
            }
            return false;
        });
        mp.setOnErrorListener((p,what,extra)->{if(p==mp)failed();return true;});
        mp.setOnPreparedListener(p->{
            if(p!=mp)return;
            ready=true;ui.message("");if(voice)voice(true);
            if(target>book.tracks[part])seekInTrack();
            else settled();
        });
        mp.setOnSeekCompleteListener(p->{if(p==mp)settled();});
        mp.setOnCompletionListener(p->{
            if(p!=mp||seeking)return;
            if(part+1<book.tracks.length)seek(book.tracks[part+1]);
            else {
                continuePart=wantsPlay;
                releaseTrack();ended=true;wantsPlay=false;
                playbackState(false);ui.sync(book.duration,true);flushHeard();
            }
        });
        try{
            if(ui.phone)mp.setWakeMode(ui,PowerManager.PARTIAL_WAKE_LOCK);
            if(pc instanceof Offline)mp.setDataSource(((Offline)pc).audio(book,part).getAbsolutePath());
            else mp.setDataSource(new AudioSource(pc,pc.asset("audio/"+book.id+"/"+part)));
            mp.prepareAsync();
        }catch(Exception ex){failed();}
    }
    private void seekInTrack(){
        seeking=true;
        long local=target-book.tracks[part];
        try{
            if(Build.VERSION.SDK_INT>=26)mp.seekTo(local,MediaPlayer.SEEK_CLOSEST);
            else mp.seekTo((int)local);
        }catch(IllegalStateException ex){failed();}
    }
    private void settled(){
        seeking=false;
        if(wantsPlay)play();else report();
        ui.update();
    }
    MediaSession detach(){
        closed=true;releaseTrack();ambience.close();session.setCallback(null);
        return session;
    }
    void close(){detach().release();}
}

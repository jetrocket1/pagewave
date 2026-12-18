package app.pagewave.tv;

import android.app.*;
import android.content.Intent;
import android.media.session.*;
import android.os.*;

// Keep the existing player and media session alive while the phone is locked.
public final class PlaybackService extends Service {
    private static final String CHANNEL="listening";
    private MediaController controller;
    private final MediaController.Callback state=new MediaController.Callback(){
        @Override public void onPlaybackStateChanged(PlaybackState s){show();}
        @Override public void onSessionDestroyed(){stopSelf();}
    };
    public IBinder onBind(Intent i){return null;}
    public int onStartCommand(Intent i,int flags,int id){
        MediaSession.Token token=i.getParcelableExtra("session");
        if(token!=null){
            if(controller!=null)controller.unregisterCallback(state);
            controller=new MediaController(this,token);
            controller.registerCallback(state);
        }
        if(controller==null){stopSelf();return START_NOT_STICKY;}
        show();
        if("pause".equals(i.getAction()))controller.getTransportControls().pause();
        if("play".equals(i.getAction()))controller.getTransportControls().play();
        if("back".equals(i.getAction()))controller.getTransportControls().rewind();
        if("next".equals(i.getAction()))controller.getTransportControls().fastForward();
        return START_NOT_STICKY;
    }
    private Notification.Action action(int icon,String label,String key){
        PendingIntent p=PendingIntent.getService(this,0,new Intent(this,PlaybackService.class).setAction(key),PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(icon,label,p).build();
    }
    private void show(){
        if(controller==null||controller.getMetadata()==null)return;
        Notification.Builder b=new Notification.Builder(this);
        if(Build.VERSION.SDK_INT>=26){
            getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel(CHANNEL,"Audiobooks",NotificationManager.IMPORTANCE_LOW));
            b.setChannelId(CHANNEL);
        }
        boolean playing=controller.getPlaybackState()!=null&&controller.getPlaybackState().getState()==PlaybackState.STATE_PLAYING;
        b.setContentTitle(controller.getMetadata().getDescription().getTitle())
          .setContentText(controller.getMetadata().getDescription().getSubtitle())
          .setContentIntent(PendingIntent.getActivity(this,0,new Intent(this,Main.class),PendingIntent.FLAG_IMMUTABLE))
          .setSmallIcon(R.drawable.playing).setOngoing(playing).setShowWhen(false).setOnlyAlertOnce(true)
          .addAction(action(android.R.drawable.ic_media_rew,"Back 15 seconds","back"))
          .addAction(playing?action(android.R.drawable.ic_media_pause,"Pause","pause"):action(android.R.drawable.ic_media_play,"Play","play"))
          .addAction(action(android.R.drawable.ic_media_ff,"Forward 15 seconds","next"))
          .setStyle(new Notification.MediaStyle().setMediaSession(controller.getSessionToken()).setShowActionsInCompactView(0,1,2));
        startForeground(14,b.build());
    }
    @Override public void onDestroy(){
        if(controller!=null)controller.unregisterCallback(state);
        controller=null;super.onDestroy();
    }
}

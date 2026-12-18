package app.pagewave.tv;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;

// A decorative player indicator. Animation never samples audio or drives playback.
final class ListeningFox extends View {
    private static final int IDLE=0, PLAYING=1, ASLEEP=2;
    private static final int[] HEIGHT={24,38,54,38,24};
    private static final int[] BEAT={1050,860,1130,940,1210};
    private static final int[] LEAD={200,560,730,120,820};
    private final Drawable head,eyes,book;
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path dream=new Path();
    private int state;
    private long since;
    ListeningFox(Context context){
        super(context);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        head=context.getDrawable(R.drawable.fox_head);
        eyes=context.getDrawable(R.drawable.fox_eyes);
        book=context.getDrawable(R.drawable.fox_book);
        head.setBounds(0,0,256,256);
        eyes.setBounds(0,0,256,256);
        book.setBounds(0,0,256,256);
        paint.setStrokeWidth(10);paint.setStrokeCap(Paint.Cap.ROUND);paint.setStrokeJoin(Paint.Join.ROUND);
        dream.moveTo(101,16);dream.lineTo(128,16);dream.lineTo(101,41);dream.lineTo(128,41);
    }
    void showState(Player player,boolean foreground){
        int next=IDLE;
        if(foreground&&player!=null&&isAttachedToWindow()){
            boolean motion=Build.VERSION.SDK_INT>=26?ValueAnimator.areAnimatorsEnabled():
                Settings.Global.getFloat(getContext().getContentResolver(),Settings.Global.ANIMATOR_DURATION_SCALE,1)>0;
            if(motion)next=player.listening()?PLAYING:player.resting()?ASLEEP:IDLE;
        }
        if(state!=next){state=next;since=SystemClock.uptimeMillis();invalidate();}
    }
    private static float ramp(long time,int delay,int duration){
        float t=Math.min(1,Math.max(0,(time-delay)/(float)duration));
        return t*t*(3-2*t);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        long ms=SystemClock.uptimeMillis()-since;
        float sleep=state==ASLEEP?ramp(ms,400,850):0;
        c.save();
        c.scale(getWidth()/256f,getHeight()/256f);
        c.save();
        c.translate(0,9*sleep);
        c.rotate(-6*sleep,128,150);
        head.draw(c);
        c.scale(1,1-1.65f*sleep,128,112);
        eyes.draw(c);
        c.restore();
        book.draw(c);
        paint.setColor(0xff003a31);paint.setStyle(Paint.Style.FILL);
        for(int i=0;i<5;i++){
            float scale=1-.7f*sleep;
            if(state==PLAYING){
                double phase=(ms+LEAD[i])*Math.PI*2/BEAT[i];
                scale=(float)(.72-.2*Math.cos(phase*2)+.08*Math.sin(phase));
            }
            float half=HEIGHT[i]*scale/2, w=i==2?10:8.5f, x=128+(i-2)*28;
            c.drawRoundRect(x-w,190-half,x+w,190+half,w,w,paint);
        }
        if(state==ASLEEP&&ms>1000){
            float drift=ramp(ms,1000,750);
            paint.setColor(0xffffce72);paint.setAlpha(Math.round(255*drift));paint.setStyle(Paint.Style.STROKE);
            c.translate(0,12-18*drift);
            c.drawPath(dream,paint);
        }
        c.restore();
        if(isShown()&&getWindowVisibility()==VISIBLE&&(state==PLAYING||state==ASLEEP&&ms<1800))
            postInvalidateDelayed(50);
    }
}

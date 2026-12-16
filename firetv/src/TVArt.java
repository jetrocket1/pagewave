package app.pagewave.tv;

import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.widget.TextView;
import java.util.Random;

// Draw at display resolution. Background colours come from a tiny sample of the
// cover, so the TV does not have to blur or animate a second full-screen bitmap.
final class TVArt {
    static final int BASE=0xff0b0d12, INK=0xff19150e, GOLD=0xffffd28d;
    static final int TEXT=0xfffcf8ef, MUTED=0xffc6c5c5, PANEL=0xff1e2129;
    private static int mix(int a,int b,float f){
        return Color.rgb(Math.round(Color.red(a)*(1-f)+Color.red(b)*f),
            Math.round(Color.green(a)*(1-f)+Color.green(b)*f),
            Math.round(Color.blue(a)*(1-f)+Color.blue(b)*f));
    }
    static int colour(Bitmap cover,int fallback){
        if(cover==null)return fallback;
        int best=fallback;float score=0;
        float[] hsv=new float[3];
        for(int i=0;i<36;i++){
            int c=cover.getPixel((2*(i%6)+1)*cover.getWidth()/12,(2*(i/6)+1)*cover.getHeight()/12);
            Color.colorToHSV(c,hsv);
            float weight=hsv[1]*(1-Math.abs(.65f-hsv[2]));
            if(weight>score){score=weight;best=c;}
        }
        return score<.14f?fallback:best;
    }
    static final class Backdrop extends Drawable {
        final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        final int tint;
        final float x;
        final boolean waves;
        Shader light,thread;
        final Path[] lines=new Path[13];
        Backdrop(int tint,float x,boolean waves){
            this.tint=tint;this.x=x;this.waves=waves;
            light=new RadialGradient(x,205,480,new int[]{mix(BASE,tint,.45f),mix(BASE,tint,.15f),BASE},
                new float[]{0,.59f,1},Shader.TileMode.CLAMP);
            thread=new LinearGradient(0,0,960,0,
                new int[]{0x00ffd28d,0x0affd28d,0x54ffd28d,0x10ffd28d},
                new float[]{0,.47f,.78f,1},Shader.TileMode.CLAMP);
            for(int i=0;i<lines.length;i++){
                Path path=lines[i]=new Path();
                path.moveTo(290,330+i*2);
                path.cubicTo(534,240+i*10,662,410-i*13,995,136+i*7);
            }
        }
        @Override public void draw(Canvas canvas){
            canvas.save();
            canvas.scale(getBounds().width()/960f,getBounds().height()/540f);
            paint.setStyle(Paint.Style.FILL);paint.setShader(light);
            canvas.drawRect(0,0,960,540,paint);
            if(waves){
                if(x<480)canvas.scale(-1,1,480,0);
                paint.setShader(thread);paint.setStrokeWidth(.65f);paint.setStyle(Paint.Style.STROKE);
                for(Path line:lines)canvas.drawPath(line,paint);
            }
            canvas.restore();
        }
        public int getOpacity(){return PixelFormat.OPAQUE;}
        public void setAlpha(int a){paint.setAlpha(a);}
        public void setColorFilter(ColorFilter f){paint.setColorFilter(f);}
    }
    // A deterministic landscape for missing covers. The book title is a native
    // text view above this drawable, outside the decorative illustration.
    static final class Jacket extends Drawable {
        final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        final Bitmap art;
        Jacket(String name,int ink,int pixels){
            int side=Math.min(640,Math.max(96,pixels));
            art=Bitmap.createBitmap(side,side,Bitmap.Config.ARGB_8888);
            Canvas c=new Canvas(art);c.scale(side/448f,side/448f);
            Random random=new Random(name.hashCode());
            int hue=mix(ink,BASE,.36f);
            paint.setShader(new LinearGradient(0,0,0,355,new int[]{mix(hue,BASE,.61f),hue,mix(ink,0xffffd996,.82f)},
                new float[]{0,.53f,1},Shader.TileMode.CLAMP));
            c.drawPaint(paint);paint.setShader(null);
            paint.setColor(0xd6ffedc9);
            for(int i=0;i<76;i++)c.drawCircle(random.nextInt(448),random.nextInt(249),random.nextFloat()*1.6f,paint);
            paint.setColor(0xfffbe1ae);
            c.drawCircle(100+random.nextInt(240),269,37+random.nextInt(22),paint);
            int region=Math.abs(name.hashCode()%3);
            for(int layer=0;layer<5;layer++){
                int height=262+layer*34;
                Path ridge=new Path();ridge.moveTo(-2,450);
                double phase=random.nextDouble()*6;
                for(int x=-2;x<455;x+=4){
                    float y=(float)(height+Math.sin(phase+x*.016)*25+Math.sin(phase+x*.05)*7
                        +Math.sin(x*.007+phase)*19+random.nextInt(5));
                    if(region==1&&layer>1)y=height+7*(float)Math.sin(x*.025+phase);
                    if(region==2&&layer==3&&x%12==0){
                        float peak=y-15-random.nextInt(48);
                        ridge.lineTo(x-7,y);ridge.lineTo(x,peak);ridge.lineTo(x+6,y);
                    }else ridge.lineTo(x,y);
                }
                ridge.lineTo(454,450);ridge.close();
                paint.setColor(mix(mix(ink,0xffd5b491,.35f),BASE,.28f+layer*.17f));
                c.drawPath(ridge,paint);
            }
            if(region==1){
                paint.setColor(0xffffdd97);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2);
                for(int i=0;i<15;i++){
                    int left=60+random.nextInt(295),y=347+random.nextInt(52);
                    c.drawLine(left,y,left+random.nextInt(24)+4,y,paint);
                }
            }
            paint.setStrokeWidth(1.2f);paint.setStyle(Paint.Style.STROKE);
            paint.setColor(0x88ffe5b0);c.drawRect(18,18,430,430,paint);
            paint.setStyle(Paint.Style.FILL);paint.setAlpha(255);paint.setFilterBitmap(true);
        }
        public void draw(Canvas c){c.drawBitmap(art,null,getBounds(),paint);}
        @Override public void getOutline(Outline out){out.setRoundRect(getBounds(),getBounds().width()*.025f);}
        public int getOpacity(){return PixelFormat.OPAQUE;}
        public void setAlpha(int a){paint.setAlpha(a);}
        public void setColorFilter(ColorFilter f){paint.setColorFilter(f);}
    }
    static final class Synced extends android.view.View {
        private final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path cloud=new Path(),check=new Path();
        static final int CLOUD=0,PC=1,DEVICE=2;
        Synced(Context context,int destination){
            super(context);
            setVisibility(INVISIBLE);
            setContentDescription(destination==CLOUD?"Synced to Audiobookshelf":destination==PC?"Saved on PC":"Saved on device");
            pen.setStyle(Paint.Style.STROKE);pen.setStrokeWidth(1.65f);
            pen.setStrokeCap(Paint.Cap.ROUND);pen.setStrokeJoin(Paint.Join.ROUND);
            if(destination==CLOUD){
                cloud.moveTo(6,19);cloud.cubicTo(.2f,19,-.6f,10.8f,5.1f,9.6f);
                cloud.cubicTo(6.7f,2.1f,17.1f,2.6f,18.5f,10);
                cloud.cubicTo(24.5f,10.3f,24.5f,19,18,19);cloud.close();
            }else if(destination==PC){
                cloud.addRoundRect(2,4,22,18,2,2,Path.Direction.CW);
                cloud.moveTo(12,18);cloud.lineTo(12,21);
                cloud.moveTo(8,21);cloud.lineTo(16,21);
            }else cloud.addCircle(12,12,9.5f,Path.Direction.CW);
            check.moveTo(8.7f,12.4f);check.lineTo(11,14.7f);check.lineTo(15.4f,10.3f);
        }
        @Override protected void onDraw(Canvas c){
            c.save();c.scale(getWidth()/24f,getHeight()/24f);
            pen.setColor(MUTED);c.drawPath(cloud,pen);
            pen.setColor(GOLD);c.drawPath(check,pen);c.restore();
        }
    }
    // Icons are drawn explicitly instead of relying on a particular Fire OS font.
    static final class Transport extends TextView {
        final int command;
        final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
        final Path path=new Path();
        final boolean touch;
        Transport(Context c,int command,String label,boolean touch){
            super(c);this.command=command;this.touch=touch;
            setContentDescription(label);setFocusable(true);setFocusableInTouchMode(!touch);
            setAccessibilityDelegate(new AccessibilityDelegate(){
                @Override public void onInitializeAccessibilityNodeInfo(android.view.View host,android.view.accessibility.AccessibilityNodeInfo info){
                    super.onInitializeAccessibilityNodeInfo(host,info);info.setClassName("android.widget.Button");
                }
            });
            setGravity(android.view.Gravity.CENTER);
        }
        @Override protected void onDraw(Canvas c){
            float s=Math.min(getWidth(),getHeight())/72f;
            c.save();c.translate(getWidth()/2f,getHeight()/2f);c.scale(s,s);
            pen.setStyle(Paint.Style.FILL);
            pen.setColor(isFocused()||isPressed()||touch&&command==0?GOLD:command==0?TEXT:0x16ffffff);
            c.drawCircle(0,0,32,pen);
            if(isFocused()){
                pen.setStyle(Paint.Style.STROKE);pen.setStrokeWidth(1.45f);c.drawCircle(0,0,35,pen);
            }
            pen.setColor(isFocused()||isPressed()||command==0?INK:TEXT);
            pen.setStyle(Paint.Style.FILL);
            if(Math.abs(command)==1){
                pen.setStrokeWidth(2.4f);pen.setStrokeCap(Paint.Cap.ROUND);pen.setStyle(Paint.Style.STROKE);
                c.drawArc(-16,-15,16,17,-90+command*9,command*293,false,pen);
                pen.setStyle(Paint.Style.FILL);pen.setTextAlign(Paint.Align.CENTER);pen.setTextSize(touch?18:16);
                pen.setTypeface(Typeface.DEFAULT_BOLD);c.drawText("15",0,7,pen);
                c.scale(command,1);triangle(c,-5,-15,5,6);
            }else if(command==0&&"Pause".contentEquals(getText())){
                c.drawRoundRect(-10,-12,-3,12,1,1,pen);c.drawRoundRect(3,-12,10,12,1,1,pen);
            }else if(command==0)triangle(c,3,0,12,14);
            else{
                if(command<0)c.scale(-1,1);
                triangle(c,-2,0,11,13);c.drawRoundRect(10,-13,14,13,1,1,pen);
            }
            c.restore();
        }
        private void triangle(Canvas c,float x,float y,float w,float h){
            path.rewind();path.moveTo(x-w,y-h);path.lineTo(x+w,y);path.lineTo(x-w,y+h);path.close();
            c.drawPath(path,pen);
        }

    }
}

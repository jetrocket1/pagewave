package app.pagewave.tv;

import android.content.Context;
import android.graphics.*;
import android.text.*;
import android.view.*;
import android.widget.*;
import java.util.Locale;

// Draw the binding underneath two real text views. The body text stays
// straight, selectable by accessibility services and clear at TV resolution.
final class OpenBook extends ViewGroup {
    private final TextView left,right;
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint type=new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final Path curve=new Path();
    private boolean open,blank;
    private int paper,ink,folio;
    private String title="",chapter="";
    private float unit;
    private Shader fold;
    OpenBook(Context context,TextView left,TextView right){
        super(context);
        this.left=left;this.right=right;
        addView(left);addView(right);
        setWillNotDraw(false);
        type.setTypeface(Typeface.SERIF);type.setTextAlign(Paint.Align.CENTER);
    }
    void style(boolean open,int paper,int ink,float unit){
        this.open=open;this.paper=paper;this.ink=ink;this.unit=unit;
        right.setVisibility(open?VISIBLE:GONE);
        requestLayout();invalidate();
    }
    void headers(String title,String chapter,int folio,boolean blank){
        if(this.title.equals(title)&&this.chapter.equals(chapter)&&this.folio==folio&&this.blank==blank)return;
        this.title=title;this.chapter=chapter;this.folio=folio;this.blank=blank;
        invalidate();
    }
    private int px(int units){return Math.round(unit*units);}
    @Override protected void onMeasure(int wSpec,int hSpec){
        int w=MeasureSpec.getSize(wSpec),h=MeasureSpec.getSize(hSpec);
        setMeasuredDimension(w,h);
        int width=open?w/2-px(42)-px(35):w,height=open?h-px(62)-px(51):h;
        int cw=MeasureSpec.makeMeasureSpec(Math.max(1,width),MeasureSpec.EXACTLY);
        int ch=MeasureSpec.makeMeasureSpec(Math.max(1,height),MeasureSpec.EXACTLY);
        left.measure(cw,ch);
        if(open)right.measure(cw,ch);
    }
    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        int x=open?px(42):0,y=open?px(62):0;
        int w=left.getMeasuredWidth(),h=left.getMeasuredHeight();
        left.layout(x,y,x+w,y+h);
        if(open){
            x=getWidth()/2+px(35);
            right.layout(x,y,x+w,y+h);
        }
    }
    private void leaf(Canvas c,float w,float h,int layer){
        float edge=12-layer*1.4f,top=17+layer*1.45f,bottom=h-22+layer*1.65f;
        curve.rewind();curve.moveTo(edge,top);
        curve.cubicTo(w*.32f,top-6,w*.68f,top-18,w,top+5);
        curve.lineTo(w,bottom+5);
        curve.cubicTo(w*.68f,bottom-15,w*.32f,bottom-6,edge,bottom);
        curve.close();
        paint.setColor(paper);c.drawPath(curve,paint);
        if(layer!=0){
            paint.setColor(Color.green(paper)>128?0x553d240e:0x55f1d098);
            paint.setStrokeWidth(1);paint.setStyle(Paint.Style.STROKE);c.drawPath(curve,paint);
            paint.setStyle(Paint.Style.FILL);
        }else{
            paint.setShader(fold);c.drawPath(curve,paint);paint.setShader(null);
        }
    }
    private void runningHead(Canvas c,String label,int n,float x,float y,float w){
        type.setColor(ink);type.setAlpha(205);type.setTextSize(12);type.setLetterSpacing(.12f);
        String heading=TextUtils.ellipsize(label.toUpperCase(Locale.ROOT),type,w-110,TextUtils.TruncateAt.END).toString();
        c.drawText(heading,x,41,type);
        paint.setColor(ink);paint.setAlpha(78);paint.setStrokeWidth(.7f);
        c.drawLine(x-w*.38f,51,x+w*.38f,51,paint);
        type.setLetterSpacing(0);type.setTextSize(14);
        c.drawText(String.valueOf(n),x,y,type);
        float gap=type.measureText(String.valueOf(n))/2+9;
        c.drawLine(x-gap-24,y-5,x-gap,y-5,paint);c.drawLine(x+gap,y-5,x+gap+24,y-5,paint);
    }
    @Override protected void onSizeChanged(int w,int h,int oldW,int oldH){fold=null;}
    @Override protected void onDraw(Canvas c){
        if(!open)return;
        float w=getWidth()/(2*unit),h=getHeight()/unit;
        if(fold==null){
            fold=new LinearGradient(12,0,w,0,new int[]{0x35260f00,0x06a46b1b,0,0,0x0ca26722,0x32291303,0x91331b0b},
                new float[]{0,.028f,.09f,.77f,.90f,.977f,1},Shader.TileMode.CLAMP);
        }
        c.save();c.scale(unit,unit);
        paint.setColor(0xff543329);c.drawRoundRect(0,16,w*2,h-4,7,7,paint);
        paint.setColor(0xffbd8f54);c.drawRoundRect(2,18,w*2-2,h-7,5,5,paint);
        paint.setColor(0xff371e17);c.drawRoundRect(3,19,w*2-3,h-8,5,5,paint);
        for(int side=0;side<2;side++){
            c.save();
            if(side==1)c.scale(-1,1,w,0);
            for(int layer=5;layer>=0;layer--)leaf(c,w,h,layer);
            c.restore();
        }
        paint.setColor(0x80301503);paint.setStrokeWidth(1);
        c.drawLine(w,22,w,h-17,paint);
        runningHead(c,title,folio,w*.5f,h-36,w);
        if(!blank)runningHead(c,chapter,folio+1,w*1.5f,h-36,w);
        else{
            paint.setColor(ink);paint.setAlpha(110);
            c.save();c.translate(w*1.5f,h/2);c.rotate(45);
            c.drawRect(-4,-4,4,4,paint);c.restore();
        }
        // A notched silk marker hangs from the sewn edge of the right leaf.
        float x=w+27;
        curve.rewind();curve.moveTo(x,16);curve.lineTo(x+16,13);
        curve.lineTo(x+16,57);curve.lineTo(x+8,50);curve.lineTo(x,57);curve.close();
        paint.setColor(0xff8b2d24);c.drawPath(curve,paint);
        paint.setColor(0x99ffcd8d);paint.setStrokeWidth(.8f);
        c.drawLine(x+2,16,x+2,52,paint);c.drawLine(x+14,14,x+14,52,paint);
        c.restore();
    }
}

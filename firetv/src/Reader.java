package app.pagewave.tv;

import android.app.*;
import android.content.SharedPreferences;
import android.graphics.*;
import android.graphics.drawable.*;
import android.text.*;
import android.util.TypedValue;
import android.view.*;
import android.widget.*;
import java.util.*;

final class Reader extends Dialog {
    private final Main host;
    private final SharedPreferences prefs;
    private final Connect.Book book;
    private final Epub doc;
    private final Player player;
    private final String key;
    private final LinearLayout panel;
    private final TextView page,section,info,play;
    private final ArrayList<Integer> starts=new ArrayList<>();
    private final List<TextView> buttons=new ArrayList<>();
    private int at,index,number,paper,size,leading;
    private boolean sans;
    private static final int[] PAPER={0xfff4ebd7,0xff102824,0xff000000,0xfffafafa};
    private static final int[] INK={0xff342719,0xfff3ead6,0xffe7e7e7,0xff1b2424};

    Reader(Main host,SharedPreferences prefs,Connect.Book book,Epub doc,Player player){
        super(host,android.R.style.Theme_Material_NoActionBar_Fullscreen);
        this.host=host;this.prefs=prefs;this.book=book;this.doc=doc;this.player=player;
        key="leaf:"+book.id+":"+book.source.optString("epub","");
        at=Math.max(0,Math.min(doc.length-1,prefs.getInt(key,0)));
        paper=prefs.getInt("paper",1);size=prefs.getInt("textSize",20);
        leading=prefs.getInt("lineGap",1);sans=prefs.getBoolean("sans",false);
        panel=new LinearLayout(host);panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(14),dp(8),dp(14),dp(12));
        LinearLayout head=row();
        section=button(head,"Sections",2,this::sections);
        button(head,"Style",1,this::style);
        button(head,"Close",1,this::dismiss);
        page=new TextView(host);page.setGravity(Gravity.TOP);
        page.setIncludeFontPadding(false);
        page.setBreakStrategy(Layout.BREAK_STRATEGY_SIMPLE);
        page.setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NONE);
        panel.addView(page,new LinearLayout.LayoutParams(-1,0,1));
        page.setOnTouchListener(new View.OnTouchListener(){
            float down;
            public boolean onTouch(View v,MotionEvent e){
                if(e.getAction()==MotionEvent.ACTION_DOWN)down=e.getX();
                if(e.getAction()==MotionEvent.ACTION_UP&&Math.abs(e.getX()-down)>dp(44))turn(e.getX()<down?1:-1);
                return true;
            }
        });
        info=new TextView(host);info.setGravity(Gravity.CENTER);info.setTextSize(13);
        panel.addView(info,-1,dp(38));
        LinearLayout foot=row();
        button(foot,"‹  Prev",1,()->turn(-1));
        play=button(foot,"Play",1,()->{player.toggle();tick();});
        button(foot,"Next  ›",1,()->turn(1));
        setContentView(panel);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        page.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{
            if(r-l!=or-ol||b-t!=ob-ot)layoutPage();
        });
        apply();
    }
    private int dp(int v){return Math.round(v*host.getResources().getDisplayMetrics().density);}
    private LinearLayout row(){
        LinearLayout row=new LinearLayout(host);
        panel.addView(row,-1,dp(54));return row;
    }
    private TextView button(LinearLayout row,String name,int weight,Runnable action){
        TextView v=new TextView(host);v.setText(name);v.setSingleLine();v.setEllipsize(TextUtils.TruncateAt.END);
        v.setGravity(Gravity.CENTER);v.setTextSize(15);v.setTypeface(Typeface.DEFAULT_BOLD);
        v.setFocusable(true);v.setOnClickListener(w->action.run());
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,-1,weight);
        p.setMargins(dp(2),dp(3),dp(2),dp(3));row.addView(v,p);buttons.add(v);return v;
    }
    private void sections(){
        String[] names=new String[doc.sections.size()];
        for(int i=0;i<names.length;i++)names[i]=(i+1)+"   "+doc.sections.get(i).title;
        new AlertDialog.Builder(host).setTitle("Contents").setSingleChoiceItems(names,index,(d,i)->{
            d.dismiss();go(doc.sections.get(i).start);
        }).show();
    }
    private void style(){
        String[] opts={"Larger type","Smaller type",sans?"Switch to serif":"Switch to sans serif",
            "Line spacing · "+new String[]{"Close","Regular","Airy"}[leading],"Parchment","Forest","True black","White"};
        new AlertDialog.Builder(host).setTitle("Reading style").setItems(opts,(d,i)->{
            if(i==0)size=Math.min(34,size+2);
            else if(i==1)size=Math.max(14,size-2);
            else if(i==2)sans=!sans;
            else if(i==3)leading=(leading+1)%3;
            else paper=i-4;
            prefs.edit().putInt("paper",paper).putInt("textSize",size).putInt("lineGap",leading).putBoolean("sans",sans).apply();
            apply();
        }).show();
    }
    private void apply(){
        panel.setBackgroundColor(PAPER[paper]);
        page.setTextColor(INK[paper]);info.setTextColor(INK[paper]);
        page.setTypeface(sans?Typeface.SANS_SERIF:Typeface.SERIF);
        page.setTextSize(TypedValue.COMPLEX_UNIT_DIP,size);
        page.setLineSpacing(0,1.04f+leading*.17f);
        for(TextView b:buttons){
            b.setTextColor(INK[paper]);
            GradientDrawable shape=new GradientDrawable();
            shape.setCornerRadius(dp(12));shape.setColor((INK[paper]&0xffffff)|0x15000000);
            b.setBackground(new RippleDrawable(android.content.res.ColorStateList.valueOf(0x44d5af6a),shape,null));
        }
        layoutPage();tick();
    }
    private void layoutPage(){
        if(page.getWidth()==0||page.getHeight()==0)return;
        index=doc.section(at);
        Epub.Section s=doc.sections.get(index);
        StaticLayout layout=StaticLayout.Builder.obtain(s.text,0,s.text.length(),page.getPaint(),page.getWidth())
            .setIncludePad(false).setLineSpacing(0,page.getLineSpacingMultiplier())
            .setBreakStrategy(Layout.BREAK_STRATEGY_SIMPLE).setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NONE).build();
        starts.clear();number=0;
        for(int line=0;line<layout.getLineCount();){
            int offset=layout.getLineStart(line);
            if(offset<=at-s.start)number=starts.size();
            starts.add(offset);
            int bottom=layout.getLineTop(line)+page.getHeight()-dp(3);
            do{line++;}while(line<layout.getLineCount()&&layout.getLineBottom(line)<=bottom);
        }
        render();
    }
    private void render(){
        Epub.Section s=doc.sections.get(index);
        int end=number+1==starts.size()?s.text.length():starts.get(number+1);
        section.setText(s.title+"  ▾");
        page.setText(s.text.substring(starts.get(number),end));
        info.setText((number+1)+" / "+starts.size()+"  ·  Section "+(index+1)+" of "+doc.sections.size()+"  ·  "+Math.round(100d*(s.start+end)/doc.length)+"%");
    }
    private void turn(int direction){
        if(starts.isEmpty())return;
        int next=number+direction;
        if(next>=0&&next<starts.size())go(doc.sections.get(index).start+starts.get(next));
        else if(next<0&&index>0)go(doc.sections.get(index).start-1);
        else if(next>=starts.size()&&index+1<doc.sections.size())go(doc.sections.get(index+1).start);
    }
    private void go(int pos){
        at=pos;
        if(index!=doc.section(pos))layoutPage();
        else{
            number=0;
            while(number+1<starts.size()&&doc.sections.get(index).start+starts.get(number+1)<=pos)number++;
            render();
        }
        at=doc.sections.get(index).start+starts.get(number);
        prefs.edit().putInt(key,at).apply();
    }
    void tick(){
        String label=player.wantsPlay?"Pause":"Play";
        if(!label.contentEquals(play.getText()))play.setText(label);
    }
}

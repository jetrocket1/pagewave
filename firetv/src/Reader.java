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
    private final Connect source;
    private final java.util.concurrent.ExecutorService jobs;
    private boolean follow,blocked;
    private int shift,lastAt=-1;
    private boolean moved;
    private long lastSent;
    private TextView followButton;

    private void reconcile(int remote){
        boolean dirty=prefs.getBoolean(key+"pending",false);
        int base=prefs.getInt(key+"base",0);
        if(remote<0)return;
        if((dirty&&Math.abs(base-remote)>1&&Math.abs(doc.fraction(at)-remote)>1)
                ||(!prefs.contains(key+"base")&&at>0&&remote>0&&Math.abs(doc.fraction(at)-remote)>1)){
            blocked=true;follow=false;
            int local=at;
            panel.post(()->{
                if(!isShowing())return;
                new AlertDialog.Builder(host).setTitle("Two reading positions")
                    .setMessage("This device is at "+Math.round(doc.fraction(local)/10000f)+"%. Audiobookshelf is at "+Math.round(remote/10000f)+"%. Your audio stays in place.")
                    .setPositiveButton("Use server",(d,i)->{
                        blocked=false;at=doc.position(remote);layoutPage();
                        prefs.edit().putInt(key,at).putInt(key+"base",remote).putBoolean(key+"pending",false).apply();
                    }).setNegativeButton("Keep device",(d,i)->{
                        blocked=false;prefs.edit().putInt(key+"base",remote).apply();mark();flush();
                    }).setOnCancelListener(d->dismiss()).show();
            });
            return;
        }
        if(!dirty&&(remote!=0||prefs.contains(key+"base"))){
            at=doc.position(remote);
            prefs.edit().putInt(key,at).apply();
        }
        prefs.edit().putInt(key+"base",remote).apply();
        if(!dirty&&at>0&&remote==0)mark();
        flush();
    }
    private void mark(){
        if(blocked)return;
        prefs.edit().putInt(key,at).putInt(key+"value",doc.fraction(at)).putBoolean(key+"pending",true).apply();
    }
    void flush(){
        if(moved){mark();moved=false;}
        if(blocked||!(source instanceof Provider)||!prefs.getBoolean(key+"pending",false)||jobs.isShutdown())return;
        lastSent=android.os.SystemClock.elapsedRealtime();
        int pos=prefs.getInt(key,at),value=doc.fraction(pos);
        jobs.execute(()->{
            try{
                if(!((Provider)source).saveReading(book,prefs.getInt(key+"base",0),value)){
                    host.runOnUiThread(()->{
                        if(!isShowing()||blocked)return;
                        blocked=true;follow=false;player.pause();
                        Toast.makeText(host,"Another device moved. Reopen the EPUB to choose your place.",Toast.LENGTH_LONG).show();
                        dismiss();
                    });
                    return;
                }
                SharedPreferences.Editor edit=prefs.edit().putInt(key+"base",value);
                if(prefs.getInt(key,-1)==pos)edit.putBoolean(key+"pending",false);
                edit.apply();
            }catch(Exception unavailable){
                host.runOnUiThread(()->{if(isShowing())info.setText("Saved here · retry when online");});
            }
        });
    }
    private int estimated(){return doc.passage(player.position(),book.duration,book.chapters);}
    private void options(){
        new AlertDialog.Builder(host).setTitle("Read along · estimated timing")
            .setItems(new String[]{follow?"Stop following":"Follow narration","Sync here · first line of this page","Reset text correction"},(d,i)->{
                if(i==0)follow=!follow;
                else{
                    shift=i==1?doc.sections.get(index).start+starts.get(number)-estimated():0;
                    prefs.edit().putInt(key+"shift",shift).apply();follow=true;
                }
                if(!follow)flush();
                tick();render();
            }).show();
    }
    private void trace(){
        int pos=Math.max(0,Math.min(doc.length-1,estimated()+shift));
        if(at==pos&&lastAt==pos)return;
        lastAt=at=pos;moved=true;
        if(index!=doc.section(pos))layoutPage();
        else{
            int target=Collections.binarySearch(starts,pos-doc.sections.get(index).start);
            number=target>=0?target:Math.max(0,-target-2);
            render();
        }
        if(android.os.SystemClock.elapsedRealtime()-lastSent>8000)flush();
    }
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
    private boolean sans,subtitles;
    private final boolean tv;
    private final LinearLayout head,foot;
    private View space;
    private TextView mode;
    private final Runnable quiet=this::hideControls;
    private void hideControls(){
        if(isShowing()&&tv&&player.wantsPlay){
            head.setVisibility(View.INVISIBLE);foot.setVisibility(View.INVISIBLE);info.setVisibility(View.INVISIBLE);
        }
    }
    private void controls(){
        head.setVisibility(View.VISIBLE);foot.setVisibility(View.VISIBLE);info.setVisibility(View.VISIBLE);
        panel.removeCallbacks(quiet);
        if(tv&&player.wantsPlay)panel.postDelayed(quiet,6500);
    }
    @Override protected void onStop(){flush();panel.removeCallbacks(quiet);super.onStop();}
    @Override public boolean onKeyDown(int code,KeyEvent event){
        if(tv){
            boolean hidden=head.getVisibility()!=View.VISIBLE;
            controls();
            switch(code){
                case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:if(event.getRepeatCount()==0)player.toggle();return true;
                case KeyEvent.KEYCODE_MEDIA_PLAY:player.resume();return true;
                case KeyEvent.KEYCODE_MEDIA_PAUSE:player.pause();return true;
                case KeyEvent.KEYCODE_MEDIA_REWIND:player.skip(-15000);return true;
                case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:player.skip(15000);return true;
                case KeyEvent.KEYCODE_DPAD_CENTER:case KeyEvent.KEYCODE_ENTER:
                    if(hidden){play.requestFocus();return true;}break;
            }
        }
        return super.onKeyDown(code,event);
    }
    @Override public boolean dispatchKeyEvent(KeyEvent event){
        if(tv&&event.getAction()==KeyEvent.ACTION_DOWN){
            int k=event.getKeyCode();
            if(k>=KeyEvent.KEYCODE_DPAD_UP&&k<=KeyEvent.KEYCODE_DPAD_RIGHT){
                boolean hidden=head.getVisibility()!=View.VISIBLE;
                controls();
                if(hidden){
                    play.requestFocus();
                    if(k==KeyEvent.KEYCODE_DPAD_LEFT||k==KeyEvent.KEYCODE_DPAD_RIGHT)turn(k==KeyEvent.KEYCODE_DPAD_LEFT?-1:1);
                    return true;
                }
            }
        }
        return super.dispatchKeyEvent(event);
    }
    private static final int[] PAPER={0xfff4ebd7,0xff102824,0xff000000,0xfffafafa};
    private static final int[] INK={0xff342719,0xfff3ead6,0xffe7e7e7,0xff1b2424};

    Reader(Main host,SharedPreferences prefs,Connect.Book book,Epub doc,Player player,boolean follow,int remote,Connect source,java.util.concurrent.ExecutorService jobs){
        super(host,android.R.style.Theme_Material_NoActionBar_Fullscreen);
        this.host=host;this.prefs=prefs;this.book=book;this.doc=doc;this.player=player;
        tv=!host.phone;subtitles=tv&&prefs.getBoolean("subtitles",false);
        key="leaf:"+book.id+":"+book.source.optString("epub","");
        at=Math.max(0,Math.min(doc.length-1,prefs.getInt(key,0)));
        this.follow=follow;this.source=source;this.jobs=jobs;
        shift=prefs.getInt(key+"shift",0);
        paper=prefs.getInt("paper",1);size=prefs.getInt("textSize",tv?24:20);
        leading=prefs.getInt("lineGap",1);sans=prefs.getBoolean("sans",false);
        panel=new LinearLayout(host);panel.setOrientation(LinearLayout.VERTICAL);
        int margin=tv?dp(64):dp(14);
        panel.setPadding(margin,dp(tv?20:8),margin,dp(tv?20:12));
        head=row();
        section=button(head,"Sections",2,this::sections);
        if(tv)mode=button(head,"Subtitles",1,()->{
            subtitles=!subtitles;prefs.edit().putBoolean("subtitles",subtitles).apply();apply();
        });
        button(head,"Style",1,this::style);
        button(head,"Close",1,this::dismiss);
        space=new View(host);panel.addView(space,new LinearLayout.LayoutParams(-1,0,1));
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
        foot=row();
        button(foot,"‹  Prev",1,()->turn(-1));
        play=button(foot,"Play",1,()->{player.toggle();tick();});
        button(foot,"Next  ›",1,()->turn(1));
        followButton=button(foot,"Follow",1,this::options);
        setContentView(panel);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        page.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{
            if(r-l!=or-ol||b-t!=ob-ot)layoutPage();
        });
        reconcile(remote);
        apply();
        if(tv){play.requestFocus();controls();}
        if(follow)panel.post(()->{if(isShowing())tick();});
    }
    private int dp(int v){return Math.round(v*host.getResources().getDisplayMetrics().density);}
    private LinearLayout row(){
        LinearLayout row=new LinearLayout(host);
        panel.addView(row,-1,dp(54));return row;
    }
    private TextView button(LinearLayout row,String name,int weight,Runnable action){
        TextView v=new TextView(host);v.setText(name);v.setSingleLine();v.setEllipsize(TextUtils.TruncateAt.END);
        v.setGravity(Gravity.CENTER);v.setTextSize(15);v.setTypeface(Typeface.DEFAULT_BOLD);
        v.setFocusable(true);v.setOnClickListener(w->{controls();action.run();});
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
        if(tv&&paper==1)panel.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,
            new int[]{0xff234944,0xff102729,0xff050e13}));
        if(tv)mode.setText(subtitles?"Full page":"Subtitles");
        space.setVisibility(subtitles?View.VISIBLE:View.GONE);
        page.setGravity(subtitles?Gravity.CENTER:Gravity.TOP);
        page.setTextColor(INK[paper]);info.setTextColor(INK[paper]);
        page.setTypeface(sans?Typeface.SANS_SERIF:Typeface.SERIF);
        page.setTextSize(TypedValue.COMPLEX_UNIT_DIP,size);
        page.setLineSpacing(0,1.04f+leading*.17f);
        page.setLayoutParams(new LinearLayout.LayoutParams(-1,subtitles?(int)Math.ceil(page.getLineHeight()*2.6):0,subtitles?0:1));
        for(TextView b:buttons){
            b.setTextColor(INK[paper]);
            GradientDrawable shape=new GradientDrawable();
            shape.setCornerRadius(dp(12));shape.setColor((INK[paper]&0xffffff)|0x15000000);
            if(tv){
                b.setOnFocusChangeListener((v,focus)->{
                    b.setTextColor(focus?0xff132623:INK[paper]);
                    shape.setColor(focus?0xffffda91:((INK[paper]&0xffffff)|0x15000000));
                });
                b.setBackground(shape);
                b.getOnFocusChangeListener().onFocusChange(b,b.hasFocus());
            }else b.setBackground(new RippleDrawable(android.content.res.ColorStateList.valueOf(0x44d5af6a),shape,null));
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
        int begin=starts.get(number);
        String text=s.text.substring(begin,end);
        if(follow){
            int offset=Math.max(0,Math.min(text.length()-1,at-s.start-begin));
            int from=text.lastIndexOf('\n',Math.max(0,offset-1))+1,to=text.indexOf('\n',offset);
            android.text.SpannableString marked=new android.text.SpannableString(text);
            if(from<(to<0?text.length():to))marked.setSpan(new android.text.style.BackgroundColorSpan(0x55cc9636),from,to<0?text.length():to,Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            page.setText(marked);
        }else page.setText(text);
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
        follow=false;followButton.setText("Follow");
        at=pos;
        if(index!=doc.section(pos))layoutPage();
        else{
            number=0;
            while(number+1<starts.size()&&doc.sections.get(index).start+starts.get(number+1)<=pos)number++;
            render();
        }
        at=doc.sections.get(index).start+starts.get(number);
        moved=false;mark();flush();
    }
    void tick(){
        String modeLabel=follow?"Auto ✓":"Follow";
        if(!modeLabel.contentEquals(followButton.getText()))followButton.setText(modeLabel);
        if(follow&&!blocked&&!starts.isEmpty())trace();
        if(!player.wantsPlay&&"Pause".contentEquals(play.getText()))flush();
        String label=player.wantsPlay?"Pause":"Play";
        if(!label.contentEquals(play.getText())){play.setText(label);controls();}
    }
}

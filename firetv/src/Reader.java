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
                host.dialogBuilder().setTitle("Two reading positions")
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
        if(starts.isEmpty())return;
        int first=ReadingPages.first(number,spread());
        boolean pair=spread()&&first+1<starts.size();
        int leftStart=doc.sections.get(index).start+starts.get(first);
        int rightStart=pair?doc.sections.get(index).start+starts.get(first+1):leftStart;
        List<String> items=new ArrayList<>();
        items.add(follow?"Stop following":"Follow narration");
        items.add(pair?"Sync here · first line on left":"Sync here · first line of this page");
        if(pair)items.add("Sync here · first line on right");
        items.add("Reset text correction");
        host.dialogBuilder().setTitle("Read along · estimated timing")
            .setItems(items.toArray(new String[0]),(d,i)->{
                if(i==0)follow=!follow;
                else{
                    shift=i==items.size()-1?0:(i==1?leftStart:rightStart)-estimated();
                    prefs.edit().putInt(key+"shift",shift).apply();follow=true;
                }
                if(!follow)flush();
                tick();render();
            }).show();
    }
    private int highlightStart,highlightEnd;
    private void trace(long position){
        int pos=Math.max(0,Math.min(doc.length-1,doc.passage(position,book.duration,book.chapters)+shift));
        if(at==pos&&lastAt==pos)return;
        lastAt=at=pos;moved=true;
        if(index!=doc.section(pos))layoutPage();
        else if(pos<highlightStart||pos>=highlightEnd){
            number=starts.locate(pos-doc.sections.get(index).start);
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
    private final ReadingPages starts=new ReadingPages();
    private OpenBook binding;
    private TextView facing;
    private boolean twoPages;
    private boolean spread(){return tv&&twoPages&&!subtitles;}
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
        twoPages=tv&&prefs.getBoolean("twoPages",true);
        paper=prefs.getInt("paper",tv?0:1);size=prefs.getInt("textSize",tv?19:20);
        leading=prefs.getInt("lineGap",1);sans=prefs.getBoolean("sans",false);
        panel=new LinearLayout(host);panel.setOrientation(LinearLayout.VERTICAL);
        int margin=tv?dp(46):dp(14);
        panel.setPadding(margin,dp(tv?13:8),margin,dp(tv?13:12));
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
        if(tv){
            facing=new TextView(host);facing.setIncludeFontPadding(false);
            facing.setBreakStrategy(Layout.BREAK_STRATEGY_SIMPLE);
            facing.setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NONE);
            binding=new OpenBook(host,page,facing);
            panel.addView(binding,new LinearLayout.LayoutParams(-1,0,1));
        }else panel.addView(page,new LinearLayout.LayoutParams(-1,0,1));
        page.setOnTouchListener(new View.OnTouchListener(){
            float down;
            public boolean onTouch(View v,MotionEvent e){
                if(e.getAction()==MotionEvent.ACTION_DOWN)down=e.getX();
                if(e.getAction()==MotionEvent.ACTION_UP&&Math.abs(e.getX()-down)>dp(44))turn(e.getX()<down?1:-1);
                return true;
            }
        });
        info=new TextView(host);info.setGravity(Gravity.CENTER);info.setTextSize(13);
        panel.addView(info,-1,dp(tv?24:38));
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
        if(tv){panel.post(play::requestFocus);controls();}
        if(follow)panel.post(()->{if(isShowing())tick();});
    }
    private int dp(int v){return Math.round(v*(tv?host.scale:host.getResources().getDisplayMetrics().density));}
    private LinearLayout row(){
        LinearLayout row=new LinearLayout(host);
        panel.addView(row,-1,dp(tv?43:54));return row;
    }
    private TextView button(LinearLayout row,String name,int weight,Runnable action){
        TextView v=new TextView(host);v.setText(name);v.setSingleLine();v.setEllipsize(TextUtils.TruncateAt.END);
        v.setGravity(Gravity.CENTER);v.setTextSize(15);v.setTypeface(Typeface.DEFAULT_BOLD);
        if(tv)v.setTextSize(TypedValue.COMPLEX_UNIT_PX,dp(16));
        v.setFocusable(true);v.setOnClickListener(w->{controls();action.run();});
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,-1,weight);
        p.setMargins(dp(2),dp(3),dp(2),dp(3));row.addView(v,p);buttons.add(v);return v;
    }
    private void sections(){
        String[] names=new String[doc.sections.size()];
        for(int i=0;i<names.length;i++)names[i]=(i+1)+"   "+doc.sections.get(i).title;
        host.dialogBuilder().setTitle("Contents").setSingleChoiceItems(names,index,(d,i)->{
            d.dismiss();go(doc.sections.get(i).start);
        }).show();
    }
    private void style(){
        String[] opts={"Larger type","Smaller type",sans?"Switch to serif":"Switch to sans serif",
            "Line spacing · "+new String[]{"Close","Regular","Airy"}[leading],"Parchment","Forest","True black","White"};
        if(tv){
            opts=Arrays.copyOf(opts,opts.length+1);
            opts[8]=twoPages?"Switch to a single page":"Switch to an open book";
        }
        host.dialogBuilder().setTitle("Reading style").setItems(opts,(d,i)->{
            if(i==0)size=Math.min(34,size+2);
            else if(i==1)size=Math.max(14,size-2);
            else if(i==2)sans=!sans;
            else if(i==3)leading=(leading+1)%3;
            else if(i==8){
                twoPages=!twoPages;subtitles=false;
                prefs.edit().putBoolean("twoPages",twoPages).putBoolean("subtitles",false).apply();
            }else paper=i-4;
            prefs.edit().putInt("paper",paper).putInt("textSize",size).putInt("lineGap",leading).putBoolean("sans",sans).apply();
            apply();
        }).show();
    }
    private void apply(){
        panel.setBackgroundColor(PAPER[paper]);
        if(tv){
            if(spread()||paper==1)panel.setBackground(new TVArt.Backdrop(spread()?0xff533825:0xff385555,450,false));
            binding.style(spread(),PAPER[paper],INK[paper],host.scale);
            mode.setText(subtitles?(twoPages?"Open book":"Full page"):"Subtitles");
            info.setTextSize(TypedValue.COMPLEX_UNIT_PX,dp(14));
        }
        space.setVisibility(subtitles?View.VISIBLE:View.GONE);
        page.setGravity(subtitles?Gravity.CENTER:Gravity.TOP);
        int controlInk=spread()?TVArt.TEXT:INK[paper];
        info.setTextColor(controlInk);
        for(TextView leaf:tv?new TextView[]{page,facing}:new TextView[]{page}){
            leaf.setTextColor(INK[paper]);
            leaf.setTypeface(sans?Typeface.SANS_SERIF:Typeface.SERIF);
            leaf.setTextSize(tv?TypedValue.COMPLEX_UNIT_PX:TypedValue.COMPLEX_UNIT_DIP,tv?dp(size):size);
            leaf.setLineSpacing(0,1.04f+leading*.17f);
        }
        View body=tv?binding:page;
        body.setLayoutParams(new LinearLayout.LayoutParams(-1,subtitles?(int)Math.ceil(page.getLineHeight()*2.6):0,subtitles?0:1));
        for(TextView b:buttons){
            b.setTextColor(INK[paper]);
            GradientDrawable shape=new GradientDrawable();
            shape.setCornerRadius(dp(tv?20:12));shape.setColor((INK[paper]&0xffffff)|0x15000000);
            if(tv){
                if(android.os.Build.VERSION.SDK_INT>=26)b.setDefaultFocusHighlightEnabled(false);
                b.setOnFocusChangeListener((v,focus)->{
                    b.setTextColor(focus?TVArt.INK:controlInk);
                    shape.setColor(focus?TVArt.GOLD:((controlInk&0xffffff)|0x15000000));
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
        highlightStart=highlightEnd=0;
        Epub.Section s=doc.sections.get(index);
        int first=ReadingPages.first(number,spread());
        boolean pair=spread()&&first+1<starts.size();
        int last=pair?first+1:first;
        int end=last+1==starts.size()?s.text.length():starts.get(last+1);
        section.setText(spread()?"Contents":s.title+"  ▾");
        renderLeaf(page,s,first);
        if(spread()){
            if(pair)renderLeaf(facing,s,last);else facing.setText("");
            binding.headers(book.title,s.title,first+1,!pair);
        }
        String range=(first+1)+(pair?"–"+(last+1):"");
        info.setText(range+" / "+starts.size()+"  ·  Section "+(index+1)+" of "+doc.sections.size()+"  ·  "+Math.round(100d*(s.start+end)/doc.length)+"%");
    }
    private void renderLeaf(TextView page,Epub.Section s,int number){
        int end=number+1==starts.size()?s.text.length():starts.get(number+1);
        int begin=starts.get(number);
        String text=s.text.substring(begin,end);
        boolean heading=spread()&&begin==0&&text.startsWith(s.title+"\n");
        if(!heading&&(!follow||number!=this.number)){page.setText(text);return;}
        SpannableString marked=new SpannableString(text);
        if(heading){
            marked.setSpan(new android.text.style.AlignmentSpan.Standard(Layout.Alignment.ALIGN_CENTER),0,s.title.length()+1,Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            marked.setSpan(new android.text.style.ForegroundColorSpan(paper==0||paper==3?0xff803821:TVArt.GOLD),0,s.title.length(),Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        if(follow&&number==this.number){
            int offset=Math.max(0,Math.min(text.length()-1,at-s.start-begin));
            int from=text.lastIndexOf('\n',Math.max(0,offset-1))+1,to=text.indexOf('\n',offset);
            if(to<0)to=text.length();
            if(from<to){
                marked.setSpan(new android.text.style.BackgroundColorSpan(0x55cc9636),from,to,Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                highlightStart=s.start+begin+from;
                highlightEnd=s.start+begin+to;
            }
        }
        page.setText(marked);
    }
    private void turn(int direction){
        if(starts.isEmpty())return;
        int next=ReadingPages.step(number,direction,spread());
        if(next>=0&&next<starts.size())go(doc.sections.get(index).start+starts.get(next));
        else if(next<0&&index>0)go(doc.sections.get(index).start-1);
        else if(next>=starts.size()&&index+1<doc.sections.size())go(doc.sections.get(index+1).start);
    }
    private void go(int pos){
        follow=false;followButton.setText("Follow");
        at=pos;
        if(index!=doc.section(pos))layoutPage();
        else{
            number=starts.locate(pos-doc.sections.get(index).start);
            render();
        }
        at=doc.sections.get(index).start+starts.get(ReadingPages.first(number,spread()));
        moved=false;mark();flush();
    }
    void tick(){tick(player.position());}
    void tick(long position){
        String modeLabel=follow?"Auto ✓":"Follow";
        if(!modeLabel.contentEquals(followButton.getText()))followButton.setText(modeLabel);
        if(follow&&!blocked&&!starts.isEmpty())trace(position);
        if(!player.wantsPlay&&"Pause".contentEquals(play.getText()))flush();
        String label=player.wantsPlay?"Pause":"Play";
        if(!label.contentEquals(play.getText())){play.setText(label);controls();}
    }
}

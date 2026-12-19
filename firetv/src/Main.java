package app.pagewave.tv;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.text.TextUtils;
import android.util.*;
import android.view.*;
import android.widget.*;
import java.util.*;
import java.util.concurrent.*;
import app.pagewave.tv.Connect.Book;
import static app.pagewave.tv.TVShelf.timeLeft;
import static app.pagewave.tv.TVShelf.clock;
import org.json.JSONObject;
import org.json.JSONArray;

public final class Main extends Activity {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService jobs = Executors.newSingleThreadExecutor();
    private final ThreadPoolExecutor covers = (ThreadPoolExecutor) Executors.newFixedThreadPool(3);
    private final Set<String> checkedCovers=new HashSet<>();
    private long coverCheckAt;
    private final LruCache<String,Bitmap> cache = new LruCache<String,Bitmap>(16*1024*1024) {
        protected int sizeOf(String k, Bitmap b) { return b.getByteCount(); }
    };
    private SharedPreferences prefs;
    private Connect pc;
    private MissingBooks requests;
    private void missingBooks(boolean find){missingBooks(find,false);}
    private void missingBooks(boolean find,boolean diagnostics){
        if(dashboardHost()==null||requests!=null)return;
        begin(Screen.REQUESTS,"");
        stage.removeAllViews();
        requests=new MissingBooks(this,(Provider)pc,prefs,phone,scale,()->{
            requests.close();requests=null;
            shelf(0);
            View entry=stage.findViewWithTag(find?"find":"missing");
            if(entry!=null&&!phone)entry.requestFocus();
        });
        stage.addView(requests.root);
        requests.open(find,diagnostics);
    }
    private FrameLayout stage;
    float scale;
    private String host="", entry="";
    private volatile int generation;
    private int page;
    private boolean foreground, filtered, checking;
    private List<Book> books = new ArrayList<>();
    private Map<String,Long> downloadBytes=Collections.emptyMap();
    private long downloadTotal;
    private Book selected;
    private Player player;
    private long lastCheck, sleepAt;
    private String returnBook;
    private TextView value, hint, chapter, elapsed, end, status, play, speed, sleep, eta;
    private View fill;
    private TVArt.Synced synced;
    private TextView nextChapter;
    private static final String SYNC_RETRY="Saved here. Refresh Library to retry sync.";
    private View curtain;
    private android.animation.ValueAnimator dawn;
    private boolean night;
    private void cinema(Book b,Bitmap cover){
        if(selected!=b&&featured!=b)return;
        if(phone&&featured==b&&!room().equals("day")&&!room().equals("cover"))return;
        int tone=SPINES[Math.abs(b.title.hashCode()%SPINES.length)];
        if(cover!=null){
            int r=0,g=0,blue=0;
            for(int i=0;i<64;i++){
                int color=cover.getPixel((i%8)*cover.getWidth()/8,(i/8)*cover.getHeight()/8);
                r+=Color.red(color);g+=Color.green(color);blue+=Color.blue(color);
            }
            tone=Color.rgb(r/64,g/64,blue/64);
        }
        if(!phone){
            if(featured!=null&&!"cover".equals(room())&&!"day".equals(room()))tone=roomColour();
            else tone=TVArt.colour(cover,tone);
            stage.setBackground(new TVArt.Backdrop(tone,featured!=null?743:204,true));
            return;
        }
        final int hue=tone;
        if(dawn!=null)dawn.cancel();
        dawn=android.animation.ValueAnimator.ofFloat(.43f,.64f);
        dawn.setDuration(22000);dawn.setRepeatCount(-1);dawn.setRepeatMode(android.animation.ValueAnimator.REVERSE);
        GradientDrawable glow=new GradientDrawable();
        glow.setGradientType(GradientDrawable.RADIAL_GRADIENT);
        glow.setGradientRadius(px(700));stage.setBackground(glow);
        dawn.addUpdateListener(animation->{
            if(!foreground||saver!=null)return;
            float strength=(float)animation.getAnimatedValue();
            glow.setGradientCenter(.18f,strength);
            glow.setColors(new int[]{Color.rgb((int)(Color.red(hue)*strength),(int)(Color.green(hue)*strength),
                (int)(Color.blue(hue)*strength)),0xff102121,0xff071417});
        });
        dawn.start();
        if(!foreground)dawn.pause();
    }
    private void dark(boolean show){
        if(curtain==null)return;
        curtain.animate().cancel();
        if(show){curtain.setVisibility(View.VISIBLE);curtain.setAlpha(0);curtain.animate().alpha(1).setDuration(1200);}
        else curtain.setVisibility(View.GONE);
    }
    @Override public boolean dispatchKeyEvent(KeyEvent e){
        if(saver!=null&&e.getKeyCode()!=KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE&&e.getKeyCode()!=KeyEvent.KEYCODE_MEDIA_PAUSE&&e.getKeyCode()!=KeyEvent.KEYCODE_MEDIA_PLAY){
            if(e.getAction()==KeyEvent.ACTION_UP)ambient(false);
            return true;
        }
        if(curtain!=null&&curtain.getVisibility()==View.VISIBLE){
            if(e.getAction()==KeyEvent.ACTION_UP)dark(false);
            return true;
        }
        return super.dispatchKeyEvent(e);
    }
    private enum Screen { SOURCES, ADDRESS, CODE, WAIT, PROFILES, SHELF, REQUESTS, PLAYER }
    private Screen screen;
    private static final int CREAM=0xfffff7e7, GOLD=0xffffc778, SAGE=0xffb3d1c7, INK=0xff102827;
    private static final int[] SPINES={0xff865038,0xff336479,0xff6b526a,0xff367163,0xff8c642f};
    private int PAGE=10,width=960,height=540;
    private Offline offline;
    private Connect online;
    private volatile boolean cancelled;
    private boolean downloading,service;
    private ListeningFox fox;
    private void placeFox(int x,int y,int size){
        fox=place(new ListeningFox(this),x,y,size,size);
    }
    boolean phone;
    void background(android.media.session.MediaSession.Token session){
        if(!phone||service||!foreground)return;
        android.content.Intent intent=new android.content.Intent(this,PlaybackService.class).putExtra("session",session);
        try{
            if(Build.VERSION.SDK_INT>=26)startForegroundService(intent);else startService(intent);
            service=true;
        }catch(IllegalStateException e){message("Keep Pagewave open on this device.");}
    }

    @Override public void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        phone=!getPackageManager().hasSystemFeature("amazon.hardware.fire_tv")
            &&!getPackageManager().hasSystemFeature("android.software.leanback")
            &&(getResources().getConfiguration().uiMode&15)!=android.content.res.Configuration.UI_MODE_TYPE_TELEVISION;
        if(phone){PAGE=4;width=390;height=710;}
        // Both direct provider catalogues reconcile downloads when the library opens.
        offline=new Offline(new java.io.File(getFilesDir(),"books"),bytes->android.util.Base64.encodeToString(bytes,android.util.Base64.NO_WRAP));
        jobs.execute(offline::cleanup);
        setRequestedOrientation(phone?android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT:android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
        prefs=getSharedPreferences("connect",MODE_PRIVATE);
        host=prefs.getString("host","");
        stage=new FrameLayout(this);
        setContentView(stage);
        stage.post(() -> {
            if(isFinishing()||isDestroyed())return;
            scale=Math.min(stage.getWidth()/(float)width,stage.getHeight()/(float)height);
            if(SavedSession.exists(prefs)){
                prefs.edit().remove("token").remove("media").apply();
                restoreServer();return;
            }
            if(prefs.getBoolean("preferAbs",false)){address();login(false);return;}
            if(!Connect.homeAddress(host)){address();return;}
            try {
                pc=new Connect(Connect.server(host),prefs.getString("token",""),prefs.getString("media",""));
                rememberPC(pc);
                load();
            } catch (IllegalArgumentException e) { pairing(""); }
        });
    }
    @Override protected void onResume(){
        super.onResume();
        foreground=true;
        if(dawn!=null&&dawn.isPaused())dawn.resume();
        if(fox!=null)fox.showState(player,true);
        ui.removeCallbacks(tick);ui.post(tick);
        if(requests!=null)requests.visible=true;
        if(screen==Screen.SHELF)load();
        else if(screen==Screen.PLAYER)check();
    }
    @Override protected void onPause(){
        if(reader!=null)reader.flush();
        if(requests!=null)requests.visible=false;
        foreground=false;
        if(dawn!=null)dawn.pause();
        if(fox!=null)fox.showState(null,false);
        if(!service){
            ui.removeCallbacks(tick);
            if(player!=null)player.pause();
        }
        super.onPause();
    }
    @Override protected void onDestroy(){
        if(dawn!=null){dawn.cancel();dawn=null;}
        if(requests!=null)requests.close();
        generation++;
        cancelled=true;closeBook(true);
        jobs.shutdown();reports.shutdown();
        covers.shutdownNow();
        ui.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
    private int px(float n){return Math.round(n*scale);}
    private GradientDrawable tile(int color,int radius,int edge){
        GradientDrawable d=new GradientDrawable();
        d.setCornerRadius(px(radius));d.setColor(color);
        if(edge!=0)d.setStroke(px(2),edge);
        return d;
    }
    private <T extends View> T place(T v,int x,int y,int w,int h){
        FrameLayout.LayoutParams p=new FrameLayout.LayoutParams(px(w),px(h));
        p.leftMargin=(stage.getWidth()-px(width))/2+px(x);
        p.topMargin=(stage.getHeight()-px(height))/2+px(y);
        stage.addView(v,p);return v;
    }
    private TextView text(String s,int size,int color,int x,int y,int w,int h){
        TextView v=place(new TextView(this),x,y,w,h);
        v.setIncludeFontPadding(false);v.setText(s);v.setTextColor(color);
        v.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(size));
        v.setGravity(Gravity.CENTER_VERTICAL);v.setMaxLines(1);v.setEllipsize(TextUtils.TruncateAt.END);
        return v;
    }
    private TextView title(String s,int size,int x,int y,int w,int h){
        TextView t=text(s,size,CREAM,x,y,w,h);
        t.setTypeface(Typeface.SERIF);return t;
    }
    private TextView button(String s,int x,int y,int w,int h,Runnable action){
        TextView b=text(s,15,CREAM,x,y,w,h);
        b.setGravity(Gravity.CENTER);b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setFocusable(true);b.setFocusableInTouchMode(!phone);b.setClickable(true);
        b.setOnClickListener(v -> action.run());
        if(phone){
            android.graphics.drawable.StateListDrawable bg=new android.graphics.drawable.StateListDrawable();
            bg.addState(new int[]{android.R.attr.state_pressed},tile(0xff486b62,12,0));
            bg.addState(new int[]{},tile(0xff214744,12,0));b.setBackground(bg);
            return b;
        }
        tvFocus(b,h/2,TVArt.PANEL);
        return b;
    }
    private void begin(Screen s,String label){
        if(dawn!=null){dawn.cancel();dawn=null;}
        featured=null;
        screen=s;generation++;
        if(getWindow()!=null)lightRoom();
        if(s==Screen.PLAYER&&foreground){ui.removeCallbacks(tick);ui.postDelayed(tick,500);}
        stage.removeAllViews();covers.getQueue().clear();
        stage.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,
            new int[]{roomColour(),0xff102d2c,0xff081a1c}));
        if(phone){
            placeFox(14,11,44);
            if(s==Screen.SHELF&&dashboardHost()!=null){
                welcomeButton(60,9,91,48);
                TextView find=button("Find a book",157,9,98,48,()->missingBooks(true));
                find.setTextColor(GOLD);find.setTag("find");
                button("Missing books",261,9,112,48,()->missingBooks(false)).setTag("missing");
                return;
            }
            if(s==Screen.SHELF&&pc!=offline)welcomeButton(60,10,125,46);
            else title("Pagewave",24,61,11,135,42);
            if(s!=Screen.PLAYER&&!listenerButton(s))text(label,11,GOLD,195,14,176,38).setGravity(Gravity.RIGHT|Gravity.CENTER_VERTICAL);
            return;
        }
        stage.setBackground(new TVArt.Backdrop(roomColour(),s==Screen.ADDRESS||s==Screen.CODE?736:525,false));
        tvHeader();
    }
    private void tvHeader(){
        placeFox(41,19,47);
        title("Pagewave",23,91,21,119,42);
        place(new View(this),48,75,864,1).setBackgroundColor(0x1cffffff);
        if(screen!=Screen.SHELF)return;
        if(pc==offline){
            button("Go back",796,22,116,40,this::leaveDownloads);
            return;
        }
        if(dashboardHost()!=null){
            tab("Home",211,63,landing,this::showHome);
            tab("Library",279,71,!landing,this::browse);
            tab("Find a book",355,105,false,()->missingBooks(true)).setTag("find");
            tab("Missing books",465,123,false,()->missingBooks(false)).setTag("missing");
            tab("Downloads",593,99,false,this::downloads);
            tab("Settings",697,79,false,this::tvSettings);
            tab("Statistics",781,102,false,()->journey("report"));
            return;
        }
        tab("Home",229,74,landing,this::showHome);
        tab("Library",310,87,!landing,this::browse);
        if(pc instanceof Provider)tab("Downloads",404,116,false,this::downloads);
        tab("Settings",pc instanceof Provider?527:404,96,false,this::tvSettings);
        boolean profile=pc.listeners.containsKey(pc.listener),multiple=pc.listeners.size()>1;
        TextView greeting=multiple?button(hello(),643,22,269,40,()->pickListener(pc)):
            text(hello(),15,TVArt.MUTED,643,22,269,40);
        greeting.setGravity(Gravity.RIGHT|Gravity.CENTER_VERTICAL);
        greeting.setPadding(px(6),0,px(profile?49:0),0);
        if(profile)portrait(pc,pc.listener,873,26,32);
    }
    private TextView tab(String s,int x,int w,boolean current,Runnable action){
        TextView v=button(s,x,22,w,40,action);
        v.setBackground(null);v.setTextColor(current?TVArt.GOLD:TVArt.MUTED);
        v.setSelected(current);
        if(current)place(new View(this),x+13,71,w-26,3).setBackground(tile(TVArt.GOLD,2,0));
        v.setOnFocusChangeListener((view,on)->{
            v.setBackground(on?tile(TVArt.GOLD,20,0):null);
            v.setTextColor(on?TVArt.INK:current?TVArt.GOLD:TVArt.MUTED);
        });
        return v;
    }
    private String dashboardHost(){
        return pc instanceof Provider&&!((Provider)pc).jelly?ServerHealth.host(pc.base):null;
    }
    private void serverDashboard(){
        String ip=dashboardHost();
        if(ip==null)return;
        Connect client=pc;
        LinearLayout list=new LinearLayout(this);list.setOrientation(LinearLayout.VERTICAL);
        list.setPadding(px(22),px(8),px(22),px(8));
        ScrollView scroll=new ScrollView(this);scroll.addView(list);
        String[] names={"Audiobookshelf","Pagewave Companion","Wizarrd"};
        int[] ports={13378,46328,8790};
        TextView[] labels=new TextView[3];
        for(int i=0;i<3;i++){
            TextView title=new TextView(this);title.setText(names[i]);
            title.setTypeface(Typeface.DEFAULT_BOLD);
            title.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(phone?18:17));
            title.setPadding(0,px(9),0,px(3));list.addView(title);
            TextView label=labels[i]=new TextView(this);
            label.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(phone?16:15));
            if(!phone){title.setTextColor(TVArt.TEXT);label.setTextColor(TVArt.GOLD);}
            list.addView(label);
        }
        TextView hint=new TextView(this);hint.setPadding(0,px(14),0,0);
        hint.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(phone?15:14));
        list.addView(hint);
        android.app.AlertDialog dialog=dialogBuilder().setTitle("Server dashboard").setView(scroll)
            .setNegativeButton("Close",null).setPositiveButton("Check again",null).show();
        Button refresh=dialog.getButton(-1);
        refresh.setOnClickListener(v->{
            refresh.setEnabled(false);
            for(TextView label:labels)label.setText("Checking…");
            hint.setText("Read-only check on your home network");
            jobs.execute(()->{
                String[] status=ServerHealth.check(ip);
                runOnUiThread(()->{
                    if(!dialog.isShowing()||isFinishing()||isDestroyed())return;
                    if(pc!=client){dialog.dismiss();return;}
                    for(int i=0;i<3;i++)labels[i].setText(status[i]+"  ·  http://"+ip+":"+ports[i]);
                    hint.setText(status[2].equals("Sign-in disabled")?"Set a Wizarrd administrator password before linking a library.":
                        Arrays.asList(status).contains("Unreachable")||Arrays.asList(status).contains("Unexpected reply")?
                        "Check Wi-Fi and service ports. Companion and Wizarrd are optional.":
                        "Sign in to Wizarrd in a browser to check the library link and monitoring settings.");
                    refresh.setEnabled(true);
                });
            });
        });
        refresh.performClick();
    }
    private void tvSettings(){
        List<String> actions=new ArrayList<>(Arrays.asList("Personalise","My passport","Refresh library"));
        if(dashboardHost()!=null){actions.add("Server dashboard");actions.add("Search health");}
        if(pc.listeners.size()>1)actions.add("Switch profile");
        actions.add("Disconnect");
        tvMenu("Settings",actions.toArray(new String[0]),i->{
            switch(actions.get(i)){
                case "Personalise":preferences();break;
                case "Server dashboard":serverDashboard();break;
                case "Search health":missingBooks(true,true);break;
                case "My passport":passport();break;
                case "Refresh library":coverCheckAt=0;load();break;
                case "Switch profile":pickListener(pc);break;
                case "Disconnect":tvMenu("Disconnect from this library?",new String[]{"Stay connected","Disconnect"},n->{if(n==1)disconnect();},null);break;
            }
        },null);
    }
    private void tvMenu(String heading,String[] actions,java.util.function.IntConsumer choose,Runnable cancel){
        if(phone){
            android.app.AlertDialog menu=dialogBuilder().setTitle(heading)
                .setItems(actions,(dialog,which)->choose.accept(which)).setNegativeButton("Cancel",null).create();
            if(cancel!=null)menu.setOnCancelListener(dialog->cancel.run());
            menu.show();return;
        }
        android.app.Dialog d=new android.app.Dialog(this,android.R.style.Theme_Material_Dialog_NoActionBar);
        LinearLayout list=new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);list.setPadding(px(24),px(24),px(24),px(22));
        TextView h=new TextView(this);h.setText(heading);h.setTextColor(TVArt.TEXT);
        h.setTypeface(Typeface.SERIF);h.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(26));
        h.setMaxLines(2);h.setEllipsize(TextUtils.TruncateAt.END);h.setPadding(px(9),0,px(8),px(17));
        list.addView(h,-1,-2);
        for(int i=0;i<actions.length;i++){
            final int which=i;
            TextView option=new TextView(this);
            option.setText(actions[i]);option.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(18));
            option.setGravity(Gravity.CENTER_VERTICAL);option.setPadding(px(16),0,px(16),0);
            option.setFocusable(true);option.setFocusableInTouchMode(true);
            option.setOnClickListener(v->{d.dismiss();choose.accept(which);});
            tvFocus(option,10,0);
            list.addView(option,-1,px(50));
        }
        d.setContentView(list);
        d.getWindow().setBackgroundDrawable(tile(0xff1a1c23,18,0));
        d.getWindow().setLayout(px(445),-2);d.getWindow().setDimAmount(.72f);
        if(cancel!=null)d.setOnCancelListener(dialog->cancel.run());
        d.show();list.getChildAt(1).requestFocus();
    }
    private void tvFocus(TextView b,int radius,int base){
        if(Build.VERSION.SDK_INT>=26)b.setDefaultFocusHighlightEnabled(false);
        b.setBackground(tile(base,radius,0));b.setTextColor(TVArt.TEXT);
        b.setOnFocusChangeListener((v,on)->{
            b.setTextColor(on?TVArt.INK:TVArt.TEXT);
            b.setBackground(tile(on?TVArt.GOLD:base,radius,0));
            b.animate().scaleX(on?1.035f:1f).scaleY(on?1.035f:1f).setDuration(130).start();
        });
    }
    private TextView displayTitle(String title,int size,int x,int y,int w,int h){
        TextView t=title(title,size,x,y,w,h);
        t.setMaxLines(2);t.setGravity(Gravity.BOTTOM);
        t.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
        t.setHyphenationFrequency(android.text.Layout.HYPHENATION_FREQUENCY_NONE);
        while(size>23&&t.getPaint().measureText(title)>px(w)*1.8f)t.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(--size));
        return t;
    }
    private void bar(Book b,int x,int y,int w){
        place(new View(this),x,y,w,4).setBackground(tile(0x3cffffff,2,0));
        if(b.done||b.pos>0)place(new View(this),x,y,b.done?w:Math.max(2,(int)(w*Math.min(1d,(double)b.pos/b.duration))),4)
            .setBackground(tile(TVArt.GOLD,2,0));
    }
    private View bookFocus(Book b,int x,int y,int w,int h){
        View outline=place(new View(this),x-6,y-6,w+12,h+12);
        if(Build.VERSION.SDK_INT>=26)outline.setDefaultFocusHighlightEnabled(false);
        outline.setFocusable(true);outline.setFocusableInTouchMode(true);
        outline.setContentDescription(b.title+", "+b.author+", "+timeLeft(b)+(b.source.optBoolean("hasEpub")?", EPUB available":""));
        outline.setOnClickListener(v->choose(b));
        outline.setOnFocusChangeListener((v,on)->{
            v.setBackground(on?tile(0,11,TVArt.GOLD):null);
            v.animate().scaleX(on?1.02f:1).scaleY(on?1.02f:1).setDuration(120).start();
        });
        return outline;
    }
    private void tvHome(Book b){
        int x=50,w=465;
        cover(b,599,93,284);
        displayTitle(b.title,39,x,90,w,97);
        String series=b.source.optString("series",""),volume=b.source.optString("volume","");
        String by=b.author;
        if(!series.isEmpty()&&!series.equalsIgnoreCase(b.title))by+=(by.isEmpty()?"":"   ·   ")+series+(volume.isEmpty()?"":"  #"+volume);
        text(by,18,TVArt.MUTED,x,192,490,31);
        bar(b,x,244,w);
        String note=Connect.prompt(tone(),b,System.currentTimeMillis());
        if(note.equals(b.author))note="Your library";
        text(note,15,TVArt.MUTED,x,254,263,29);
        TextView remaining=text((!b.done&&b.pos>0?Math.min(99,b.pos*100/b.duration)+"%   ·   ":"")+timeLeft(b),15,TVArt.GOLD,315,254,200,29);
        remaining.setGravity(Gravity.RIGHT|Gravity.CENTER_VERTICAL);
        String label=Connect.offer(b,System.currentTimeMillis())?"Continue here":b.done?"Listen again":b.pos>0?"Resume":"Start listening";
        TextView resume=button("▶   "+label,x,299,202,50,()->choose(b));
        resume.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(18));
        button("Find a listen",265,299,143,50,this::suggestions);
        if(b.source.optBoolean("hasEpub"))text("EPUB available",13,TVArt.MUTED,423,299,118,50);
        List<Book> picks=TVShelf.picks(books,b);
        Book next=Connect.nextVolume(books,b);
        place(new View(this),48,393,864,1).setBackgroundColor(0x26ffffff);
        if(picks.isEmpty()){
            title("Your library",24,50,422,270,40);
            text("One book on your shelf",16,TVArt.MUTED,50,463,365,28);
            button("Open library",667,436,190,48,this::browse);
        }else{
            for(int i=0;i<picks.size();i++){
                Book p=picks.get(i);
                int left=50+i*219;
                cover(p,left,424,76);
                TextView name=text(p.title,15,TVArt.TEXT,left+87,424,119,46);
                name.setMaxLines(2);name.setTypeface(Typeface.DEFAULT_BOLD);
                text(p==next?"Next in series":timeLeft(p),13,p==next?TVArt.GOLD:TVArt.MUTED,left+87,470,118,25);
                bookFocus(p,left,424,202,76);
            }
        }
        resume.requestFocus();
    }
    private void tvLibrary(int focus){
        TVShelf layout=new TVShelf(books,filtered,page,focus,returnBook);
        returnBook=null;page=layout.page;
        int last=layout.last;
        List<Book> list=layout.list;
        title(pc==offline?"Downloads":filtered?"In progress":"Your library",32,48,90,393,48);
        TextView filter=button(filtered?"All books":"In progress",650,96,146,40,()->{filtered=!filtered;page=0;shelf(0);});
        button("Refresh",806,96,106,40,()->{coverCheckAt=0;load();});
        if(list.isEmpty()){
            String empty=filtered?"No books in progress":pc==offline?"No downloads yet":"Your shelf is empty";
            title(empty,30,49,205,850,50);
            text(filtered?"Select All books to see the rest of your library.":pc==offline?
                "Choose Download in the player to listen offline.":"Add a book to your library, then choose Refresh.",18,TVArt.MUTED,50,263,861,45);
            filter.requestFocus();return;
        }
        int count=layout.count;
        TextView detail=text("",16,TVArt.MUTED,49,390,862,48);detail.setMaxLines(2);
        for(int i=0;i<count;i++){
            Book b=layout.at(i);
            int x=49+176*i;
            cover(b,x,165,156);
            if(b.pos>0||b.done)bar(b,x,334,156);
            TextView name=text(b.title,16,TVArt.TEXT,x,344,158,44);
            name.setMaxLines(2);name.setTypeface(Typeface.DEFAULT_BOLD);
            name.setGravity(Gravity.TOP);
            View target=bookFocus(b,x,165,156,156);
            View.OnFocusChangeListener ring=target.getOnFocusChangeListener();
            target.setOnFocusChangeListener((v,on)->{
                ring.onFocusChange(v,on);name.setTextColor(on?TVArt.GOLD:TVArt.TEXT);
                if(on)detail.setText((name.getPaint().measureText(b.title)>px(278)?b.title+"    ·    ":"")+(b.author.isEmpty()?"":b.author+"    ·    ")+timeLeft(b)
                    +(b.source.optBoolean("hasEpub")?"    ·    EPUB":"")+(pc==offline?"    ·    "+space(downloadBytes.get(b.id)):""));
            });
            final int col=i;
            target.setOnKeyListener((v,k,event)->{
                if(event.getAction()!=KeyEvent.ACTION_DOWN)return false;
                if(k==KeyEvent.KEYCODE_DPAD_RIGHT&&col==4&&page<last){page++;shelf(0);return true;}
                if(k==KeyEvent.KEYCODE_DPAD_LEFT&&col==0&&page>0){page--;shelf(4);return true;}
                return false;
            });
            if(i==layout.focus)target.requestFocus();
        }
        place(new View(this),48,443,864,1).setBackgroundColor(0x26ffffff);
        text(list.size()+(list.size()==1?" book":" books")+"    ·    Page "+(page+1)+" of "+(last+1),16,TVArt.MUTED,49,464,417,42);
        if(page>0)button("Previous",650,464,124,42,()->{page--;shelf(4);});
        if(page<last)button("Next page",784,464,128,42,()->{page++;shelf(0);});
    }
    private TextView transport(int id,String label,int center,int size,Runnable action){
        TVArt.Transport v=place(new TVArt.Transport(this,id,label,phone),center-size/2,(phone?497:355)-size/2,size,size);
        if(Build.VERSION.SDK_INT>=26)v.setDefaultFocusHighlightEnabled(false);
        v.setOnClickListener(btn->action.run());
        v.setOnFocusChangeListener((btn,on)->{
            if(!phone)btn.animate().scaleX(on?1.12f:1).scaleY(on?1.12f:1).setDuration(135).start();
            btn.invalidate();
        });
        return v;
    }
    private ImageView portrait(Connect client,String id,int x,int y,int size){
        ImageView face=place(new ImageView(this),x,y,size,size);
        face.setScaleType(ImageView.ScaleType.CENTER_CROP);
        GradientDrawable circle=new GradientDrawable();
        circle.setShape(GradientDrawable.OVAL);circle.setColor(INK);
        face.setBackground(circle);face.setClipToOutline(true);
        face.setImageResource(Faces.drawable(client.avatars.get(id)));
        if(client.photos.contains(id)){
            final int g=generation;
            final String key="portrait:"+id;
            Bitmap cached=cache.get(key);
            if(cached!=null)face.setImageBitmap(cached);
            else covers.execute(()->{
                try{
                    byte[] data=client.portrait(id);
                    Bitmap picture=BitmapFactory.decodeByteArray(data,0,data.length);
                    ui.post(()->{
                        if(g==generation&&pc==client&&picture!=null){
                            cache.put(key,picture);face.setImageBitmap(picture);
                        }
                    });
                }catch(java.io.IOException ignored){/* Keep the illustration if the photo is unavailable. */}
            });
        }
        return face;
    }
    private String personal(String key,String fallback){
        return prefs.getString(key+pc.personalKey(),fallback);
    }
    private String room(){return personal("room",pc.rooms.getOrDefault(pc.listener,"day"));}
    private int roomColour(){
        if(pc==null||pc==offline)return 0xff1b4743;
        String r=room();
        Calendar now=Calendar.getInstance();int h=now.get(Calendar.HOUR_OF_DAY);
        if(r.equals("season"))r=new String[]{"aurora","rain","day","fire"}[((now.get(Calendar.MONTH)+1)%12)/3];
        if(r.equals("day"))r=h<12?"fire":h>=18?"rain":"plain";
        return r.equals("fire")?0xff643c2d:r.equals("rain")?0xff273d63:r.equals("aurora")?0xff493c6b:0xff1b4743;
    }
    private boolean nightLight(){return prefs.getBoolean("dim"+pc.personalKey(),pc.dimmed.contains(pc.listener));}
    private void lightRoom(){
        int h=Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        stage.setAlpha(pc!=null&&pc!=offline&&nightLight()&&(h>=21||h<6)?.83f:1f);
    }
    private String nickname(){
        return personal("nick",pc.nicknames.getOrDefault(pc.listener,pc instanceof Provider?((Provider)pc).defaultName(prefs.getString("absUser","")):""));
    }
    private String tone(){return personal("tone",pc.tones.getOrDefault(pc.listener,"Cosy"));}
    private String hello(){return Connect.greeting(nickname(),tone(),Calendar.getInstance().get(Calendar.HOUR_OF_DAY));}
    private void welcomeButton(int x,int y,int w,int h){
        TextView edit=button("Personalise",x,y,w,h,this::preferences);
        edit.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(14));
    }
    android.app.AlertDialog.Builder dialogBuilder(){
        if(phone)return new android.app.AlertDialog.Builder(this);
        return new android.app.AlertDialog.Builder(this){
            @Override public android.app.AlertDialog show(){
                android.app.AlertDialog dialog=super.show();
                Window win=dialog.getWindow();
                win.setDimAmount(.72f);win.setBackgroundDrawable(tile(0xff1a1c23,16,0));
                for(int id:new int[]{-1,-2,-3}){
                    Button b=dialog.getButton(id);
                    if(b==null||b.getVisibility()!=View.VISIBLE)continue;
                    b.setAllCaps(false);b.setTypeface(Typeface.DEFAULT_BOLD);
                    tvFocus(b,10,TVArt.PANEL);
                    if(b.hasFocus())b.getOnFocusChangeListener().onFocusChange(b,true);
                }
                return dialog;
            }
        };
    }
    private void preferences(){
        LinearLayout form=new LinearLayout(this);form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(px(18),0,px(18),0);
        EditText name=new EditText(this);name.setSingleLine();name.setHint("Display name");name.setText(nickname());form.addView(name);
        Spinner style=new Spinner(this);
        List<String> tones=Arrays.asList("Cosy","Adventurous","Playful","Minimal");
        style.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,tones));
        style.setSelection(Math.max(0,tones.indexOf(tone())));form.addView(style);
        List<String> rooms=Arrays.asList("day","season","aurora","rain","fire","plain");
        Spinner roomChoice=new Spinner(this);
        roomChoice.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,
            new String[]{"Daylight","Seasons","Northern lights","Rainy skyline","Ember woods","Evergreen"}));
        roomChoice.setSelection(Math.max(0,rooms.indexOf(room())));form.addView(roomChoice);
        CheckBox dim=new CheckBox(this);dim.setText("Dim from 9 pm to 6 am");dim.setChecked(nightLight());form.addView(dim);
        String key=pc.personalKey();
        CheckBox tracking=new CheckBox(this);tracking.setText("Listening insights on this device");
        tracking.setChecked(prefs.getBoolean("insights"+key,true));form.addView(tracking);
        CheckBox byVoice=new CheckBox(this);byVoice.setText("Remember speed by narrator");
        byVoice.setChecked(prefs.getBoolean("byVoice"+key,false));form.addView(byVoice);
        if(!phone){
            android.content.res.ColorStateList gold=android.content.res.ColorStateList.valueOf(TVArt.GOLD);
            for(CheckBox box:new CheckBox[]{dim,tracking,byVoice})box.setButtonTintList(gold);
            name.setBackgroundTintList(gold);
        }
        if(phone&&dashboardHost()!=null){
            Button check=new Button(this);check.setText("Server dashboard");
            check.setOnClickListener(v->serverDashboard());form.addView(check);
        }
        ScrollView scroll=new ScrollView(this);scroll.addView(form);
        dialogBuilder().setTitle("Personalise Pagewave").setView(scroll)
            .setNegativeButton("Cancel",null).setNeutralButton("Reset",(d,v)->{
                prefs.edit().remove("nick"+key).remove("tone"+key).remove("room"+key).remove("dim"+key).remove("byVoice"+key).apply();shelf(0);
            }).setPositiveButton("Save",(d,v)->{
                String nick=name.getText().toString().trim();
                prefs.edit().putString("nick"+key,nick.substring(0,Math.min(48,nick.length())))
                    .putString("tone"+key,tones.get(style.getSelectedItemPosition()))
                    .putBoolean("byVoice"+key,byVoice.isChecked()).putBoolean("insights"+key,tracking.isChecked())
                    .putBoolean("dim"+key,dim.isChecked()).putString("room"+key,rooms.get(roomChoice.getSelectedItemPosition())).apply();shelf(0);
            }).show();
    }
    private boolean listenerButton(Screen s){
        if(s!=Screen.SHELF||pc==null||!pc.listeners.containsKey(pc.listener))return false;
        int x=phone?190:236,y=phone?10:22,w=phone?180:252,h=phone?48:46;
        String name=hello();
        boolean multiple=pc.listeners.size()>1;
        TextView label;
        if(multiple){
            label=button(name,x,y,w,h,()->pickListener(pc));
            label.setContentDescription(name+", switch profile");
            TextView arrow=text("▾",17,SAGE,x+w-30,y,25,h);
            arrow.setGravity(Gravity.CENTER);arrow.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }else label=text(name,15,CREAM,x,y,w,h);
        label.setGravity(Gravity.CENTER_VERTICAL);
        label.setPadding(px(49),0,px(multiple?30:12),0);
        portrait(pc,pc.listener,x+7,y+(h-34)/2,34);
        return true;
    }
    private void pickListener(Connect client){
        List<String> ids=new ArrayList<>(client.listeners.keySet());
        int index=Math.max(0,ids.indexOf(client.listener));
        showProfiles(client,ids,index);
    }
    private void showProfiles(Connect client,List<String> ids,int focus){
        begin(Screen.PROFILES,"PROFILES");
        int g=generation;
        ProfileGrid grid=new ProfileGrid(phone,ids.size(),focus);
        title("Who’s listening?",phone?31:36,0,grid.headingY,width,54).setGravity(Gravity.CENTER);
        View initial=null;
        for(int index=grid.start;index<grid.end;index++){
            String id=ids.get(index),name=client.listeners.get(id);
            boolean current=id.equals(client.listener);
            String role=id.equals("owner")?"Library owner":client.children.contains(id)?"Child":"Listener";
            int x=grid.x(index),y=grid.y(index),size=grid.diameter;
            int cx=x+grid.cardWidth/2,top=y+12;
            View card=place(new View(this),x,y,grid.cardWidth,grid.cardHeight);
            card.setContentDescription(name+", "+role+(current?", current profile":""));
            card.setFocusable(true);card.setFocusableInTouchMode(!phone);
            card.setOnClickListener(v->{
                if(g!=generation||pc!=client)return;
                if(current){shelf(0);return;}
                client.listener=id;page=0;filtered=false;returnBook=null;
                landing=true;books.clear();load();
            });
            android.graphics.drawable.StateListDrawable states=new android.graphics.drawable.StateListDrawable();
            states.addState(new int[]{android.R.attr.state_pressed},tile(0xff275650,16,GOLD));
            states.addState(new int[]{android.R.attr.state_focused},tile(phone?0xff204842:TVArt.PANEL,16,GOLD));
            states.addState(new int[]{},tile(0,16,0));
            card.setBackground(states);
            if(current)place(new View(this),cx-size/2-5,top-5,size+10,size+10)
                .setBackground(tile(0,size,0xff89dbc1));
            portrait(client,id,cx-size/2,top,size);
            if(current){
                TextView tick=text("✓",17,INK,cx+size/2-21,top+size-22,27,27);
                tick.setGravity(Gravity.CENTER);tick.setTypeface(Typeface.DEFAULT_BOLD);
                tick.setBackground(tile(0xff89dbc1,16,INK));
                tick.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            }
            TextView caption=text(name,phone?16:18,CREAM,x+4,top+size+7,grid.cardWidth-8,26);
            caption.setGravity(Gravity.CENTER);caption.setTypeface(Typeface.DEFAULT_BOLD);
            caption.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            TextView detail=text(current?"Listening now":role,phone?13:14,current?0xff9ae2c8:SAGE,
                x+4,top+size+32,grid.cardWidth-8,20);
            detail.setGravity(Gravity.CENTER);detail.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            if(index==focus)initial=card;
        }
        int bottom=phone?637:469;
        boolean switching=!client.listener.isEmpty();
        button(switching?"Back":"Disconnect",phone?20:52,bottom,phone?118:136,phone?48:42,
            ()->{if(switching)shelf(0);else disconnect();});
        int capacity=grid.capacity();
        if(ids.size()>capacity){
            text((grid.start/capacity+1)+" / "+((ids.size()-1)/capacity+1),14,SAGE,phone?142:386,bottom,
                phone?76:188,phone?48:42).setGravity(Gravity.CENTER);
            if(grid.start>0)button("Prev",phone?223:666,bottom,phone?69:110,phone?48:42,
                ()->showProfiles(client,ids,grid.start-capacity));
            if(grid.end<ids.size())button("Next",phone?300:790,bottom,phone?70:118,phone?48:42,
                ()->showProfiles(client,ids,grid.end));
        }
        if(!phone&&initial!=null)initial.requestFocus();
    }
    private void friends(){
        EditText field=new EditText(this);
        field.setSingleLine(true);
        field.setHint("listen.example.org");
        field.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_URI);
        field.setText(getSharedPreferences("friends",0).getString("host",""));
        dialogBuilder().setTitle("Pagewave Friends").setMessage("Accept your invitation on your phone first. Enter your host’s domain to listen in the browser.")
            .setView(field).setNegativeButton("Cancel",null).setPositiveButton("Open website",(d,w)->{
                String host=field.getText().toString().trim().toLowerCase(java.util.Locale.ROOT)
                    .replaceFirst("^https://","").replaceFirst("/$","");
                if(host.length()>253||!host.matches("(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}")){
                    Toast.makeText(this,"Enter the domain from your invitation.",Toast.LENGTH_LONG).show();return;
                }
                try{
                    startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,
                        android.net.Uri.parse("https://"+host+"/")).addCategory(android.content.Intent.CATEGORY_BROWSABLE));
                    getSharedPreferences("friends",0).edit().putString("host",host).apply();
                }catch(android.content.ActivityNotFoundException e){
                    Toast.makeText(this,"Install a browser to open Pagewave Friends.",Toast.LENGTH_LONG).show();
                }
            }).show();
    }
    private void tvSources(){
        begin(Screen.SOURCES,"");
        stage.setBackground(new TVArt.Backdrop(0xff845735,727,true));
        title("Where are your books?",36,50,146,482,96).setMaxLines(2);
        text("Sign in to your server or pair this TV with Pagewave on your PC.",19,TVArt.MUTED,52,250,398,90).setMaxLines(3);
        hint=text("",16,TVArt.GOLD,52,382,414,92);hint.setMaxLines(3);
        TextView abs=button("Audiobookshelf",552,130,326,64,()->login(false));
        TextView jelly=button("Jellyfin",552,211,326,64,()->login(true));
        TextView pair=button("Pair with PC",552,292,326,64,this::pcAddress);
        TextView downloads=button("Open downloads",552,373,326,64,this::downloads);
        TextView club=button("Pagewave Friends",52,322,305,52,this::friends);
        for(TextView option:new TextView[]{abs,jelly,pair,downloads,club}){
            tvFocus(option,12,TVArt.PANEL);
            option.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(19));
        }
        abs.requestFocus();
    }
    private void address(){
        if(phone)pcAddress();else tvSources();
    }
    private void pcAddress(){
        entry=host;keypad(false,"");
        int g=generation;
        hint.setText("Looking for Pagewave on your network…");
        covers.execute(()->{
            String found=Connect.discover();
            ui.post(()->{
                if(g!=generation||!entry.equals(host))return;
                if(found==null){hint.setText("Enter the address shown on your PC.");return;}
                entry=found;displayEntry();
                hint.setText("Found Pagewave. Check this address on the PC.");
                stage.findViewWithTag("submit").requestFocus();
            });
        });
    }
    private void pairing(String message){
        entry="";keypad(true,message);
    }
    private void keypad(boolean pin,String message){
        begin(pin?Screen.CODE:Screen.ADDRESS,pin?(phone?"PAIR YOUR PHONE":"PAIR YOUR TV"):"WELCOME");
        if(phone){
            title(pin?"Pair this phone":"Find your PC",32,20,70,350,52);
            text(pin?"Enter the six digits shown on "+host+".":"Start sharing in Settings → Pagewave Connect on your PC, then enter its address.",16,SAGE,20,124,350,62).setMaxLines(3);
            value=text("",30,CREAM,20,194,350,50);
            hint=text(message,14,GOLD,20,244,350,47);hint.setMaxLines(2);
            String[] keys={"1","2","3","4","5","6","7","8","9",pin?"Clear":".","0","Delete"};
            for(int i=0;i<keys.length;i++){
                String k=keys[i];button(k,20+(i%3)*119,300+(i/3)*56,111,49,()->press(k));
            }
            button(pin?"Change PC":"Clear",20,527,111,51,()->{if(pin)address();else{entry="";displayEntry();}});
            button(pin?"Pair":"Continue",139,527,230,51,this::submit).setTag("submit");
            button("Jellyfin",20,591,87,48,()->login(true));
            button("Audiobookshelf",114,591,137,48,()->login(false));
            button("Downloads",258,591,111,48,this::downloads);
            if(!pin)button("Pagewave Friends",20,647,349,48,this::friends);
            displayEntry();return;
        }
        button("All sources",760,22,151,40,this::tvSources);
        title(pin?"Pair this screen":"Find your PC",40,62,126,445,62);
        TextView guide=text(pin?"Enter the six digits shown in Pagewave Connect on "+host+"."
          :"On your PC, open Settings → Pagewave Connect and start sharing. Enter the PC address here, including the dots.",
          18,SAGE,63,192,423,91);
        guide.setMaxLines(4);guide.setLineSpacing(px(3),1);
        value=text("",pin?36:30,CREAM,62,291,451,55);
        hint=text(message,15,GOLD,64,350,435,64);hint.setMaxLines(3);
        if(pin)button("Change PC",63,431,148,43,this::pcAddress);
        else button("Clear",63,431,105,43,()->{entry="";displayEntry();});
        String[] keys={"1","2","3","4","5","6","7","8","9",pin?"Clear":".","0","Delete"};
        for(int i=0;i<keys.length;i++){
            String k=keys[i];
            TextView key=button(k,557+(i%3)*111,91+(i/3)*75,98,62,()->press(k));
            key.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(k.length()>1?17:24));
            tvFocus(key,12,TVArt.PANEL);
            if(i==0)key.requestFocus();
        }
        TextView next=button(pin?"Pair":"Continue",557,393,320,62,this::submit);
        next.setTag("submit");
        displayEntry();
        if(!pin&&!entry.isEmpty())next.requestFocus();
    }
    private void displayEntry(){
        value.setText(screen==Screen.CODE?(entry+"······").substring(0,6):entry.isEmpty()?"PC address":entry);
    }
    private void press(String k){
        hint.setText("");
        boolean pin=screen==Screen.CODE;
        if(k.equals("Clear"))entry="";
        else if(k.equals("Delete"))entry=entry.substring(0,Math.max(0,entry.length()-1));
        else if(entry.length()<(pin?6:15))entry+=k;
        displayEntry();
        if(pin&&entry.length()==6)stage.findViewWithTag("submit").requestFocus();
    }
    private final Provider.Places places=new Provider.Places(){
        public String get(String id){return prefs.getString("position"+id,null);}
        public void put(String id,String data){prefs.edit().putString("position"+id,data).apply();}
    };
    private SavedSession savedSession(){
        return new SavedSession(prefs,()->ui.post(()->{
            if(!isDestroyed())Toast.makeText(this,"Could not keep you signed in securely. Sign in again next time.",Toast.LENGTH_LONG).show();
        }));
    }
    private void rememberPC(Connect connection){
        SavedSession saved=savedSession();
        jobs.execute(()->saved.save(connection.pairingState()));
    }
    private void restoreServer(){
        begin(Screen.WAIT,"SIGN IN");
        title("Opening your library…",phone?26:34,phone?20:62,phone?241:192,phone?350:815,66);
        int g=generation;
        SavedSession saved=savedSession();
        jobs.execute(()->{
            try{
                Connect restored=saved.restore(places,host);
                ui.post(()->{if(g==generation){pc=restored;load();}});
            }catch(Exception e){
                ui.post(()->{
                    if(g!=generation)return;
                    SavedSession.forget(prefs);
                    address();
                    if(prefs.contains("preferAbs"))login(!prefs.getBoolean("preferAbs",true));
                    Toast.makeText(this,"Could not open your saved session. Please sign in again.",Toast.LENGTH_LONG).show();
                });
            }
        });
    }
    private void login(boolean jelly){
        LinearLayout form=new LinearLayout(this);form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(px(22),0,px(22),0);
        EditText url=new EditText(this),name=new EditText(this),password=new EditText(this);
        url.setHint("https://server.example.org");name.setHint("Username");password.setHint("Password");
        url.setText(prefs.getString("server"+jelly,""));
        if(!jelly)name.setText(prefs.getString("absUser",""));
        for(EditText field:new EditText[]{url,name,password}){field.setSingleLine();form.addView(field);}
        password.setInputType(129);password.setSaveEnabled(false);
        CheckBox insecure=new CheckBox(this);insecure.setText("Allow unencrypted HTTP on a trusted home IP");
        form.addView(insecure);
        CheckBox remember=new CheckBox(this);
        remember.setText(phone?"Keep me signed in on this phone":"Keep me signed in on this TV");
        remember.setChecked(true);
        form.addView(remember);
        if(!phone){
            android.content.res.ColorStateList tint=android.content.res.ColorStateList.valueOf(TVArt.GOLD);
            for(EditText f:new EditText[]{url,name,password}){
                f.setTextColor(TVArt.TEXT);f.setHintTextColor(TVArt.MUTED);
                f.setOnFocusChangeListener((v,on)->f.setBackgroundTintList(on?tint:android.content.res.ColorStateList.valueOf(0xff666976)));
            }
            remember.setButtonTintList(tint);insecure.setButtonTintList(tint);
        }
        if(!jelly){
            TextView syncInfo=new TextView(this);
            syncInfo.setText("Listening positions and finished books sync with this account. If both positions changed, you can choose which to keep.");
            form.addView(syncInfo);
        }
        ScrollView scroll=new ScrollView(this);scroll.addView(form);
        dialogBuilder().setTitle(jelly?"Jellyfin":"Audiobookshelf")
            .setView(scroll).setNegativeButton("Cancel",null).setPositiveButton("Sign in",(dialog,button)->{
                String raw=url.getText().toString().trim(),user=name.getText().toString(),secret=password.getText().toString();
                boolean allow=insecure.isChecked(),keep=remember.isChecked();
                password.setText("");
                String device=prefs.getString("device",UUID.randomUUID().toString());
                prefs.edit().putString("device",device).apply();
                begin(Screen.WAIT,"SIGN IN");title("Opening your library…",phone?24:31,phone?20:65,190,phone?350:770,74);
                int g=generation;
                jobs.execute(()->{
                    try{
                        Provider direct=new Provider(jelly,raw,allow,user,secret,device,places);
                        ui.post(()->{
                            if(g!=generation)return;
                            SharedPreferences.Editor edit=prefs.edit().putString("server"+jelly,raw).putBoolean("preferAbs",!jelly);
                            if(!jelly)edit.putString("absUser",user);
                            edit.apply();
                            SavedSession.forget(prefs);
                            if(keep){
                                SavedSession saved=savedSession();
                                jobs.execute(()->{
                                    try{direct.remember(saved);}
                                    catch(java.io.IOException ex){ui.post(()->Toast.makeText(this,"Sign in again next time.",Toast.LENGTH_LONG).show());}
                                });
                            }
                            pc=direct;load();
                        });
                    }catch(Exception e){ui.post(()->{if(g==generation){address();hint.setText("Check the server address, connection and sign-in details.");}});}
                });
            }).show();
    }
    private void waitForPC(){
        begin(Screen.WAIT,"CONNECT");
        if(phone){
            title(pc==offline?"Opening downloads…":"Opening your library…",26,20,241,350,62);
            if(pc!=offline)button("Downloads",20,356,168,50,this::downloads);
            return;
        }
        title(pc==offline?"Opening downloads…":"Opening your library…",32,52,206,856,63).setGravity(Gravity.CENTER);
        ProgressBar spinner=place(new ProgressBar(this),459,294,42,42);
        spinner.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(TVArt.GOLD));
    }
    private void submit(){
        if(screen==Screen.ADDRESS){
            if(!Connect.homeAddress(entry)){hint.setText("Use the home network address only, such as 192.168.1.20");return;}
            if(!entry.equals(host))forget();
            host=entry;
            prefs.edit().putString("host",host).apply();
            pairing("");return;
        }
        if(entry.length()!=6){hint.setText("Enter all six digits.");return;}
        String pin=entry,base=Connect.server(host);entry="";
        waitForPC();
        int g=generation;
        jobs.execute(()->{
            try{
                Connect c=Connect.pair(base,pin);
                ui.post(()->{
                    if(g!=generation)return;
                    pc=c;
                    SavedSession.forget(prefs);
                    prefs.edit().remove("preferAbs").apply();
                    rememberPC(c);
                    load();
                });
            }catch(Exception e){
                ui.post(()->{if(g==generation)pairing(e instanceof Connect.Failure?
                    "Code unavailable. Select New code on your PC.":"Cannot reach the PC. Check sharing and the address.");});
            }
        });
    }
    private void load(){
        waitForPC();int g=generation;Connect client=pc;
        Set<String> visible=downloadScope;
        jobs.execute(()->{
            try{
                if(client!=offline&&!(client instanceof Provider))client.deviceKind=phone?"Android":getPackageManager().hasSystemFeature("amazon.hardware.fire_tv")?"Fire TV":"Pagewave Connect";
                if(client!=offline&&!(client instanceof Provider)&&client.chooseListener()){
                    ui.post(()->{if(g==generation)pickListener(client);});return;
                }
                List<Book> next=client.books();
                if(client==offline&&visible!=null)next.removeIf(b->!visible.contains(b.id));
                // The serial library worker owns this snapshot until reconciliation completes.
                boolean reconcile=client!=offline&&(phone||client instanceof Provider);
                List<Book> copies=reconcile?offline.books():Collections.emptyList();
                Map<String,Long> sizes=new HashMap<>();
                long total=0;
                if(client==offline)for(Book b:next){
                    long bytes=offline.size(b);
                    sizes.put(b.id,bytes);total+=bytes;
                }
                final long bytesOnDisk=total;
                if(client instanceof Provider&&!((Provider)client).jelly){
                    Provider server=(Provider)client;
                    for(Book copy:copies){
                        if(!copy.source.optBoolean("hasEpub"))continue;
                        String key="leaf:"+copy.id+":"+copy.source.optString("epub","");
                        if(!prefs.getBoolean(key+"pending",false))continue;
                        for(Book online:next)if(copy.id.equals(online.id))try{
                            Book ready=server.prepare(online);
                            if(!copy.source.optString("epub","").equals(ready.source.optString("epub","")))break;
                            int value=prefs.getInt(key+"value",-1);
                            if(value>=0&&server.saveReading(online,prefs.getInt(key+"base",0),value)){
                                prefs.edit().putInt(key+"base",value).putBoolean(key+"pending",false).apply();
                            }else ui.post(()->Toast.makeText(this,"Open the online EPUB to review your reading position.",Toast.LENGTH_LONG).show());
                        }catch(Exception ignored){ /* Retain the offline change for the next refresh. */ }
                    }
                }
                int conflicts=reconcile?offline.reconcile(client,next,copies):0;
                ui.post(()->{
                    if(g!=generation)return;
                    downloadBytes=sizes;downloadTotal=bytesOnDisk;
                    long now=SystemClock.elapsedRealtime();
                    if(now>=coverCheckAt){checkedCovers.clear();coverCheckAt=now+300000;}
                    if(client instanceof Provider&&!((Provider)client).jelly&&insights())syncFinishLog(next);
                    books=next;lastCheck=SystemClock.elapsedRealtime();applyJournal();shelf(0);syncRatings(true);syncJournal(true);
                    if(client instanceof Provider&&!((Provider)client).choices.isEmpty()){
                        review((Provider)client,((Provider)client).choices.values().iterator().next());return;
                    }
                    if(conflicts>0)Toast.makeText(this,"Some offline progress could not sync. Both positions have been kept.",Toast.LENGTH_LONG).show();
                });
            }catch(Exception e){ui.post(()->{if(g==generation)unavailable(e);});}
        });
    }
    private void forget(){
        prefs.edit().remove("companionConsent").remove("journeyConsent").remove("ratingConsent").remove("journalConsent").apply();
        SavedSession.forget(prefs);
        landing=true;pc=null;books.clear();cache.evictAll();checkedCovers.clear();page=0;returnBook=null;filtered=false;
    }
    private void disconnect(){
        if(pc instanceof Provider){
            prefs.edit().remove("preferAbs").apply();
        }
        if(pc==offline){leaveDownloads();return;}
        Connect c=pc;
        forget();
        jobs.execute(()->{try{c.post("leave","");}catch(Exception ignored){}});
        if(c instanceof Provider)address();else pairing("Disconnected. Choose New code on the PC to pair again.");
    }
    private void unavailable(Exception error){
        closeBook(false);
        if(pc instanceof Provider){
            Provider provider=(Provider)pc;
            if(error instanceof Connect.Failure&&((Connect.Failure)error).status==401){
                forget();address();login(provider.jelly);
                Toast.makeText(this,"Your session ended. Please sign in again.",Toast.LENGTH_LONG).show();
                return;
            }
            begin(Screen.WAIT,"CONNECT");
            if(phone){
                title("Couldn’t open your library",25,20,191,350,62);
                text("Check your network and server, then try again. You can still listen to downloads.",16,SAGE,20,254,350,88).setMaxLines(4);
                button("Try again",20,354,169,49,this::load);
                button("Disconnect",200,354,169,49,this::disconnect);
                button("Downloads",20,416,349,49,this::downloads);
            }else{
                title("Couldn’t open your library",32,62,160,815,66);
                text("Check your network and server, then try again.",18,SAGE,64,233,830,42);
                button("Try again",64,310,158,48,this::load).requestFocus();
                button("Disconnect",240,310,170,48,this::disconnect);
                button("Downloads",428,310,168,48,this::downloads);
            }
            return;
        }
        if(error instanceof Connect.Failure&&((Connect.Failure)error).status==401){
            forget();pairing("Session ended. Get a new code on your PC.");return;
        }
        begin(Screen.WAIT,"CONNECT");
        if(phone){
            title("Your PC is out of reach",27,20,191,350,62);
            text("Check that Pagewave is sharing on "+host+" and your PC is awake.",16,SAGE,20,260,350,76).setMaxLines(3);
            button("Try again",20,354,169,49,this::load);
            button("Change PC",200,354,169,49,()->{disconnect();address();});
            button("Downloads",20,416,349,49,this::downloads);return;
        }
        title("Your PC is out of reach",34,62,160,815,66);
        text("Check that Pagewave is sharing on "+host+" and your PC is awake.",18,SAGE,64,233,830,42);
        button("Try again",64,310,140,48,this::load).requestFocus();
        button("Change PC",221,310,142,48,()->{disconnect();address();});
    }
    private void check(){
        if(!foreground||pc==null||checking||pc==offline||pc instanceof Provider)return;
        lastCheck=SystemClock.elapsedRealtime();checking=true;
        Connect client=pc;
        jobs.execute(()->{
            try{
                String id=new JSONObject(client.post("session","")).optString("play","");
                if(!id.isEmpty()){
                    List<Book> next=client.books();
                    ui.post(()->{
                        if(client!=pc||!foreground)return;
                        if(screen==Screen.PLAYER&&player.wantsPlay){
                            message("Pause this book and send again from your PC.");return;
                        }
                        if(screen!=Screen.SHELF&&screen!=Screen.PLAYER)return;
                        for(Book b:next)if(b.id.equals(id)){
                            closeBook(false);books=next;openBook(b);break;
                        }
                    });
                }
            }
            catch(Exception e){ui.post(()->{if(foreground&&client==pc&&(screen==Screen.SHELF||screen==Screen.PLAYER))unavailable(e);});}
            finally{ui.post(()->checking=false);}
        });
    }

    private Bitmap cachedCover(Book b){
        Bitmap full=cache.get(b.id);
        return full!=null?full:cache.get("thumb:"+b.id);
    }
    private void cover(Book b,int x,int y,int side){
        Bitmap cached=b.cover?cachedCover(b):null;
        if(!phone){
            int tone=SPINES[Math.abs(b.title.hashCode()%SPINES.length)];
            if(side>180){
                for(int i=4;i>0;i--){
                    int pad=i*3;
                    place(new View(this),x-pad,y-pad+7,side+pad*2,side+pad*2)
                        .setBackground(tile(0x13000000,9+pad,0));
                }
            }
            if(cached==null){
                View jacket=place(new View(this),x,y,side,side);
                jacket.setBackground(new TVArt.Jacket(b.title,tone,px(side)));
                jacket.setClipToOutline(true);
                int font=Math.max(9,side/11);
                TextView fallback=title(b.title,font,x+side/10,y+side/10,side*8/10,side*36/100);
                fallback.setMaxLines(3);fallback.setGravity(Gravity.CENTER);
            }
        }else if(cached==null){
        // Cloth binding and a small foil wave for titles without cover art.
        int seed=Math.abs(b.title.hashCode()%SPINES.length);
        int cloth=SPINES[seed];
        place(new View(this){
            final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
            @Override protected void onDraw(Canvas c){
                c.scale(getWidth()/256f,getHeight()/256f);
                paint.setStyle(Paint.Style.FILL);
                paint.setShader(new LinearGradient(0,0,100,256,cloth,Color.rgb(Color.red(cloth)*5/9,
                    Color.green(cloth)*5/9,Color.blue(cloth)*5/9),Shader.TileMode.CLAMP));
                c.drawRoundRect(0,0,256,256,10,10,paint);
                paint.setShader(null);paint.setColor(0x38000000);c.drawRect(10,0,14,256,paint);
                paint.setColor(0x38ffffff);c.drawRect(15,0,17,256,paint);
                paint.setColor(0xffefcf8e);c.drawCircle(134,46,10,paint);
                paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1.5f);
                for(int i=0;i<3;i++){
                    Path p=new Path();int h=194+10*i;
                    p.moveTo(36,h);p.cubicTo(105,h-45+seed*6,161,h+45-seed*6,232,h);
                    c.drawPath(p,paint);
                }
                paint.setColor(0x90ffdd9a);c.drawRect(29,17,239,239,paint);
            }
        },x,y,side,side);
        TextView fallback=title(b.title,side>180?25:16,x+side*13/100,y+side/4,side*78/100,side*43/100);
        fallback.setMaxLines(3);fallback.setGravity(Gravity.CENTER);
        }
        if(!b.cover)return;
        ImageView art=place(new ImageView(this),x,y,side,side);
        art.setScaleType(phone?ImageView.ScaleType.CENTER_CROP:ImageView.ScaleType.FIT_CENTER);
        art.setBackground(tile(phone?INK:TVArt.BASE,phone?7:5,0));art.setClipToOutline(true);art.setVisibility(View.INVISIBLE);
        boolean full=side>180||px(side)>400;
        String key=full?b.id:"thumb:"+b.id;
        int target=full?800:Math.max(256,px(side));
        if(cached!=null){
            art.setImageBitmap(cached);art.setVisibility(View.VISIBLE);
            if((!full||cache.get(b.id)!=null)&&(pc==offline||checkedCovers.contains(b.id)||checkedCovers.contains(key)))return;
        }
        int g=generation;Connect c=pc;
        covers.execute(()->{
            try{
                byte[] bytes=null;
                Bitmap decoded=null;
                if(g!=generation)return;
                try{
                    bytes=c.cover(b);
                    if(g!=generation)return;
                    decoded=decodeCover(bytes,target);
                }catch(java.io.IOException ignored){}
                final boolean onlineImage=decoded!=null&&c!=offline;
                if(onlineImage){
                    try{offline.refreshCover(b,bytes);}catch(java.io.IOException ignored){}
                }else if(decoded==null&&cached==null&&c!=offline&&offline.has(b.id)){
                    decoded=decodeCover(offline.cover(b),target);
                }
                final Bitmap bitmap=decoded;
                if(bitmap!=null)ui.post(()->{
                    if(g!=generation)return;
                    if(onlineImage)checkedCovers.add(key);
                    if(full)cache.remove("thumb:"+b.id);
                    else cache.remove(b.id);
                    cache.put(key,bitmap);art.setImageBitmap(bitmap);art.setVisibility(View.VISIBLE);
                    if(b==selected||b==featured)cinema(b,bitmap);
                });
            }catch(Exception ignored){} // Keep the typeset cover.
        });
    }
    private static Bitmap decodeCover(byte[] bytes,int target){
        BitmapFactory.Options opts=new BitmapFactory.Options();
        opts.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
        if(opts.outWidth<=0||opts.outHeight<=0||(long)opts.outWidth*opts.outHeight>50000000L)return null;
        opts.inJustDecodeBounds=false;
        opts.inSampleSize=TVShelf.sample(opts.outWidth,opts.outHeight,target);
        return BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
    }
    private Set<String> downloadScope;
    private void downloads(){
        downloadScope=null;
        if(pc!=null&&(pc instanceof Provider?!books.isEmpty():!pc.listeners.isEmpty())){
            downloadScope=new HashSet<>();
            for(Book book:books)downloadScope.add(book.id);
        }
        online=pc;pc=offline;filtered=false;page=0;load();
    }
    private void leaveDownloads(){
        downloadScope=null;
        pc=online;online=null;page=0;filtered=false;returnBook=null;
        if(pc==null)address();else load();
    }
    private static String space(long bytes){
        return String.format(Locale.ROOT,"%.1f MB",bytes/1e6);
    }
    private void transfer(Book b){
        player.pause();
        if(pc!=offline&&offline.has(b.id)){
            closeBook(false);downloads();return;
        }
        boolean remove=pc==offline;
        dialogBuilder().setTitle(remove?"Remove download?":"Save for offline listening?")
            .setMessage(remove?"Free "+space(downloadBytes.get(b.id))+". This removes this device’s copy and any unsynced position. The original stays in your library."
                :"Keep Pagewave open until the download finishes. This uses your data connection and phone storage.")
            .setNegativeButton("Cancel",null).setPositiveButton(remove?"Remove":"Download",(d,i)->{
                if(b!=selected)return;
                closeBook(false);Connect client=pc;
                begin(Screen.WAIT,"DOWNLOADS");
                title(b.title,phone?26:34,phone?20:54,148,phone?350:844,90).setMaxLines(2);
                TextView progress=text(remove?"Removing…":"Starting download…",16,SAGE,phone?20:54,250,phone?350:840,60);
                cancelled=false;downloading=true;
                if(!remove)button("Cancel",phone?20:54,342,160,50,()->{cancelled=true;progress.setText("Cancelling…");});
                int g=generation;
                jobs.execute(()->{
                    long[] last={0};
                    String result;
                    try{
                        if(remove)offline.remove(b);
                        else offline.download(client,b,bytes->{
                            if(SystemClock.elapsedRealtime()-last[0]>250){
                                last[0]=SystemClock.elapsedRealtime();
                                ui.post(()->{if(!cancelled)progress.setText(space(bytes)+" downloaded");});
                            }
                            return !cancelled;
                        });
                        result=remove?"Download removed":b.source.optBoolean("hasEpub")&&!offline.ebook(b).exists()?"Audio saved. EPUB unavailable.":"Saved in Downloads";
                    }catch(Exception e){result=cancelled?"Download cancelled":"Could not finish. Check your connection and available space.";}
                    String message=result;
                    ui.post(()->{
                        if(g!=generation)return;
                        downloading=false;Toast.makeText(this,message,Toast.LENGTH_LONG).show();
                        if(!remove&&offline.has(b.id))downloads();else load();
                    });
                });
            }).show();
    }
    private SharedPreferences history(){
        return getSharedPreferences("journey-"+UUID.nameUUIDFromBytes(pc.personalKey().getBytes(java.nio.charset.StandardCharsets.UTF_8)),MODE_PRIVATE);
    }
    private boolean insights(){return pc!=offline&&prefs.getBoolean("insights"+pc.personalKey(),true);}
    private long heardHere,lastHeard;
    private void measure(Book b,long ms){
        if(!insights()||ms<=0)return;
        shareTime(b,ms);
        Calendar now=Calendar.getInstance();
        String date=new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.ROOT).format(now.getTime());
        SharedPreferences log=history();
        String day="day:"+date,book="book:"+date+":"+b.id,hour="hour:"+date.substring(0,4)+":"+now.get(Calendar.HOUR_OF_DAY);
        String longest="long:"+date.substring(0,4);
        long nowMs=SystemClock.elapsedRealtime();
        if(nowMs-lastHeard>300000)heardHere=0;
        lastHeard=nowMs;heardHere+=ms;
        String month=date.substring(0,7);
        String monthHour="monthHour:"+month+":"+now.get(Calendar.HOUR_OF_DAY);
        SharedPreferences.Editor editor=log.edit();
        for(String k:new String[]{day,book,hour,monthHour})editor.putLong(k,log.getLong(k,0)+ms);
        if(heardHere>log.getLong("monthLong:"+month,0))editor.putLong("monthLong:"+month,heardHere);
        if(heardHere>log.getLong(longest,0))editor.putLong(longest,heardHere);
        if(player!=null&&player.speed>=1.5f){
            String fast="fast:"+date.substring(0,4);editor.putLong(fast,log.getLong(fast,0)+ms);
        }
        editor.apply();
    }
    float preferredSpeed(Book b){
        String narrator=b.source.optString("narrator","");
        float fallback=prefs.getBoolean("byVoice"+pc.personalKey(),false)&&!narrator.isEmpty()?history().getFloat("voice:"+narrator,b.speed):b.speed;
        return history().getFloat("speed:"+b.id,fallback);
    }
    void rememberSpeed(Book b,float rate){
        SharedPreferences.Editor e=history().edit().putFloat("speed:"+b.id,rate);
        String narrator=b.source.optString("narrator","");
        if(!narrator.isEmpty()&&prefs.getBoolean("byVoice"+pc.personalKey(),false))e.putFloat("voice:"+narrator,rate);
        e.apply();
    }
    private void suggestions(){
        String[] slots={"10 minutes","15 minutes","30 minutes","45 minutes","1 hour"};
        dialogBuilder().setTitle("How much time do you have?").setItems(slots,(d,i)->{
            Book pick=Connect.fit(books,new int[]{10,15,30,45,60}[i],this::preferredSpeed);
            if(pick==null){Toast.makeText(this,"No known chapter or book fits. Try a longer slot.",Toast.LENGTH_LONG).show();return;}
            dialogBuilder().setTitle(pick.title)
                .setMessage("Next known stopping point in "+clock(Connect.fitTime(pick,preferredSpeed(pick)))+" at "+preferredSpeed(pick)+"×")
                .setPositiveButton("Listen",(a,v)->choose(pick)).setNegativeButton("Cancel",null).show();
        }).show();
    }
    private boolean landing=true;
    private Book featured;
    private void showHome(){
        landing=true;filtered=false;page=0;shelf(0);
    }
    private void browse(){
        landing=false;filtered=false;page=0;shelf(0);
    }
    private void wrapped(String period){
        Map<String,?> data=history().getAll();
        Connect.Wrapped report=new Connect.Wrapped(books,data,period);
        android.app.AlertDialog.Builder view=dialogBuilder()
            .setTitle("Pagewave Wrapped · "+period)
            .setMessage(report.summary()+"\n\nOn this device")
            .setNeutralButton("Period",(d,i)->{
                Set<String> options=new TreeSet<>(Collections.reverseOrder());
                options.add(String.valueOf(Calendar.getInstance().get(Calendar.YEAR)));
                for(String k:data.keySet()){
                    String date=k.startsWith("day:")?k.substring(4):k.startsWith("finish:")?String.valueOf(data.get(k)):"";
                    if(date.length()==10){options.add(date.substring(0,4));options.add(date.substring(0,7));}
                }
                String[] dates=options.toArray(new String[0]);
                dialogBuilder().setTitle("Year or month").setItems(dates,(a,v)->wrapped(dates[v])).show();
            })
            .setPositiveButton("Journal",(d,i)->dialogBuilder().setTitle("Journal · "+period)
                .setMessage(report.timeline()).setPositiveButton("Back",(a,v)->wrapped(period)).show());
        if(phone&&report.days>0)view.setNegativeButton("Share totals",(d,i)->{
            android.content.Intent send=new android.content.Intent(android.content.Intent.ACTION_SEND).setType("text/plain")
                .putExtra(android.content.Intent.EXTRA_TEXT,"My Pagewave Wrapped · "+period+"\n"+Connect.Wrapped.time(report.total)+" listened · "+report.finished+" finished · "+report.days+" listening day"+(report.days==1?"":"s"));
            startActivity(android.content.Intent.createChooser(send,"Share listening totals"));
        });
        view.show();
    }
    // Keep statistics traffic off the player and library download queues.
    private final ExecutorService reports=Executors.newSingleThreadExecutor();
    private String visitId="",visitBook="",visitAccount="";
    private long visitStart,visitElapsed,visitMedia,visitLast;
    private boolean postingVisit;
    private volatile boolean sharedActive;
    private void shareTime(Book b,long ms){
        if(!(pc instanceof Provider)||dashboardHost()==null||ms<=0)return;
        Provider client=(Provider)pc;
        String scope=client.companionScope();
        if(scope==null||!scope.equals(prefs.getString("journeyConsent","")))return;
        long now=System.currentTimeMillis();
        if(!scope.equals(visitAccount)||!visitBook.equals(b.id)||now-visitLast>=300000||now<visitLast||visitElapsed>82800000){
            visitAccount=scope;visitBook=b.id;visitId=UUID.randomUUID().toString();
            visitStart=now-ms;visitElapsed=visitMedia=0;
        }
        visitLast=now;visitElapsed+=ms;visitMedia+=Math.round(ms*(player==null?b.speed:player.speed));
        if(postingVisit||reports.isShutdown())return;
        final long began=visitStart,elapsed=visitElapsed,media=visitMedia;
        final String key=visitId;
        postingVisit=true;
        reports.execute(()->{
            try{
                if(!scope.equals(prefs.getString("journeyConsent","")))return;
                if(!sharedActive){
                    sharedActive=client.journey(scope,new JSONObject().put("action","status")).optBoolean("enabled");
                    if(!sharedActive)return;
                }
                sharedActive=client.journey(scope,new JSONObject().put("action","record").put("id",key)
                    .put("book",b.id).put("device",phone?"Android":"Fire TV")
                    .put("start",began).put("elapsed",elapsed).put("media",media)).optBoolean("enabled");
            }catch(Exception ignored){/* The next update includes the elapsed time again. */}
            finally{ui.post(()->postingVisit=false);}
        });
    }
    private void journey(String action){
        if(!(pc instanceof Provider)||dashboardHost()==null){passport();return;}
        Provider client=(Provider)pc;
        String scope=client.companionScope();
        if(scope==null)return;
        if(!scope.equals(prefs.getString("journeyConsent",""))){
            dialogBuilder().setTitle("Shared statistics")
                .setMessage("Connect to Companion on "+ServerHealth.host(client.base)+":46328? Your Audiobookshelf access token, book IDs, listening times, speed and device type travel over unencrypted home HTTP. Only connect on a trusted network.")
                .setPositiveButton("Connect",(d,i)->{
                    if(client!=pc)return;
                    prefs.edit().putString("journeyConsent",scope).apply();
                    journey("enable");
                }).setNeutralButton("This device",(d,i)->passport()).setNegativeButton("Cancel",null).show();
            return;
        }
        Toast.makeText(this,"Checking shared statistics…",Toast.LENGTH_SHORT).show();
        reports.execute(()->{
            try{
                JSONObject reply=client.journey(scope,new JSONObject().put("action",action));
                ui.post(()->{
                    if(pc!=client||isDestroyed())return;
                    if(action.equals("enable")){journey("report");return;}
                    boolean active=reply.optBoolean("enabled");
                    sharedActive=active;
                    StringBuilder text=new StringBuilder();
                    if(active){
                        org.json.JSONArray rows=reply.optJSONArray("devices");
                        long all=0;
                        for(int n=0;rows!=null&&n<rows.length();n++){
                            JSONObject row=rows.optJSONObject(n);
                            long t=row.optLong("elapsed");all+=t;
                            text.append(row.optString("device")).append("    ").append(Connect.Wrapped.time(t))
                                .append("    ·    ").append(row.optInt("sessions")).append(" sessions\n");
                        }
                        text.insert(0,all>0?Connect.Wrapped.time(all)+" across devices\n\n":"Listen to an audiobook to start your shared history.\n");
                        org.json.JSONArray top=reply.optJSONArray("top");
                        for(int n=0;top!=null&&n<Math.min(3,top.length());n++){
                            JSONObject row=top.optJSONObject(n);
                            for(Book item:books)if(item.id.equals(row.optString("book")))
                                text.append("\n").append(item.title).append("  ·  ").append(Connect.Wrapped.time(row.optLong("elapsed")));
                        }
                    }else text.append("Shared recording is paused on the Pi.");
                    if(!insights())text.append("\n\nLocal tracking is off. Turn it on in Personalise to send sessions.");
                    dialogBuilder().setTitle("Listening statistics").setMessage(text)
                      .setPositiveButton("Done",null).setNeutralButton("This device",(d,i)->passport())
                      .setNegativeButton(active?"Pause sharing":"Enable sharing",(d,i)->{
                        journey(active?"disable":"enable");
                      }).show();
                });
            }catch(Exception ex){ui.post(()->{
                if(pc==client&&!isDestroyed())dialogBuilder().setTitle("Statistics unavailable")
                  .setMessage("Check Companion v8 and your authorised account. Local listening history is still available.")
                  .setPositiveButton("This device",(d,i)->passport()).setNegativeButton("Disconnect stats",(d,i)->prefs.edit().remove("journeyConsent").apply()).show();
            });}
        });
    }
    private void passport(){
        dialogBuilder().setTitle("Reading personalities")
            .setNeutralButton("Wrapped",(d,i)->wrapped(String.valueOf(Calendar.getInstance().get(Calendar.YEAR))))
            .setMessage(Connect.awards(books,history().getAll())+"\n\nOn this device"+(insights()?"":" · tracking off"))
            .setPositiveButton("Close",null).show();
    }
    private void recordFinish(Book b){
        String date=new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.ROOT).format(new Date());
        String key="finish:"+date.substring(0,4)+":"+b.id;
        SharedPreferences log=history();
        if(!log.contains(key))log.edit().putString(key,date).apply();
        if(pc instanceof Provider&&!((Provider)pc).jelly)log.edit().putString("absFinish:"+b.id,date).apply();
    }
    private boolean canContinue(Player owner,Connect client){
        return player==owner&&owner.continuePart&&pc==client&&screen==Screen.PLAYER
            &&(foreground||service)&&sleepAt==0&&!night&&!selected.stale;
    }
    private void continuePart(Book previous,Book next,Player owner,Connect client){
        message("Opening next part…");
        jobs.execute(()->{
            try{
                Book ready;
                if(client instanceof Provider){
                    Provider direct=(Provider)client;
                    if(direct.choices.containsKey(next.id))throw new java.io.IOException();
                    ready=client.prepare(next);
                    if(direct.choices.containsKey(next.id))throw new java.io.IOException();
                }else if(client==offline)ready=next;
                else ready=Connect.nextPart(client.books(),previous);
                if(ready==null||!ready.id.equals(next.id)||ready.done||ready.stale)
                    throw new java.io.IOException();
                ui.post(()->{
                    if(!canContinue(owner,client))return;
                    // Keep the phone's foreground notification attached to the same session.
                    android.media.session.MediaSession session=closeBook(false,true);
                    openBook(ready,false,session);
                });
            }catch(Exception e){
                ui.post(()->{
                    if(canContinue(owner,client))message("Book completed. Check the next part in Library.");
                });
            }
        });
    }
    private void finished(Book b,Player owner,Connect client,boolean timed){
        if(player!=owner||selected!=b||pc!=client)return;
        boolean record=insights();
        if(record)recordFinish(b);
        Book part=!timed&&canContinue(owner,client)?Connect.nextPart(books,b):null;
        if(part!=null){continuePart(b,part,owner,client);return;}
        if(!record||!foreground||night||!hasWindowFocus()||"Minimal".equals(tone()))return;
        ambient(false);
        Book next=Connect.nextVolume(books,b);
        double previous=ratingOf(b);
        android.app.AlertDialog.Builder dialog=dialogBuilder()
            .setTitle("Book finished · "+b.title)
            .setMessage(next==null?"Another story in your passport.":"Next in the series · "+next.title)
            .setNegativeButton("Close",null)
            .setNeutralButton(previous==0?"Rate book":starText(previous)+" / 6 stars",(d,w)->chooseRating(b));
        if(next!=null)dialog.setPositiveButton("Up next",(d,w)->{if(selected==b){closeBook(false);choose(next);}});
        dialog.show();
    }
    private void home(){
        Book b=featured=Connect.lead(books);
        cinema(b,cachedCover(b));
        if(!phone){tvHome(b);return;}
        int x=24,wide=342;
        String headline=hello();
        String note=Connect.prompt(tone(),b,System.currentTimeMillis());
        title(headline,25,x,73,wide,42);
        cover(b,80,128,230);
        title(b.title,24,x,371,wide,62).setMaxLines(2);
        text(b.author,15,SAGE,x,434,wide,25);
        int track=476;
        int progress=(int)Math.min(100,b.pos*100/b.duration);
        place(new View(this),x,track,wide,4).setBackground(tile(0x55ffffff,2,0));
        if(progress>0)place(new View(this),x,track,Math.max(2,wide*progress/100),4).setBackground(tile(GOLD,2,0));
        String time=b.done?"Finished":b.pos>0?progress+"%   ·   "+clock(b.duration-b.pos)+" left":clock(b.duration);
        text(time,14,GOLD,x,track+10,138,28);
        TextView resume=button(Connect.offer(b,System.currentTimeMillis())?"Continue here":b.done?"Listen again":b.pos>0?"Continue listening":"Start listening",x,532,207,54,()->choose(b));
        button("Library  ·  "+books.size(),x+218,532,124,54,this::browse);
        button("Find a listen",24,595,153,44,this::suggestions);
        button("Statistics",188,595,178,44,()->journey("report"));
        text(note,12,SAGE,164,484,202,41).setMaxLines(2);
        button("Refresh",24,646,102,44,()->{coverCheckAt=0;load();});
        button("Downloads",135,646,119,44,this::downloads);
        button("Settings",262,646,104,44,this::tvSettings);
        resume.requestFocus();
    }
    private TextView saverClock,saverProgress;
    private FrameLayout saver;
    private void ambient(boolean show){
        if(saver!=null){stage.removeView(saver);saver=null;}
        if(!show||player==null)return;
        saver=place(new FrameLayout(this),0,0,width,height);
        saver.setBackgroundColor(phone?0xed081819:0xff08090d);saver.setOnClickListener(v->ambient(false));
        ImageView image=new ImageView(this);
        Bitmap cover=cachedCover(selected);
        image.setImageBitmap(cover);
        if(!phone&&cover==null)image.setImageDrawable(new TVArt.Jacket(selected.title,roomColour(),px(258)));
        saver.addView(image,box(76,128,258,258));
        saverClock=overlay("",46,392,128,450,75);
        overlay(selected.title,25,392,215,450,80).setMaxLines(2);
        saverProgress=overlay("",17,392,307,468,52);
        saverMinute=-1;
        updateSaver(player.position());
    }
    private FrameLayout.LayoutParams box(int x,int y,int w,int h){
        FrameLayout.LayoutParams p=new FrameLayout.LayoutParams(px(w),px(h));
        p.leftMargin=px(x);p.topMargin=px(y);return p;
    }
    private TextView overlay(String label,int size,int x,int y,int w,int h){
        TextView t=new TextView(this);t.setText(label);t.setTextColor(CREAM);t.setTypeface(Typeface.SERIF);
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(size));t.setGravity(Gravity.CENTER_VERTICAL);
        t.setEllipsize(TextUtils.TruncateAt.END);saver.addView(t,box(x,y,w,h));return t;
    }
    private long saverMinute;
    private void updateSaver(long pos){
        if(saver==null||player==null)return;
        long now=System.currentTimeMillis();
        showText(saverProgress,(pos*100/selected.duration)+"%   ·   "+clock(selected.duration-pos)+" remaining");
        if(saverMinute==now/60000)return;
        saverMinute=now/60000;
        showText(saverClock,android.text.format.DateFormat.getTimeFormat(this).format(new Date(now)));
        for(int i=0;i<saver.getChildCount();i++){
            View child=saver.getChildAt(i);
            child.setTranslationX(px((now/60000%5)*9));child.setTranslationY(px((now/60000%4)*7));
        }
    }
    private void shelf(int focus){
        begin(Screen.SHELF,pc==offline?"DOWNLOADS":hello());
        if(landing&&pc!=offline&&!books.isEmpty()){home();return;}
        if(!phone){tvLibrary(focus);return;}
        if(pc!=offline)button("Home",140,632,73,49,this::showHome);
        List<Book> view=new ArrayList<>();
        for(Book b:books)if(!filtered||(!b.done&&!b.source.optBoolean("dnf")&&b.pos>0))view.add(b);
        for(int i=0;i<view.size();i++)if(view.get(i).id.equals(returnBook)){page=i/PAGE;focus=i%PAGE;}
        returnBook=null;
        int last=Math.max(0,(view.size()-1)/PAGE);
        page=Math.min(page,last);
        button(filtered?"All books":"In progress",20,73,119,48,()->{filtered=!filtered;page=0;shelf(0);});
        button("Refresh",148,73,104,48,()->{coverCheckAt=0;load();});
        button(pc==offline?"Go back":"Settings",261,73,108,48,()->{if(pc==offline)leaveDownloads();else tvSettings();});
        if(pc!=offline)button("Downloads",20,632,116,49,this::downloads);
        if(view.isEmpty()){
            title(filtered?"No books in progress":pc==offline?"No downloads yet":"No books to display",27,20,205,350,60);
            text(filtered?"Tap All books to see your whole shelf.":pc==offline?"Open a book in your library and tap Download.":"Check your library and try refreshing.",16,SAGE,20,270,350,73).setMaxLines(3);
            return;
        }
        int count=Math.min(PAGE,view.size()-page*PAGE);
        for(int i=0;i<count;i++){
            int x=26+(i%2)*184,y=151+(i/2)*228;
            Book b=view.get(page*PAGE+i);
            cover(b,x,y,138);
            text(b.title,15,CREAM,x,y+145,157,20).setTypeface(Typeface.DEFAULT_BOLD);
            String detail=b.source.optBoolean("dnf")?"DNF":b.done?"Finished":b.pos>0?(100*b.pos/b.duration)+"%  ·  "+clock(b.duration-b.pos)+" left":b.author;
            text((b.source.optBoolean("hasEpub")?"EPUB · ":"")+(detail.isEmpty()?clock(b.duration):detail),13,SAGE,x,y+166,160,17);
            if(b.pos>0&&!b.done)place(new View(this),x,y+135,Math.max(1,(int)(138*b.pos/b.duration)),3).setBackgroundColor(GOLD);
            View card=place(new View(this),x-5,y-5,phone?164:148,phone?197:148);
            card.setFocusable(true);card.setFocusableInTouchMode(!phone);card.setContentDescription(b.title+"  "+b.author);
            card.setOnClickListener(v->choose(b));
            card.setOnFocusChangeListener((v,on)->v.setBackground(on?tile(0,11,GOLD):null));
            final int col=i%5;
            card.setOnKeyListener((v,key,event)->{
                if(event.getAction()!=KeyEvent.ACTION_DOWN)return false;
                if(key==KeyEvent.KEYCODE_DPAD_RIGHT&&col==4&&page<last){page++;shelf(0);return true;}
                if(key==KeyEvent.KEYCODE_DPAD_LEFT&&col==0&&page>0){page--;shelf(4);return true;}
                return false;
            });
            if(i==Math.min(focus,count-1))card.requestFocus();
        }
        if(phone){
            if(pc==offline){
                text(space(downloadTotal),15,SAGE,20,632,116,49);
            }
            text((page+1)+" / "+(last+1),13,SAGE,155,pc==offline?632:594,76,35).setGravity(Gravity.CENTER);
            if(page>0)button("Prev",219,632,72,49,()->{page--;shelf(0);});
            if(page<last)button("Next",298,632,72,49,()->{page++;shelf(0);});
            return;
        }
    }
    private void review(Provider client,Provider.Difference diff){
        int g=generation;
        dialogBuilder().setTitle("Choose your place")
            .setMessage(diff.book.title+"\nBoth positions have changed. Choose which one to sync across devices.")
            .setNeutralButton("Later",null)
            .setPositiveButton((diff.download?"Download":"Device")+" · "+(diff.here.done?"Finished":clock(diff.here.pos)),(d,i)->resolve(client,diff,true,g))
            .setNegativeButton("Server · "+(diff.there.done?"Finished":clock(diff.there.pos)),(d,i)->resolve(client,diff,false,g)).show();
    }
    private void resolve(Provider client,Provider.Difference diff,boolean local,int g){
        if(g!=generation||pc!=client)return;
        waitForPC();int next=generation;
        jobs.execute(()->{
            try{
                client.resolve(diff,local);
                if(diff.download)offline.accept(diff.book);
                ui.post(()->{if(next==generation)load();});
            }catch(Exception e){ui.post(()->{
                if(next==generation){shelf(0);Toast.makeText(this,"Both positions kept. Refresh to try again.",Toast.LENGTH_LONG).show();}
            });}
        });
    }
    private static Calendar finishCalendar(long stamp){
        Calendar c=Calendar.getInstance(TimeZone.getTimeZone("UTC"),Locale.ROOT);
        c.setTimeInMillis(stamp);
        if(c.get(Calendar.HOUR_OF_DAY)!=12||stamp%3600000L!=0)c.setTimeZone(TimeZone.getDefault());
        return c;
    }
    private static String finishDay(long stamp){
        Calendar c=finishCalendar(stamp);
        return String.format(Locale.ROOT,"%04d-%02d-%02d",c.get(Calendar.YEAR),c.get(Calendar.MONTH)+1,c.get(Calendar.DAY_OF_MONTH));
    }
    private void syncFinishLog(List<Book> shelf){
        SharedPreferences log=history();
        SharedPreferences.Editor edit=log.edit();
        for(Book b:shelf){
            long stamp=b.source.optLong("finishedAt");
            if(!b.done||stamp==0)continue;
            String day=finishDay(stamp),key="absFinish:"+b.id;
            String old=log.getString(key,"");
            if(day.equals(old))continue;
            if(old.length()==10){
                String oldKey="finish:"+old.substring(0,4)+":"+b.id;
                if(old.equals(log.getString(oldKey,"")))edit.remove(oldKey);
            }
            edit.putString("finish:"+day.substring(0,4)+":"+b.id,day).putString(key,day);
        }
        edit.apply();
    }
    private void editFinish(Book b,Provider server){
        long stamp=b.source.optLong("finishedAt"),revision=b.source.optLong("finishRevision");
        Calendar day=stamp==0?Calendar.getInstance():finishCalendar(stamp);
        int g=generation;
        android.app.DatePickerDialog.OnDateSetListener submit=(dialog,year,month,date)->{
            if(g!=generation||pc!=server)return;
            Calendar edited=Calendar.getInstance(TimeZone.getTimeZone("UTC"),Locale.ROOT);
            edited.clear();edited.set(year,month,date,12,0);
            long value=edited.getTimeInMillis();
            if(stamp!=0&&finishDay(stamp).equals(finishDay(value)))return;
            waitForPC();int token=generation;
            jobs.execute(()->{
                boolean ok=false;
                try{ok=server.saveFinish(b,stamp,revision,value);}catch(Exception ignored){}
                String message=ok?"Finish date saved to Audiobookshelf.":"Date not confirmed. Check the refreshed library before retrying.";
                ui.post(()->{
                    if(token!=generation||pc!=server)return;
                    Toast.makeText(this,message,Toast.LENGTH_LONG).show();load();
                });
            });
        };
        if(!phone){tvFinishDate(day,submit);return;}
        android.app.DatePickerDialog picker=new android.app.DatePickerDialog(this,submit,
            day.get(Calendar.YEAR),day.get(Calendar.MONTH),day.get(Calendar.DAY_OF_MONTH));
        picker.setTitle("Finished on · Audiobookshelf");
        picker.getDatePicker().setMaxDate(System.currentTimeMillis());
        picker.show();
    }
    // A TV remote can adjust each field without opening a touch calendar.
    private void tvFinishDate(Calendar day,android.app.DatePickerDialog.OnDateSetListener submit){
        android.app.Dialog dialog=new android.app.Dialog(this,android.R.style.Theme_Material_Dialog_NoActionBar);
        LinearLayout column=new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);column.setPadding(px(24),px(20),px(24),px(20));
        TextView title=new TextView(this);
        title.setText("Finished on");title.setTypeface(Typeface.SERIF);title.setTextColor(TVArt.TEXT);
        title.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(26));column.addView(title);
        TextView hint=new TextView(this);
        hint.setText("Use left and right to change the date.\nSyncs with your Audiobookshelf account.");
        hint.setTextColor(TVArt.MUTED);hint.setPadding(0,px(5),0,px(12));
        hint.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(15));column.addView(hint);
        TextView[] rows=new TextView[4];
        int[] fields={Calendar.DAY_OF_MONTH,Calendar.MONTH,Calendar.YEAR};
        Runnable paint=()->{
            rows[0].setText("‹     Day     "+day.get(Calendar.DAY_OF_MONTH)+"     ›");
            rows[1].setText("‹     "+day.getDisplayName(Calendar.MONTH,Calendar.LONG,Locale.ENGLISH)+"     ›");
            rows[2].setText("‹     Year     "+day.get(Calendar.YEAR)+"     ›");
            rows[3].setText("Save date");
        };
        for(int i=0;i<4;i++){
            TextView v=rows[i]=new TextView(this);
            v.setFocusable(true);v.setFocusableInTouchMode(true);v.setGravity(Gravity.CENTER);
            v.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(18));tvFocus(v,10,0);
            column.addView(v,-1,px(48));
            if(i==3)break;
            final int index=i;
            v.setOnClickListener(ignored->rows[index+1].requestFocus());
            v.setOnKeyListener((view,key,event)->{
                if(key!=KeyEvent.KEYCODE_DPAD_LEFT&&key!=KeyEvent.KEYCODE_DPAD_RIGHT)return false;
                if(event.getAction()==KeyEvent.ACTION_DOWN){
                    long old=day.getTimeInMillis();
                    day.add(fields[index],key==KeyEvent.KEYCODE_DPAD_RIGHT?1:-1);
                    Calendar today=Calendar.getInstance();
                    if(day.get(Calendar.YEAR)<1000||day.get(Calendar.YEAR)>today.get(Calendar.YEAR)||
                        day.get(Calendar.YEAR)==today.get(Calendar.YEAR)&&day.get(Calendar.DAY_OF_YEAR)>today.get(Calendar.DAY_OF_YEAR))
                        day.setTimeInMillis(old);
                    paint.run();
                }
                return true;
            });
        }
        rows[3].setOnClickListener(v->{
            dialog.dismiss();submit.onDateSet(null,day.get(Calendar.YEAR),day.get(Calendar.MONTH),day.get(Calendar.DAY_OF_MONTH));
        });
        paint.run();dialog.setContentView(column);
        dialog.getWindow().setBackgroundDrawable(tile(0xff1a1c23,18,0));
        dialog.getWindow().setLayout(px(430),-2);dialog.show();rows[0].requestFocus();
    }
    private void choose(Book b){
        if(b.done&&pc instanceof Provider&&!((Provider)pc).jelly&&b.source.has("finishRevision")
                &&!((Provider)pc).choices.containsKey(b.id)){
            Provider server=(Provider)pc;
            long stamp=b.source.optLong("finishedAt");
            String[] options={"Open book","Edit finish date"+(stamp==0?"":" · "+finishDay(stamp))};
            java.util.function.IntConsumer select=i->{if(i==0)prepareChoice(b);else editFinish(b,server);};
            if(phone)dialogBuilder().setTitle(b.title).setItems(options,(d,i)->select.accept(i)).show();
            else tvMenu(b.title,options,select,null);
            return;
        }
        prepareChoice(b);
    }
    private void prepareChoice(Book b){
        if(!(pc instanceof Provider)){offerBook(b);return;}
        Provider direct=(Provider)pc;
        if(direct.choices.containsKey(b.id)){review(direct,direct.choices.get(b.id));return;}
        Connect c=pc;waitForPC();int g=generation;
        jobs.execute(()->{
            try{
                Book ready=c.prepare(b);
                ui.post(()->{
                    if(g!=generation)return;
                    if(direct.choices.containsKey(b.id)){shelf(0);review(direct,direct.choices.get(b.id));}
                    else if(foreground)offerBook(ready);else shelf(0);
                });
            }catch(Exception e){ui.post(()->{if(g==generation){shelf(0);Toast.makeText(this,"Could not load this book",Toast.LENGTH_LONG).show();}});}
        });
    }
    private Reader reader;
    private boolean loadingText;
    private void readBook(Book b){readBook(b,player.wantsPlay);}
    private void readBook(Book b,boolean follow){
        if(reader!=null||loadingText||selected!=b)return;
        Connect client=pc;
        loadingText=true;message("Preparing the EPUB…");
        jobs.execute(()->{
            try{
                java.io.File tmp=null;
                Epub doc;
                try{
                    if(client==offline)doc=new Epub(offline.ebook(b));
                    else{
                        tmp=java.io.File.createTempFile("reader",".epub",getCacheDir());
                        ((Provider)client).downloadEpub(b,tmp);
                        doc=new Epub(tmp);
                    }
                }finally{if(tmp!=null)tmp.delete();}
                int progress=-1;
                if(client instanceof Provider)try{progress=((Provider)client).readingPlace(b);}catch(Exception unavailable){}
                int remote=progress;
                ui.post(()->{
                    loadingText=false;
                    if(selected!=b||!foreground||player==null)return;
                    message("");
                    reader=new Reader(this,prefs,b,doc,player,follow,remote,client,jobs);
                    reader.setOnDismissListener(d->{if(reader==d)reader=null;});
                    reader.show();
                });
            }catch(Exception error){
                ui.post(()->{loadingText=false;if(selected==b)message("Cannot read EPUB. Check your connection or try a smaller, unencrypted edition.");});
            }
        });
    }
    private void offerBook(Book b){
        if(!b.source.optBoolean("hasEpub")){openBook(b);return;}
        if(!phone){
            if(screen==Screen.WAIT)shelf(0);
            tvMenu(b.title,new String[]{"Listen","Read","Read and listen"},i->{
                openBook(b,i==1);if(i>0)readBook(b,i==2);
            },null);
            return;
        }
        dialogBuilder().setTitle(b.title)
            .setItems(new String[]{"Listen","Read","Read and listen"},(d,i)->{
                openBook(b,i==1);
                if(i>0)readBook(b,i==2);
            }).setOnCancelListener(d->shelf(0)).show();
    }
    private void openBook(Book b){openBook(b,false);}
    private void openBook(Book b,boolean silent){openBook(b,silent,null);}
    private void openBook(Book b,boolean silent,android.media.session.MediaSession session){
        begin(Screen.PLAYER,b.source.optBoolean("hasEpub")?"AUDIO + EPUB":"NOW LISTENING");
        heardHere=0;selected=b;returnBook=b.id;saveWarning=false;
        applyJournal();
        int destination=pc==offline?TVArt.Synced.DEVICE:!(pc instanceof Provider)?TVArt.Synced.PC:
            ((Provider)pc).jelly?TVArt.Synced.DEVICE:TVArt.Synced.CLOUD;
        synced=place(new TVArt.Synced(this,destination),phone?198:217,phone?21:30,24,24);
        cinema(b,cachedCover(b));
        TextView mix,eqButton;
        Runnable bedtime=()->{
            if(sleepAt==0)sleepAt=SystemClock.elapsedRealtime()+(insights()?history().getInt("timer",30):30)*60000L;
            night=true;dark(true);update();
        };
        if(phone){
            cover(b,92,69,206);
            if(pc instanceof Provider){
                button("Rate",304,78,72,46,()->chooseRating(b));
                if(journalScope()!=null)button("Notes",14,78,72,46,()->journalMenu(b));
            }
            text(b.author,15,GOLD,20,284,350,26).setGravity(Gravity.CENTER);
            TextView heading=title(b.title,24,20,312,350,60);
            heading.setMaxLines(2);heading.setGravity(Gravity.CENTER);
            chapter=text("",15,SAGE,20,374,350,29);chapter.setGravity(Gravity.CENTER);
            place(new View(this),20,419,350,5).setBackground(tile(0xff43635c,2,0));
            fill=place(new View(this),20,419,1,5);fill.setBackground(tile(GOLD,2,0));
            View seek=place(new View(this),20,403,350,37);
            seek.setContentDescription("Seek in book");
            seek.setOnTouchListener((v,event)->{
                if(event.getAction()==MotionEvent.ACTION_UP)player.seek(Math.round(b.duration*(double)event.getX()/v.getWidth()));
                return true;
            });
            elapsed=text("",13,CREAM,20,433,77,27);
            eta=text("",13,SAGE,96,433,198,27);eta.setGravity(Gravity.CENTER);
            end=text(clock(b.duration),13,CREAM,295,433,75,27);end.setGravity(Gravity.CENTER_VERTICAL|Gravity.RIGHT);
            transport(-2,"Previous chapter",49,52,()->player.chapter(-1));
            transport(-1,"Back 15 seconds",118,60,()->player.skip(-15000));
            play=transport(0,"Play",195,70,()->player.toggle());
            transport(1,"Forward 15 seconds",272,60,()->player.skip(15000));
            nextChapter=transport(2,"Next chapter",341,52,()->player.chapter(1));
            speed=button("",20,536,119,46,()->player.rate());
            sleep=button("Sleep timer",146,536,129,46,this::timer);
            button("Bedtime",282,536,88,46,bedtime);
            mix=button("Ambience",20,590,119,46,()->{});
            eqButton=button("Voice",146,590,93,46,()->{});
            button(pc==offline?"Remove":offline.has(b.id)?"Downloads":"Download",246,590,124,46,()->transfer(b));
            button("Library",20,646,96,46,this::backToBooks);
            boolean paired=pc!=offline&&!(pc instanceof Provider);
            boolean readable=b.source.optBoolean("hasEpub");
            if(readable)button("Read",124,646,100,46,()->readBook(b));
            if(paired)button("Book tools",124,646,100,46,this::tools);
            status=text("Opening audio…",12,GOLD,paired||readable?234:126,645,paired||readable?136:243,49);status.setMaxLines(3);
        }else{
            button("Clock",410,22,94,40,()->ambient(true));
            if(pc==offline||pc instanceof Provider)
                button(pc==offline?"Remove":offline.has(b.id)?"Downloads":"Download",514,22,137,40,()->transfer(b));
            else button("Book tools",514,22,137,40,this::tools);
            button("Bedtime",661,22,118,40,bedtime);
            button("Library",789,22,123,40,this::backToBooks);
            cover(b,50,113,308);
            boolean rateHere=pc instanceof Provider,readHere=b.source.optBoolean("hasEpub");
            if(readHere)button("Read EPUB",50,439,rateHere?150:308,44,()->readBook(b));
            if(rateHere)button(journalScope()==null?"Rate book":"Book tools",readHere?208:50,439,readHere?150:308,44,()->{
                if(journalScope()==null)chooseRating(b);else journalMenu(b);
            });
            displayTitle(b.title,33,392,86,520,82);
            text(b.author,18,TVArt.MUTED,392,175,520,31);
            chapter=text("",17,TVArt.TEXT,392,226,520,32);
            place(new View(this),392,266,520,5).setBackground(tile(0x44ffffff,3,0));
            fill=place(new View(this),392,266,1,5);fill.setBackground(tile(TVArt.GOLD,3,0));
            elapsed=text("",15,TVArt.TEXT,392,277,109,30);
            eta=text("",15,TVArt.GOLD,501,277,302,30);eta.setGravity(Gravity.CENTER);
            end=text(clock(b.duration),15,TVArt.TEXT,803,277,109,30);end.setGravity(Gravity.CENTER_VERTICAL|Gravity.RIGHT);
            transport(-2,"Previous chapter",471,52,()->player.chapter(-1));
            transport(-1,"Back 15 seconds",556,58,()->player.skip(-15000));
            play=transport(0,"Play",652,76,()->player.toggle());
            transport(1,"Forward 15 seconds",748,58,()->player.skip(15000));
            nextChapter=transport(2,"Next chapter",833,52,()->player.chapter(1));
            speed=button("",392,418,120,43,()->player.rate());
            sleep=button("Sleep timer",522,418,154,43,this::timer);
            mix=button("Ambience",686,418,121,43,()->{});
            eqButton=button("Voice",817,418,95,43,()->{});
            status=text("Opening audio…",14,TVArt.MUTED,392,469,520,46);status.setMaxLines(2);
            status.setGravity(Gravity.CENTER);
        }
        play.requestFocus();
        player=new Player(this,b,pc,session);
        curtain=place(new View(this),0,0,width,height);curtain.setBackgroundColor(Color.BLACK);
        curtain.setOnClickListener(v->dark(false));dark(false);
        String setting="ambience-"+b.id;
        String series=b.source.optString("series","");
        String seriesKey="seriesSound"+pc.personalKey()+":"+series;
        Runnable change=()->{
            player.ambience.choose(prefs.getInt(setting,series.isEmpty()?0:prefs.getInt(seriesKey,0)));
            player.remix();
            mix.setText(player.ambience.scene==0?"Ambience":Ambience.NAMES[player.ambience.scene]);
            update();
        };
        mix.setOnClickListener(v->{prefs.edit().putInt(setting,(player.ambience.scene+1)%Ambience.NAMES.length).apply();change.run();});
        if(!series.isEmpty())mix.setOnLongClickListener(v->{
            prefs.edit().putInt(seriesKey,player.ambience.scene).apply();message("Ambience saved for "+series);return true;
        });
        eqButton.setOnClickListener(v->{boolean enabled=player.voice(!eqButton.isSelected());eqButton.setSelected(enabled);eqButton.setText(enabled?"Voice ✓":"Voice");});
        if(prefs.getInt(setting,series.isEmpty()?0:prefs.getInt(seriesKey,0))!=0)change.run();
        if(silent)player.prime();else player.start();
    }
    private static String starText(double rating){
        return rating==(int)rating?Integer.toString((int)rating):Double.toString(rating);
    }
    private double ratingOf(Book b){
        if(!(pc instanceof Provider))return b.rating;
        return storedRating(history(),b.id);
    }
    private static float storedRating(SharedPreferences log,String id){
        // Versions through 9.4 wrote whole scores as integers.
        String key="stars:"+id;
        try{return log.getFloat(key,0);}
        catch(ClassCastException old){return log.getInt(key,0);}
    }
    private boolean journalBusy,journalAgain,journalOffline;
    private long nextJournal;
    private String journalScope(){
        return pc instanceof Provider?((Provider)pc).companionScope():null;
    }
    private boolean canJournal(String scope){
        return scope!=null&&(ratingAllowed(scope)||scope.equals(prefs.getString("journalConsent","")));
    }
    private BookJournal journalCache(){
        SharedPreferences data=history();
        return new BookJournal(new BookJournal.Cache(){
            public String get(String id){return data.getString("journal:"+id,"{}");}
            public void save(String id,String value){data.edit().putString("journal:"+id,value).apply();}
        });
    }
    private boolean applyJournal(){
        if(!canJournal(journalScope()))return false;
        BookJournal cache=journalCache();
        boolean changed=false;
        List<Book> all=new ArrayList<>(books);
        if(selected!=null&&!all.contains(selected))all.add(selected);
        for(Book b:all)try{
            boolean stopped=cache.get(b.id).optBoolean("dnf");
            if(stopped==b.source.optBoolean("dnf"))continue;
            b.source.put("dnf",stopped);changed=true;
            if(stopped&&selected==b&&player!=null&&player.wantsPlay)player.pause();
        }catch(org.json.JSONException ignored){}
        return changed;
    }
    private void syncJournal(boolean now){
        if(!now&&nextJournal>SystemClock.elapsedRealtime())return;
        String scope=journalScope();
        if(!canJournal(scope)||reports.isShutdown()||books.isEmpty())return;
        if(journalBusy){journalAgain|=now;return;}
        Provider client=(Provider)pc;
        Map<String,String> ids=new LinkedHashMap<>();
        for(Book book:books){
            String id=client.ratingId(book);
            if(id!=null)ids.put(book.id,id);
        }
        BookJournal cache=journalCache();
        journalBusy=true;nextJournal=SystemClock.elapsedRealtime()+30000;
        reports.execute(()->{
            boolean ok=false;
            try{
                cache.sync(ids,msg->{
                    if(!canJournal(scope))throw new java.io.IOException();
                    return client.journey(scope,msg);
                });ok=true;
            }catch(Exception ignored){/* Durable outbox retries on the next foreground check. */}
            boolean failed=!ok;
            ui.post(()->{
                journalBusy=false;
                if(pc==client&&scope.equals(journalScope())){
                    journalOffline=failed;
                    if(applyJournal()&&foreground&&screen==Screen.SHELF&&requests==null)shelf(0);
                }
                if(journalAgain){journalAgain=false;syncJournal(true);}
            });
        });
    }
    private void journalChange(Book b,JSONObject edit){
        if(selected!=b||!canJournal(journalScope()))return;
        try{
            journalCache().change(b.id,edit);
            applyJournal();syncJournal(true);
            if(player!=null)message(journalOffline?"Saved here · retrying Pi sync":"Saved · syncing with Pi");
        }catch(Exception e){message("Could not save this change");}
    }
    void resumedBook(Book b){
        if(selected==b&&b.source.optBoolean("dnf"))changeDnf(b,false);
    }
    private void changeDnf(Book b,boolean value){
        try{journalChange(b,new JSONObject().put("op","dnf").put("value",value));}
        catch(org.json.JSONException ignored){}
    }
    private void editNote(Book b,JSONObject mark,long at){
        EditText input=new EditText(this);
        input.setHint("Optional note");input.setSingleLine(true);
        input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(500)});
        if(mark!=null)input.setText(mark.optString("note"));
        dialogBuilder().setTitle("Bookmark · "+clock(at)).setView(input)
            .setNegativeButton("Cancel",null).setPositiveButton("Save",(d,w)->{
                try{journalChange(b,BookJournal.note(mark,input.getText().toString().trim(),at));}
                catch(org.json.JSONException ignored){}
            }).show();
    }
    private void journalMenu(Book b){
        if(selected!=b||player==null)return;
        String scope=journalScope();
        if(scope==null)return;
        if(!canJournal(scope)){
            dialogBuilder().setTitle("Share bookmarks with Pi Companion?")
                .setMessage("Sync audio bookmarks, notes and DNF over unencrypted home HTTP. Use only on a trusted network. Your Audiobookshelf session goes to Companion.")
                .setPositiveButton("Connect",(d,i)->{
                    if(selected!=b||!scope.equals(journalScope()))return;
                    prefs.edit().putString("journalConsent",scope).apply();syncJournal(true);journalMenu(b);
                }).setNegativeButton("Cancel",null).setNeutralButton("Rate book",(d,i)->chooseRating(b)).show();return;
        }
        JSONObject state;
        try{state=journalCache().get(b.id);}catch(Exception e){message("Could not open bookmarks");return;}
        long at=player.position();
        boolean stopped=state.optBoolean("dnf");
        List<String> labels=new ArrayList<>(Arrays.asList("Save bookmark · "+clock(at),"Bookmark with note",
            stopped?"Undo DNF":"Mark as DNF","Rate book"));
        List<JSONObject> marks=new ArrayList<>();
        JSONArray rows=state.optJSONArray("marks");
        if(rows!=null)for(int i=0;i<rows.length();i++)marks.add(rows.optJSONObject(i));
        marks.sort(Comparator.comparingLong(m->m.optLong("at")));
        for(JSONObject m:marks)labels.add(clock(m.optLong("at"))+"  ·  "+(m.optString("note").isEmpty()?"Bookmark":m.optString("note")));
        dialogBuilder().setTitle(journalOffline?"Bookmarks · waiting for Pi":"Bookmarks and notes")
            .setItems(labels.toArray(new String[0]),(d,i)->{
                if(selected!=b)return;
                if(i==0){try{journalChange(b,BookJournal.note(null,"",at));}catch(org.json.JSONException ignored){}}
                else if(i==1)editNote(b,null,at);
                else if(i==2)changeDnf(b,!stopped);
                else if(i==3)chooseRating(b);
                else{
                    JSONObject m=marks.get(i-4);long target=m.optLong("at");
                    dialogBuilder().setTitle(clock(target)+"  "+m.optString("note"))
                        .setItems(new String[]{"Jump to bookmark","Edit note","Delete bookmark"},(a,index)->{
                            if(selected!=b)return;
                            if(index==0)player.seek(target);
                            else if(index==1)editNote(b,m,target);
                            else dialogBuilder().setTitle("Delete bookmark on all devices?")
                                .setNegativeButton("Cancel",null).setPositiveButton("Delete",(x,y)->{
                                    try{journalChange(b,new JSONObject().put("op","delete").put("id",m.getString("id")));}
                                    catch(org.json.JSONException ignored){}
                                }).show();
                        }).show();
                }
            }).setNegativeButton("Close",null).show();
    }
    private boolean ratingBusy,ratingAgain,ratingOffline;
    private long nextRatings;
    private boolean ratingAllowed(String scope){
        return scope!=null&&(scope.equals(prefs.getString("ratingConsent",""))||
            scope.equals(prefs.getString("journeyConsent",""))||
            scope.equals(prefs.getString("companionConsent","")));
    }
    private void syncRatings(boolean now){
        if(!(pc instanceof Provider)||books.isEmpty()||reports.isShutdown())return;
        if(!now&&nextRatings>SystemClock.elapsedRealtime())return;
        Provider client=(Provider)pc;
        String scope=client.companionScope();
        if(!ratingAllowed(scope))return;
        if(ratingBusy){ratingAgain|=now;return;}
        nextRatings=SystemClock.elapsedRealtime()+30000;
        SharedPreferences log=history();
        List<Book> batch=new ArrayList<>(books);
        ratingBusy=true;
        reports.execute(()->{
            boolean ok=false;
            try{
                for(int start=0;start<batch.size();start+=16){
                    if(!ratingAllowed(scope))return;
                    List<String> localIds=new ArrayList<>();
                    Map<String,?> snapshot=log.getAll();
                    JSONArray rows=new JSONArray();
                    for(Book b:batch.subList(start,Math.min(batch.size(),start+16))){
                        String id=client.ratingId(b);
                        if(id==null)continue;
                        Object value=snapshot.get("stars:"+b.id);
                        int q=value instanceof Number?Math.round(((Number)value).floatValue()*4):0;
                        rows.put(new JSONArray().put(id).put(q).put(snapshot.containsKey("base:"+b.id)?snapshot.get("base:"+b.id):0)
                            .put(snapshot.containsKey("revision:"+b.id)?snapshot.get("revision:"+b.id):""));
                        localIds.add(b.id);
                    }
                    if(rows.length()==0)continue;
                    JSONArray reply=client.journey(scope,new JSONObject().put("action","ratings").put("rows",rows)).getJSONArray("rows");
                    if(reply.length()!=rows.length())throw new java.io.IOException();
                    for(int i=0;i<reply.length();i++){
                        JSONArray item=reply.getJSONArray(i),sent=rows.getJSONArray(i);
                        int q=item.getInt(0);
                        String rev=item.getString(1);
                        if(rev.isEmpty()&&q==0&&sent.getInt(1)==0&&sent.getString(3).isEmpty())continue;
                        if(q<0||q>24||!rev.matches("[a-f0-9]{16}"))throw new java.io.IOException();
                        boolean conflict=item.getBoolean(2);
                        String key=localIds.get(i);
                        if(!conflict&&q==sent.optInt(1)&&q==sent.optInt(2)&&rev.equals(sent.optString(3))
                                &&!log.contains("otherRev:"+key))continue;
                        ui.post(()->{
                            if(pc!=client||!ratingAllowed(scope)||!scope.equals(client.companionScope()))return;
                            int score=Math.round(storedRating(log,key)*4);
                            if(!log.getString("revision:"+key,"").equals(sent.optString(3)))return;
                            SharedPreferences.Editor edit=log.edit();
                            if(conflict){
                                boolean fresh=!rev.equals(log.getString("otherRev:"+key,""));
                                if(!fresh&&q==log.getInt("other:"+key,-1))return;
                                edit.putInt("other:"+key,q).putString("otherRev:"+key,rev).apply();
                                if(fresh&&foreground)for(Book book:books)if(book.id.equals(key)){
                                    Toast.makeText(this,"Choose a rating in Rate book · "+book.title,Toast.LENGTH_LONG).show();break;
                                }
                            }else if(score==sent.optInt(1)||q==sent.optInt(1)){
                                if(score==sent.optInt(1))edit.putFloat("stars:"+key,q/4f);
                                edit.putInt("base:"+key,q).putString("revision:"+key,rev)
                                    .remove("other:"+key).remove("otherRev:"+key).apply();
                            }
                        });
                    }
                }
                ok=true;
            }catch(Exception ignored){/* Local changes are retried on the next foreground check. */}
            finally{
                boolean failed=!ok;
                ui.post(()->{
                    ratingBusy=false;
                    if(pc==client)ratingOffline=failed;
                    if(ratingAgain){ratingAgain=false;syncRatings(true);}
                });
            }
        });
    }
    private void chooseRating(Book b){
        Connect client=pc;
        if(selected!=b||client==null||client==offline)return;
        String scope=client instanceof Provider?((Provider)client).companionScope():null;
        if(scope!=null&&!ratingAllowed(scope)){
            dialogBuilder().setTitle("Sync ratings with Pi Companion?")
                .setMessage("Share your Audiobookshelf session, book IDs and ratings with Companion on your server. Only use this on trusted home Wi-Fi. HTTP is unencrypted.")
                .setPositiveButton("Sync ratings",(d,i)->{
                    if(pc!=client||selected!=b)return;
                    prefs.edit().putString("ratingConsent",scope).apply();syncRatings(true);
                    ratingPicker(b);
                }).setNegativeButton("This device only",(d,i)->{if(pc==client)ratingPicker(b);}).show();
            return;
        }
        if(ratingAllowed(scope)){
            SharedPreferences log=history();
            String key=b.id,rev=log.getString("otherRev:"+key,"");
            if(!rev.isEmpty()){
                int q=log.getInt("other:"+key,0);
                String here=ratingOf(b)==0?"Unrated":starText(ratingOf(b))+" stars";
                String remote=q==0?"Unrated":starText(q/4.0)+" stars";
                dialogBuilder().setTitle("Choose a rating · "+b.title)
                    .setItems(new String[]{"This device · "+here,"Pi · "+remote},(d,i)->{
                        if(selected!=b||pc!=client||!rev.equals(log.getString("otherRev:"+key,"")))return;
                        SharedPreferences.Editor edit=log.edit().putString("revision:"+key,rev).putInt("base:"+key,q);
                        if(i==1)edit.putFloat("stars:"+key,q/4f);
                        edit.remove("otherRev:"+key).remove("other:"+key).apply();
                        syncRatings(true);
                    }).setNegativeButton("Later",null).show();
                return;
            }
        }
        ratingPicker(b);
    }
    private void ratingPicker(Book b){
        Connect client=pc;
        if(selected!=b||client==null||client==offline)return;
        boolean local=client instanceof Provider;
        boolean paired=local&&ratingAllowed(((Provider)client).companionScope());
        String opened=local?history().getString("revision:"+b.id,""):"";
        LinearLayout panel=new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);panel.setGravity(Gravity.CENTER);
        panel.setPadding(px(16),px(10),px(16),px(10));
        TextView preview=new TextView(this);
        preview.setTextColor(GOLD);preview.setTextSize(19);preview.setGravity(Gravity.CENTER);
        preview.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        class StarRow extends View{
            int quarters;
            final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
            StarRow(){
                super(Main.this);setFocusable(true);setFocusableInTouchMode(true);setClickable(true);
                display((int)(ratingOf(b)*4));
            }
            void display(int value){
                quarters=Math.max(0,Math.min(24,value));
                String label=quarters==0?"Unrated":quarters==24?"6 · Exceptional":starText(quarters/4.0)+" / 6";
                preview.setText(label);setContentDescription("Your rating · "+label);
                invalidate();
            }
            @Override public void onDraw(Canvas canvas){
                float width=getWidth()/6f,cy=getHeight()/2f,r=Math.min(width*.45f,cy*.83f);
                paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(px(1.5f));
                if(isFocused()&&!phone){
                    paint.setColor(GOLD);canvas.drawRoundRect(2,2,getWidth()-2,getHeight()-2,px(10),px(10),paint);
                }
                paint.setStyle(Paint.Style.FILL);
                for(int i=0;i<6;i++){
                    float cx=(i+.5f)*width;
                    Path star=new Path();
                    for(int tip=0;tip<10;tip++){
                        double angle=Math.PI*tip/5-Math.PI/2;
                        float radius=tip%2==0?r:r*.51f;
                        float x=cx+radius*(float)Math.cos(angle),y=cy+radius*(float)Math.sin(angle);
                        if(tip==0)star.moveTo(x,y);else star.lineTo(x,y);
                    }
                    star.close();paint.setColor(0xff617176);canvas.drawPath(star,paint);
                    float fill=Math.max(0,Math.min(1,quarters/4f-i));
                    canvas.save();canvas.clipRect(cx-r,0,cx-r+2*r*fill,getHeight());
                    paint.setColor(i==5?0xffff986b:GOLD);canvas.drawPath(star,paint);canvas.restore();
                }
            }
            @Override public boolean onTouchEvent(MotionEvent event){
                if(event.getActionMasked()==MotionEvent.ACTION_CANCEL)return true;
                display(Math.max(1,(int)Math.ceil(event.getX()*24/Math.max(1,getWidth()))));
                return true;
            }
            @Override public boolean onKeyDown(int key,KeyEvent event){
                if(key==KeyEvent.KEYCODE_DPAD_LEFT||key==KeyEvent.KEYCODE_DPAD_RIGHT){
                    display(quarters+(key==KeyEvent.KEYCODE_DPAD_LEFT?-1:1));return true;
                }
                return super.onKeyDown(key,event);
            }
        }
        StarRow stars=new StarRow();
        panel.addView(stars,new LinearLayout.LayoutParams(-1,px(phone?60:75)));
        panel.addView(preview);
        android.app.AlertDialog picker=dialogBuilder()
            .setTitle(paired?(ratingOffline?"Pi offline · will retry":"Your shared rating"):local?"Your rating on this device":"Your Pagewave rating")
            .setView(panel)
            .setNeutralButton("Clear",null)
            .setPositiveButton("Save",(dialog,index)->{
                if(selected!=b||pc!=client)return;
                float score=stars.quarters/4f;
                if(local){
                    if(paired&&(!opened.equals(history().getString("revision:"+b.id,""))||history().contains("other:"+b.id))){
                        chooseRating(b);return;
                    }
                    history().edit().putFloat("stars:"+b.id,score).apply();
                    if(paired)syncRatings(true);
                    message(score==0?"Rating cleared":starText(score)+" / 6 stars saved on this device");
                }else change(b,"rate",player.position(),"",score);
            }).setNegativeButton("Cancel",null).show();
        picker.getButton(-3).setOnClickListener(v->{stars.display(0);stars.requestFocus();});
        stars.setOnClickListener(v->picker.getButton(-1).performClick());
        stars.requestFocus();
    }
    private void tools(){
        Book b=selected;
        if(b==null)return;
        player.pause();
        long at=player.position();
        List<String> items=new ArrayList<>(Arrays.asList("Continue on PC","Bookmark with note",b.rating==0?"Rate book":"Rating  ·  "+starText(b.rating)+"/6"));
        for(int i=0;i<b.marks.length();i++){
            JSONObject m=b.marks.optJSONObject(i);
            items.add(clock(m.optLong("at"))+"   "+m.optString("chapter")+"   "+m.optString("note"));
        }
        boolean owner=pc.owner();
        if(!owner)items.remove(0);
        dialogBuilder().setTitle(b.title).setItems(items.toArray(new String[0]),(dialog,index)->{
            if(!owner)index++;
            if(selected!=b)return;
            if(index==0)change(b,"resume",at,"",0);
            else if(index==1){
                EditText note=new EditText(this);note.setHint("Optional note");
                note.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(500)});
                dialogBuilder().setTitle("Bookmark at "+clock(at)).setView(note)
                    .setNegativeButton("Cancel",null).setPositiveButton("Save",(d,i)->change(b,"mark",at,note.getText().toString(),0)).show();
            }else if(index==2)chooseRating(b);
            else player.seek(b.marks.optJSONObject(index-3).optLong("at"));
        }).show();
    }
    void change(Book b,String action,long at,String note,double rating){
        if("listen".equals(action)&&pc!=null&&selected==b)measure(b,at);
        if(pc instanceof Provider||pc==offline||pc==null||selected!=b)return;
        Connect client=pc;
        float rate=player!=null?player.speed:b.speed;
        jobs.execute(()->{
            try{
                JSONObject obj=new JSONObject().put("action",action).put("at",at).put("note",note).put("rating",rating);
                if(action.equals("listen"))obj.put("seconds",at/1000.).put("speed",rate);
                if(action.equals("resume"))obj.put("at",b.pos);
                client.post("change/"+b.id,android.util.Base64.encodeToString(obj.toString().getBytes("UTF-8"),android.util.Base64.NO_WRAP));
                if(action.equals("listen"))return;
                ui.post(()->{
                    if(selected!=b)return;
                    if(action.equals("rate"))b.rating=rating;
                    if(action.equals("mark"))b.marks.put(obj);
                    message(action.equals("resume")?"Continuing on PC":"Saved to your Pagewave library");
                });
            }catch(Exception e){if(!action.equals("listen"))ui.post(()->{if(selected==b)message("Could not sync. Pause the PC player and refresh the shelf.");});}
        });
    }
    private void timer(){
        long left=(sleepAt-SystemClock.elapsedRealtime()+59999)/60000;
        int minutes=sleepAt==0?15:left<=15?30:left<=30?45:left<=45?60:0;
        if(insights()&&minutes>0)history().edit().putInt("timer",minutes).apply();
        sleepAt=minutes==0?0:SystemClock.elapsedRealtime()+minutes*60000L;
        if(minutes==0)night=false;
        update();
    }
    private static void showText(TextView view,String value){
        if(!value.contentEquals(view.getText()))view.setText(value);
    }
    void update(){
        update(player==null?0:player.position());
    }
    private void update(long pos){
        if(fox!=null)fox.showState(player,foreground);
        if(player==null)return;
        Book b=selected;
        player.volume(night&&sleepAt>0?Math.max(0,Math.min(1,(sleepAt-SystemClock.elapsedRealtime())/60000f)):1);
        if(!foreground)return;
        int i=Book.at(b.chapters,pos);
        showText(chapter,b.names[i]);showText(elapsed,clock(pos));
        long remaining=(i+1<b.chapters.length?b.chapters[i+1]:b.duration)-pos;
        showText(eta,clock(Math.round(remaining/(double)player.speed))+" left in chapter");
        ViewGroup.LayoutParams p=fill.getLayoutParams();
        int width=px((phone?350f:520f)*pos/b.duration);
        if(p.width!=width){p.width=width;fill.setLayoutParams(p);}
        showText(speed,"Speed  "+player.speed+"×");
        showText(play,player.wantsPlay?"Pause":"Play");
        if(!TextUtils.equals(play.getContentDescription(),play.getText()))play.setContentDescription(play.getText());
        boolean hasNext=i+1<b.chapters.length;
        if(nextChapter.isEnabled()!=hasNext){
            if(!hasNext&&nextChapter.hasFocus())play.requestFocus();
            nextChapter.setEnabled(hasNext);nextChapter.setFocusable(hasNext);nextChapter.setAlpha(hasNext?1f:.4f);
        }
        boolean awake=!phone&&player.wantsPlay;
        if(stage.getKeepScreenOn()!=awake)stage.setKeepScreenOn(awake);
        showText(sleep,sleepAt==0?"Sleep timer":"Sleep  "+clock(sleepAt-SystemClock.elapsedRealtime()));
    }
    private long nextCleanupCheck;
    private boolean cleanupPending;
    private void checkCleanup(){
        if(cleanupPending||dashboardHost()==null||reports.isShutdown()||books.isEmpty()
                ||SystemClock.elapsedRealtime()<nextCleanupCheck)return;
        Provider server=(Provider)pc;
        String scope=prefs.getString("companionConsent","");
        if(scope.isEmpty()||!scope.equals(server.companionScope()))return;
        nextCleanupCheck=SystemClock.elapsedRealtime()+60000;
        cleanupPending=true;
        reports.execute(()->{
            try{
                JSONObject report=server.missing(scope,new JSONObject().put("action","cleanupStatus"));
                JSONArray reviews=report.optJSONArray("reviews");
                if(reviews!=null)for(int j=0;j<reviews.length();j++){
                    JSONObject review=reviews.getJSONObject(j);
                    String event=review.getString("id"),pref="review:"+scope+":"+review.getString("book");
                    if(!event.equals(prefs.getString(pref,"")))ui.post(()->{
                        if(!foreground||pc!=server||!scope.equals(prefs.getString("companionConsent","")))return;
                        prefs.edit().putString(pref,event).apply();
                        Toast.makeText(this,review.optString("title")+
                            (review.optBoolean("warning")?" · Check warnings in Activity":" · Checks complete. Open Activity."),Toast.LENGTH_LONG).show();
                    });
                }
                JSONArray recoveries=report.optJSONArray("recoveries");
                if(recoveries!=null)for(int j=0;j<recoveries.length();j++){
                    JSONObject source=recoveries.getJSONObject(j);
                    String event=source.getString("id"),name=source.getString("source"),pref="recovery:"+scope+":"+name;
                    if(!event.equals(prefs.getString(pref,"")))ui.post(()->{
                        if(!foreground||pc!=server||!scope.equals(prefs.getString("companionConsent","")))return;
                        prefs.edit().putString(pref,event).apply();
                        Toast.makeText(this,name+" is available again. Open Find a book.",Toast.LENGTH_LONG).show();
                    });
                }
                JSONObject info=report.optJSONObject("cleanup");
                JSONArray ids=info==null?null:info.optJSONArray("ids");
                if(ids==null||ids.length()==0)return;
                String key="cleanupSeen:"+scope;
                Set<String> seen=new HashSet<>(prefs.getStringSet(key,Collections.emptySet()));
                boolean fresh=false;
                for(int i=0;i<ids.length();i++)fresh|=seen.add(ids.getString(i));
                if(fresh)ui.post(()->{
                    if(!foreground||pc!=server||!scope.equals(prefs.getString("companionConsent","")))return;
                    if(seen.size()>500){
                        seen.clear();
                        for(int i=0;i<ids.length();i++)seen.add(ids.optString(i));
                    }
                    prefs.edit().putStringSet(key,seen).apply();
                    Toast.makeText(this,ids.length()+(ids.length()==1?" download":" downloads")+
                            " ready for cleanup. Open Missing books → Cleanup.",Toast.LENGTH_LONG).show();
                });
            }catch(Exception ignored){ /* An unavailable server must not interrupt playback. */ }
            finally{ui.post(()->cleanupPending=false);}
        });
    }
    private final Runnable tick=new Runnable(){
        public void run(){
            if(!foreground&&!service)return;
            if(foreground)checkCleanup();
            if(player!=null){
                if(sleepAt!=0&&sleepAt<=SystemClock.elapsedRealtime()){night=false;sleepAt=0;player.pause();dark(false);}
                long position=player.tick();
                update(position);
                if(reader!=null&&foreground)reader.tick(position);
                if(saver!=null&&foreground)updateSaver(position);
            }
            if(foreground&&(screen==Screen.PLAYER||screen==Screen.SHELF)){syncRatings(false);syncJournal(false);}
            if((screen==Screen.PLAYER||screen==Screen.SHELF)&&SystemClock.elapsedRealtime()-lastCheck>3000)check();
            ui.postDelayed(this,player==null?2000:500);
        }
    };
    private boolean saveWarning;
    void message(String s){saveWarning=false;status.setText(s);}
    void sync(long pos,boolean done){
        Book b=selected;Connect client=pc;
        if(b==null||b.stale||client==null)return;
        Player owner=player;
        boolean timed=sleepAt!=0||night;
        jobs.execute(()->{
            try{
                client.save(b,pos,done);
                ui.post(()->{
                    if(selected!=b||b.stale||pc!=client)return;
                    synced.setVisibility(View.VISIBLE);
                    if(done){message("Book completed");finished(b,owner,client,timed);}
                    else if(saveWarning)message("");
                });
            }catch(Exception e){
                ui.post(()->{
                    if(selected!=b||pc!=client)return;
                    synced.setVisibility(View.INVISIBLE);
                    if(e instanceof Connect.Failure&&((Connect.Failure)e).status==401){unavailable(e);return;}
                    if(b.stale){player.pause();message("Two positions saved. Return to Library to choose.");}
                    else if(client instanceof Provider&&!((Provider)client).jelly)message(SYNC_RETRY);
                    else message(client==offline?"Could not save. Check device storage.":"Could not save. Check the connection.");
                    saveWarning=true;
                });
            }
        });
    }
    private void closeBook(boolean save){closeBook(save,false);}
    private android.media.session.MediaSession closeBook(boolean save,boolean continuing){
        if(player==null)return null;
        if(reader!=null){reader.dismiss();reader=null;}
        if(save)player.pause();
        ambient(false);
        android.media.session.MediaSession session=continuing?player.detach():null;
        if(!continuing)player.close();
        player=null;selected=null;sleepAt=0;stage.setKeepScreenOn(false);
        if(service&&!continuing){stopService(new android.content.Intent(this,PlaybackService.class));service=false;}
        if(dawn!=null)dawn.cancel();curtain=null;night=false;
        return session;
    }
    private void backToBooks(){landing=false;closeBook(true);load();}
    @Override public void onBackPressed(){
        if(requests!=null){requests.back();return;}
        if(saver!=null){ambient(false);return;}
        if(downloading){cancelled=true;return;}
        if(screen==Screen.PLAYER)backToBooks();
        else if(screen==Screen.PROFILES&&!pc.listener.isEmpty())shelf(0);
        else if(screen==Screen.CODE)pcAddress();
        else if(!phone&&screen==Screen.ADDRESS)address();
        else if(screen==Screen.SHELF&&filtered){filtered=false;page=0;shelf(0);}
        else if(screen==Screen.SHELF&&pc==offline)leaveDownloads();
        else if(screen==Screen.SHELF&&!landing)showHome();
        else finish();
    }
    @Override public boolean onKeyDown(int k,KeyEvent e){
        if(screen==Screen.ADDRESS||screen==Screen.CODE){
            if(k>=KeyEvent.KEYCODE_0&&k<=KeyEvent.KEYCODE_9){press(""+(k-KeyEvent.KEYCODE_0));return true;}
            if(k==KeyEvent.KEYCODE_DEL){press("Delete");return true;}
            if(k==KeyEvent.KEYCODE_PERIOD&&screen==Screen.ADDRESS){press(".");return true;}
        }
        if(player!=null){
            switch(k){
                case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: if(e.getRepeatCount()==0)player.toggle();return true;
                case KeyEvent.KEYCODE_MEDIA_PLAY: player.resume();return true;
                case KeyEvent.KEYCODE_MEDIA_STOP:
                case KeyEvent.KEYCODE_MEDIA_PAUSE: player.pause();return true;
                case KeyEvent.KEYCODE_MEDIA_REWIND: player.skip(-15000);return true;
                case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: player.skip(15000);return true;
                case KeyEvent.KEYCODE_MEDIA_PREVIOUS: player.chapter(-1);return true;
                case KeyEvent.KEYCODE_MEDIA_NEXT: player.chapter(1);return true;
            }
        }
        return super.onKeyDown(k,e);
    }
}

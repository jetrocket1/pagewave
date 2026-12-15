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
import org.json.JSONObject;

public final class Main extends Activity {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService jobs = Executors.newSingleThreadExecutor();
    private final ThreadPoolExecutor covers = (ThreadPoolExecutor) Executors.newFixedThreadPool(3);
    private final LruCache<String,Bitmap> cache = new LruCache<String,Bitmap>(16*1024*1024) {
        protected int sizeOf(String k, Bitmap b) { return b.getByteCount(); }
    };
    private SharedPreferences prefs;
    private Connect pc;
    private FrameLayout stage;
    private float scale;
    private String host="", entry="";
    private int generation, page;
    private boolean foreground, filtered, checking;
    private List<Book> books = new ArrayList<>();
    private Book selected;
    private Player player;
    private long lastCheck, sleepAt;
    private String returnBook;
    private TextView value, hint, chapter, elapsed, end, status, play, speed, sleep, eta;
    private View fill;
    private View curtain;
    private android.animation.ValueAnimator dawn;
    private boolean night;
    private void cinema(Book b,Bitmap cover){
        if(selected!=b)return;
        int tone=SPINES[Math.abs(b.title.hashCode()%SPINES.length)];
        if(cover!=null){
            int r=0,g=0,blue=0;
            for(int i=0;i<64;i++){
                int color=cover.getPixel((i%8)*cover.getWidth()/8,(i/8)*cover.getHeight()/8);
                r+=Color.red(color);g+=Color.green(color);blue+=Color.blue(color);
            }
            tone=Color.rgb(r/64,g/64,blue/64);
        }
        final int hue=tone;
        if(dawn!=null)dawn.cancel();
        dawn=android.animation.ValueAnimator.ofFloat(.43f,.64f);
        dawn.setDuration(22000);dawn.setRepeatCount(-1);dawn.setRepeatMode(android.animation.ValueAnimator.REVERSE);
        GradientDrawable glow=new GradientDrawable();
        glow.setGradientType(GradientDrawable.RADIAL_GRADIENT);
        glow.setGradientRadius(px(700));stage.setBackground(glow);
        dawn.addUpdateListener(animation->{
            float strength=(float)animation.getAnimatedValue();
            glow.setGradientCenter(.18f,strength);
            glow.setColors(new int[]{Color.rgb((int)(Color.red(hue)*strength),(int)(Color.green(hue)*strength),
                (int)(Color.blue(hue)*strength)),0xff102121,0xff071417});
        });
        dawn.start();
    }
    private void dark(boolean show){
        if(curtain==null)return;
        curtain.animate().cancel();
        if(show){curtain.setVisibility(View.VISIBLE);curtain.setAlpha(0);curtain.animate().alpha(1).setDuration(1200);}
        else curtain.setVisibility(View.GONE);
    }
    @Override public boolean dispatchKeyEvent(KeyEvent e){
        if(curtain!=null&&curtain.getVisibility()==View.VISIBLE){
            if(e.getAction()==KeyEvent.ACTION_UP)dark(false);
            return true;
        }
        return super.dispatchKeyEvent(e);
    }
    private enum Screen { ADDRESS, CODE, WAIT, SHELF, PLAYER }
    private Screen screen;
    private static final int CREAM=0xfffff7e7, GOLD=0xffffc778, SAGE=0xffb3d1c7, INK=0xff102827;
    private static final int[] SPINES={0xff865038,0xff336479,0xff6b526a,0xff367163,0xff8c642f};
    private static final int PAGE=10;

    @Override public void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        prefs=getSharedPreferences("connect",MODE_PRIVATE);
        host=prefs.getString("host","");
        stage=new FrameLayout(this);
        setContentView(stage);
        stage.post(() -> {
            if(isFinishing())return;
            scale=Math.min(stage.getWidth()/960f,stage.getHeight()/540f);
            if(!Connect.homeAddress(host)){address();return;}
            try {
                pc=new Connect(Connect.server(host),prefs.getString("token",""),prefs.getString("media",""));
                load();
            } catch (IllegalArgumentException e) { pairing(""); }
        });
    }
    @Override protected void onResume(){
        super.onResume();
        foreground=true;
        ui.post(tick);
        if(screen==Screen.SHELF)load();
        else if(screen==Screen.PLAYER)check();
    }
    @Override protected void onPause(){
        foreground=false;
        ui.removeCallbacks(tick);
        if(player!=null)player.pause();
        super.onPause();
    }
    @Override protected void onDestroy(){
        generation++;
        if(player!=null)player.close();
        jobs.shutdown();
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
        p.leftMargin=(stage.getWidth()-px(960))/2+px(x);
        p.topMargin=(stage.getHeight()-px(540))/2+px(y);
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
        b.setFocusableInTouchMode(true);b.setClickable(true);
        b.setBackground(tile(0xff214744,9,0));
        b.setOnClickListener(v -> action.run());
        b.setOnFocusChangeListener((v,on) -> {
            b.setTextColor(on?INK:CREAM);
            b.setBackground(tile(on?GOLD:0xff214744,9,0));
        });
        return b;
    }
    private void begin(Screen s,String label){
        screen=s;generation++;
        stage.removeAllViews();covers.getQueue().clear();
        stage.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,
            new int[]{0xff1b4743,0xff102d2c,0xff081a1c}));
        ImageView mark=place(new ImageView(this),44,24,42,42);
        mark.setImageResource(R.drawable.icon);
        title("Pagewave",26,94,23,135,42);
        text(label,12,GOLD,236,27,240,38).setLetterSpacing(.13f);
    }
    private void address(){
        entry=host;keypad(false,"");
        int g=generation;
        hint.setText("Looking for Pagewave on your network…");
        jobs.execute(()->{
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
        begin(pin?Screen.CODE:Screen.ADDRESS,pin?"PAIR YOUR TV":"WELCOME");
        button("Jellyfin",598,26,124,38,()->login(true));
        button("Audiobookshelf",734,26,176,38,()->login(false));
        title(pin?"Pair this screen":"Find your PC",40,62,126,445,62);
        TextView guide=text(pin?"Enter the six digits shown in Pagewave Connect on "+host+"."
          :"On your PC, open Settings → Pagewave Connect and start sharing. Enter the PC address here, including the dots.",
          18,SAGE,63,192,423,91);
        guide.setMaxLines(4);guide.setLineSpacing(px(3),1);
        value=text("",pin?36:30,CREAM,62,291,451,55);
        hint=text(message,15,GOLD,64,350,435,64);hint.setMaxLines(3);
        if(pin)button("Change PC",63,431,148,43,this::address);
        else button("Clear",63,431,105,43,()->{entry="";displayEntry();});
        String[] keys={"1","2","3","4","5","6","7","8","9",pin?"Clear":".","0","Delete"};
        for(int i=0;i<keys.length;i++){
            String k=keys[i];
            TextView key=button(k,557+(i%3)*111,91+(i/3)*75,98,62,()->press(k));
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
    private void login(boolean jelly){
        LinearLayout form=new LinearLayout(this);form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(px(22),0,px(22),0);
        EditText url=new EditText(this),name=new EditText(this),password=new EditText(this);
        url.setHint("https://server.example.org");name.setHint("Username");password.setHint("Password");
        url.setText(prefs.getString("server"+jelly,""));
        for(EditText field:new EditText[]{url,name,password}){field.setSingleLine();form.addView(field);}
        password.setInputType(129);
        CheckBox insecure=new CheckBox(this);insecure.setText("Allow unencrypted HTTP on a trusted home IP");
        form.addView(insecure);
        ScrollView scroll=new ScrollView(this);scroll.addView(form);
        new android.app.AlertDialog.Builder(this).setTitle(jelly?"Jellyfin":"Audiobookshelf")
            .setView(scroll).setNegativeButton("Cancel",null).setPositiveButton("Sign in",(dialog,button)->{
                String raw=url.getText().toString().trim(),user=name.getText().toString(),secret=password.getText().toString();
                boolean allow=insecure.isChecked();
                String device=prefs.getString("device",UUID.randomUUID().toString());
                prefs.edit().putString("device",device).apply();
                begin(Screen.WAIT,"SIGN IN");title("Opening your library…",31,65,190,770,74);
                int g=generation;
                jobs.execute(()->{
                    try{
                        Provider direct=new Provider(jelly,raw,allow,user,secret,device,new Provider.Places(){
                            public String get(String id){return prefs.getString("position"+id,null);}
                            public void put(String id,String data){prefs.edit().putString("position"+id,data).apply();}
                        });
                        ui.post(()->{
                            if(g!=generation)return;
                            prefs.edit().putString("server"+jelly,raw).apply();
                            pc=direct;load();
                        });
                    }catch(Exception e){ui.post(()->{if(g==generation){address();hint.setText("Check the server address, connection and sign-in details.");}});}
                });
            }).show();
    }
    private void waitForPC(){
        begin(Screen.WAIT,"CONNECT");
        title("Connecting to your library…",34,62,192,815,66);
        text(pc instanceof Provider?pc.base:host,18,SAGE,64,261,815,42);
    }
    private void submit(){
        if(screen==Screen.ADDRESS){
            if(!Connect.homeAddress(entry)){hint.setText("Use the home network address only, such as 192.168.1.20");return;}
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
                    prefs.edit().putString("token",c.token).putString("media",c.media).apply();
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
        jobs.execute(()->{
            try{
                List<Book> next=client.books();
                ui.post(()->{if(g==generation){books=next;lastCheck=SystemClock.elapsedRealtime();shelf(0);}});
            }catch(Exception e){ui.post(()->{if(g==generation)unavailable(e);});}
        });
    }
    private void forget(){
        prefs.edit().remove("token").remove("media").apply();
        pc=null;books.clear();cache.evictAll();page=0;returnBook=null;filtered=false;
    }
    private void disconnect(){
        Connect c=pc;
        forget();
        jobs.execute(()->{try{c.post("leave","");}catch(Exception ignored){}});
        if(c instanceof Provider)address();else pairing("Disconnected. Choose New code on the PC to pair again.");
    }
    private void unavailable(Exception error){
        closeBook(false);
        if(pc instanceof Provider){
            forget();address();hint.setText("Server unavailable or session expired. Sign in again.");return;
        }
        if(error instanceof Connect.Failure&&((Connect.Failure)error).status==401){
            forget();pairing("Session ended. Get a new code on your PC.");return;
        }
        begin(Screen.WAIT,"CONNECT");
        title("Your PC is out of reach",34,62,160,815,66);
        text("Check that Pagewave is sharing on "+host+" and your PC is awake.",18,SAGE,64,233,830,42);
        button("Try again",64,310,140,48,this::load).requestFocus();
        button("Change PC",221,310,142,48,()->{disconnect();address();});
    }
    private void check(){
        if(pc==null||checking)return;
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

    private void cover(Book b,int x,int y,int side){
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
        if(!b.cover)return;
        ImageView art=place(new ImageView(this),x,y,side,side);
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        art.setBackground(tile(INK,7,0));art.setClipToOutline(true);art.setVisibility(View.INVISIBLE);
        Bitmap cached=cache.get(b.id);
        if(cached!=null){art.setImageBitmap(cached);art.setVisibility(View.VISIBLE);return;}
        int g=generation;Connect c=pc;
        covers.execute(()->{
            try{
                byte[] bytes=c.cover(b);
                BitmapFactory.Options opts=new BitmapFactory.Options();
                opts.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
                opts.inJustDecodeBounds=false;opts.inSampleSize=1;
                while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>800)opts.inSampleSize*=2;
                Bitmap bitmap=BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
                if(bitmap!=null)ui.post(()->{
                    if(g!=generation)return;
                    cache.put(b.id,bitmap);art.setImageBitmap(bitmap);art.setVisibility(View.VISIBLE);
                    if(b==selected)cinema(b,bitmap);
                });
            }catch(Exception ignored){} // Keep the typeset cover.
        });
    }
    private void shelf(int focus){
        begin(Screen.SHELF,"YOUR LIBRARY");
        List<Book> view=new ArrayList<>();
        for(Book b:books)if(!filtered||(!b.done&&b.pos>0))view.add(b);
        for(int i=0;i<view.size();i++)if(view.get(i).id.equals(returnBook)){page=i/PAGE;focus=i%PAGE;}
        returnBook=null;
        int last=Math.max(0,(view.size()-1)/PAGE);
        page=Math.min(page,last);
        TextView filter=button(filtered?"All books":"In progress",533,26,134,38,()->{filtered=!filtered;page=0;shelf(0);});
        button("Refresh",680,26,98,38,this::load);
        button("Disconnect",791,26,124,38,this::disconnect);
        if(view.isEmpty()){
            title(filtered?"No books in progress":"No books to display",32,55,187,850,60);
            text(filtered?"Choose All books to see your whole shelf.":"Check the shared shelf on your PC.",18,SAGE,56,252,820,44);
            filter.requestFocus();return;
        }
        int count=Math.min(PAGE,view.size()-page*PAGE);
        for(int i=0;i<count;i++){
            int x=54+(i%5)*178,y=87+(i/5)*199;
            Book b=view.get(page*PAGE+i);
            cover(b,x,y,138);
            text(b.title,15,CREAM,x,y+145,157,20).setTypeface(Typeface.DEFAULT_BOLD);
            String detail=b.done?"Finished":b.pos>0?(100*b.pos/b.duration)+"%  ·  "+clock(b.duration-b.pos)+" left":b.author;
            text(detail.isEmpty()?clock(b.duration):detail,13,SAGE,x,y+166,160,17);
            if(b.pos>0&&!b.done)place(new View(this),x,y+135,Math.max(1,(int)(138*b.pos/b.duration)),3).setBackgroundColor(GOLD);
            View card=place(new View(this),x-5,y-5,148,148);
            card.setFocusableInTouchMode(true);card.setContentDescription(b.title+"  "+b.author);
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
        text(view.size()+(view.size()==1?" book":" books")+"   ·   Page "+(page+1)+" of "+(last+1),13,SAGE,54,482,400,32);
        if(page>0)button("Previous",657,482,120,32,()->{page--;shelf(0);});
        if(page<last)button("Next page",789,482,120,32,()->{page++;shelf(0);});
    }
    static String clock(long ms){
        long t=Math.max(0,ms)/1000;
        return (t>=3600?t/3600+":":"")+String.format(Locale.ROOT,"%02d:%02d",t/60%60,t%60);
    }
    private void choose(Book b){
        if(!(pc instanceof Provider)){openBook(b);return;}
        Connect c=pc;waitForPC();int g=generation;
        jobs.execute(()->{
            try{
                Book ready=c.prepare(b);
                ui.post(()->{if(g==generation&&foreground)openBook(ready);else if(g==generation)shelf(0);});
            }catch(Exception e){ui.post(()->{if(g==generation){shelf(0);Toast.makeText(this,"Could not load this book",Toast.LENGTH_LONG).show();}});}
        });
    }
    private void openBook(Book b){
        begin(Screen.PLAYER,"NOW LISTENING");
        selected=b;returnBook=b.id;
        cinema(b,cache.get(b.id));
        button("Library",793,26,122,38,this::backToBooks);
        if(!(pc instanceof Provider))button("Book tools",514,26,130,38,this::tools);
        cover(b,54,124,284);
        text(b.author,17,GOLD,385,100,521,33);
        title(b.title,32,384,137,520,82).setMaxLines(2);
        chapter=text("",17,SAGE,385,230,520,36);
        place(new View(this),385,283,520,5).setBackground(tile(0xff43635c,2,0));
        fill=place(new View(this),385,283,1,5);fill.setBackground(tile(GOLD,2,0));
        elapsed=text("",14,CREAM,385,294,116,30);
        eta=text("",13,SAGE,490,294,310,30);eta.setGravity(Gravity.CENTER);
        end=text(clock(b.duration),14,CREAM,800,294,105,30);end.setGravity(Gravity.CENTER_VERTICAL|Gravity.RIGHT);
        button("Prev",385,340,83,52,()->player.chapter(-1));
        button("−15 s",480,340,83,52,()->player.skip(-15000));
        play=button("Play",575,340,140,52,()->player.toggle());
        button("+15 s",727,340,83,52,()->player.skip(15000));
        button("Next",822,340,83,52,()->player.chapter(1));
        speed=button("",385,408,123,42,()->player.rate());
        sleep=button("Sleep timer",520,408,157,42,this::timer);
        TextView mix=button("Ambience",689,408,115,42,()->{});
        TextView eqButton=button("Voice",816,408,89,42,()->{});
        button("Bedtime",656,26,125,38,()->{
            if(sleepAt==0)sleepAt=SystemClock.elapsedRealtime()+1800000;
            night=true;dark(true);update();
        });
        status=text("Opening audio…",14,GOLD,55,463,850,49);status.setMaxLines(2);
        play.requestFocus();
        player=new Player(this,b,pc);
        curtain=place(new View(this),0,0,960,540);curtain.setBackgroundColor(Color.BLACK);
        curtain.setOnClickListener(v->dark(false));dark(false);
        String setting="ambience-"+b.id;
        Runnable change=()->{
            player.ambience.choose(prefs.getInt(setting,0));
            mix.setText(player.ambience.scene==0?"Ambience":Ambience.NAMES[player.ambience.scene]);
            update();
        };
        mix.setOnClickListener(v->{prefs.edit().putInt(setting,(player.ambience.scene+1)%Ambience.NAMES.length).apply();change.run();});
        eqButton.setOnClickListener(v->{boolean enabled=player.voice(!eqButton.isSelected());eqButton.setSelected(enabled);eqButton.setText(enabled?"Voice ✓":"Voice");});
        if(prefs.getInt(setting,0)!=0)change.run();
        player.start();
    }
    private void tools(){
        Book b=selected;
        if(b==null)return;
        player.pause();
        long at=player.position();
        List<String> items=new ArrayList<>(Arrays.asList("Continue on PC","Bookmark with note","Rating  ·  "+b.rating+"/6"));
        for(int i=0;i<b.marks.length();i++){
            JSONObject m=b.marks.optJSONObject(i);
            items.add(clock(m.optLong("at"))+"   "+m.optString("chapter")+"   "+m.optString("note"));
        }
        new android.app.AlertDialog.Builder(this).setTitle(b.title).setItems(items.toArray(new String[0]),(dialog,index)->{
            if(selected!=b)return;
            if(index==0)change(b,"resume",at,"",0);
            else if(index==1){
                EditText note=new EditText(this);note.setHint("Optional note");
                note.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(500)});
                new android.app.AlertDialog.Builder(this).setTitle("Bookmark at "+clock(at)).setView(note)
                    .setNegativeButton("Cancel",null).setPositiveButton("Save",(d,i)->change(b,"mark",at,note.getText().toString(),0)).show();
            }else if(index==2)new android.app.AlertDialog.Builder(this).setTitle("Rate this book")
                .setItems(new String[]{"Clear","1 star","2 stars","3 stars","4 stars","5 stars","6 stars"},(d,r)->change(b,"rate",at,"",r)).show();
            else player.seek(b.marks.optJSONObject(index-3).optLong("at"));
        }).show();
    }
    void change(Book b,String action,long at,String note,int rating){
        if(pc instanceof Provider||pc==null||selected!=b)return;
        Connect client=pc;
        jobs.execute(()->{
            try{
                JSONObject obj=new JSONObject().put("action",action).put("at",at).put("note",note).put("rating",rating);
                if(action.equals("listen"))obj.put("seconds",at/1000.);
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
        sleepAt=minutes==0?0:SystemClock.elapsedRealtime()+minutes*60000L;
        if(minutes==0)night=false;
        update();
    }
    void update(){
        if(player==null)return;
        long pos=player.position();Book b=selected;
        player.volume(night&&sleepAt>0?Math.max(0,Math.min(1,(sleepAt-SystemClock.elapsedRealtime())/60000f)):1);
        int i=Book.at(b.chapters,pos);
        chapter.setText(b.names[i]);elapsed.setText(clock(pos));
        long remaining=(i+1<b.chapters.length?b.chapters[i+1]:b.duration)-pos;
        eta.setText(clock(Math.round(remaining/(double)player.speed))+" left in chapter");
        ViewGroup.LayoutParams p=fill.getLayoutParams();
        p.width=px(520f*pos/b.duration);fill.setLayoutParams(p);
        speed.setText("Speed  "+player.speed+"×");
        play.setText(player.wantsPlay?"Pause":"Play");
        stage.setKeepScreenOn(player.wantsPlay);
        sleep.setText(sleepAt==0?"Sleep timer":"Sleep  "+clock(sleepAt-SystemClock.elapsedRealtime()));
    }
    private final Runnable tick=new Runnable(){
        public void run(){
            if(!foreground)return;
            if(player!=null){
                if(sleepAt!=0&&sleepAt<=SystemClock.elapsedRealtime()){night=false;sleepAt=0;player.pause();dark(false);}
                player.tick();update();
            }
            if((screen==Screen.PLAYER||screen==Screen.SHELF)&&SystemClock.elapsedRealtime()-lastCheck>3000)check();
            ui.postDelayed(this,500);
        }
    };
    void message(String s){status.setText(s);}
    void sync(long pos,boolean done){
        Book b=selected;Connect client=pc;
        if(b==null||b.stale||client==null)return;
        jobs.execute(()->{
            try{
                client.save(b,pos,done);
                ui.post(()->{if(selected==b&&!b.stale)message(done?"Book completed":(client instanceof Provider?"Saved on device":"Saved on PC")+"  ·  "+clock(pos));});
            }catch(Exception e){
                ui.post(()->{
                    if(selected!=b)return;
                    if(e instanceof Connect.Failure&&((Connect.Failure)e).status==401){unavailable(e);return;}
                    if(b.stale){player.pause();message("Your place changed on the PC. Return to Library to refresh.");}
                    else message("Could not save. Check the connection to your PC.");
                });
            }
        });
    }
    private void closeBook(boolean save){
        if(player==null)return;
        if(save)player.pause();
        player.close();player=null;selected=null;sleepAt=0;stage.setKeepScreenOn(false);
        if(dawn!=null)dawn.cancel();curtain=null;night=false;
    }
    private void backToBooks(){closeBook(true);load();}
    @Override public void onBackPressed(){
        if(screen==Screen.PLAYER)backToBooks();
        else if(screen==Screen.CODE)address();
        else if(screen==Screen.SHELF&&filtered){filtered=false;page=0;shelf(0);}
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

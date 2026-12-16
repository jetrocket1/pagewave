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
    private final Set<String> checkedCovers=new HashSet<>();
    private long coverCheckAt;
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
        if(selected!=b&&featured!=b)return;
        if(featured==b&&!room().equals("day")&&!room().equals("cover"))return;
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
    private enum Screen { ADDRESS, CODE, WAIT, PROFILES, SHELF, PLAYER }
    private Screen screen;
    private static final int CREAM=0xfffff7e7, GOLD=0xffffc778, SAGE=0xffb3d1c7, INK=0xff102827;
    private static final int[] SPINES={0xff865038,0xff336479,0xff6b526a,0xff367163,0xff8c642f};
    private int PAGE=10,width=960,height=540;
    private Offline offline;
    private Connect online;
    private volatile boolean cancelled;
    private boolean downloading,service;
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
        ui.removeCallbacks(tick);ui.post(tick);
        if(screen==Screen.SHELF)load();
        else if(screen==Screen.PLAYER)check();
    }
    @Override protected void onPause(){
        if(reader!=null)reader.flush();
        foreground=false;
        if(!service){
            ui.removeCallbacks(tick);
            if(player!=null)player.pause();
        }
        super.onPause();
    }
    @Override protected void onDestroy(){
        generation++;
        cancelled=true;closeBook(true);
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
        b.setBackground(tile(0xff214744,9,0));
        b.setOnFocusChangeListener((v,on) -> {
            b.setTextColor(on?INK:CREAM);
            b.setBackground(tile(on?GOLD:0xff214744,9,0));
        });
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
            place(new ImageView(this),18,15,36,36).setImageResource(R.drawable.icon);
            if(s==Screen.SHELF&&pc!=offline)welcomeButton(60,10,125,46);
            else title("Pagewave",24,61,11,135,42);
            if(!listenerButton(s))text(label,11,GOLD,195,14,176,38).setGravity(Gravity.RIGHT|Gravity.CENTER_VERTICAL);
            return;
        }
        ImageView mark=place(new ImageView(this),44,24,42,42);
        mark.setImageResource(R.drawable.icon);
        if(s==Screen.SHELF&&pc!=offline)welcomeButton(92,23,135,42);
        else title("Pagewave",26,94,23,135,42);
        if(!listenerButton(s)&&s!=Screen.SHELF)text(label,12,GOLD,236,27,s==Screen.PLAYER?134:240,38).setLetterSpacing(.13f);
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
        ScrollView scroll=new ScrollView(this);scroll.addView(form);
        new android.app.AlertDialog.Builder(this).setTitle("Personalise Pagewave").setView(scroll)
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
            if(!phone)label.setOnFocusChangeListener((v,on)->{
                arrow.setTextColor(on?INK:SAGE);((TextView)v).setTextColor(on?INK:CREAM);
                v.setBackground(tile(on?GOLD:0xff214744,10,0));
            });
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
            states.addState(new int[]{android.R.attr.state_focused},tile(0xff204842,16,GOLD));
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
    private void address(){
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
            button("Jellyfin",20,624,87,50,()->login(true));
            button("Audiobookshelf",114,624,137,50,()->login(false));
            button("Downloads",258,624,111,50,this::downloads);
            displayEntry();return;
        }
        button("Downloads",446,26,140,38,this::downloads);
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
        if(!jelly){
            TextView syncInfo=new TextView(this);
            syncInfo.setText("Listening positions and finished books sync with this account. If both positions changed, you can choose which to keep.");
            form.addView(syncInfo);
        }
        ScrollView scroll=new ScrollView(this);scroll.addView(form);
        new android.app.AlertDialog.Builder(this).setTitle(jelly?"Jellyfin":"Audiobookshelf")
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
        title("Connecting to your library…",34,62,192,815,66);
        text(pc instanceof Provider?pc.base:host,18,SAGE,64,261,815,42);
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
                if(client instanceof Provider&&!((Provider)client).jelly){
                    Provider server=(Provider)client;
                    for(Book copy:offline.books()){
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
                int conflicts=client!=offline&&(phone||client instanceof Provider)?offline.reconcile(client,next):0;
                ui.post(()->{
                    if(g!=generation)return;
                    long now=SystemClock.elapsedRealtime();
                    if(now>=coverCheckAt){checkedCovers.clear();coverCheckAt=now+300000;}
                    books=next;lastCheck=SystemClock.elapsedRealtime();shelf(0);
                    if(client instanceof Provider&&!((Provider)client).choices.isEmpty()){
                        review((Provider)client,((Provider)client).choices.values().iterator().next());return;
                    }
                    if(conflicts>0)Toast.makeText(this,"Some offline progress could not sync. Both positions have been kept.",Toast.LENGTH_LONG).show();
                });
            }catch(Exception e){ui.post(()->{if(g==generation)unavailable(e);});}
        });
    }
    private void forget(){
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
        if(cached!=null){
            art.setImageBitmap(cached);art.setVisibility(View.VISIBLE);
            if(pc==offline||checkedCovers.contains(b.id))return;
        }
        int g=generation;Connect c=pc;
        covers.execute(()->{
            try{
                byte[] bytes=null;
                Bitmap decoded=null;
                try{bytes=c.cover(b);decoded=decodeCover(bytes);}catch(java.io.IOException ignored){}
                final boolean onlineImage=decoded!=null&&c!=offline;
                if(onlineImage){
                    try{offline.refreshCover(b,bytes);}catch(java.io.IOException ignored){}
                }else if(decoded==null&&cached==null&&c!=offline&&offline.has(b.id)){
                    decoded=decodeCover(offline.cover(b));
                }
                final Bitmap bitmap=decoded;
                if(bitmap!=null)ui.post(()->{
                    if(g!=generation)return;
                    if(onlineImage)checkedCovers.add(b.id);
                    cache.put(b.id,bitmap);art.setImageBitmap(bitmap);art.setVisibility(View.VISIBLE);
                    if(b==selected||b==featured)cinema(b,bitmap);
                });
            }catch(Exception ignored){} // Keep the typeset cover.
        });
    }
    private static Bitmap decodeCover(byte[] bytes){
        BitmapFactory.Options opts=new BitmapFactory.Options();
        opts.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
        if(opts.outWidth<=0||opts.outHeight<=0||(long)opts.outWidth*opts.outHeight>50000000L)return null;
        opts.inJustDecodeBounds=false;opts.inSampleSize=1;
        while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>800)opts.inSampleSize*=2;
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
        new android.app.AlertDialog.Builder(this).setTitle(remove?"Remove download?":"Save for offline listening?")
            .setMessage(remove?"Free "+space(offline.size(b))+". This removes this phone’s copy and any unsynced position. The original stays in your library."
                :"Keep Pagewave open until the download finishes. This uses your data connection and phone storage.")
            .setNegativeButton("Cancel",null).setPositiveButton(remove?"Remove":"Download",(d,i)->{
                if(b!=selected)return;
                closeBook(false);Connect client=pc;
                begin(Screen.WAIT,"DOWNLOADS");
                title(b.title,26,20,148,350,90).setMaxLines(2);
                TextView progress=text(remove?"Removing…":"Starting download…",16,SAGE,20,250,350,60);
                cancelled=false;downloading=true;
                if(!remove)button("Cancel",20,342,160,50,()->{cancelled=true;progress.setText("Cancelling…");});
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
        new android.app.AlertDialog.Builder(this).setTitle("How much time do you have?").setItems(slots,(d,i)->{
            Book pick=Connect.fit(books,new int[]{10,15,30,45,60}[i],this::preferredSpeed);
            if(pick==null){Toast.makeText(this,"No known chapter or book fits. Try a longer slot.",Toast.LENGTH_LONG).show();return;}
            new android.app.AlertDialog.Builder(this).setTitle(pick.title)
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
        android.app.AlertDialog.Builder view=new android.app.AlertDialog.Builder(this)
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
                new android.app.AlertDialog.Builder(this).setTitle("Year or month").setItems(dates,(a,v)->wrapped(dates[v])).show();
            })
            .setPositiveButton("Journal",(d,i)->new android.app.AlertDialog.Builder(this).setTitle("Journal · "+period)
                .setMessage(report.timeline()).setPositiveButton("Back",(a,v)->wrapped(period)).show());
        if(phone&&report.days>0)view.setNegativeButton("Share totals",(d,i)->{
            android.content.Intent send=new android.content.Intent(android.content.Intent.ACTION_SEND).setType("text/plain")
                .putExtra(android.content.Intent.EXTRA_TEXT,"My Pagewave Wrapped · "+period+"\n"+Connect.Wrapped.time(report.total)+" listened · "+report.finished+" finished · "+report.days+" listening day"+(report.days==1?"":"s"));
            startActivity(android.content.Intent.createChooser(send,"Share listening totals"));
        });
        view.show();
    }
    private void passport(){
        new android.app.AlertDialog.Builder(this).setTitle("Reading personalities")
            .setNeutralButton("Wrapped",(d,i)->wrapped(String.valueOf(Calendar.getInstance().get(Calendar.YEAR))))
            .setMessage(Connect.awards(books,history().getAll())+"\n\nOn this device"+(insights()?"":" · tracking off"))
            .setPositiveButton("Close",null).show();
    }
    void finished(Book b){
        if(selected!=b||pc==null||!insights())return;
        String date=new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.ROOT).format(new Date());
        String key="finish:"+date.substring(0,4)+":"+b.id;
        SharedPreferences log=history();
        if(!log.contains(key))log.edit().putString(key,date).apply();
        if(!foreground||night||!hasWindowFocus()||"Minimal".equals(tone()))return;
        ambient(false);
        Book next=Connect.nextVolume(books,b);
        boolean direct=pc instanceof Provider;
        int previous=direct?log.getInt("stars:"+b.id,0):b.rating;
        android.app.AlertDialog.Builder dialog=new android.app.AlertDialog.Builder(this)
            .setTitle("Book finished · "+b.title)
            .setMessage(next==null?"Another story in your passport.":"Next in the series · "+next.title)
            .setNegativeButton("Close",null)
            .setNeutralButton(previous==0?"Rate book":previous+" / 6 stars",(d,w)->{
                if(selected!=b)return;
                new android.app.AlertDialog.Builder(this).setTitle(direct?"Your rating on this device":"Your Pagewave rating")
                    .setItems(new String[]{"Clear","1 star","2 stars","3 stars","4 stars","5 stars","6 stars"},(a,r)->{
                        if(selected!=b)return;
                        if(direct){log.edit().putInt("stars:"+b.id,r).apply();message("Rating saved on this device");}
                        else change(b,"rate",0,"",r);
                    }).show();
            });
        if(next!=null)dialog.setPositiveButton("Up next",(d,w)->{if(selected==b){closeBook(false);choose(next);}});
        dialog.show();
    }
    private void home(){
        Book b=featured=Connect.lead(books);
        cinema(b,cache.get(b.id));
        int x=phone?24:422,wide=phone?342:478;
        String headline=hello();
        String note=Connect.prompt(tone(),b,System.currentTimeMillis());
        if(phone){
            title(headline,25,x,73,wide,42);
            cover(b,80,128,230);
            title(b.title,24,x,371,wide,62).setMaxLines(2);
            text(b.author,15,SAGE,x,434,wide,25);
        }else{
            cover(b,60,109,311);
            title(headline,24,x,91,wide,42).setTextColor(GOLD);
            text(note,15,SAGE,x,135,wide,28);
            title(b.title,35,x,175,wide,94).setMaxLines(2);
            text(b.author,18,CREAM,x,272,wide,34);
        }
        int track=phone?476:328;
        int progress=(int)Math.min(100,b.pos*100/b.duration);
        place(new View(this),x,track,wide,4).setBackground(tile(0x55ffffff,2,0));
        if(progress>0)place(new View(this),x,track,Math.max(2,wide*progress/100),4).setBackground(tile(GOLD,2,0));
        String time=b.done?"Finished":b.pos>0?progress+"%   ·   "+clock(b.duration-b.pos)+" left":clock(b.duration);
        text(time,14,GOLD,x,track+10,phone?138:wide,28);
        int y=phone?532:385;
        TextView resume=button(Connect.offer(b,System.currentTimeMillis())?"Continue here":b.done?"Listen again":b.pos>0?"Continue listening":"Start listening",x,y,phone?207:230,54,()->choose(b));
        button("Library  ·  "+books.size(),x+(phone?218:247),y,phone?124:180,54,this::browse);
        button("Find a listen",phone?24:351,phone?595:468,phone?153:152,44,this::suggestions);
        button("My passport",phone?188:521,phone?595:468,phone?178:185,44,this::passport);
        if(phone)text(note,12,SAGE,164,484,202,41).setMaxLines(2);
        button("Refresh",phone?24:58,phone?646:468,phone?102:120,44,()->{coverCheckAt=0;load();});
        if(phone||pc instanceof Provider)button("Downloads",phone?135:193,phone?646:468,phone?119:137,44,this::downloads);
        button("Disconnect",phone?262:754,phone?646:468,phone?104:145,44,this::disconnect);
        resume.requestFocus();
    }
    private TextView saverClock,saverProgress;
    private FrameLayout saver;
    private void ambient(boolean show){
        if(saver!=null){stage.removeView(saver);saver=null;}
        if(!show||player==null)return;
        saver=place(new FrameLayout(this),0,0,width,height);
        saver.setBackgroundColor(0xed081819);saver.setOnClickListener(v->ambient(false));
        ImageView image=new ImageView(this);image.setImageBitmap(cache.get(selected.id));
        saver.addView(image,box(76,128,258,258));
        saverClock=overlay("",46,392,128,450,75);
        overlay(selected.title,25,392,215,450,80).setMaxLines(2);
        saverProgress=overlay("",17,392,307,468,52);
        updateSaver();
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
    private void updateSaver(){
        if(saver==null||player==null)return;
        long now=System.currentTimeMillis(),pos=player.position();
        showText(saverClock,android.text.format.DateFormat.getTimeFormat(this).format(new Date(now)));
        showText(saverProgress,(pos*100/selected.duration)+"%   ·   "+clock(selected.duration-pos)+" remaining");
        for(int i=0;i<saver.getChildCount();i++){
            View child=saver.getChildAt(i);
            child.setTranslationX(px((now/60000%5)*9));child.setTranslationY(px((now/60000%4)*7));
        }
    }
    private void shelf(int focus){
        begin(Screen.SHELF,pc==offline?"DOWNLOADS":hello());
        if(landing&&pc!=offline&&!books.isEmpty()){home();return;}
        if(pc!=offline)button("Home",phone?140:506,phone?632:482,phone?73:112,phone?49:32,this::showHome);
        List<Book> view=new ArrayList<>();
        for(Book b:books)if(!filtered||(!b.done&&b.pos>0))view.add(b);
        for(int i=0;i<view.size();i++)if(view.get(i).id.equals(returnBook)){page=i/PAGE;focus=i%PAGE;}
        returnBook=null;
        int last=Math.max(0,(view.size()-1)/PAGE);
        page=Math.min(page,last);
        TextView filter=button(filtered?"All books":"In progress",phone?20:533,phone?73:26,phone?119:134,phone?48:38,()->{filtered=!filtered;page=0;shelf(0);});
        button("Refresh",phone?148:680,phone?73:26,phone?104:98,phone?48:38,()->{coverCheckAt=0;load();});
        button(pc==offline?"Go back":"Disconnect",phone?261:791,phone?73:26,phone?108:124,phone?48:38,this::disconnect);
        if(phone&&pc!=offline)button("Downloads",20,632,116,49,this::downloads);
        if(!phone&&pc instanceof Provider)button("Downloads",383,26,137,38,this::downloads);
        if(view.isEmpty()){
            if(phone){
                title(filtered?"No books in progress":pc==offline?"No downloads yet":"No books to display",27,20,205,350,60);
                text(filtered?"Tap All books to see your whole shelf.":pc==offline?"Open a book in your library and tap Download.":"Check your library and try refreshing.",16,SAGE,20,270,350,73).setMaxLines(3);
                return;
            }
            title(filtered?"No books in progress":"No books to display",32,55,187,850,60);
            text(filtered?"Choose All books to see your whole shelf.":"Check the shared shelf on your PC.",18,SAGE,56,252,820,44);
            filter.requestFocus();return;
        }
        int count=Math.min(PAGE,view.size()-page*PAGE);
        for(int i=0;i<count;i++){
            int x=phone?26+(i%2)*184:54+(i%5)*178,y=phone?151+(i/2)*228:87+(i/5)*199;
            Book b=view.get(page*PAGE+i);
            cover(b,x,y,138);
            text(b.title,15,CREAM,x,y+145,157,20).setTypeface(Typeface.DEFAULT_BOLD);
            String detail=b.done?"Finished":b.pos>0?(100*b.pos/b.duration)+"%  ·  "+clock(b.duration-b.pos)+" left":b.author;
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
                long bytes=0;for(Book book:books)bytes+=offline.size(book);
                text(space(bytes),15,SAGE,20,632,116,49);
            }
            text((page+1)+" / "+(last+1),13,SAGE,155,pc==offline?632:594,76,35).setGravity(Gravity.CENTER);
            if(page>0)button("Prev",219,632,72,49,()->{page--;shelf(0);});
            if(page<last)button("Next",298,632,72,49,()->{page++;shelf(0);});
            return;
        }
        text(view.size()+(view.size()==1?" book":" books")+"   ·   Page "+(page+1)+" of "+(last+1),13,SAGE,54,482,210,32);
        if(pc!=offline&&!pc.listeners.containsKey(pc.listener))text(hello(),14,GOLD,270,482,220,32);
        if(page>0)button("Previous",657,482,120,32,()->{page--;shelf(0);});
        if(page<last)button("Next page",789,482,120,32,()->{page++;shelf(0);});
    }
    static String clock(long ms){
        long t=Math.max(0,ms)/1000;
        return (t>=3600?t/3600+":":"")+String.format(Locale.ROOT,"%02d:%02d",t/60%60,t%60);
    }
    private void review(Provider client,Provider.Difference diff){
        int g=generation;
        new android.app.AlertDialog.Builder(this).setTitle("Choose your place")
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
    private void choose(Book b){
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
        new android.app.AlertDialog.Builder(this).setTitle(b.title)
            .setItems(new String[]{"Listen","Read","Read and listen"},(d,i)->{
                openBook(b,i==1);
                if(i>0)readBook(b,i==2);
            }).setOnCancelListener(d->shelf(0)).show();
    }
    private void openBook(Book b){openBook(b,false);}
    private void openBook(Book b,boolean silent){
        begin(Screen.PLAYER,b.source.optBoolean("hasEpub")?"AUDIO + EPUB":"NOW LISTENING");
        heardHere=0;selected=b;returnBook=b.id;
        cinema(b,cache.get(b.id));
        TextView mix,eqButton;
        Runnable bedtime=()->{
            if(sleepAt==0)sleepAt=SystemClock.elapsedRealtime()+(insights()?history().getInt("timer",30):30)*60000L;
            night=true;dark(true);update();
        };
        if(phone){
            cover(b,92,69,206);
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
            button("Prev",20,470,57,54,()->player.chapter(-1));
            button("−15 s",82,470,61,54,()->player.skip(-15000));
            play=button("Play",149,470,92,54,()->player.toggle());
            play.setBackground(tile(GOLD,14,0));play.setTextColor(INK);
            button("+15 s",247,470,61,54,()->player.skip(15000));
            button("Next",313,470,57,54,()->player.chapter(1));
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
            button("Clock",381,26,118,38,()->ambient(true));
            button("Library",793,26,122,38,this::backToBooks);
            if(pc==offline||pc instanceof Provider)
                button(pc==offline?"Remove":offline.has(b.id)?"Downloads":"Download",514,26,130,38,()->transfer(b));
            else button("Book tools",514,26,130,38,this::tools);
            cover(b,54,124,284);
            if(b.source.optBoolean("hasEpub"))button("Read EPUB",54,414,284,41,()->readBook(b));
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
            mix=button("Ambience",689,408,115,42,()->{});
            eqButton=button("Voice",816,408,89,42,()->{});
            button("Bedtime",656,26,125,38,bedtime);
            status=text("Opening audio…",14,GOLD,55,463,850,49);status.setMaxLines(2);
        }
        play.requestFocus();
        player=new Player(this,b,pc);
        curtain=place(new View(this),0,0,width,height);curtain.setBackgroundColor(Color.BLACK);
        curtain.setOnClickListener(v->dark(false));dark(false);
        String setting="ambience-"+b.id;
        String series=b.source.optString("series","");
        String seriesKey="seriesSound"+pc.personalKey()+":"+series;
        Runnable change=()->{
            player.ambience.choose(prefs.getInt(setting,series.isEmpty()?0:prefs.getInt(seriesKey,0)));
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
        boolean owner=pc.owner();
        if(!owner)items.remove(0);
        new android.app.AlertDialog.Builder(this).setTitle(b.title).setItems(items.toArray(new String[0]),(dialog,index)->{
            if(!owner)index++;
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
        if(player==null)return;
        long pos=player.position();Book b=selected;
        player.volume(night&&sleepAt>0?Math.max(0,Math.min(1,(sleepAt-SystemClock.elapsedRealtime())/60000f)):1);
        int i=Book.at(b.chapters,pos);
        showText(chapter,b.names[i]);showText(elapsed,clock(pos));
        long remaining=(i+1<b.chapters.length?b.chapters[i+1]:b.duration)-pos;
        showText(eta,clock(Math.round(remaining/(double)player.speed))+" left in chapter");
        ViewGroup.LayoutParams p=fill.getLayoutParams();
        int width=px((phone?350f:520f)*pos/b.duration);
        if(p.width!=width){p.width=width;fill.setLayoutParams(p);}
        showText(speed,"Speed  "+player.speed+"×");
        showText(play,player.wantsPlay?"Pause":"Play");
        stage.setKeepScreenOn(!phone&&player.wantsPlay);
        showText(sleep,sleepAt==0?"Sleep timer":"Sleep  "+clock(sleepAt-SystemClock.elapsedRealtime()));
    }
    private final Runnable tick=new Runnable(){
        public void run(){
            if(!foreground&&!service)return;
            if(player!=null){
                if(sleepAt!=0&&sleepAt<=SystemClock.elapsedRealtime()){night=false;sleepAt=0;player.pause();dark(false);}
                player.tick();update();if(reader!=null&&foreground)reader.tick();if(saver!=null)updateSaver();
            }
            if((screen==Screen.PLAYER||screen==Screen.SHELF)&&SystemClock.elapsedRealtime()-lastCheck>3000)check();
            ui.postDelayed(this,player==null?2000:500);
        }
    };
    void message(String s){status.setText(s);}
    void sync(long pos,boolean done){
        Book b=selected;Connect client=pc;
        if(b==null||b.stale||client==null)return;
        jobs.execute(()->{
            try{
                client.save(b,pos,done);
                String where=client instanceof Provider&&!((Provider)client).jelly?"Synced to Audiobookshelf":client instanceof Provider||client==offline?"Saved on device":"Saved on PC";
                ui.post(()->{if(selected==b&&!b.stale)message(done?"Book completed":where+"  ·  "+clock(pos));});
            }catch(Exception e){
                ui.post(()->{
                    if(selected!=b)return;
                    if(e instanceof Connect.Failure&&((Connect.Failure)e).status==401){unavailable(e);return;}
                    if(b.stale){player.pause();message("Two positions saved. Return to Library to choose.");}
                    else if(client instanceof Provider&&!((Provider)client).jelly)message("Saved here. Refresh Library to retry sync.");
                    else message(client==offline?"Could not save. Check device storage.":"Could not save. Check the connection.");
                });
            }
        });
    }
    private void closeBook(boolean save){
        if(player==null)return;
        if(reader!=null){reader.dismiss();reader=null;}
        if(save)player.pause();
        ambient(false);
        player.close();player=null;selected=null;sleepAt=0;stage.setKeepScreenOn(false);
        if(service){stopService(new android.content.Intent(this,PlaybackService.class));service=false;}
        if(dawn!=null)dawn.cancel();curtain=null;night=false;
    }
    private void backToBooks(){landing=false;closeBook(true);load();}
    @Override public void onBackPressed(){
        if(saver!=null){ambient(false);return;}
        if(downloading){cancelled=true;return;}
        if(screen==Screen.PLAYER)backToBooks();
        else if(screen==Screen.PROFILES&&!pc.listener.isEmpty())shelf(0);
        else if(screen==Screen.CODE)address();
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

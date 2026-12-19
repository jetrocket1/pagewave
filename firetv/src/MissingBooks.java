package app.pagewave.tv;

import android.app.Activity;
import android.content.*;
import android.graphics.Typeface;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.text.SpannableStringBuilder;
import android.text.style.StyleSpan;
import android.text.style.RelativeSizeSpan;
import android.graphics.drawable.*;
import android.os.*;
import android.util.TypedValue;
import android.view.*;
import android.view.inputmethod.*;
import android.widget.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;
import static app.pagewave.tv.TVArt.*;

// Native, scrollable screens shared by phone and TV. The Pi is the only
// authority for what is visible, searchable, controllable or importable.
final class MissingBooks {
    final LinearLayout root;
    private final Activity context;
    private final Provider server;
    private final SharedPreferences prefs;
    private final boolean phone;
    private final float scale;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final ExecutorService jobs=Executors.newSingleThreadExecutor();
    private final ExecutorService images=Executors.newSingleThreadExecutor();
    private final Runnable exit;
    private final int panel;
    private LinearLayout list;
    private ScrollView scroll;
    private Runnable previous;
    private volatile int epoch;
    private volatile boolean closed;
    boolean visible=true;
    private String tab="missing",query="",notice="",consent,restore="";
    private JSONObject gaps,activity,catalogue;
    private boolean stale;
    private static final String UNKNOWN="The server may have received the request. Check Activity before trying again.";

    MissingBooks(Activity context,Provider server,SharedPreferences prefs,boolean phone,float scale,Runnable exit){
        this.context=context;this.server=server;this.prefs=prefs;this.phone=phone;this.scale=scale;this.exit=exit;
        panel=phone?0xff214744:PANEL;
        root=box(false);
        root.setPadding(px(phone?20:48),px(phone?14:22),px(phone?20:48),px(phone?14:22));
        root.setBackgroundColor(phone?0xff0b2425:BASE);
    }
    void close(){
        closed=true;epoch++;ui.removeCallbacksAndMessages(null);jobs.shutdownNow();images.shutdownNow();
    }
    void back(){if(!closed)previous.run();}
    private int px(int value){return Math.round(value*scale);}
    private LinearLayout box(boolean horizontal){
        LinearLayout l=new LinearLayout(context);
        l.setOrientation(horizontal?LinearLayout.HORIZONTAL:LinearLayout.VERTICAL);
        if(horizontal)l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }
    private void add(LinearLayout parent,View child,int gap,boolean flex){
        boolean horizontal=parent.getOrientation()==LinearLayout.HORIZONTAL;
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(horizontal?(flex?0:-2):-1,!horizontal&&flex?0:-2,flex?1:0);
        if(horizontal)p.leftMargin=px(gap);else p.topMargin=px(gap);
        parent.addView(child,p);
    }
    private TextView label(String text,int size,int color){
        TextView v=new TextView(context);v.setText(text);v.setTextColor(color);
        v.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(size));
        if(size>=22)v.setTypeface(Typeface.SERIF);
        return v;
    }
    private GradientDrawable tile(int color){
        GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(px(10));return d;
    }
    private TextView button(LinearLayout parent,String text,boolean flex,Runnable click){
        TextView v=label(text,phone?15:16,TEXT);
        v.setGravity(Gravity.CENTER);v.setTypeface(Typeface.DEFAULT_BOLD);
        v.setMinHeight(px(phone?48:42));int pad=px(phone?7:17);
        v.setPadding(pad,px(6),pad,px(6));
        StateListDrawable bg=new StateListDrawable();
        bg.addState(new int[]{android.R.attr.state_pressed},tile(0xff926532));
        bg.addState(new int[]{android.R.attr.state_focused},tile(GOLD));
        bg.addState(new int[]{android.R.attr.state_selected},tile(phone?0xff365951:0xff473923));
        bg.addState(new int[]{},tile(panel));v.setBackground(bg);
        v.setFocusable(true);v.setFocusableInTouchMode(!phone);
        v.setOnFocusChangeListener((b,on)->v.setTextColor(on?INK:v.isSelected()?GOLD:TEXT));
        int key=epoch;
        v.setOnClickListener(b->{if(current(key))click.run();});
        add(parent,v,parent.getChildCount()==0?0:8,flex);
        return v;
    }
    private boolean current(int key){return !closed&&key==epoch;}
    private LinearLayout header(String title,Runnable back){
        approvalButton=null;selectedSources.clear();previous=back;epoch++;ui.removeCallbacksAndMessages(null);
        View focus=root.findFocus();
        if(focus instanceof EditText)((InputMethodManager)context.getSystemService(Context.INPUT_METHOD_SERVICE))
            .hideSoftInputFromWindow(root.getWindowToken(),0);
        root.removeAllViews();
        LinearLayout row=box(true);add(root,row,0,false);
        TextView prev=button(row,"‹  Back",false,this::back);prev.setTag("return");
        TextView name=label(title,phone?25:30,TEXT);add(row,name,14,true);
        if(!phone)prev.requestFocus();
        return row;
    }
    private void content(){
        scroll=new ScrollView(context);scroll.setFillViewport(true);
        list=box(false);list.setPadding(0,0,0,px(20));scroll.addView(list);
        add(root,scroll,10,true);
    }
    private void note(String text){
        if(!text.isEmpty())add(list,label(text,16,MUTED),9,false);
    }
    private void heading(String text){add(list,label(text,phone?22:23,GOLD),16,false);}
    private void detail(String title,String info){
        TextView name=label(title,18,TEXT);name.setTypeface(Typeface.DEFAULT_BOLD);add(list,name,13,false);
        if(!info.isEmpty())add(list,label(info,16,MUTED),3,false);
    }
    private TextView row(String title,String info,String action,Runnable click){
        if(click==null){detail(title,info);return null;}
        TextView v=button(list,title+(info.isEmpty()?"":"\n"+info)+"\n"+action+"  ›",false,click);
        v.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);
        v.setPadding(px(16),px(11),px(16),px(11));
        v.setTypeface(Typeface.DEFAULT);
        v.setLineSpacing(px(2),1);return v;
    }
    private static String join(String... fields){
        StringBuilder s=new StringBuilder();
        for(String f:fields)if(!f.isEmpty()&&!f.equals("null")){
            if(s.length()>0)s.append("  ·  ");s.append(f);
        }
        return s.toString();
    }
    private static String size(JSONObject b){
        long bytes=b.optLong("size");
        return bytes>0?Math.round(bytes/1048576.0)+" MiB":"";
    }
    private static String info(JSONObject b){
        String narrator=b.isNull("narrator")?"":b.optString("narrator","");
        int min=b.optInt("minutes");
        return join(b.optString("author",""),narrator.isEmpty()?"":"Read by "+narrator,
            b.optString("lang",""),b.optString("date",""),min>0?min/60+"h "+min%60+"m":"");
    }
    void open(boolean find){open(find,false);}
    void open(boolean find,boolean diagnostics){
        Runnable start=diagnostics?()->health(exit):find?this::restoreSearch:this::refresh;
        consent=prefs.getString("companionConsent","");
        if(consent.equals(server.companionScope())){start.run();return;}
        header(find?"Find a book":"Missing books",exit);content();
        heading("Link Pagewave Companion");
        note("Use your Audiobookshelf sign-in to see missing volumes, find books and series and manage downloads on your Pi.");
        detail("Companion address","http://"+ServerHealth.host(server.base)+":46328");
        note("Only link on a trusted home network. HTTP sends your access token and searches unencrypted. Anyone using this device with your account can approve downloads and imports.");
        button(list,"Go back",false,exit);
        button(list,"Link Companion",false,()->{
            consent=server.companionScope();
            prefs.edit().putString("companionConsent",consent).apply();
            start.run();
        });
    }
    private void unlink(){
        server.searches.pending.clear();server.searches.remember("",null,0);
        prefs.edit().remove("companionConsent").apply();exit.run();
    }

    private interface Call {JSONObject run()throws Exception;}
    private void request(Call call,java.util.function.Consumer<JSONObject> next,java.util.function.Consumer<Exception> error){
        int key=epoch;
        jobs.execute(()->{
            if(!current(key))return;
            try{
                JSONObject value=call.run();
                ui.post(()->{if(current(key))next.accept(value);});
            }catch(Exception e){ui.post(()->{if(current(key))error.accept(e);});}
        });
    }
    private JSONObject ask(JSONObject msg)throws Exception{return server.missing(consent,msg);}
    private JSONObject read(String op)throws Exception{
        JSONObject value=ask(new JSONObject().put("action",op));
        if(!op.equals(value.optString("state"))||value.optJSONArray("rows")==null)throw new java.io.IOException();
        return value;
    }
    private void failed(Exception e){
        int code=e instanceof Connect.Failure?((Connect.Failure)e).status:0;
        header("Missing books",exit);content();
        heading(code==403?"Access unavailable":code==401?"Session expired":"Companion unavailable");
        note(code==403?"Check that this account is enabled for Missing books on your Pi and that Companion is up to date.":
            code==401?"Refresh your library or sign in to Audiobookshelf again.":
            "Check your home network, Companion v7.12.0 or later and the Wizarrd integration.");
        button(list,"Try again",false,this::refresh);
        button(list,"Unlink Companion",false,this::unlink).setTag("unlink");
    }
    private void refresh(){
        header("Missing books",exit);content();note("Checking your library…");
        request(()->new JSONObject().put("gaps",read("gaps")).put("activity",read("activity")),data->{
            gaps=data.optJSONObject("gaps");activity=data.optJSONObject("activity");stale=false;
            shelf();
        },this::failed);
    }
    private void watch(){
        if(!visible){ui.postDelayed(this::watch,5000);return;}
        request(()->read("activity"),data->{
            if(stale||!activity.toString().equals(data.toString())){
                if(BookRequests.rows(activity).size()>BookRequests.rows(data).size()){refresh();return;}
                View current=root.findFocus();
                if(current!=null&&current.getTag() instanceof String)restore=(String)current.getTag();
                int offset=scroll.getScrollY();
                activity=data;stale=false;shelf();
                if(phone){ScrollView updated=scroll;updated.post(()->updated.scrollTo(0,offset));}
            }else ui.postDelayed(this::watch,5000);
        },err->{
            if(err instanceof Connect.Failure&&((Connect.Failure)err).status<500){failed(err);return;}
            if(!stale){stale=true;shelf();}else ui.postDelayed(this::watch,5000);
        });
    }
    private final Set<String> attemptedSeries=new HashSet<>();
    private void discoveries(){
        JSONArray rows=activity.optJSONArray("discoveries");
        if(rows==null||rows.length()==0)return;
        if(!tab.equals("upcoming")){
            button(list,"Discovered series · "+rows.length()+"  ›",false,()->discoveriesList(rows)).setTag("seriesDiscovery");
        }
        for(int i=0;i<rows.length();i++){
            JSONObject item=rows.optJSONObject(i);
            if(item==null||!item.optBoolean("exact")||item.optBoolean("linked"))continue;
            String ticket=item.optString("ticket");
            if(!attemptedSeries.add(ticket))continue;
            request(()->ask(new JSONObject().put("action","seriesAuto").put("ticket",ticket)),reply->{
                if("seriesLinked".equals(reply.optString("state")))refresh();
            },e->{ /* Keep the manual review available. */ });
            break;
        }
    }
    private void discoveriesList(JSONArray rows){
        header("Discovered series",this::shelf);content();
        for(int i=0;i<rows.length();i++){
            JSONObject item=rows.optJSONObject(i);
            if(item==null)continue;
            String status=item.optBoolean("linked")?"In your library":item.optBoolean("exact")?"Edition matched":"Check this match";
            row(item.optString("series")+" · Book "+item.optString("volume"),
                item.optString("title")+" · "+item.optString("author")+" · "+status,
                "View series",()->seriesDetails(item,"seriesView",()->discoveriesList(rows)));
        }
    }
    private void seriesDetails(JSONObject item,String action,Runnable back){
        String name=item.optString("series"),ticket=item.optString("ticket");
        header(name,back);content();
        note(action.equals("seriesView")?"Checking volumes…":"Saving your choice…");
        request(()->ask(new JSONObject().put("action",action).put("ticket",ticket)),reply->{
            String state=reply.optString("state");
            if(state.equals("catalogue")){
                startSeries(new BookRequests.Batch(name,null,reply),back);return;
            }
            if(state.equals("seriesLinked")){seriesDetails(item,"seriesView",this::refresh);return;}
            if(state.equals("seriesMonitored")){
                notice="Monitoring future releases. Downloads still need approval.";tab="missing";refresh();return;
            }
            if(!state.equals("seriesView")){
                problem(state.equals("protected")?"Check the existing series and permissions in Audiobookshelf.":
                    "Refresh Missing books to check the latest series details.",this::refresh);return;
            }
            JSONObject current=reply.optJSONObject("item");
            List<JSONObject> volumes=BookRequests.rows(reply);
            int owned=0,missing=0,upcoming=0;
            for(JSONObject r:volumes){
                switch(r.optString("status")){
                    case "owned":owned++;break;
                    case "missing":missing++;break;
                    case "upcoming":upcoming++;break;
                }
            }
            list.removeAllViews();
            heading(owned+" owned · "+missing+" missing · "+upcoming+" upcoming");
            note(current.optString("title")+" · "+current.optString("author")+" · Book "+current.optString("volume"));
            if(missing>0)button(list,"Search missing books",false,()->seriesDetails(current,"seriesSearch",back));
            if(current.optBoolean("linked")){
                note("Monitoring checks future releases. Downloads stay manual.");
                button(list,"Monitor series",false,()->seriesDetails(current,"seriesMonitor",back));
            }else button(list,"Review match",false,()->{
                header("Review match",()->seriesDetails(current,"seriesView",back));content();
                detail(current.optString("title"),current.optString("author"));
                note("Add "+name+" · Book "+current.optString("volume")+" to this audiobook in Audiobookshelf?");
                button(list,"Save series",false,()->seriesDetails(current,"seriesApply",back));
            });
            for(JSONObject r:volumes){
                String status=r.optString("status");
                detail("Book "+r.optString("volume")+" · "+r.optString("title"),
                    status.equals("listed")?"Already listed":stateName(status)+(status.equals("upcoming")?" · "+r.optString("date"):""));
            }
            button(list,"Back to discoveries",false,back);
        },err->problem("Could not confirm the series status. Refresh Missing books.",this::refresh));
    }
    private void shelf(){
        LinearLayout top=header("Missing books",exit);
        LinearLayout tools=phone?box(true):top;
        if(phone)add(root,tools,9,false);
        button(tools,"Refresh",phone,this::refresh).setTag("refresh");
        TextView find=button(tools,"Find a book",phone,this::restoreSearch);
        find.setTag("find");find.setSelected(true);find.setTextColor(GOLD);
        LinearLayout tabs=box(true);add(root,tabs,10,false);
        TextView active=null;
        for(String key:new String[]{"missing","upcoming","activity"}){
            String name=key.substring(0,1).toUpperCase(Locale.ROOT)+key.substring(1);
            int count=BookRequests.filter(gaps,activity,key).size();
            TextView v=button(tabs,name+" "+count,true,()->{tab=key;notice="";restore="";shelf();});
            v.setTag("tab"+key);
            if(tab.equals(key)){active=v;v.setSelected(true);v.setTextColor(GOLD);}
        }
        content();
        button(list,"Cleanup",false,()->cleanup(this::shelf,"cleanupList",0,""));
        discoveries();
        note(notice);if(stale)note("Showing last known progress. Retrying…");
        String last="";
        List<JSONObject> all=BookRequests.filter(gaps,activity,tab);
        if(all.isEmpty())note(tab.equals("missing")?"No missing volumes. Try Find a book to explore another series.":
            tab.equals("upcoming")?"No upcoming volumes.":"No active transfers or imports.");
        for(JSONObject b:all){
            String group=b.optString("series",b.optBoolean("single")?"Catalogue requests":"Series downloads");
            String section=group+"#"+b.optInt("groupIndex");
            if(!section.equals(last)){
                heading(group);last=section;
                if(tab.equals("missing")&&!group.trim().isEmpty()){
                    button(list,"Search on Pi",false,()->queueSeries(group,b.optString("book"),"",this::shelf));
                    button(list,"Search series",false,()->{
                        List<JSONObject> missing=new ArrayList<>();
                        for(JSONObject v:all)if(v.optInt("groupIndex")==b.optInt("groupIndex"))missing.add(v);
                        startSeries(new BookRequests.Batch(group,missing),this::shelf);
                    });
                }
            }
            String volume=b.isNull("volume")?"":b.optString("volume","");
            String title=(volume.isEmpty()?"":"#"+volume+"   ")+b.optString("title");
            if(tab.equals("activity"))transfer(b,title);
            else if(tab.equals("missing")){
                TextView r=row(title,info(b),"Search recordings",()->{
                    restore="book"+b.optString("book");run("start",b,null,null,this::shelf);
                });
                r.setTag("book"+b.optString("book"));
            }else detail(title,info(b));
        }
        button(list,"Unlink Companion",false,this::unlink).setTag("unlink");
        View target=restore.isEmpty()?null:root.findViewWithTag(restore);
        if(target!=null){
            if(!phone)target.requestFocus();
            else scroll.post(()->target.requestRectangleOnScreen(new android.graphics.Rect(0,0,target.getWidth(),target.getHeight()),true));
        }else if(!phone&&active!=null)active.requestFocus();
        restore="";
        if(tab.equals("activity"))ui.postDelayed(this::watch,5000);
    }

    private void transfer(JSONObject b,String title){
        String status=b.optString("status",""),id=b.optString("book");
        boolean paused=status.equals("paused");
        String phase=status.equals("stalled")?"Waiting for peers":status.equals("arrived")?"Verifying":
            status.equals("review")?"Review needed":status.equals("problem")?"Client error":
            status.equals("imported")?"Imported · Awaiting sync":status.isEmpty()?"Checking…":
            status.substring(0,1).toUpperCase(Locale.ROOT)+status.substring(1);
        detail(title,join(info(b),b.has("verification")?BookRequests.progressText(b.optJSONObject("verification")):phase));
        if(b.opt("progress") instanceof Number){
            int percent=(int)Math.floor(100*b.optDouble("progress"));
            ProgressBar meter=new ProgressBar(context,null,android.R.attr.progressBarStyleHorizontal);
            meter.setProgress(percent);meter.setProgressTintList(android.content.res.ColorStateList.valueOf(GOLD));
            add(list,meter,5,false);
            note(join(percent+"%",size(b),stale||!b.optBoolean("live")?"Last known progress":
                b.optLong("speed")>0?String.format(Locale.ROOT,"%.2f MiB/s",b.optLong("speed")/1048576.0):""));
        }
        if(stale)return;
        if(b.optBoolean("ready"))button(list,"Review import",false,()->{
            restore="review"+id;run("reviewImport",b,null,null,this::shelf);
        }).setTag("review"+id);
        if(b.optBoolean("live")&&!b.optString("control","").isEmpty()){
            LinearLayout controls=box(true);add(list,controls,8,false);
            button(controls,paused?"Resume":"Pause",true,()->run(paused?"resumeTransfer":"pauseTransfer",b,null,null,this::shelf)).setTag("toggle"+id);
            button(controls,"Cancel",true,()->{
                restore="cancel"+id;header("Cancel download?",this::shelf);content();
                heading(title);note("Remove this transfer and keep partial files on the server. Automatic retries will stop.");
                button(list,"Keep transfer",false,this::shelf);
                button(list,"Cancel download",false,()->run("cancelTransfer",b,null,null,this::shelf));
            }).setTag("cancel"+id);
        }
    }
    private void artwork(TextView view,String data){
        if(closed||!data.startsWith("/9j/")||data.length()>32768)return;
        int key=epoch,side=px(phone?78:106);
        // Reserve space before the result is focused so the list does not shift on decode.
        ColorDrawable placeholder=new ColorDrawable(0x16000000);
        placeholder.setBounds(0,0,side,side);
        view.setCompoundDrawablePadding(px(phone?12:18));
        view.setCompoundDrawables(placeholder,null,null,null);
        images.execute(()->{
            if(!current(key))return;
            Bitmap cover=thumbnail(data,side);
            if(cover==null||!current(key))return;
            ui.post(()->{
                if(!current(key)||!view.isAttachedToWindow())return;
                BitmapDrawable art=new BitmapDrawable(context.getResources(),cover);
                art.setBounds(0,0,side,side);
                view.setCompoundDrawables(art,null,null,null);
            });
        });
    }
    private static Bitmap thumbnail(String data,int side){
        try{
            byte[] bytes=android.util.Base64.decode(data,android.util.Base64.NO_WRAP);
            BitmapFactory.Options options=new BitmapFactory.Options();options.inJustDecodeBounds=true;
            BitmapFactory.decodeByteArray(bytes,0,bytes.length,options);
            if(options.outWidth<=0||options.outHeight<=0||options.outWidth>512||options.outHeight>512)return null;
            options.inJustDecodeBounds=false;
            options.inSampleSize=TVShelf.sample(options.outWidth,options.outHeight,side);
            return BitmapFactory.decodeByteArray(bytes,0,bytes.length,options);
        }catch(IllegalArgumentException ignored){return null;}
    }
    private TextView edition(JSONObject b,String action,Runnable click){
        String title=b.optString("title"),sub=b.optString("subtitle","");
        SpannableStringBuilder text=new SpannableStringBuilder(title);
        if(!title.isEmpty()){
            text.setSpan(new StyleSpan(Typeface.BOLD),0,title.length(),33);
            text.setSpan(new RelativeSizeSpan(1.15f),0,title.length(),33);
        }
        String series=BookRequests.seriesLine(b);
        if(!series.isEmpty())text.append("\n").append(series);
        if(!sub.isEmpty()&&!sub.equals(title))text.append("\n").append(sub);
        String line=info(b),extra=BookRequests.metadata(b);
        if(!line.isEmpty())text.append("\n").append(line);
        if(!extra.isEmpty())text.append("\n").append(extra);
        if(!action.isEmpty()){
            int start=text.length();
            text.append("\n").append(action);
            if(click!=null)text.append("  ›");
            text.setSpan(new StyleSpan(Typeface.BOLD),start,text.length(),33);
        }
        TextView view;
        if(click!=null)view=button(list,"",false,click);
        else{view=label("",phone?15:16,TEXT);add(list,view,10,false);}
        view.setText(text);view.setTypeface(Typeface.DEFAULT);view.setLineSpacing(px(3),1);
        view.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);
        view.setPadding(px(12),px(12),px(12),px(12));artwork(view,b.optString("cover",""));
        return view;
    }
    private void restoreSearch(){
        query=server.searches.query;catalogue=server.searches.catalogue;
        titles();
    }
    private String historyKey(){return "recentBooks:"+consent;}
    private List<String> terms(String latest){
        return BookRequests.History.terms(prefs.getString(historyKey(),"[]"),latest);
    }
    private void recentSearches(EditText field,Runnable search){
        List<String> recent=terms(null);
        if(recent.isEmpty())return;
        LinearLayout head=box(true);add(list,head,10,false);
        add(head,label("Recent searches",15,MUTED),0,true);
        button(head,"Clear history",false,()->{
            prefs.edit().remove(historyKey()).apply();
            server.searches.pending.clear();server.searches.remember("",null,0);restoreSearch();
        });
        HorizontalScrollView strip=new HorizontalScrollView(context);
        LinearLayout chips=box(true);strip.addView(chips);add(list,strip,6,false);
        for(String term:recent){
            TextView chip=button(chips,term,false,()->{field.setText(term);search.run();});
            chip.setMaxWidth(px(phone?245:340));chip.setSingleLine();
            chip.setEllipsize(android.text.TextUtils.TruncateAt.END);
        }
    }
    private BookRequests.Filters filters;
    private BookRequests.Filters filters(){
        if(filters==null){
            filters=new BookRequests.Filters();
            String key="filters:"+consent+":";
            String format=prefs.getString(key+"format","");
            if(Arrays.asList(BookRequests.Filters.FORMATS).contains(format))filters.format=format;
            filters.strong=prefs.getBoolean(key+"strong",false);
            filters.unabridged=prefs.getBoolean(key+"full",false);
        }
        return filters;
    }
    private EditText filterField(String name,String value,String hint,int max){
        note(name);
        EditText v=new EditText(context);
        v.setSingleLine();v.setTextColor(TEXT);v.setHintTextColor(MUTED);
        v.setMinHeight(px(48));v.setHint(hint);v.setContentDescription(name);v.setSaveEnabled(false);
        v.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(max)});
        v.setText(value);add(list,v,4,false);return v;
    }
    private void filterButton(boolean editions,Runnable refresh){
        BookRequests.Filters f=filters();
        String caption=join("Filters",editions?f.narrator:"",editions?f.runtime:"",
            f.format.isEmpty()?"":BookRequests.Filters.formatLabel(f.format),
            f.strong?"Strong matches":"",f.unabridged?"Unabridged":"");
        button(list,caption,false,()->filterPage(editions,refresh));
    }
    private void filterPage(boolean editions,Runnable refresh){
        BookRequests.Filters f=filters();
        header("Filters",refresh);content();
        EditText narrator=editions?filterField("Narrator",f.narrator,"Any narrator",80):null;
        EditText runtime=editions?filterField("Catalogue runtime (hours:minutes)",f.runtime,"Any length, e.g. 22:15",6):null;
        if(editions)note("Narrator and runtime filter catalogue editions for this search session.");
        heading("Recording format");
        String[] formats=BookRequests.Filters.FORMATS;
        String[] names=new String[formats.length];
        for(int i=0;i<formats.length;i++)names[i]=BookRequests.Filters.formatLabel(formats[i]);
        int[] index={Arrays.asList(formats).indexOf(f.format)};
        TextView choose=button(list,names[index[0]],false,()->{});
        choose.setOnClickListener(v->new android.app.AlertDialog.Builder(context).setTitle("Recording format")
            .setSingleChoiceItems(names,index[0],(d,i)->{index[0]=i;choose.setText(names[i]);d.dismiss();}).show());
        boolean[] opts={f.strong,f.unabridged};
        String[] labels={"Strong matches only","Labelled unabridged only"};
        for(int i=0;i<labels.length;i++){
            int n=i;
            TextView toggle=button(list,labels[n]+(opts[n]?" · On":" · Off"),false,()->{});
            toggle.setSelected(opts[n]);
            toggle.setOnClickListener(v->{opts[n]=!opts[n];toggle.setSelected(opts[n]);
                toggle.setText(labels[n]+(opts[n]?" · On":" · Off"));});
        }
        note("Recording filters are saved on this device. Strict filters hide listings without matching labels. Audio is checked after download.");
        Runnable apply=()->{
            if(editions){
                String time=runtime.getText().toString().trim();
                if(BookRequests.Filters.minutes(time)<0){runtime.requestFocus();runtime.setError("Enter hours and minutes, e.g. 22:15");return;}
                f.narrator=narrator.getText().toString().trim();f.runtime=time;
                server.searches.offset=0;server.searches.focus="";
            }
            f.format=formats[index[0]];f.strong=opts[0];f.unabridged=opts[1];
            String key="filters:"+consent+":";
            prefs.edit().putString(key+"format",f.format).putBoolean(key+"strong",f.strong)
                .putBoolean(key+"full",f.unabridged).apply();
            refresh.run();
        };
        button(list,"Apply filters",false,apply);
        button(list,"Reset filters",false,()->{
            if(editions){narrator.setText("");runtime.setText("");}
            index[0]=0;opts[0]=opts[1]=false;apply.run();
        });
        if(!phone)choose.requestFocus();
    }
    private void titles(){
        // A direct search skips the series and activity fetch. Back returns to its launch point.
        header("Find a book",gaps==null?exit:this::shelf);content();
        note("Search any series, even one you haven’t started. Wizarrd sends your search to the Audible catalogue.");
        LinearLayout form=box(true);add(list,form,14,false);
        EditText field=new EditText(context);field.setHint("Title, author or series");field.setSingleLine();
        field.setTextColor(TEXT);field.setHintTextColor(MUTED);field.setText(query);field.setSelection(query.length());
        field.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(17));field.setMinHeight(px(48));
        field.setImeOptions(EditorInfo.IME_ACTION_SEARCH);field.setSaveEnabled(false);
        field.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(120)});
        add(form,field,0,true);
        Runnable search=()->{
            query=field.getText().toString().trim();
            if(query.length()<2){field.setError("Enter at least two characters");return;}
            prefs.edit().putString(historyKey(),new JSONArray(terms(query)).toString()).apply();
            catalogue=null;run("catalogue",null,null,null,this::titles);
        };
        button(form,"Search",false,search);
        filterButton(true,this::titles);
        field.addTextChangedListener(new android.text.TextWatcher(){
            public void beforeTextChanged(CharSequence s,int start,int count,int after){}
            public void onTextChanged(CharSequence s,int start,int before,int count){query=s.toString();}
            public void afterTextChanged(android.text.Editable s){}
        });
        field.setOnEditorActionListener((v,id,e)->{
            if(id!=EditorInfo.IME_ACTION_SEARCH)return false;
            search.run();return true;
        });
        showPending();
        LinearLayout checks=box(true);add(list,checks,10,false);
        button(checks,"Search health",true,()->health(this::titles));
        button(checks,"System health",true,()->system(this::titles,"Checks"));
        allowance();
        recentSearches(field,search);
        if(catalogue==null){field.requestFocus();return;}
        BookRequests.History history=server.searches;
        boolean fresh=history.fresh(SystemClock.elapsedRealtime());
        if(!fresh)note("Saved results. Search again to refresh the choices.");
        List<JSONObject> books=BookRequests.rows(catalogue);
        if(books.isEmpty())note("No editions found. Try a title, author or series name.");
        else{
            books.removeIf(b->!filters().edition(b));
            if(books.isEmpty())note("No editions match these filters. Reset filters to see all editions.");
        }
        TextView first=null,restoreFocus=null;
        Set<String> shown=new HashSet<>();
        for(JSONObject b:books){
            String name=b.optString("series","").trim();
            if(!name.isEmpty()&&shown.add(name.toLowerCase(Locale.ROOT))){
                TextView findSeries=button(list,"Search series · "+name,false,
                    ()->startSeries(new BookRequests.Batch(name,null),this::titles));
                if(fresh)button(list,"Search on Pi",false,()->queueSeries(name,"0",catalogue.optString("ticket"),this::titles));
                if(first==null)first=findSeries;
            }
            String status=b.optString("status");
            boolean enabled=!b.optString("choice","").isEmpty()&&!status.equals("upcoming")&&!status.equals("listed");
            String label=status.equals("upcoming")?"Upcoming":"Already listed";
            TextView v=edition(b,enabled?(fresh?"Find recordings":"Refresh search"):label,
                enabled?()->{
                    if(!history.fresh(SystemClock.elapsedRealtime())){field.setText(query);search.run();return;}
                    run("recordings",b,catalogue,b,this::titles);
                }:null);
            if(enabled){
                extraSource(b,this::titles);
                if(first==null)first=v;
                String choice=b.optString("choice");
                if(choice.equals(history.focus))restoreFocus=v;
                View.OnFocusChangeListener original=v.getOnFocusChangeListener();
                v.setOnFocusChangeListener((item,on)->{
                    if(on)history.focus=choice;
                    original.onFocusChange(item,on);
                });
            }
        }
        if(!phone&&first!=null)(restoreFocus!=null?restoreFocus:first).requestFocus();
        if(phone){
            int key=epoch,top=history.offset;
            scroll.post(()->{if(current(key))scroll.scrollTo(0,top);});
            scroll.setOnScrollChangeListener((v,x,y,oldX,oldY)->{if(current(key))history.offset=y;});
        }
    }
    private void queueSeries(String name,String id,String ticket,Runnable back){
        header("Search on Pi",back);content();heading(name);
        note("Search eligible volumes in the background. Review each result in System health. No downloads will start.");
        button(list,"Queue searches",true,()->{
            header("Search on Pi",back);content();note("Saving searches…");
            request(()->ask(new JSONObject().put("action","queueSeries").put("query",name).put("book",id).put("ticket",ticket)),reply->{
                if("scheduled".equals(reply.optString("state")))system(back);
                else problem("Refresh the series and check the v10 integration.",back);
            },e->problem("Check System health for saved searches.",back));
        });
    }
    private void startSeries(BookRequests.Batch batch,Runnable back){
        header("Search series",back);content();heading(batch.name);
        TextView progress=label("Checking available books…",16,MUTED);add(list,progress,12,false);
        note("Stay here while Pagewave searches. Back stops new searches.");
        int key=epoch;
        request(()->{
            batch.find(msg->{
                if(!current(key))throw new InterruptedException();
                JSONObject result=ask(msg);
                if(result.has("stage")&&result.optString("state").equals("searching"))
                    ui.post(()->{if(current(key))progress.setText(describe(result));});
                return result;
            },
                ()->{Thread.sleep(1300);return current(key);},
                text->ui.post(()->{if(current(key))progress.setText(text);}));
            return new JSONObject();
        },ok->seriesList(batch,back,null),e->{
            if(e instanceof Connect.Failure)failed(e);
            else problem("Could not finish the series search. Check your connection and retry.",back);
        });
    }
    private static String releaseInfo(JSONObject r){
        return join(BookRequests.matchText(r),r.optString("source"),size(r));
    }
    private void seriesList(BookRequests.Batch batch,Runnable back,BookRequests.Match focus){
        header("Search series",back);content();heading(batch.name);allowance();
        filterButton(false,()->seriesList(batch,back,focus));
        boolean removed=false;
        if(batch.matches.isEmpty())note("No available volumes found. Check Missing books for monitored titles.");
        else note("Choose one recording per volume. Review your choices together.");
        TextView target=null;
        for(BookRequests.Match m:batch.matches){
            List<JSONObject> all=BookRequests.rows(m.result);
            List<JSONObject> options=filters().recordings(all);
            if(m.selected!=null&&!options.contains(m.selected)){m.selected=null;removed=true;}
            if(options.isEmpty()&&!all.isEmpty()){detail(m.title(),"Filtered out · adjust Filters");continue;}
            if(!"ready".equals(m.result.optString("state"))||m.result.optString("ticket","").isEmpty()){
                detail(m.title(),"Unavailable or changed");continue;
            }
            if(options.isEmpty()){detail(m.title(),m.result.optBoolean("partial")?"Some sources unavailable":"No recordings found");continue;}
            String label=m.selected==null?options.size()+" recording"+(options.size()==1?"":"s"):"Selected · "+size(m.selected);
            TextView v=row(m.title(),info(m.book),label,()->seriesOptions(batch,back,m,options));
            if(target==null||m==focus)target=v;
            if(m.selected!=null){v.setSelected(true);v.setTextColor(GOLD);}
        }
        if(removed)note("Filtered-out selections were cleared. Review the remaining choices.");
        if(batch.count()>0)button(root,"Review · "+batch.total(),false,()->reviewSeries(batch,back));
        if(target!=null){
            TextView chosen=target;
            if(!phone)chosen.requestFocus();
            else if(focus!=null)chosen.post(()->chosen.requestRectangleOnScreen(new android.graphics.Rect(0,0,chosen.getWidth(),chosen.getHeight()),true));
        }
    }
    private void seriesOptions(BookRequests.Batch batch,Runnable back,BookRequests.Match m,List<JSONObject> options){
        Runnable again=()->seriesList(batch,back,m);
        header("Choose recording",again);content();heading(m.title());note(info(m.book));
        if(m.result.optBoolean("partial"))note("Some sources didn’t respond. Check source status before retrying.");
        if(m.selected!=null)button(list,"Remove selection",false,()->{batch.select(m,null);again.run();});
        for(JSONObject r:options){
            TextView v=row(r.optString("title"),releaseInfo(r),r==m.selected?"Selected":"Select",()->{
                batch.select(m,r);again.run();
            });
            if(!phone&&(options.get(0)==r||m.selected==r))v.requestFocus();
        }
    }
    private void reviewSeries(BookRequests.Batch batch,Runnable back){
        Runnable again=()->seriesList(batch,back,null);
        header("Review downloads",again);content();heading(batch.name);note(batch.total());allowance();
        note("Torrents may upload while downloading. Approve only recordings you can download and share. Review imports separately in Activity.");
        for(BookRequests.Match m:batch.matches)if(m.selected!=null)
            detail(m.title(),m.selected.optString("title")+"\n"+releaseInfo(m.selected));
        button(list,"Edit selection",false,again);
        button(list,"Save selection for later",false,()->{
            int key=epoch;
            request(()->{
                int count=0;
                for(BookRequests.Match m:batch.matches)if(m.selected!=null&&current(key)){
                    JSONObject out=ask(new JSONObject().put("action","saveRecording").put("book",m.book.optInt("book"))
                        .put("ticket",m.result.getString("ticket")).put("choice",m.selected.getString("choice")));
                    if("saved".equals(out.optString("state")))count++;
                }
                return new JSONObject().put("count",count);
            },out->{
                Toast.makeText(context,out.optInt("count")+" of "+batch.count()+" saved",Toast.LENGTH_LONG).show();titles();
            },e->problem("Check Saved recordings before retrying.",again));
        });
        for(BookRequests.Match m:batch.matches)if(m.selected!=null)selectedSources.add(m.selected);
        approvalButton=button(list,"Approve "+batch.count()+" download"+(batch.count()==1?"":"s"),false,()->{
            if(batch.tracked==null)server.searches.until=0;
            header("Sending approvals",()->complete(UNKNOWN));content();
            TextView progress=label("Sending…",18,TEXT);add(list,progress,8,false);
            note("Leaving stops approvals that haven’t been sent. Check Activity before retrying.");
            int key=epoch;
            request(()->new JSONObject().put("summary",batch.send(msg->{
                if(!current(key))throw new InterruptedException();
                return ask(msg);
            },()->{Thread.sleep(1300);return current(key);},text->ui.post(()->{if(current(key))progress.setText(text);}))),
            result->{
                String summary=result.optString("summary");
                header("Downloads",()->complete(""));content();heading(batch.name);note(summary);allowance();
                TextView activity=button(list,"View Activity",false,()->complete(""));
                if(!phone)activity.requestFocus();
            },e->complete(UNKNOWN));
        });
        approvalButton.setEnabled(false);
    }
    private void extraSource(JSONObject book,Runnable back){
        button(list,"Check I Am Going To Read",false,()->lookup(book.optString("title"),false,back));
    }
    private void lookup(String title,boolean live,Runnable back){
        header("I Am Going To Read",back);content();
        heading(title);
        note("Search only · Narrator and runtime unverified");
        Runnable other=()->button(list,live?"Check shared shelf":"Send title to live search",false,
            ()->lookup(title,!live,back));
        int key=epoch;
        TextView progress=label(live?"Searching live listings…":"Checking shared shelf…",16,MUTED);
        add(list,progress,12,false);
        request(()->ask(new JSONObject().put("action","externalSearch").put("query",title).put("live",live)),result->{
            if(!current(key))return;
            String state=result.optString("state");
            if("external".equals(state)){
                List<JSONObject> rows=BookRequests.rows(result);
                progress.setText((live?"Live listings":"Shared shelf")+" · "+(rows.isEmpty()?"No matches":rows.size()+" possible match"+(rows.size()==1?"":"es")));
                for(JSONObject r:rows)detail(r.optString("title"),join(r.optString("author"),r.optString("format"),size(r)));
            }else progress.setText("timeout".equals(state)?"Source timed out. Try again later.":
                "limited".equals(state)?"Source rate limited. Try later.":
                "busy".equals(state)?"Another lookup is running. Try again shortly.":"Source unavailable. Check Pi Companion.");
            other.run();
        },e->progress.setText("Check the connection to Pi Companion 12.2 or later."));
    }
    private void recordings(JSONObject book,JSONObject result,Runnable back){
        header("Find a recording",back);content();allowance();
        if(book.has("book")){heading(book.optString("title"));note(info(book));}
        else edition(book,"",null);
        List<JSONObject> all=BookRequests.rows(result);
        List<JSONObject> releases=result.has("bookInfo")?all:filters().recordings(all);
        if(!result.has("bookInfo"))filterButton(false,()->recordings(book,result,back));
        if(all.isEmpty())note(result.optBoolean("partial")?"Search incomplete. Check source status before retrying.":"No matching recordings found.");
        else if(releases.isEmpty())note("No recordings match these filters. Reset filters to see all listings.");
        else if(releases.size()!=all.size())note(releases.size()+" of "+all.size()+" recordings shown.");
        if(result.has("stage"))note(describe(result));
        if(!result.has("bookInfo"))extraSource(book,()->recordings(book,result,back));
        if(result.optBoolean("partial"))button(list,"Retry failed sources",false,()->run("retrySources",book,result,null,back));
        for(JSONObject r:releases){
            String summary=join(BookRequests.matchText(r),r.optString("source"),size(r));
            row(r.optString("title"),summary,"Review",()->{
                Runnable again=()->recordings(book,result,back);
                header("Review download",again);content();allowance();
                if(book.has("book")){heading(book.optString("title"));note(info(book));}
                else edition(book,"",null);
                detail(r.optString("title"),summary);
                note("Torrents can upload while downloading. Only approve recordings you have permission to download and share. Review the import separately in Activity.");
                button(list,"Back to results",false,again);
                if(r.has("sourceId"))button(list,"Save for later",false,()->request(()->ask(new JSONObject()
                        .put("action","saveRecording").put("book",book.optInt("book")).put("ticket",result.getString("ticket"))
                        .put("choice",r.getString("choice"))),reply->{
                    if("saved".equals(reply.optString("state"))){
                        Toast.makeText(context,"Saved for later",Toast.LENGTH_SHORT).show();titles();
                    }else problem("Refresh results to save this recording.",again);
                },e->problem("Cannot save this recording.",again)));
                selectedSources.add(r);
                approvalButton=button(list,"Approve download",false,()->run(book.has("book")?"approve":"approveSingle",book,result,r,again));
                approvalButton.setEnabled(false);
            });
        }
    }
    private void preview(JSONObject b,JSONObject result){
        header("Review import",this::shelf);content();
        JSONObject d=result.optJSONObject("details");
        if(d==null||d.optJSONArray("checks")==null){note("Review unavailable. Refresh Activity.");return;}
        heading(d.optString("title"));
        note(join(info(d),d.optString("series"),d.optString("volume")));
        detail(d.optString("release"),join(d.optString("source"),size(d),d.optInt("audio")+" audio tracks",d.optInt("files")+" files"));
        detail("New library folder",d.optString("destination"));
        if(d.optBoolean("cached"))note("Previous checks reused · files and destination rechecked.");
        boolean warning=d.optBoolean("warning");
        JSONArray checks=d.optJSONArray("checks");
        for(int i=0;i<checks.length();i++){
            JSONObject c=checks.optJSONObject(i);
            if(c==null){note("Check unavailable.");return;}
            boolean warn="warn".equals(c.optString("status"));
            warning|=warn;detail((warn?"Warning · ":"")+c.optString("name"),c.optString("text"));
        }
        CheckBox agree=new CheckBox(context);
        if(warning){
            agree.setText("I’ve reviewed the warnings and want this recording.");
            agree.setTextColor(TEXT);agree.setTextSize(TypedValue.COMPLEX_UNIT_PX,px(16));
            agree.setMinHeight(px(50));add(list,agree,10,false);
        }
        button(list,"Later",false,this::shelf);
        TextView approve=button(list,"Approve import",false,()->run("approveImport",b,result,result,this::shelf));
        if(warning){
            approve.setEnabled(false);approve.setAlpha(.45f);
            agree.setOnCheckedChangeListener((v,on)->{approve.setEnabled(on);approve.setAlpha(on?1f:.45f);});
        }
    }
    private static String stateName(String s){
        switch(s){
            case "catalogueSearch":return "Searching Audible";
            case "checking":return "Checking book";
            case "prowlarr":return "Checking Prowlarr";
            case "sources":return "Checking sources";
            case "scoring":return "Checking editions";
            case "unconfigured":return "No indexers configured";
            case "network":return "Connection failed · check network or VPN";
            case "auth":return "Sign-in required";
            case "limited":return "Rate limited";
            case "paused":return "Paused by Prowlarr";
            case "pacing":return "Spacing requests to this source";
            case "timeout":return "Timed out";
            case "waiting":return "Waiting for reply";
            default:return s.isEmpty()?"Contacting Wizarrd":Character.toUpperCase(s.charAt(0))+s.substring(1);
        }
    }
    private String describe(JSONObject data){
        StringBuilder text=new StringBuilder(data.optBoolean("partial")?"Search incomplete":stateName(data.optString("issue",data.optString("stage"))));
        if(data.optInt("ahead")>0)text.append("  ·  ").append(data.optInt("ahead")).append(" ahead");
        if(data.has("seconds"))text.append("  ·  ").append(data.optInt("seconds")).append("s");
        JSONArray sources=data.optJSONArray("sources");
        for(int i=0;sources!=null&&i<sources.length();i++){
            JSONObject row=sources.optJSONObject(i);
            text.append("\n").append(row.optString("name")).append("  ·  ").append(stateName(row.optString("status")));
            if(row.optInt("attempt")>1)text.append("  ·  attempt ").append(row.optInt("attempt"));
            if(row.optInt("ms")>0)text.append("  ·  ").append(Math.round(row.optInt("ms")/100f)/10f).append("s");
        }
        if("searching".equals(data.optString("state"))){
            List<JSONObject> rows=BookRequests.rows(data);
            if("catalogueSearch".equals(data.optString("stage")))rows.removeIf(b->!filters().edition(b));
            else rows=filters().recordings(rows);
            if(!rows.isEmpty())text.append("\n\n").append(rows.size()).append(rows.size()==1?" match so far":" matches so far");
            for(int i=0;i<Math.min(4,rows.size());i++)text.append("\n").append(rows.get(i).optString("title"));
        }
        return text.toString();
    }
    private TextView approvalButton;
    private final List<JSONObject> selectedSources=new ArrayList<>();
    private void savedRecordings(JSONArray saved){
        header("Saved recordings",this::titles);content();
        note("Saved on the Pi for up to 24 hours or until Wizarrd restarts. Approval is still required.");
        for(int i=0;i<saved.length();i++){
            JSONObject r=saved.optJSONObject(i);
            String ticket=r.optString("ticket");
            row(r.optString("title"),join(r.optString("source"),size(r)),"Open recording",()->{
                request(()->ask(new JSONObject().put("action","resumeRecording").put("ticket",ticket)),reply->{
                    if("ready".equals(reply.optString("state"))&&reply.has("bookInfo"))
                        recordings(reply.optJSONObject("bookInfo"),reply,this::titles);
                    else problem("Selection unavailable. Check Activity or run a fresh search.",this::titles);
                },e->problem("Cannot reopen this recording.",this::titles));
            });
            button(list,"Forget",false,()->request(()->ask(new JSONObject().put("action","forgetRecording").put("ticket",ticket)),
                    result->titles(),e->problem("Check saved recordings.",this::titles)));
        }
    }
    private void allowance(){allowance(null,null,null);}
    private void showSummary(JSONObject data,List<JSONObject> slots,TextView title,TextView next){
        String[] summary=BookRequests.healthSummary(data,slots);
        title.setText(summary[0]);next.setText(summary[1]);
    }
    private void allowance(JSONObject health,TextView title,TextView next){
        TextView value=label("Checking download allowance…",phone?14:16,GOLD);
        value.setBackground(tile(panel));value.setPadding(px(12),px(8),px(12),px(8));
        add(list,value,9,false);
        TextView savedButton=button(list,"Saved recordings",false,()->{});
        savedButton.setVisibility(View.GONE);
        int key=epoch;
        // The screen's epoch cancels timers and ignores old network responses.
        class Clock implements Runnable {
            List<JSONObject> entries;
            long checked;
            public void run(){
                if(!current(key))return;
                if(!visible){ui.postDelayed(this,1000);return;}
                long elapsed=(SystemClock.elapsedRealtime()-checked)/1000;
                StringBuilder text=new StringBuilder();
                boolean due=entries==null||elapsed>=60;
                if(!due)for(JSONObject row:entries){
                    int slot=row.optInt("nextIn");
                    if((slot>0&&elapsed>=slot)||(row.optInt("cooldown")>0&&elapsed>=row.optInt("cooldown"))){due=true;break;}
                    if(text.length()>0)text.append("\n");
                    text.append(BookRequests.allowance(row,elapsed));
                }
                if(due){
                    request(()->read("allowance"),info->{
                        checked=SystemClock.elapsedRealtime();entries=BookRequests.rows(info);
                        if(health!=null)showSummary(health,entries,title,next);
                        if(approvalButton!=null){
                            approvalButton.setEnabled(BookRequests.canApprove(entries,selectedSources));
                            approvalButton.setAlpha(approvalButton.isEnabled()?1f:.45f);
                        }
                        JSONArray saved=info.optJSONArray("saved");
                        savedButton.setVisibility(health==null&&saved!=null&&saved.length()>0?View.VISIBLE:View.GONE);
                        if(saved!=null){
                            savedButton.setText("Saved recordings ("+saved.length()+")");
                            savedButton.setOnClickListener(v->{if(current(key))savedRecordings(saved);});
                        }
                        run();
                    },ex->{
                        if(approvalButton!=null)approvalButton.setEnabled(false);
                        value.setText("Download allowance unavailable");
                        if(health!=null)showSummary(health,new ArrayList<>(),title,next);
                        ui.postDelayed(this,60000);
                    });
                }else{
                    String line=text.length()>0?text.toString():"No download sources configured";
                    if(!line.contentEquals(value.getText()))value.setText(line);
                    ui.postDelayed(this,1000);
                }
            }
        }
        new Clock().run();
    }
    private void system(Runnable back){system(back,"Activity");}
    private void system(Runnable back,String selected){
        header("System health",back);content();note("Checking services…");
        request(()->ask(new JSONObject().put("action","reliability")),data->{
            if(!"reliability".equals(data.optString("state"))){problem("Check the v10 Wizarrd integration.",back);return;}
            report(data,back,selected);
        },e->problem("Check pairing and the v10 Wizarrd integration.",back));
    }
    private void report(JSONObject data,Runnable back,String tab){
        header("System health",back);content();
        LinearLayout tabs=null;
        for(String t:new String[]{"Activity","Searches","Checks","Cleanup"}){
            if(tabs==null||(phone&&t.equals("Checks"))){tabs=box(true);add(list,tabs,6,false);}
            TextView tabButton=button(tabs,t,true,()->report(data,back,t));
            tabButton.setSelected(t.equals(tab));
            if(t.equals(tab))tabButton.setTextColor(GOLD);
        }
        Runnable here=()->report(data,back,tab);
        if(tab.equals("Cleanup")){
            cleanup(()->report(data,back,"Checks"),"cleanupList",0,"");
            return;
        }
        if(tab.equals("Checks")){
            String[] summary=BookRequests.healthSummary(data,null);
            heading(summary[0]);note(summary[1]);
            button(list,"Run diagnostics",false,()->system(back,tab));
            for(String key:new String[]{"issues","checks"}){
                JSONArray rows=data.optJSONArray(key);
                if(rows==null)continue;
                if(key.equals("issues")&&rows.length()==0)continue;
                heading(key.equals("issues")?"Library checks · "+rows.length():"Services");
                for(int i=0;i<rows.length();i++){
                    JSONObject row=rows.optJSONObject(i);
                    detail(row.optString("name"),row.optString("text")+(row.has("ms")?" · "+row.optInt("ms")+" ms":""));
                }
            }
            button(list,"Search health",false,()->health(here));
        }else if(tab.equals("Searches")){
            note("Shared for 24 hours. Searches never approve downloads.");
            JSONArray tasks=data.optJSONArray("pending");
            if(tasks!=null)for(int i=0;i<tasks.length();i++){
                JSONObject row=tasks.optJSONObject(i),b=row.optJSONObject("book");
                String term=row.optString("query");
                row(term.isEmpty()?b.optString("title"):term,row.optString("state"),
                    "expired".equals(row.optString("state"))?"Search again":"View search",()->{
                        query=term;run("reopenSearch",term.isEmpty()?b:null,row,null,here);
                    });
            }
        }else{
            JSONArray history=data.optJSONArray("history");
            if(history==null||history.length()==0)note("New approvals will appear here, even after a restart.");
            else for(int i=0;i<history.length();i++){
                JSONObject job=history.optJSONObject(i);
                JSONArray events=job.optJSONArray("events");
                if(events==null||events.length()==0)continue;
                row(job.optString("title"),eventText(events.optJSONObject(0)),"History",()->{
                    header("Approval history",here);content();heading(job.optString("title"));
                    note(job.optString("release")+" · Reference "+job.optString("reference"));
                    for(int j=0;j<events.length();j++)note(eventText(events.optJSONObject(j)));
                });
            }
        }
        if(!tab.equals("Checks"))button(list,"Run diagnostics",false,()->system(back,tab));
    }
    private String delayName(int hours){
        return hours==0?"Immediately":hours==24?"24 hours":(hours/24)+" days";
    }
    private void cleanup(Runnable back,String action,int hours,String ticket){
        header("Cleanup",back);content();note("Checking download copies…");
        Runnable reload=()->cleanup(back,"cleanupList",0,"");
        request(()->ask(new JSONObject().put("action",action).put("book",hours).put("ticket",ticket)),data->{
            list.removeAllViews();
            if(!"cleanup".equals(data.optString("state"))){
                problem("Review unavailable or expired. Refresh Cleanup before trying again.",reload);return;
            }
            if(data.optBoolean("busy")){
                note("Checking files on the Pi. You can leave this screen.");
                ui.postDelayed(reload,3500);return;
            }
            String notice=data.optString("notice");
            if(!notice.isEmpty())note(notice);
            int current=data.optInt("hours",24);
            row("Review after import",delayName(current)+" · All devices · Approval required","Change",()->{
                header("Review delay",reload);content();
                note("The Pi checks automatically. Every removal needs your approval.");
                for(int h:new int[]{0,24,72,168,336,720})
                    button(list,delayName(h)+(current==h?"  ✓":""),false,()->cleanup(back,"cleanupHours",h,""));
            });
            JSONArray rows=data.optJSONArray("rows");
            if(rows!=null&&data.has("batchTicket")){
                List<JSONObject> eligible=new ArrayList<>();
                long bytes=0;
                for(int i=0;i<rows.length();i++){
                    JSONObject r=rows.optJSONObject(i);
                    if(r.has("ticket")){eligible.add(r);bytes+=r.optLong("size");}
                }
                int count=eligible.size();
                String total=Math.round(bytes/1048576.0)+" MiB";
                if(count>1)button(list,"Review all "+count+" · "+total,false,()->{
                    header("Remove "+count+" duplicates?",reload);content();
                    note("Permanently remove these download folders ("+total+") and their stopped qBittorrent entries. Library copies stay. Changed or active downloads are skipped.");
                    for(JSONObject r:eligible)detail(r.optString("title"),Math.round(r.optLong("size")/1048576.0)+" MiB");
                    button(list,"Keep all files",false,reload).requestFocus();
                    button(list,"Remove all "+count,false,()->cleanup(back,"approveCleanupBatch",0,data.optString("batchTicket")));
                    scroll.scrollTo(0,0);
                });
            }
            if(rows==null||rows.length()==0)note("No download folders to review.");
            else for(int i=0;i<rows.length();i++){
                JSONObject r=rows.optJSONObject(i);
                String title=r.optString("title"),info=r.optString("detail");
                if(!r.has("ticket")){detail(title,info);continue;}
                String amount=Math.round(r.optLong("size")/1048576.0)+" MiB";
                row(title,amount+" · "+info,"Review",()->{
                    header("Remove duplicate?",reload);content();heading(title);
                    note("Permanently remove the download folder ("+amount+") and its stopped qBittorrent entry. The library copy stays.");
                    button(list,"Keep files",false,reload).requestFocus();
                    button(list,"Remove duplicate",false,()->cleanup(back,"approveCleanup",0,r.optString("ticket")));
                });
            }
            button(list,"Refresh",false,reload);
        },e->problem("No confirmation. Refresh Cleanup to check the latest status.",reload));
    }
    private String eventText(JSONObject event){
        return java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.SHORT,java.text.DateFormat.SHORT)
            .format(new java.util.Date(event.optLong("at")*1000L))+" · "+event.optString("message");
    }
    private void health(Runnable back){
        header("Search health",back);content();note("Checking Wizarrd…");
        request(()->read("searchHealth"),data->{
            list.removeAllViews();
            TextView title=label("",phone?22:25,GOLD),next=label("",16,TEXT);
            add(list,title,4,false);add(list,next,5,false);
            showSummary(data,null,title,next);
            LinearLayout actions=box(true);add(list,actions,12,false);
            button(actions,"Refresh",true,()->health(back));
            button(actions,"System health",true,()->system(back,"Checks"));
            allowance(data,title,next);
            String latency=data.has("latency")?" · "+data.optInt("latency")+" ms":"";
            detail("Prowlarr · "+stateName(data.optString("manager","unknown"))+latency+
                "     VPN · "+stateName(data.optString("vpn","unknown")),data.optString("vpnDetail"));
            note(data.optString("vpnHistory"));
            List<JSONObject> recent=BookRequests.rows(data);
            if(!recent.isEmpty())heading("Recent searches");
            for(JSONObject row:recent){
                int age=row.optInt("age");
                String when=age<60?"Just now":age/60+" min ago";
                String result=row.optBoolean("partial")?"Partial results":stateName(row.optString("issue",row.optString("stage")));
                TextView trace=label(describe(row),16,MUTED);
                TextView toggle=button(list,row.optString("kind")+"  ·  "+result+"  ·  "+when,false,()->{
                    trace.setVisibility(trace.getVisibility()==View.VISIBLE?View.GONE:View.VISIBLE);
                });
                toggle.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);
                trace.setVisibility(View.GONE);add(list,trace,6,false);
            }
        },e->{
            list.removeAllViews();heading("Wizarrd unavailable");
            note("Check your connection to the Pi, then refresh.");
            button(list,"Refresh",false,()->health(back));
        });
    }
    private void showPending(){
        for(BookRequests.Pending task:new ArrayList<>(server.searches.pending)){
            String prefix=task.result==null?"Searching · ":"View results · ";
            button(list,prefix+task.title,false,()->{
                if(!server.searches.pending.remove(task))return;
                task.background=false;
                follow(task,this::titles);
            });
        }
    }
    private void follow(BookRequests.Pending task,Runnable back){
        if(task.result!=null){finishSearch(task,back);return;}
        header("Searching",back);content();heading(task.title);
        TextView progress=label("Contacting Wizarrd…",16,MUTED);
        add(list,progress,10,false);
        int key=epoch;
        button(list,"Run in background",false,()->{
            task.background=true;server.searches.pending.add(task);exit.run();
            Toast.makeText(context,"Open Find a book to return to your search.",Toast.LENGTH_LONG).show();
        });
        button(list,"Cancel search",false,()->{
            task.cancel=true;back.run();
        });
        task.update=info->{if(current(key))progress.setText(describe(info));};
        if(task.last!=null)task.update.accept(task.last);
        task.finish=()->{if(current(key))finishSearch(task,back);};
        if(task.started)return;
        task.started=true;
        String guard=consent;
        Handler callbacks=new Handler(Looper.getMainLooper());
        new Thread(()->{
            JSONObject result;
            try{
                result=BookRequests.run(msg->{
                    if(!guard.equals(prefs.getString("companionConsent","")))throw new java.io.IOException();
                    JSONObject reply=ask(msg);
                    if("searching".equals(reply.optString("state"))){
                        String ticket=reply.optString("ticket",msg.optString("ticket"));
                        callbacks.post(()->{task.last=reply;if(!task.background)task.update.accept(reply);});
                        if(task.cancel&&!ticket.isEmpty())
                            return ask(new JSONObject().put("action","stopSearch").put("ticket",ticket).put("book",task.id));
                    }
                    return reply;
                },()->{Thread.sleep(task.background?3000:1400);return true;},
                task.action,task.id,task.ticket,task.choice,task.term);
            }catch(Exception e){result=new JSONObject();}
            JSONObject value=result;
            callbacks.post(()->{
                task.result=value;
                if(task.cancel||!guard.equals(prefs.getString("companionConsent","")))return;
                if(task.background){
                    boolean ok=Arrays.asList("catalogue","ready").contains(value.optString("state"));
                    Toast.makeText(context.getApplicationContext(),(ok?"Results ready":"Check search")+" · Find a book",Toast.LENGTH_LONG).show();
                }else task.finish.run();
                task.update=null;task.finish=null;
            });
        },"Pagewave-search").start();
    }
    private void finishSearch(BookRequests.Pending task,Runnable back){
        JSONObject data=task.result;
        switch(data.optString("state")){
            case "catalogue":server.searches.remember(task.term,data,SystemClock.elapsedRealtime());restoreSearch();return;
            case "ready":if(task.book!=null){if("reopenSearch".equals(task.action)&&!task.book.has("book"))recoveredTicket=data.optString("ticket");recordings(task.book,data,back);return;}break;
            case "timeout":case "failed":
                header("Search interrupted",back);content();note(describe(data));
                button(list,"Retry failed sources",false,()->run("retrySources",task.book,data,null,back));return;
            case "busy":header("Search waiting",back);content();note("Wizarrd is busy.");
                button(list,"Retry search",false,()->follow(task.retry(),back));return;
            case "changed":problem("Selection expired. Search again.",back);return;
        }
        problem("Cannot reach the search service. Check Companion and Wizarrd.",back);
    }
    private String recoveredTicket="";
    private void run(String action,JSONObject b,JSONObject job,JSONObject choice,Runnable back){
        if(action.equals("approveSingle")){
            if(!server.searches.fresh(SystemClock.elapsedRealtime())&&(recoveredTicket.isEmpty()||job==null||!recoveredTicket.equals(job.optString("ticket")))){titles();return;}
            recoveredTicket="";
            server.searches.until=0;
        }
        boolean change=BookRequests.change(action);
        String book=b==null?"0":b.optString("book","0");
        String ticket=job==null?(b==null?"":b.optString("control","")):job.optString("ticket");
        String selection=choice==null?"":choice.optString("choice");
        String term=query;
        if(Arrays.asList("start","catalogue","recordings","retrySources","reopenSearch").contains(action)){
            if(server.searches.pending.size()>=6){problem("Open existing results in Find a book first.",this::titles);return;}
            follow(new BookRequests.Pending(action,book,ticket,selection,term,b),back);return;
        }
        boolean verifying=action.equals("reviewImport");
        header(change?"Activity":verifying?"Check recording":"Searching",change?()->complete(UNKNOWN):back);
        content();
        int key=epoch;
        TextView progress=label("Checking the recording…",18,GOLD);
        ProgressBar bar=new ProgressBar(context,null,android.R.attr.progressBarStyleHorizontal);
        if(verifying){
            heading(b.optString("title"));
            add(list,progress,12,false);
            bar.setIndeterminate(true);
            bar.setProgressTintList(android.content.res.ColorStateList.valueOf(GOLD));
            add(list,bar,6,false);
            note("The Pi will keep checking if you leave. Return to Activity to review the result.");
            button(list,"Run in background",false,()->complete("Checking in the background. Return to Activity for the result."));
        }else note(change?"Sending your request…":action.equals("catalogue")?"Searching the catalogue…":"Searching your sources…");
        request(()->BookRequests.run(msg->{
            JSONObject reply=ask(msg);
            if(verifying&&reply.optInt("total")>0)ui.post(()->{
                if(!current(key))return;
                progress.setText(BookRequests.progressText(reply));
                bar.setIndeterminate(false);bar.setMax(reply.optInt("total"));bar.setProgress(reply.optInt("track")-1);
            });
            return reply;
        },()->{Thread.sleep(1300);return current(key);},
            action,book,ticket,selection,term),result->{
            String state=result.optString("state");
            switch(state){
                case "catalogue":server.searches.remember(term,result,SystemClock.elapsedRealtime());restoreSearch();break;
                case "ready":if(b!=null)recordings(b,result,back);else problem("Search unavailable.",back);break;
                case "review":if(b!=null)preview(b,result);else problem("Review unavailable.",back);break;
                case "queued":complete("Queued. Check here when verification finishes.");break;
                case "imported":complete("Imported. Refresh your library after Audiobookshelf scans.");break;
                case "paused":complete("Download paused.");break;
                case "resumed":complete("Download resumed.");break;
                case "cancelled":complete("Cancelled. Partial files kept.");break;
                case "busy":
                    if(change||action.equals("reviewImport"))problem("Wizarrd is busy. Check Activity before trying again.",back);
                    else{
                        header("Search waiting",back);content();
                        note("Wizarrd is still busy. Your search hasn’t started yet.");
                        button(list,"Retry search",false,()->run(action,b,job,choice,back));
                    }
                    break;
                case "changed":
                    if(action.equals("recordings")||action.equals("approveSingle")){
                        server.searches.until=0;restoreSearch();
                    }else problem("Selection expired or changed. Refresh and search again.",this::refresh);
                    break;
                case "uncertain":
                    String why;
                    switch(result.optString("issue")){
                        case "auth": why="A service refused access.";break;
                        case "timeout": why="A service timed out.";break;
                        case "limited": why="A source is limiting requests.";break;
                        case "network": why="A service lost its connection.";break;
                        default: why="Approval unconfirmed.";
                    }
                    complete(why+" Check Activity before approving another copy.");break;
                case "blocked":
                    problem(result.optString("message","This request was blocked."),back);
                    if("limited".equals(result.optString("issue")))allowance();
                    break;
                default:if(change)complete(UNKNOWN);else problem("Search unavailable. Check Wizarrd.",back);
            }
        },e->{
            if(change)complete(UNKNOWN);
            else if(e instanceof Connect.Failure&&((Connect.Failure)e).status<=403)failed(e);
            else problem("Check your connection and try again.",back);
        });
    }
    private void problem(String message,Runnable back){
        header("Request unavailable",back);content();note(message);button(list,"Return",false,back);
    }
    private void complete(String message){
        tab="activity";notice=message;restore="";refresh();
    }
}

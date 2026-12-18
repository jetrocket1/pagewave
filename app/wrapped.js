'use strict';
const Wrapped=(()=>{
  const top=map=>[...map].sort((a,b)=>b[1]-a[1])[0]?.[0]||'—';
  const add=(map,k,n)=>{if(k&&n>0)map.set(k,(map.get(k)||0)+n);};
  const dayName=date=>new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long'});
  function report(activity,books,prefix){
    const byId=new Map(books.map(b=>[b.id,b]));
    const authors=new Map(),voices=new Map(),worlds=new Map(),hours=new Map(),week=new Map(),days=new Map();
    let total=0,longest=0,finished=0;
    function entry(date){
      if(!days.has(date))days.set(date,{date,seconds:0,titles:[],completed:[]});
      return days.get(date);
    }
    for(const [date,n] of Object.entries(activity.days||{})){
      if(!date.startsWith(prefix)||!n)continue;
      total+=n;entry(date).seconds=n;
      add(week,dayName(date),n);
    }
    for(const [date,row] of Object.entries(activity.records||{})){
      if(!date.startsWith(prefix))continue;
      longest=Math.max(longest,row.max||0);
      row.hours.forEach((n,h)=>add(hours,String(h).padStart(2,'0')+':00',n));
      for(const [id,n] of Object.entries(row.books)){
        const b=byId.get(id);if(!b)continue;
        add(authors,b.author,n);add(voices,b.narrator,n);add(worlds,b.series,n);
        entry(date).titles.push(b.title);
      }
    }
    for(const [id,record] of Object.entries(activity.completed||{})){
      for(const date of Object.values(record)){
        if(!date.startsWith(prefix))continue;
        finished++;entry(date).completed.push(byId.get(id)?.title||'Book removed');
      }
    }
    const timeline=[...days.values()].sort((a,b)=>b.date.localeCompare(a.date));
    return {total,finished,longest,timeline,author:top(authors),narrator:top(voices),world:top(worlds),
      active:timeline.filter(d=>d.seconds>0).length,weekday:top(week),hour:top(hours)};
  }
  function fields(r,names){
    const rows=[['Favourite day',r.weekday],['Listening hour',r.hour],['Longest session',r.longest?listeningTime(r.longest):'—']];
    if(names)rows.push(['Top author',r.author],['Top narrator',r.narrator],['Most visited series',r.world]);
    return rows;
  }
  function card(r,label,names){
    const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=1800;
    const c=canvas.getContext('2d'),paper='#fff2d7',accent='#ffd089';
    const sky=c.createLinearGradient(0,0,800,1800);
    sky.addColorStop(0,'#143634');sky.addColorStop(1,'#0b202c');c.fillStyle=sky;c.fillRect(0,0,1440,1800);
    function line(text,x,y,size,colour,face='Segoe UI',width=1210){
      c.fillStyle=colour;c.font=size+'px '+face;
      let s=String(text).slice(0,120);
      if(c.measureText(s).width>width){
        while(s&&c.measureText(s+'…').width>width)s=s.slice(0,-1);
        s+='…';
      }
      c.fillText(s,x,y);
    }
    line('PAGEWAVE     /     WRAPPED',110,145,39,accent);
    line(label,110,300,108,paper,'Georgia');
    c.fillStyle=accent;c.beginPath();c.arc(1150,470,134,0,Math.PI*2);c.fill();
    for(let i=0;i<5;i++){
      c.fillStyle=['#4f9683','#398074','#286760','#1d5151','#103639'][i];
      const y=470+i*50;c.beginPath();c.moveTo(0,y);
      c.bezierCurveTo(490,y-220+i*36,810,y+280-i*40,1440,y-70);
      c.lineTo(1440,790);c.lineTo(0,790);c.fill();
    }
    line(listeningTime(r.total)+' listened',110,900,95,paper,'Georgia');
    line(r.finished+' finished   /   '+r.active+' listening day'+(r.active===1?'':'s'),110,986,48,accent);
    fields(r,names).forEach(([k,v],i)=>{
      const y=1130+i*102;
      line(k,110,y,40,'#b2d8ce');line(v,562,y,48,paper,'Georgia',760);
    });
    return canvas;
  }
  function show(year){
    modal('Pagewave Wrapped','<section id="wrapped"><div class="wrapChoices"><b>'+year+'</b><select id="wrapMonth" aria-label="Wrapped period"><option value="">Whole year</option>'+
      Array.from({length:12},(_,i)=>'<option value="-'+String(i+1).padStart(2,'0')+'">'+monthName(i)+'</option>').join('')+
      '</select><button type="button" class="secondary" data-jr="share">More cards</button><button class="primary" type="button" id="wrapSave">Save PNG</button></div>'+
      '<label class="turnChoice"><input id="wrapNames" type="checkbox">Include author, narrator and series in PNG</label>'+
      '<div id="wrapReport" aria-live="polite"></div><p role="status" id="wrapStatus"></p><h3>Listening journal</h3><div id="wrapHistory"></div></section>');
    const input=$('wrapMonth'),save=$('wrapSave'),status=$('wrapStatus'),names=$('wrapNames');
    let r;
    function refresh(){
      r=report(state.activity,state.books,year+input.value);
      status.textContent='';
      const empty=!r.timeline.length;
      save.disabled=empty;
      $('wrapReport').innerHTML='<div class="wrapHero"><strong>'+listeningTime(r.total)+'</strong><span>'+r.finished+' finished · '+r.active+' listening day'+(r.active===1?'':'s')+'</span></div>'+
        (empty?'<p>Start listening to fill this page.</p>':'<dl>'+fields(r,true).map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>')+
        '<small>Favourites use listening time. Detailed history starts with v6.1.'+(state.trackingPaused?' Tracking is paused.':'')+'</small>';
      $('wrapHistory').innerHTML=r.timeline.map(d=>'<article><b>'+new Date(d.date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'})+' · '+listeningTime(d.seconds)+'</b><div>'+
        esc(d.titles.join(' · '))+(d.completed.length?'<strong>Finished · '+esc(d.completed.join(', '))+'</strong>':'')+'</div></article>').join('');
    }
    input.onchange=refresh;refresh();
    save.onclick=async()=>{
      save.disabled=true;input.disabled=true;
      try{
        const label=(input.value?input.selectedOptions[0].textContent+' ':'')+year;
        const png=card(r,label,names.checked).toDataURL('image/png').split(',')[1];
        if(await call('saveCard',{png}))status.textContent='PNG saved to your PC.';
      }catch{status.textContent='Could not save this card. Please try again.';}
      finally{save.disabled=false;input.disabled=false;}
    };
  }
  return {report,show};
})();
if(typeof module!=='undefined')module.exports=Wrapped;

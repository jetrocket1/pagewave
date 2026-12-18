'use strict';

// Recommendations are local to the active listener. Keep later volumes out
// of the suggestions until the listener reaches them.
function recommendations(books,lead,groups){
  const eligible=new Set(groups.map(g=>g.next));
  const scores=new Map(),keys=['author','genre','narrator'];
  const token=(b,k)=>b[k]&&k+':'+String(b[k]).trim().toLowerCase();
  for(const b of books){
    if(b.dnf||!(b.done||b.fav||b.played||b.rating))continue;
    for(const k of keys){
      const t=token(b,k);
      if(t)scores.set(t,(scores.get(t)||0)+(b.fav?4:1)+(b.rating||0));
    }
  }
  const score=b=>keys.reduce((n,k)=>n+(scores.get(token(b,k))||0),0)+(b.fav?5:0);
  return books.filter(b=>b!==lead&&!b.done&&!b.dnf&&!b.pos&&(!b.series||eligible.has(b)))
    .sort((a,b)=>score(b)-score(a)||b.added-a.added);
}
function colours(base,rgb){
  if(!rgb)return base;
  const hex=a=>'#'+a.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
  const tint=(floor,gain)=>hex(rgb.map(v=>floor+gain*v));
  return {...base,paper:tint(15,.065),controls:tint(29,.085),pine:tint(9,.042),
    green:tint(159,.37),gold:tint(159,.37)};
}
function plainSynopsis(html){
  return html.slice(0,24000).replace(/<[^>]*>/g,' ').replace(/&(amp|quot|lt|gt|nbsp|#39);/g,
    (_,k)=>({amp:'&',quot:'"',lt:'<',gt:'>',nbsp:' ','#39':"'"})[k]).replace(/\s+/g,' ').trim().slice(0,6000);
}
if(typeof module!=='undefined')module.exports={recommendations,colours,plainSynopsis};
if(typeof document!=='undefined')window.Edition=(()=>{
  const dock=$('seek').parentElement;
  new ResizeObserver(()=>{
    if(!$('seek').offsetWidth||document.body.classList.contains('expanded'))return;
    dock.style.setProperty('--waveLeft',$('seek').offsetLeft+'px');
    dock.style.setProperty('--waveWidth',$('seek').offsetWidth+'px');
  }).observe($('seek'));
  let lastQueue;
  const markers=document.createElement('div');
  markers.id='dockChapters';
  markers.setAttribute('aria-hidden','true');
  dock.append(markers);
  function ticks(b,range,chapters){
    markers.hidden=!!range.local||state.playerOptions?.overview===false;
    if(markers.hidden||lastQueue===chapters)return;
    lastQueue=chapters;
    let last=0;
    const points=[];
    for(const chapter of chapters){
      if(chapter.at-last<b.duration/70||!b.duration)continue;
      last=chapter.at;
      const tick=document.createElement('i');
      tick.style.left=100*last/b.duration+'%';
      points.push(tick);
    }
    markers.replaceChildren(...points);
  }
  const bell=$('activityBell');
  bell.innerHTML=icon('bell');
  let sampled='',rgb=null,artOwner;
  function art(b){
    const src=b?.customCover||b?.cover||'';
    if(sampled===src&&artOwner===state)return;
    sampled=src;artOwner=state;rgb=null;
    function paint(){
      if(state.look?.scheme==='Adaptive'&&!(dialog.open&&dialog.querySelector('#lookPanel')))applyLook();
    }
    paint();
    if(!src)return;
    const owner=state;
    call('coverTint',{src}).then(tint=>{
      if(sampled!==src||state!==owner||!tint)return;
      rgb=tint;
      paint();
    }).catch(()=>{}); // Use the default palette for unreadable or monochrome artwork.
  }
  const goal=p=>Math.max(1,Math.min(1440,Math.round(p.dailyMinutes)||30));
  function greeting(p){
    const minutes=Math.floor((state.activity.days[Library.dayKey(new Date())]||0)/60);
    return '<div class="edToday"><span>'+(state.trackingPaused?'Tracking paused':
      minutes+' of '+goal(p)+' min today')+'</span>'+(state.trackingPaused?'':'<progress aria-label="Daily goal" max="'+goal(p)+'" value="'+minutes+'"></progress>')+'</div>';
  }
  function refreshGoal(lead){
    const bar=lead.querySelector('.edToday progress');
    if(!bar)return;
    const minutes=Math.floor((state.activity.days[Library.dayKey(new Date())]||0)/60);
    if(bar.getAttribute('value')!==String(minutes)){
      bar.value=minutes;
      bar.previousElementSibling.textContent=minutes+' of '+bar.max+' min today';
    }
  }
  const picks=(books,lead)=>recommendations(books,lead,Library.seriesGroups(books));
  function seriesPicks(groups,lead){
    const latest=g=>Math.max(...g.books.map(b=>b.played||0));
    return groups.sort((a,b)=>latest(b)-latest(a)).map(g=>g.next||g.books.at(-1))
      .filter(b=>b!==lead);
  }
  function home(lead){
    art(current()||lead);
    const series=document.querySelector('[data-home=series]');
    const next=series?.nextElementSibling;
    const count=series?.querySelectorAll('.homeStrip>div').length;
    if(next?.dataset.home==='picks'&&count<=2){
      const split=document.createElement('div');
      split.className='edSplit';split.style.setProperty('--seriesCount',count);
      series.before(split);split.append(series,next);
    }
  }
  const action=(id,label,symbol,primary=false)=>'<button type="button" class="'+(primary?'primary':'secondary')+'" data-ed="'+id+'">'+icon(symbol)+esc(label)+'</button>';
  function releases(){
    const dates=Explore.upcoming().slice(0,6);
    if(!dates.length)return '';
    return '<section class="homeGroup"><div class="homeHead"><h2>Coming soon</h2>'+action('calendar','Calendar','calendar')+
      '</div><div class="edDates">'+dates.map(d=>'<button data-ed="calendar"><time>'+esc(new Date(d.date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}))+
      '</time><strong>'+esc(d.title)+'</strong><small>'+esc(d.author||d.series||'')+'</small></button>').join('')+'</div></section>';
  }
  function strip(list){
    return '<div class="homeStrip">'+list.map(b=>'<div data-id="'+esc(b.id)+'"><button type="button" class="homeCover" data-do="details" aria-label="Open '+esc(b.title)+'">'+cover(b)+
      '</button><button type="button" data-do="details">'+esc(b.title)+'</button><small>'+esc(b.author||b.series||'')+'</small></div>').join('')+'</div>';
  }
  function discover(){
    const area=$('collection');
    $('tools').hidden=$('add').hidden=$('search').closest('label').hidden=true;
    $('heading').textContent=$('heading').title='Discover';
    area.className='dashboard edDiscover';
    const list=picks(state.books,current());
    area.innerHTML='<div class="edExplorer">'+(ownerActive()?'<button class="primary" data-do="wizFind">'+icon('search')+'Find a book</button>'+
      action('missing','Missing books','series')+action('epubs','EPUBs','chapters'):'')+
      action('calendar','Release calendar','calendar')+action('following','Follow authors','heart')+'</div>'+
      (list.length?'<section class="homeGroup"><div class="homeHead"><h2>Picked for you</h2>'+action('dna','Listening profile','stats')+'</div>'+strip(list)+'</section>':
       '<div class="welcome"><img src="shelf.svg" alt=""><h2>Looking for your next listen?</h2><p>Add unread books to see recommendations here.</p></div>')+
      releases()+(state.books.length?'<section class="homeGroup"><h2>Recently added</h2>'+strip([...state.books].sort((a,b)=>b.added-a.added).slice(0,12))+'</section>':'');
  }
  function details(b){
    const visits=(state.activity.visits||[]).filter(v=>v.book===b.id);
    const group=b.series&&Library.seriesGroups(state.books).find(g=>g.books.includes(b));
    const others=group?group.books.slice(group.books.indexOf(b)+1):[];
    const related=[...new Set([...others,...state.books.filter(x=>x!==b&&x.author&&x.author===b.author)])].slice(0,5);
    return '<div class="edFacts"><progress aria-label="Book progress" max="100" value="'+percent(b)+'"></progress>'+
      '<span>'+left(b)+'</span>'+(visits.length?'<span>'+duration(visits.reduce((s,v)=>s+v.seconds,0))+' tracked in '+visits.length+(visits.length===1?' session':' sessions')+'</span>':'')+
      (b.genre?'<span>'+esc(b.genre)+'</span>':'')+'</div>'+
      (b.synopsis?'<details class="edSynopsis"><summary>About this book</summary><p>'+esc(b.synopsis)+'</p></details>':'')+
      (related.length?'<details class="edSynopsis"><summary>'+(others.length?'Next in the series & related books':'More by this author')+'</summary>'+strip(related)+'</details>':'');
  }
  function series(g,done){
    const b=g.next||g.books.at(-1);
    const missing=missingVolumes(g.books);
    return '<div class="edSeries"><div aria-hidden="true">'+cover(b)+'</div><div><strong>'+esc(g.name)+'</strong><small>'+
      Math.round(100*done/g.books.length)+'% of your collection finished</small><progress max="'+g.books.length+'" value="'+done+'" aria-label="Series progress"></progress></div>'+
      (g.next?'<button class="primary" data-label="'+(done||b.pos?'Continue series':'Start series')+'" data-do="play" data-id="'+esc(b.id)+'">'+icon(isPlaying(b)?'pause':'play')+(isPlaying(b)?'Pause':done||b.pos?'Continue series':'Start series')+'</button>':'')+
      (missing.length?'<div class="edGhost">'+missing.slice(0,12).map(n=>'<span title="Missing volume">#'+esc(n)+'</span>').join('')+
      (ownerActive()?action('missing','Find missing','search'):'')+'</div>':'')+'</div>';
  }

  // Ephemeral notifications must never migrate to another profile or server.
  const inbox=new WeakMap();
  function feed(){
    const account=ownerActive()?state.absSync?.account:null;
    if(!inbox.has(state)||inbox.get(state).account!==account)
      inbox.set(state,{account,rows:[],events:[],seen:new Set()});
    return inbox.get(state);
  }
  function events(){
    const f=feed(),out=[];
    if(ownerActive()){
      for(const [index,button] of [...document.querySelectorAll('.rqRack button')].entries())
        out.push({title:'Book search',detail:button.textContent,id:'search',index});
      for(const row of f.rows)out.push({title:row.ready?'Ready to import':row.status,
        detail:row.title,id:'activityList',value:row.progress});
    }
    if(updateInfo?.available)out.push({title:'Update available',detail:'Pagewave '+updateInfo.latest,id:'update'});
    return out.concat(f.events);
  }
  function badge(){
    if(!listener||switchingListener)return;
    const n=events().length;
    for(const button of document.querySelectorAll('[data-ed=activity]')){
      button.dataset.count=n?String(n):'';
      button.setAttribute('aria-label',n?'Activity centre, '+n+' items':'Activity centre');
    }
    if(dialog.open&&$('edFeed'))drawFeed();
  }
  function event(title,detail,id=''){
    if(!listener||switchingListener||!detail)return;
    const f=feed();
    f.events=f.events.filter(e=>e.title!==title||e.detail!==detail);
    f.events.unshift({title,detail,id,key:uid()});
    f.events.length=Math.min(30,f.events.length);
    badge();
  }
  function notice(msg){
    if(typeof msg==='string'&&/failed|unavailable|could not|offline|unable to|disconnected|sync error/i.test(msg))
      event('Needs attention',msg);
  }
  function transfers(rows){
    const f=feed();
    const next=rows.map(({title,status,progress,ready})=>({title,status,progress,ready}));
    if(JSON.stringify(next)!==JSON.stringify(f.rows)){f.rows=next;badge();}
  }
  function epubs(matches){
    const f=feed(),fresh=matches.filter(r=>!f.seen.has(r.item||r.title));
    for(const r of fresh)f.seen.add(r.item||r.title);
    if(fresh.length)event('EPUB matches',fresh.length+' books to review','epubs');
  }
  function drawFeed(){
    const node=$('edFeed'),active=document.activeElement;
    const index=[...node.querySelectorAll('button')].indexOf(active);
    const list=events();
    node.innerHTML=list.map(e=>'<div><button type="button" data-ed="'+e.id+'" '+(e.id?'':'disabled')+' data-index="'+(e.index??'')+'"><strong>'+
      esc(e.title)+'</strong><span>'+esc(e.detail||'')+'</span>'+(Number.isFinite(e.value)?
        '<progress max="1" aria-label="Download progress" value="'+e.value+'"></progress>'+Math.floor(100*e.value)+'%':'')+'</button>'+
      (e.key?'<button type="button" class="icon" aria-label="Dismiss" data-ed="dismiss" data-key="'+e.key+'">×</button>':'')+'</div>').join('')||
      '<p>All caught up. New searches, downloads and updates will appear here.</p>';
    $('edClear').disabled=!feed().events.length;
    if(index>=0)(node.querySelectorAll('button')[index]||dialog.querySelector('button'))?.focus({preventScroll:true});
  }
  function activity(){
    modal('Activity centre','<div class="edExplorer">'+(ownerActive()?action('activityList','Downloads & imports','download')+
      action('epubs','EPUBs','chapters'):'')+'<button type="button" id="edClear" data-ed="clear">Clear completed</button></div><div id="edFeed"></div>');
    drawFeed();
  }
  function syncStatus(config,error){
    if(!ownerActive()||state.absSync!==config)return;
    if(error)event('Sync paused',error,'connect');
    const node=$('edConnection');
    node.hidden=false;
    node.textContent=error?'Sync paused':config.last?'Audiobookshelf synced':'Check connection';
    node.title=error||('Last sync · '+new Date(config.last).toLocaleString());
  }
  const observer=new MutationObserver(records=>{
    if(records.some(r=>r.target.parentElement?.closest('.rqRack')||r.target.matches?.('.rqRack')||
      [...r.addedNodes,...r.removedNodes].some(el=>el.matches?.('.rqRack'))))badge();
  });
  observer.observe(document.body,{childList:true,subtree:true,characterData:true});
  async function health(report,current){
    const account=state.absSync.account;
    const row=document.createElement('p');row.className='hint';row.textContent='Checking Prowlarr and VPN…';report.append(row);
    let data;
    try{data=await call('wizRelease',{kind:'abs',account,action:'searchHealth'});}catch{}
    if(!current()||!ownerActive()||state.absSync?.account!==account)return;
    row.textContent=data?.manager?'Prowlarr · '+data.manager+' · '+data.latency+' ms   /   VPN · '+(data.vpn||'unknown'):
      'Prowlarr and VPN status unavailable. Check the Wizarrd pairing.';
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-ed]');
    if(!el)return;
    const id=el.dataset.ed;
    if(id==='activity')return activity();
    if(id==='clear'||id==='dismiss'){
      const f=feed();f.events=f.events.filter(x=>id==='dismiss'&&x.key!==el.dataset.key);return badge();
    }
    if(dialog.open)dialog.close();
    if(id==='calendar'||id==='dna')return Explore.open(id);
    if(id==='following'){Explore.open('calendar');return Explore.follow();}
    if(id==='update')return showUpdates();
    if(!ownerActive())return;
    if(id==='connect')return connections();
    if(id==='search')return document.querySelectorAll('.rqRack button')[Number(el.dataset.index)]?.click();
    if(['activityList','missing','epubs'].includes(id)){
      navigate('series');
      el.dataset.view=id==='activityList'?'activity':id;
      MissingBooks.action('seriesView',el);
    }
  });
  return {home,syncStatus,refreshGoal,ticks,goal,greeting,seriesPicks,picks,discover,releases,series,details,art,
    adaptive:base=>colours(base,artOwner===state?rgb:null),plain:plainSynopsis,health,notice,badge,event,transfers,epubs};
})();

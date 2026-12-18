'use strict';
const libraryPages=['all','progress','series','finished','dnf','explore'];
for(const n of Library.ratingValues)$('ratingFilter').add(new Option(n+(n===1?' star':' stars'),String(n)),1);
const filterInputs=Array.from($('libraryFilters').querySelectorAll('input,select'));
$('libraryPages').innerHTML=libraryPages.map((id,i)=>'<button data-do="nav" data-id="'+id+'">'+
  ['All books','In progress','Series','Finished','DNF','Explore'][i]+'</button>').join('')+
  '<button id="libraryFind" data-do="wizFind" aria-haspopup="dialog" hidden>'+icon('search')+'Find a book</button>';
function updateLibraryTabs(){
  $('libraryPages').hidden=!libraryPages.includes(page);
  $('libraryFind').hidden=!ownerActive();
  for(const btn of $('libraryPages').children){
    if(btn.dataset.id===page)btn.setAttribute('aria-current','page');
    else btn.removeAttribute('aria-current');
  }
  $('filterTags').hidden=true;
}
function clearBookFilters(targets=filterInputs){
  for(const input of targets){
    if(input.type==='checkbox')input.checked=false;
    else input.value='';
  }
}
function bookFilters(books,typing=false){
  if(!typing)for(const [field,label] of [['author','All authors'],['series','All series']]){
    const select=$(field+'Filter'),old=select.value;
    const names=new Set(books.map(b=>b[field]).filter(Boolean));
    select.replaceChildren(new Option(label,''),...[...names].sort(Library.compare).map(name=>new Option(name,name)));
    if(names.has(old))select.value=old;
  }
  const narrator=typing?$('narratorFilter').value:updateNarrators(books);
  const active=filterInputs.filter(el=>el.type==='checkbox'?el.checked:el.value);
  const tags=$('filterTags');
  tags.hidden=!active.length;
  tags.replaceChildren(...active.map(el=>{
    const btn=document.createElement('button');
    const label=el.selectedOptions?.[0]?.textContent||el.parentElement.textContent.trim();
    btn.title='Remove '+label;
    btn.setAttribute('aria-label',btn.title);
    btn.innerHTML='<span>'+esc(label)+'</span>'+icon('close');
    btn.onclick=()=>{clearBookFilters([el]);render();$('openFilters').focus();};
    return btn;
  }));
  $('openFilters').lastChild.textContent=active.length?'Filters ('+active.length+')':'Filters';
  const {author,series,rating,length,source,epub,fav}=Object.fromEntries(active.map(el=>[el.id.replace('Filter',''),el.value]));
  return b=>(!author||b.author===author)&&(!series||b.series===series)&&
    (!rating||(b.rating||0)===Number(rating))&&(!epub||b.reader?.epub)&&(!fav||b.fav)&&
    (!narrator||(narrator===':missing:'?!Library.narrators(b).length:Library.narrators(b).some(n=>n.toLowerCase()===narrator)))&&
    (!length||length===(b.duration<18000?'short':b.duration<=54000?'medium':'long'))&&
    (!source||source===b.provider||source===(!b.remote?'local':b.offline?'download':'stream'));
}
for(const input of filterInputs)input.onchange=()=>{render();$('collection').scrollTop=0;};
$('resetFilters').onclick=()=>{clearBookFilters();render();};
$('libraryFilters').addEventListener('toggle',async e=>{
  if(e.newState!=='open')return;
  if(!state.books.some(b=>b.remote&&!b.provider))return;
  try{
    const sources=await call('summary');
    for(const b of state.books)if(b.remote&&!b.provider)b.provider=sources.find(a=>b.remote.startsWith(mediaRoot+a.key+'/'))?.kind;
    if($('libraryFilters').matches(':popover-open'))render();
  }catch{ /* Disconnected libraries can still filter by download status. */ }
});

const homeWidgets={current:'Continue listening',series:'Your series',picks:'Picked for you',progress:'In progress',releases:'Coming soon',journey:'Reading journey',added:'Recently added',fav:'Favourites',queue:'Play queue'};
function homeLayout(){
  const pref=state.dashboard||{};
  const order=[...new Set([...(pref.order||[]),...Object.keys(homeWidgets)])].filter(id=>Object.hasOwn(homeWidgets,id));
  return {...pref,order,hidden:[...(pref.hidden||['fav','queue'])],name:pref.name||'',tone:Welcome.profile(pref).tone};
}
function homePreferences(){
  const draft=homeLayout();
  modal('Customise Home',field('Display name','name',draft.name,false)+
    '<label class="field">Pagewave personality<select id="homeTone">'+Welcome.tones.map(t=>'<option>'+t+'</option>').join('')+'</select></label><small id="tonePreview"></small>'+
    '<label class="turnChoice"><input id="suggest" type="checkbox" '+(draft.suggest===false?'':'checked')+'> Suggest a listen for the time I have</label>'+
    '<label class="turnChoice"><input id="byVoice" type="checkbox" '+(draft.byVoice?'checked':'')+'> Remember speed by narrator</label>'+
    '<label class="field">Daily goal (minutes)<input type="number" id="dailyMinutes" min="1" max="1440" required value="'+Edition.goal(draft)+'"></label>'+
    Rooms.options(draft)+
    '<label class="field">Open at startup<select id="homeStart"><option value="home">Home</option><option value="all">My Library</option><option value="case">My bookcase</option></select></label>'+
    '<div id="homeRows"></div><small>Empty sections stay hidden until you have books for them.</small>','Save',form=>{
      if(draft.order.every(k=>draft.hidden.includes(k))){toast('Choose at least one Home section.');return false;}
      draft.dailyMinutes=Number($('dailyMinutes').value);
      draft.name=form.get('name').trim().slice(0,48);
      draft.suggest=$('suggest').checked;draft.byVoice=$('byVoice').checked;
      draft.room=$('roomScene').value;draft.night=$('nightLight').checked;
      if(draft.room==='photo'&&!draft.wallpaper){toast('Choose a wallpaper first.');return false;}
      draft.tone=$('homeTone').value;
      state.dashboard=draft;
      state.startView=$('homeStart').value;
      if(state.bookcase)state.bookcase.home=state.startView==='case';
      if(state.startView==='case'&&!state.bookcase)state.bookcase={...newBookcase(),home:true};
    });
  Rooms.setup(draft);
  $('homeTone').value=draft.tone;
  $('homeTone').onchange=()=>$('tonePreview').textContent=Welcome.line($('homeTone').value,{pos:1,duration:10});
  $('homeTone').onchange();
  $('homeStart').value=state.bookcase?.home?'case':state.startView==='home'?'home':'all';
  function draw(){
    $('homeRows').innerHTML=draft.order.map((key,i)=>{
      const move=(step,label,symbol,disabled)=>'<button type="button" class="icon" aria-label="'+label+' '+homeWidgets[key]+'" data-step="'+step+'" '+(disabled?'disabled':'')+'>'+icon(symbol)+'</button>';
      return '<div data-widget="'+key+'"><label><input type="checkbox" '+(draft.hidden.includes(key)?'':'checked')+'> '+homeWidgets[key]+'</label>'+
        move(-1,'Move up','earlier',i===0)+move(1,'Move down','later',i===draft.order.length-1)+'</div>';
    }).join('');
  }
  draw();
  $('homeRows').onchange=e=>{
    const id=e.target.closest('[data-widget]').dataset.widget;
    draft.hidden=draft.hidden.filter(k=>k!==id);
    if(!e.target.checked)draft.hidden.push(id);
  };
  $('homeRows').onclick=e=>{
    const btn=e.target.closest('[data-step]');
    if(!btn)return;
    const key=btn.parentElement.dataset.widget,index=draft.order.indexOf(key);
    draft.order.splice(index,1);draft.order.splice(index+Number(btn.dataset.step),0,key);draw();
    const row=$('homeRows').querySelector('[data-widget="'+key+'"]');
    (row.querySelector('[data-step="'+btn.dataset.step+'"]:enabled')||row.querySelector('button:enabled')).focus();
  };
}
function renderHome(){
  const books=state.books,pref=homeLayout(),area=$('collection');
  const hour=new Date().getHours();
  $('heading').textContent=Welcome.greeting(pref.name||(listener?.name==='Owner'?'':listener?.name),hour);
  area.dataset.period=Welcome.period(hour);
  $('heading').title=$('heading').textContent;
  const listening=books.filter(Library.inProgress).sort((a,b)=>b.played-a.played);
  const recent=books.slice().sort((a,b)=>b.added-a.added);
  const transfer=audio.paused&&Welcome.handoff(listening[0]);
  const allSeries=Library.seriesGroups(books);
  const playing=current();
  let lead=transfer?listening[0]:playing&&(isPlaying(playing)||Library.inProgress(playing))?playing:listening[0];
  if(!lead){
    let latest=-Infinity;
    for(const group of allSeries){
      if(!group.next||Library.inProgress(group.next))continue;
      for(const b of group.books)if(b.done&&(b.played||0)>latest){
        latest=b.played||0;lead=group.next;
      }
    }
    lead??=recent.find(b=>!b.done&&!b.dnf);
  }
  const enabled=k=>!pref.hidden.includes(k);
  const series=enabled('series')?Edition.seriesPicks(allSeries,lead):[];
  const shown=new Set(series.slice(0,12));
  const picks=enabled('picks')?recommendations(books,lead,allSeries).filter(b=>!shown.has(b)):[];
  const groups={progress:listening.filter(b=>!enabled('current')||lead!==b),series,picks,added:recent,
    fav:enabled('fav')?books.filter(b=>b.fav):[],queue:enabled('queue')?state.upNext.map(book).filter(Boolean):[]};
  const link=(key,label)=>'<button '+(key==='queue'?'data-do="upNext"':'data-do="nav" data-id="'+key+'"')+'>'+label+icon('right')+'</button>';
  const jacket=b=>'<button class="homeCover" data-do="details" aria-label="Open '+esc(b.title)+'">'+cover(b)+'</button>';
  const row=(key,list)=>!list.length?'':'<section class="homeGroup" data-home="'+key+'"><div class="homeHead"><h2>'+homeWidgets[key]+'</h2>'+
    link(key==='picks'?'discover':key==='added'?'all':key,'See all')+'</div><div class="homeStrip">'+list.slice(0,12).map(b=>
    '<div data-id="'+esc(b.id)+'">'+jacket(b)+'<button data-do="details" title="'+esc(b.title)+'">'+esc(b.title)+'</button><small>'+
    esc(key==='series'?b.series+(b.volume!=null?' · Book '+b.volume:''):b.author||left(b))+'</small></div>').join('')+'</div></section>';
  area.className='dashboard';
  area.innerHTML=pref.order.filter(enabled).map(key=>{
    if(key==='releases')return Edition.releases();
    if(key==='current')return !lead?'':'<section class="homeLead" data-id="'+esc(lead.id)+'">'+jacket(lead)+
      '<div><h2>'+esc(lead.title)+'</h2><small>'+esc(transfer?'Last heard on '+transfer+' · '+clock(lead.pos):Welcome.line(pref.tone,lead))+'</small><span>'+esc([lead.author,lead.narrator&&'Narrated by '+lead.narrator].filter(Boolean).join(' · '))+
      '</span><div class="homeTrack"><progress max="100" aria-label="Book progress" value="'+percent(lead)+'"></progress><small>'+left(lead)+'</small></div>'+
      '<button class="primary" data-do="play">'+homePlayLabel(lead)+'</button> <button class="edMore" data-do="details">Book details'+icon('right')+'</button>'+Edition.greeting(pref)+'</div></section>';
    if(key==='journey'){
      const {seconds,finished}=Library.readingYear(state.activity,new Date().getFullYear());
      return '<section class="homeJourney"><div class="homeHead"><h2>Reading journey</h2>'+link('stats','Statistics')+'</div><div><b>'+finished.length+'</b> books this year <b>'+Math.floor(seconds/3600)+'h '+Math.floor(seconds/60)%60+'m</b> listened <b>'+Library.streaks(state.activity.days).current+'</b> day streak</div></section>';
    }
    return row(key,groups[key]);
  }).join('');
  Rooms.paint(pref,lead);
  Edition.home(lead);
  Habits.suggestions(area);
  if(!books.length||!area.childElementCount)area.innerHTML='<div class="welcome"><img src="shelf.svg" alt=""><h2>'+(books.length?'Choose your next listen':'Build your bookshelf')+'</h2><p>'+(books.length?'Browse your library or customise Home.':'Add your first audiobook to get started.')+'</p>'+link('all','Open library')+'</div>';
}
function homePlayLabel(b){
  return icon(isPlaying(b)?'pause':'play')+(isPlaying(b)?'Pause':Welcome.handoff(b)?'Continue here':b.pos?'Resume':'Play');
}
function refreshHome(b){
  const lead=document.querySelector('.homeLead');
  if(!lead||lead.dataset.id!==b.id){
    if(isPlaying(b)&&!state.dashboard?.hidden?.includes('current'))renderHome();
    return;
  }
  Edition.refreshGoal(lead);
  showProgress(lead.querySelector('.homeTrack'),b);
  const btn=lead.querySelector('[data-do=play]');
  if(btn.dataset.playing!==String(isPlaying(b))){
    btn.dataset.playing=String(isPlaying(b));btn.innerHTML=homePlayLabel(b);
    if(isPlaying(b))lead.querySelector('div>small').textContent=Welcome.line(homeLayout().tone,b);
  }
}
$('homeEdit').onclick=homePreferences;
function greetOnReturn(){
  Rooms.light();
  if(page==='home'&&!reading&&!dialog.open&&$('collection').dataset.period!==Welcome.period(new Date().getHours()))renderHome();
}
window.addEventListener('focus',greetOnReturn);
setInterval(greetOnReturn,60000);

// Move between the library views without requiring a mouse.
$('libraryPages').onkeydown=e=>{
  const buttons=Array.from($('libraryPages').children).filter(b=>!b.hidden);
  const i=buttons.indexOf(e.target);
  if(i<0||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
  const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:buttons.length-1}[e.key];
  if(!Number.isInteger(next))return;
  e.preventDefault();
  buttons[(next+buttons.length)%buttons.length].focus();
};

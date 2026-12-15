'use strict';

// Keep completion history across replays. A title contributes once per calendar year.
function completeBook(b){
  delete b.plan;
  if(state.trackingPaused)return;
  const key=Library.dayKey(new Date());
  const finishes=state.activity.completed[b.id]??={};
  finishes[key.slice(0,4)]??=key;
}
function undoCompletion(b){
  if(state.trackingPaused)return;
  const record=state.activity.completed[b.id];
  if(record)delete record[new Date().getFullYear()];
}
let statsYear=new Date().getFullYear();
function listeningTime(seconds){
  if(seconds>0&&seconds<1)return 'Under 1 sec';
  if(seconds<60)return Math.floor(seconds)+' sec';
  return (seconds>=3600?Math.floor(seconds/3600)+' hr ':'')+Math.floor(seconds/60%60)+' min';
}
function progressLine(label,value,goal,formatted,unit){
  const target=goal?'<small>of '+goal+' '+unit+'</small>':'';
  return '<div class="goal"><span>'+label+'</span><div><strong>'+formatted+'</strong> '+target+'</div>'+
    (goal?'<progress aria-label="'+label+' goal" max="'+goal+'" value="'+Math.min(goal,value)+'"></progress><small>'+
      (value>=goal?'Goal reached':Math.floor(value/goal*100)+'% of goal')+'</small>':'<small>No goal set</small>')+'</div>';
}
function trackingSettings(){
  modal('Reading statistics',`<div class="tracking">
    <label><input id="countTime" type="checkbox" ${state.trackingPaused?'':'checked'}>Record listening time and finished books</label>
    <p>Turn this off while testing. Pagewave still saves your place, bookmarks and library changes. Sessions you skip won’t be added later.</p>
    <button type="button" class="secondary" data-do="annualGoals">${icon('edit')}Annual goals for ${new Date().getFullYear()}</button>
    <button type="button" data-do="resetStats">Reset statistics…</button>
    <p>Clear listening history, streaks and completion totals for every year. Keep your annual goals and your library.</p>
    </div><div class="actions"><button type="button" class="primary" data-do="close">Done</button></div>`);
  $('countTime').onchange=e=>{
    measurePlayback(true);
    state.trackingPaused=!e.target.checked;
    measurePlayback();
    saved();
    if(page==='stats')showStatistics();
  };
}
function confirmReset(){
  modal('Reset all statistics?',`<p>Listening time, streaks and recorded finishes for every year will be erased. This can’t be undone.</p>
    <p class="resetNote">Your books, finished status, listening positions, ratings, bookmarks and goals will stay as they are.</p>
    <label class="turnChoice"><input type="checkbox" name="pause" ${state.trackingPaused?'checked':''}>Keep tracking paused after reset</label>`,'Reset statistics',data=>{
    measurePlayback(true);
    state.activity={days:{},completed:{},earlier:[],goals:state.activity.goals};
    state.trackingPaused=data.has('pause');
    statsYear=new Date().getFullYear();
    journeyMonth=journeyDay=null;
    measurePlayback();
    toast(state.trackingPaused?'Statistics reset. Tracking is paused.':'Statistics reset.');
  });
}
let journeyMonth=null,journeyDay=null,journeySort='latest';
const monthName=(i,style='long')=>new Date(statsYear,i,1).toLocaleDateString('en-GB',{month:style});
function showStatistics(){
  const container=$('collection');
  container.className='statistics';
  const {days,completed,goals}=state.activity;
  const years=new Set([new Date().getFullYear(),...Object.keys(days).map(k=>+k.slice(0,4)),
    ...Object.values(completed).flatMap(record=>Object.keys(record).map(Number)),...Object.keys(goals).map(Number)]);
  if(!years.has(statsYear))statsYear=new Date().getFullYear();
  container.innerHTML=`<div class="statHeading">
    <select id="statYear" aria-label="Statistics year">${[...years].sort((a,b)=>b-a).map(y=>'<option '+(y===statsYear?'selected':'')+'>'+y+'</option>').join('')}</select>
    <button data-do="tracking">${icon('settings')}${state.trackingPaused?'Tracking paused':'Tracking'}</button>
    <button data-do="wrapped">Wrapped</button>
    <button data-do="passport">${icon('chapters')}Passport</button>
    <button class="secondary" data-do="goals">${icon('edit')}Annual goals</button></div>
    <div id="activity">
      <section class="goals"><div id="goalLines"></div><div class="coastline" aria-hidden="true"></div></section>
      <div class="streaks"></div>
      <div class="history">
        <section class="yearGraph"><h3>Listening by month</h3><p id="yearNote"></p>
          <div class="months">${Array.from({length:12},(_,i)=>`<button data-month="${i}"><span class="bar"><i></i></span><small>${monthName(i,'short')}</small></button>`).join('')}</div>
        </section>
        <section class="dayGraph"><h3 id="monthLabel"></h3><p id="monthNote"></p>
          <div class="calendar"></div>
          <div class="calendarKey"><span data-level="1">Under 30m</span><span data-level="2">30m+</span><span data-level="3">1h+</span><span>Finished</span></div>
          <p id="dayNote" aria-live="polite"></p>
        </section>
      </div>
      <section id="journeyBooks"><div class="trailHeading"><h3>Books you finished</h3>
        <select id="finishFilter" aria-label="Filter finished books by month"><option value="">All year</option>${Array.from({length:12},(_,i)=>`<option value="${i}">${monthName(i)}</option>`).join('')}</select>
        <select id="finishSort" aria-label="Order finished books"><option value="latest">Latest first</option><option value="earliest">Earliest first</option><option value="rated">Highest rated</option></select></div>
        <div id="finishList"></div></section>
      <p class="totals"></p>
    </div>`;
  $('statYear').onchange=e=>{
    statsYear=+e.target.value;
    journeyMonth=journeyDay=null;
    refreshStatistics();
  };
  $('finishSort').value=journeySort;
  $('finishSort').onchange=e=>{journeySort=e.target.value;refreshStatistics();};
  const chooseMonth=m=>{
    journeyMonth=m;
    journeyDay=null;
    refreshStatistics();
  };
  $('finishFilter').onchange=e=>chooseMonth(e.target.value===''?null:+e.target.value);
  container.querySelector('.months').onclick=e=>{
    const btn=e.target.closest('[data-month]');
    if(btn)chooseMonth(journeyMonth===+btn.dataset.month?null:+btn.dataset.month);
  };
  container.querySelector('.calendar').onclick=e=>{
    const btn=e.target.closest('[data-day]');
    if(btn){
      journeyDay=journeyDay===+btn.dataset.day?null:+btn.dataset.day;
      refreshStatistics();
    }
  };
  refreshStatistics();
}
function refreshStatistics(){
  const panel=$('activity');
  if(!panel)return;
  const {months,seconds,active,finished,distinct,total}=Library.readingYear(state.activity,statsYear);
  const goal=state.activity.goals[statsYear]||{};
  const streak=Library.streaks(state.activity.days);
  $('goalLines').innerHTML=progressLine('Books finished',finished.length,goal.books,finished.length,'books')+
    progressLine('Listening time',seconds/3600,goal.hours,listeningTime(seconds),'hours');
  const currentYear=statsYear===new Date().getFullYear();
  panel.querySelector('.streaks').innerHTML=`
    <div>${icon('phones')}<strong>${active}</strong>listening ${active===1?'day':'days'}</div>
    <div>${icon('waves')}<strong>${streak.current}</strong>day streak</div>
    <div>${icon('star')}<strong>${streak.longest}</strong>best streak</div>`;
  panel.querySelector('.totals').textContent=`All time · ${listeningTime(total)} listened · ${distinct} distinct ${distinct===1?'book':'books'} finished`;

  const peak=Math.max(...months.map(m=>m.seconds));
  const best=months.findIndex(m=>m.seconds===peak);
  const monthIndex=journeyMonth??(currentYear?new Date().getMonth():best);
  const month=months[monthIndex];
  $('yearNote').textContent=peak?`Most listening in ${monthName(best)} · ${listeningTime(peak)}`:
    state.trackingPaused?'Tracking is paused.':'Play a book to start tracking your time.';
  for(const btn of panel.querySelectorAll('[data-month]')){
    const i=+btn.dataset.month,m=months[i];
    const label=`${monthName(i)} · ${listeningTime(m.seconds)} · ${m.finishes.length} finished`;
    btn.title=label;
    btn.setAttribute('aria-label',label);
    btn.setAttribute('aria-pressed',i===journeyMonth);
    btn.classList.toggle('shown',i===monthIndex);
    btn.querySelector('i').style.height=(m.seconds?Math.max(4,m.seconds/peak*100):0)+'%';
  }
  $('monthLabel').textContent=monthName(monthIndex);
  $('monthNote').textContent=`${listeningTime(month.seconds)} · ${month.active} active ${month.active===1?'day':'days'} · ${month.finishes.length} finished`;
  const calendar=panel.querySelector('.calendar');
  if(calendar.dataset.key!==month.days[0].key){
    calendar.dataset.key=month.days[0].key;
    const offset=(new Date(statsYear,monthIndex,1).getDay()+6)%7;
    calendar.innerHTML=Array.from('MTWTFSS',letter=>`<span>${letter}</span>`).join('')+
      month.days.map((day,i)=>`<button data-day="${i}" ${i===0?'style="grid-column:'+(offset+1)+'"':''}>${i+1}</button>`).join('');
  }
  function dayLabel(day){
    const date=new Date(day.key+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
    return `${date} · ${listeningTime(day.seconds)}${day.finishes.length?' · '+day.finishes.length+' finished':''}`;
  }
  for(const btn of calendar.querySelectorAll('button')){
    const i=+btn.dataset.day,day=month.days[i];
    btn.title=dayLabel(day);
    btn.setAttribute('aria-label',btn.title);
    btn.setAttribute('aria-pressed',i===journeyDay);
    btn.dataset.level=day.seconds>=3600?3:day.seconds>=1800?2:day.seconds>0?1:0;
    btn.classList.toggle('hasFinish',day.finishes.length>0);
  }
  const day=month.days[journeyDay];
  $('dayNote').textContent=day?dayLabel(day):'Pick a day to see your listening time.';
  $('finishFilter').value=journeyMonth??'';
  const entries=day?day.finishes:journeyMonth===null?finished:month.finishes;
  const trail=$('finishList'),key=JSON.stringify([statsYear,journeySort,journeyMonth,journeyDay,entries]);
  if(trail.dataset.key===key)return;
  trail.dataset.key=key;
  const books=new Map(state.books.map(b=>[b.id,b]));
  const cards=entries.slice().sort((a,b)=>{
    if(journeySort==='rated'){
      const diff=(books.get(b.id)?.rating||0)-(books.get(a.id)?.rating||0);
      if(diff)return diff;
    }
    return (journeySort==='earliest'?1:-1)*a.date.localeCompare(b.date);
  }).map(({id,date})=>{
    const b=books.get(id);
    if(!b)return '';
    const when=new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
    return `<button data-do="details" data-id="${esc(id)}" title="${esc(b.title)}">${cover(b)}
      <span><small>${when}${b.rating?`<b>${icon('star')}${b.rating}</b>`:''}</small>
      <strong>${esc(b.title)}</strong><small>${esc(b.author||'Unknown author')}</small></span></button>`;
  }).join('');
  const filtered=day||journeyMonth!==null;
  const scope=day?(journeyDay+1)+' '+monthName(monthIndex,'short'):monthName(monthIndex);
  const summary=filtered?`<button id="clearDates">${scope} · Show all year ${icon('close')}</button>`:'';
  const empty=entries.length?'These books are no longer in your library.':filtered?'No books finished in this period.':
    state.trackingPaused?'Tracking is paused. Turn it back on to record new finishes.':'Finish a book to see its cover and completion date here.';
  trail.innerHTML=summary+(cards?`<div class="finishTrail">${cards}</div>`:`<p>${empty}</p>`);
  if(filtered)$('clearDates').onclick=()=>{
    journeyMonth=journeyDay=null;
    refreshStatistics();
    $('finishFilter').focus({preventScroll:true});
  };
}
function editGoals(year=statsYear){
  const target=state.activity.goals[year]||{};
  function input(name,label){
    return '<label class="field">'+label+'<input type="number" min="1" step="1" max="10000" name="'+name+'" value="'+(target[name]||'')+'"></label>';
  }
  modal(year+' goals',input('hours','Listening hours')+input('books','Books to finish')+
    '<small>Leave a field empty to remove its goal.</small>','Save goals',data=>{
    state.activity.goals[year]={books:+data.get('books'),hours:+data.get('hours')};
  });
}

function showSeries(query){
  const container=$('collection');
  const groups=Library.seriesGroups(state.books).filter(g=>g.name.toLowerCase().includes(query)||
    g.books.some(b=>[b.title,b.author,b.narrator].join(' ').toLowerCase().includes(query)));
  container.className='seriesList';
  if(!groups.length){
    container.innerHTML='<div class="seriesEmpty">'+icon('series')+'<h2>'+(query?'No matching series':'No series found yet')+'</h2><p>'+
      (query?'Try another title, author or series.':'Pagewave looks for series tags and titles like “River Road, Book 2”. Use Edit book to add a series and number yourself.')+
      '</p><button class="primary" data-do="'+(query?'clear':'all')+'">'+(query?'Clear search':'All books')+'</button></div>';
    return;
  }
  container.innerHTML=groups.map(g=>{
    const completed=g.books.filter(b=>b.done).length;
    return '<section class="sequence"><div class="seriesHeading"><h3>'+esc(g.name)+'</h3><small>'+completed+' of '+g.books.length+' finished</small>'+
      '<button class="seriesQueue" data-do="queueSeries" data-id="'+g.books[0].id+'" title="Queue unfinished volumes in reading order">'+icon('queue')+'Queue series</button></div>'+
      (missingVolumes(g.books).length?'<p class="seriesGaps">Missing volumes · '+missingVolumes(g.books).join(', ')+'</p>':'')+
      g.books.map(b=>'<article data-id="'+b.id+'"><span class="volume">'+(b.volume!=null?'#'+esc(b.volume):'—')+'</span>'+
      '<button class="seriesBook" data-do="details">'+cover(b)+'<div class="meta"><strong>'+esc(b.title)+'</strong><span>'+esc(b.author||'Unknown author')+'</span></div></button>'+
      '<div class="progress"><span>'+left(b)+'</span><progress aria-label="Listening progress" value="'+percent(b)+'" max="100"></progress></div>'+
      '<button data-do="play" class="'+(g.next===b?'primary':'icon')+'" title="'+(isPlaying(b)?'Pause':'Play')+' '+esc(b.title)+'">'+
      icon(isPlaying(b)?'pause':'play')+(g.next===b?(isPlaying(b)?'Pause':b.pos?'Resume':'Up next'):'')+'</button>'+
      '<button class="icon" data-do="edit" title="Edit book and series">'+icon('edit')+'</button></article>').join('')+'</section>';
  }).join('');
}

function applyAppearance(){
  document.body.dataset.paper=state.theme;
  applyLook();
  $('reader').style.setProperty('--measure',state.margin+'em');
  $('reader').style.setProperty('--pageWidth',(96-(44-state.margin)*1.25)+'%');
}
function appearance(){
  modal('EPUB reader','<div class="themes">'+paperChoices()+
    '</div><div class="readerPrefs"><label>Layout<select id="readerLayout"><option value="pages">Pages</option><option value="scroll">Scroll</option></select></label>'+
    '<label>Text size<select id="readerFont">'+Array.from({length:20},(_,i)=>'<option value="'+(15+i)+'">'+(15+i)+' px</option>').join('')+'</select></label>'+
    '</div><label class="marginLabel" for="margin">Side margins</label><input id="margin" type="range" min="0" max="22" value="'+(44-state.margin)+'">'+
    '<div class="marginEnds"><small>Narrow</small><small>Wide</small></div>'+
    '<label class="turnChoice"><input type="checkbox" id="turns" '+(state.turns?'checked':'')+'>Animate page turns</label>'+
    '<div class="actions"><button type="button" class="primary" data-do="close">Done</button></div>');
  $('turns').onchange=e=>{state.turns=e.target.checked;saved();};
  const anchor=reading?.b.reader.word;
  $('readerLayout').value=paged()?'pages':'scroll';
  $('readerLayout').onchange=e=>{
    $('readingMode').value=e.target.value;
    if(reading)$('readingMode').dispatchEvent(new Event('change'));
    else {state.readingMode=e.target.value;saved();}
  };
  $('readerFont').value=state.fontSize||21;
  $('readerFont').onchange=e=>{
    state.fontSize=+e.target.value;
    if(reading){
      rememberReading();
      $('reader').style.setProperty('--size',state.fontSize+'px');
      reflow(reading.b.reader.word);
    }
    saved();
  };
  fill($('margin'));
  $('margin').oninput=e=>{
    fill(e.target);
    state.margin=44-Number(e.target.value);
    if(reading){
      applyAppearance();
      reflow(reading.b.reader.follow?reading.b.reader.word:anchor);
    }
  };
  $('margin').onchange=saved;
}
function animateTurn(step){
  if(!paged()||!state.turns||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  leaf.getAnimations().forEach(a=>a.cancel());
  leaf.animate([{transform:'translateX('+(step<0?-14:14)+'px)',opacity:.65},
    {transform:'translateX(0)',opacity:1}],{duration:175,easing:'cubic-bezier(.2,.7,.2,1)'});
}

function selectedPassage(){
  const selection=window.getSelection();
  if(!selection||selection.isCollapsed||!selection.rangeCount)return null;
  const range=selection.getRangeAt(0);
  const node=range.startContainer.parentElement?.closest('p,h2');
  if(!node||node.parentElement!==prose||!prose.contains(range.endContainer))return null;
  const block=currentSection().blocks[Array.from(prose.children).indexOf(node)-1];
  const prior=block.text.slice(0,range.startOffset);
  return {section:reading.b.reader.section,word:block.at+(prior.match(/\S+\s+/g)||[]).length,
    excerpt:selection.toString().trim().slice(0,300)};
}
function passageExcerpt(doc,place){
  const part=doc.sections[place.section].blocks.findLast(p=>p.at<=place.word);
  const offset=Math.max(0,place.word-part.at-8);
  const text=part.text.split(/\s+/).slice(offset).join(' ');
  return (offset?'…':'')+text.slice(0,235)+(text.length>235?'…':'');
}
$('bookmark').onmousedown=e=>e.preventDefault();
async function addBookmark(note=''){
  const b=current();
  if(!b)return;
  remember();
  const at=b.pos,chapters=Library.chapters(b);
  const mark={id:uid(),created:Date.now(),at,chapter:chapters.findLast(c=>c.at<=at)?.title||b.title};
  if(note)mark.note=note;
  const epub=b.reader?.epub;
  if(epub){
    try{
        const active=reading?.b===b&&!mini;
        const doc=reading?.b===b?reading:await readDocument(epub);
      if(b.reader?.epub===epub){
        const selected=active?selectedPassage():null;
        if(active&&!b.reader.follow)rememberReading();
        const place=selected||(active&&!b.reader.follow?{section:b.reader.section,word:b.reader.word}:passageAt(b,doc,at,chapters));
        Object.assign(mark,{epub,section:place.section,word:place.word,excerpt:selected?.excerpt||passageExcerpt(doc,place)});
      }
    }catch{ /* If text is unavailable the audio bookmark is still useful. */ }
  }
  if(!book(b.id))return;
  (b.bookmarks??=[]).push(mark);
  b.bookmarks.sort((a,b)=>a.at-b.at);
  if(current()===b&&!playerInfo.hidden)updateBookOverview(b);
  saved();
  toast((mark.excerpt?'Passage and audio saved':'Audio bookmark saved')+' · '+clock(at));
}
function showMarks(b){
  const marks=b.bookmarks||[];
  const list=marks.length?marks.map(m=>'<div class="markRow" data-id="'+b.id+'" data-mark="'+m.id+'">'+
      '<button type="button" data-do="jumpMark" title="Go to bookmark"><strong>'+clock(m.at)+' · '+esc(m.chapter)+'</strong>'+
      (m.excerpt?'<span>'+esc(m.excerpt)+'</span>':'')+(m.note?'<em>'+esc(m.note)+'</em>':'')+'</button>'+
      (m.excerpt||m.note?'<button type="button" class="icon" data-do="quote" title="Create quote card">'+icon('card')+'</button>':'')+
      '<button type="button" class="icon" data-do="noteMark" title="Edit note">'+icon('edit')+'</button>'+
      '<button type="button" class="icon" data-do="deleteMark" title="Remove bookmark">'+icon('trash')+'</button></div>').join(''):
      '<p>Use the bookmark button in the player or press Ctrl+B. Select a passage in the reader first to save those words.</p>';
  modal('Bookmarks','<div class="bookmarks"><h3>'+esc(b.title)+'</h3>'+list+'</div><div class="actions"><button type="button" class="secondary" data-do="desk">'+icon('search')+'Search all bookmarks</button></div>');
}
async function jumpMark(b,mark){
  dialog.close();
  const linked=mark.epub&&b.reader?.epub===mark.epub;
  if(reading&&(!linked||reading.b!==b))leaveReader();
  if(linked)Object.assign(b.reader,{follow:false,section:mark.section,word:mark.word});
  start(b,mark.at,false);
  if(linked){
    if(reading?.b!==b)await openReader(b);
    else showSection(mark.section,mark.word);
    const node=prose.children[blockAt(mark.word)+1];
    node.classList.add('savedPassage');
    setTimeout(()=>node.classList.remove('savedPassage'),3500);
  }else if(mark.epub)toast('Audio restored. The original EPUB is no longer attached.');
  saved();
}
function featureAction(action,el,b){
  const id=el.closest('[data-mark]')?.dataset.mark;
  const mark=id&&b?.bookmarks?.find(m=>m.id===id);
  switch(action){
    case 'desk':openDesk();break;
    case 'plan':listeningPlan(b);break;
    case 'quote':quoteCard(b,mark,()=>showMarks(b));break;
    case 'wrapped':Wrapped.show(statsYear);break;
    case 'passport':readingPassport();break;
    case 'tracking':trackingSettings();break;
    case 'resetStats':confirmReset();break;
    case 'goals':editGoals();break;
    case 'appearance':rememberReading();appearance();break;
    case 'theme':
      state.theme=el.dataset.theme;
      if(reading)applyAppearance();
      saved();
      dialog.querySelectorAll('[data-theme]').forEach(t=>t.setAttribute('aria-pressed',t===el));break;
    case 'bookmark':addBookmark();break;
    case 'marks':showMarks(b);break;
    case 'jumpMark':jumpMark(b,mark).catch(()=>toast('Audio restored. Reattach the EPUB to read along.'));break;
    case 'noteMark':modal('Bookmark note',field('Note','note',mark.note,false),'Save',data=>{
      mark.note=data.get('note').trim();saved();showMarks(b);return false;
    });break;
    case 'deleteMark':modal('Remove bookmark?','<p>'+clock(mark.at)+' · '+esc(mark.chapter)+'</p>','Remove',()=>{
      b.bookmarks=b.bookmarks.filter(m=>m!==mark);saved();showMarks(b);return false;
    });break;
    default:return false;
  }
  return true;
}

'use strict';
function passportData(activity,books){
  const stamps=[];
  for(const b of books){
    for(const date of Object.values(activity.completed[b.id]||{}))stamps.push({b,date});
  }
  stamps.sort((a,b)=>b.date.localeCompare(a.date));
  const hours=Math.floor(Object.values(activity.days).reduce((a,b)=>a+b,0)/3600);
  const days=Library.streaks(activity.days).longest;
  const authors=new Set(stamps.map(x=>x.b.author?.trim().toLowerCase()).filter(Boolean)).size;
  const awards=[
    ['cup','First finish',stamps.length,1,'book'],
    ['moon','Night sky',hours,10,'hours'],
    ['beacon','Steady light',days,7,'days in a row'],
    ['compass','Explorer',authors,5,'authors'],
    ['','Well travelled',stamps.length,25,'books'],
    ['','Century club',hours,100,'hours']
  ].map(([kind,title,value,target,unit])=>({kind,title,value,target,unit,earned:value>=target}));
  return {stamps,awards};
}
function readingPassport(){
  const {stamps,awards}=passportData(state.activity,state.books);
  modal('Reading passport','<div id="passport"><div class="passTop">'+icon('chapters')+
    '<div><strong>'+stamps.length+' stamp'+(stamps.length===1?'':'s')+'</strong><span>'+awards.filter(x=>x.earned).length+' of '+awards.length+' achievements</span></div></div>'+
    Celebrate.collection()+'<div class="awardList">'+awards.map(a=>'<div class="award '+(a.earned?'earned':'')+'">'+
      (a.kind?ornamentArt(a.kind):icon('star'))+'<div><b>'+a.title+'</b><small>'+a.value+' / '+a.target+' '+a.unit+'</small>'+
      '<progress max="'+a.target+'" value="'+Math.min(a.target,a.value)+'"></progress><small>'+
      (a.kind?ornaments[a.kind][0]+(a.earned?' · Unlocked':' · Locked'):a.earned?'Earned':'In progress')+'</small></div></div>').join('')+
    '</div><p>Place your rewards in My bookcase → Add items → Decor.</p><h3>Travel log</h3><small>'+
      (state.trackingPaused?'Tracking is paused. ':'')+'One stamp per recorded book per year.</small><div class="stampList"></div></div>');
  const list=dialog.querySelector('.stampList');
  if(!stamps.length)list.textContent='Finish a book with tracking on to collect your first stamp.';
  for(const {b,date} of stamps){
    const btn=document.createElement('button');
    btn.type='button';
    btn.innerHTML='<span class="stamp">'+new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})+'</span>'+
      '<span class="meta"><strong>'+esc(b.title)+'</strong><small>'+esc(b.author)+'</small></span>'+icon('right');
    btn.onclick=()=>details(b);
    list.append(btn);
  }
}

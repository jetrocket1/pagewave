'use strict';

// Keep completion history across replays. A title contributes once per calendar year.
function completeBook(b){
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
    measurePlayback();
    toast(state.trackingPaused?'Statistics reset. Tracking is paused.':'Statistics reset.');
  });
}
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
    <button class="secondary" data-do="goals">${icon('edit')}Annual goals</button></div>
    <div id="activity"></div><section id="journeyBooks"></section>`;
  $('statYear').onchange=e=>{statsYear=+e.target.value;refreshStatistics();};
  refreshStatistics();
}
function refreshStatistics(){
  const panel=$('activity');
  if(!panel)return;
  const {days,completed,goals,earlier=[]}=state.activity;
  const finished=Object.entries(completed).filter(([,record])=>record[statsYear])
    .map(([id,record])=>({id,date:record[statsYear]})).sort((a,b)=>b.date.localeCompare(a.date));
  const allBooks=new Set([...earlier,...Object.keys(completed).filter(id=>Object.keys(completed[id]).length)]);
  const goal=goals[statsYear]||{};
  const streak=Library.streaks(days);
  const months=Array(12).fill(0);
  let total=0,activeDays=0;
  for(const [date,seconds] of Object.entries(days)){
    total+=seconds;
    if(+date.slice(0,4)===statsYear){
      months[+date.slice(5,7)-1]+=seconds;
      if(seconds>=1)activeDays++;
    }
  }
  const yearly=months.reduce((a,b)=>a+b,0);
  const peak=Math.max(1,...months);
  const chart=months.map((seconds,i)=>{
    const name=new Date(statsYear,i,1).toLocaleDateString('en-GB',{month:'short'});
    const label=name+' · '+listeningTime(seconds);
    return '<div title="'+label+'" aria-label="'+label+'"><div class="bar"><i style="height:'+
      (seconds?Math.max(5,seconds/peak*100):0)+'%"></i></div><small>'+name+'</small></div>';
  }).join('');
  panel.innerHTML=`<div class="goals">
    ${progressLine('Listening time',yearly/3600,goal.hours,listeningTime(yearly),'hours')}
    ${progressLine('Books completed',finished.length,goal.books,finished.length,'books')}
    <div class="coastline" aria-hidden="true"></div>
    </div>
    <div class="streaks">
      <div>${icon('phones')}<strong>${activeDays}</strong>listening ${activeDays===1?'day':'days'} in ${statsYear}</div>
      <div>${icon('waves')}<strong>${streak.current}</strong>day streak</div>
      <div>${icon('star')}<strong>${streak.longest}</strong>best streak</div>
    </div>
    <div class="history"><h3>Listening by month</h3><div class="months">${chart}</div></div>
    <p class="totals">All time · ${listeningTime(total)} listened · ${allBooks.size} distinct ${allBooks.size===1?'book':'books'} finished</p>`;
  const trail=$('journeyBooks'),key=JSON.stringify([statsYear,finished]);
  if(trail.dataset.key===key)return;
  trail.dataset.key=key;
  const books=new Map(state.books.map(b=>[b.id,b]));
  const cards=finished.map(({id,date})=>{
    const b=books.get(id);
    if(!b)return '';
    const day=new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
    return `<button data-do="details" data-id="${id}">${cover(b)}<span><small>${day}</small><strong>${esc(b.title)}</strong><small>${esc(b.author||'Unknown author')}</small></span></button>`;
  }).join('');
  trail.innerHTML=`<h3>Books you finished</h3>`+(cards?`<div class="finishTrail">${cards}</div>`:
    `<p>${finished.length?'The books you finished this year are no longer in your library.':state.trackingPaused?'Tracking is paused. Turn it back on to record new finishes.':'Finish a book to see its cover and completion date here.'}</p>`);
}
function editGoals(){
  const target=state.activity.goals[statsYear]||{};
  function input(name,label){
    return '<label class="field">'+label+'<input type="number" min="1" step="1" max="10000" name="'+name+'" value="'+(target[name]||'')+'"></label>';
  }
  modal(statsYear+' goals',input('hours','Listening hours')+input('books','Books to finish')+
    '<small>Leave a field empty to remove its goal.</small>','Save goals',data=>{
    state.activity.goals[statsYear]={books:+data.get('books'),hours:+data.get('hours')};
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
  modal('Reading appearance','<div class="themes">'+paperChoices()+
    '</div><label class="marginLabel" for="margin">Side margins</label><input id="margin" type="range" min="0" max="22" value="'+(44-state.margin)+'">'+
    '<div class="marginEnds"><small>Narrow</small><small>Wide</small></div>'+
    '<label class="turnChoice"><input type="checkbox" id="turns" '+(state.turns?'checked':'')+'>Animate page turns</label>'+
    '<div class="actions"><button type="button" class="primary" data-do="close">Done</button></div>');
  $('turns').onchange=e=>{state.turns=e.target.checked;saved();};
  const anchor=reading.b.reader.word;
  fill($('margin'));
  $('margin').oninput=e=>{
    fill(e.target);
    state.margin=44-Number(e.target.value);
    applyAppearance();
    reflow(reading.b.reader.follow?reading.b.reader.word:anchor);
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
  const mark={id:uid(),at,chapter:chapters.findLast(c=>c.at<=at)?.title||b.title};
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
  saved();
  toast((mark.excerpt?'Passage and audio saved':'Audio bookmark saved')+' · '+clock(at));
}
function showMarks(b){
  const marks=b.bookmarks||[];
  const list=marks.length?marks.map(m=>'<div class="markRow" data-id="'+b.id+'" data-mark="'+m.id+'">'+
      '<button type="button" data-do="jumpMark" title="Go to bookmark"><strong>'+clock(m.at)+' · '+esc(m.chapter)+'</strong>'+
      (m.excerpt?'<span>'+esc(m.excerpt)+'</span>':'')+(m.note?'<em>'+esc(m.note)+'</em>':'')+'</button>'+
      '<button type="button" class="icon" data-do="noteMark" title="Edit note">'+icon('edit')+'</button>'+
      '<button type="button" class="icon" data-do="deleteMark" title="Remove bookmark">'+icon('trash')+'</button></div>').join(''):
      '<p>Use the bookmark button in the player or press Ctrl+B. Select a passage in the reader first to save those words.</p>';
  modal('Bookmarks','<div class="bookmarks"><h3>'+esc(b.title)+'</h3>'+list+'</div>');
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
    case 'tracking':trackingSettings();break;
    case 'resetStats':confirmReset();break;
    case 'goals':editGoals();break;
    case 'appearance':rememberReading();appearance();break;
    case 'theme':
      state.theme=el.dataset.theme;applyAppearance();saved();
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

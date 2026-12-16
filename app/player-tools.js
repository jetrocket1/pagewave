'use strict';

// Shared by the dock, expanded player, keyboard shortcuts and media buttons.
const skipChoices=[5,10,15,20,30,45,60,90];
function skipSeconds(action){
  const value=state.playerOptions?.[action];
  return skipChoices.includes(value)?value:15;
}
const playerSwitches=[
  ['waveform','Audio waveform','Show quieter and louder passages for local and downloaded books.'],
  ['colour','Cover colours','Tint the player with the current cover. True black stays black.'],
  ['overview','Second timeline','See the chapter and whole book together in the expanded player.'],
  ['connect','Pagewave Connect button',''],
  ['sounds','Soundscapes button',''],
  ['miniButton','Mini player button','']
];
function playerOptionsForm(){
  const choice=(action,title)=>'<label>'+title+'<select id="skip-'+action+'">'+skipChoices.map(seconds=>
    '<option value="'+seconds+'"'+(skipSeconds(action)===seconds?' selected':'')+'>'+seconds+' seconds</option>').join('')+'</select></label>';
  return '<h4>Player controls</h4><div class="skipOptions">'+choice('back','Rewind')+choice('forward','Forward')+'</div>'+
    playerSwitches.map(([key,label,detail])=>prefToggle('option-'+key,label,detail,state.playerOptions?.[key]!==false)).join('')+
    '<button type="button" id="resetPlayerOptions" class="secondary">Restore player defaults</button>';
}
function wirePlayerOptions(){
  const set=(key,val)=>{
    state.playerOptions={...state.playerOptions,[key]:val};
    applyPlayerOptions();saved();
  };
  for(const action of ['back','forward'])$('skip-'+action).onchange=e=>set(action,Number(e.target.value));
  for(const [key] of playerSwitches)$('option-'+key).onchange=e=>set(key,e.target.checked);
  $('resetPlayerOptions').onclick=()=>{
    state.playerOptions={};
    for(const action of ['back','forward'])$('skip-'+action).value='15';
    for(const [key] of playerSwitches)$('option-'+key).checked=true;
    applyPlayerOptions();saved();
  };
}
$('tunePlayer').onclick=()=>{
  modal('Customise player','<div class="prefs playerPrefs">'+playerOptionsForm()+
    '</div><div class="actions"><button type="button" class="primary" data-do="close">Done</button></div>');
  wirePlayerOptions();
};
function applyPlayerOptions(){
  for(const action of ['back','forward']){
    const btn=document.querySelector('#player [data-do="'+action+'"]');
    const seconds=skipSeconds(action);
    btn.title=btn.ariaLabel=(action==='back'?'Back ':'Forward ')+seconds+' seconds';
    btn.querySelector('text').textContent=seconds;
  }
  const options=state.playerOptions||{};
  $('player').classList.toggle('noOverview',options.overview===false);
  $('player').classList.toggle('noTint',options.colour===false);
  $('playerConnect').hidden=options.connect===false;
  // Keep an active mixer reachable until the sound is switched off.
  $('soundscapes').hidden=options.sounds===false&&!scenes[state.scene];
  $('compact').hidden=options.miniButton===false;
  if(current()&&!playerInfo.hidden)showPlayingProgress(current(),displayedRange.index);
  syncWaveform();
}
function refreshPlayerArt(b){
  const light=$('coverLight'),key=JSON.stringify([b.id,b.customCover,b.cover,b.title]);
  if(light.artKey===key)return;
  light.artKey=key;
  const art=$('now').querySelector('.cover').cloneNode(true);
  art.querySelector('.ribbon')?.remove();
  art.querySelector('.cloth')?.remove();
  light.replaceChildren(art);
}

const bookSeek=$('bookSeek');
let tickSource,overviewRange;
function updateBookOverview(b,preview=false){
  const ticks=$('bookTicks');
  if(state.playerOptions?.overview===false){ticks.hidden=true;return;}
  const dragging=(preview||bookSeek.matches(':active'))&&overviewRange?.book===b;
  if(!dragging){
    overviewRange={...Library.timeline(queue,b.pos,b.duration,!displayedRange?.local&&!displayedRange?.zoom),book:b};
    bookSeek.max=overviewRange.length;
    bookSeek.value=overviewRange.elapsed;
  }
  const {local,length,index}=overviewRange;
  const pos=dragging?bookSeek.valueAsNumber:overviewRange.elapsed;
  const name=local?'Chapter '+(index+1):'Book';
  $('bookTrack').hidden=queue.length<2&&!displayedRange?.zoom;
  fill(bookSeek);
  bookSeek.setAttribute('aria-label',name+' position');
  bookSeek.setAttribute('aria-valuetext',clock(pos)+' of '+clock(length));
  $('bookPercent').textContent=name+' · '+Math.floor(pos*100/length)+'%';
  const seconds=Math.ceil(Math.max(0,length-pos)/state.rate);
  $('bookLeft').textContent=(!dragging&&b.done)?'Finished':duration(seconds)+' left at '+state.rate+'×';
  $('bookLeft').title=name+' · '+clock(pos)+' of '+clock(length);
  const target=local||queue.length<2&&!displayedRange?.zoom?$('seek').parentElement:$('bookTrack');
  if(ticks.parentElement!==target)target.append(ticks);
  ticks.hidden=false;
  const marks=b.bookmarks||[];
  if(tickSource?.book===b&&tickSource.chapters===queue&&tickSource.count===marks.length&&
     tickSource.marks===b.bookmarks&&tickSource.duration===b.duration)return;
  tickSource={book:b,chapters:queue,marks:b.bookmarks,count:marks.length,duration:b.duration};
  const points=document.createDocumentFragment();
  function tick(at,kind){
    if(!Number.isFinite(at)||at<0||at>b.duration)return;
    const point=document.createElement('i');
    point.className=kind;point.style.left=(100*at/b.duration)+'%';points.append(point);
  }
  // Avoid turning the thin progress line into a solid block on long anthologies.
  let prev=0;
  for(const chapter of queue)if(chapter.at-prev>=b.duration/100){
    tick(chapter.at,'break');prev=chapter.at;
  }
  for(const mark of marks)tick(mark.at,'savedPoint');
  ticks.replaceChildren(points);
}
bookSeek.oninput=()=>{if(current())updateBookOverview(current(),true);};
bookSeek.onchange=()=>{
  if(current()&&overviewRange?.book===current())seek(overviewRange.start+bookSeek.valueAsNumber);
};
function hoverPosition(slider,event){
  const rect=slider.getBoundingClientRect(),inset=slider===bookSeek?6:playerInfo.hidden?6:8;
  const ratio=Math.max(0,Math.min(1,(event.clientX-rect.left-inset)/Math.max(1,rect.width-2*inset)));
  const start=slider===bookSeek?overviewRange.start:displayedRange.start;
  const at=Math.min(current().duration,start+Number(slider.max)*ratio);
  // The last pixel of a chapter belongs to that chapter, even at a boundary.
  const chapter=queue.findLast(c=>c.at<=at-(ratio===1 ? .0001 : 0));
  return {at,start,rect,chapter};
}
function positionHint(slider,event){
  const b=current(),hint=$('seekHint');
  if(!b||mini||dialog.open)return;
  const {at,start,rect,chapter}=hoverPosition(slider,event);
  const fine=slider===scrubber&&displayedRange.zoom;
  const snap=event.shiftKey&&queue.length>1&&chapter;
  hint.textContent=(snap?'Chapter start '+clock(chapter.at):fine?fineClock(at):clock(at-start))+'  ·  '+(chapter?.title||b.title);
  hint.hidden=false;
  hint.style.left=Math.max(8,Math.min(innerWidth-hint.offsetWidth-8,event.clientX-hint.offsetWidth/2))+'px';
  hint.style.top=Math.max(4,rect.top-hint.offsetHeight-4)+'px';
}
for(const slider of [bookSeek,$('seek')]){
  slider.onpointerdown=e=>{
    if(!e.shiftKey||e.button!==0||queue.length<2||!current()||mini||dialog.open)return;
    const {chapter}=hoverPosition(slider,e);
    if(!chapter)return;
    e.preventDefault();
    $('seekHint').hidden=true;
    seek(chapter.at);
  };
  slider.onpointermove=e=>positionHint(slider,e);
  slider.onpointerleave=slider.onpointercancel=slider.onpointerup=()=>{$('seekHint').hidden=true;};
}

function openChapterFinder(){
  const b=current();
  if(!b)return;
  const chapters=queue.map((c,i)=>({title:c.title,at:c.at,number:i+1,seconds:c.seconds}));
  const marks=(b.bookmarks||[]).map(m=>({title:m.note||m.excerpt||m.chapter||'Bookmark',detail:[m.chapter,m.excerpt].filter(Boolean).join(' '),at:m.at}));
  modal('Go to a passage','<div class="passagePicker">'+
    '<div class="passageTabs"><button type="button" id="showTracks">Chapters ('+chapters.length+')</button>'+
    '<button type="button" id="showMarks">Bookmarks ('+marks.length+')</button></div>'+
    '<input id="findChapter" type="search" aria-label="Search chapters and bookmarks" placeholder="Search by chapter name or number" autofocus>'+
    '<div class="chapterLabels"><h4 id="passageType">Chapter</h4><small>Start</small><small id="lengthLabel">Length</small></div>'+
    '<div id="passageResults" class="chapters"></div></div>');
  const input=$('findChapter'),results=$('passageResults');
  let bookmarks=false;
  function renderMatches(){
    const query=input.value.trim().toLocaleLowerCase();
    const active=chapters.findLastIndex(c=>c.at<=b.pos);
    const list=bookmarks?marks:chapters;
    const items=document.createDocumentFragment();
    const at=Waveform.timestamp(query);
    if(at!==null&&at<b.duration){
      const row=document.createElement('button');
      row.type='button';row.className='jumpTime';
      row.textContent='Go to '+fineClock(at)+' in the book';
      row.onclick=()=>{dialog.close();if(current()===b)seek(at);};
      items.append(row);
    }
    list.forEach((item,i)=>{
      if(query){
        const matches=!bookmarks&&/^\d+$/.test(query)?item.number===Number(query):
          [item.title,item.detail].some(v=>v?.toLocaleLowerCase().includes(query));
        if(!matches)return;
      }
      const row=document.createElement('button');
      row.type='button';row.title=item.title;
      if(!bookmarks&&i===active){row.className='active';row.setAttribute('aria-current','true');}
      row.innerHTML='<small>'+(bookmarks?icon('bookmark'):item.number)+'</small><span>'+esc(item.title)+'</span>'+
        '<small aria-label="Starts at '+clock(item.at)+'">'+clock(item.at)+'</small>'+
        (bookmarks?'':'<small aria-label="Length '+clock(item.seconds)+'">'+clock(item.seconds)+'</small>');
      row.onclick=()=>{
        dialog.close();
        if(current()===b)seek(item.at);
        else toast('The playing book changed. Open chapters again.');
      };
      items.append(row);
    });
    results.replaceChildren(items);
    if(!results.childElementCount)results.textContent=bookmarks&&!marks.length?'Press Ctrl+B in the player to save a bookmark.':'No matches. Try a different search.';
    results.scrollTop=0;
    if(!query)results.querySelector('.active')?.scrollIntoView({block:'center'});
  }
  function switchList(toMarks){
    bookmarks=toMarks;
    $('showTracks').setAttribute('aria-pressed',!bookmarks);
    $('showMarks').setAttribute('aria-pressed',bookmarks);
    results.classList.toggle('marks',bookmarks);
    $('passageType').textContent=bookmarks?'Bookmark':'Chapter';
    $('lengthLabel').hidden=bookmarks;
    input.value='';input.placeholder=bookmarks?'Search notes, passages or chapter names':'Chapter name, number or time (1:23:45)';
    renderMatches();input.focus();
  }
  $('showTracks').onclick=()=>switchList(false);
  $('showMarks').onclick=()=>switchList(true);
  input.oninput=renderMatches;
  input.onkeydown=e=>{
    if(e.key==='Enter'||e.key==='ArrowDown'){
      e.preventDefault();
      const first=results.querySelector('button');
      if(e.key==='ArrowDown')first?.focus();
      else if(input.value.trim()&&results.childElementCount===1)first?.click();
    }
  };
  switchList(false);
}
$('playingChapter').onclick=$('chapterBtn').onclick=openChapterFinder;

// The expanded player owns at most one background decode. Responses from an
// old book, zoom level or collapsed player never update the current view.
const waveGraphic=$('waveGraphic'),waveZoom=$('waveZoom');
let waveView=null,zoomBook=null,zoomWindow=null,waveResize=0;
function fineClock(seconds){
  const tenths=Math.max(0,Math.round(seconds*10));
  return clock(tenths/10)+'.'+tenths%10;
}
function exitZoom(){
  zoomBook=zoomWindow=null;
  waveZoom.setAttribute('aria-pressed','false');
  waveZoom.title=waveZoom.ariaLabel='Zoom in for fine seeking';
  $('zoomTime').hidden=true;
}
function toggleWaveZoom(){
  const b=current();
  if(!b||playerInfo.hidden)return;
  if(zoomBook===b)exitZoom();
  else{
    zoomBook=b;zoomWindow=null;
    waveZoom.setAttribute('aria-pressed','true');
    waveZoom.title=waveZoom.ariaLabel='Return to normal timeline';
  }
  reportPosition();
  scrubber.focus({preventScroll:true});
}
waveZoom.onclick=$('zoomTime').onclick=toggleWaveZoom;
function stopWaveform(){
  if(waveView?.pending)call('waveTile',{}).catch(()=>{});
  waveView=null;
  $('player').classList.remove('waveReady','waveLoading');
  $('waveBars').removeAttribute('d');
  delete $('playingProgress').dataset.analysis;
}
function drawWaveform(view){
  if(view!==waveView)return;
  const width=Math.round(scrubber.getBoundingClientRect().width-16);
  if(width<1)return;
  const n=Math.max(1,Math.min(Math.floor(width/4),Math.ceil(view.length*20)));
  const levels=Waveform.columns(view.parts,view.start,view.length,n);
  const sorted=Array.from(levels).filter(x=>x>=0).sort((a,b)=>a-b);
  if(!sorted.length)return;
  const reference=Math.max(1,sorted[Math.floor(sorted.length*.98)]);
  const spacing=width/n;
  let path='';
  levels.forEach((v,i)=>{
    const x=Math.round((i+.5)*spacing);
    if(v<0)path+='M'+Math.floor(i*spacing)+' 24h'+Math.ceil(spacing);
    else{
      const height=Math.max(1,Math.round(22*Math.min(1,Math.pow(v/reference,.68))));
      path+='M'+x+' '+(24-height)+'v'+(height*2);
    }
  });
  waveGraphic.setAttribute('viewBox','0 0 '+width+' 48');
  waveGraphic.style.strokeWidth=Math.min(3,spacing*.63);
  $('waveBars').setAttribute('d',path);
  $('player').classList.add('waveReady');
}
new ResizeObserver(()=>{
  if(!waveView)return;
  cancelAnimationFrame(waveResize);
  waveResize=requestAnimationFrame(()=>{if(waveView)drawWaveform(waveView);});
}).observe($('seek'));
async function decodeWaveform(view){
  let lastPaint=0;
  for(const [index,part] of view.parts.entries()){
    if(waveView!==view)return;
    $('playingProgress').dataset.analysis=view.parts.length>1?
      'Analysing '+Math.floor(index*100/view.parts.length)+'%':'Analysing…';
    view.pending=true;
    try{
      const raw=await call('waveTile',{src:part.src,tile:part.tile});
      if(waveView!==view)return;
      if(raw)part.levels=Uint8Array.from(atob(raw),s=>s.charCodeAt(0));
    }catch{ /* Keep the ordinary scrubber for unavailable or undecodable audio. */ }
    finally{view.pending=false;}
    if(waveView!==view)return;
    if(!part.levels&&!lastPaint&&view.parts.every(p=>p.src===part.src))break;
    if(performance.now()-lastPaint>500||!lastPaint){
      drawWaveform(view);lastPaint=performance.now();
    }
  }
  if(waveView===view){
    $('player').classList.remove('waveLoading');
    delete $('playingProgress').dataset.analysis;
    drawWaveform(view);
  }
}
function syncWaveform(){
  const b=current();
  if(!b||playerInfo.hidden||state.playerOptions?.waveform===false||displayedRange?.book!==b){
    if(waveView)stopWaveform();
    return;
  }
  const {start,length}=displayedRange;
  if(waveView?.book===b&&waveView.queue===queue&&waveView.start===start&&waveView.length===length)return;
  stopWaveform();
  const view=waveView={book:b,queue,start,length,parts:Waveform.segments(b.tracks,start,length)};
  if(!view.parts.length||!view.parts.every(p=>p.src.startsWith('file:')))return;
  // Prioritise the audible section, then work outwards in both directions.
  const distance=p=>Math.max(p.at-b.pos,b.pos-p.until,0);
  view.parts.sort((a,b)=>distance(a)-distance(b));
  $('player').classList.add('waveLoading');
  decodeWaveform(view);
}

// Both layouts share the same commands. Resolve the current book at activation.
function playerCommands(){
  const b=current();
  const click=id=>()=>$(id).click();
  return [
    ['Audio',[
      ['studio','Narrator Studio','mixer',click('studioButton')],
      ['sounds','Soundscapes','waves',click('soundscapes')],
      ['sleep','Sleep timer','moon',click('sleep')],
      ['queue','Play queue','queue',click('queueButton')]
    ]],
    ['Reading',[
      ['chapters','Chapters & bookmarks','chapters',openChapterFinder],
      ['mark','Add bookmark','bookmark',addBookmark],
      ...(reading?[
        ['codex','Character Codex','library',()=>codexDirectory(reading,readerCutoff())],
        ['recap','Previously in this book','history',recapPanel],
        ['sync','EPUB timing','mixer',timingPanel]
      ]:[
        ...(ownerActive()||b?.reader?.epub?[['reader',b?.reader?.epub?'Read & listen':'Attach EPUB','library',()=>readerAction(b.reader?.epub?'read':'attach',null,b)]]:[]),
        ...(ownerActive()&&b?.absEpub&&!b.reader?[['serverEpub','Read from Audiobookshelf','chapters',()=>importServerEpub(b)]]:[]),
        ...(b?.reader?.epub?[['cc',state.captions?'Hide captions':'Show captions','chapters',()=>{setExpanded(true);$('captionToggle').click();}]]:[]),
        ...(captionSource?.limit?[['cast','Characters','bookmark',click('captionCharacters')],['miss','What did I miss?','history',click('captionRecap')]]:[])
      ])
    ]],
    ['Immersion',[
      ...(!reading?[
        ['world','Environments & focus','mountains',click('worldButton')],
        ['cinema',document.body.classList.contains('cinema')?'Exit full screen':'Full screen','expand',click('immersive')],
        ['mini','Mini player','compact',click('compact')]
      ]:[]),
      ...(ownerActive()?[['share','Pagewave Connect','tv',click('playerConnect')]]:[]),
      ['options','Customise player','settings',click('tunePlayer')]
    ]]
  ];
}
function dockPins(){
  return state.dockPins||['mark'];
}
function paintPins(){
  document.body.classList.toggle('densePlayer',!!state.fullControls);
  const commands=playerCommands().flatMap(group=>group[1]);
  const buttons=dockPins().map(key=>commands.find(([id])=>id===key)).filter(Boolean);
  $('dockPins').innerHTML=buttons.map(([key,label,symbol])=>'<button class="icon" data-tool="'+key+'" title="'+label+'" aria-label="'+label+'">'+icon(symbol)+'</button>').join('');
}
function runPlayerTool(key){
  const command=playerCommands().flatMap(group=>group[1]).find(([id])=>id===key);
  if(command&&current())command[3]();
}
$('dockPins').onclick=e=>runPlayerTool(e.target.closest('[data-tool]')?.dataset.tool);
function listeningTools(){
  if(!current())return;
  const pin=(key,name)=>'<button class="icon" type="button" data-pin="'+key+'" aria-pressed="'+dockPins().includes(key)+'" title="Pin '+name+' to the bottom player">'+icon('pin')+'</button>';
  modal('Player tools','<div id="listenTools">'+playerCommands().map(([name,commands])=>
    '<section><h3>'+name+'</h3>'+commands.map(([key,label,symbol])=>
      '<div><button type="button" data-tool="'+key+'">'+icon(symbol)+label+'</button>'+pin(key,label)+'</div>').join('')+'</section>').join('')+
    '</div><div class="toolFoot"><label><input id="showAllControls" type="checkbox" '+(state.fullControls?'checked':'')+'> Show all bottom controls</label><button type="button" id="resetPins">Reset shortcuts</button></div><small id="pinStatus" role="status">Pin up to two shortcuts to the bottom player.</small>');
  $('showAllControls').onchange=e=>{state.fullControls=e.target.checked;paintPins();saved();};
  $('resetPins').onclick=()=>{delete state.dockPins;paintPins();saved();listeningTools();};
  $('listenTools').onclick=e=>{
    const tool=e.target.closest('[data-tool]'),pin=e.target.closest('[data-pin]');
    if(tool){dialog.close();runPlayerTool(tool.dataset.tool);}
    if(pin){
      const key=pin.dataset.pin,remove=dockPins().includes(key);
      if(!remove&&dockPins().length>=2){
        $('pinStatus').textContent='Both shortcuts are in use. Unpin one first.';return;
      }
      state.dockPins=remove?dockPins().filter(k=>k!==key):[...dockPins(),key];
      pin.setAttribute('aria-pressed',String(!remove));
      $('pinStatus').textContent=state.dockPins.length+' of 2 shortcuts pinned.';
      state.fullControls=false;$('showAllControls').checked=false;paintPins();saved();
    }
  };
}
$('morePlayer').onclick=listeningTools;

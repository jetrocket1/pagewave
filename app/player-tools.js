'use strict';

// Shared by the dock, expanded player, keyboard shortcuts and media buttons.
const skipChoices=[5,10,15,20,30,45,60,90];
function skipSeconds(action){
  const value=state.playerOptions?.[action];
  return skipChoices.includes(value)?value:15;
}
const playerSwitches=[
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
    overviewRange={...Library.timeline(queue,b.pos,b.duration,!displayedRange?.local),book:b};
    bookSeek.max=overviewRange.length;
    bookSeek.value=overviewRange.elapsed;
  }
  const {local,length,index}=overviewRange;
  const pos=dragging?bookSeek.valueAsNumber:overviewRange.elapsed;
  const name=local?'Chapter '+(index+1):'Book';
  $('bookTrack').hidden=queue.length<2;
  fill(bookSeek);
  bookSeek.setAttribute('aria-label',name+' position');
  bookSeek.setAttribute('aria-valuetext',clock(pos)+' of '+clock(length));
  $('bookPercent').textContent=name+' · '+Math.floor(pos*100/length)+'%';
  const seconds=Math.ceil(Math.max(0,length-pos)/state.rate);
  $('bookLeft').textContent=(!dragging&&b.done)?'Finished':duration(seconds)+' left at '+state.rate+'×';
  $('bookLeft').title=name+' · '+clock(pos)+' of '+clock(length);
  const target=local||queue.length<2?$('seek').parentElement:$('bookTrack');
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
function positionHint(slider,event){
  const b=current(),hint=$('seekHint');
  if(!b||mini||dialog.open)return;
  const rect=slider.getBoundingClientRect(),inset=slider===bookSeek?6:playerInfo.hidden?6:8;
  const ratio=Math.max(0,Math.min(1,(event.clientX-rect.left-inset)/Math.max(1,rect.width-2*inset)));
  const start=slider===bookSeek?overviewRange.start:displayedRange.start;
  const at=start+Number(slider.max)*ratio;
  const chapter=queue.findLast(c=>c.at<=at);
  hint.textContent=clock(at-start)+'  ·  '+(chapter?.title||b.title);
  hint.hidden=false;
  hint.style.left=Math.max(8,Math.min(innerWidth-hint.offsetWidth-8,event.clientX-hint.offsetWidth/2))+'px';
  hint.style.top=Math.max(4,rect.top-hint.offsetHeight-4)+'px';
}
for(const slider of [bookSeek,$('seek')]){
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
    input.value='';input.placeholder=bookmarks?'Search notes, passages or chapter names':'Search by chapter name or number';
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

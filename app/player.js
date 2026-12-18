'use strict';
let audio=new Audio(), activeTrack=null, lastSave=0, queue=[];
const current=()=>book(state.current);
const isPlaying=b=>b&&state.current===b.id&&!audio.paused;
// Audio position advances several times a second. Most labels change much less often.
function setText(el,value){
  if(el.textContent!==value)el.textContent=value;
}
function setAttr(el,key,value){
  if(el.getAttribute(key)!==String(value))el.setAttribute(key,value);
}
function showProgress(panel,b){
  const bar=panel.querySelector('progress'),value=percent(b);
  if(bar.value!==value)bar.value=value;
  setText(panel.querySelector('small,span'),left(b));
}
let listeningSample=null;
let recap=null,previousSeek=null,undoTimer;
function librarySnapshot(){
  if(!recap||recap.book.pos>=recap.at)return state;
  return {...state,books:state.books.map(b=>b===recap.book?{...b,pos:recap.at}:b)};
}
function endSession(){
  const b=current();
  if(b&&!audio.paused)b.pausedAt=Date.now();
  if(recap)recap.book.pos=Math.max(recap.book.pos,recap.at);
  recap=previousSeek=null;
  $('undoSeek').hidden=true;
}
function loadBookRate(b){
  const voice=state.dashboard?.byVoice&&b?.narrator?state.voiceSpeeds?.find(v=>v.name===b.narrator)?.rate:null;
  const rate=b?.speed??voice??state.defaultRate??1;
  if(rate>2&&!state.extendedSpeed)configureSpeeds(true);
  setSpeed(rate);
}
function jumpTo(b,t,play=true){
  if(!b)return;
  remember();
  const from=b.pos;
  start(b,t,play);
  if(Math.abs(t-from)<.1)return;
  previousSeek={b,from};
  const undo=$('undoSeek');
  undo.textContent='Undo seek · '+clock(from)+'  (Ctrl+Z)';
  undo.hidden=false;
  clearTimeout(undoTimer);
  undoTimer=setTimeout(()=>undo.hidden=true,8000);
}
$('undoSeek').onclick=()=>{
  if(!previousSeek||previousSeek.b!==current())return;
  const {b,from}=previousSeek;
  previousSeek=null;
  $('undoSeek').hidden=true;
  start(b,from,!audio.paused);
};
function measurePlayback(stop=false){
  if(state.trackingPaused&&!listener?.minutes){listeningSample=null;return;}
  const time=Date.now(),position=audio.currentTime;
  if(!audio.seeking&&listeningSample){
    const delta=Library.listeningDelta(listeningSample,position,time);
    if(!state.trackingPaused){
      Library.addListening(state.activity.days,delta,time);
      Habits.note(state.activity,current(),delta,time,state.rate);
      if(delta>0)JourneySync.note(current(),stop);
    }
    countChildTime(delta,time);
  }
  listeningSample=stop||audio.paused||audio.seeking||audio.ended?null:{time,position,rate:audio.playbackRate};
}
const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t)%60].slice(t>=3600?0:1).map(n=>String(n).padStart(2,'0')).join(':');
function fill(el){
  const min=Number(el.min);
  el.style.setProperty('--fill',((el.value-min)/(el.max-min)*100)+'%');
}
const scrubber=$('seek'),timeMode=$('timeMode');
const expandPlayer=$('expandPlayer'),playerInfo=$('playerInfo');
function setExpanded(open){
  if(!open&&document.body.classList.contains('cinema'))setImmersive(false);
  if(open&&(!current()||reading||mini||resizing))return;
  if(open!==playerInfo.hidden)return;
  // Keep the shelf viewport the same height so a scroll position at the end survives.
  if(open)document.body.style.setProperty('--dockHeight',$('player').offsetHeight+'px');
  else document.body.style.removeProperty('--dockHeight');
  document.body.classList.toggle('expanded',open);
  playerInfo.hidden=$('playerShade').hidden=!open;
  for(const el of document.querySelectorAll('body > aside,body > main'))el.inert=open;
  expandPlayer.setAttribute('aria-expanded',String(open));
  expandPlayer.title=open?'Collapse player (Esc)':'Expand player';
  if(open){
    showPlayingBook(current());
    showTimeline(current());
    showPlayingProgress(current(),displayedRange?.index);
    $('toggle').focus({preventScroll:true});
  }else{
    syncCaptions(null);
    exitZoom();
    if(current())showTimeline(current());
    $('seekHint').hidden=true;
    if(current()&&!reading&&!mini)expandPlayer.focus({preventScroll:true});
  }
}
expandPlayer.onclick=()=>setExpanded(playerInfo.hidden);
$('playerShade').onclick=()=>document.body.classList.contains('focusListening')?revealControls():setExpanded(false);
function showPlayingBook(b){
  if(document.body.classList.contains('cinema'))paintBackdrop(b);
  animateWorld();
  revealControls();
  const playing=isPlaying(b);
  playerInfo.classList.toggle('playing',playing);
  $('playState').textContent=playing?'Now playing':b.done?'Finished':'Paused';
  $('playingSeries').textContent=$('playingSeries').title=b.series?[b.series,b.volume!=null?'Book '+b.volume:''].filter(Boolean).join(' · '):'';
  $('playingTitle').textContent=$('playingTitle').title=b.title;
  $('playingByline').textContent=$('playingByline').title=[b.author,b.narrator?'Narrated by '+b.narrator:''].filter(Boolean).join('  ·  ');
}
function showPlayingProgress(b,index){
  syncCaptions(b);
  syncWaveform();
  const chapter=queue.length>1?queue[index]?.title:'';
  setText($('playingChapter'),chapter||'Whole book');
  setText($('playingProgress'),displayedRange?.zoom?'Fine seek':chapter&&displayedRange?.local?'Chapter '+(index+1)+' of '+queue.length:percent(b)+'% complete');
  updateBookOverview(b);
  updateFocus(b);
}
let displayedRange;
const chapterEnd=$('chapterEnd');
const finishTime=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit'});
function showChapterEnd(){
  const estimate=Library.chapterEstimate(displayedRange,audio.playbackRate);
  chapterEnd.hidden=!estimate||displayedRange.book.done||!!displayedRange.zoom;
  if(chapterEnd.hidden)return;
  const {seconds,finish}=estimate;
  const minutes=Math.round(seconds/60);
  const left=seconds<60?seconds+' sec':minutes<60?minutes+' min':Math.floor(minutes/60)+'h '+minutes%60+'m';
  const end=finishTime.format(finish);
  const label=audio.paused?'≈ '+left:'Ends '+end;
  if(chapterEnd.textContent!==label)chapterEnd.textContent=label;
  setAttr(chapterEnd,'title',clock(seconds)+' left in this chapter at '+audio.playbackRate+'×'+
    (audio.paused?'':' · Estimated finish '+end));
}
function showTimes(elapsed){
  const length=displayedRange.length;
  displayedRange.elapsed=elapsed;
  showChapterEnd();
  if(displayedRange.zoom){
    const at=fineClock(displayedRange.start+elapsed);
    setText($('elapsed'),clock(displayedRange.start));
    setText($('remaining'),clock(displayedRange.start+length));
    setText($('zoomTime'),at);
    setAttr(scrubber,'aria-valuetext',at+' in book');
  }else{
    const at=clock(elapsed);
    setText($('elapsed'),at);
    // Subtract the displayed seconds so both clocks add up to the stated length.
    setText($('remaining'),'−'+clock(Math.max(0,Math.floor(length)-Math.floor(elapsed))));
    setAttr(scrubber,'aria-valuetext',at+' of '+clock(length));
  }
  fill(scrubber);
  waveGraphic.style.setProperty('--played',scrubber.style.getPropertyValue('--fill'));
}
function showTimeline(b){
  const range=Library.timeline(queue,b.pos,b.duration,state.chapterTime);
  // Keep the original chapter offset until the listener releases the slider.
  if(!scrubber.matches(':active')||displayedRange?.book!==b){
    if(zoomBook&&zoomBook!==b)exitZoom();
    if(zoomBook===b){
      zoomWindow=Waveform.windowAt(b.duration,b.pos,zoomWindow);
      Object.assign(range,zoomWindow,{zoom:true});
    }
    displayedRange={...range,book:b};
    timeMode.hidden=queue.length<2||!!range.zoom;
    $('zoomTime').hidden=!range.zoom;
    const label=range.local?'Ch. '+(range.index+1)+'/'+queue.length:'Book';
    const caption=timeMode.querySelector('b');
    if(caption.textContent!==label)caption.textContent=label;
    setAttr(timeMode,'aria-pressed',range.local);
    setAttr(timeMode,'title',range.local?'Switch to whole-book time':'Switch to chapter time');
    setAttr(scrubber,'max',range.length);
    scrubber.value=range.elapsed;
    setAttr(scrubber,'aria-label',range.zoom?'Fine seek in book':range.local?'Chapter '+(range.index+1)+' of '+queue.length+' position':'Book position');
    showTimes(range.elapsed);
    if(playerInfo.hidden){
      syncWaveform();
      Edition.ticks(b,range,queue);
    }
  }
  return queue[range.index];
}
timeMode.onclick=()=>{
  if(!current()||queue.length<2)return;
  state.chapterTime=!state.chapterTime;
  showTimeline(current());
  if(!playerInfo.hidden)showPlayingProgress(current(),displayedRange.index);
  saved();
};
const saveDescriptions={
  synced:'Position synced to Audiobookshelf',
  pending:'Listening since the last Audiobookshelf save',
  conflict:'Two saved positions. Review them in Settings → Connections.',
  unavailable:'This book is unavailable on Audiobookshelf.',
  paused:'Audiobookshelf sync paused. Check Settings → Connections.'
};
function updateSaveMark(b){
  const full=$('fullSave'),dock=$('dockSave');
  const mode=AbsShelf.playerState(b);
  if(full.dataset.mode===mode&&(!dock||dock.dataset.mode===mode))return;
  for(const el of [full,dock]){
    if(!el)continue;
    el.dataset.mode=mode;
    el.hidden=!mode;
    if(!mode)continue;
    const label=saveDescriptions[mode];
    el.title=label;
    el.setAttribute('aria-label',label);
    el.innerHTML=icon(mode==='synced'?'cloudSaved':mode==='pending'?'cloudOutline':'cloudWarning');
  }
}
function reportPosition() {
  const b=current();
  if(!b)return;
  if(b.plan)refreshPlan(b);
  if(dialog.open){
    const panel=dialog.querySelector('[data-pace="'+b.id+'"]');
    if(panel&&panel.second!==Math.floor(b.pos)){
      panel.second=Math.floor(b.pos);
      panel.refreshPace?.();
    }
  }
  if($('speedPanel').matches(':popover-open'))showListeningTime();
  followPosition(b);
  if(page==='home')refreshHome(b);
  const chapter=showTimeline(b);
  updateSaveMark(b);
  const next=$('nextChapter'),last=displayedRange.index>=queue.length-1;
  if(next.disabled!==last){
    if(last&&document.activeElement===next)$('toggle').focus({preventScroll:true});
    next.disabled=last;
    next.title=last?'Last chapter':'Next chapter';
  }
  if(!playerInfo.hidden)showPlayingProgress(b,displayedRange.index);
  setText($('now').querySelector('.meta span'),queue.length>1?chapter?.title||b.title:b.author||'Unknown author');
  const info=$('collection').querySelector('article[data-id="'+b.id+'"] .progress');
  if(info)showProgress(info,b);
}
function updatePlayer(){
  const b=current();
  if(state.sidebar?.pins?.length)showSidePins();
  paintPins();
  configureStudio(b);
  mediaInfo(b);
  mixScene();
  $('player').hidden=!b;
  if(!b||reading||mini)setExpanded(false);
  if(!playerInfo.hidden)showPlayingBook(b);
  if(!b)return;
  $('now').innerHTML=cover(b)+'<div class="meta"><div class="nowLabel"><strong>'+esc(b.title)+'</strong><i id="dockSave" class="saveMark" role="img" hidden></i></div><span></span></div>';
  $('player').classList.toggle('audible',isPlaying(b));
  for(const button of document.querySelectorAll('.edSeries [data-do=play]')){
    const item=book(button.dataset.id);
    const playing=isPlaying(item);
    button.innerHTML=icon(playing?'pause':'play')+(playing?'Pause':item.pos?'Continue series':button.dataset.label);
  }
  refreshPlayerArt(b);
  Edition.art(b);
  $('now').title=mini?'Return to library':b.title+' · View chapters';
  $('toggle').innerHTML=icon(isPlaying(b)?'pause':'play');
  $('toggle').title=isPlaying(b)?'Pause':'Play';
  $('toggle').setAttribute('aria-label',$('toggle').title);
  showVolume(state.volume);
  if(page==='explore')Explore.syncPlayer();
  const buttons=document.querySelectorAll('article .quick,.seriesList article [data-do=play]');
  const index=buttons.length>1?new Map(state.books.map(item=>[item.id,item])):null;
  buttons.forEach(btn=>{
    const id=btn.closest('article').dataset.id;
    const item=index?index.get(id):book(id);
    if(!item)return;
    const playing=isPlaying(item);
    const label=(playing?'Pause ':'Play ')+item.title;
    const action=btn.classList.contains('primary')?(playing?'Pause':item.pos?'Resume':'Up next'):'';
    if(btn.dataset.action===action&&btn.title===label)return;
    btn.dataset.action=action;
    btn.innerHTML=icon(playing?'pause':'play');
    if(action)btn.append(action);
    btn.title=label;
    if(btn.classList.contains('quick'))btn.classList.toggle('playing',playing);
  });
  reportPosition();
}
function remember(){
  if(activeTrack&&current()&&!current().done&&audio.readyState>=1&&!audio.seeking&&!audio.error)
    current().pos=Math.min(current().duration,activeTrack.offset+audio.currentTime);
  if(recap&&recap.book.pos>=recap.at)recap=null;
}
function resetAudio(){
  measurePlayback(true);
  releaseStudio();
  const old=audio;
  audio=new Audio();
  PagewaveFox.watch(audio);
  audio.volume=state.volume*fadeLevel;
  audio.defaultPlaybackRate=audio.playbackRate=state.rate;
  activeTrack=null;
  old.pause();
  old.removeAttribute('src');
  old.load();
  mixScene();
}
function stopPlayer(){
  endSession();
  if(reading)leaveReader();
  resetAudio();
  state.current=null;
  clearSleep();
  updatePlayer();
}
function start(b,pos,play=true,continuing=false) {
  if(!b)return;
  if(play&&timeUp())return toast('Listening time is up for today.');
  measurePlayback(true);
  remember();
  const change=current()!==b;
  const replay=b.done;
  if(change)endSession();
  else if((pos!=null&&!continuing)||replay)recap=null;
  if(change||(sleepPlan?.end&&(pos<sleepPlan.first||pos>=sleepPlan.end)))clearSleep();
  if(change)queue=Library.chapters(b);
  const resume=pos==null&&play&&!replay?Library.resumePosition(b,Date.now(),state.smartResume!==false):b.pos;
  if(resume<b.pos&&!recap)recap={book:b,at:b.pos};
  const target=Math.max(0,Math.min(pos??(b.done||b.pos>=b.duration?0:resume),Math.max(0,b.duration-.05)));
  const part=Library.locate(b,target);
  state.current=b.id;
  if(change)loadBookRate(b);
  if(play)delete b.pausedAt;
  else if(pos!=null)b.pausedAt=Date.now();
  b.pos=target;
  b.done=false;
  b.played=Date.now();delete b.handoff;
  if(change||part.i!==activeTrack?.i||audio.error) {
    resetAudio();
    const source=audio;
    activeTrack=part;
    source.src=studioSource(source,b,part.track.src);
    source.onloadedmetadata=()=>{
      if(source!==audio)return;
      if(Number.isFinite(source.duration)&&source.duration>0){
        b.duration+=source.duration-part.track.seconds;
        part.track.seconds=source.duration;
        queue=Library.chapters(b);
      }
      source.playbackRate=state.rate;
      reportPosition();
    };
    source.ontimeupdate=()=>{
      if(source!==audio||source.ended)return;
      measurePlayback();
      remember();reportPosition();
      if(sleepPlan)tickSleep();
      if(Date.now()-lastSave>=4000){saved();lastSave=Date.now();if(page==='stats'&&!reading)refreshStatistics();}
    };
    source.onseeking=()=>{if(source===audio)listeningSample=null;};
    source.onwaiting=()=>{if(source===audio){measurePlayback(true);mixScene();}};
    source.onratechange=()=>{if(source===audio){measurePlayback();showChapterEnd();}};
    source.onplaying=()=>{
      // A queued playing event can arrive after marking the book DNF paused it.
      if(source!==audio||source.paused)return;
      measurePlayback();
      if(state.upNext.includes(b.id)){
        dequeue(b.id);saved();
        if(dialog.open&&$('lineup'))queueDialog();
      }
      if(b.dnf)SharedJournal.change(b,'dnf',false);
      if(b.dnf||b.progressHidden){b.dnf=false;b.progressHidden=false;saved();render();}
      updatePlayer();
    };
    source.onpause=()=>{
      if(source!==audio||source.ended)return;
      b.pausedAt=Date.now();
      measurePlayback(true);
      if(page==='stats'&&!reading)refreshStatistics();
      remember();saved();updatePlayer();AbsShelf.schedule();
    };
    source.onended=()=>{
      if(source!==audio)return;
      const boundary=part.offset+part.track.seconds;
      if(part.i+1<b.tracks.length){
        if(sleepPlan?.end&&boundary>=sleepPlan.end-.03){
          clearSleep();start(b,boundary,false);toast('Sleep timer ended');return;
        }
        return start(b,boundary,true,true);
      }
      const continueQueue=state.autoNext&&!sleepPlan;
      clearSleep();
      if(b.dnf)SharedJournal.change(b,'dnf',false);
      b.pos=b.duration;b.done=true;b.dnf=false;
      endSession();
      completeBook(b);
      AbsShelf.schedule();
      resetAudio();saved();render();updatePlayer();
      const next=continueQueue&&(!b.absConflict&&Welcome.nextPart(b,state.books)||book(state.upNext[0]));
      if(next&&!next.absConflict&&(!next.absUnavailable||next.offline))playQueued(next);
      else Celebrate.finish(b);
    };
    source.onerror=()=>{
      if(source!==audio)return;
      if(studioChain){
        studioFailure=part.track.src;
        const at=b.pos;
        resetAudio();start(b,at,play,true);
        toast('Narrator Studio could not open this track. Using original audio.');
        return;
      }
      toast(b.remote&&!b.offline?'Streaming failed. Check Connections or try downloading this book.':'Cannot play “'+part.track.name+'”. Check the file location and audio format.',8500);
      updatePlayer();
    };
  }
  audio.currentTime=part.time;
  if(play){
    if(studioChain)studioContext.resume();
    const a=audio;
    a.play().catch(err=>{
      if(a===audio&&!a.error&&err.name!=='AbortError')toast('Playback failed. Check the audio file and try again.');
    });
  }else audio.pause();
  if(change||replay||page==='progress'||page==='finished'||page==='series')render();
  saved();updatePlayer();
}
function seek(t) {
  if(!current())return;
  jumpTo(current(),t,!audio.paused);
}
function setVolume(n) {
  state.volume=n;studioVolume();mixScene();
  showVolume(n);
}
function showVolume(n){
  $('volume').value=n;
  $('volume').title=Math.round(n*100)+'%';
  $('volume').setAttribute('aria-valuetext',$('volume').title);
  fill($('volume'));
  $('mute').innerHTML=icon(n?'sound':'mute');
  $('mute').title=n?'Mute':'Unmute';
  $('mute').setAttribute('aria-label',$('mute').title);
}
const speedRange=$('speedRange');
function showListeningTime(){
  const b=current();
  $('speedLeft').textContent=b?duration(Math.max(0,b.duration-b.pos)/state.rate)+' left at this speed':'';
}
function configureSpeeds(extended){
  $('extendedSpeed').checked=state.extendedSpeed=extended;
  speedRange.max=extended?3:2;
  const presets=extended?[.5,.75,1,1.5,2,2.5,3]:[.5,.75,1,1.25,1.5,1.75,2];
  $('speedPresets').innerHTML=presets.map(v=>'<button value="'+v+'">'+v+'×</button>').join('');
}
function setSpeed(value,manual=false){
  measurePlayback();
  // Use the range's step and bounds for the keyboard and buttons too.
  speedRange.value=value;
  state.rate=speedRange.valueAsNumber;
  if(current())current().speed=state.rate;
  if(manual&&state.dashboard?.byVoice&&current()?.narrator){
    const name=current().narrator;
    state.voiceSpeeds=[{name,rate:state.rate},...(state.voiceSpeeds||[]).filter(v=>v.name!==name)];
  }
  audio.defaultPlaybackRate=audio.playbackRate=state.rate;
  showChapterEnd();
  if(current()&&!playerInfo.hidden)updateBookOverview(current());
  const label=state.rate+'×';
  $('rateLabel').textContent=$('speedValue').value=label;
  $('rate').setAttribute('aria-label','Playback speed, '+label);
  speedRange.setAttribute('aria-valuetext',label);
  fill(speedRange);
  $('slower').disabled=state.rate===Number(speedRange.min);
  $('faster').disabled=state.rate===Number(speedRange.max);
  for(const btn of $('speedPresets').children)btn.setAttribute('aria-pressed',btn.value===speedRange.value);
  showListeningTime();
}
function adjustSpeed(direction){
  setSpeed(state.rate+direction*Number(speedRange.step),true);
  saved();
}
$('speedPanel').onbeforetoggle=e=>{if(e.newState==='open')showListeningTime();};
speedRange.oninput=()=>setSpeed(speedRange.valueAsNumber,true);
speedRange.onchange=saved;
$('slower').onclick=()=>adjustSpeed(-1);
$('faster').onclick=()=>adjustSpeed(1);
$('speedPresets').onclick=e=>{
  if(e.target.matches('button')){setSpeed(e.target.value,true);saved();}
};
$('extendedSpeed').onchange=e=>{
  configureSpeeds(e.target.checked);
  state.defaultRate=Math.min(state.defaultRate||1,Number(speedRange.max));
  if($('defaultSpeed')){
    $('defaultSpeed').max=speedRange.max;
    $('defaultSpeed').oninput();
  }
  setSpeed(state.rate);
  saved();
};
let beforeMute=.85;
function playerAction(action) {
  const b=current();
  if(!b)return;
  if(action==='toggle')return audio.paused?start(b):audio.pause();
  if(action==='back'||action==='forward')return seek(b.pos+(action==='back'?-1:1)*skipSeconds(action));
  if(action==='prev')return seek(queue.findLast(c=>c.at<b.pos-3)?.at??0);
  if(action==='next'){
    const next=queue.find(c=>c.at>b.pos+.1);
    return next?seek(next.at):toast('This is the last chapter.');
  }
  if(action==='mute'){
    if(state.volume)beforeMute=state.volume;
    setVolume(state.volume?0:beforeMute);saved();
  }
}
function setupPlayer(){
  applyPlayerOptions();
  if(state.mediaPriority)setMediaPriority(true);
  audio.volume=state.volume;
  state.defaultRate??=state.rate;
  configureSpeeds(state.rate>2||state.extendedSpeed===true);
  loadBookRate(current());
  if(current())queue=Library.chapters(current());
  updatePlayer();
}
$('volume').oninput=e=>setVolume(Number(e.target.value));
$('volume').onchange=saved;
scrubber.oninput=()=>showTimes(scrubber.valueAsNumber);
scrubber.onchange=()=>{
  if(displayedRange?.book!==current())return;
  seek(displayedRange.start+scrubber.valueAsNumber);
};
document.addEventListener('keydown',e=>{
  if($('listenerPanel').open)return;
  if(e.defaultPrevented)return;
  if(dialog.open||menu.matches(':popover-open')||$('settingsPanel').open)return;
  if(e.key==='Escape'&&document.body.classList.contains('focusListening')&&!$('speedPanel').matches(':popover-open')){
    e.preventDefault();$('leaveFocus').click();return;
  }
  if(e.key==='Escape'&&zoomBook&&!$('speedPanel').matches(':popover-open')){
    e.preventDefault();toggleWaveZoom();return;
  }
  if(e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='j'&&current()&&!mini){
    e.preventDefault();
    if(!e.repeat)openChapterFinder();
    return;
  }
  if(reading&&!mini&&e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='s'){e.preventDefault();if(!e.repeat)syncSelection();return;}
  if(e.key==='F11'&&current()&&!reading&&!mini){
    e.preventDefault();
    if(!e.repeat)setImmersive(!document.body.classList.contains('cinema'));
    return;
  }
  if(e.key==='Escape'&&document.body.classList.contains('cinema')&&!$('speedPanel').matches(':popover-open')){
    e.preventDefault();setImmersive(false);return;
  }
  if(!playerInfo.hidden&&!$('speedPanel').matches(':popover-open')){
    if(e.key==='Escape'){e.preventDefault();setExpanded(false);return;}
    if(e.ctrlKey&&[',','f','o'].includes(e.key.toLowerCase()))setExpanded(false);
  }
  if(e.ctrlKey&&e.key===','&&!mini&&!reading){e.preventDefault();showSettings();return;}
  if(previousSeek&&e.ctrlKey&&e.key.toLowerCase()==='z'&&!e.target.matches('textarea,input:not([type=range])')&&!e.target.isContentEditable){
    e.preventDefault();$('undoSeek').click();return;
  }
  if(current()&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey&&['[',']'].includes(e.key)
    &&!e.target.matches('input:not([type=range]),select,textarea')&&!e.target.isContentEditable){
    e.preventDefault();adjustSpeed(e.key==='['?-1:1);return;
  }
  if($('speedPanel').matches(':popover-open'))return;
  if(e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='m'&&current()){
    e.preventDefault();if(!e.repeat)toggleMini();return;
  }
  if(mini&&e.key==='Escape'){toggleMini();return;}
  if(e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='b'){
    e.preventDefault();if(!mini&&!e.repeat)openDesk();return;
  }
  if(e.ctrlKey&&e.key.toLowerCase()==='b'&&current()){
    e.preventDefault();if(!e.repeat)addBookmark();return;
  }
  if(reading&&!mini&&e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='f'){e.preventDefault();findName();return;}
  if(e.ctrlKey&&e.key.toLowerCase()==='f'){e.preventDefault();if(!mini)reading?findText():$('search').focus();return;}
  if(mini&&e.ctrlKey&&e.key.toLowerCase()==='o'){e.preventDefault();return;}
  if(e.ctrlKey&&e.key.toLowerCase()==='o'){e.preventDefault();$('files').click();return;}
  if(e.key==='Escape'&&reading){
    if(!nameFinder.hidden){nameFinder.hidden=true;return;}
    leaveReader();return;
  }
  if(e.target.matches('input,select,textarea')||!current())return;
  if(!mini&&reading&&paged()&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&['ArrowLeft','ArrowRight','PageUp','PageDown'].includes(e.key)){
    e.preventDefault();
    turnPage(['ArrowLeft','PageUp'].includes(e.key)?-1:1);
    return;
  }
  if(e.code==='Space'&&!e.repeat){
    if(e.target.matches('button:focus-visible')&&e.target.dataset.do!=='toggle')return;
    e.preventDefault();playerAction('toggle');
  }
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();
    playerAction(e.key==='ArrowLeft'?(e.shiftKey?'prev':'back'):(e.shiftKey?'next':'forward'));
  }
});
function mediaInfo(b){
  if(!navigator.mediaSession)return;
  const session=navigator.mediaSession;
  session.metadata=b?new MediaMetadata({title:b.title,artist:b.author||'',album:b.series||'Pagewave'}):null;
  session.playbackState=b?(isPlaying(b)?'playing':'paused'):'none';
}
function mediaControl(action){
  const b=current();
  if(!b)return;
  if(action==='play'){if(audio.paused)start(b);return;}
  if(action==='pause'||action==='stop'){audio.pause();return;}
  playerAction(action);
}
async function setMediaPriority(enabled){
  let ok=false;
  try{ok=await call('mediaPriority',{enabled});}catch{}
  state.mediaPriority=enabled&&ok;
  if(!ok){
    const message='Windows media keys are unavailable. Close other media apps and try again.';
    if($('toolsNotice')&&dialog.open)$('toolsNotice').textContent=message;
    else toast(message,6500);
  }
}
host.addEventListener('message',({data})=>{
  if(data.type==='mediaKey')mediaControl(data.action);
});
if(navigator.mediaSession){
  for(const [key,action] of Object.entries({play:'play',pause:'pause',stop:'stop',nexttrack:'next',previoustrack:'prev',seekforward:'forward',seekbackward:'back'})){
    try{navigator.mediaSession.setActionHandler(key,()=>mediaControl(action));}catch{/* Unsupported Windows media action. */}
  }
}
window.finishPlayback=()=>{measurePlayback(true);rememberReading();AbsShelf.saveText(reading);remember();endSession();audio.pause();};
window.finalState=()=>{window.finishPlayback();return profileSnapshot();};
// Wait for all deferred scripts (including Edition) before accepting a fast host reply.
document.addEventListener('DOMContentLoaded',()=>host.postMessage('ready'),{once:true});

// The existing audio element and scrubber remain mounted in all three layouts.
function paintBackdrop(b){
  const shade=$('playerShade'),key=JSON.stringify([b.id,b.customCover,b.cover,b.title]);
  if(shade.dataset.key===key)return;
  showWorld();
  shade.dataset.key=key;
  shade.innerHTML=cover(b);
  shade.setAttribute('aria-hidden','true');
  const image=shade.querySelector('img');
  if(image)image.loading='eager';
}
async function setImmersive(enabled){
  if(enabled){
    if(!current()||mini||reading||resizing)return;
    setExpanded(true);
  }
  try{
    document.body.classList.toggle('cinema',enabled);
    if(!enabled)focusListening(false);
    showWorld();
    if(enabled)paintBackdrop(current());
    else{
      $('playerShade').replaceChildren();
      delete $('playerShade').dataset.key;
    }
    $('immersive').title=(enabled?'Exit full screen':'Full screen')+' (F11)';
    $('immersive').setAttribute('aria-pressed',String(enabled));
    $('immersive').innerHTML=icon(enabled?'compact':'expand');
    await call('immersive',{enabled});
  }catch(err){
    document.body.classList.remove('cinema');
    focusListening(false);showWorld();
    toast(err.message);
  }
}
$('immersive').onclick=()=>setImmersive(!document.body.classList.contains('cinema'));

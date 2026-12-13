'use strict';
let audio=new Audio(), activeTrack=null, lastSave=0, sleepEnd=0, timer, queue=[];
const current=()=>book(state.current);
const isPlaying=b=>b&&state.current===b.id&&!audio.paused;
let listeningSample=null;
function measurePlayback(stop=false){
  const time=Date.now(),position=audio.currentTime;
  if(!audio.seeking&&listeningSample){
    Library.addListening(state.activity.days,Library.listeningDelta(listeningSample,position,time),time);
  }
  listeningSample=stop||audio.paused||audio.seeking||audio.ended?null:{time,position,rate:audio.playbackRate};
}
const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t)%60].slice(t>=3600?0:1).map(n=>String(n).padStart(2,'0')).join(':');
function fill(el){el.style.setProperty('--fill',(el.value/el.max*100)+'%');}
function reportPosition() {
  const b=current();
  if(!b)return;
  followPosition(b);
  if(!$('seek').matches(':active')){
    $('elapsed').textContent=clock(b.pos);
    $('remaining').textContent='−'+clock(Math.max(0,b.duration-b.pos));
    $('seek').max=b.duration;
    $('seek').value=b.pos;
    $('seek').setAttribute('aria-valuetext',clock(b.pos)+' of '+clock(b.duration));
    fill($('seek'));
  }
  const chapter=queue.findLast(c=>c.at<=b.pos+.05);
  $('now').querySelector('.meta span').textContent=queue.length>1?chapter?.title||b.title:b.author||'Unknown author';
  const info=document.querySelector('article[data-id="'+b.id+'"] .progress');
  if(info){
    info.querySelector('span').textContent=left(b);
    info.querySelector('progress').value=percent(b);
  }
}
function updatePlayer(){
  const b=current();
  $('player').hidden=!b;
  if(!b)return;
  $('now').innerHTML=cover(b)+'<div class="meta"><strong>'+esc(b.title)+'</strong><span></span></div>';
  $('now').title=b.title+' · View chapters';
  $('toggle').innerHTML=icon(isPlaying(b)?'pause':'play');
  $('toggle').title=isPlaying(b)?'Pause':'Play';
  $('rate').textContent=state.rate+'×';
  $('volume').value=audio.volume;
  $('mute').innerHTML=icon(audio.volume?'sound':'mute');
  $('mute').title=audio.volume?'Mute':'Unmute';
  fill($('volume'));
  document.querySelectorAll('article .quick,.seriesList article [data-do=play]').forEach(btn=>{
    const item=book(btn.closest('article').dataset.id);
    const playing=isPlaying(item);
    btn.innerHTML=icon(playing?'pause':'play');
    if(btn.classList.contains('primary'))btn.append(playing?'Pause':item.pos?'Resume':'Up next');
    btn.title=(playing?'Pause ':'Play ')+item.title;
    if(btn.classList.contains('quick'))btn.classList.toggle('playing',playing);
  });
  reportPosition();
}
function remember(){
  if(activeTrack&&current()&&!current().done&&audio.readyState>=1&&!audio.seeking&&!audio.error)
    current().pos=Math.min(current().duration,activeTrack.offset+audio.currentTime);
}
function resetAudio(){
  measurePlayback(true);
  const old=audio;
  audio=new Audio();
  audio.volume=state.volume;
  audio.defaultPlaybackRate=audio.playbackRate=state.rate;
  activeTrack=null;
  old.pause();
  old.removeAttribute('src');
  old.load();
}
function stopPlayer(){
  if(reading)leaveReader();
  resetAudio();
  state.current=null;
  sleep(0);
  updatePlayer();
}
function start(b,pos,play=true) {
  if(!b)return;
  measurePlayback(true);
  remember();
  const change=current()!==b;
  if(b.done&&!state.activity.completed[b.id])b.finishedBeforeTracking=true;
  if(change)queue=Library.chapters(b);
  const target=Math.max(0,Math.min(pos??(b.done||b.pos>=b.duration?0:b.pos),Math.max(0,b.duration-.05)));
  const part=Library.locate(b,target);
  state.current=b.id;
  b.pos=target;
  b.done=false;
  b.played=Date.now();
  if(change||part.i!==activeTrack?.i||audio.error) {
    resetAudio();
    const source=audio;
    activeTrack=part;
    source.src=part.track.src;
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
      if(Date.now()-lastSave>=4000){saved();lastSave=Date.now();if(page==='stats'&&!reading)refreshStatistics();}
    };
    source.onseeking=()=>{if(source===audio)listeningSample=null;};
    source.onwaiting=()=>{if(source===audio)measurePlayback(true);};
    source.onratechange=()=>{if(source===audio)measurePlayback();};
    source.onplaying=()=>{
      if(source!==audio)return;
      measurePlayback();
      if(b.dnf){b.dnf=false;saved();render();}
      updatePlayer();
    };
    source.onpause=()=>{
      if(source!==audio||source.ended)return;
      measurePlayback(true);
      if(page==='stats'&&!reading)refreshStatistics();
      remember();saved();updatePlayer();
    };
    source.onended=()=>{
      if(source!==audio)return;
      if(part.i+1<b.tracks.length)return start(b,part.offset+part.track.seconds);
      b.pos=b.duration;b.done=true;b.dnf=false;
      completeBook(b);
      resetAudio();saved();render();updatePlayer();
    };
    source.onerror=()=>{
      if(source!==audio)return;
      toast(b.remote&&!b.offline?'Streaming failed. Check Connections or try downloading this book.':'Cannot play “'+part.track.name+'”. Check the file location and audio format.',8500);
      updatePlayer();
    };
  }
  audio.currentTime=part.time;
  if(play){
    const a=audio;
    a.play().catch(err=>{
      if(a===audio&&!a.error&&err.name!=='AbortError')toast('Playback failed. Check the audio file and try again.');
    });
  }else audio.pause();
  if(change||page==='progress'||page==='finished'||page==='series')render();
  saved();updatePlayer();
}
function seek(t) {
  if(!current())return;
  start(current(),t,!audio.paused);
}
function setVolume(n) {
  audio.volume=state.volume=n;
  $('volume').value=n;
  fill($('volume'));
  $('mute').innerHTML=icon(n?'sound':'mute');
  $('mute').title=n?'Mute':'Unmute';
}
function sleep(mins) {
  clearInterval(timer);
  sleepEnd=mins?Date.now()+mins*60000:0;
  const tick=()=>{
    if(sleepEnd&&Date.now()>=sleepEnd){
      audio.pause();sleep(0);toast('Sleep timer ended');return;
    }
    $('sleep').classList.toggle('active',!!sleepEnd);
    $('sleep').title=sleepEnd?'Sleep timer · '+clock((sleepEnd-Date.now())/1000):'Sleep timer';
  };
  tick();
  if(mins)timer=setInterval(tick,1000);
}
let beforeMute=.85;
function playerAction(action,el,id) {
  const b=current();
  if(!b)return;
  if(action==='toggle')return audio.paused?start(b):audio.pause();
  if(action==='back'||action==='forward')return seek(b.pos+(action==='back'?-15:15));
  if(action==='prev')return seek(queue.findLast(c=>c.at<b.pos-3)?.at??0);
  if(action==='next'){
    const next=queue.find(c=>c.at>b.pos+.1);
    return next?seek(next.at):toast('This is the last chapter.');
  }
  if(action==='rate')return popup(el,[.5,.75,.9,1,1.1,1.25,1.5,1.75,2,2.5,3].map(v=>['speed',v+'×',v===state.rate?'check':null,v]));
  if(action==='speed'){state.rate=audio.defaultPlaybackRate=audio.playbackRate=Number(id);updatePlayer();saved();}
  if(action==='sleep')return popup(el,[...(sleepEnd?[['timer','Cancel timer · '+clock((sleepEnd-Date.now())/1000),'close',0]]:[]),
    ...[10,15,30,45,60,90].map(v=>['timer',v+' minutes','moon',v])]);
  if(action==='timer'){sleep(Number(id));toast(id==='0'?'Sleep timer off':'Playback will pause in '+id+' minutes.');}
  if(action==='mute'){
    if(audio.volume)beforeMute=audio.volume;
    setVolume(audio.volume?0:beforeMute);saved();
  }
}
function setupPlayer(){
  audio.volume=state.volume;
  if(current())queue=Library.chapters(current());
  updatePlayer();
}
$('volume').oninput=e=>setVolume(Number(e.target.value));
$('volume').onchange=saved;
$('seek').oninput=e=>{
  const t=Number(e.target.value);
  $('elapsed').textContent=clock(t);
  $('remaining').textContent='−'+clock(current().duration-t);
  fill(e.target);
};
$('seek').onchange=e=>seek(Number(e.target.value));
document.addEventListener('keydown',e=>{
  if(dialog.open||menu.matches(':popover-open'))return;
  if(e.ctrlKey&&e.key.toLowerCase()==='b'&&current()){
    e.preventDefault();if(!e.repeat)addBookmark();return;
  }
  if(e.ctrlKey&&e.key.toLowerCase()==='f'){e.preventDefault();$('search').focus();return;}
  if(e.ctrlKey&&e.key.toLowerCase()==='o'){e.preventDefault();$('files').click();return;}
  if(e.key==='Escape'&&reading){leaveReader();return;}
  if(e.target.matches('input,select,textarea')||!current())return;
  if(reading&&paged()&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&['ArrowLeft','ArrowRight','PageUp','PageDown'].includes(e.key)){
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
window.finalState=()=>{measurePlayback(true);rememberReading();remember();audio.pause();return state;};
host.postMessage('ready');

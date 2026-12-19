'use strict';
const $=id=>document.getElementById(id);
const direct=$('absLogin');
const expired=direct?'Session ended. Sign in again.':'Session ended. Pair again on the PC.';
const audio=$('audio'),timeline=$('timeline');
PagewaveFox.watch(audio);
let books=[],selected=null,part=-1,offset=0,speed=1,code='',busy=false,screen='',filter=false;
const compact=matchMedia('(max-width: 860px)');
const mobileApple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let initialSeek=null,opening=0,unsaved=false;
let pending=Promise.resolve(),conflict=false,lastSent=0,checking=false;
let profiles=[],profile=null,loadNumber=0,artRevision=0;
function clock(seconds){
  const t=Math.floor(seconds);
  return [Math.floor(t/3600),Math.floor(t/60)%60,t%60].slice(t>=3600?0:1).map(x=>String(x).padStart(2,'0')).join(':');
}
function savedMark(visible){
  const mark=$('savedMark');
  const label=direct?'Synced to Audiobookshelf':'Saved on PC';
  mark.hidden=!visible;
  mark.title=label;
  mark.setAttribute('aria-label',label);
}
function notice(message){$('notice').textContent=message;}
function placeSaveMark(){
  const holder=compact.matches&&screen==='playing'?$('saveSlot'):document.querySelector('.brand');
  holder.appendChild($('savedMark'));
}
compact.addEventListener('change',placeSaveMark);
function show(id){
  document.querySelector('.finishEditor')?.remove();
  screen=id;
  document.body.dataset.screen=id;
  placeSaveMark();
  if(direct)window.CompanionShelf?.screen(id,profile?.missing===true);
  savedMark(false);
  for(const name of ['pairing','picker','library','playing'])$(name).hidden=name!==id;
  $('leave').hidden=id==='pairing';
  window.scrollTo(0,0);
  notice('');
  window.Pocket?.screen(id);
}
function request(path,body){
  const options={cache:'no-store',mode:'same-origin',redirect:'error',referrerPolicy:'same-origin'};
  if(body!=null)Object.assign(options,{method:'POST',body,keepalive:true});
  return fetch(path,options);
}
function lock(message){
  opening++;unsaved=false;
  clearMedia();$('findBook').value='';$('parts').textContent='';initialSeek=null;
  profiles=[];profile=null;filter=false;loadNumber++;
  document.body.removeAttribute('data-room');document.body.classList.remove('dimRoom');
  $('handoff').hidden=true;$('handoff').textContent='';$('handoff').onclick=null;
  $('shelfTitle').textContent='Your books';$('welcome').textContent='';
  if(screen==='picker')closePicker();
  $('singleProfile').textContent=$('switchProfile').textContent='';
  $('switchProfile').removeAttribute('aria-label');
  $('switchProfile').title=$('singleProfile').title='';
  selected=null;books=[];code='';busy=false;
  audio.pause();audio.removeAttribute('src');audio.load();
  $('sync').textContent=$('elapsed').textContent=$('total').textContent='';
  timeline.value=0;
  $('art').textContent=$('shelf').textContent=$('title').textContent=$('author').textContent=$('chapter').textContent='';
  show('pairing');digits();notice(message);
  if(!direct)$('keypad').firstChild.focus();
}
function digits(){
  $('digits').textContent=code.padEnd(6,'·');
  $('keypad').lastChild.disabled=busy||code.length!==6;
}
async function key(k){
  if(busy)return;
  notice('');
  if(k==='⌫')code=code.slice(0,-1);
  else if(k==='Pair'){
    if(code.length!==6)return;
    busy=true;digits();
    try{
      const r=await request('/pair',code);
      if(!r.ok)return lock('Code unavailable. Choose New code on your PC and try again.');
      code='';await library();
    }catch(e){lock('Cannot reach Pagewave. Check the PC and network.');}
    finally{busy=false;}
  }else if(code.length<6)code+=k;
  digits();
  if(code.length===6)$('keypad').lastChild.focus();
}
for(const k of ['1','2','3','4','5','6','7','8','9','⌫','0','Pair']){
  const button=document.createElement('button');
  button.textContent=k;button.onclick=()=>key(k);$('keypad').appendChild(button);
}
function art(b){
  const div=document.createElement('div'),title=document.createElement('span');
  div.setAttribute('aria-hidden','true');
  div.className='art t'+(b.title.length%5);title.textContent=b.title;div.appendChild(title);
  if(b.cover){
    const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';
    img.onerror=()=>img.remove();img.src='/cover/'+b.id;div.appendChild(img);
  }
  return div;
}
$('findBook').oninput=()=>list(null,true);
function calendarDay(stamp,manual=true){
  if(!stamp)return '';
  const d=new Date(stamp);
  if(!Number.isFinite(d.getTime()))return '';
  if(manual&&d.getUTCHours()===12&&stamp%3600000===0)return d.toISOString().slice(0,10);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
function editFinish(b,trigger){
  const sheet=document.createElement('dialog');
  sheet.className='finishEditor';
  sheet.innerHTML='<form><h2>Finished on</h2><p></p><input type="date" required min="1000-01-01" aria-label="Finish date"><small>Updates this Audiobookshelf account on all devices. Your listening position stays the same.</small><p role="alert"></p><footer><button type="button">Cancel</button><button type="submit">Save date</button></footer></form>';
  const form=sheet.firstChild,input=form.querySelector('input'),save=form.querySelector('[type=submit]'),error=form.querySelector('[role=alert]');
  form.querySelector('p').textContent=b.title;
  input.max=calendarDay(Date.now(),false);input.value=calendarDay(b.finishedAt)||input.max;
  const expected=b.finishedAt||0,revision=b.played;
  sheet.onclose=()=>sheet.remove();
  form.querySelector('button').onclick=()=>sheet.close();
  form.onsubmit=async e=>{
    e.preventDefault();
    if(save.disabled||!books.includes(b))return;
    if(input.value===calendarDay(expected)){sheet.close();return;}
    save.disabled=input.disabled=true;error.textContent='Saving…';
    try{
      const r=await request('/finish/'+b.id,JSON.stringify({date:input.value,expected,revision}));
      if(!sheet.isConnected||!books.includes(b))return;
      if(r.status===401)return lock(expired);
      if(!r.ok)throw Error();
      const value=await r.json();
      if(!value.done||calendarDay(value.finishedAt)!==input.value)throw Error();
      Object.assign(b,value);trigger.textContent='Finished · '+input.value;
      sheet.close();notice('Finish date saved to Audiobookshelf.');
    }catch{error.textContent='Could not confirm this date. Refresh your library to check for changes before trying again.';}
  };
  document.body.append(sheet);sheet.showModal();
}
// Keep the current shelf's cards during search. A normal refresh replaces
// them so updated metadata, progress, and profile permissions take effect.
let shelfCards=new WeakMap();
function list(focus,typing=false){
  const shelf=$('shelf');
  if(!typing)shelfCards=new WeakMap();
  if(window.Pocket?.atHome()){
    if(shelf.firstChild)shelf.replaceChildren();
    return;
  }
  const rows=[];
  $('filter').setAttribute('aria-pressed',String(filter));
  let target;
  const query=compact.matches?$('findBook').value.trim().toLocaleLowerCase():'';
  for(const b of books){
    if(query&&![b.title,b.author,b.narrator,b.series].join(' ').toLocaleLowerCase().includes(query))continue;
    if(filter&&(!b.pos||b.done||b.dnf))continue;
    if(typing&&shelfCards.has(b)){rows.push(shelfCards.get(b));continue;}
    const btn=document.createElement('button'),title=document.createElement('b'),detail=document.createElement('small');
    title.textContent=b.title;
    detail.textContent=(b.dnf?'DNF':b.done?'Finished':b.pos?Math.floor(b.pos/10/b.duration)+'% · '+clock(b.pos/1000):clock(b.duration))+' · '+(b.author||'Unknown author');
    const cover=art(b);
    if(b.pos>0&&!b.done){
      const progress=document.createElement('progress');
      progress.max=b.duration;progress.value=b.pos/1000;
      cover.appendChild(progress);
    }
    btn.append(cover,title,detail);btn.onclick=()=>openBook(b);
    if(direct&&b.done){
      const card=document.createElement('div'),edit=document.createElement('button');
      card.className='finishedCard';edit.className='editFinish';
      edit.textContent=b.finishedAt?'Finished · '+calendarDay(b.finishedAt):'Set finish date';
      edit.setAttribute('aria-label','Edit finish date for '+b.title);
      edit.onclick=()=>editFinish(b,edit);
      detail.textContent=b.author||'Unknown author';
      card.append(btn,edit);rows.push(card);
    }else rows.push(btn);
    shelfCards.set(b,rows[rows.length-1]);
    if(focus===b.id)target=btn;
  }
  if(!typing||rows.length!==shelf.children.length||rows.some((row,i)=>row!==shelf.children[i])){
    const fragment=document.createDocumentFragment();
    for(const row of rows)fragment.appendChild(row);
    shelf.replaceChildren(fragment);
  }
  if(!shelf.children.length)shelf.textContent=query?'No matching books.':filter?'No books in progress.':direct?'No audiobooks found for this account.':'No books available. Check sharing on the PC.';
  if(!compact.matches)(target||(!$('handoff').hidden&&$('handoff'))||shelf.querySelector('button')||$('filter')).focus();
}
function portrait(p){
  const face=document.createElement('span');
  face.className='portrait';
  face.setAttribute('aria-hidden','true');
  // The markup comes only from the packaged illustrations. A missing photo
  // leaves the selected illustration visible, even on an interrupted stream.
  face.innerHTML=Object.prototype.hasOwnProperty.call(portraitArt,p.avatar)?portraitArt[p.avatar]:portraitArt.library;
  if(p.photo){
    const img=document.createElement('img');
    img.alt='';img.onload=()=>{face.textContent='';face.appendChild(img);};
    // Some TV browsers reuse in-memory images despite no-store.
    img.src='/portrait/'+encodeURIComponent(p.id)+'?v='+artRevision;
  }
  return face;
}
function profileBadge(){
  const canSwitch=profiles.length>1;
  $('switchProfile').hidden=!canSwitch;
  $('singleProfile').hidden=canSwitch;
  const badge=$(canSwitch?'switchProfile':'singleProfile');
  const name=document.createElement('span');
  name.textContent=profile.name;
  badge.textContent='';badge.append(portrait(profile),name);
  badge.title=profile.name;
  if(canSwitch)badge.setAttribute('aria-label',profile.name+' · Switch profile');
}
function pickProfile(){
  loadNumber++;
  show('picker');
  $('cancelPicker').hidden=!profile;
  const choices=$('profileChoices');
  choices.textContent='';
  let target;
  for(const p of profiles){
    const active=!!profile&&profile.id===p.id;
    const btn=document.createElement('button'),name=document.createElement('b'),role=document.createElement('small');
    btn.className='profileChoice';btn.setAttribute('aria-pressed',String(active));
    name.textContent=p.name;
    role.textContent=active?'Listening now':p.id==='owner'?'Library owner':p.child?'Child':'Listener';
    btn.append(portrait(p),name,role);
    btn.onclick=()=>active?cancelPicker():library(null,p);
    choices.appendChild(btn);
    if(active)target=btn;
  }
  (target||choices.firstChild).focus();
}
function closePicker(){
  $('profileChoices').textContent='';
  if(history.state&&history.state.picker)history.back();
}
function cancelPicker(){
  if(!profile||screen!=='picker')return;
  loadNumber++;
  show('library');closePicker();
  $('switchProfile').focus();
}
$('cancelPicker').onclick=cancelPicker;
$('switchProfile').onclick=()=>{
  if(!history.state||!history.state.picker)history.pushState({picker:true},'');
  pickProfile();
};
window.addEventListener('popstate',()=>{
  if(screen==='picker'&&profile)cancelPicker();
  else if(screen==='library'&&history.state&&history.state.picker&&profiles.length>1)pickProfile();
});
async function library(focus,chosen=profile){
  const load=++loadNumber;
  try{
    if(!chosen){
      const access=await request('/profiles');
      if(load!==loadNumber)return;
      if(access.status===401)return lock('');
      if(!access.ok)throw Error();
      const authorised=await access.json();
      if(load!==loadNumber)return;
      profiles=authorised;
      artRevision=Date.now();
      if(!profiles.length)return lock('Ask the owner to pair this device again.');
      if(profile){
        chosen=profiles.find(p=>p.id===profile.id);
        if(!chosen)return lock('This profile is no longer shared. Pair again on the PC.');
      }else if(profiles.length>1)return pickProfile();
      else chosen=profiles[0];
    }
    const r=await request('/books/'+encodeURIComponent(chosen.id));
    if(load!==loadNumber)return;
    if(r.status===401)return lock('');
    if(!r.ok)throw Error();
    const next=await r.json();
    if(load!==loadNumber)return;
    if(!profile||profile.id!==chosen.id){filter=false;$('findBook').value='';}
    profile=chosen;books=next;
    if(direct&&selected){
      const index=books.findIndex(b=>b.id===selected.id);
      if(index>=0)books[index]=selected;
      else{audio.pause();clearMedia();selected=null;initialSeek=null;audio.removeAttribute('src');audio.load();}
    }
    if(screen==='picker')closePicker();
    profileBadge();
    books.sort((a,b)=>(!b.done&&b.played||0)-(!a.done&&a.played||0));
    greet();show('library');list(focus);
  }catch(e){
    if(load===loadNumber&&direct&&selected)return notice('Cannot refresh your library. Check your connection and retry.');
    if(load===loadNumber)lock(direct?'Cannot load your shelf. Check Audiobookshelf and reload.':'Could not load the shelf. Check the PC and reload this page.');}
}
function nextVolume(book,library){
  const key=b=>(b.series||'').trim().replace(/\s+/g,' ').toLowerCase();
  if(!key(book)||book.volume==null)return;
  return library.filter(b=>!b.done&&!b.dnf&&key(b)===key(book)&&b.volume!=null&&+b.volume>+book.volume)
    .sort((a,b)=>a.volume-b.volume)[0];
}
function greet(clockOnly=false){
  if(!profile)return;
  const hour=new Date().getHours();
  document.body.dataset.room=profile.room==='day'?Welcome.period(hour):profile.room;
  document.body.classList.toggle('dimRoom',profile.night&&(hour>=21||hour<6));
  if(clockOnly&&window.Pocket){
    if(Pocket.atHome())label('shelfTitle',Welcome.greeting(profile.nickname||profile.name));
    return;
  }
  $('shelfTitle').textContent=Welcome.greeting(profile.nickname||profile.name);
  if(window.Pocket)return Pocket.greetHome();
  const lead=books.find(b=>b.pos&&!b.done);
  const jump=$('handoff');
  const finished=!lead&&books.filter(b=>b.done&&b.series).sort((a,b)=>b.played-a.played)[0];
  const target=lead?.from?lead:finished&&nextVolume(finished,books);
  jump.hidden=!target;
  jump.replaceChildren();
  if(target){
    const info=document.createElement('span'),action=document.createElement('strong'),
          name=document.createElement('b'),detail=document.createElement('small');
    action.textContent=lead?'Continue listening':'Next in series';
    name.textContent=target.title;
    detail.textContent=lead?clock(lead.pos/1000)+' · '+Math.floor(100*lead.pos/1000/lead.duration)+'% played':target.author;
    info.append(action,name,detail);
    jump.append(art(target),info);
  }
  jump.onclick=()=>{if(target&&books.includes(target))openBook(target);};
  if(target&&lead){$('welcome').textContent='Last heard on '+lead.from;return;}
  const next=lead&&(lead.chapters.find(c=>c.at>lead.pos/1000)?.at||lead.duration);
  const tail=lead?'  ·  '+clock((next-lead.pos/1000)/(lead.speed||1))+' to the next break in '+lead.title:'';
  $('welcome').textContent=profile.tone==='Minimal'?'':Welcome.line(profile.tone,lead&&{...lead,pos:lead.pos/1000})+tail;
}
setInterval(()=>{if(screen==='library'&&!document.hidden)greet(true);},60000);
$('filter').onclick=()=>{filter=!filter;list();};
$('reload').onclick=()=>library(null,null);
function position(){return Math.min(selected.duration,offset+(audio.currentTime||0));}
function chapterIndex(t){
  let lo=0,hi=selected.chapters.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(selected.chapters[mid].at<=t)lo=mid+1;else hi=mid;
  }
  return Math.max(0,lo-1);
}
function label(id,value){
  const el=$(id);
  if(el.textContent!==value)el.textContent=value;
}
function update(){
  if(!selected)return;
  const t=position(),index=chapterIndex(t);
  window.Pocket?.update(t,index);
  label('chapter',selected.chapters[index].title);
  label('chapterNumber',(index+1)+' of '+selected.chapters.length+' · '+clock(selected.chapters[index].at));
  if($('parts').selectedIndex!==index)$('parts').selectedIndex=index;
  const end=selected.chapters[index+1]?.at||selected.duration;
  label('chapterLeft',clock(Math.max(0,end-t)/speed)+' left in chapter');
  label('elapsed',clock(t));
  label('total',clock(selected.duration));
  timeline.value=t;
  timeline.style.setProperty('--played',Math.min(100,t*100/selected.duration).toFixed(2)+'%');
  const playLabel=audio.paused?'Play':'Pause';
  if($('play').getAttribute('aria-label')!==playLabel){
    $('play').setAttribute('aria-label',playLabel);
    $('play').classList.toggle('playing',!audio.paused);
  }
  const time=clock(t)+' of '+clock(selected.duration);
  if(timeline.getAttribute('aria-valuetext')!==time)timeline.setAttribute('aria-valuetext',time);
  const last=index+1>=selected.chapters.length;
  if($('next').disabled!==last)$('next').disabled=last;
  label('rate',speed+'×');
  label('speedText',speed+'×');
  if(+$('speedChoice').value!==speed)$('speedChoice').value=String(speed);
  const rateLabel='Playback speed, '+speed+'×';
  if($('rate').getAttribute('aria-label')!==rateLabel)$('rate').setAttribute('aria-label',rateLabel);
}
// Serialise writes. A pause, rewind or late TV update must never overwrite
// playback that has already moved to a different position on another screen.
function save(finished=false){
  const b=selected;
  if(!b||conflict||initialSeek!=null||!audio.readyState||audio.seeking)return pending;
  if(audio.ended&&part===b.tracks.length-1)finished=true;
  const ms=Math.round((finished?b.duration:position())*1000);
  lastSent=Date.now();
  pending=pending.then(async()=>{
    if(conflict||b!==selected||(b.pos===ms&&(!finished||b.done)))return;
    try{
      const r=await request('/position/'+b.id,[b.pos,ms,finished?1:0,...(direct?[b.played,b.done?1:0]:[])].join(','));
      if(b!==selected)return;
      if(r.status===401)return lock(expired);
      if(r.status===409){
        conflict=true;savedMark(false);$('sync').textContent='';audio.pause();
        unsaved=false;
        notice(direct?'Your place changed on another device. Nothing was overwritten. Return to Library to reload.':'This book changed or is playing on the PC. Return to Library to reload your place.');return;
      }
      if(!r.ok)throw Error();
      const saved=await r.json();
      if(b!==selected)return;
      unsaved=false;
      if(direct)Object.assign(b,saved);
      else {b.pos=saved;b.done=finished;}
      if(finished&&profile?.tone!=='Minimal'){
        const next=nextVolume(b,books);
        notice(next?'Book finished · Next in the series: '+next.title:'Book finished. Take a moment to savour the ending.');
      }
      if(finished&&screen==='library')greet();
      window.Pocket?.update(position(),chapterIndex(position()));
      savedMark(true);
      $('sync').textContent=finished&&profile?.tone==='Minimal'?'Book completed':'';
    }catch(e){if(b===selected){
      unsaved=true;window.Pocket?.update(position(),chapterIndex(position()));savedMark(false);$('sync').textContent='Position not saved. Check the connection and pause to retry.';
    }}
  });
  return pending;
}
function play(){
  audio.playbackRate=speed;
  audio.play().catch(e=>{if(e.name!=='AbortError'&&selected)notice('Press Play to start. If this fails, try another audio format.');});
}
function seek(t,resume){
  if(!selected||conflict)return;
  opening++;
  t=Math.min(Math.max(0,t),Math.max(0,selected.duration-.05));
  let i=0,base=0;
  while(i<selected.tracks.length-1&&base+selected.tracks[i]<=t){base+=selected.tracks[i++];}
  if(i!==part){
    offset=base;part=i;
    audio.src='/audio/'+selected.id+'/'+i;
    audio.defaultPlaybackRate=speed;
  }
  initialSeek=audio.readyState===0&&t>base?t-base:null;
  audio.currentTime=t-base;
  if(resume)play();else audio.pause();
  update();
}
$('parts').onchange=()=>seek(selected.chapters[$('parts').selectedIndex].at,!audio.paused);
function clearMedia(){
  try{if('mediaSession' in navigator)navigator.mediaSession.metadata=null;}catch{}
}
function mobileMedia(b){
  if(!('mediaSession' in navigator)||typeof MediaMetadata==='undefined')return;
  try{
    navigator.mediaSession.metadata=new MediaMetadata({title:b.title,artist:b.author||'',album:b.series||'Pagewave',
      artwork:[{src:b.cover?'/cover/'+b.id:'/companion.png'}]});
    for(const [name,id] of Object.entries({play:'play',pause:'play',seekbackward:'rewind',seekforward:'skip',previoustrack:'prev',nexttrack:'next'})){
      try{navigator.mediaSession.setActionHandler(name,()=>{
        if(!selected||name==='play'&&!audio.paused||name==='pause'&&audio.paused)return;
        $(id).click();
      });}catch{}
    }
  }catch{}
}
async function openBook(b,previous=null){
  if(direct&&!previous&&selected){
    if(selected.id===b.id&&!conflict&&window.Pocket){Pocket.expand();return;}
    const current=selected,attempt=++opening;
    audio.pause();await save();
    if(current!==selected||opening!==attempt||screen!=='library')return;
    if(unsaved&&!confirm('Switch books without saving your latest position?'))return;
  }
  if(direct||previous){
    const ticket=++opening,load=loadNumber;
    const valid=()=>ticket===opening&&load===loadNumber&&
      (previous?(direct||screen==='playing')&&selected===previous&&audio.ended&&!conflict:screen==='library');
    notice('Loading your place…');
    try{
      const response=await request(direct?'/book/'+b.id:'/books/'+encodeURIComponent(profile.id));
      if(!valid())return;
      if(response.status===401)return lock(expired);
      if(!response.ok)throw Error();
      const latest=await response.json();
      if(!valid())return;
      const fresh=direct?latest:latest.find(item=>item.id===b.id);
      if(previous&&(!fresh||!Welcome.nextPart(previous,[{...b,...fresh}]))){
        notice('Book finished. Return to Library to check the next part.');return;
      }
      Object.assign(b,fresh);
    }catch{
      if(valid())notice('Could not open this audiobook. Check your server and try again.');
      return;
    }
  }
  unsaved=false;
  const chapters=document.createDocumentFragment();
  for(const [index,c] of b.chapters.entries())chapters.append(new Option(c.title+' · '+clock(c.at),index));
  $('parts').replaceChildren(chapters);
  mobileMedia(b);
  selected=b;part=-1;conflict=false;speed=b.speed;lastSent=Date.now();
  const options=[...new Set([...speeds,speed])].sort((a,b)=>a-b);
  $('speedChoice').replaceChildren(...options.map(n=>new Option(n+'×',String(n),false,n===speed)));
  if(!previous||!direct||screen==='playing')show('playing');
  else notice('');
  $('sync').textContent='';$('art').textContent='';$('art').appendChild(art(b));
  $('author').textContent=b.author||'Unknown author';$('title').textContent=b.title;
  timeline.max=Math.ceil(b.duration);
  seek(b.done?0:b.pos/1000,true);
  if(direct&&screen==='library'){greet();list();}
  if(!compact.matches&&screen==='playing')$('play').focus();
}
async function leaveBook(){
  opening++;
  const id=selected.id;
  audio.pause();await save();
  if(!selected)return;
  if(unsaved&&!confirm('Your latest position has not synced. Leave without saving it?'))return;
  clearMedia();initialSeek=null;selected=null;audio.removeAttribute('src');audio.load();
  await library(id);
}
$('back').onclick=()=>window.Pocket&&!conflict?Pocket.minimise():leaveBook();
$('leave').onclick=async()=>{
  opening++;
  audio.pause();await save();
  if(unsaved&&!confirm('Your latest position has not synced. Sign out without saving it?'))return;
  try{
    const r=await request('/leave','');
    if(!r.ok&&r.status!==401)throw Error();
    lock(direct?'Signed out.':'Disconnected.');
  }catch{notice('Could not disconnect. Check the network and retry.');}
};
$('play').onclick=()=>{
  if(conflict)return;
  notice('');
  if(audio.ended)seek(0,true);
  else if(audio.paused)play();else audio.pause();
};
$('skip').onclick=()=>seek(position()+15,!audio.paused);
$('rewind').onclick=()=>seek(position()-15,!audio.paused);
$('prev').onclick=()=>seek(selected.chapters[Math.max(0,chapterIndex(position())-1)].at,!audio.paused);
$('next').onclick=()=>{
  const next=selected?.chapters[chapterIndex(position())+1];
  if(next)seek(next.at,!audio.paused);
};
const speeds=[.5,.75,1,1.25,1.5,1.75,2];
function changeSpeed(rate){
  speed=rate;audio.playbackRate=speed;audio.defaultPlaybackRate=speed;update();
}
$('rate').onclick=()=>changeSpeed(speeds.find(n=>n>speed)||.5);
$('speedChoice').onchange=e=>changeSpeed(+e.target.value);
timeline.oninput=()=>seek(+timeline.value,!audio.paused);
audio.onloadedmetadata=()=>{
  if(initialSeek!=null&&Math.abs(audio.currentTime-initialSeek)>.25)audio.currentTime=initialSeek;
  initialSeek=null;update();
};
audio.onplay=update;
audio.onpause=()=>{update();if(!audio.ended)save();};
audio.onseeked=()=>{update();if(audio.paused)save();};
audio.ontimeupdate=()=>{update();if(selected&&!audio.paused&&Date.now()-lastSent>5000)save();};
audio.onended=()=>{
  if(!selected)return;
  if(part+1<selected.tracks.length)seek(offset+selected.tracks[part],true);
  else {
    const previous=selected,ticket=opening;
    update();
    save(true).then(()=>{
      if(previous!==selected||ticket!==opening||!audio.ended||!previous.done||unsaved||conflict)return;
      const next=Welcome.nextPart(previous,books);
      if(next)openBook(next,previous);
    });
  }
};
audio.onerror=()=>{if(selected)notice('Cannot play this track. Check that the file is available and this device supports its format.');};
window.addEventListener('pagehide',()=>{if(selected)save();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&selected){if(!mobileApple&&!compact.matches)audio.pause();save();}});
setInterval(async()=>{
  if(screen==='pairing'||checking||(direct&&document.hidden&&!selected))return;
  const load=loadNumber;
  checking=true;
  try{
    const r=await request('/session');
    if(load===loadNumber&&r.status===401)lock(expired);
  }catch(e){if(load===loadNumber&&!direct)lock('Pagewave is unavailable. Check the PC and reopen this address.');}
  finally{checking=false;}
},10000);

function clearRemoteFocus(){
  const previous=$('profileChoices').querySelector('.remoteFocus');
  if(previous)previous.classList.remove('remoteFocus');
}
document.addEventListener('pointerdown',clearRemoteFocus);
document.addEventListener('focusin',clearRemoteFocus);
document.addEventListener('keydown',e=>{
  const k=e.key,active=document.activeElement;
  if(active?.closest('dialog')||direct&&screen==='pairing')return;
  if(screen==='missing'||active===$('parts')||active===$('speedChoice')||active===$('findBook'))return;
  if(screen==='pairing'&&(/^[0-9]$/.test(k)||k==='Backspace')){e.preventDefault();key(k==='Backspace'?'⌫':k);return;}
  const back=['Escape','Backspace','GoBack','BrowserBack'].includes(k)||e.keyCode===10009;
  if(screen==='picker'&&profile&&back){e.preventDefault();cancelPicker();return;}
  if(screen==='playing'){
    if(back){e.preventDefault();leaveBook();return;}
    if(['MediaPlayPause',' ','MediaPlay','MediaPause'].includes(k)){
      e.preventDefault();
      if(!e.repeat&&!(k==='MediaPlay'&&!audio.paused)&&!(k==='MediaPause'&&audio.paused))$('play').click();
      return;
    }
  }
  const dx=k==='ArrowLeft'?-1:k==='ArrowRight'?1:0,dy=k==='ArrowUp'?-1:k==='ArrowDown'?1:0;
  if(!dx&&!dy)return;
  e.preventDefault();
  if(active===timeline&&dx){seek(position()+dx*15,!audio.paused);return;}
  const rect=active.getBoundingClientRect();
  let best,score=Infinity;
  for(const el of document.querySelectorAll('button:enabled,input')){
    if(el===active||!el.offsetWidth)continue;
    const r=el.getBoundingClientRect();
    const x=r.left+r.width/2-rect.left-rect.width/2,y=r.top+r.height/2-rect.top-rect.height/2;
    if(x*dx+y*dy<3)continue;
    if(screen==='picker'&&dx&&Math.abs(y)>rect.height/2)continue;
    const value=Math.abs(x*dx+y*dy)+2*Math.abs(x*dy+y*dx);
    if(value<score){score=value;best=el;}
  }
  if(best){
    best.focus();
    if(screen==='picker'){
      clearRemoteFocus();
      if(best.classList.contains('profileChoice'))best.classList.add('remoteFocus');
    }
  }
});
compact.addEventListener?.('change',()=>{if(screen==='library')list();});
if(direct){
  document.body.classList.add('direct');
  $('leave').textContent='Sign out';
  let invitation=/^#invite=([A-Za-z0-9_-]{43})$/.exec(location.hash)?.[1]||'';
  if(invitation){
    history.replaceState(null,'','/');
    $('loginError').textContent='Invitation received. Sign in to accept it.';
  }
  direct.onsubmit=async event=>{
    event.preventDefault();
    if(busy)return;
    const button=direct.querySelector('button');
    busy=button.disabled=true;
    notice('');$('loginError').textContent='';button.textContent='Opening your shelf…';
    try{
      const res=await request('/login',JSON.stringify({username:$('user').value.trim(),password:$('pass').value,remember:$('rememberDevice').checked,invite:invitation}));
      if(!res.ok){
        const blocked=res.status===403&&(await res.json().catch(()=>null))?.error==='origin';
        $('loginError').textContent=blocked?'Pagewave blocked this request. Reopen the Pi address directly in Safari and reload the page.':
          res.status===422?'Pagewave cannot remember this device. Untick “Keep me signed in” and try again.':
          res.status===429?'Wait a minute before trying again.':
          [400,401,403].includes(res.status)?'Check your Audiobookshelf username and password.':'Audiobookshelf is unavailable. Try again.';
        return;
      }
      invitation='';direct.reset();await library(null,null);
    }catch{$('loginError').textContent='Check your Wi-Fi and try again.';}
    finally{$('pass').value='';button.textContent='Sign in';button.disabled=busy=false;}
  };
  window.addEventListener('pageshow',e=>{if(e.persisted&&screen==='library')library(null,null);});
}
digits();library();

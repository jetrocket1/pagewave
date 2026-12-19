'use strict';
// The list is frozen when sharing starts. Changing a file or removing a book
// invalidates the old URL. No remote addresses or library paths go in /books.
let shareSet=null,shareLabel='',sharedShelf='',sharedRule='';
function snapshotShare(items,shelf){
  sharedShelf=shelf?.id||'';
  sharedRule=JSON.stringify(shelf?.rule||null);
  shareSet=new Map(items.map(b=>[b.id,b.tracks.map(t=>t.src)]));
}
async function backgroundSharing(config){
  await call('shareBackground',{enabled:!!config});
  state.homeShare=config;saved();
}
async function resumeSharing(){
  const config=state.homeShare;
  if(!config)return;
  try{
    const info=await call('shareStatus');
    const shelf=state.shelves.find(s=>s.id===config.scope);
    if(!info.addresses.some(a=>a.address===config.address&&a.name===config.name)||config.scope&&!shelf)throw Error();
    const items=state.books.filter(b=>(localAudio(b)||config.relay&&relayBook(b))&&(!shelf||onShelf(b,shelf)));
    if(!items.length)throw Error();
    snapshotShare(items,shelf);
    shareLabel=shelf?.name||(config.relay?'All available books':'All local books');
    await call('shareStart',config);
    document.body.classList.add('sharing');
    $('shareBadge').textContent='Sharing on your home network';
    await call('shareTray');
  }catch{toast('Could not resume sharing. Check the network and shelf in Settings.');}
}
host.addEventListener('message',({data})=>{
  if(data.type==='sharingStopped'){
    if(state.homeShare)backgroundSharing(null).catch(()=>toast('Check sharing at sign-in.'));
    shareSet=null;
    $('shareBadge').textContent='Stream to a TV or browser at home';
    document.body.classList.remove('sharing');
    if(dialog.open&&$('connectPanel'))dialog.close();
    toast('Pagewave Connect stopped.');
  }
});
function localAudio(b){
  return (!b.remote||b.offline)&&b.duration>0&&b.tracks.length&&b.tracks.every(t=>
    t.seconds>0&&/^file:\/\/\/[a-z]:\/[^?#]+\.(mp3|m4a|m4b|mp4|aac|wav|flac|oga|ogg|opus)$/i.test(t.src));
}
function relayBook(b){
  return !b.friendBook&&b.provider==='abs'&&!b.offline&&!b.absUnavailable&&b.absId&&b.absKey===state.absSync?.account&&
    b.duration>0&&b.tracks.length&&b.tracks.every(t=>t.seconds>0&&t.src.startsWith(mediaRoot+b.absKey+'/'+b.absId+'/'));
}
function sharedBook(b){
  const tracks=shareSet?.get(b?.id);
  if(tracks&&sharedShelf){
    const shelf=state.shelves.find(s=>s.id===sharedShelf);
    // Freeze smart results so starting a book from an Unread shelf doesn't interrupt playback.
    if(!shelf||sharedRule!==JSON.stringify(shelf.rule||null)||!shelf.rule&&!onShelf(b,shelf))return false;
  }
  return tracks&&(localAudio(b)||relayBook(b))&&tracks.length===b.tracks.length&&tracks.every((src,i)=>src===b.tracks[i].src);
}
// A pairing code grants only these listeners. Stable aliases keep queued saves
// and offline positions bound to the listener who opened the book.
function connectProfiles(granted,includeArtwork=false){
  if(!ownerActive()||!shareSet)return [];
  return people().filter(p=>granted.includes(p.id)&&!p.guest&&!p.minutes&&(!p.child||granted.length===1))
    .map(({id,name,avatar,child,photo,prefs})=>includeArtwork?{id,name,avatar,child:!!child,photo:!!photo,
      ...Welcome.profile((id===listener.id?state:prefs)?.dashboard,name)}:{id,name});
}
function connectPortrait(id,granted){
  if(!connectProfiles(granted).some(p=>p.id===id))return null;
  return people().find(p=>p.id===id)?.photo||null;
}
function sharedEntry(id,granted,media=false){
  for(const profile of connectProfiles(granted)){
    const person=people().find(p=>p.id===profile.id);
    const key=person===listener?id:Object.keys(person.remoteIds||{}).find(k=>person.remoteIds[k]===id);
    const source=key&&book(key);
    if(!source||!sharedBook(source)||!Profiles.allowed(person,source))continue;
    if(media)return {b:source};
    if(person===listener)return {b:source,library:state,save:()=>{saved();render();updatePlayer();}};
    // Only touch this book. A position update must not rewrite other private entries.
    const b=Profiles.projectBook(person,source);
    const library={upNext:[],...person.prefs,books:[b]};
    library.activity??={days:{},goals:{},completed:{}};
    return {library,b,save:()=>{
      Profiles.commit(household,person,library);saved();
    }};
  }
  return {};
}
function connectBooks(native=false,id='owner',granted=['owner'],device=''){
  if(!connectProfiles(granted).some(p=>p.id===id))return [];
  const person=people().find(p=>p.id===id);
  // Check the owner's shelf before projecting private listener data. This also
  // avoids copying tracks and bookmarks for books outside the selected shelf.
  const catalog=person===listener?librarySnapshot():person.prefs||{};
  const sources=person===listener?catalog.books:state.books;
  const books=sources.filter(b=>sharedBook(b)&&Profiles.allowed(person,b))
    .map(b=>person===listener?b:Profiles.projectBook(person,b)).sort(Library.seriesOrder);
  if(person!==listener){
    person.remoteIds??={};
    let changed=false;
    for(const b of books)if(!person.remoteIds[b.id]){
      person.remoteIds[b.id]=uid();changed=true;
    }
    if(changed)saved();
  }
  return books.map(b=>({
    id:person===listener?b.id:person.remoteIds[b.id],title:b.title,author:b.author||'',series:b.series||'',volume:b.volume,dnf:!!b.dnf,genre:b.genre||'',
    narrator:b.narrator||'',duration:b.duration,pos:Math.round(b.pos*1000),done:b.done,played:b.played||0,
    from:Welcome.handoff(b,device),speed:b.speed||catalog.defaultRate||1,cover:!!(b.customCover||b.cover),
    ...(native?{rating:b.rating||0,marks:(b.bookmarks||[]).map(m=>({at:Math.round(m.at*1000),note:m.note||'',chapter:m.chapter||''}))}:{}),
    tracks:b.tracks.map(t=>t.seconds),chapters:Library.chapters(b).map(c=>({title:c.title,at:c.at}))
  }));
}
function connectChange(id,encoded,granted=['owner']){
  const {b,library,save}=sharedEntry(id,granted);
  if(!b)return false;
  let change;
  try{change=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded),x=>x.charCodeAt(0))));}catch{return false;}
  const {action,at,note,rating,seconds}=change||{};
  if(action==='rate'&&Library.validRating(rating)){b.rating=rating;if(library===state)SharedRatings.sync();}
  else if(action==='mark'&&Number.isFinite(at)&&at>=0&&at<=b.duration*1000&&typeof note==='string'&&note.length<=500){
    const chapter=Library.chapters(b).findLast(c=>c.at<=at/1000)?.title||b.title;
    const mark={id:uid(),created:Date.now(),at:at/1000,note,chapter};
    (b.bookmarks??=[]).push(mark);
    if(library===state)SharedJournal.change(b,'put',mark);
    b.bookmarks.sort((a,c)=>a.at-c.at);
  }else if(action==='listen'&&Number.isFinite(seconds)&&seconds>0&&seconds<=15){
    if(!library.trackingPaused){
      const now=Date.now();Library.addListening(library.activity.days,seconds,now);
      Habits.note(library.activity,b,seconds,now,Number.isFinite(change.speed)&&change.speed>=.5&&change.speed<=2?change.speed:b.speed||1,'Connect');
    }
    if(library===state)saved();else save();
    return true;
  }else if(action==='resume'&&library===state&&Math.round(b.pos*1000)===at&&audio.paused&&!reading){
    start(b,b.pos,true);return true;
  }else return false;
  save();return true;
}
function connectFile(id,index,granted=['owner']){
  const {b}=sharedEntry(id,granted,true);
  if(!b)return null;
  return index<0?(b.customCover||b.cover||null):b.tracks[index]?.src||null;
}
function connectPosition(id,expected,position,finished,granted=['owner'],device='',from='Pagewave Connect'){
  const {b,library,save}=sharedEntry(id,granted);
  if(!b||b.absConflict||Math.round(b.pos*1000)!==expected||position>b.duration*1000+1000||
      (finished&&position<b.duration*1000-1000))return null;
  if(b===current()){
    if(!audio.paused||audio.seeking)return null;
    clearSleep();endSession();resetAudio();
  }
  b.pos=finished?b.duration:Math.min(position/1000,b.duration);
  b.played=Date.now();b.pausedAt=b.played;
  if(position&&!finished)b.handoff={device,from};else delete b.handoff;
  if(b.dnf&&library===state)SharedJournal.change(b,'dnf',false);
  b.done=!!finished;b.dnf=false;b.progressHidden=false;
  if(library===state){
    if(finished){completeBook(b);dequeue(b.id);}
    if(b.plan)refreshPlan(b);
  }else{
    library.current=b.id;
    if(finished){
      delete b.plan;
      library.upNext=library.upNext.filter(id=>id!==b.id);
      if(!library.trackingPaused){
        const day=Library.dayKey(new Date());
        (library.activity.completed[b.id]??={})[day.slice(0,4)]??=day;
      }
    }
  }
  save();
  if(library===state&&b.absId)AbsShelf.schedule();
  return Math.round(b.pos*1000);
}
async function showConnect(){
  modal('Pagewave Connect','<div id="connectPanel"><p>Checking network addresses…</p></div>');
  const panel=$('connectPanel');
  function visible(){return panel.isConnected&&dialog.open;}
  let busy=false,timer;
  function notice(message){
    if(visible())$('connectNotice').textContent=message;
  }
  function stopped(status){
    shareSet=null;
    $('shareBadge').textContent='Stream to a TV or browser at home';
    const scopes=[['','All local books'],...state.shelves.map(s=>[s.id,s.name])];
    const books=state.books.filter(b=>localAudio(b)||relayBook(b));
    panel.innerHTML=`<div class="connectTitle">${icon('tv')}<div><strong>Listen on another screen</strong><p>Use a browser on your TV, tablet or phone.</p></div></div>
      <label>Home network<select id="shareAddress">${status.addresses.map(a=>`<option value="${esc(a.address)}">${esc(a.name)} · ${esc(a.address)}</option>`).join('')||'<option value="">No local Wi-Fi or Ethernet address</option>'}</select></label>
      <label>Share<select id="shareScope">${scopes.map(([id,title])=>`<option value="${esc(id)}">${esc(title)}</option>`).join('')}</select></label>
      <label ${books.some(relayBook)?'':'hidden'}><input type="checkbox" id="shareAbs" ${state.homeShare?.relay?'checked':''}> Include Audiobookshelf streams via this PC</label>
      <small id="shareCount"></small>
      <p>Paired apps can play shared books here or on the device, see bookmarks and notes, add notes, and update ratings, listening time and progress. Keep the PC awake.</p>
      <label><input type="checkbox" id="shareLogin" ${state.homeShare?'checked':''}> Share in the background at Windows sign-in on this adapter and address</label>
      <small>Use only on a home PC. Stop sharing to disable automatic startup.</small>
      <p class="shareWarning">For trusted home networks only. HTTP traffic, including audio and pairing, is unencrypted. Never forward this port to the internet.</p>
      <small role="status" id="connectNotice"></small>
      <div class="actions"><button type="button" id="rescanNetworks" class="secondary">Refresh</button><button class="primary" type="button" id="shareStart">Start sharing</button></div>`;
    function chosen(){
      if($('shareScope').selectedIndex<0)return [];
      const scope=state.shelves.find(s=>s.id===$('shareScope').value);
      return books.filter(b=>(localAudio(b)||$('shareAbs').checked&&relayBook(b))&&(!scope||onShelf(b,scope)));
    }
    function count(){
      const n=chosen().length;
      $('shareCount').textContent=n+' audiobook'+(n===1?'':'s')+($('shareAbs').checked?' including shared Audiobookshelf streams.':' on this PC, including offline downloads.');
      $('shareStart').disabled=!n||!$('shareAddress').value;
    }
    if(state.homeShare){
      $('shareScope').value=state.homeShare.scope;
      $('shareAddress').value=state.homeShare.address;
      $('shareLogin').onchange=()=>{if(!$('shareLogin').checked)backgroundSharing(null).catch(e=>notice(e.message));};
    }
    $('shareAbs').onchange=()=>{$('shareScope').options[0].textContent=$('shareAbs').checked?'All available books':'All local books';count();};
    $('shareAbs').onchange();
    $('shareScope').onchange=$('shareAddress').onchange=count;count();
    $('rescanNetworks').onclick=()=>refresh();
    $('shareStart').onclick=()=>{
      const items=chosen();
      if(!items.length||busy)return;
      snapshotShare(items,state.shelves.find(s=>s.id===$('shareScope').value));
      shareLabel=$('shareScope').selectedOptions[0].textContent;
      const address=$('shareAddress').value,scope=$('shareScope').value;
      const config={address,scope,relay:$('shareAbs').checked,name:status.addresses.find(a=>a.address===address).name};
      const auto=$('shareLogin').checked;
      refresh('shareStart',config).then(()=>{if(auto&&document.body.classList.contains('sharing'))backgroundSharing(config).catch(e=>notice(e.message));});
    };
  }
  const names=ids=>ids.map(id=>people().find(p=>p.id===id)?.name||'Unavailable').join(', ');
  function running(status){
    $('shareBadge').textContent='Sharing on your home network';
    if(!$('shareStop'))panel.innerHTML=`<div class="connectTitle">${icon('tv')}<div><strong>Sharing · ${esc(shareLabel)}</strong><p>Keep this PC awake and Pagewave open.</p></div></div>
      <p>1. In Pagewave on Fire TV, enter <strong>${esc(new URL(status.url).hostname)}</strong>. In a browser, use the full address below.</p><strong id="shareUrl">${esc(status.url)}</strong>
      <small>On iPhone, open this address in Safari. Choose Share → Add to Home Screen, then pair from the new icon.</small>
      <fieldset id="shareListeners"><legend>Listeners for the next code</legend>
      ${people().filter(p=>!p.guest&&!p.minutes).map(p=>`<label><input type="checkbox" value="${esc(p.id)}" ${status.profiles.includes(p.id)?'checked':''}> ${esc(p.name)}</label>`).join('')}
      </fieldset><small>Choose listeners, then select New code. Paired apps and browsers can see their avatars and photo thumbnails and use those profiles without a PIN. Pair a child alone. Guest and timed profiles stay on this PC.</small>
      <p id="pairFor"></p><div class="pairRow"><strong id="shareCode"></strong><button type="button" class="secondary" id="newPair">New code</button></div>
      <small id="codeTime"></small><h4>Paired devices</h4><div id="shareDevices"></div>
      <small role="status" id="connectNotice"></small>
      <div class="actions"><button type="button" id="shareStop" class="secondary">Stop sharing</button><button type="button" id="shareTray" title="Reopen from the Pagewave icon by the Windows clock">Hide in tray</button><button class="primary" type="button" data-do="close">Done</button></div>`;
    $('shareCode').textContent=status.code||'—';
    $('codeTime').textContent=status.code?'Expires in '+clock(status.seconds):'Choose New code to pair another device.';
    $('newPair').disabled=status.devices.length>=8;
    $('pairFor').textContent=status.code?'Current code grants access to '+names(status.profiles):'';
    $('newPair').onclick=()=>{
      const ids=Array.from($('shareListeners').querySelectorAll('input:checked'),el=>el.value);
      if(!ids.length||connectProfiles(ids).length!==ids.length)return notice('Select one child or one or more adult profiles.');
      notice('');
      refresh('sharePair',{profiles:ids.join(',')});
    };
    $('shareStop').onclick=async()=>{
      try{if(state.homeShare)await backgroundSharing(null);}catch(e){notice(e.message);}
      await refresh('shareStop');
    };
    $('shareTray').onclick=async()=>{
      try{await call('shareTray');dialog.close();}catch(err){notice(err.message);}
    };
    const key=JSON.stringify([status.devices,current()?.id]);
    if($('shareDevices').dataset.key!==key){
      $('shareDevices').dataset.key=key;
      $('shareDevices').innerHTML=status.devices.map(d=>`<div>${icon('tv')}${d.tv?'App':'Browser'} · ${esc(d.ip)} · ${esc(names(d.profiles))}${d.tv&&!d.trusted?'<button type="button" data-trust="'+esc(d.id)+'">Remember</button>':''}<button type="button" data-device="${esc(d.id)}">${d.trusted?'Forget':'Disconnect'}</button></div>`).join('')||'<small>Waiting for a device on this network</small>';
      for(const btn of panel.querySelectorAll('[data-trust]'))btn.onclick=()=>refresh('shareTrust',{device:btn.dataset.trust});
      for(const btn of panel.querySelectorAll('[data-device]')){
        const device=status.devices.find(d=>d.id===btn.dataset.device);
        if(!device?.tv||device.profiles.join()!=='owner'||!device.online||!sharedBook(current()))continue;
        const send=document.createElement('button');
        send.type='button';send.textContent='Send book';send.title=current().title;
        send.onclick=async()=>{
          const b=current();if(!sharedBook(b))return;
          audio.pause();remember();saved();
          await refresh('shareSend',{device:device.id,book:b.id});
        };
        btn.before(send);
      }
      for(const btn of panel.querySelectorAll('[data-device]'))btn.onclick=()=>refresh('shareRevoke',{device:btn.dataset.device});
    }
  }
  async function refresh(op='shareStatus',data={}){
    if(busy)return;
    busy=true;clearTimeout(timer);
    try{
      const info=await call(op,data);
      if(!info.running)shareSet=null;
      document.body.classList.toggle('sharing',info.running);
      $('shareBadge').textContent=info.running?'Sharing on your home network':'Stream to a TV or browser at home';
      if(!visible())return;
      if(info.running){
        running(info);
        timer=setTimeout(()=>{if(visible())refresh();},1500);
      }else stopped(info);
    }catch(err){
      if(!visible())return;
      if(!$('connectNotice'))panel.innerHTML='<p id="connectNotice"></p>';
      notice(err.message);
    }finally{busy=false;}
  }
  await refresh();
}

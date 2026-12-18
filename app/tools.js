'use strict';

function libraryTools(){
  const item=(id,art,label,hint)=>`<button id="${id}" type="button">${icon(art)}<span>${label}<small>${hint}</small></span></button>`;
  modal('Backup & relink',`<div class="libraryTools">
    ${item('moveLibrary','folder','Relink moved books','Find matching files in a new folder without importing them again.')}
    ${item('saveBackup','shelf','Export library backup','Save progress, bookmarks, ratings, shelves and bookcase layout. No audio or passwords.')}
    ${item('readBackup','file','Restore from backup','Review a .pagewave file before applying changes.')}
    <input type="file" id="backupFile" accept=".pagewave" hidden>
    <p id="toolsNotice" role="status"></p></div>`);
  const notice=$('toolsNotice'),picker=$('backupFile');
  $('moveLibrary').onclick=()=>relinkFolder();
  $('saveBackup').onclick=async()=>{
    try{
      remember();
      if(await call('exportLibrary',{contents:exportData()}))notice.textContent='Backup saved. Keep it private because it includes paths and notes.';
    }catch(error){notice.textContent=error.message;}
  };
  $('readBackup').onclick=()=>picker.click();
  picker.onchange=async()=>{
    const file=picker.files[0];picker.value='';
    if(!file)return;
    try{
      if(file.size>64000000)throw Error();
      const data=JSON.parse(await file.text());
      if(picker.isConnected&&dialog.open)restorePreview(data);
    }catch{notice.textContent='This file could not be opened. Choose a valid Pagewave backup.';}
  };
}

const downloadKeys=b=>b.tracks.map(t=>t.remoteSrc);
function diskSize(bytes){
  const units=['B','KB','MB','GB','TB','PB'];
  let n=bytes,i=0;
  while(n>=1000&&i<units.length-1){n/=1000;i++;}
  return n.toLocaleString(undefined,{maximumFractionDigits:n<10?2:1})+' '+units[i];
}
function storageRow(label,value){
  return '<div class="spaceRow"><span>'+esc(label)+'</span><b>'+esc(value)+'</b></div>';
}
function volumeMeter({name,total,free,account}){
  if(!Number.isFinite(total)||total<=0||!Number.isFinite(free))return storageRow(name,'Unavailable');
  const used=Math.max(0,total-free);
  return '<div class="volumeMeter">'+storageRow(name,diskSize(free)+' free')+
    '<meter min="0" max="'+total+'" value="'+used+'" aria-label="'+esc(name)+' used"></meter>'+
    '<small>'+diskSize(used)+' used of '+diskSize(total)+' · '+(account?'All Google services':'All files on this drive')+'</small></div>';
}
function localReport(data){
  const {downloads,art,other,imported,partial,unavailable,volume}=data;
  return storageRow('Pagewave data',(partial?'At least ':'')+diskSize(downloads+art+other))+
    '<div class="spaceDetails">'+storageRow('Offline downloads',diskSize(downloads))+
    storageRow('Covers, reading files and previews',diskSize(art))+storageRow('Other app data and cache',diskSize(other))+'</div>'+
    (imported?storageRow('Original audio files on this PC',diskSize(imported)):'')+
    (unavailable?'<small>Skipped '+unavailable+' unavailable or non-local '+(unavailable===1?'track':'tracks')+'.</small>':'')+
    volumeMeter({...volume,name:'Pagewave drive ('+volume.name+')'});
}
function storageNumber(value){
  if(typeof value!=='number'&&(typeof value!=='string'||!value.trim()))return null;
  const n=Number(value);
  return Number.isFinite(n)&&n>=0?n:null;
}
async function providerReport(a,books){
  const stats=options=>call('storage',{kind:a.kind,account:a.key,...options});
  if(a.kind==='abs'){
    const {libraries}=await call('browse',{kind:'abs',folder:''});
    if(!libraries.length)return '<small>No accessible libraries.</small>';
    let sum=0,known=0;
    const rows=[];
    for(const library of libraries){
      let size=null,count=null;
      try{
        const result=await stats({library:library.id});
        size=storageNumber(result.size);count=storageNumber(result.count);
      }catch{/* A restricted library must not hide the others. */}
      if(size!==null){known++;sum+=size;}
      const label=library.name+(count===null?'':' · '+count+' item'+(count===1?'':'s'));
      rows.push(storageRow(label,size===null?'Unavailable':diskSize(size)));
    }
    return (libraries.length>1&&known?storageRow(known===libraries.length?'Library total':'Reported subtotal',diskSize(sum)):'')+
      rows.join('')+(known<libraries.length?'<small>Some library statistics are unavailable. Check server access.</small>':'');
  }
  if(a.kind==='drive'){
    const quota=await stats(),used=storageNumber(quota?.usage),limit=storageNumber(quota?.limit);
    const files=storageNumber(quota?.usageInDrive);
    return storageRow('Files in Google Drive',files===null?'Unavailable':diskSize(files))+
      (used!==null&&limit?volumeMeter({name:'Google account',total:limit,free:Math.max(0,limit-used),account:true}):
       used!==null?storageRow('Google account usage',diskSize(used)):'');
  }
  const prefix=mediaRoot+a.key+'/';
  const items=[...new Set(books.filter(b=>b.provider==='jelly').flatMap(b=>b.tracks)
    .map(t=>t.remoteSrc||t.src).filter(src=>src?.startsWith(prefix)).map(src=>src.slice(prefix.length).split('/')[0]))];
  if(!items.length)return '<small>No Jellyfin audio linked to this library.</small>';
  const result=await stats({items});
  const files=n=>n+(n===1?' file':' files');
  return storageRow('Linked audio · '+files(result.count),result.count?diskSize(result.bytes):'Unavailable')+
    (result.missing?'<small>Size unavailable for '+files(result.missing)+'.</small>':'');
}
async function storageSettings(){
  if(!ownerActive())return;
  modal('Storage','<div id="storageReport" aria-live="polite"></div>'+
    '<div class="actions"><button type="button" data-do="downloads">Manage downloads</button>'+
    '<button type="button" class="secondary" id="refreshStorage">'+icon('updates')+'Refresh</button></div>');
  const report=$('storageReport'),refresh=$('refreshStorage');
  const active=()=>report.isConnected&&dialog.open&&ownerActive()&&!switchingListener;
  const books=state.books.concat(state.absHidden||[]);
  async function section(name,symbol,key,read){
    const el=document.createElement('section');
    el.dataset.storage=key;
    el.innerHTML='<h3>'+icon(symbol)+esc(name)+'</h3><div><small>Checking storage…</small></div>';
    report.append(el);
    const target=el.lastElementChild;
    try{
      const html=await read();
      if(active())target.innerHTML=html;
    }catch{
      if(active())target.textContent='Storage unavailable. Check access and refresh.';
    }
  }
  refresh.onclick=()=>{if(active())storageSettings();};
  const tracks=books.filter(b=>!b.remote).flatMap(b=>b.tracks).map(t=>t.src).filter(Boolean);
  section('This PC','storage','local',async()=>localReport(await call('localStorage',{tracks})));
  try{
    const linked=await call('summary');
    if(!active())return;
    if(!linked.length)report.insertAdjacentHTML('beforeend','<small>Connect a library to see its storage here.</small>');
    for(const a of linked){
      section(providers[a.kind],'cloud',a.kind,()=>providerReport(a,books));
      if(a.kind!=='drive'){
        const slot=document.createElement('div');
        report.append(slot);
        call('mappedStorage',{kind:a.kind}).then(volumes=>{
          if(active()&&volumes.length)slot.innerHTML=volumes.map(volumeMeter).join('');
        }).catch(()=>{if(active())slot.textContent='Mapped drive information unavailable.';});
      }
    }
  }catch{if(active())report.insertAdjacentHTML('beforeend','<small>Connections unavailable.</small>');}
}
async function downloadsManager(){
  modal('Offline downloads','<div class="libraryTools" id="downloadList">Checking storage…</div>');
  const panel=$('downloadList');
  const books=state.books.filter(b=>b.offline&&b.remote);
  const addresses=[...new Set(books.flatMap(downloadKeys))];
  if(!books.length){panel.textContent='No offline downloads. Download a connected book to listen without a connection.';return;}
  try{
    const sizes=await call('downloadSizes',{addresses});
    if(!panel.isConnected||!dialog.open)return;
    const byKey=new Map(addresses.map((a,i)=>[a,sizes[i]]));
    panel.innerHTML=`<p>${books.length} downloaded · ${diskSize(sizes.reduce((a,b)=>a+b,0))} on this PC</p><div class="toolScroll">`+
      books.map((b,i)=>{
        const parts=[...new Set(downloadKeys(b))].map(key=>byKey.get(key));
        return `<div class="toolEntry"><span>${esc(b.title)}<small>${diskSize(parts.reduce((a,b)=>a+b,0))}${parts.includes(0)?' · Files missing':''}</small></span>
          <button type="button" data-remove-copy="${i}">Remove</button></div>`;
      }).join('')+'</div>';
    panel.onclick=e=>{
      const b=books[e.target.dataset.removeCopy];
      if(!b)return;
      modal('Remove offline copy?',`<p>${esc(b.title)} will need a connection to play. The server original, listening position and bookmarks stay intact.</p>
        <p id="removeNotice" role="status"></p>`,'Remove copy',()=>{
        removeCopy(b);return false;
      });
    };
  }catch(error){panel.textContent=error.message;}
}
async function removeCopy(b){
  const notice=$('removeNotice');
  if(!b.offline||!notice)return;
  notice.closest('form').inert=true;
  try{
    if(current()===b){remember();endSession();resetAudio();}
    const others=new Set(state.books.filter(x=>x!==b&&x.offline).flatMap(downloadKeys));
    const addresses=downloadKeys(b).filter(key=>!others.has(key));
    await call('removeDownloads',{addresses});
    b.tracks=b.tracks.map(t=>({src:t.remoteSrc,seconds:t.seconds,name:t.name,title:t.title,chapters:t.chapters}));
    b.offline=false;
    saved();render();updatePlayer();
    if(notice.isConnected&&dialog.open)downloadsManager();
  }catch(error){
    notice.textContent=error.message;
    if(notice.isConnected)notice.closest('form').inert=false;
  }
}

const trackKey=t=>t.remoteSrc||(t.src.startsWith('file:')?t.src.toLowerCase():t.src);
const partName=t=>trackKey(t).split('/').at(-1);
function relinkPlan(books,tracks,only){
  const used=new Set(books.flatMap(b=>b.tracks.map(trackKey)));
  const byName=new Map();
  for(const t of tracks){
    const key=partName(t);
    if(!byName.has(key))byName.set(key,[]);
    byName.get(key).push(t);
  }
  const requests=new Map(),plans=[];
  for(const b of books){
    if(b.remote||(only&&only!==b))continue;
    const parts=b.tracks.map(old=>{
      const options=(byName.get(partName(old))||[]).filter(t=>Math.abs(t.seconds-old.seconds)<1);
      if(options.some(t=>trackKey(t)===trackKey(old)))return old;
      const sameFolder=options.filter(t=>t.folder&&t.folder===old.folder);
      const matches=sameFolder.length?sameFolder:options;
      return matches.length===1&&!used.has(trackKey(matches[0]))?matches[0]:null;
    });
    if(parts.includes(null)||parts.every((t,i)=>t===b.tracks[i]))continue;
    for(const t of parts)requests.set(t,(requests.get(t)||0)+1);
    plans.push({b,parts});
  }
  return plans.filter(p=>p.parts.every(t=>requests.get(t)===1));
}
async function relinkFolder(only){
  if(scanning){toast('Wait for scanning to finish.');return;}
  setScanning(true);
  modal('Relink moved books','<p id="moveStatus">Choose the new folder. Pagewave will check filenames and durations in its subfolders.</p>');
  const panel=$('moveStatus');
  try{
    const result=await call('relinkFolder');
    if(!panel.isConnected||!dialog.open)return;
    if(!result){dialog.close();return;}
    const plans=relinkPlan(state.books,result.tracks,only);
    if(!plans.length){
      panel.textContent='No unique matches. Check filenames and durations. Files already in the library, ambiguous matches and incomplete books are skipped.';
      return;
    }
    modal('Review new locations',`<div class="libraryTools"><p>Only checked books will change. The audio files stay where they are.</p>
      <div class="toolScroll">${plans.map(({b,parts},i)=>`<label class="toolEntry"><input type="checkbox" name="move" value="${i}" checked><span>${esc(b.title)}<small>${esc(parts[0].dir)} · ${parts.length} file(s)</small></span></label>`).join('')}</div></div>`,
    'Relink books',data=>{
      const selected=data.getAll('move').map(i=>plans[i]);
      if(scanning||!selected.length)return false;
      const known=new Set(state.books.flatMap(b=>b.tracks.map(trackKey)));
      if(selected.some(({b,parts})=>!state.books.includes(b)||parts.some(t=>!b.tracks.includes(t)&&known.has(trackKey(t))))){
        dialog.close();toast('Library changed. Check the folder again.');return false;
      }
      for(const {b,parts} of selected){
        if(current()===b){remember();endSession();resetAudio();}
        b.tracks=parts;
        b.duration=parts.reduce((s,t)=>s+t.seconds,0);
        b.pos=b.done?b.duration:Math.min(b.pos,b.duration);
        b.cover=b.cover||parts.find(t=>t.cover)?.cover;
        if(current()===b)queue=Library.chapters(b);
      }
      toast('Relinked '+selected.length+' without adding duplicates.');
    });
  }catch(error){panel.textContent=error.message;}
  finally{setScanning(false);}
}

function exportData(){
  const {books,shelves,bookcase,sidebar,explore,combineEditions}=librarySnapshot();
  const insights=explore&&{routes:explore.routes,calendar:explore.calendar};
  return JSON.stringify({format:'Pagewave 1',shelves,bookcase,explore:insights,combineEditions,sidebar:Sidebar.layout(sidebar,shelves),books:books.map(b=>({
    id:b.id,title:b.title,author:b.author,series:b.series,volume:b.volume,narrator:b.narrator,
    genre:b.genre,themes:b.themes,editionLabel:b.editionLabel,publication:b.publication,workId:b.workId,preferredEdition:b.preferredEdition,
    shelves:b.shelves,reader:b.reader,bookmarks:b.bookmarks,plan:b.plan,cover:b.cover,customCover:b.customCover,
    rating:b.rating,fav:b.fav,done:b.done,dnf:b.dnf,pos:b.pos,played:b.played,speed:b.speed,
    progressHidden:b.progressHidden,added:b.added,remote:!!b.remote,pausedAt:b.pausedAt,
    tracks:b.tracks.map(t=>({src:t.remoteSrc||t.src,name:t.name,seconds:t.seconds,chapters:t.chapters,folder:t.folder}))
  }))});
}
// Rebuild only known data fields. A backup never supplies HTML, credentials or download paths.
function restorePlan(data){
  function check(ok){if(!ok)throw Error('Invalid backup');}
  const text=x=>typeof x==='string'?x:'';
  const number=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
  const id=x=>{check(/^[a-f0-9-]{36}$/i.test(text(x)));return x;};
  const image=x=>/^file:\/\/\/[^?#]+\.(jpg|jpeg|png)$/i.test(text(x))?x:undefined;
  const epub=x=>/^[a-f0-9]{32}$/.test(text(x))?x:undefined;
  check(data.format==='Pagewave 1'&&Array.isArray(data.books)&&Array.isArray(data.shelves));
  const shelves=data.shelves.map(s=>({id:id(s.id),name:text(s.name),rule:ruleFrom(s.rule)}));
  const shelfIds=new Set(shelves.map(s=>s.id));
  check(shelfIds.size===shelves.length);
  const known=new Map(),ids=new Map(),changed=new Set(),books=[];
  for(const b of state.books)for(const tr of b.tracks)known.set(trackKey(tr),b);
  for(const b of data.books){
    const key=id(b.id);
    check(!ids.has(key)&&b.tracks.length);
    const tracks=b.tracks.map(t=>{
      const src=text(t.src),seconds=number(t.seconds);
      check(seconds>0&&seconds<1e9&&(b.remote?src.startsWith(mediaRoot):/^file:\/\/\/[^?#]+\.(mp3|m4a|m4b|flac|wav|ogg|opus|oga|mp4|aac)$/i.test(src)));
      return {src,seconds,name:text(t.name),folder:text(t.folder),chapters:(t.chapters||[]).map(c=>({start:number(c.start),title:text(c.title)}))};
    });
    const old=book(key)||known.get(trackKey(tracks[0]));
    const target=old?.id||key;
    check(!changed.has(target)&&tracks.every(t=>!known.has(trackKey(t))||known.get(trackKey(t))===old));
    if(old)check(old.tracks.length===tracks.length);
    ids.set(key,target);changed.add(target);
    const next=old?{...old}:{id:target,tracks,duration:tracks.reduce((s,t)=>s+t.seconds,0),added:number(b.added,Date.now())};
    if(!old&&b.remote)next.remote=tracks.map(t=>t.src).join('|');
    for(const key of ['genre','themes','editionLabel'])if(key in b)next[key]=text(b[key]);
    if(b.workId)next.workId=id(b.workId);
    if('preferredEdition' in b)next.preferredEdition=!!b.preferredEdition;
    if(Insights.validDate(b.publication))next.publication=b.publication;
    Object.assign(next,{title:text(b.title),author:text(b.author),narrator:text(b.narrator),series:text(b.series),
      volume:number(b.volume,null),done:!!b.done,dnf:!!b.dnf,fav:!!b.fav,progressHidden:!!b.progressHidden,
      pos:Math.min(next.duration,Math.max(0,number(b.pos))),played:number(b.played),pausedAt:number(b.pausedAt),
      cover:old?.cover||image(b.cover),customCover:image(b.customCover),
      speed:b.speed>=.5&&b.speed<=3?number(b.speed,1):undefined,
      plan:!b.done?Desk.validate(b.plan,next.duration):undefined,
      rating:Library.validRating(b.rating)?b.rating:0,shelves:b.shelves.filter(s=>shelfIds.has(s)),
      bookmarks:(b.bookmarks||[]).map(m=>({id:/^[a-f0-9-]{32,36}$/.test(m.id)?m.id:uid(),at:Math.max(0,Math.min(next.duration,number(m.at))),
        created:number(m.created),chapter:text(m.chapter),note:text(m.note),excerpt:text(m.excerpt),epub:epub(m.epub),
        section:number(m.section),word:number(m.word)}))});
    if(next.journal&&!next.journal.pending?.length)delete next.journal;
    if(epub(b.reader?.epub)&&(!old?.reader||old.reader.epub===b.reader.epub)){
      const r=b.reader;
      next.reader={epub:r.epub,section:number(r.section),word:number(r.word),offset:number(r.offset),
        highlightWords:r.highlightWords!==false,
        points:Timing.valid(r.points,next.duration)?r.points.map(p=>({at:p.at,word:p.word,estimated:!!p.estimated})):undefined,
        characters:(r.characters||[]).map(c=>({name:text(c.name).slice(0,100),note:text(c.note).slice(0,2000),
          section:number(c.section),index:number(c.index),offset:number(c.offset)})).filter(c=>c.name),
          links:(r.links||[]).map(c=>({a:text(c.a).slice(0,100),b:text(c.b).slice(0,100),label:text(c.label).slice(0,180),
            section:number(c.section),index:number(c.index),offset:number(c.offset)})).filter(c=>c.a&&c.b&&c.label),
        follow:!!r.follow,shift:Number.isInteger(r.shift)?r.shift:undefined,correction:number(r.correction)};
    }
    books.push(next);
    for(const t of tracks)known.set(trackKey(t),next);
  }
  const c=data.bookcase;
  let bookcase=state.bookcase;
  if(c){
    check(c.rows.length>0&&['walnut','oak','ebony','birch'].includes(c.wood));
    bookcase={wood:c.wood,home:!!c.home,lit:!!c.lit,room:Object.hasOwn(roomLooks,c.room)?c.room:'plain',cold:!!c.cold,scale:Math.max(65,Math.min(140,number(c.scale,100))),
      rows:c.rows.map(row=>({align:['flex-start','center','flex-end','space-evenly'].includes(row.align)?row.align:'center',
        items:row.items.map(item=>{
          const kind=text(item.kind),ref=ids.get(item.book);
          check(['face','spine'].includes(kind)?!!ref:Object.hasOwn(ornaments,kind));
          return caseItem(kind,{size:Math.max(55,Math.min(160,number(item.size,100))),book:ref,src:image(item.src)});
        })}))};
  }
  const sidebar=data.sidebar?Sidebar.layout(data.sidebar,shelves):state.sidebar;
  let explore;
  if(data.explore){
    const remap=list=>[...new Set((list||[]).map(k=>ids.get(k)).filter(Boolean))];
    const mapped=(values,valid)=>Object.fromEntries(Object.entries(values||{}).filter(([k,v])=>ids.has(k)&&valid(v)).map(([k,v])=>[ids.get(k),v]));
    explore={routes:(data.explore.routes||[]).map(r=>({
      name:text(r.name),ids:remap(r.ids),extra:remap(r.extra),chrono:mapped(r.chrono,Number.isFinite),
      roles:mapped(r.roles,v=>['Main story','Spin-off','Side story','Novella'].includes(v))
    }))};
    const c=data.explore.calendar;
    if(c)explore.calendar={authors:c.authors.map(text),series:c.series.map(text),
      manual:c.manual.filter(e=>Insights.validDate(e.date)).map(e=>({
        manual:true,id:id(e.id),date:e.date,title:text(e.title),series:text(e.series),author:text(e.author)
      }))};
  }
  return {books,shelves,bookcase,changed,sidebar,explore,combineEditions:data.combineEditions};
}
function restorePreview(data){
  if(state.absSync?.only)return toast('Show all sources in Connections before restoring a backup.');
  const plan=restorePlan(data);
  const existing=state.books.filter(b=>plan.changed.has(b.id)).length;
  modal('Restore library?',`<div class="libraryTools"><p>${plan.books.length} books · ${plan.shelves.length} shelves</p>
    <p>Restore saved progress and ratings for ${existing} matching books, add ${plan.books.length-existing} books and restore the bookcase${data.sidebar?' and sidebar':''} layout. Other books stay in your library.</p>
    <p>Only restore your own backup. Audio, artwork and EPUBs must still be available separately. A recovery copy of your current library will be kept on this PC.</p>
    <p id="restoreNotice" role="alert"></p></div>`,'Restore library',()=>{
    applyRestore(data);return false;
  });
}
async function applyRestore(data){
  const notice=$('restoreNotice');
  if(scanning||downloading.size){notice.textContent='Wait for downloads and scans to finish.';return;}
  const form=notice.closest('form');
  form.inert=true;
  try{
    if(current()){remember();audio.pause();endSession();}
    saved();await call('beforeRestore');
    if(!dialog.open||!notice.isConnected)return;
    const {books,shelves,bookcase,changed,sidebar,explore,combineEditions}=restorePlan(data);
    stopPlayer();
    state.books=books.concat(state.books.filter(b=>!changed.has(b.id)));
    const restored=new Set(shelves.map(s=>s.id));
    state.shelves=shelves.concat(state.shelves.filter(s=>!restored.has(s.id)));
    state.bookcase=bookcase;
    if(explore)state.explore=explore;
    if(typeof combineEditions==='boolean')state.combineEditions=combineEditions;
    state.sidebar=Sidebar.layout(sidebar,state.shelves);
    caseHistory.length=0;
    dialog.close();saved();navigate('all');updatePlayer();
    toast('Library restored. Use Relink moved books if your folders have changed.',7000);
  }catch{form.inert=false;notice.textContent='Could not restore this backup. Check the file and available disk space.';}
}

'use strict';
// The baseline is the last position both libraries acknowledged. A later timestamp
// alone cannot distinguish a deliberate rewind from two independent listens.
const AbsShelf=(()=>{
  function primaryEpub(media){
    const f=media?.ebookFile;
    const format=f?.ebookFormat||f?.metadata?.ext||f?.metadata?.filename?.split('.').pop();
    return /^\.?epub$/i.test(format)&&/^[\w-]{1,255}$/.test(String(f?.ino??''))?String(f.ino):'';
  }
  const norm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const same=(a,b)=>!!a&&!!b&&a.done===b.done&&(a.done||Math.abs(a.pos-b.pos)<.25);
  const started=p=>p.done||p.pos>0;
  const point=b=>({pos:b.pos||0,done:!!b.done});
  function server(row,duration){
    if(!row)return {pos:0,done:false};
    const pos=Number(row.currentTime??(row.isFinished?duration:NaN));
    if(!Number.isFinite(pos)||pos<0||!row.lastUpdate||typeof row.isFinished!=='boolean')throw Error('Incomplete Audiobookshelf progress. No changes sent.');
    return {pos:row.isFinished?duration:Math.min(pos,duration),done:row.isFinished,revision:String(row.lastUpdate),played:Number(row.lastUpdate)};
  }
  function decide(local,remote,base){
    if(same(local,remote))return 'equal';
    if(!base)return started(local)?started(remote)?'conflict':'push':'pull';
    if(same(base,remote))return 'push';
    if(same(base,local)&&(!base.revision||remote.revision))return 'pull';
    return 'conflict';
  }
  function saveState(b,error){
    if(b.absConflict)return 'conflict';
    if(b.absUnavailable)return 'unavailable';
    if(error)return 'paused';
    if(!b.absBase?.revision)return '';
    return same(point(b),b.absBase)?'synced':'pending';
  }
  function playerState(b){
    return b&&active()&&bound(b)?saveState(b,lastError):'';
  }
  function suggest(items,books){
    const keys=b=>{
      const title=norm(b.title),author=norm(b.author),files=b.tracks.map(t=>norm(t.name)).join('|');
      return [title&&author&&'a:'+title+':'+author,title&&files&&'b:'+title+':'+files,
        files&&author&&'c:'+files+':'+author].filter(Boolean);
    };
    const index=new Map(),online=new Map();
    for(const b of books){
      if(b.remote){online.set(b.remote,b);continue;}
      for(const key of keys(b)){
        if(!index.has(key))index.set(key,[]);
        index.get(key).push(b);
      }
    }
    const matches=items.map(item=>[...new Set(keys(item).flatMap(k=>index.get(k)||[]))]
      .filter(b=>Math.abs(b.duration-item.duration)<=Math.max(2,item.tracks.length*.5)));
    const count=new Map();
    for(const group of matches)for(const b of group)count.set(b,(count.get(b)||0)+1);
    return items.map((item,i)=>{
      const group=matches[i],existing=online.get(item.remote);
      if(group.length===1&&count.get(group[0])===1&&!existing)return group[0];
      return existing&&!group.length?existing:null;
    });
  }
  let exiting=false,progressSync=null;
  let working=false,pending,dirty=false,lastError='',nextCatalog=0;
  const active=()=>ownerActive()&&!switchingListener&&state.absSync;
  const all=()=>state.books.concat(state.absHidden||[]);
  const bound=b=>b.absId&&b.absKey===state.absSync?.account;
  // Artwork must never delay playback, position sync or closing the app.
  // Coalesce repeated requests and limit concurrent image downloads on small servers.
  const artwork=new Map();
  let workers=0,paint,artChanged=false;
  function queueCover(b,account,item,stamp,force=false){
    if(!account||!item||!ownerActive())return;
    artwork.set(b,{account,item,stamp,force:force||!!artwork.get(b)?.force});
    if(workers<2)loadCovers();
  }
  async function loadCovers(){
    workers++;
    try{
      while(artwork.size){
        const [b,job]=artwork.entries().next().value;
        artwork.delete(b);
        const {account,item,stamp,force}=job,remote=b.remote;
        const valid=()=>ownerActive()&&!switchingListener&&b.remote===remote&&
          (!b.absId||b.absId===item&&b.absKey===account)&&
          (book(b.id)===b||state.absHidden?.includes(b))&&!b.absUnavailable;
        if(!valid())continue;
        const old=b.absArt;
        const sameItem=old?.account===account&&old.item===item;
        const check=sameItem&&!force&&old.stamp===stamp;
        try{
          const result=await call('absCover',{kind:'abs',account,item,
            hash:sameItem?old.hash:'',etag:check?old.etag:'',
            fresh:!!(check&&stamp&&!old.etag&&Date.now()-old.checked<86400000)});
          if(!valid()||artwork.has(b)||b.absArt!==old||!result?.src)continue;
          if(b.customCover&&bound(b)&&active()?.serverMetadata){
            delete b.customCover;
            artChanged=true;
          }else if(result.unchanged&&b.cover===result.src)continue;
          if(!b.customCover&&(b.cover!==result.src||!result.unchanged&&old?.hash===result.hash&&!force))artChanged=true;
          if(!result.unchanged)b.absArt={account,item,stamp,hash:result.hash,etag:result.etag,checked:Date.now()};
          b.cover=result.src;
          if(!paint)paint=setTimeout(()=>{
            paint=null;
            if(!ownerActive()||switchingListener)return;
            saved();
            if(artChanged){
              artChanged=false;
              if(!reading)render();
              updatePlayer();
            }
          },300);
        }catch{
          // Keep the last good image on a timeout, bad image or expired login.
          // The next catalogue check will retry without changing the book.
        }
      }
    }finally{workers--;}
  }
  // Standalone imports made via Browse predate the library sync fields.
  function importedCover(b){
    if(b.absId||b.provider!=='abs'||!b.remote?.startsWith(mediaRoot))return;
    const [account,item]=b.remote.slice(mediaRoot.length).split('/');
    queueCover(b,account,item);
  }
  const place=p=>p.done?'Finished':clock(p.pos);
  const conflicts=()=>state.books.filter(b=>bound(b)&&b.absConflict);
  function applyRemote(b,remote){
    if(current()===b){recap=null;resetAudio();}
    Object.assign(b,point(remote));
    if(remote.pos>0&&!remote.done)b.handoff={from:'Audiobookshelf'};else delete b.handoff;
    if(started(remote)){b.played=remote.played||Date.now();delete b.progressHidden;delete b.pausedAt;if(!SharedJournal.bound(b))b.dnf=false;}
    b.absBase=remote;delete b.absConflict;
  }
  async function read(config){
    const result=await call('absRead',{kind:'abs',account:config.account});
    if(config.user&&result.user!==config.user)throw Error('Sign in to the original Audiobookshelf account.');
    if(config.friends)config.user=result.user;
    if(!Array.isArray(result.progress))throw Error('Audiobookshelf did not return progress.');
    const map=new Map(result.progress.filter(r=>r.libraryItemId&&!r.episodeId).map(r=>[r.libraryItemId,r]));
    return {map,user:result.user};
  }
  const edition=b=>bound(b)&&b.reader?.ino&&b.reader.ino===b.absEpub;
  function fraction(row){
    const value=Number(row?.ebookProgress??0);
    if(!(value>=0&&value<=1))throw Error('Invalid EPUB progress');
    return Math.round(value*1e6);
  }
  async function resumeText(b,doc){
    const config=active(),r=b.reader;
    if(!config||!edition(b))return;
    let remote;
    try{remote=fraction((await read(config)).map.get(b.absId));}
    catch{toast('Reading locally. Audiobookshelf is unavailable.');return;}
    if(config!==active()||r!==b.reader||!edition(b))return;
    if(r.pendingPage!=null){
      if(Math.abs(remote-(r.pageBase??0))<=1){schedule();return;}
      if(Math.abs(remote-r.pendingPage)>1&&confirm('Another device moved to '+Math.round(remote/10000)+'%. Keep this PC’s reading position instead? Cancel uses the server position.')){
        r.pageBase=remote;schedule();return;
      }
      delete r.pendingPage;
    }
    if(remote!==r.pageBase&&(remote||r.pageBase!=null)){
      const pos=Math.min(doc.chars-1,Math.round(remote*doc.chars/1e6));
      r.section=Math.max(0,doc.sections.findLastIndex(s=>s.blocks[0].charAt<=pos));
      const p=doc.sections[r.section].blocks.findLast(p=>p.charAt<=pos);
      r.word=p.at+Math.max(0,Array.from(p.text.matchAll(/\S+/g),m=>m.index).findLastIndex(i=>p.charAt+i<=pos));
      r.offset=null;r.follow=false;
    }
    r.pageBase=remote;
  }
  function saveText(doc){
    if(!doc||!active()||!edition(doc.b))return;
    const r=doc.b.reader,s=doc.sections[r.section];
    if(r.word===doc.savedWord)return;
    doc.savedWord=r.word;
    const word=r.word??s.start,p=s.blocks.findLast(p=>p.at<=word)||s.blocks[0];
    p.starts??=Array.from(p.text.matchAll(/\S+/g),m=>m.index);
    const next=Math.round((p.charAt+(p.starts[word-p.at]||0))*1e6/doc.chars);
    if(next===(r.pendingPage??r.pageBase??0))return;
    r.pendingPage=next;schedule();
  }
  const linked=b=>!!(active()&&bound(b));
  const finishKey=b=>JSON.stringify([b.absKey,b.absId,state.absSync.user]);
  function finishDay(stamp){
    if(!stamp)return '';
    const d=new Date(stamp);
    if(!Number.isFinite(d.getTime()))throw Error('Invalid Audiobookshelf finish date.');
    return d.getUTCHours()===12&&stamp%3600000===0?d.toISOString().slice(0,10):Library.dayKey(d);
  }
  function dateDecision(local,remote,base){
    if(local===remote)return 'equal';
    if(!local)return 'pull';
    if(base===undefined)return remote?'conflict':'push';
    if(base===remote)return 'push';
    if(base===local&&remote)return 'pull';
    return 'conflict';
  }
  const dateConflicts=()=>state.books.filter(b=>linked(b)&&b.done&&!b.absConflict&&
    b.absFinish?.key===finishKey(b)&&b.absFinish.conflict);
  function dateEdited(b){
    if(b.absFinish?.key!==finishKey(b))b.absFinish={key:finishKey(b)};
    b.absFinish.edited=true;
    schedule();
  }
  async function syncDate(b,config,row){
    const key=finishKey(b),prior=b.absFinish;
    const base=prior?.key===key?prior:null;
    if(prior?.reset||state.trackingPaused&&!base?.edited)return false;
    const stamp=Number(row.finishedAt||0);
    const remote=finishDay(stamp),local=Library.finishDate(state.activity,b.id);
    const decision=base?.approved!==undefined&&base.approved!==remote&&local!==remote?
      'conflict':dateDecision(local,remote,base?.day);
    if(decision==='equal'&&base?.day===local&&!base.conflict&&!base.edited)return false;
    if(decision==='conflict'){
      if(base?.conflict&&base.remote===remote&&base.local===local)return false;
      b.absFinish={key,conflict:true,local,remote};
      return true;
    }
    if(decision==='push'){
      const ok=await call('absFinish',{kind:'abs',account:config.account,user:config.user,item:b.absId,
        expected:stamp,revision:String(row.lastUpdate),finishedAt:Date.parse(local+'T12:00:00Z')});
      if(config!==active()||!bound(b)||!b.done||b.absFinish!==prior)return false;
      if(!ok)throw Error('Finish date changed on another device. Sync again to review.');
    }else if(decision==='pull'){
      const error=Library.changeFinishDate(state.activity,b.id,remote);
      if(error){
        if(base?.conflict&&base.remote===remote&&base.local===local)return false;
        b.absFinish={key,conflict:true,local,remote,error};
        return true;
      }
    }
    b.absFinish={key,day:decision==='pull'?remote:local};
    return true;
  }
  function reviewDates(){
    const items=dateConflicts().map(b=>({b,record:b.absFinish}));
    modal('Choose finish dates','<div class="absReview">'+items.map(({b,record:r},i)=>
      '<label class="absRow"><strong>'+esc(b.title)+'</strong><select name="date'+i+'"><option value="">Decide later</option>'+
      (r.local?'<option value="local">Pagewave · '+esc(r.local)+'</option>':'')+
      (r.remote&&!r.error?'<option value="server">Audiobookshelf · '+esc(r.remote)+'</option>':'')+
      '</select>'+(r.error?'<small>'+esc(r.error)+'</small>':'')+'</label>').join('')+
      '</div><p class="absText">The date you choose will sync across this account. Listening positions stay the same.</p>',
      'Apply choices',data=>{
        if(working||items.some(({b,record})=>!linked(b)||!b.done||b.absFinish!==record||
            record.local!==Library.finishDate(state.activity,b.id))){
          toast('Sync or finish dates changed. Reopen Review dates.');return false;
        }
        items.forEach(({b,record},i)=>{
          const choice=data.get('date'+i);
          if(!choice)return;
          // Re-read before applying either direction. A newer remote change
          // must not be overwritten by a choice made against an older date.
          b.absFinish={key:record.key,day:choice==='local'?record.remote:record.local,
            approved:record.remote,edited:true};
        });
        schedule();
      });
  }
  async function sync(config){
    const {map}=await read(config);
    let changed=false,visible=false;
    const before=conflicts().length,dateBefore=dateConflicts().length;
    try{
      for(const b of state.books){
        if(!bound(b)||b.absUnavailable||!active()||config!==state.absSync)continue;
        const remote=server(map.get(b.absId),b.duration);
        const local=recap?.book===b&&recap.at>b.pos?{pos:recap.at,done:false}:point(b);
        const mode=decide(local,remote,b.absBase);
        if(mode==='equal'){
          if(!b.absBase||b.absBase.revision!==remote.revision||b.absConflict){
            if(b.absConflict)visible=true;
            b.absBase=remote;delete b.absConflict;changed=true;
          }
        }else if(mode==='pull'&&!b.absConflict&&(current()!==b||audio.paused&&!audio.seeking)){
          applyRemote(b,remote);changed=visible=true;
        }else if(mode==='push'&&!b.absConflict){
          const written=await call('absWrite',{kind:'abs',account:config.account,user:config.user,
            item:b.absId,duration:b.duration,...local,revision:remote.revision||''});
          if(!written)throw Error('The server position changed during sync. Retrying on the next check.');
          b.absBase={...local,revision:'sent'};changed=true;
        }else{
          if(!same(b.absConflict,remote)){b.absConflict=remote;changed=visible=true;}
        }
      }
      for(const b of state.books){
        if(config!==active()||!bound(b)||b.absUnavailable||b.absConflict)continue;
        const row=map.get(b.absId);
        if(b.done&&row?.isFinished){
          if(await syncDate(b,config,row))changed=visible=true;
        }else if(!b.done&&b.absFinish){delete b.absFinish;changed=true;}
      }
      for(const b of state.books){
        if(!edition(b)||b.absUnavailable||b.reader.pendingPage==null||config!==active())continue;
        const r=b.reader,value=r.pendingPage;
        if(Math.abs(fraction(map.get(b.absId))-(r.pageBase??0))>1&&Math.abs(fraction(map.get(b.absId))-value)>1){
          if(!r.pageConflict)toast('Reading position changed elsewhere. Reopen the EPUB to choose your place.',7000);
          r.pageConflict=true;continue;
        }
        const ok=await call('absReading',{kind:'abs',account:config.account,user:config.user,item:b.absId,value,expected:r.pageBase??0});
        if(!ok||config!==active())continue;
        r.pageBase=value;delete r.pageConflict;
        if(value===r.pendingPage)delete r.pendingPage;
        changed=true;
      }
    }finally{
      if(changed&&active()){
        saved();
        if(visible){if(!reading)render();updatePlayer();}
      }
      if(dateConflicts().length>dateBefore)toast('Two finish dates saved. Choose one in Settings → Connections → Review dates.',9000);
      if(conflicts().length>before)toast('Two listening positions saved. Choose one in Settings → Connections.',9000);
    }
  }
  function schedule(){
    if(exiting||!active())return;
    clearTimeout(pending);pending=setTimeout(()=>refresh(false,false),350);
  }
  async function catalogue(a,report,manual=false){
    const existing=new Map(all().filter(bound).map(b=>[b.absId,b]));
    const entries=new Map();
    const libs=await call('browse',{kind:'abs',folder:''});
    if(!Array.isArray(libs.libraries))throw Error('Cannot read Audiobookshelf libraries.');
    for(const lib of libs.libraries){
      if(lib.mediaType&&lib.mediaType!=='book')continue;
      let offset=0;
      for(let page=0;page<10000;page++){
        const data=await call('browse',{kind:'abs',folder:lib.id,next:String(page)});
        if(!Array.isArray(data.results)||(!data.results.length&&offset<data.total))throw Error('Incomplete library response. Try again.');
        for(const row of data.results)entries.set(row.id,row);
        offset+=data.results.length;
        if(offset>=data.total||data.results.length===0||(!data.total&&data.results.length<100))break;
      }
    }
    if(!entries.size&&a.friends)return {items:[],ids:new Set(),skipped:[]};
    if(!entries.size)throw Error('No audiobooks returned. The current library has been kept.');
    const rows=[...entries.values()],items=[],skipped=[];
    let index=0,complete=0;
    async function worker(){
      while(index<rows.length){
        const row=rows[index++],meta=row.media?.metadata||{};
        const item={id:row.id,title:meta.title||row.name||'Untitled',author:meta.authorName||'',stamp:row.updatedAt};
        if(typeof meta.description==='string')item.synopsis=Edition.plain(meta.description);
        const old=existing.get(item.id);
        const prefer=active()?.serverMetadata;
        const needDetails=prefer&&(manual||!old?.absMetadata||old.absMetadata!==metadataKey(old));
        if(!needDetails&&old&&old.absEpub!==undefined&&item.stamp&&old.absStamp===item.stamp){
          items.push({...item,unchanged:true});
        }else try{
          item.tracks=await getTracks(a,item);
          if(!item.tracks.every(t=>t.seconds>0&&Number.isFinite(t.seconds)))throw Error('Missing track lengths');
          item.duration=item.tracks.reduce((sum,t)=>sum+t.seconds,0);
          item.remote=item.tracks.map(t=>t.src).join('|');
          items.push(item);
        }catch(e){skipped.push(item.title);}
        report(++complete,rows.length);
      }
    }
    await Promise.all(Array.from({length:4},worker));
    if(!items.length)throw Error('No playable audiobooks. Check the server and file formats.');
    return {items:items.sort((a,b)=>a.title.localeCompare(b.title)),skipped,ids:new Set(entries.keys())};
  }
  function attach(item,b,config){
    if(!b)b={id:uid(),title:item.title,author:item.author,series:item.series,volume:item.volume,narrator:item.narrator,
      shelves:[],added:Date.now(),played:0,done:false,pos:0,fav:false};
    else if(!b.remote)b.absOriginals=b.tracks.map(t=>t.src);
    if(b.remote!==item.remote||!b.offline){
      b.tracks=item.tracks;b.duration=item.duration;b.remote=item.remote;b.offline=false;
    }
    Object.assign(b,{absEpub:item.epub||'',absId:item.id,absKey:config.account,provider:'abs',absStamp:item.stamp});
    if(config.friends)b.friendBook=true;
    if(item.synopsis)b.synopsis=item.synopsis;
    b.narrator||=item.narrator;b.genre||=item.genre;
    return b;
  }
  function partition(books){
    const visible=b=>b.friendBook?bound(b)&&!b.absUnavailable:!state.absSync.only||bound(b)&&(!b.absUnavailable||b.offline);
    state.books=books.filter(visible);state.absHidden=books.filter(b=>!visible(b));
    if(state.current&&!current())stopPlayer();
  }
  function metadataKey(b){
    return JSON.stringify([b.title,b.author,b.series,b.volume,b.narrator,b.genre]);
  }
  function applyDetails(b,item){
    const number=item.volume;
    Object.assign(b,{
      title:item.title,author:item.author||'',series:item.series||'',
      volume:item.series&&number!=null&&String(number).trim()&&Number.isFinite(+number)?+number:null,
      narrator:item.narrator||'',genre:item.genre||'',absTitle:item.title,absAuthor:item.author,
      // Explicit empty fields must stay empty even if a filename suggests a series.
      seriesEdited:true,narratorEdited:true
    });
    b.absMetadata=metadataKey(b);
  }
  function updateCatalog(data,config,manual){
    const books=all(),byId=new Map(books.filter(bound).map(b=>[b.absId,b]));
    let added=0,updated=0,changed=false;
    for(const item of data.items){
      const b=byId.get(item.id);
      if(b){
        if(!item.unchanged||b.absUnavailable||item.synopsis!==undefined&&item.synopsis!==b.synopsis)changed=true;
        delete b.absUnavailable;
        if(item.synopsis!==undefined)b.synopsis=item.synopsis;
        if(!item.unchanged){
          b.absEpub=item.epub||'';
          if(config.serverMetadata){
            const before=metadataKey(b);
            applyDetails(b,item);
            if(before!==metadataKey(b))updated++;
          }else delete b.absMetadata;
        }
        if(item.unchanged||b===current()&&activeTrack||downloading.has(b.id))continue;
        if(b.offline&&b.remote!==item.remote||Math.abs(b.duration-item.duration)>2){
          data.skipped.push(item.title);b.absUnavailable=true;continue;
        }
        if(b.title===b.absTitle)b.title=item.title;
        if(b.author===b.absAuthor)b.author=item.author;
        attach(item,b,config);
        b.absTitle=item.title;b.absAuthor=item.author;
      }else{
        const entry=attach(item,null,config);
        if(config.serverMetadata)applyDetails(entry,item);
        else{Library.detectSeries(entry);entry.absTitle=item.title;entry.absAuthor=item.author;}
        books.push(entry);added++;
        byId.set(item.id,entry);
      }
    }
    for(const b of byId.values())if(!data.ids.has(b.absId)&&b!==current()&&!b.absUnavailable){
      b.absUnavailable=true;changed=true;
    }
    const visible=state.books;
    partition(books);
    if(visible.length!==state.books.length||visible.some((b,i)=>b!==state.books[i]))changed=true;
    for(const item of data.items){
      const b=byId.get(item.id);
      if(!b.absUnavailable)queueCover(b,config.account,item.id,item.stamp,manual);
    }
    // An unchanged background catalogue must not interrupt typing, focus or playback.
    const skipped=JSON.stringify(config.skipped)!==JSON.stringify(data.skipped);
    config.skipped=data.skipped;
    if(added||changed||skipped)saved();
    if(added||changed||skipped||manual){render();updatePlayer();}
    return {added,updated};
  }
  async function refresh(manual=false,catalog=true){
    const config=active();
    if(!config)return;
    if(exiting)return;
    if(working){dirty=true;if(manual)toast('Audiobookshelf sync is already running.');return;}
    working=true;lastError='';
    if($('absStatus'))$('absStatus').textContent='Syncing with Audiobookshelf…';
    try{
      let added=0,updated=0;
      if(catalog&&(manual||Date.now()>=nextCatalog)){
        nextCatalog=Date.now()+600000;
        const a=(await call('summary')).find(x=>x.kind==='abs'&&x.key===config.account);
        if(!a)throw Error('Reconnect the original Audiobookshelf account.');
        await read(config);
        const data=await catalogue(a,(n,total)=>{if(manual&&$('absStatus'))$('absStatus').textContent='Checking '+n+' of '+total;},manual);
        if(exiting||active()!==config)return;
        ({added,updated}=updateCatalog(data,config,manual));
      }
      if(exiting)return;
      progressSync=sync(config);
      try{await progressSync;}finally{progressSync=null;}
      if(exiting)return;
      if(active()===config){SharedRatings.sync();SharedJournal.sync();}
      config.last=Date.now();
      if(!config.friends)Edition.syncStatus(config);
      if(manual)saved();
      if(manual)toast((config.friends?'Pagewave Server':'Audiobookshelf')+' synced · '+added+' added · '+updated+' updated · '+(conflicts().length+dateConflicts().length)+' to review');
    }catch(e){
      lastError=e.message;
      if(!config.friends)Edition.syncStatus(config,lastError);
      if(manual)toast('Sync paused. '+lastError,7500);
    }finally{
      working=false;
      updateSaveMark(current());
      if(dialog.open&&$('absStatus'))bind();
      if(dirty){dirty=false;schedule();}
    }
  }
  function controls(){
    const config=state.absSync;
    if(!config&&!accounts.some(a=>a.kind==='abs'))return '';
    return '<section class="absSync"><strong>'+(config?.friends?'Pagewave Server':'Audiobookshelf library')+'</strong><p id="absStatus" role="status"></p>'+
      (config?'<label><input type="checkbox" id="absOnly"> Audiobookshelf only</label>'+
      '<label class="absMetadata"><input type="checkbox" id="absMetadata" aria-describedby="absMetaHint"> Use Audiobookshelf metadata</label>'+
      '<small id="absMetaHint">Replace local book details and custom covers on sync. Ratings, notes and shelves stay yours.</small>'+
      '<label><input type="checkbox" id="absJournal"> Sync bookmarks, notes and DNF via Pi Companion</label>'+
      '<small id="journalHint"></small>'+
      '<label><input type="checkbox" id="absRatings"> Sync ratings via Pi Companion</label>'+
      '<small>Shares your account token and ratings with Companion on port 46328 over home HTTP. Use only on a trusted network.</small>'+
      '<div class="absActions"><button class="secondary" id="reviewRatings" hidden>Review ratings</button><button class="primary" id="absNow">Sync now</button><button class="secondary" id="absReview">Review positions</button><button class="secondary" id="absDates">Review dates</button><button id="absUndo">Roll back</button></div>':
      '<button class="primary" id="absSetup">Preview migration</button>')+'</section>';
  }
  function bind(){
    if(!$('absStatus'))return;
    const config=state.absSync;
    if(!config){
      $('absStatus').textContent='Bring your books across, match existing progress and sync with your server. Review before saving.';
      $('absSetup').onclick=preview;
      return;
    }
    const n=conflicts().length;
    $('absStatus').textContent=(working?'Syncing…':lastError?'Sync paused · '+lastError:
      config.last?'Last synced '+new Date(config.last).toLocaleString():'Waiting to sync')+
      ' · '+state.books.filter(bound).length+' linked · '+(state.absHidden?.length||0)+' hidden'+
      (config.skipped?.length?' · Check files on server: '+config.skipped.slice(0,5).join(', '):'');
    if(config.friends){
      $('absOnly').parentElement.hidden=true;
      $('absMetadata').parentElement.hidden=true;
      $('absMetaHint').hidden=true;
      $('absRatings').parentElement.nextElementSibling.textContent='Personal sync uses your Pagewave Server over HTTPS.';
      $('absUndo').hidden=true;
    }
    $('absOnly').checked=config.only;
    $('absOnly').onchange=()=>{
      if(scanning||downloading.size){$('absOnly').checked=config.only;return toast('Finish the current import or download first.');}
      const books=all();
      if($('absOnly').checked&&current()&&!bound(current())){remember();stopPlayer();}
      config.only=$('absOnly').checked;partition(books);saved();navigate('all');updatePlayer();bind();
    };
    const metadata=$('absMetadata');
    metadata.checked=!!config.serverMetadata;
    metadata.onchange=()=>{
      if(working||scanning||downloading.size){
        metadata.checked=!!config.serverMetadata;
        return toast('Wait for the current sync, import or download to finish.');
      }
      if(!metadata.checked){
        config.serverMetadata=false;
        for(const b of all().filter(bound))delete b.absMetadata;
        saved();return;
      }
      modal('Use Audiobookshelf metadata?',
        '<p class="absText">On every sync, linked books will use the server title, author, narrator, first genre, series and book number. Empty fields clear local values. Server covers replace custom covers when available.</p>'+
        '<p class="absText">Pagewave will save a local backup first. Turning this off stops future replacements and keeps the latest details.</p><p id="absError" role="alert"></p>',
        'Back up and sync',()=>{
          const error=$('absError');
          if(working||scanning||downloading.size||active()!==config){error.textContent='Wait for the current operation and try again.';return false;}
          working=true;
          call('absSnapshot',{contents:JSON.stringify(profileSnapshot())}).then(key=>{
            working=false;
            if(active()!==config||!dialog.open||!error.isConnected)return;
            config.metadataBackup=key;config.serverMetadata=true;saved();
            connections().catch(e=>toast(e.message));
            refresh(true);
          }).catch(e=>{working=false;error.textContent=e.message;});
          return false;
        });
    };
    SharedRatings.bind();SharedJournal.bind();
    $('absNow').onclick=()=>refresh(true);
    $('absReview').hidden=!n;$('absReview').textContent='Review positions ('+n+')';
    $('absReview').onclick=review;
    const dates=dateConflicts().length;
    $('absDates').hidden=!dates;$('absDates').textContent='Review dates ('+dates+')';
    $('absDates').onclick=reviewDates;
    $('absUndo').onclick=()=>modal('Restore pre-migration library?',
      '<p class="absText">This restores every Windows profile to the snapshot taken before migration. Changes since then will be saved separately in your Pagewave data folder. Your Audiobookshelf server will keep its current progress. Audio files stay in place.</p><p id="absError" role="alert"></p>',
      'Restore snapshot',()=>{
        if(working||downloading.size){$('absError').textContent='Wait for sync and downloads to finish.';return false;}
        audio.pause();remember();endSession();working=true;
        call('absRollback',{snapshot:config.snapshot,contents:JSON.stringify(profileSnapshot())}).catch(e=>{working=false;toast(e.message);});
        return false;
      });
  }
  function review(){
    const list=conflicts().map(b=>({b,remote:b.absConflict,local:point(b)}));
    modal('Choose your place','<div class="absReview">'+list.map(({b,local,remote},i)=>
      '<label class="absRow"><strong>'+esc(b.title)+'</strong><select name="choice'+i+'"><option value="">Decide later</option><option value="local">Pagewave · '+place(local)+'</option><option value="server">Audiobookshelf · '+place(remote)+'</option></select></label>').join('')+
      '</div><p class="absText">Your choice will sync across this Audiobookshelf account. Pause the book before choosing.</p>','Apply choices',form=>{
        if(working){toast('Wait for sync to finish.');return false;}
        for(const {b,remote,local} of list){
          if(!same(b,local)||!same(b.absConflict,remote)||isPlaying(b)){toast('The position changed. Pause and reopen Review positions.');return false;}
        }
        list.forEach(({b,remote},i)=>{
          const choice=form.get('choice'+i);
          if(choice==='server')applyRemote(b,remote);
          else if(choice==='local'){b.absBase=remote;delete b.absConflict;}
        });
        schedule();
      });
  }
  async function preview(){
    if(working||scanning||downloading.size||!ownerActive())return toast('Wait for the current operation to finish.');
    const a=accounts.find(x=>x.kind==='abs');
    if(!a)return;
    working=true;
    modal('Checking Audiobookshelf','<p class="absText" id="absCheck" role="status">Reading your library… No changes have been made.</p>');
    const label=$('absCheck'),valid=()=>dialog.open&&label.isConnected&&ownerActive();
    try{
      const data=await catalogue(a,(n,total)=>{if(valid())label.textContent='Checking book '+n+' of '+total+'…';});
      if(!valid())return;
      const {map,user}=await read({account:a.key});
      if(!valid())return;
      audio.pause();remember();endSession();
      const books=state.books.slice();
      const suggestions=suggest(data.items,books);
      const rows=data.items.map((item,i)=>({item,match:suggestions[i],remote:server(map.get(item.id),item.duration)}));
      editor(rows,books,data.skipped,{account:a.key,user,only:true});
    }catch(e){if(valid())label.textContent=e.message;}
    finally{working=false;}
  }
  function editor(rows,books,skipped,config){
    const count=16;
    let page=0;
    modal('Move to Audiobookshelf',
      '<div class="absMigration"><p class="absText">Check each pairing. Matched books keep their bookmarks, EPUB, ratings and shelves. Other books are hidden, never deleted. Sync uses the library owner’s progress.</p>'+
      '<div class="absBar"><strong id="absSummary"></strong><button type="button" id="absPrev">Previous</button><span id="absPage"></span><button type="button" id="absNext">Next</button></div>'+
      '<div class="absReview" id="absRows"></div>'+
      (skipped.length?'<p class="absText">Skipped '+skipped.length+' unavailable items including '+esc(skipped.slice(0,3).join(', '))+'.</p>':'')+
      '<label><input type="checkbox" id="absUseOnly" checked> Show only Audiobookshelf books</label>'+
      '<p class="absText">Pagewave will save a local rollback snapshot, then sync positions and finished status with your account. Conflicts marked Decide later stay separate.</p><p id="absError" role="alert"></p></div>',
      'Save and sync',()=>{commit();return false;});
    const form=dialog.querySelector('form');
    function summary(){
      const used=new Set(rows.map(r=>r.match).filter(Boolean));
      $('absSummary').textContent=used.size+' matched · '+(rows.length-used.size)+' new · '+(books.length-used.size)+' other';
    }
    function draw(){
      summary();
      $('absPage').textContent=(page+1)+' / '+Math.ceil(rows.length/count);
      $('absPrev').disabled=!page;$('absNext').disabled=(page+1)*count>=rows.length;
      $('absRows').replaceChildren();
      for(const row of rows.slice(page*count,(page+1)*count)){
        const {item,remote,match}=row;
        const el=document.createElement('div');el.className='absRow';
        el.innerHTML='<div><strong>'+esc(item.title)+'</strong><small>'+esc(item.author)+' · '+clock(item.duration)+' · Server '+place(remote)+'</small></div>'+
          '<select aria-label="Pagewave match for '+esc(item.title)+'"></select><div class="absPosition"></div>';
        const select=el.querySelector('select'),position=el.lastChild;
        const label=b=>b.title+' · '+(b.author||'Unknown author')+' · '+clock(b.duration)+(b.remote?' · Online':'');
        select.add(new Option('Add as new book',''));
        if(match)select.add(new Option(label(match),String(books.indexOf(match)),true,true));
        const options=()=>{
          if(select.dataset.loaded)return;
          select.dataset.loaded='yes';
          books.forEach((b,i)=>{
            if(b!==match&&(!b.remote||b.remote===item.remote)&&Math.abs(item.duration-b.duration)<=Math.max(2,item.tracks.length*.5))
              select.add(new Option(label(b),String(i)));
          });
        };
        select.onfocus=select.onpointerdown=options;
        function display(){
          position.replaceChildren();
          const b=row.match;
          if(!b){position.textContent=started(remote)?'Use server':'New';return;}
          const mode=decide(point(b),remote,null);
          if(mode==='conflict'){
            const pick=document.createElement('select');pick.ariaLabel='Position for '+item.title;
            pick.add(new Option('Decide later',''));pick.add(new Option('PC · '+place(b),'local'));
            pick.add(new Option('Server · '+place(remote),'server'));
            pick.value=row.choice||'';pick.onchange=()=>row.choice=pick.value;position.append(pick);
          }else position.textContent=mode==='push'?'Send '+place(b):mode==='pull'?'Use server':'Same position';
        }
        select.onchange=()=>{row.match=books[select.value];row.choice='';display();summary();};
        display();$('absRows').append(el);
      }
      $('absRows').scrollTop=0;
    }
    $('absPrev').onclick=()=>{page--;draw();};$('absNext').onclick=()=>{page++;draw();};draw();
    async function commit(){
      const err=$('absError');
      if(working||scanning||downloading.size||!audio.paused||!ownerActive()||!form.isConnected||books.some(b=>!state.books.includes(b))){
        err.textContent='Pause playback, finish any imports and reopen this preview.';return;
      }
      const matches=rows.map(r=>r.match).filter(Boolean);
      if(new Set(matches).size!==matches.length){err.textContent='Choose each Pagewave book only once.';return;}
      working=true;form.inert=true;
      try{
        const a=(await call('summary')).find(x=>x.kind==='abs');
        if(a?.key!==config.account)throw Error('Connection changed. Open a new preview.');
        config.only=$('absUseOnly').checked;config.skipped=skipped;
        config.snapshot=await call('absSnapshot',{contents:JSON.stringify(profileSnapshot())});
        if(!dialog.open||!form.isConnected||!ownerActive())return;
        const currentId=state.current;
        stopPlayer();
        const linked=rows.map(({item,match,remote,choice})=>{
          const b=attach(item,match,config);
          Library.detectSeries(b);b.absTitle=item.title;b.absAuthor=item.author;
          b.pos=Math.min(b.pos,b.duration);
          const mode=decide(point(b),remote,null);
          if(mode==='pull'||choice==='server')applyRemote(b,remote);
          else if(mode==='conflict'&&!choice)b.absConflict=remote;
          else b.absBase=remote;
          return b;
        });
        state.absSync=config;
        partition(linked.concat(books.filter(b=>!matches.includes(b))));
        for(const b of linked)queueCover(b,b.absKey,b.absId,b.absStamp);
        if(book(currentId)){state.current=currentId;queue=Library.chapters(current());}
        dialog.close();saved();navigate('all');updatePlayer();
        nextCatalog=Date.now()+600000;
        boot();if(conflicts().length)toast('Review outstanding positions in Settings → Connections.',8000);
      }catch(e){err.textContent=e.message;}
      finally{form.inert=false;working=false;}
    }
  }
  let timer;
  function boot(){
    if(timer)return;
    timer=setInterval(()=>refresh(),15000);
    window.addEventListener('online',schedule);
    window.addEventListener('focus',schedule);
    setTimeout(()=>refresh(),100);
  }
  // Closing is a local save plus, only if needed, a final position push.
  // Never wait for a catalogue scan or start background account refreshes.
  function needsPush(){
    return state.books.some(b=>{
      if(!bound(b)||b.absUnavailable)return false;
      if(edition(b)&&b.reader.pendingPage!=null&&!b.reader.pageConflict)return true;
      if(b.absConflict)return false;
      if(b.done&&b.absFinish?.edited)return true;
      const here=point(b);
      return b.absBase?!same(here,b.absBase):started(here);
    });
  }
  async function finishSync(config){
    try{
      if(progressSync)await progressSync;
      if(active()===config&&exiting&&needsPush())await sync(config);
    }catch{
      // Keep the last acknowledged baseline in the snapshot for next launch.
    }finally{host.postMessage('absFlushed');}
  }
  function beginClose(){
    exiting=true;clearTimeout(pending);
    const config=active();
    if(!config||!needsPush())return false;
    finishSync(config);return true;
  }
  function cancelClose(){exiting=false;schedule();}
  async function flush(){
    clearTimeout(pending);
    while(working)await new Promise(resolve=>setTimeout(resolve,60));
    clearTimeout(pending);
    await refresh(false,false);
  }
  async function joinFriends(a){
    if(!ownerActive()||switchingListener||state.absSync&&state.absSync.account!==a.key)throw Error('Disconnect your current library before switching accounts.');
    if(!state.absSync){
      state.absSync={account:a.key,friends:true,serverMetadata:true,only:false};
      state.ratingConnection=state.journalConnection=a.key;
    }
    nextCatalog=0;boot();saved();dialog.close();navigate('all');
    await refresh(true);
    if(!lastError&&!state.books.some(bound))toast('Connected. Your host hasn’t shared any books yet.');
  }
  function leaveFriends(){
    if(!state.absSync?.friends)return;
    if(current()?.friendBook)stopPlayer();
    const local=all().filter(b=>!b.friendBook);
    state.absHidden=all().filter(b=>b.friendBook);
    state.books=local;
    delete state.absSync;
    state.ratingConnection=state.journalConnection=state.journeyConnection='';
    saved();render();updatePlayer();
  }
  return {joinFriends,leaveFriends,beginClose,cancelClose,dateDecision,linked,dateEdited,playerState,saveState,resumeText,saveText,primaryEpub,controls,bind,preview,refresh,schedule,boot,flush,suggest,decide,server,importedCover};
})();
if(typeof module!=='undefined')module.exports=AbsShelf;

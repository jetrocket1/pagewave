'use strict';
// Pi Companion uses the same audio element on every screen.
window.Pocket=(()=>{
  const dock=document.createElement('div');
  dock.id='dock';dock.hidden=true;
  dock.innerHTML=`
    <section id="mini" aria-label="Now playing" hidden>
      <button id="miniOpen"><span id="miniArt"></span><span class="miniText"><strong id="miniTitle"></strong><span id="miniDetail"></span></span></button>
      <button id="miniPlay" aria-label="Play"></button>
      <button id="miniClose" aria-label="Close player"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg></button>
      <progress id="miniProgress" aria-label="Book progress"></progress>
    </section><nav aria-label="Pagewave"></nav>`;
  document.body.append(dock);
  const nav=dock.querySelector('nav');
  $('miniPlay').append($('play').querySelector('svg').cloneNode(true));
  const buttons={};
  function item(id,title,path,go,accessible=title){
    const b=document.createElement('button');
    b.id='tab'+id;b.setAttribute('aria-label',accessible);
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
    b.append(title);b.onclick=go;nav.append(b);buttons[id]=b;
  }
  let onHome=true,hero=null;
  item('Home','Home','M3 10 12 3l9 7v10h-6v-6H9v6H3z',()=>setHome(true));
  item('Library','Library','M4 4v16M9 4v16M14 5l5 15M4 8h5',()=>browse(false));
  item('Progress','Listening','M3 15v-3a9 9 0 0 1 18 0v3M3 14h4v6H5a2 2 0 0 1-2-2zM21 14h-4v6h2a2 2 0 0 0 2-2z',()=>browse(true));
  item('Find','Find','M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',()=>CompanionShelf.catalogue(),'Find a book');
  item('Missing','Missing','M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',()=>CompanionShelf.enter('missing'),'Missing books');
  item('Activity','Activity','M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',()=>CompanionShelf.enter('activity'));
  let jacket=null,scroll=0,allowed=false,syncAllowed=false;
  let previous=null,visit=null,lastPush=0,owner='',tracking=false;
  async function journey(action,values={}){
    const scope=owner;
    const response=await request('/journey',JSON.stringify({action,...values}));
    if(!response.ok)throw Error('Could not sync statistics. Check your Pi connection.');
    const data=await response.json();
    if(scope===owner&&owner===profile?.searchScope){
      tracking=data.enabled;
      if(!tracking)visit=previous=null;
    }
    return data;
  }
  function measure(final=false){
    if(!tracking&&syncAllowed&&owner&&selected&&!audio.paused&&Date.now()-lastPush>60000){
      lastPush=Date.now();journey('status').catch(()=>{});
    }
    if(!tracking||!selected||!syncAllowed||profile?.searchScope!==owner||audio.seeking){previous=null;return;}
    const now=Date.now(),pos=audio.currentTime,rate=audio.playbackRate;
    if(previous&&previous.b===selected&&previous.part===part){
      const wall=now-previous.time,elapsed=(pos-previous.pos)*1000/previous.rate;
      if(elapsed>0&&elapsed<=wall+700&&wall>0&&wall<300000){
        if(!visit||visit.book!==selected.id||now-visit.end>300000||visit.elapsed>82800000){
          const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
          visit={book:selected.id,id,start:previous.time,elapsed:0,media:0};
        }
        visit.end=now;visit.elapsed+=elapsed;visit.media+=elapsed*previous.rate;
      }
    }
    previous=final?null:{b:selected,time:now,pos,part,rate};
    if(visit&&visit.elapsed>=100&&(final||now-lastPush>=15000)){
      lastPush=now;
      journey('record',{...visit,elapsed:Math.round(visit.elapsed),media:Math.round(visit.media)}).catch(()=>{});
    }
  }
  audio.addEventListener('playing',()=>{previous=null;measure();});
  audio.addEventListener('seeking',()=>{previous=null;});
  audio.addEventListener('timeupdate',()=>{if(!audio.paused)measure();});
  audio.addEventListener('pause',()=>measure(true));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)measure(true);});
  async function showStats(){
    const sheet=document.createElement('dialog');
    sheet.className='pocketStats';
    const close=text('button','Done'),content=text('div','');
    close.onclick=()=>sheet.close();
    sheet.append(close,text('h2','Listening across devices'),content);
    document.body.append(sheet);sheet.showModal();sheet.onclose=()=>sheet.remove();
    const initial=owner;
    async function paint(action){
      content.textContent='Syncing…';
      try{
        const report=await journey(action);
        if(!sheet.open||initial!==owner){sheet.close();return;}
        if(action==='enable')return paint('report');
        content.replaceChildren();
        const devices=report.devices||[],total=devices.reduce((n,d)=>n+d.elapsed,0);
        if(report.enabled){
          content.append(text('h3',clock(total/1000)+' listened'));
          if(!total)content.append(text('p','Your first shared listening session will appear here.'));
          for(const d of devices){
            const meter=document.createElement('progress');
            meter.value=d.elapsed;meter.max=total;meter.setAttribute('aria-label',d.device);
            content.append(text('strong',d.device+' · '+clock(d.elapsed/1000)),meter,
              text('small',d.sessions+' sessions · '+(d.media/d.elapsed).toFixed(2)+'×'));
          }
          if(report.top?.length)content.append(text('h3','Most heard'));
          for(const row of report.top||[])content.append(text('p',row.title+' · '+clock(row.elapsed/1000)));
        }
        content.append(text('p',report.enabled?'Your Pi stores listening times, speed, book IDs and device types for this account.':'Sharing is off. Enable it to store book IDs, listening times, speed and device types on your Pi over unencrypted home HTTP.'));
        const toggle=text('button',report.enabled?'Pause on all devices':'Enable shared statistics');
        toggle.onclick=()=>paint(report.enabled?'disable':'enable');content.append(toggle);
      }catch(err){content.textContent=err.message;}
    }
    paint('report');
  }
  function permissions(canManage){
    allowed=!!canManage&&!!window.CompanionShelf;
    for(const id of ['Find','Missing','Activity'])buttons[id].hidden=!allowed;
    buttons.Progress.hidden=allowed;
    syncAllowed=allowed||!!profile?.guest;
    if(!syncAllowed||owner!==profile?.searchScope){
      document.querySelector('.pocketStats')?.close();
      tracking=false;visit=previous=null;owner=syncAllowed?profile?.searchScope:'';
      if(owner)journey('status').catch(()=>{});
    }
  }
  function tab(which){
    const active=screen==='missing'?(which==='activity'?'Activity':'Missing'):
      onHome?'Home':filter&&!allowed?'Progress':'Library';
    for(const [id,b] of Object.entries(buttons)){
      if(id===active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    }
  }
  function browse(progress){
    filter=progress;setHome(false);
  }
  // Keep recommendations local. At most one unread volume from each series.
  function recommendations(items){
    const key=s=>(s||'').trim().toLocaleLowerCase();
    const authors=new Set(),narrators=new Set();
    for(const b of items)if(b.pos||b.done){
      const author=key(b.author),narrator=key(b.narrator);
      if(author)authors.add(author);
      if(narrator)narrators.add(narrator);
    }
    const groups=new Map(),picks=[];
    for(const b of items){
      const name=key(b.series);
      if(!name){if(!b.done&&!b.pos)picks.push({book:b});continue;}
      if(!groups.has(name))groups.set(name,[]);
      groups.get(name).push(b);
    }
    for(const group of groups.values()){
      if(group.some(b=>b.pos&&!b.done))continue;
      const last=group.filter(b=>b.done&&b.volume!=null).sort((a,b)=>b.volume-a.volume)[0];
      const book=last?nextVolume(last,group):group.filter(b=>!b.done&&!b.pos)
        .sort((a,b)=>(a.volume??Infinity)-(b.volume??Infinity))[0];
      if(book)picks.push({book,last});
    }
    for(const p of picks){
      const b=p.book;
      p.rank=p.last?3:authors.has(key(b.author))?2:narrators.has(key(b.narrator))?1:0;
      p.reason=p.last?'Next in '+b.series:p.rank===2?'More by '+b.author:p.rank===1?'Read by '+b.narrator:
        b.series?b.series+(b.volume!=null?' · Book '+b.volume:''):b.author||'From your library';
    }
    return picks.sort((a,b)=>b.rank-a.rank||((b.last?.played||0)-(a.last?.played||0))||
      a.book.title.localeCompare(b.book.title));
  }
  const home=document.createElement('div');
  home.id='homeRows';
  $('handoff').after(home);
  function text(tag,value,cls){
    const e=document.createElement(tag);e.textContent=value;
    if(cls)e.className=cls;
    return e;
  }
  function percent(b){return Math.min(100,Math.floor(b.pos/10/b.duration));}
  function remaining(b){return clock(Math.max(0,b.duration-b.pos/1000)/(b===selected?speed:b.speed||1))+' left';}
  function start(b){
    const title=text('button','');
    title.onclick=()=>{if(books.includes(b))openBook(b);};
    return title;
  }
  function rail(title,items){
    if(!items.length)return;
    const strip=text('div','','bookRail');
    strip.setAttribute('role','group');strip.setAttribute('aria-label',title);
    for(const {book:b,reason} of items.slice(0,10)){
      const button=start(b);
      button.append(art(b),text('b',b.title),text('small',reason));
      strip.append(button);
    }
    home.append(text('h2',title),strip);
  }
  function progress(){
    if(!onHome||!selected||hero!==selected)return;
    const elapsed=initialSeek==null?position():selected.pos/1000;
    const end=selected.duration;
    const meter=$('resumeProgress');
    if(meter){
      meter.value=elapsed;
      label('resumeTime',Math.floor(100*elapsed/end)+'% · '+clock(Math.max(0,end-elapsed)/speed)+' left');
    }
  }
  function greetHome(){
    permissions(profile?.missing);
    const jump=$('handoff');
    if(!onHome){
      label('shelfTitle','My library');
      return;
    }
    const offsets=[...home.querySelectorAll('.bookRail')].map(r=>r.scrollLeft);
    home.replaceChildren();jump.replaceChildren();jump.onclick=null;
    const recent=books.filter(b=>!b.dnf).sort((a,b)=>b.played-a.played);
    const listening=recent.filter(b=>b.pos&&!b.done);
    const picks=recommendations(books.filter(b=>!b.dnf)).filter(p=>p.book!==selected);
    hero=selected&&!selected.done&&!selected.dnf?selected:listening[0]||picks[0]?.book;
    jump.hidden=!hero;
    const inProgress=hero&&(hero===selected||hero.pos);
    const intro=hero&&inProgress&&hero!==selected?Welcome.line(profile.tone,{...hero,pos:hero.pos/1000}):'';
    label('welcome',intro);
    if(hero){
      const b=hero,info=text('span','');
      const top=inProgress?b===selected?'Now playing':'Continue listening':picks[0]?.last?'Next in series':'Start listening';
      info.append(text('strong',top),text('b',b.title),text('small',b.author||'Unknown author'));
      if(inProgress){
        const meter=document.createElement('progress');
        meter.id='resumeProgress';meter.max=b.duration;meter.value=b.pos/1000;
        meter.setAttribute('aria-label','Listening progress');
        const time=text('small',percent(b)+'% · '+remaining(b));time.id='resumeTime';
        info.append(meter,time);
      }else if(picks[0]?.last)info.append(text('small',picks[0].reason));
      const cta=text('span',b===selected?'Open player':inProgress?'Resume':'Listen','resumeAction');
      info.append(cta);jump.append(art(b),info);
      jump.onclick=()=>{if(books.includes(b))openBook(b);};
      progress();
    }
    rail('Keep listening',listening.filter(b=>b!==hero).slice(0,10).map(book=>({book,reason:remaining(book)})));
    const shortcuts=text('div','','homeShortcuts');
    if(profile?.circle&&window.Friends){
      const club=text('button',profile.guest?'Friends':'Manage friends');
      club.onclick=()=>Friends.open();shortcuts.append(club);
      if(location.hash==='#friends'){
        history.replaceState(null,'','/');Friends.open();
      }
    }
    if(syncAllowed){
      const stats=text('button','Statistics');stats.onclick=showStats;shortcuts.append(stats);
    }
    if(allowed){
      const health=text('button','Search health');health.onclick=()=>CompanionShelf.health();shortcuts.append(health);
    }
    const progressButton=text('button','In progress · '+listening.length);
    progressButton.onclick=()=>browse(true);
    shortcuts.append(progressButton);home.append(shortcuts);
    const more=picks.filter(p=>p.book!==hero);
    rail('Up next in your series',more.filter(p=>p.last));
    const others=more.filter(p=>!p.last);
    rail(others.some(p=>p.rank)?'Picked for you':'From your shelf',others);
    rail('Recently finished',recent.filter(b=>b.done).slice(0,10).map(book=>({book,reason:book.author||'Finished'})));
    if(!books.length)home.append(text('p',profile?.guest?'Your host hasn’t shared any books yet.':'Your shelf is empty. Add books in Audiobookshelf, then refresh.'));
    const refresh=text('button','Refresh library','refreshHome');
    refresh.onclick=()=>library(null,null);home.append(refresh);
    home.querySelectorAll('.bookRail').forEach((s,i)=>s.scrollLeft=offsets[i]||0);
  }
  function setHome(enabled){
    onHome=enabled;
    document.body.classList.toggle('atHome',enabled);
    home.hidden=!enabled;
    if(screen==='missing'){library(null,null);return;}
    if(screen==='library'){
      greet();tab();list();window.scrollTo(0,0);
      reveal($('library'),{transform:'translateX('+(enabled?-12:12)+'px)',opacity:.5},210);
    }
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const animations=new Map();
  reduce.addEventListener?.('change',()=>{
    if(reduce.matches){
      for(const animation of animations.values())animation.cancel();
      animations.clear();
    }
  });
  function reveal(el,from,duration=260){
    animations.get(el)?.cancel();
    animations.delete(el);
    if(el?.animate&&!matchMedia(reduce.media).matches){
      const transition=el.animate([from,{opacity:1,transform:'none'}],{duration,easing:'cubic-bezier(.2,.8,.25,1)'});
      animations.set(el,transition);
      transition.onfinish=()=>{if(animations.get(el)===transition)animations.delete(el);};
    }
  }
  const player=$('playing'),cover=player.querySelector('.jacket'),handle=text('div','','grip');
  // Companion book IDs are stable aliases scoped to the Audiobookshelf account.
  const rate=text('button','','');
  rate.id='myRating';cover.append(rate);
  const picker=document.createElement('dialog');
  picker.id='ratingPicker';
  picker.setAttribute('aria-labelledby','ratingTitle');
  picker.innerHTML=`
    <h2 id="ratingTitle">Your rating</h2>
    <p id="ratingBook"></p>
    <div class="wholeStars" role="group" aria-label="Slide to rate in quarter stars"></div>
    <output id="ratingValue" aria-label="Rating out of six"></output>
    <p id="ratingStatus" role="status"></p>
    <div class="ratingActions"><button id="clearStars">Clear</button><button id="cancelStars">Cancel</button><button id="saveStars">Save</button></div>`;
  document.body.append(picker);
  const ratingKey=b=>'pagewave.rating.'+b.id;
  let ratingOffline=false;
  const journalBtn=text('button','','');
  journalBtn.id='myMarks';journalBtn.hidden=true;
  journalBtn.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg><span></span>';
  journalBtn.setAttribute('aria-label','Bookmarks, notes and DNF');cover.append(journalBtn);
  const journalSheet=document.createElement('dialog');
  journalSheet.id='journalSheet';journalSheet.setAttribute('aria-label','Bookmarks and notes');
  document.body.append(journalSheet);
  let journalOffline=false,journalDirty=false;
  const journalKey=b=>'pagewave.journal.'+b.id;
  const journalId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  function journalRecord(b){return JSON.parse(localStorage.getItem(journalKey(b))||'{}');}
  function journalBadge(){
    journalBtn.hidden=!starScope()||!selected;
    if(journalBtn.hidden)return;
    const n=selected.marks?.length;
    journalBtn.lastChild.textContent=selected.dnf?'DNF':n?String(n):'';
  }
  function applyJournal(b,row){
    b.marks=row.marks||[];
    if(row.dnf&&selected===b&&!b.dnf&&!audio.paused)audio.pause();
    b.dnf=!!row.dnf;journalDirty=true;
  }
  const journal=journalClient({
    scope:()=>starScope(),id:b=>b.id,items:()=>books,read:journalRecord,
    store(b,{pending,rev}){
      localStorage.setItem(journalKey(b),JSON.stringify({pending,rev,marks:b.marks||[],dnf:!!b.dnf}));
    },
    apply:applyJournal,
    async send(msg){
      const response=await request('/journey',JSON.stringify(msg));
      if(!response.ok)throw Error();
      return response.json();
    },
    status(ok){
      journalOffline=!ok;journalBadge();
      if(journalDirty&&screen==='library'){greetHome();list();}
      journalDirty=false;
      if(journalSheet.open&&!journalSheet.querySelector('input')&&selected)showJournal(selected);
    }
  });
  function journalChange(b,op,value){
    if(!starScope()||b!==selected)return;
    const edit=journalEdit(op,value,journalId());
    const before={dnf:b.dnf,marks:b.marks};
    if(op==='dnf')b.dnf=!!value;
    else{
      b.marks=(b.marks||[]).filter(m=>m.id!==edit.id);
      if(op==='put')b.marks.push({id:edit.id,at:edit.at,created:edit.created,note:edit.note});
      b.marks.sort((a,b)=>a.at-b.at);
    }
    try{journal.change(b,edit);}
    catch{Object.assign(b,before);notice('Could not save. Allow site storage and try again.');return;}
    if(op==='dnf'&&value)audio.pause();
    journalBadge();
    if(journalSheet.open)showJournal(b);
  }
  function showJournal(b){
    if(!b||!starScope())return;
    const sheet=journalSheet,head=text('div','','jmRow');
    const button=(name,fn)=>{
      const btn=text('button',name);btn.onclick=()=>{if(b===selected)fn();};return btn;
    };
    head.append(text('h2','Bookmarks'),button('Done',()=>sheet.close()));
    sheet.replaceChildren(head,text('p',b.title));
    const edit=mark=>{
      const entry=mark||{id:journalId(),created:Date.now(),at:Math.round(position()*1000),note:''};
      const input=document.createElement('input');
      input.maxLength=500;input.value=entry.note;input.placeholder='Add a note (optional)';
      input.setAttribute('aria-label','Bookmark note');
      const save=()=>journalChange(b,'put',{...entry,at:entry.at/1000,note:input.value.trim()});
      input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)save();};
      sheet.replaceChildren(text('h2','Bookmark · '+clock(entry.at/1000)),input,
        button('Cancel',()=>showJournal(b)),button('Save bookmark',save));
      input.focus();
    };
    sheet.append(button('Add bookmark',()=>edit()),button(b.dnf?'Undo DNF':'Mark as DNF',()=>journalChange(b,'dnf',!b.dnf)));
    let pending=false;
    try{pending=journalRecord(b).pending?.length;}catch{}
    sheet.append(text('p',journalOffline?'Waiting for Pi · will retry':pending?'Syncing…':'Shared with your Pagewave devices'));
    for(const m of b.marks||[]){
      const row=text('div','','jmRow'),at=clock(m.at/1000);
      row.append(button(at+(m.note?' · '+m.note:''),()=>{sheet.close();seek(m.at/1000,!audio.paused);}),
        button('Edit',()=>edit(m)),button('Delete',()=>{
          sheet.replaceChildren(text('h2','Delete bookmark at '+at+'?'),text('p','This removes the bookmark and note on your other devices.'),
            button('Cancel',()=>showJournal(b)),button('Delete everywhere',()=>journalChange(b,'delete',m)));
        }));
      sheet.append(row);
    }
    if(!sheet.open)sheet.showModal();
  }
  journalBtn.onclick=()=>showJournal(selected);
  audio.addEventListener('playing',()=>{
    if(selected?.dnf&&!audio.paused&&starScope())journalChange(selected,'dnf',false);
  });
  const starScope=()=>syncAllowed&&profile?.searchScope===owner&&owner;
  function starRecord(b){
    const raw=localStorage.getItem(ratingKey(b));
    const record=raw?JSON.parse(raw):0;
    const data=typeof record==='number'?{score:record}:record;
    if(!Number.isInteger(data?.score*4)||data.score<0||data.score>6)throw Error('Invalid rating');
    return {...data,id:b.id};
  }
  function readStars(b){
    try{return starRecord(b).score;}catch{return 0;}
  }
  function saveRecord(b,{score,base,rev,other}){
    localStorage.setItem(ratingKey(b),JSON.stringify({score,base,rev,other}));
    if(selected?.id===b.id)showStars(selected);
  }
  const sharedStars=ratingReplica({
    scope:starScope,items:()=>books,read:starRecord,write:saveRecord,
    async send(rows){
      const res=await request('/journey',JSON.stringify({action:'ratings',rows}));
      if(!res.ok)throw Error();
      return res.json();
    },
    notify(ok){
      ratingOffline=!ok;
      if(selected)showStars(selected);
    }
  });
  const syncStars=()=>{if(!document.hidden&&books.length){sharedStars.sync();journal.sync();}};
  setInterval(syncStars,30000);
  document.addEventListener('visibilitychange',syncStars);
  window.addEventListener('online',syncStars);
  function showStars(b){
    const n=readStars(b);
    let review=false;
    try{review=!!(starScope()&&starRecord(b).other);}catch{}
    rate.textContent=review?'★ Review':n?'★ '+n:'☆ Rate';
    rate.setAttribute('aria-label',review?'Choose a rating':n?'Edit rating, '+n+' out of 6':'Rate this book');
  }
  let score=0;
  const stars=Array.from({length:6},(_,i)=>{
    const star=text('button','★','');
    star.setAttribute('aria-label',i===5?'6 stars, exceptional':i===0?'1 star':(i+1)+' stars');
    star.dataset.value=i+1;
    star.onclick=e=>{if(!e.detail)previewStars(i+1);};
    star.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();previewStars(score+(e.key==='ArrowLeft'?-.25:.25));
    };
    picker.querySelector('.wholeStars').append(star);
    return star;
  });
  const strip=picker.querySelector('.wholeStars');
  function slide(e){
    const x=e.clientX;
    const star=stars.find(button=>x<button.getBoundingClientRect().right)||stars[5];
    previewStars(starAt(star,x));
  }
  strip.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    strip.setPointerCapture(e.pointerId);slide(e);
  };
  strip.onpointermove=e=>{if(strip.hasPointerCapture(e.pointerId))slide(e);};
  strip.onpointerup=e=>{if(strip.hasPointerCapture(e.pointerId))slide(e);};
  function previewStars(n){
    score=Math.min(6,Math.max(0,n));
    stars.forEach((star,i)=>{
      star.style.setProperty('--fill',Math.max(0,Math.min(1,score-i))*100+'%');
      star.setAttribute('aria-pressed',String(score===i+1));
    });
    label('ratingValue',score===6?'6 · Exceptional':score?score+' / 6':'Unrated');
    $('clearStars').disabled=!score;
    label('ratingStatus',!starScope()?'Saved on this device only.':ratingOffline?'Pi offline · saves here and retries automatically.':'Syncs through Pi Companion.');
  }

  $('clearStars').onclick=()=>previewStars(0);
  rate.onclick=()=>{
    const book=selected;
    if(!book)return;
    label('ratingBook',book.title);
    let initial;
    try{initial=starRecord(book);}catch{return notice('Allow site storage to save ratings.');}
    const other=starScope()&&initial.other;
    const labelScore=n=>n?n+' ★':'Unrated';
    for(const el of picker.querySelectorAll('.wholeStars,#ratingValue'))el.hidden=!!other;
    $('clearStars').hidden=!!other;
    label('saveStars',other?'Keep here':'Save');
    label('cancelStars',other?'Use Pi':'Cancel');
    previewStars(initial.score);
    if(other)label('ratingStatus','Choose a rating. Here · '+labelScore(initial.score)+'    Pi · '+labelScore(other.score));
    $('cancelStars').onclick=()=>other?commit(false):picker.close();
    $('saveStars').onclick=()=>commit(true);
    function commit(local){
      if(selected!==book)return picker.close();
      try{
        if(JSON.stringify(starRecord(book))!==JSON.stringify(initial)){
          picker.close();rate.click();return;
        }
        if(other)sharedStars.choose(book,local);
        else{
          saveRecord(book,{...initial,score});
          sharedStars.sync();
        }
      }catch{return label('ratingStatus','Could not save. Allow site storage and try again.');}
      picker.close();
    }
    picker.showModal();
  };
  const backdrop=text('div','','playerLight'),hint=text('span','','skipHint');
  let returnTab=null,feedback,wasPlaying=false,ownsFullscreen=false;
  backdrop.setAttribute('aria-hidden','true');
  handle.setAttribute('aria-hidden','true');
  player.prepend(backdrop,handle);
  hint.setAttribute('role','status');hint.hidden=true;cover.append(hint);
  // Browser full screen is optional. The player fills the visual viewport
  // even where iPhone Safari only hides its chrome in Home Screen apps.
  const fullscreen=text('button','','enlarge');
  fullscreen.id='fullView';
  fullscreen.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>';
  function fullState(){
    ownsFullscreen=ownsFullscreen&&!!document.fullscreenElement;
    const active=!!document.fullscreenElement;
    fullscreen.setAttribute('aria-label',active?'Exit full screen':'Full screen');
    fullscreen.title=fullscreen.getAttribute('aria-label');
    fullscreen.setAttribute('aria-pressed',String(active));
    fullscreen.querySelector('path').setAttribute('d',active?
      'M10 4v6H4m10-6v6h6m0 4h-6v6m-4 0v-6H4':'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6');
  }
  if(document.fullscreenEnabled&&document.documentElement.requestFullscreen){
    const slot=player.querySelector('.now');
    slot.prepend(fullscreen);
    document.addEventListener('fullscreenchange',fullState);fullState();
    fullscreen.onclick=async()=>{
      try{
        if(document.fullscreenElement)await document.exitFullscreen();
        else{
          await document.documentElement.requestFullscreen();
          ownsFullscreen=true;
          if(screen!=='playing')await document.exitFullscreen();
        }
      }catch{notice('Full screen is unavailable here. Open Pagewave from the Home Screen.');}
    };
  }
  function transition(id){
    hint.hidden=true;clearTimeout(feedback);
    if(id==='playing'){
      if(!wasPlaying)reveal(player.querySelector('.player'),{transform:'translateY(40px) scale(.975)',opacity:.22},320);
      wasPlaying=true;return;
    }
    if(ownsFullscreen&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    if(wasPlaying&&selected)reveal($('mini'),{transform:'translateY(-18px)',opacity:.3});
    wasPlaying=false;
    if(id==='pairing')returnTab=null;
    if(id==='library'||id==='missing')reveal(id==='library'?$('library'):document.querySelector('.msShelf'),
      {transform:'translateY(9px)',opacity:.5},200);
  }
  function skipBy(direction){
    if(!selected||conflict||screen!=='playing')return;
    const before=position();
    $(direction>0?'skip':'rewind').click();
    const delta=Math.round(position()-before);
    hint.textContent=(delta>0?'+':'')+delta+' seconds';hint.hidden=false;
    reveal(hint,{transform:'translateX('+(-direction*16)+'px)',opacity:.3},180);
    clearTimeout(feedback);feedback=setTimeout(()=>hint.hidden=true,850);
  }
  function swipe(el,gesture){
    let start=null,suppress=0;
    const cancel=()=>{start=null;};
    el.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse'||!e.isPrimary||e.target.closest('select,input,#miniPlay,#miniClose,#myRating,#myMarks'))return cancel();
      suppress=0;
      start={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,book:selected};
      if(el.hasPointerCapture?.(e.pointerId)===false&&e.isTrusted)el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointercancel',cancel);
    el.addEventListener('pointerup',e=>{
      const p=start;cancel();
      if(!p||p.id!==e.pointerId||selected!==p.book||e.timeStamp-p.time>900)return;
      const dx=e.clientX-p.x,dy=e.clientY-p.y;
      if(Math.max(Math.abs(dx),Math.abs(dy))<48)return;
      suppress=performance.now()+450;
      if(Math.abs(dy)>Math.abs(dx)*1.5)gesture(0,dy);
      else if(Math.abs(dx)>Math.abs(dy)*1.5)gesture(dx,0);
    });
    el.addEventListener('click',e=>{
      if(e.detail&&performance.now()<suppress){e.preventDefault();e.stopImmediatePropagation();}
    },true);
  }
  swipe($('miniOpen'),(_,dy)=>{if(dy<0)expand();});
  swipe(cover,(dx,dy)=>{if(dy>0)minimise();else if(dx)skipBy(Math.sign(dx));});
  swipe(handle,(_,dy)=>{if(dy>0)minimise();});
  function update(t,index){
    progress();
    if(!selected)return;
    if(jacket!==selected){
      picker.close();journalSheet.close();showStars(selected);journalBadge();
      jacket=selected;$('miniArt').replaceChildren(art(selected));
      backdrop.replaceChildren(art(selected));
      label('miniTitle',selected.title);
      $('miniProgress').max=selected.duration;
    }
    $('miniProgress').value=t;
    $('miniPlay').classList.toggle('playing',!audio.paused);
    if($('miniPlay').disabled!==conflict)$('miniPlay').disabled=conflict;
    const action=audio.paused?'Play':'Pause';
    if($('miniPlay').getAttribute('aria-label')!==action)$('miniPlay').setAttribute('aria-label',action);
    label('miniDetail',conflict?'Place changed · Reload book':unsaved?'Position not saved':
      audio.ended&&part===selected.tracks.length-1?'Finished':
      selected.chapters[index].title+' · '+clock(t));
  }
  let syncedShelf;
  function display(id){
    if(id!=='playing'){picker.close();journalSheet.close();}
    dock.hidden=!['library','missing'].includes(id);
    $('mini').hidden=!selected;
    document.body.classList.toggle('docked',!dock.hidden);
    document.body.classList.toggle('withMini',!dock.hidden&&!!selected);
    if(id==='pairing'){
      syncedShelf=null;jacket=null;scroll=0;onHome=true;hero=null;home.replaceChildren();
      backdrop.replaceChildren();$('miniArt').replaceChildren();label('miniTitle','');label('miniDetail','');
    }
    document.body.classList.toggle('atHome',onHome);
    home.hidden=!onHome;
    permissions(profile?.missing);
    if(id==='library'||id==='playing'){
      if(starScope())for(const b of books)if(!b.marks){
        try{const row=journalRecord(b);b.marks=row.marks||[];b.dnf=!!row.dnf;}catch{journalOffline=true;}
      }
      journalBadge();
      if(books!==syncedShelf){syncedShelf=books;syncStars();}
    }
    tab(window.CompanionShelf?.current());
    if(selected)update(position(),chapterIndex(position()));
    else backdrop.replaceChildren();
    transition(id);
  }
  function minimise(){
    if(!selected||screen!=='playing')return;
    if(conflict)return leaveBook();
    const previous=returnTab;returnTab=null;
    if(previous&&profile?.missing)CompanionShelf.enter(previous);
    else{show('library');greet();list();}
    window.scrollTo(0,scroll);
    $('miniOpen').focus({preventScroll:true});
  }
  function expand(){
    if(!selected)return;
    if(conflict)return leaveBook();
    returnTab=screen==='missing'?window.CompanionShelf?.current():null;
    scroll=window.scrollY;
    const synced=!$('savedMark').hidden;
    show('playing');savedMark(synced);
    $('back').focus({preventScroll:true});
  }
  $('miniOpen').onclick=expand;
  $('miniClose').title='Stop and close this book';
  $('miniClose').setAttribute('aria-label','Stop and close this book');
  $('miniPlay').onclick=()=>$('play').click();
  $('miniClose').onclick=()=>leaveBook();
  $('back').setAttribute('aria-label','Minimise player');
  $('back').lastChild.textContent='Minimise';
  $('back').querySelector('path').setAttribute('d','m5 9 7 7 7-7');
  $('filter').addEventListener('click',()=>tab());
  $('library').addEventListener('click',()=>{scroll=window.scrollY;},true);
  document.body.classList.add('pocket');
  display(screen);
  if(profile&&screen==='library')greet();
  return {screen:display,permissions,tab,update,expand,minimise,greetHome,recommendations,atHome:()=>onHome};
})();

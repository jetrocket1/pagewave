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
  let jacket=null,scroll=0,allowed=false;
  function permissions(canManage){
    allowed=!!canManage&&!!window.CompanionShelf;
    for(const id of ['Find','Missing','Activity'])buttons[id].hidden=!allowed;
    buttons.Progress.hidden=allowed;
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
    const recent=items.filter(b=>b.pos||b.done).sort((a,b)=>b.played-a.played);
    const matches=(field,b)=>key(b[field])&&recent.some(r=>key(r[field])===key(b[field]));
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
      p.rank=p.last?3:matches('author',b)?2:matches('narrator',b)?1:0;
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
    const jump=$('handoff');
    if(!onHome){
      label('shelfTitle','My library');
      return;
    }
    const offsets=[...home.querySelectorAll('.bookRail')].map(r=>r.scrollLeft);
    home.replaceChildren();jump.replaceChildren();jump.onclick=null;
    const recent=books.slice().sort((a,b)=>b.played-a.played);
    const listening=recent.filter(b=>b.pos&&!b.done);
    const picks=recommendations(books).filter(p=>p.book!==selected);
    hero=selected&&!selected.done?selected:listening[0]||picks[0]?.book;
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
    rail('Keep listening',listening.filter(b=>b!==hero).map(book=>({book,reason:remaining(book)})));
    const more=picks.filter(p=>p.book!==hero);
    rail('Up next in your series',more.filter(p=>p.last));
    const others=more.filter(p=>!p.last);
    rail(others.some(p=>p.rank)?'Picked for you':'From your shelf',others);
    rail('Recently finished',recent.filter(b=>b.done).map(book=>({book,reason:book.author||'Finished'})));
    if(!books.length)home.append(text('p','Your shelf is empty. Add books in Audiobookshelf, then refresh.'));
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
    slot.querySelector('img').hidden=true;slot.prepend(fullscreen);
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
      if(e.pointerType==='mouse'||!e.isPrimary||e.target.closest('select,input,#miniPlay,#miniClose'))return cancel();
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
      jacket=selected;$('miniArt').replaceChildren(art(selected));
      backdrop.replaceChildren(art(selected));
      label('miniTitle',selected.title);
      $('miniProgress').max=selected.duration;
    }
    $('miniProgress').value=t;
    $('miniPlay').classList.toggle('playing',!audio.paused);
    $('miniPlay').disabled=conflict;
    $('miniPlay').setAttribute('aria-label',audio.paused?'Play':'Pause');
    label('miniDetail',conflict?'Place changed · Reload book':unsaved?'Position not saved':
      audio.ended&&part===selected.tracks.length-1?'Finished':
      selected.chapters[index].title+' · '+clock(t));
  }
  function display(id){
    dock.hidden=!['library','missing'].includes(id);
    $('mini').hidden=!selected;
    document.body.classList.toggle('docked',!dock.hidden);
    document.body.classList.toggle('withMini',!dock.hidden&&!!selected);
    if(id==='pairing'){
      jacket=null;scroll=0;onHome=true;hero=null;home.replaceChildren();
      backdrop.replaceChildren();$('miniArt').replaceChildren();label('miniTitle','');label('miniDetail','');
    }
    document.body.classList.toggle('atHome',onHome);
    home.hidden=!onHome;
    permissions(profile?.missing);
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
  return {screen:display,permissions,tab,update,expand,minimise,greetHome,recommendations};
})();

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
      filter&&!allowed?'Progress':'Library';
    for(const [id,b] of Object.entries(buttons)){
      if(id===active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    }
  }
  function browse(progress){
    if(screen==='missing'){filter=progress;library(null,null);return;}
    filter=progress;tab();list();window.scrollTo(0,0);
  }
  function update(t,index){
    if(!selected)return;
    if(jacket!==selected){
      jacket=selected;$('miniArt').replaceChildren(art(selected));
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
      jacket=null;scroll=0;
      $('miniArt').replaceChildren();label('miniTitle','');label('miniDetail','');
    }
    permissions(profile?.missing);
    tab(window.CompanionShelf?.current());
    if(selected)update(position(),chapterIndex(position()));
  }
  function minimise(){
    if(!selected||screen!=='playing')return;
    if(conflict)return leaveBook();
    show('library');greet();list();
    window.scrollTo(0,scroll);
    $('miniOpen').focus({preventScroll:true});
  }
  function expand(){
    if(!selected)return;
    if(conflict)return leaveBook();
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
  return {screen:display,permissions,tab,update,expand,minimise};
})();

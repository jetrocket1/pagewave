'use strict';
const $=id=>document.getElementById(id);
const host=window.chrome.webview;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cloudOutline='M6 19C.2 19-.6 11 5 9.6C6.7 2 17 2.6 18.5 10C24.5 10.3 24.5 19 18 19Z';
const icons={
  bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21q2 2 4 0',
  cloudOutline,cloudSaved:cloudOutline+'M9 12l2 2 4-4',cloudWarning:cloudOutline+'M12 8.5v3.5M12 15v.1',
  storage:'M3 13l3-9h12l3 9v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 13h18M6 16.5h.2M10 16.5h.2',
  listener:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
  pin:'M9 3h6v2l-1 1 1 6 3 2v2H6v-2l3-2 1-6-1-1zM12 16v6',
  home:'M3 10l9-7 9 7v11h-6v-7H9v7H3z',
  columns:'M3 4h18v16H3zM10 4v16',
  mountains:'M2 20 10 6l5 9 3-5 4 10H2zM7 11l3 2 3-2M20 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  mixer:'M5 3v10m0 5v3m7-18v3m0 5v10m7-18v9m0 5v4M3 13h4v5H3zM10 6h4v5h-4zM17 12h4v5h-4z',
  tv:'M3 4h18v13H3zM8 21h8M12 17v4',
  calendar:'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2',
  card:'M3 4h18v16H3zM7 13l2-4h2l-1 4v2H7zM14 13l2-4h2l-1 4v2h-3z',
  history:'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
  shuffle:'M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-4-4 4 4-4 4',
  settings:'M10.4 2.1H13.6L14.2 4.3L15.9 5L17.9 3.9L20.1 6.1L19 8.1L19.7 9.8L21.9 10.4V13.6L19.7 14.2L19 15.9L20.1 17.9L17.9 20.1L15.9 19L14.2 19.7L13.6 21.9H10.4L9.8 19.7L8.1 19L6.1 20.1L3.9 17.9L5 15.9L4.3 14.2L2.1 13.6V10.4L4.3 9.8L5 8.1L3.9 6.1L6.1 3.9L8.1 5L9.8 4.3ZM15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0',
  swap:'M4 8h15l-4-4M20 16H5l4 4',
  mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4M9 22h6',
  paint:'M12 3a9 9 0 0 0 0 18c3 0 3-2 2-3.5S14 14 16 14h2c5 0 4-11-6-11ZM7 12h.1M10 8h.1M15 8h.1',
  speed:'M4 19a10 10 0 1 1 16 0H4zM12 14l5-6M5 13h1M12 6v1M7 8l1 1M18 13h1',
  bookcase:'M3 3h18v18H3zM3 12h18M7 7v5M10 6v6M15 6l2 6M8 17h8M8 20h8',
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
  caret:'M5 15l7-7 7 7',
  undo:'M4 11h10a6 6 0 0 1 0 12H9M4 11l6-6M4 11l6 6',
  queue:'M3 5h17M3 11h10M3 17h7M16 14l6 4-6 4z',
  compact:'M2 4h20v16H2zM12 11h7v6h-7z',
  expand:'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',
  waves:'M2 7q3-3 6 0t6 0t7 0M2 12q3-3 6 0t6 0t7 0M2 17q3-3 6 0t6 0t7 0',
  stacks:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  findText:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  earlier:'M5 14l7-7 7 7',later:'M5 10l7 7 7-7',
  updates:'M21 4v6h-6M3 20v-6h6M21 10a9 9 0 0 0-16-4M3 14a9 9 0 0 0 16 4',
  bookmark:'M6 3H18V21L12 17 6 21Z',
  series:'M4 4H8V20H4ZM10 4H14V20H10ZM16 5L19 4 22 19 19 20Z',
  stats:'M3 20H21M6 16V10M12 16V4M18 16V7',
  palette:'M4 7H20M4 17H20M8 4V10M16 14V20',
  star:'M12 2l3 6.4 7 .9-5.1 5 1.3 7-6.2-3.4-6.2 3.4 1.3-7L2 9.3l7-.9Z',
  dnf:'M5 21V4h14l-3 5 3 5H5',
  cloud:'M6 18a4.5 4.5 0 0 1-.6-9A7 7 0 0 1 19 10a4 4 0 0 1-1 8Z',
  download:'M12 3V15M7 10L12 15 17 10M4 16V21H20V16',
  plus:'M5 12H19M12 5V19',
  library:'M4 4V20M8 4V20M12 7V20M16 4L20 20',
  phones:'M3 14V12a9 9 0 1 1 18 0v2M3 14q0-2 2-2h2v9H5q-2 0-2-2zM21 14q0-2-2-2h-2v9h2q2 0 2-2z',
  check:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  heart:'M12 21 3.7 12.5C-1.5 6.3 6 0 12 6.5 18 0 25.5 6.3 20.3 12.5Z',
  shelf:'M2 20H22M5 16V5H9V16ZM9 16V3H13V16ZM14 6l4-1 3 10-4 1Z',
  keyboard:'M4 5H20Q22 5 22 7V17Q22 19 20 19H4Q2 19 2 17V7Q2 5 4 5ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  more:'M4 12h.1M12 12h.1M20 12h.1',
  sort:'M6 4V20M2 16l4 4 4-4M12 5H22M12 10H19M12 15H16',
  grid:'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z',
  list:'M3 6h1M3 12h1M3 18h1M9 6h12M9 12h12M9 18h12',
  chapters:'M3 4q5-1 9 1 4-2 9-1v15q-5-1-9 1-4-2-9-1ZM12 5V20',
  folder:'M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2ZM2 10H22',
  file:'M14 2H5v20H19V7ZM14 2V7H19M8 14v2M11 11v8M14 13v4M17 14v2',
  play:'M7 4L20 12 7 20Z',pause:'M6 5h3v14H6ZM15 5h3v14H15Z',
  prev:'M6 5V19M19 5L9 12 19 19Z',next:'M18 5V19M5 5L15 12 5 19Z',
  back:'M5.3 6.5A9 9 0 1 1 3 13M5.3 2.2V6.5H9.6',
  forward:'M18.7 6.5A9 9 0 1 0 21 13M18.7 2.2V6.5H14.4',
  moon:'M21 13A9 9 0 1 1 11 3Q8 16 21 13Z',
  sound:'M3 9H7L12 5V19L7 15H3ZM16 9q3 3 0 6M19 6q6 6 0 12',
  mute:'M3 9H7L12 5V19L7 15H3ZM16 10l5 5M21 10l-5 5',
  close:'M6 6L18 18M18 6L6 18',edit:'M4 16L16 4Q18 2 20 4Q22 6 20 8L8 20L3 21ZM14 6L18 10',
  trash:'M3 6H21M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17'
};
function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(['play','pause','prev','next'].includes(name)?'currentColor':'none')+
    '" stroke="currentColor" stroke-width="'+(name==='more'?3.8:1.8)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/>'+
    (['back','forward'].includes(name)?'<text x="12" y="16.6" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor" stroke="none">15</text>':'')+'</svg>';
}
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
const filters=[
  ['all','All books','library',()=>true],['progress','In progress','phones',Library.inProgress],
  ['finished','Finished','check',b=>b.done],['dnf','Did not finish','dnf',b=>b.dnf],['fav','Favourites','heart',b=>b.fav]
];
let state={books:[],shelves:[],view:'grid',sort:'recent',rate:1,volume:.85,current:null,
  allSort:'series',trackingPaused:false,scanOnLaunch:true,skipOnLaunch:[],chapterTime:false,
  upNext:[],autoNext:true,bedBookmark:true,fadeSleep:true,soundLevel:.35,scene:'off',
  activity:{days:{},goals:{},completed:{}},theme:'paper',margin:32,turns:true,autoUpdates:true};
let page='all', scanning=false, importMode='auto', importShelf, focusBook;
let toastTimeout;
const dialog=$('dialog'), menu=$('menu');
const uid=()=>crypto.randomUUID();
const book=id=>state.books.find(b=>b.id===id);
const shelf=()=>state.shelves.find(s=>s.id===page);
const saved=()=>{if(household&&!switchingListener)host.postMessage('save:'+JSON.stringify(profileSnapshot()));};
function toast(message,ms=4000) {
  window.Edition?.notice(message);
  clearTimeout(toastTimeout);
  $('status').textContent=message;
  $('status').hidden=false;
  if(ms) toastTimeout=setTimeout(()=>$('status').hidden=true,ms);
}
function duration(t) {
  t=Math.round(t);
  if(t<60)return t+' sec';
  return (t>=3600?Math.floor(t/3600)+' hr ':'')+Math.floor(t/60)%60+' min';
}
const left=b=>b.dnf?'DNF · '+percent(b)+'%':b.done?'Finished':b.played?duration(b.duration-b.pos)+' left':duration(b.duration);
const percent=b=>b.done?100:Math.min(99,Math.floor(b.pos/b.duration*100));
function cover(b) {
  const palette=['pine','brick','ocean','plum','ochre','slate'];
  const theme=palette[Array.from(b.title).reduce((a,c)=>a+c.codePointAt(0),0)%palette.length];
  return '<div class="cover '+theme+'"><div class="cloth"><span>'+esc(b.title)+'</span><small>'+esc(b.author)+'</small></div>'+
    (b.customCover||b.cover?'<img alt="" loading="lazy" decoding="async" class="'+(b.customCover?'chosenArt':'originalArt')+'" src="'+esc(b.customCover||b.cover)+'">':'')+
    (Library.inProgress(b)?'<i class="ribbon"></i>':'')+'</div>';
}
document.addEventListener('error',e=>{if(e.target.matches?.('.cover img'))e.target.remove()},true);
function updateNarrators(books){
  const select=$('narratorFilter'),previous=select.value;
  const names=new Map();
  for(const b of books)for(const name of Library.narrators(b))names.set(name.toLowerCase(),name);
  select.innerHTML='<option value="">All narrators</option>'+[...names].sort((a,b)=>Library.compare(a[1],b[1]))
    .map(([key,name])=>'<option value="'+esc(key)+'">'+esc(name)+'</option>').join('')+
    '<option value=":missing:">No narrator listed</option>';
  select.value=names.has(previous)||previous===':missing:'?previous:'';
  return select.value;
}
function render() {
  Rooms.light();
  const books=state.books;
  renderSidebar(books);
  const custom=shelf(), filter=filters.find(f=>f[0]===page);
  updateLibraryTabs();
  $('heading').textContent=custom?custom.name:filter?.[1]||(page==='case'?'My bookcase':page==='series'?'Series':'Reading journey');
  if(!$('libraryPages').hidden)$('heading').textContent='My Library';
  $('heading').title=$('heading').textContent;
  $('manage').hidden=$('assign').hidden=!custom;
  $('assign').lastChild.textContent=custom?.rule?'Edit rules':'Edit shelf';
  $('caseActions').hidden=page!=='case';
  $('homeEdit').hidden=page!=='home';
  $('caseTools').hidden=true;
  $('add').hidden=page==='case'||page==='stats';
  $('tools').hidden=!books.length||page==='explore'||page==='series'||page==='stats'||page==='case'||page==='home';
  $('search').closest('label').hidden=page==='stats'||page==='case';
  $('search').placeholder=page==='series'?'Search series or books':page==='home'?'Search library':'Search this shelf';
  $('search').disabled=!books.length;
  const order=page==='all'?state.allSort:state.sort;
  $('sort').value=order;
  const stacked=page==='all'&&state.stackSeries;
  $('stackView').hidden=page!=='all';
  document.querySelectorAll('.switch button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.do===(stacked?'stacks':state.view)));
  const q=$('search').value.trim().toLowerCase();
  if(page==='discover')return Edition.discover();
  if(page==='case')return renderCase();
  if(page==='home')return renderHome();
  if(page==='stats')return showStatistics();
  if(page==='explore')return Explore.render(q);
  if(page==='series')return showSeries(q);
  renderBooks(custom,filter,order,stacked,q);
}
function renderBooks(custom,filter,order,stacked,q,typing=false){
  const books=state.books;
  const matches=bookFilters(books,typing);
  const results=books.filter(b=>(custom?onShelf(b,custom):filter[3](b))&&
    matches(b)&&
    (!q||[b.title,b.author,b.narrator,b.series].join(' ').toLowerCase().includes(q)));
  const orders={
    series:Library.seriesOrder,
    narrator:(a,b)=>Number(!a.narrator)-Number(!b.narrator)||Library.compare(a.narrator||'',b.narrator||'')||Library.seriesOrder(a,b),
    recent:(a,b)=>b.played-a.played,added:(a,b)=>b.added-a.added,duration:(a,b)=>b.duration-a.duration,
    rating:(a,b)=>(b.rating||0)-(a.rating||0),
    title:(a,b)=>Library.compare(a.title,b.title),author:(a,b)=>Library.compare(a.author,b.author)
  };
  const compare=Object.hasOwn(orders,order)?orders[order]:orders.recent;
  results.sort((a,b)=>compare(a,b)||b.added-a.added);
  $('count').textContent=results.length+(results.length===1?' book':' books');
  const section=$('collection');
  section.className=results.length?(stacked?'grid stacked':state.view):'empty';
  if(!results.length) {
    const [title,desc,action,text]= !$('filterTags').hidden ? ['No matching books','Try adjusting the filters or search.','clear','Clear filters']:
      q ? ['No matches','Try a different title or author.','clear','Clear search']:
      custom?.rule?['No matches yet','New books appear when they match your rules.','assign','Edit rules']:
      custom?['This shelf is empty','Choose books from your library or add new ones here.',books.length?'assign':'add',books.length?'Choose books':'Add books']:
      ({
        all:['Build your bookshelf','Drop audiobook files or a folder here to get started.'],
        progress:['Nothing in progress','Books you start listening to will appear here.','all','Browse all books'],
        finished:['No finished books yet','Books move here when you reach the end.','all','Browse all books'],
        dnf:['No books marked DNF','Mark a book as DNF in its details to find it here later.','all','Browse all books'],
        fav:['No favourites yet','Use the heart on a book to save it here.','all','Browse all books']
      })[page];
    section.innerHTML='<div class="welcome"><img src="shelf.svg" alt=""><h2>'+title+'</h2><p>'+desc+'</p><div class="row">'+
      (action?'<button class="primary" data-do="'+action+'">'+text+'</button>':
      '<button class="primary" data-do="files">'+icon('file')+'Choose files</button><button class="secondary" data-do="folder">'+icon('folder')+'Add folder</button>')+
      '</div>'+(!action?'<small>MP3, M4B, M4A, FLAC, WAV and more</small>':'')+'</div>';
    return;
  }
  function tile(b,count=1){
    const open=count>1?'data-ex="editions" data-key="'+esc(b.id)+'"':'data-do="details"';
    return '<article data-id="'+b.id+'">'+
    '<div class="jacket"><button class="open" '+open+' title="'+esc(b.title)+'" aria-label="Open '+esc(b.title)+'">'+cover(b)+(count>1?'<span class="ixBadge">'+count+' editions</span>':'')+'</button>'+
    '<button data-do="play" class="quick round" title="Play '+esc(b.title)+'">'+icon(isPlaying(b)?'pause':'play')+'</button></div>'+
    '<div class="meta"><button class="title" '+open+' title="'+esc(b.title)+'">'+esc(b.title)+'</button><div class="byline">'+
    (b.rating?'<button class="score '+(b.rating===6?'exceptional':'')+'" data-do="details" title="Your rating · '+b.rating+' stars">'+icon('star')+b.rating+'</button>':'')+
    '<span title="'+esc([b.series,b.author,b.narrator].filter(Boolean).join(' · '))+'">'+
    (b.series&&b.volume!=null?'Book '+esc(b.volume)+' · ':'')+esc(b.author||'Unknown author')+'</span></div></div>'+
    '<div class="progress"><span>'+left(b)+'</span><progress max="100" value="'+percent(b)+'" aria-label="Listening progress"></progress></div>'+
    '<button class="icon fav '+(b.fav?'liked':'')+'" data-do="fav" title="'+(b.fav?'Remove from favourites':'Add to favourites')+'">'+icon('heart')+'</button>'+
    '<button class="icon more" data-do="options" title="Book options">'+icon('more')+'</button></article>';
  }
  if(!stacked&&state.view==='spines'){renderSpines(results);return;}
  if(!stacked){
    // Narrowing a search can keep the visible covers, their decoded images and
    // keyboard targets. Widening, reordering or grouping uses a fresh render.
    if(typing&&!(page==='all'&&state.combineEditions)){
      const remove=[];
      let i=0;
      for(const row of section.children){
        if(row.dataset.id===results[i]?.id)i++;
        else remove.push(row);
      }
      if(i===results.length){
        for(const row of remove)row.remove();
        return;
      }
    }
    section.innerHTML=(page==='all'&&state.combineEditions?
      Insights.works(results).map(items=>tile(Explore.displayBook(items),items.length)):results.map(b=>tile(b))).join('');
    return;
  }
  const groups=Library.seriesStacks(results);
  section.innerHTML=groups.map((items,index)=>{
    if(items.length===1)return tile(items[0]);
    const count=items.length,name=esc(items[0].series),done=items.filter(b=>b.done).length;
    const jackets=Library.stackCovers(items,state.current),front=jackets[0];
    const label=esc((front.volume!=null?'Book '+front.volume+' · ':'')+front.title);
    return `<article class="bookStack">
      <div class="jacket"><button class="open" data-stack="${index}" aria-label="Open ${name}, ${count} books, ${label} on top">
        ${jackets.reverse().map(cover).join('')}<span>${icon('stacks')}${count}</span>
      </button></div>
      <div class="meta"><button class="title" data-stack="${index}" title="${name}">${name}</button>
        <span title="${label}">${label}</span></div>
      <div class="progress"><span>${done} finished</span><progress aria-label="Series progress" max="${count}" value="${done}"></progress></div>
    </article>`;
  }).join('');
  for(const el of section.querySelectorAll('[data-stack]'))el.onclick=()=>openStack(groups[+el.dataset.stack]);
}
function openStack(items){
  modal(items[0].series,'<div class="stackList">'+items.map(b=>`
    <div data-id="${esc(b.id)}">
      <button type="button" data-do="details">${cover(b)}<span class="meta">
        <small>${b.volume==null?'Unnumbered':'Book '+esc(b.volume)} · ${left(b)}</small>
        <strong>${esc(b.title)}</strong><span>${esc(b.author)}</span>
      </span></button>
      <button type="button" class="icon" data-do="play" title="${isPlaying(b)?'Pause':'Play'} ${esc(b.title)}">${icon(isPlaying(b)?'pause':'play')}</button>
    </div>`).join('')+'</div>');
  dialog.scrollTop=0;
}
function navigate(id) {
  if(id!=='series')MissingBooks.reset();
  if(id!=='case')caseMode='';
  page=id;
  if(shelf())state.shelvesClosed=false;
  if(id==='finished'||id==='dnf')state.historyOpen=true;
  clearBookFilters();
  $('search').value='';
  render();
  document.querySelector('aside [aria-current]')?.scrollIntoView({block:'nearest'});
  $('collection').scrollTop=0;
}
function popup(el,items) {
  if(menu.matches(':popover-open'))menu.hidePopover();
  (dialog.open?dialog:document.body).append(menu);
  menu.innerHTML=items.map(([act,label,symbol,id])=>'<button data-do="'+act+'" data-id="'+(id??'')+'">'+(symbol?icon(symbol):'')+esc(label)+'</button>').join('');
  menu.showPopover();
  const r=el.getBoundingClientRect();
  menu.style.left=Math.max(10,Math.min(innerWidth-menu.offsetWidth-12,r.right-menu.offsetWidth))+'px';
  menu.style.top=(r.bottom+menu.offsetHeight+12<innerHeight?r.bottom+6:Math.max(8,r.top-menu.offsetHeight-6))+'px';
  menu.querySelector('button')?.focus();
}
function dialogHeader(title){
  const back=dialog.dataset.settings?'<button class="icon settingsBack" type="button" title="Back to Settings" data-do="settingsHome">'+icon('left')+'</button>':'';
  return '<div class="dialoghead">'+back+'<h2>'+esc(title)+'</h2><button type="button" class="icon" title="Close" data-do="close">'+icon('close')+'</button></div>';
}
function modal(title,html,submit,fn) {
  dialog.innerHTML='<form>'+dialogHeader(title)+
    html+(submit?'<div class="actions"><button type="button" class="secondary" data-do="close">Cancel</button><button class="primary">'+submit+'</button></div>':'')+'</form>';
  if(!dialog.open)dialog.showModal();
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    if(fn&&fn(new FormData(e.target))!==false){dialog.close();saved();render();updatePlayer();}
  };
  dialog.querySelector('input:not([type=checkbox])')?.select();
}
function field(label,name,value,required=true) {
  return '<label class="field">'+label+'<input name="'+name+'" maxlength="180" value="'+esc(value)+'" '+(required?'required pattern=".*\\S.*"':'')+'></label>';
}
function shelfForm(s,b) {
  const automatic=s?.rule||(!b&&!s);
  const rules=automatic?(!s?'<label class="turnChoice"><input type="checkbox" id="autoShelf">Smart shelf · add matching books automatically</label>':'')+
    '<div id="shelfRules" '+(s?'':'hidden')+'>'+ruleFields(s?.rule)+'<small id="ruleCount"></small></div>':'';
  modal(s?.rule?'Edit smart shelf':s?'Rename shelf':'New shelf',field('Shelf name','name',s?.name)+rules,s?'Save':'Create shelf',data=>{
    const name=data.get('name').trim();
    if(state.shelves.some(x=>x!==s&&x.name.toLowerCase()===name.toLowerCase())){
      const input=dialog.querySelector('input');
      input.setCustomValidity('This shelf already exists.');
      input.reportValidity();
      input.oninput=()=>input.setCustomValidity('');
      return false;
    }
    const rule=automatic&&(s||$('autoShelf').checked)?ruleFrom(Object.fromEntries(data)):undefined;
    if(s)Object.assign(s,{name,rule});
    else{
      const id=uid();
      state.shelves.push({id,name,rule});
      if(b)b.shelves.push(id);
      navigate(id);
    }
  });
  if(automatic){
    const form=dialog.querySelector('form');
    form.oninput=()=>{
      $('shelfRules').hidden=!s&&!$('autoShelf').checked;
      const r=ruleFrom(Object.fromEntries(new FormData(form)));
      $('ruleCount').textContent=state.books.filter(b=>matchesRule(b,r)).length+' matching books';
      for(const el of $('shelfRules').querySelectorAll('input,select'))el.disabled=$('shelfRules').hidden;
    };
    form.oninput();
  }
}
function checklist(items) {
  return '<div class="checks">'+items.map(([id,label,on])=>'<label><input name="ids" type="checkbox" value="'+id+'" '+(on?'checked':'')+'>'+esc(label)+'</label>').join('')+'</div>';
}
function previewRating(button,value){
  const bar=button.closest('.ratingBar');
  for(const star of bar.querySelectorAll('.stars button')){
    const fill=Math.min(1,Math.max(0,value-Number(star.dataset.value)+1));
    star.querySelector('.starFill').style.clipPath='inset(0 '+(100-fill*100)+'% 0 0)';
  }
  bar.querySelector('output').textContent=(value||'–')+' / 6';
}
dialog.addEventListener('pointermove',e=>{
  const star=e.target.closest('.stars button');
  if(star)previewRating(star,starAt(star,e.clientX));
});
dialog.addEventListener('pointerout',e=>{
  const star=e.target.closest('.stars button');
  if(star&&!star.contains(e.relatedTarget))previewRating(star,book(star.closest('[data-id]').dataset.id)?.rating||0);
});
dialog.addEventListener('keydown',e=>{
  const star=e.target.closest('.stars button');
  if(!star||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  const value=book(star.closest('[data-id]').dataset.id)?.rating||0;
  const next=Math.max(0,Math.min(6,value+(e.key==='ArrowLeft'?-.25:.25)));
  star.dataset.keyboard=next;star.click();delete star.dataset.keyboard;
});
function ratingControls(b) {
  const rating=b.rating||0;
  return '<div class="ratingBar" data-id="'+b.id+'"><strong>Your rating</strong><div class="stars" role="group" aria-label="Your star rating">'+
    [1,2,3,4,5,6].map(n=>{
      const label=n===6?'6 stars · Exceptional':n+(n===1?' star':' stars');
      const fill=Math.min(1,Math.max(0,rating-n+1));
      const partial=fill>0&&fill<1;
      const overlay='<span class="starFill" style="clip-path:inset(0 '+(100-fill*100)+'% 0 0)">'+icon('star')+'</span>';
      return '<button type="button" data-do="rateBook" data-value="'+n+'" class="'+(fill===1?'filled':partial?'partial':'')+'" aria-label="'+label+'" aria-pressed="'+(n===rating)+'">'+icon('star')+overlay+'</button>';
    }).join('')+'</div><output aria-label="Rating out of six">'+(rating||'–')+' / 6</output>'+
    '<button type="button" data-do="rateBook" class="clearRating" data-value="0" '+(rating?'':'disabled')+'>Clear</button>'+
    '<button type="button" class="dnf" data-do="dnf" aria-pressed="'+!!b.dnf+'" title="'+(b.dnf?'Remove DNF':'Did not finish')+'">'+icon('dnf')+(b.dnf?'Undo DNF':'DNF')+'</button>'+SharedRatings.choices(b)+'</div>';
}
function details(b) {
  focusBook=b;
  dialog.scrollTop=0;
  const chapters=Library.chapters(b);
  const active=chapters.findLastIndex(c=>c.at<=b.pos);
  modal('Book details','<div class="detail" data-id="'+b.id+'"><div>'+cover(b)+
    ((b.customCover||b.cover)?'<img alt="" class="edHaze" src="'+esc(b.customCover||b.cover)+'">':'')+
    '<button class="findCover" type="button" data-do="findCover">'+icon('search')+(b.customCover?'Change cover':'Find cover')+'</button></div>'+
    '<div><h3>'+esc(b.title)+'</h3><p>'+esc(b.author||'Unknown author')+'</p>'+
    (b.narrator?'<p class="narrator">Narrated by '+esc(b.narrator)+'</p>':'')+
    (b.series?'<button type="button" data-do="edit" class="seriesTag" title="Edit series">'+esc(b.series)+(b.volume!=null?' · Book '+esc(b.volume):'')+'</button>':'')+
    '<small>'+duration(b.duration)+' · '+percent(b)+'% complete</small>'+
    '<div class="row"><button type="button" class="primary" data-do="play">'+icon(isPlaying(b)?'pause':'play')+(isPlaying(b)?'Pause':b.done?'Play again':b.pos?'Resume':'Play')+'</button>'+
    '<button type="button" class="icon" title="Organise on shelves" data-do="organise">'+icon('shelf')+'</button><button type="button" class="icon" data-do="options" title="Book options">'+icon('more')+'</button></div></div></div>'+
    ratingControls(b)+bookTools(b)+Edition.details(b)+
    '<div class="ixTools"><button type="button" class="secondary" data-ex="editions" data-key="'+esc(b.id)+'">Editions</button>'+
    '<button type="button" class="secondary" data-ex="notes" data-key="'+esc(b.id)+'">Themes &amp; edition</button></div>'+
    '<div class="chapterLabels"><h4>Chapters</h4><small>Start</small><small>Length</small></div><div class="chapters">'+
    chapters.map((c,i)=>'<button type="button" data-do="chapter" data-id="'+i+'" class="'+(i===active?'active':'')+'">'+
      '<small>'+(i+1)+'</small><span title="'+esc(c.title)+'">'+esc(c.title)+'</span>'+
      '<small aria-label="Starts at '+clock(c.at)+'">'+clock(c.at)+'</small>'+
      '<small aria-label="Length '+clock(c.seconds)+'">'+clock(c.seconds)+'</small></button>').join('')+'</div>');
  const list=dialog.querySelector('.chapters'), row=list.querySelector('.active');
  if(row)list.scrollTop=row.offsetTop-list.offsetTop;
  dialog.scrollTop=0;
}

function setScanning(active){
  scanning=active;
  $('scan').disabled=active;
  $('scan').ariaLabel=$('scan').title=active?'Scanning…':'Scan for books';
  for(const button of dialog.querySelectorAll('#folderList button')){
    button.disabled=active||(button.dataset.do==='scan'&&!dialog.querySelector('.scanRoot'));
  }
}
async function folderSettings(forget){
  try{
    const folders=forget?await call('forgetFolder',{folder:forget}):await call('libraryFolders');
    modal('Library folders','<div id="folderList">'+
      '<label class="launchScan"><input type="checkbox" id="scanOnLaunch" '+(state.scanOnLaunch?'checked':'')+'>Scan for new books when Pagewave opens</label>'+
      '<p>Scans check the folders below and their subfolders for new audio files.</p>'+
      folders.map((path,i)=>'<div class="scanRoot"><span>'+esc(path)+'</span><button type="button" data-forget="'+i+'">Forget</button></div>').join('')+
      '<small>'+(folders.length?'Forgetting a folder keeps its books and files.':'Add a folder to remember it for future scans.')+'</small>'+
      '<div class="actions"><button type="button" data-do="folder" class="secondary">Add folder</button>'+
      '<button type="button" data-do="scan" class="primary">Scan now</button></div></div>');
    setScanning(scanning);
    $('scanOnLaunch').onchange=e=>{state.scanOnLaunch=e.target.checked;saved();};
    $('folderList').onclick=e=>{if(e.target.hasAttribute('data-forget'))folderSettings(folders[e.target.dataset.forget]);};
  }catch(err){toast(err.message);}
}
async function scanFolders(action){
  if(!ownerActive())return;
  if(state.absSync?.only)return action==='startup'?undefined:AbsShelf.refresh(true);
  if(scanning)return toast('A scan is already in progress.');
  const startup=action==='startup',add=action==='folder';
  setScanning(true);
  const target=add&&!dialog.open?shelf()?.id:null;
  try{
    let folder='';
    if(add||!(await call('libraryFolders')).length){
      if(startup){setScanning(false);return;}
      folder=await call('addFolder');
      if(!folder){setScanning(false);return;}
    }
    if(!startup&&$('folderList')&&dialog.open)dialog.close();
    importShelf=target;
    const known=state.books.flatMap(b=>b.tracks.map(t=>t.src).concat(b.absOriginals||[])).filter(src=>src.startsWith('file:'));
    if(startup)known.push(...state.skipOnLaunch);
    await call('scanFolders',{folder,known,mode:action});
  }catch(err){setScanning(false);toast(err.message,7000);}
}
function collect(files) {
  if(!ownerActive())return;
  if(state.absSync?.only)return toast('Show all sources in Connections before importing local books.');
  if(scanning||!files.length)return;
  setScanning(true);
  importShelf=shelf()?.id;
  try {host.postMessageWithAdditionalObjects('import:'+importMode,Array.from(files));}
  catch(err){setScanning(false);toast('Could not open files. Try choosing fewer files at once.');}
}
function imported({tracks,failed},mode) {
  setScanning(false);
  const known=new Set(state.books.flatMap(b=>b.tracks.map(t=>t.src.toLowerCase())));
  const fresh=tracks.filter(t=>!known.has(t.src.toLowerCase()));
  const books=Library.group(fresh,mode);
  const target=state.shelves.find(s=>s.id===importShelf);
  books.forEach(b=>{b.id=uid();b.added=Date.now();if(target&&!target.rule)b.shelves.push(target.id);});
  state.books=books.concat(state.books);
  if(books.length){
    if(state.skipOnLaunch.length){
      const restored=new Set(fresh.map(t=>t.src.toLowerCase()));
      state.skipOnLaunch=state.skipOnLaunch.filter(src=>!restored.has(src.toLowerCase()));
    }
    saved();
    if(mode==='startup'||(mode==='rescan'&&(reading||mini||dialog.open)))render();
    else navigate(target?.id||'all');
  }
  const notes=[];
  if(books.length) notes.push('Added '+books.length+(books.length===1?' book':' books'));
  if(tracks.length>fresh.length)notes.push((tracks.length-fresh.length)+' files already in library');
  if(failed.length)notes.push('Could not read '+failed.slice(0,3).join(', ')+(failed.length>3?' and '+(failed.length-3)+' more':''));
  if(mode==='startup'&&!notes.length)return;
  toast(notes.join(' · ')||(mode==='rescan'?'No new audiobooks found.':'No supported audio files found.'),6000);
}
$('files').onchange=()=>{collect($('files').files);$('files').value='';};
window.ondragover=e=>{e.preventDefault();if(!dialog.open&&!scanning)$('drop').hidden=false;};
window.ondragleave=e=>{if(!e.relatedTarget)$('drop').hidden=true;};
window.ondrop=e=>{
  e.preventDefault();
  $('drop').hidden=true;
  if(!dialog.open){importMode='auto';collect(e.dataTransfer.files);}
};
$('search').oninput=()=>{
  const section=$('collection');
  if(section.matches('.grid:not(.stacked),.list')){
    const order=page==='all'?state.allSort:state.sort;
    return renderBooks(shelf(),filters.find(f=>f[0]===page),order,false,$('search').value.trim().toLowerCase(),true);
  }
  if(page==='home')page='all';
  render();
};
$('sort').onchange=e=>{state[page==='all'?'allSort':'sort']=e.target.value;saved();render();};
// Dragging from an input to the backdrop can generate a click targeted at
// the dialog (the common ancestor). Only dismiss a genuine backdrop click.
function dismissOnBackdrop(panel){
  let start;
  function outside(e){
    if(e.target!==panel)return false;
    const r=panel.getBoundingClientRect();
    return e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom;
  }
  panel.addEventListener('pointerdown',e=>{
    start=e.isPrimary&&e.button===0&&outside(e)?[e.clientX,e.clientY]:null;
  },true);
  panel.addEventListener('pointercancel',()=>{start=null;});
  panel.addEventListener('close',()=>{start=null;});
  panel.addEventListener('click',e=>{
    const down=start;
    start=null;
    if(down&&outside(e)&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<=8)panel.close();
  });
}
dismissOnBackdrop(dialog);
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-do]');
  if(!el)return;
  const action=el.dataset.do, id=el.closest('[data-id]')?.dataset.id,b=book(id),s=shelf();
  if(!allowedAction(action))return toast('Only the library owner can do that.');
  if(menu.contains(el))menu.hidePopover();
  if(state.absSync?.only&&['add','files','combine','separate'].includes(action))return connections();
  if($('settingsPanel').open&&$('settingsPanel').contains(el)){
    dialog.dataset.settings=action;
    $('settingsPanel').close();
  }
  switch(action){
    case 'settingsHome':{
      const previous=dialog.dataset.settings;
      delete dialog.dataset.settings;
      dialog.close();
      applyLook();
      return showSettings(previous);
    }
    case 'casePrefs':return casePreferences();
    case 'homePrefs':return homePreferences();
    case 'navigation':return navigationPreferences();
    case 'profiles':return chooseListener();
    case 'playbackPrefs':return playbackPreferences();
    case 'studio':return narratorStudio();
    case 'annualGoals':return editGoals(new Date().getFullYear());
    case 'nav':
      navigate(id);
      document.querySelector(el.closest('#libraryPages')?'#libraryPages [aria-current]':'aside [aria-current]')?.focus({preventScroll:true});
      return;
    case 'updates':return showUpdates();
    case 'customise':return customise();
    case 'sidebar':return editSidebar();
    case 'sharePanel':return showConnect();
    case 'all':return navigate('all');
    case 'clear':return navigate(page);
    case 'add':return popup(el,[['files','Choose files','file'],['folder','Add folder','folder'],['combine','Combine files as one book','chapters'],['separate','One book per file','library'],['connections','Browse connections','cloud']]);
    case 'folders':return folderSettings();
    case 'libraryTools':return libraryTools();
    case 'relink':return relinkFolder(b);
    case 'downloads':return downloadsManager();
    case 'storage':return storageSettings();
    case 'scan':case 'folder':return scanFolders(action);
    case 'files':case 'combine':case 'separate':
      if(scanning)return;
      importMode=action;
      return $('files').click();
    case 'stacks':state.stackSeries=!state.stackSeries;break;
    case 'grid':case 'list':case 'spines':if(page==='all')state.stackSeries=false;state.view=action;break;
    case 'new':return shelfForm(null,b);
    case 'mystery':return mysteryBook();
    case 'manage':return popup(el,[['rename','Rename shelf','edit'],['delete','Delete shelf','trash']]);
    case 'rename':return shelfForm(s);
    case 'delete':return modal('Delete shelf?','<p>“'+esc(s.name)+'” will be removed. Its books will stay in your library.</p>','Delete shelf',()=>{
      state.shelves=state.shelves.filter(x=>x!==s);
      state.books.forEach(x=>x.shelves=x.shelves.filter(v=>v!==page));navigate('all');
    });
    case 'assign':if(s.rule)return shelfForm(s);
      return modal('Edit '+s.name,checklist(state.books.map(x=>[x.id,x.title,x.shelves.includes(page)])),'Save',data=>{
      const ids=new Set(data.getAll('ids'));
      for(const x of state.books){x.shelves=x.shelves.filter(v=>v!==page);if(ids.has(x.id))x.shelves.push(page);}
    });
    case 'details':return details(b);
    case 'current':return mini?toggleMini():details(book(state.current));
    case 'chapter':dialog.close();return jumpTo(focusBook,Library.chapters(focusBook)[Number(id)].at);
    case 'findCover':return findCover(b);
    case 'options':return popup(el,[
      [onCase(id)?'caseUnpin':'casePin',onCase(id)?'Take off bookcase':'Display on bookcase','bookcase',id],
      isPlaying(b)?['upNext','Play queue','queue']:[state.upNext.includes(id)?'unqueue':'enqueue',state.upNext.includes(id)?'Remove from queue':'Add to queue','queue',id],
      [b.reader?'read':'attach',b.reader?'Read & listen':'Attach EPUB','chapters',id],
      ...(b.absEpub&&!b.reader&&ownerActive()?[['serverEpub','Read from Audiobookshelf','chapters',id]]:[]),
      ...(b.reader?[['attach','Replace EPUB','file',id]]:[]),
      ...(b.remote&&!b.offline?[['offline','Download for offline use','download',id]]:[]),
      ...(!b.remote?[['relink','Relink moved files','folder',id]]:b.offline?[['downloads','Manage downloads','download',id]]:[]),
      ['organise','Manage shelves','shelf',id],['edit','Edit book','edit',id],
      ...(b.done?[['finishDate','Edit finish date','edit',id]]:[]),
      ['findCover',b.customCover?'Change cover':'Find cover','search',id],
      ['fav',b.fav?'Remove from favourites':'Add to favourites','heart',id],
      ['dnf',b.dnf?'Undo DNF':'Mark as DNF','dnf',id],
      ['done',b.done?'Mark as unplayed':'Mark as finished','check',id],
      ...(Library.inProgress(b)?[['hideProgress','Remove from In progress','close',id]]:[]),
      ...(page==='progress'||b.absId&&state.absSync?[]:[['remove','Remove from library','trash',id]])]);
    case 'hideProgress':
      if(b===current()){audio.pause();remember();clearSleep();}
      b.progressHidden=true;
      toast('Removed from In progress. Play again to return at your saved position.');
      break;
    case 'organise':return modal('Manage shelves',checklist(state.shelves.filter(x=>!x.rule).map(x=>[x.id,x.name,b.shelves.includes(x.id)]))+
      '<button type="button" class="new" data-do="new" data-id="'+id+'">'+icon('plus')+'New shelf</button>','Save',data=>b.shelves=data.getAll('ids'));
    case 'finishDate':
      if(b?.done)return modal('Edit finish date',finishField(b),'Save',data=>saveFinishField(b,data));
      return;
    case 'edit':return modal('Edit book',field('Title','title',b.title)+field('Author','author',b.author,false)+
      field('Genre','genre',b.genre,false)+
      field('Narrated by <small>(separate names with commas)</small>','narrator',b.narrator,false)+
      '<div class="seriesFields">'+field('Series','series',b.series,false)+'<label class="field">Book number<input type="number" name="volume" min="0" step="any" value="'+esc(b.volume)+'"></label></div>'+finishField(b),'Save',data=>{
      if(!saveFinishField(b,data))return false;
      b.title=data.get('title').trim();b.author=data.get('author').trim();
      b.genre=data.get('genre').trim();b.narrator=data.get('narrator').trim();b.narratorEdited=true;
      b.series=data.get('series').trim();
      b.volume=b.series&&data.get('volume')!==''?Number(data.get('volume')):null;
      b.seriesEdited=true;
    });
    case 'remove':
      if(b.absId&&state.absSync)return toast('This book is synced from Audiobookshelf. Use Downloads to remove just the offline copy.');
      return modal('Remove book?','<p>“'+esc(b.title)+'” and its listening progress will be removed from Pagewave. The audio files will stay on your PC.</p>','Remove',()=>{
      if(b.id===state.current)stopPlayer();
      dequeue(b.id);
      removeCaseBook(b.id);
      // Manual scans can restore a removed file. Opening the app should not.
      if(!b.remote)state.skipOnLaunch.push(...b.tracks.map(t=>t.src));
      state.books=state.books.filter(x=>x!==b);
    });
    case 'fav':b.fav=!b.fav;break;
    case 'localStars':case 'piStars':return SharedRatings.choose(b,action==='localStars');
    case 'rateBook':case 'dnf':{
      if(action==='rateBook'){
        const value=e.detail&&el.closest('.stars')?starAt(el,e.clientX):Number(el.dataset.keyboard??el.dataset.value);
        if(!Library.validRating(value))return;
        b.rating=value;SharedRatings.sync();
      }
      else{
        if(!b.dnf&&current()===b){remember();audio.pause();}
        b.dnf=!b.dnf;SharedJournal.change(b,'dnf',b.dnf);
        if(!state.trackingPaused)(state.activity.decisions??=[]).push({book:b.id,date:Library.dayKey(new Date()),dnf:b.dnf});
        b.done=!b.dnf&&b.pos>=b.duration;
        if(b.dnf){undoCompletion(b);dequeue(b.id);}
        else if(b.done)completeBook(b);
      }
      saved();render();updatePlayer();
      if(dialog.open){
        if(action==='dnf')details(b);
        else dialog.querySelector('.ratingBar').outerHTML=ratingControls(b);
        const selector=action==='dnf'?'.dnf':'[data-value="'+(Math.ceil(b.rating)||1)+'"]';
        dialog.querySelector('.ratingBar '+selector)?.focus({preventScroll:true});
      }
      return;
    }
    case 'done':
      if(b.id===state.current)stopPlayer();
      if(b.dnf)SharedJournal.change(b,'dnf',false);
      b.dnf=false;b.done=!b.done;b.pos=b.done?b.duration:0;b.played=b.done?Date.now():0;
      if(b.done){completeBook(b);dequeue(b.id);}else undoCompletion(b);
      AbsShelf.schedule();
      break;
    case 'close':return dialog.close();
    case 'help':return modal('Keyboard shortcuts','<dl>'+[['Find anything','Ctrl + K'],['Settings','Ctrl + ,'],['Undo seek','Ctrl + Z'],['Play or pause','Space'],['Slower / faster (0.05×)','[ / ]'],['Full screen','F11'],['Mini player','Ctrl + Shift + M'],['Save bookmark','Ctrl + B'],['Reading desk','Ctrl + Shift + B'],['Turn EPUB pages','PgUp / PgDn'],['Turn pages in Pages mode','← / →'],['Chapters and bookmarks','Ctrl + J'],['Skip back / forward','Ctrl + ← / →'],['Previous or next chapter','Shift + ← / →'],['Sync selected word','Ctrl + Shift + S'],['Search shelf or EPUB','Ctrl + F'],['Find earlier mentions of selected text','Ctrl + Shift + F'],['Add files','Ctrl + O'],['Close panel','Esc']].map(([label,key])=>'<dt>'+label+'</dt><dd>'+key+'</dd>').join('')+'</dl>');
    case 'play':
      dialog.close();
      if(reading&&reading.b!==b)leaveReader();
      return isPlaying(b)?audio.pause():start(b);
    default:
      if(action.startsWith('case'))return caseAction(action,el,b);
      if(listenAction(action,el,b)||readerAction(action,el,b)||connectionAction(action,el,b)||featureAction(action,el,b))return;
      return playerAction(action);
  }
  if(dialog.open)dialog.close();
  saved();render();updatePlayer();
});
host.addEventListener('message',({data})=>{
  if(data.type==='load'){
    if(!loadHousehold(data))return;
    state.look=normaliseLook(state.look);
    state.activity.earlier??=state.books.filter(b=>(b.done||b.finishedBeforeTracking)&&!Object.keys(state.activity.completed[b.id]||{}).length).map(b=>b.id);
    applyLook();
    state.books.forEach(Library.detectSeries);
    state.startView??=state.books.length?'all':'home';
    state.navPreset??=state.sidebar?'original':'balanced';
    if(state.bookcase?.home)page='case';
    else if(state.startView==='home'&&!state.sidebar?.hidden?.includes('home'))page='home';
    render();setupPlayer();startUpdates(data.updates);
    if(data.background&&ownerActive())resumeSharing();
    if(ownerActive()&&state.absSync){AbsShelf.boot();MissingBooks.watch();}
    if(ownerActive())state.books.forEach(AbsShelf.importedCover);
    if(state.scanOnLaunch)scanFolders('startup');
  } else if(data.type==='scanning'){
    setScanning(true);
    toast(data.total?'Reading audio · '+(data.done+1)+' of '+data.total:'Looking for audiobooks…',0);
  } else if(data.type==='import')imported(data.result,data.mode);
  else if(data.type==='error'){setScanning(false);toast(data.message,9000);}
});

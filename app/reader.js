'use strict';
const calls=new Map();
function call(op,data={},file) {
  return new Promise((resolve,reject)=>{
    const id=uid(),msg='call:'+JSON.stringify({...data,op,id});
    calls.set(id,{resolve,reject});
    try{
      if(file)host.postMessageWithAdditionalObjects(msg,[file]);
      else host.postMessage(msg);
    }catch(error){calls.delete(id);reject(error);}
  });
}
host.addEventListener('message',({data:m})=>{
  if(m.type==='sourceError')toast(m.message,6500);
  if(m.type==='downloadProgress')toast('Downloading · '+(m.total?Math.floor(100*m.loaded/m.total)+'%':Math.round(m.loaded/1048576)+' MB'),0);
  if(m.type!=='reply'||!calls.has(m.id))return;
  const task=calls.get(m.id);
  calls.delete(m.id);
  if(m.error)task.reject(new Error(m.error));
  else task.resolve(m.result);
});
function bookTools(b) {
  return '<div class="bookTools" data-id="'+b.id+'"><button class="secondary" type="button" data-do="'+(b.reader?'read':'attach')+'">'+
    icon('chapters')+(b.reader?'Read & listen':'Attach EPUB')+'</button>'+
    (b.absEpub&&!b.reader&&ownerActive()?'<button type="button" class="secondary" data-do="serverEpub">Read from Audiobookshelf</button>':'')+
    (b.remote&&!b.friendBook?(b.offline?'<small>Available offline</small>':'<button type="button" class="secondary" data-do="offline">'+icon('download')+'Download</button>'):'')+
    (!b.done?'<button type="button" class="secondary" data-do="plan">'+icon('calendar')+(b.plan?'My plan':'Plan')+'</button>':'')+
    '<button type="button" data-do="marks" class="secondary">'+icon('bookmark')+'Bookmarks ('+(b.bookmarks?.length||0)+')</button></div>';
}
let reading=null,attachTo=null,readSave;
const pages=$('pages'),prose=$('prose'),leaf=$('leaf');
const paged=()=>state.readingMode!=='scroll';
$('epub').onchange=async()=>{
  const b=attachTo,file=$('epub').files[0];
  $('epub').value='';
  if(!file||!b)return;
  dialog.close();
  toast('Preparing your EPUB…',0);
  try{
    const epub=await call('attach',{},file);
    if(!book(b.id))return;
    b.reader={epub,section:0,offset:0,follow:false};
    saved();
    await openReader(b);
    toast('EPUB attached. Press Play to listen or turn on Follow audio.');
  }catch(err){toast(err.message,9000);}
};
function rememberReading(){
  if(!reading||paged()||mini)return;
  const r=reading.b.reader;
  r.offset=pages.scrollTop/Math.max(1,pages.scrollHeight-pages.clientHeight);
  if(!r.follow)r.word=firstWord(word=>wordRect(word).bottom>pages.getBoundingClientRect().top);
}
function leaveReader(){
  if(!reading)return;
  CSS.highlights.delete('narration');
  nameFinder.hidden=true;
  rememberReading();
  AbsShelf.saveText(reading);
  reading=null;
  paintPins();
  CSS.highlights.delete('found');
  delete document.body.dataset.paper;
  applyLook();
  $('reader').hidden=true;
  prose.replaceChildren();
  saved();render();
}
async function readDocument(epub){
  const sections=JSON.parse(await call('read',{epub}));
  let words=0,chars=0;
  sections.forEach(s=>{
    s.start=words;
    for(const p of s.blocks){
      p.at=words;p.charAt=chars;
      chars+=p.text.length+1;
      words+=Math.max(1,p.text.split(/\s+/).length);
    }
    s.end=words;chars--;
  });
  return {sections,words,chars};
}
async function openReader(b){
  const original=b.reader;
  const doc=await readDocument(original.epub);
  await AbsShelf.resumeText(b,doc);
  if(book(b.id)!==b||original!==b.reader)return;
  if(b.reader.points&&!Timing.valid(b.reader.points,b.duration,doc.words))delete b.reader.points;
  dialog.close();
  if(current()!==b){
    clearSleep();remember();endSession();resetAudio();state.current=b.id;queue=Library.chapters(b);loadBookRate(b);
  }
  reading={b,...doc,active:null,page:0,count:1};
  setExpanded(false);
  const {sections}=doc;
  $('sectionSelect').innerHTML=sections.map((s,i)=>'<option value="'+i+'">'+(i+1)+' · '+esc(s.title)+'</option>').join('');
  $('reader').hidden=false;
  applyAppearance();
  $('player').hidden=false;
  $('readingMode').value=paged()?'pages':'scroll';
  $('reader').style.setProperty('--size',(state.fontSize||21)+'px');
  showSection(b.reader.section,b.reader.word,b.reader.offset);
  reading.savedWord=b.reader.word;
  updatePlayer();followPosition(b);saved();
  pages.focus({preventScroll:true});
}
function showSection(i,anchor,offset=0){
  CSS.highlights.delete('narration');
  CSS.highlights.delete('found');
  const {sections,b}=reading;
  if(!sections[i])return;
  b.reader.section=i;
  reading.active=null;
  $('sectionSelect').value=i;
  const s=sections[i];
  prose.innerHTML='<div class="runningTitle">'+esc(b.title)+'</div>'+s.blocks.map(p=>{
    const tag=p.heading?'h2':'p';
    return '<'+tag+'>'+esc(p.text)+'</'+tag+'>';
  }).join('');
  // Convert positions saved by the original scrolling reader before paginating.
  if(anchor==null && offset>0 && paged()){
    pages.classList.remove('paged');
    pages.scrollTop=offset*Math.max(0,pages.scrollHeight-pages.clientHeight);
    anchor=firstWord(w=>wordRect(w).bottom>pages.getBoundingClientRect().top);
  }
  reflow(anchor??s.start,anchor==null?offset:undefined);
  $('follow').setAttribute('aria-pressed',b.reader.follow);
}
function currentSection(){return reading.sections[reading.b.reader.section];}
function blockAt(word){
  const blocks=currentSection().blocks;
  let low=0,high=blocks.length;
  while(high-low>1){
    const mid=Math.floor((low+high)/2);
    if(blocks[mid].at<=word)low=mid;
    else high=mid;
  }
  return low;
}
// Measure one word at a time. A paragraph can run across several columns.
function wordRange(word){
  const index=blockAt(word);
  const p=currentSection().blocks[index];
  p.starts??=Array.from(p.text.matchAll(/\S+/g),m=>m.index);
  const start=p.starts[Math.floor(word)-p.at]??0;
  const node=prose.children[index+1].firstChild;
  const range=document.createRange();
  range.setStart(node,start);
  range.setEnd(node,p.starts[Math.floor(word)-p.at+1]??node.length);
  return range;
}
function wordRect(word){
  const range=wordRange(word);
  return range.getClientRects()[0]||range.getBoundingClientRect();
}
function firstWord(condition){
  const section=currentSection();
  let low=section.start,high=section.end-1;
  while(low<high){
    const mid=Math.floor((low+high)/2);
    if(condition(mid))high=mid;
    else low=mid+1;
  }
  return low;
}
function pageOf(word){
  const x=wordRect(word).left-prose.getBoundingClientRect().left;
  return Math.max(0,Math.min(reading.count-1,Math.floor((x+1)/reading.stride)));
}
function displayPage(number,word){
  nameFinder.hidden=true;
  const r=reading.b.reader;
  reading.page=number;
  r.word=word??firstWord(w=>pageOf(w)>=number);
  leaf.scrollLeft=paged()?number*reading.stride:0;
  const position='Section '+(r.section+1)+' of '+reading.sections.length;
  $('pageNumber').textContent=paged()?position+'  ·  Page '+(number+1)+' of '+reading.count:position;
  document.querySelector('[data-do=pageBack]').disabled=r.section===0&&number===0;
  document.querySelector('[data-do=pageNext]').disabled=r.section===reading.sections.length-1&&number===reading.count-1;
}
function reflow(anchor,offset){
  if(!reading||!leaf.clientWidth)return;
  const section=currentSection();
  const word=Math.max(section.start,Math.min(section.end-1,Math.floor(anchor)));
  pages.classList.toggle('paged',paged());
  leaf.scrollLeft=0;
  if(paged()){
    pages.scrollTop=0;
    const gap=parseFloat(getComputedStyle(prose).columnGap);
    reading.stride=leaf.clientWidth+gap;
    reading.count=Math.max(1,Math.round((leaf.scrollWidth+gap)/reading.stride));
    displayPage(pageOf(word),word);
  }else{
    reading.count=1;
    displayPage(0,word);
    pages.scrollTop=offset!=null?offset*Math.max(0,pages.scrollHeight-pages.clientHeight):
      pages.scrollTop+wordRect(word).top-pages.getBoundingClientRect().top-16;
  }
}
function turnPage(step){
  const {page,count,sections,b}=reading;
  const next=page+step,section=b.reader.section+step;
  if(next>=0&&next<count){
    manual();
    displayPage(next);
  }else if(sections[section]){
    manual();
    showSection(section,step<0&&paged()?sections[section].end-1:undefined);
  }else return;
  animateTurn(step);
  rememberReading();AbsShelf.saveText(reading);saved();
}
new ResizeObserver(()=>{
  if(reading&&!mini&&!resizing&&paged())reflow(reading.b.reader.word);
}).observe(pages);
$('readingMode').onchange=e=>{
  rememberReading();
  state.readingMode=e.target.value;
  reflow(reading.b.reader.word);
  followPosition(reading.b);saved();
};
function toggleFollow(on){
  if(!reading)return;
  CSS.highlights.delete('narration');
  const {b}=reading;
  b.reader.follow=on;
  $('follow').setAttribute('aria-pressed',on);
  reading.active?.classList.remove('spoken');
  reading.active=null;
  if(on){
    followPosition(b);
    toast(b.reader.points?.length?'Following saved timing. Words between points are estimated.':paged()?'Pages turn with estimated narration timing. Turn a page to read independently.':'Estimated from audio timing. Scroll to read independently.');
  }
  saved();
}
function passageAt(b,{sections,words},position,chapters){
  if(b.reader.points?.length>1){
    const value=Timing.interpolate(b.reader.points,'at',position,'word',words,b.duration);
    const word=Math.max(0,Math.min(words-1,Math.floor(value+1e-7)));
    return {word,section:Math.max(0,sections.findLastIndex(s=>s.start<=word))};
  }
  position=Math.max(0,Math.min(b.duration,position+(b.reader.correction||0)));
  const n=chapters.findLastIndex(c=>c.at<=position);
  let word=position/Math.max(.01,b.duration)*words;
  const aligned=n+(b.reader.shift||0);
  if(n>=0 && sections[aligned] && (sections.length===chapters.length||Number.isInteger(b.reader.shift))){
    const s=sections[aligned], end=chapters[n+1]?.at??b.duration;
    word=s.start+(s.end-s.start)*(position-chapters[n].at)/Math.max(.01,end-chapters[n].at);
  }
  const i=Math.max(0,sections.findLastIndex(s=>s.start<=word));
  word=Math.min(sections[i].end-1,Math.max(sections[i].start,Math.floor(word+1e-7)));
  return {section:i,word};
}
function followPosition(b){
  if(!reading||mini||reading.b!==b||!b.reader?.follow)return;
  const {section:i,word}=passageAt(b,reading,b.pos,queue);
  const previous=b.reader.section,previousPage=reading.page;
  if(i!==previous)showSection(i);
  const index=blockAt(word);
  const node=prose.children[index+1];
  if(b.reader.highlightWords!==false&&(reading.highlightedWord!==word||!CSS.highlights.has('narration'))){
    CSS.highlights.set('narration',new Highlight(wordRange(word)));
    reading.highlightedWord=word;
  }
  if(node&&node!==reading.active){
    reading.active?.classList.remove('spoken');
    node.classList.add('spoken');
    reading.active=node;
    if(!paged())node.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  if(!paged())b.reader.word=word;
  else if(b.reader.word!==word){
    const next=pageOf(word);
    if(next!==reading.page)displayPage(next,word);
    else b.reader.word=word;
  }
  if(Date.now()-(reading.lastTextSave||0)>9000||audio.paused){
    AbsShelf.saveText(reading);reading.lastTextSave=Date.now();
  }
  if(i!==previous||reading.page!==previousPage)animateTurn((i-previous)||(reading.page-previousPage));
}
pages.onscroll=()=>{
  nameFinder.hidden=true;
  if(!reading||paged())return;
  clearTimeout(readSave);
  readSave=setTimeout(()=>{rememberReading();AbsShelf.saveText(reading);saved();},250);
};
function manual(){if(reading?.b.reader.follow)toggleFollow(false);}
let lastTurn=0;
pages.addEventListener('wheel',e=>{
  if(!paged()){manual();return;}
  if(e.ctrlKey||Math.abs(e.deltaY)<4)return;
  e.preventDefault();
  if(Date.now()-lastTurn>320){turnPage(Math.sign(e.deltaY));lastTurn=Date.now();}
},{passive:false});
pages.addEventListener('pointerdown',()=>{if(!paged())manual();});
pages.addEventListener('keydown',e=>{if(!paged()&&['PageUp','PageDown','ArrowUp','ArrowDown','Home','End'].includes(e.key))manual();});
$('sectionSelect').onchange=e=>{manual();showSection(+e.target.value);rememberReading();AbsShelf.saveText(reading);saved();};
const nameFinder=$('nameFinder');
function selectedName(){
  const selection=getSelection();
  if(!reading||mini||dialog.open||!selection.rangeCount||selection.isCollapsed)return;
  const range=selection.getRangeAt(0),node=range.startContainer;
  if(node.nodeType!==Node.TEXT_NODE||range.endContainer!==node||node.parentElement?.parentElement!==prose)return;
  const index=Array.prototype.indexOf.call(prose.children,node.parentElement)-1;
  if(index<0||range.endOffset-range.startOffset>100)return;
  const name=range.toString().trim().replace(/^[“‘"'«(]+|[.,;:!?”’"'»)]+$/gu,'').replace(/['’]s$/iu,'');
  if(!/\p{L}/u.test(name))return;
  return {section:reading.b.reader.section,index,offset:range.startOffset,name};
}
document.addEventListener('selectionchange',()=>{
  nameFinder.hidden=true;
  if(!selectedName())return;
  const r=getSelection().getRangeAt(0).getBoundingClientRect(),view=leaf.getBoundingClientRect();
  if(!r.width||r.right<view.left||r.left>view.right||r.bottom<0||r.top>innerHeight)return;
  nameFinder.hidden=false;
  const w=nameFinder.offsetWidth,h=nameFinder.offsetHeight;
  nameFinder.style.left=Math.max(8,Math.min(innerWidth-w-8,(r.left+r.right-w)/2))+'px';
  nameFinder.style.top=(r.top>h+12?r.top-h-8:r.bottom+8)+'px';
});
nameFinder.onmousedown=e=>e.preventDefault();
nameFinder.onclick=()=>findName();
function mentionText(hit,from,to){
  let html=from?'…':'',at=from;
  for(const {start,end} of hit.matches){
    if(start<from||end>to)continue;
    html+=esc(hit.text.slice(at,start))+'<mark>'+esc(hit.text.slice(start,end))+'</mark>';
    at=end;
  }
  return html+esc(hit.text.slice(at,to))+(hit.clipped||to<hit.text.length?'…':'');
}
function findName(selection=selectedName(),doc=reading,back=null,bookTitle=''){
  if(!selection)return toast('Highlight a name in one paragraph first.');
  nameFinder.hidden=true;
  const matches=Library.earlierPassages(doc,selection);
  let next=matches.next().value,count=0;
  modal(back?'Series memory':'Name finder','<div id="namePanel"><div class="nameSummary"><button id="castOpen" type="button">'+icon('chapters')+'Character Codex</button><strong>'+esc(selection.name)+'</strong>'+
    '<small id="mentionCount" role="status"></small></div>'+
    '<div id="mentions" tabindex="0" aria-label="Earlier passages"></div>'+
    '<button type="button" class="secondary" id="olderMentions">Show older passages</button>'+
    '<small class="nameLimit">'+icon('chapters')+(back?'Finished · '+esc(bookTitle):'Only text before your selection in this EPUB')+'</small></div>');
  $('castOpen').onclick=back||(()=>characterProfile(doc,selection));
  const list=$('mentions'),more=$('olderMentions');
  function showMore(){
    for(let n=0;next&&n<10;n++){
      const hit=next,last=hit.matches.at(-1);
      const from=Math.max(0,hit.text.lastIndexOf(' ',last.start-110)+1);
      const space=hit.text.indexOf(' ',last.end+140);
      const to=space<0?hit.text.length:space;
      const number='Section '+(hit.section+1);
      const title=back||hit.section<selection.section?doc.sections[hit.section].title:'';
      const label=!back&&hit.section===selection.section?'This section':title&&title!==number?number+' · '+title:number;
      const row=document.createElement('div');
      row.className='mention';
      row.innerHTML='<small>'+esc(label)+'</small><p>'+mentionText(hit,from,to)+'</p>';
      if(from||to<hit.text.length){
        const button=document.createElement('button');
        button.type='button';
        button.textContent='More context';
        button.onclick=()=>{
          row.querySelector('p').innerHTML=mentionText(hit,0,hit.text.length);
          button.remove();
        };
        row.append(button);
      }
      list.append(row);
      count++;
      next=matches.next().value;
    }
    more.hidden=!next;
    $('mentionCount').textContent=count?count+(next?'+':'')+' earlier passage'+(count===1?'':'s')+' · Most recent first':'No earlier mentions';
    if(!count)list.textContent='This is the first appearance of that name so far. Try selecting just the first name or surname.';
  }
  more.onclick=showMore;
  showMore();
}
prose.onclick=e=>{
  const node=e.target.closest('p,h2');
  if(!reading||!node||!getSelection().isCollapsed)return;
  const block=currentSection().blocks[Array.from(prose.children).indexOf(node)-1];
  if(!block)return;
  remember();
  const {b}=reading;
  reading.anchor={audio:b.pos,section:b.reader.section,word:block.at};
  popup({getBoundingClientRect:()=>({right:e.clientX+70,top:e.clientY,bottom:e.clientY})},
    [['syncHere','Sync here · '+clock(b.pos),'phones'],['listenHere','Listen from here','play']]);
};
async function importServerEpub(b){
  if(!ownerActive()||!b.absEpub||b.reader)return;
  const {absId:item,absKey:account,absEpub:ino}=b;
  dialog.close();
  try{
    const epub=await call('absEpub',{kind:'abs',item,account,ino});
    if(!ownerActive()||book(b.id)!==b||b.reader||b.absEpub!==ino||b.absKey!==account)return;
    b.reader={epub,ino,section:0,offset:0,follow:false};
    saved();
    await openReader(b);
  }catch(e){toast('Cannot open the server EPUB. Check the connection and edition. '+e.message,7000);}
}
function readerAction(action,el,b) {
  switch(action){
    case 'codex':codexDirectory(reading,readerCutoff());break;
    case 'timing':timingPanel();break;
    case 'recap':recapPanel();break;
    case 'listenHere':case 'syncHere':{
      if(!reading?.anchor)break;
      const {audio,section,word}=reading.anchor,{b}=reading;
      if(action==='listenHere'){jumpTo(b,Library.timeForWord(reading,b,queue,section,word));break;}
      syncPoint({audio,section,word});
      break;
    }
    case 'serverEpub':importServerEpub(b);break;
    case 'attach':attachTo=b;$('epub').click();break;
    case 'read':openReader(b).catch(()=>{dialog.close();toast('Cannot open the reader file. Use Replace EPUB to attach it again.',7000);});break;
    case 'leave':leaveReader();break;
    case 'pageBack':case 'pageNext':
      turnPage(action==='pageBack'?-1:1);break;
    case 'follow':toggleFollow(!reading.b.reader.follow);break;
    case 'smaller':case 'larger':{
      rememberReading();
      state.fontSize=Math.min(34,Math.max(15,(state.fontSize||21)+(action==='larger'?2:-2)));
      $('reader').style.setProperty('--size',state.fontSize+'px');
      reflow(reading.b.reader.word);
      saved();break;
    }
    case 'readingOptions':
      popup(el,[['recap','Previously in this book','chapters'],['timing','Read-along timing','phones'],['codex','Character Codex','chapters'],['bookmark','Save bookmark','bookmark'],['marks','View bookmarks','list',reading.b.id],['appearance','Reading appearance','palette'],['align','Match this section to current chapter','phones'],...(reading.b.reader.points?.length>1?[]:[['resetAlign','Reset chapter matching','chapters']]),['attach','Replace EPUB','file',reading.b.id],['detach','Detach EPUB','close']]);break;
    case 'align':
      if(reading.b.reader.points?.length>1){toast('Reset saved points in Read-along timing before matching sections.');break;}
      delete reading.b.reader.points;
      delete reading.b.reader.correction;
      reading.b.reader.shift=reading.b.reader.section-Math.max(0,queue.findLastIndex(c=>c.at<=reading.b.pos));
      toggleFollow(true);break;
    case 'resetAlign':delete reading.b.reader.points;delete reading.b.reader.shift;delete reading.b.reader.correction;toggleFollow(true);break;
    case 'detach':{
      const item=reading.b;
      modal('Detach EPUB?','<p>This clears your reading position. The original EPUB and audiobook will stay on your PC.</p>','Detach',()=>{
        leaveReader();delete item.reader;
      });break;
    }
    default:return false;
  }
  return true;
}

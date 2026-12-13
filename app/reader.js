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
    (b.remote?(b.offline?'<small>Available offline</small>':'<button type="button" class="secondary" data-do="offline">'+icon('download')+'Download</button>'):'<small>'+(b.reader?'EPUB attached':'Read along while listening')+'</small>')+'</div>';
}
let reading=null,attachTo=null,readSave;
const pages=$('pages'),prose=$('prose');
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
  if(reading)reading.b.reader.offset=pages.scrollTop/Math.max(1,pages.scrollHeight-pages.clientHeight);
}
function leaveReader(){
  if(!reading)return;
  rememberReading();
  reading=null;
  $('reader').hidden=true;
  prose.replaceChildren();
  saved();render();
}
async function openReader(b){
  const sections=JSON.parse(await call('read',{epub:b.reader.epub}));
  dialog.close();
  if(current()!==b){
    remember();resetAudio();state.current=b.id;queue=Library.chapters(b);
  }
  let words=0;
  sections.forEach(s=>{
    s.start=words;
    for(const p of s.blocks){
      p.at=words;
      words+=Math.max(1,p.text.split(/\s+/).length);
    }
    s.end=words;
  });
  reading={b,sections,words,active:null};
  $('sectionSelect').innerHTML=sections.map((s,i)=>'<option value="'+i+'">'+(i+1)+' · '+esc(s.title)+'</option>').join('');
  $('reader').hidden=false;
  $('reader').style.setProperty('--size',(state.fontSize||21)+'px');
  showSection(b.reader.section,b.reader.offset);
  updatePlayer();saved();
  pages.focus({preventScroll:true});
}
function showSection(i,offset=0){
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
  pages.scrollTop=offset*Math.max(0,pages.scrollHeight-pages.clientHeight);
  $('pageNumber').textContent='Section '+(i+1)+' of '+sections.length;
  document.querySelector('[data-do=pageBack]').disabled=i===0;
  document.querySelector('[data-do=pageNext]').disabled=i===sections.length-1;
  $('follow').setAttribute('aria-pressed',b.reader.follow);
}
function toggleFollow(on){
  if(!reading)return;
  const {b}=reading;
  b.reader.follow=on;
  $('follow').setAttribute('aria-pressed',on);
  reading.active?.classList.remove('spoken');
  reading.active=null;
  if(on){
    followPosition(b);
    toast('Estimated from audio timing. Scroll to read independently.');
  }
  saved();
}
function followPosition(b){
  if(!reading||reading.b!==b||!b.reader?.follow)return;
  const {sections,words}=reading;
  const n=queue.findLastIndex(c=>c.at<=b.pos);
  let word=b.pos/Math.max(.01,b.duration)*words;
  const aligned=n+(b.reader.shift||0);
  if(n>=0 && sections[aligned] && (sections.length===queue.length||Number.isInteger(b.reader.shift))){
    const s=sections[aligned], end=queue[n+1]?.at??b.duration;
    word=s.start+(s.end-s.start)*(b.pos-queue[n].at)/Math.max(.01,end-queue[n].at);
  }
  const i=Math.max(0,sections.findLastIndex(s=>s.start<=word));
  if(i!==b.reader.section)showSection(i);
  const index=Math.max(0,sections[i].blocks.findLastIndex(p=>p.at<=word));
  const node=prose.children[index+1];
  if(node&&node!==reading.active){
    reading.active?.classList.remove('spoken');
    node.classList.add('spoken');
    reading.active=node;
    node.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
}
pages.onscroll=()=>{
  if(!reading)return;
  rememberReading();
  clearTimeout(readSave);
  readSave=setTimeout(saved,500);
};
function manual(){if(reading?.b.reader.follow)toggleFollow(false);}
pages.addEventListener('wheel',manual,{passive:true});
pages.addEventListener('touchstart',manual,{passive:true});
pages.addEventListener('pointerdown',manual);
pages.addEventListener('keydown',e=>{if(['PageUp','PageDown','ArrowUp','ArrowDown','Home','End'].includes(e.key))manual();});
$('sectionSelect').onchange=e=>{manual();showSection(+e.target.value);rememberReading();saved();};
function readerAction(action,el,b) {
  switch(action){
    case 'attach':attachTo=b;$('epub').click();break;
    case 'read':openReader(b).catch(()=>{dialog.close();toast('Cannot open the reader file. Use Replace EPUB to attach it again.',7000);});break;
    case 'leave':leaveReader();break;
    case 'pageBack':case 'pageNext':
      manual();showSection(reading.b.reader.section+(action==='pageBack'?-1:1));rememberReading();saved();break;
    case 'follow':toggleFollow(!reading.b.reader.follow);break;
    case 'smaller':case 'larger':{
      const offset=reading.b.reader.offset;
      state.fontSize=Math.min(34,Math.max(15,(state.fontSize||21)+(action==='larger'?2:-2)));
      $('reader').style.setProperty('--size',state.fontSize+'px');
      pages.scrollTop=offset*(pages.scrollHeight-pages.clientHeight);
      saved();break;
    }
    case 'readingOptions':
      popup(el,[['align','Match this section to current chapter','phones'],['resetAlign','Reset chapter matching','chapters'],['attach','Replace EPUB','file',reading.b.id],['detach','Detach EPUB','close']]);break;
    case 'align':
      reading.b.reader.shift=reading.b.reader.section-Math.max(0,queue.findLastIndex(c=>c.at<=reading.b.pos));
      toggleFollow(true);break;
    case 'resetAlign':delete reading.b.reader.shift;toggleFollow(true);break;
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

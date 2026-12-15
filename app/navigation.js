'use strict';
const libraryPages=['all','progress','series','finished','dnf'];
const filterInputs=Array.from($('libraryFilters').querySelectorAll('input,select'));
$('libraryPages').innerHTML=libraryPages.map((id,i)=>'<button data-do="nav" data-id="'+id+'">'+
  ['All books','In progress','Series','Finished','DNF'][i]+'</button>').join('');
function updateLibraryTabs(){
  $('libraryPages').hidden=!libraryPages.includes(page);
  for(const btn of $('libraryPages').children){
    if(btn.dataset.id===page)btn.setAttribute('aria-current','page');
    else btn.removeAttribute('aria-current');
  }
  $('filterTags').hidden=true;
}
function clearBookFilters(targets=filterInputs){
  for(const input of targets){
    if(input.type==='checkbox')input.checked=false;
    else input.value='';
  }
}
function bookFilters(books){
  for(const [field,label] of [['author','All authors'],['series','All series']]){
    const select=$(field+'Filter'),old=select.value;
    const names=new Set(books.map(b=>b[field]).filter(Boolean));
    select.replaceChildren(new Option(label,''),...[...names].sort(Library.compare).map(name=>new Option(name,name)));
    if(names.has(old))select.value=old;
  }
  const narrator=updateNarrators(books);
  const active=filterInputs.filter(el=>el.type==='checkbox'?el.checked:el.value);
  const tags=$('filterTags');
  tags.hidden=!active.length;
  tags.replaceChildren(...active.map(el=>{
    const btn=document.createElement('button');
    const label=el.selectedOptions?.[0]?.textContent||el.parentElement.textContent.trim();
    btn.title='Remove '+label;
    btn.setAttribute('aria-label',btn.title);
    btn.innerHTML='<span>'+esc(label)+'</span>'+icon('close');
    btn.onclick=()=>{clearBookFilters([el]);render();$('openFilters').focus();};
    return btn;
  }));
  $('openFilters').lastChild.textContent=active.length?'Filters ('+active.length+')':'Filters';
  const {author,series,rating,length,source,epub,fav}=Object.fromEntries(active.map(el=>[el.id.replace('Filter',''),el.value]));
  return b=>(!author||b.author===author)&&(!series||b.series===series)&&
    (!rating||(b.rating||0)===Number(rating))&&(!epub||b.reader?.epub)&&(!fav||b.fav)&&
    (!narrator||(narrator===':missing:'?!Library.narrators(b).length:Library.narrators(b).some(n=>n.toLowerCase()===narrator)))&&
    (!length||length===(b.duration<18000?'short':b.duration<=54000?'medium':'long'))&&
    (!source||source===b.provider||source===(!b.remote?'local':b.offline?'download':'stream'));
}
for(const input of filterInputs)input.onchange=()=>{render();$('collection').scrollTop=0;};
$('resetFilters').onclick=()=>{clearBookFilters();render();};
$('libraryFilters').addEventListener('toggle',async e=>{
  if(e.newState!=='open')return;
  if(!state.books.some(b=>b.remote&&!b.provider))return;
  try{
    const sources=await call('summary');
    for(const b of state.books)if(b.remote&&!b.provider)b.provider=sources.find(a=>b.remote.startsWith(mediaRoot+a.key+'/'))?.kind;
    if($('libraryFilters').matches(':popover-open'))render();
  }catch{ /* Disconnected libraries can still filter by download status. */ }
});

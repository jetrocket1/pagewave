'use strict';
const shelfRatings=(typeof module!=='undefined'?require('./library'):Library).ratingValues;
const discoveryInsights=typeof module!=='undefined'?require('./intelligence'):Insights;
function onShelf(b,s){
  return s.rule?matchesRule(b,s.rule):b.shelves.includes(s.id);
}
function matchesRule(b,r){
  const status=r.status||'any';
  return (!r.preset||discoveryInsights.inCollection(b,r.preset))&&(status==='any'||(status==='new'&&!b.played&&!b.done&&!b.dnf)||
    (status==='progress'&&Library.inProgress(b))||(status==='finished'&&b.done)||
    (status==='open'&&!b.done&&!b.dnf))&&
    (!r.rating||b.rating>=r.rating)&&(!r.hours||b.duration<=r.hours*3600)&&
    (!r.favourite||b.fav)&&(!r.epub||discoveryInsights.hasEpub(b))&&
    (!r.match||[b.series,b.author,b.narrator,b.title,b.genre,b.themes].join(' ').toLowerCase().includes(r.match.toLowerCase()));
}
function missingVolumes(books){
  const numbers=new Set(books.map(b=>b.volume).filter(n=>Number.isSafeInteger(n)&&n>0));
  const gaps=[];
  let start=1;
  for(const n of [...numbers].sort((a,b)=>a-b)){
    if(n>start)gaps.push(start===n-1?String(start):start+'–'+(n-1));
    start=n+1;
  }
  return gaps;
}
function ruleFrom(raw){
  if(!raw)return;
  return {...(Object.hasOwn(discoveryInsights.presets,raw.preset)?{preset:raw.preset}:{}),status:['new','progress','finished','open'].includes(raw.status)?raw.status:'any',
    rating:shelfRatings.includes(+raw.rating)?+raw.rating:0,hours:+raw.hours>0&&+raw.hours<=10000?+raw.hours:0,
    match:typeof raw.match==='string'?raw.match.trim().slice(0,150):'',favourite:!!raw.favourite,epub:!!raw.epub};
}
function ruleFields(value){
  const r=ruleFrom(value||{});
  return '<div class="rules"><label>Collection<select name="preset"><option value="">All books</option>'+
    Object.entries(discoveryInsights.presets).map(([id,name])=>'<option value="'+id+'" '+(r.preset===id?'selected':'')+'>'+name+'</option>').join('')+
    '</select></label><label>Status<select name="status">'+
    [['any','Any book'],['open','Unfinished, excluding DNF'],['new','Not started'],['progress','In progress'],['finished','Finished']].map(([v,title])=>'<option value="'+v+'" '+(r.status===v?'selected':'')+'>'+title+'</option>').join('')+
    '</select></label><label>Minimum stars<select name="rating">'+[0,...shelfRatings].map(i=>'<option value="'+i+'" '+(r.rating===i?'selected':'')+'>'+(i?i+' ★':'Any rating')+'</option>').join('')+
    '</select></label><label>Max. hours<input name="hours" type="number" min=".1" max="10000" step=".1" placeholder="Any length" value="'+(r.hours||'')+'"></label>'+
    '<label>Contains<input name="match" maxlength="150" placeholder="Title, author, narrator, series, genre or theme" value="'+esc(r.match)+'"></label>'+
    '<label><input name="favourite" type="checkbox" '+(r.favourite?'checked':'')+'> Favourites</label><label><input name="epub" type="checkbox" '+(r.epub?'checked':'')+'> Has EPUB</label></div>';
}
function mysteryBook(){
  const source=shelf(),pool=source?state.books.filter(b=>onShelf(b,source)):state.books;
  modal('Mystery pick','<p>Choose from '+esc(source?.name||'All books')+'</p>'+ruleFields({status:'open'})+
    '<div id="mysteryResult" role="status"></div><div class="actions"><button type="button" class="primary" id="roll">'+icon('shuffle')+'Pick a book</button></div>');
  const form=dialog.querySelector('form'),result=$('mysteryResult');
  let picked;
  function draw(roll){
    const rule=ruleFrom(Object.fromEntries(new FormData(form)));
    const matches=pool.filter(b=>matchesRule(b,rule));
    $('roll').disabled=!matches.length;
    if(!roll||!matches.length){
      result.textContent=matches.length?matches.length+' eligible · Change filters or pick a book.':'No matches. Try fewer filters.';
      return;
    }
    const choices=matches.length>1?matches.filter(b=>b!==picked):matches;
    picked=choices[Math.floor(Math.random()*choices.length)];
    result.innerHTML='<button type="button" data-do="details" data-id="'+esc(picked.id)+'">'+cover(picked)+'<span class="meta"><strong>'+esc(picked.title)+'</strong><span>'+esc(picked.author)+'</span><small>'+left(picked)+' · Open details</small></span></button>';
    $('roll').lastChild.textContent='Pick again';
  }
  form.oninput=()=>draw(false);
  $('roll').onclick=()=>draw(true);
  draw(false);
}
if(typeof module!=='undefined')module.exports={missingVolumes,matchesRule,ruleFrom,onShelf};

'use strict';
// Cut the current paragraph before collecting names. Keep the same snapshot
// while the listener browses profiles, even if narration turns a page.
function readerCutoff(){
  const r=reading.b.reader,word=r.word??currentSection().start;
  const index=blockAt(word),p=currentSection().blocks[index];
  const offset=Array.from(p.text.matchAll(/\S+/g))[word-p.at]?.index??0;
  return {section:r.section,index,offset};
}
function previousVolumes(books,b){
  const key=x=>x.series?.trim().toLowerCase().replace(/\s+/g,' ');
  if(!key(b)||!Number.isFinite(b.volume))return [];
  return books.filter(x=>x!==b&&x.done&&!x.dnf&&x.reader?.epub&&x.reader.epub!==b.reader.epub&&
    key(x)===key(b)&&Number.isFinite(x.volume)&&x.volume<b.volume).sort((a,c)=>c.volume-a.volume);
}
function knownAt(a,b){
  return (a.section-b.section||a.index-b.index||a.offset-b.offset)<=0;
}
function codexNames(doc,limit){
  const counts=new Map();
  const skip=new Set('The A An His Her I He She They We And But When As It This That Then For With If What You At No Not My In So To By On There Of From'.split(' '));
  for(let s=0;s<=limit.section;s++){
    const blocks=doc.sections[s].blocks;
    for(let i=0;i<(s===limit.section?limit.index+1:blocks.length);i++){
      if(blocks[i].heading)continue;
      const text=s===limit.section&&i===limit.index?blocks[i].text.slice(0,limit.offset):blocks[i].text;
      for(const m of text.matchAll(/(?<![\p{L}\p{M}])\p{Lu}[\p{Ll}\p{M}]+(?:[-’']\p{Lu}[\p{Ll}\p{M}]+)*/gu)){
        if(!skip.has(m[0]))counts.set(m[0],(counts.get(m[0])||0)+1);
      }
    }
  }
  return [...counts].filter(x=>x[1]>1).sort((a,b)=>b[1]-a[1]);
}
function codexDirectory(doc,limit){
  const cards=(doc.b.reader.characters||[]).filter(x=>knownAt(x,limit));
  const suggestions=codexNames(doc,limit).filter(([name])=>!cards.some(c=>c.name.toLowerCase()===name.toLowerCase()));
  modal('Character Codex','<div class="codex"><p>Names up to your place in this EPUB. Highlight a name and choose Find earlier mentions to add it.</p><input id="castFilter" type="search" placeholder="Filter characters" aria-label="Filter characters"><div id="castList"></div></div>');
  const draw=()=>{
    const names=[],q=$('castFilter').value.trim().toLowerCase();
    function group(title,items){
      const rows=items.filter(([name])=>name.toLowerCase().includes(q)).map(([name,caption])=>
        '<button type="button" data-person="'+(names.push(name)-1)+'"><b>'+esc(name[0])+'</b><span>'+esc(name)+'</span><small>'+esc(caption)+'</small>'+icon('right')+'</button>').join('');
      return rows?'<h4>'+title+'</h4>'+rows:'';
    }
    $('castList').innerHTML=group('Saved characters',cards.map(c=>[c.name,c.note?'Has notes':'Saved']))+
      group('Suggested from repeated names',suggestions.map(([name,hits])=>[name,hits+' mentions']))||'<p>No matching names yet.</p>';
    $('castList').onclick=e=>{
      const btn=e.target.closest('[data-person]');
      if(btn)characterProfile(doc,{...limit,name:names[+btn.dataset.person]});
    };
  };
  $('castFilter').oninput=draw;draw();
  const map=document.createElement('button');
  map.type='button';map.className='secondary';map.textContent='Relationship map';
  map.onclick=()=>relationshipMap(doc,limit);
  $('castFilter').before(map);
}
function characterProfile(doc,limit){
  const {name}=limit,r=doc.b.reader;
  const cards=r.characters??=[];
  const card=cards.find(x=>x.name.toLowerCase()===name.toLowerCase()&&knownAt(x,limit));
  const prior=previousVolumes(state.books,doc.b);
  let first,last,total=0;
  for(const hit of Library.earlierPassages(doc,limit)){
    first=hit;last??=hit;total+=hit.matches.length;
  }
  const stats=[['Mentions',total],['First section',first?first.section+1:'—'],['Last section',last?last.section+1:'—']];
  modal('Character Codex','<div class="codex"><button type="button" id="allCharacters">'+icon('left')+'All characters</button>'+
    '<h3>'+esc(name)+'</h3><div class="castStats">'+stats.map(([title,n])=>'<div><strong>'+n+'</strong><small>'+title+'</small></div>').join('')+'</div>'+
    '<button type="button" class="secondary" id="castHere">Earlier passages in this book</button>'+
    '<label class="field">Personal notes<textarea name="note" maxlength="2000" rows="3" placeholder="Who are they?">'+esc(card?.note)+'</textarea></label>'+
    (card?'<button type="button" id="removePerson">Remove saved character</button>':'')+
    '<h4>Series memory</h4><small>Only finished, earlier numbered volumes with attached EPUBs.</small><div id="pastVolumes">'+
    (prior.map((b,i)=>'<button type="button" data-volume="'+i+'">'+icon('chapters')+'Book '+b.volume+' · '+esc(b.title)+'</button>').join('')||'<p>No eligible earlier books.</p>')+
    '</div></div>',card?'Save notes':'Save character',data=>{
      const entry={...limit,note:data.get('note').trim()};
      if(card)Object.assign(card,entry);else cards.push(entry);
    });
  $('allCharacters').onclick=()=>codexDirectory(doc,limit);
  $('castHere').onclick=()=>findName(limit,doc);
  if(card)$('removePerson').onclick=()=>{
    modal('Remove '+name+'?', '<p>Delete the saved character and notes from this EPUB?</p>','Remove',()=>cards.splice(cards.indexOf(card),1));
  };
  for(const button of dialog.querySelectorAll('[data-volume]'))button.onclick=async()=>{
    const b=prior[+button.dataset.volume];
    button.disabled=true;
    try{
      const earlier=await readDocument(b.reader.epub);
      if(!button.isConnected||!dialog.open||reading!==doc||!previousVolumes(state.books,doc.b).includes(b))return;
      const section=earlier.sections.length-1,blocks=earlier.sections[section].blocks,index=blocks.length-1;
      findName({section,index,offset:blocks[index].text.length,name},earlier,()=>characterProfile(doc,limit),b.title);
    }catch{button.disabled=false;button.textContent='Cannot open this EPUB. Retry';}
  };
}
function visibleLinks(reader,limit){
  return (reader.links||[]).filter(x=>knownAt(x,limit));
}
function relationshipMap(doc,limit,focus){
  const reader=doc.b.reader;
  const links=visibleLinks(reader,limit);
  const names=[...new Set([...(reader.characters||[]).filter(x=>knownAt(x,limit)).map(x=>x.name),
    ...links.flatMap(x=>[x.a,x.b]),...codexNames(doc,limit).map(([name])=>name)])];
  focus=names.includes(focus)?focus:names[0];
  const options=names.map((n,i)=>'<option value="'+i+'">'+esc(n)+'</option>').join('');
  const edges=links.filter(x=>[x.a,x.b].includes(focus));
  const other=x=>x.a===focus?x.b:x.a;
  modal('Relationship map','<div class="codex"><button type="button" id="returnCast">'+icon('left')+'Character Codex</button>'+
    '<p>Record a connection at your current place. Rewind past it and it stays hidden.</p>'+
    (names.length?'<label class="field">Explore<select id="centrePerson">'+options+'</select></label>'+
    '<div class="kin"><strong>'+esc(focus)+'</strong><div>'+edges.map((x,i)=>'<div><button type="button" data-kin="'+i+'"><small>'+esc(x.label)+'</small>'+esc(other(x))+'</button>'+
      '<button type="button" data-cut="'+i+'" title="Remove connection">'+icon('trash')+'</button></div>').join('')+
      (!edges.length?'<small>No connections recorded yet.</small>':'')+'</div></div>':'')+
    (names.length>1?'<label class="field">Connect to<select name="other" id="otherPerson">'+options+'</select></label>'+
      field('Relationship','relation',''):'<p>Save two characters or keep reading to discover more names.</p>')+'</div>',
    names.length>1?'Add connection':null,data=>{
      const b=names[+data.get('other')],label=data.get('relation').trim();
      if(!b||b===focus||!label)return false;
      (reader.links??=[]).push({a:focus,b,label,section:limit.section,index:limit.index,offset:limit.offset});
      saved();relationshipMap(doc,limit,focus);return false;
    });
  $('returnCast').onclick=()=>codexDirectory(doc,limit);
  if(!focus)return;
  $('centrePerson').value=names.indexOf(focus);
  $('centrePerson').onchange=e=>relationshipMap(doc,limit,names[+e.target.value]);
  if($('otherPerson')){
    $('otherPerson').options[names.indexOf(focus)].disabled=true;
    $('otherPerson').value=focus===names[0]?1:0;
  }
  for(const btn of dialog.querySelectorAll('[data-kin]'))btn.onclick=()=>relationshipMap(doc,limit,other(edges[+btn.dataset.kin]));
  for(const btn of dialog.querySelectorAll('[data-cut]'))btn.onclick=()=>{
    reader.links=reader.links.filter(x=>x!==edges[+btn.dataset.cut]);saved();relationshipMap(doc,limit,focus);
  };
}
if(typeof module!=='undefined')module.exports={codexNames,previousVolumes,knownAt,visibleLinks};

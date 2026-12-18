'use strict';
// A separate snapshot lets the expanded player follow audio without moving a saved reading page.
let captionSource;
function syncCaptions(b){
  const epub=b?.reader?.epub,toggle=$('captionToggle'),panel=$('captionPanel');
  toggle.hidden=!epub;
  panel.hidden=!(epub&&state.captions);
  setAttr(toggle,'aria-pressed',!panel.hidden);
  if(panel.hidden){
    captionSource=null;
    if($('captionLine').firstChild)$('captionLine').replaceChildren();
    return;
  }
  if(captionSource?.book!==b||captionSource.epub!==epub){
    const source=captionSource={book:b,epub};
    $('captionTools').hidden=true;
    $('captionLine').textContent='Opening EPUB…';
    readDocument(epub).then(doc=>{
      if(source!==captionSource)return;
      if(!doc.words)throw Error();
      source.doc={...doc,b};
      $('captionTools').hidden=false;
      drawCaption(source);
    }).catch(()=>{
      if(source===captionSource)$('captionLine').textContent='Could not read the EPUB. Attach it again from the book menu.';
    });
  }else if(captionSource.doc)drawCaption(captionSource);
}
function drawCaption(source){
  const {book:b,doc}=source;
  const {section,word}=passageAt(b,doc,b.pos,queue);
  if(source.word===word)return;
  source.word=word;
  const blocks=doc.sections[section].blocks;
  const index=blocks.findLastIndex(p=>p.at<=word),block=blocks[index];
  if(source.block!==block){
    source.block=block;
    source.tokens=Array.from(block.text.matchAll(/\S+/g));
  }
  const i=word-block.at,tokens=source.tokens,token=tokens[i];
  if(!token)return;
  // Stop at the narrated word, even within the same sentence.
  source.limit={section,index,offset:token.index+token[0].length};
  const line=$('captionLine');
  // Keep words in place between phrase breaks and carry a little context forward.
  const context=$('captionSize').getAttribute('aria-pressed')==='true'?32:4;
  line.innerHTML=tokens.slice(Math.max(0,12*Math.floor(i/12)-context),i+1).map((t,j,list)=>
    j===list.length-1?'<mark>'+esc(t[0])+'</mark>':esc(t[0])).join(' ');
  line.scrollTop=line.scrollHeight;
  $('captionTiming').textContent=b.reader.points?.length>1?'Synced EPUB':'Estimated timing';
}
$('captionSize').onclick=()=>{
  const btn=$('captionSize'),expanded=btn.getAttribute('aria-pressed')!=='true';
  btn.setAttribute('aria-pressed',expanded);
  btn.textContent=expanded?'Fewer lines':'More lines';
  if(captionSource?.doc){
    captionSource.word=null;
    syncCaptions(current());
  }
};
$('captionToggle').onclick=()=>{
  state.captions=!state.captions;saved();syncCaptions(current());
};
$('captionCharacters').onclick=()=>{
  const {doc,limit}=captionSource;
  const suggestions=codexNames(doc,limit).map(([name])=>name);
  const names=(doc.b.reader.characters||[]).filter(c=>knownAt(c,limit)).map(c=>c.name);
  const choices=[...new Set([...names,...suggestions])].slice(0,12);
  modal('Character quick view','<p>Mentions in this EPUB up to '+clock(doc.b.pos)+'.</p>'+
    '<input id="quickName" type="search" placeholder="Search a name" aria-label="Search a name" maxlength="100">'+
    '<div class="quickNames">'+choices.map(n=>'<button type="button">'+esc(n)+'</button>').join('')+'</div><div id="quickMentions"></div>');
  const draw=name=>{
    $('quickName').value=name;
    const rows=[];
    for(const hit of Library.earlierPassages(doc,{...limit,name})){
      const last=hit.matches.at(-1);
      rows.push('<p><small>Section '+(hit.section+1)+'</small>'+mentionText(hit,Math.max(0,last.start-130),Math.min(hit.text.length,last.end+90))+'</p>');
      if(rows.length===4)break;
    }
    $('quickMentions').innerHTML=rows.join('')||'<p>'+(name?'No mentions yet.':'Enter a name from the story.')+'</p>';
  };
  dialog.querySelectorAll('.quickNames button').forEach(btn=>btn.onclick=()=>draw(btn.textContent));
  $('quickName').oninput=e=>draw(e.target.value);
  draw(choices[0]||'');
};
$('captionRecap').onclick=()=>{
  const {doc,book:b,limit}=captionSource,now=b.pos;
  const start=passageAt(b,doc,Math.max(0,now-120),queue).word;
  const rows=[];
  for(let s=limit.section;s>=0&&rows.length<6;s--){
    const blocks=doc.sections[s].blocks;
    for(let i=s===limit.section?limit.index:blocks.length-1;i>=0&&rows.length<6;i--){
      const p=blocks[i];
      if(!p.heading){
        const clipped=s===limit.section&&i===limit.index?p.text.slice(0,limit.offset):p.text;
        const words=clipped.trim().split(/\s+/),skip=Math.max(0,start-p.at,words.length-60);
        const text=words.slice(skip).join(' ');
        const at=Library.timeForWord(doc,b,queue,s,p.at+skip);
        if(text&&at<now)rows.unshift('<button type="button" data-replay="'+at+'"><b>'+clock(at)+'</b><span>'+(skip?'…':'')+esc(text)+'</span></button>');
      }
      if(p.at<=start)break;
    }
    if(doc.sections[s].start<=start)break;
  }
  modal('What did I miss?','<p>Recent excerpts from the last two minutes, up to '+clock(now)+'. Select a passage to return to it.</p>'+
    '<div class="recentLines">'+(rows.join('')||'<p>No earlier passages yet.</p>')+'</div>');
  dialog.querySelectorAll('[data-replay]').forEach(btn=>btn.onclick=()=>{
    dialog.close();
    if(current()===b)seek(+btn.dataset.replay);
  });
};

'use strict';
// Time points are ordered pairs of absolute audiobook seconds and EPUB word
// offsets. They must increase in both directions so seeking is reversible.
const Timing=(()=>{
  function valid(points,duration,words=Infinity){
    return Array.isArray(points)&&points.length>0&&points.length<=50000&&points.every((p,i)=>
      p&&Number.isFinite(p.at)&&p.at>=0&&p.at<duration&&Number.isInteger(p.word)&&p.word>=0&&p.word<words&&
      (!i||points[i-1].at<p.at&&points[i-1].word<p.word));
  }
  function add(points,point,duration){
    const next=(points||[]).filter(p=>p.word!==point.word).concat(point).sort((a,b)=>a.at-b.at);
    return valid(next,duration)?next:null;
  }
  function interpolate(points,key,value,out,words,duration){
    if(!points?.length)return null;
    let left=0,right=points.length;
    while(left<right){
      const mid=(left+right)>>1;
      if(points[mid][key]<=value)left=mid+1;
      else right=mid;
    }
    const a=points[left-1]||{at:0,word:0},b=points[left]||{at:duration,word:words};
    if(value===a[key])return a[out];
    return a[out]+(b[out]-a[out])*(value-a[key])/Math.max(.000001,b[key]-a[key]);
  }
  const clean=s=>s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  function transcript(doc,text,duration){
    const words=[],ids=[];
    for(const s of doc.sections)for(const p of s.blocks){
      p.text.split(/\s+/).forEach((w,i)=>{
        const token=clean(w);
        if(token){words.push(token);ids.push(p.at+i);}
      });
    }
    const starts=new Map();
    const key=(tokens,i)=>tokens.slice(i,i+3).join(' ');
    for(let i=0;i+2<words.length;i++){
      const k=key(words,i);
      starts.set(k,starts.has(k)?-1:i);
    }
    function seconds(s){return s.replace(',','.').split(':').reduce((n,t)=>n*60+Number(t),0);}
    const points=[],cues=[],stream=[];
    let matched=0;
    for(const cue of text.replace(/\r/g,'').split(/\n[ \t]*\n/)){
      const time=cue.match(/^(?:(?:\d+:)?\d\d:\d\d[.,]\d+)\s+-->\s+((?:\d+:)?\d\d:\d\d[.,]\d+).*\n([\s\S]+)/m);
      if(!time)continue;
      const at=seconds(time[0].split(/\s/)[0]),end=seconds(time[1]);
      if(at>=duration||end<=at||end>duration+1)continue;
      const tokens=time[2].replace(/<[^>]*>/g,'').split(/\s+/).map(clean).filter(Boolean);
      if(!tokens.length||tokens.length>500)continue;
      cues.push({at,end,tokens,pos:stream.length});
      stream.push(...tokens);
    }
    for(const {at,end,tokens,pos} of cues){
      if(at<=(points.at(-1)?.at??-1))continue;
      let start=-1;
      // For word-level captions, borrow neighbours only to disambiguate the match.
      if(tokens.length<3){
        for(let j=pos;j>=Math.max(0,pos-2);j--){
          const index=starts.get(key(stream,j));
          if(index>=0){start=index+pos-j;break;}
        }
      }
      for(let i=0;i+2<tokens.length;i++){
        const index=starts.get(key(tokens,i));
        if(index>=i){start=index-i;break;}
      }
      if(start<0||ids[start]<=(points.at(-1)?.word??-1)||!tokens.every((t,i)=>t===words[start+i]))continue;
      matched++;
      points.push({at,word:ids[start]});
      // A cue's end is not necessarily the next cue's start.
      const last=start+tokens.length-1;
      const lastAt=at+(end-at)*(tokens.length-1)/tokens.length;
      if(tokens.length>1&&lastAt<duration)points.push({word:ids[last],at:lastAt,estimated:true});
      if(points.length>50000)throw Error('Too many cues. Use a shorter timing file.');
    }
    return {points,count:cues.length,matched};
  }
  return {valid,add,interpolate,transcript};
})();
if(typeof module!=='undefined')module.exports=Timing;

function timingPanel(){
  const doc=reading,b=doc.b,r=b.reader;
  const points=r.points||[],pins=points.filter(p=>!p.estimated);
  modal('Read-along timing','<div class="timing"><div class="nameSummary"><strong>'+
    (pins.length?pins.length+' saved timing point'+(pins.length===1?'':'s'):'Estimated timing')+
    '</strong><small>Pagewave highlights words using the audio clock. Timing between points is estimated.</small></div>'+
    '<h4>Match by ear</h4><p>Click a paragraph and choose Sync here at its first word. Repeat further along to correct drift. For a precise word, highlight it and press Ctrl+Shift+S.</p>'+
    '<h4>Match a timed transcript</h4><p>Choose a local SRT or WebVTT file with times measured from the beginning of this audiobook. Pagewave matches its words to your EPUB on this PC.</p>'+
    '<input id="transcript" type="file" accept=".srt,.vtt" hidden><button class="secondary" type="button" id="pickTiming">Choose timing file</button>'+
    '<div id="matchStatus" role="status"></div><button class="primary" type="button" id="applyTiming" hidden>Replace timing points</button>'+
    (points.length?'<button type="button" id="clearTiming">Reset to estimates</button>':'')+
    '<label class="turnChoice"><input id="wordLight" type="checkbox" '+(r.highlightWords!==false?'checked':'')+'> Highlight individual words</label></div>');
  const picker=$('transcript'),status=$('matchStatus'),apply=$('applyTiming');
  $('wordLight').onchange=e=>{
    r.highlightWords=e.target.checked;
    CSS.highlights.delete('narration');followPosition(b);saved();
  };
  $('pickTiming').onclick=()=>picker.click();
  picker.onchange=async()=>{
    const file=picker.files[0];
    if(!file)return;
    apply.hidden=true;status.textContent='Matching words…';
    picker.value='';
    try{
      if(file.size>16000000)throw Error('Choose a transcript under 16 MB.');
      const result=Timing.transcript(doc,await file.text(),b.duration);
      if(!picker.isConnected||!dialog.open||reading!==doc)return;
      if(result.matched<2||!Timing.valid(result.points,b.duration,doc.words))
        throw Error('Too few matching cues. Check the text, language and timestamps. Your existing timing is unchanged.');
      status.textContent=result.matched+' of '+result.count+' cues matched · '+clock(result.points[0].at)+' to '+clock(result.points.at(-1).at)+'. Applying this replaces saved timing points.';
      apply.hidden=false;
      apply.onclick=()=>{
        r.points=result.points;
        delete r.correction;delete r.shift;
        dialog.close();toggleFollow(true);
      };
    }catch(err){status.textContent=err.message;}
  };
  if($('clearTiming'))$('clearTiming').onclick=()=>modal('Reset timing?','<p>Remove manual and imported timing points for this book?</p>','Reset',()=>{
    delete r.points;delete r.correction;delete r.shift;
    followPosition(b);
  });
}
function syncPoint({audio:at,word,section}){
  const {b}=reading,r=b.reader;
  const next=Timing.add(r.points,{at,word},b.duration);
  if(!next)return toast('That point is out of order. Check the audio position or reset Read-along timing.');
  r.points=next;
  if(next.length===1){
    const chapter=queue.findLastIndex(c=>c.at<=at);
    if(chapter>=0&&(reading.sections.length===queue.length||Number.isInteger(r.shift)))r.shift=section-chapter;
    r.correction=Library.estimatedTime(reading,b,queue,section,word)-at;
  }else delete r.correction;
  toggleFollow(true);
  toast('Synced at '+clock(at)+' · '+next.filter(x=>!x.estimated).length+' timing points');
}
function syncSelection(){
  const mark=selectedPassage();
  if(!mark)return toast('Highlight the word you hear first.');
  remember();
  nameFinder.hidden=true;
  syncPoint({...mark,audio:reading.b.pos});
}
function recapItems(doc,limit,mode){
  const b=doc.b,r=b.reader;
  const before=typeof module!=='undefined'?require('./codex').knownAt:knownAt;
  const people=(r.characters||[]).filter(c=>before(c,limit)).map(c=>c.name.toLowerCase());
  const savedWords=(b.bookmarks||[]).filter(m=>m.epub===r.epub&&Number.isFinite(m.word)).map(m=>m.word);
  const items=[];
  // Text and labels are derived from the safe prefix, never from later metadata.
  for(let s=limit.section;s>=0&&items.length<180;s--){
    const blocks=doc.sections[s].blocks;
    for(let j=s===limit.section?limit.index:blocks.length-1;j>=0&&items.length<180;j--){
      const p=blocks[j];
      if(p.heading)continue;
      const safe=s===limit.section&&j===limit.index?p.text.slice(0,limit.offset):p.text;
      const end=p.at+(safe.trim()?safe.trim().split(/\s+/).length:0);
      const marked=savedWords.some(w=>w>=p.at&&w<end);
      const text=safe.trim();
      if(text.length<10)continue;
      const lower=text.toLowerCase(),person=people.some(name=>lower.includes(name));
      const sentences=text.match(/[^.!?]+[.!?]+[”’"']?|[^.!?]+$/gu)||[text];
      const line=sentences.find(t=>people.some(n=>t.toLowerCase().includes(n)))||sentences.at(-1);
      const summary=line.trim();
      items.push({section:s,word:p.at,text:summary.length>330?summary.slice(0,327)+'…':summary,
        label:marked?'Bookmarked':person?'Saved character':'Earlier passage',
        score:(mode==='recent'?0:marked?100:person?60:0)-items.length});
    }
  }
  const latest=items.shift();
  if(!latest)return [];
  return [latest,...items.sort((a,b)=>b.score-a.score).slice(0,mode==='brief'?2:5)].sort((a,b)=>a.word-b.word);
}
function recapPanel(){
  rememberReading();
  const doc=reading,point=readerCutoff();
  modal('Previously in this book','<div class="recap"><h3>'+esc(doc.b.title)+'</h3><div class="recapModes">'+
    [['brief','Quick recap'],['personal','My highlights'],['recent','Recent only']].map(([key,name])=>'<button type="button" data-recap="'+key+'">'+name+'</button>').join('')+
    '</div><div id="recapList"></div><small class="nameLimit">'+icon('chapters')+'Extracts before your place · No page or audio jumps</small></div>');
  function draw(mode){
    const items=recapItems(doc,point,mode);
    for(const btn of dialog.querySelectorAll('[data-recap]'))btn.setAttribute('aria-pressed',String(btn.dataset.recap===mode));
    $('recapList').innerHTML=items.map(item=>'<div class="mention"><small>Section '+(item.section+1)+' · '+item.label+'</small><p>'+esc(item.text)+'</p></div>').join('')||
      '<p>There’s nothing to recap before this spot yet. Read a little further and come back.</p>';
    $('recapList').scrollTop=0;
  }
  for(const btn of dialog.querySelectorAll('[data-recap]'))btn.onclick=()=>draw(btn.dataset.recap);
  draw('brief');
}
if(typeof module!=='undefined')module.exports.recapItems=recapItems;

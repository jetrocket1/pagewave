'use strict';

// The chapter list belongs to the active book. The play queue only holds book IDs.
function queueCount(){
  const ids=new Set(state.books.map(b=>b.id));
  state.upNext=state.upNext.filter(id=>ids.has(id));
  $('queueCount').textContent=state.upNext.length||'';
}
function dequeue(id){
  state.upNext=state.upNext.filter(v=>v!==id);
  queueCount();
}
function enqueue(books){
  const ids=new Set(state.upNext),before=ids.size;
  for(const b of books)if(!isPlaying(b))ids.add(b.id);
  state.upNext=[...ids];
  queueCount();saved();
  return ids.size-before;
}
function queueDialog(){
  const list=state.upNext.map(book).filter(Boolean);
  const leftAtSpeed=b=>(b.duration-(b.done?0:b.pos))/(b.speed||state.defaultRate||1);
  const remaining=list.reduce((sum,b)=>sum+leftAtSpeed(b),0);
  const control=(action,symbol,title,disabled=false)=>'<button type="button" data-do="'+action+'" class="icon" title="'+title+'" '+(disabled?'disabled':'')+'>'+icon(symbol)+'</button>';
  const row=(b,i)=>'<div class="queued" data-id="'+b.id+'">'+cover(b)+
    '<div class="meta"><strong>'+esc(b.title)+'</strong><span>'+esc(b.author||'Unknown author')+' · '+duration(leftAtSpeed(b))+'</span></div>'+
    (i===undefined?control('enqueue','plus','Add to queue'):
      control('playQueued','play','Play now')+control('moveEarlier','earlier','Move earlier',!i)+
      control('moveLater','later','Move later',i===list.length-1)+control('unqueue','close','Remove from queue'))+'</div>';
  modal('Play queue','<div id="lineup"><div class="lineHead"><small>'+list.length+' '+(list.length===1?'book':'books')+' · '+duration(remaining)+' at saved speeds</small>'+
    '<label><input type="checkbox" id="autoNext" '+(state.autoNext?'checked':'')+'>Play next automatically</label></div>'+
    '<div class="queuedList">'+(list.length?list.map(row).join(''):'<p>Search below to add a book, or use <b>Queue series</b> in Series.</p>')+'</div>'+
    '<label class="field">Add a book<input id="queueSearch" placeholder="Search by title or author" autocomplete="off"></label><div id="queueChoices"></div></div>');
  $('autoNext').onchange=e=>{state.autoNext=e.target.checked;saved();};
  $('queueSearch').oninput=e=>{
    const q=e.target.value.trim().toLowerCase();
    const choices=state.books.filter(b=>!isPlaying(b)&&!state.upNext.includes(b.id)&&(b.title+' '+b.author).toLowerCase().includes(q));
    $('queueChoices').innerHTML=q?(choices.slice(0,30).map(b=>row(b)).join('')||'<small>No other matching books.</small>'):'';
  };
}
function playQueued(b){
  if(!b)return;
  if(dialog.open&&($('lineup')||$('findPanel')||$('bedtime')))dialog.close();
  if(reading&&reading.b!==b)leaveReader();
  start(b);
}
let mini=false,resizing=false;
async function toggleMini(){
  if(resizing||!current())return;
  setExpanded(false);
  resizing=true;
  if(reading&&!mini)rememberReading();
  try{
    mini=await call('miniPlayer');
    document.body.classList.toggle('mini',mini);
    applyLook();
    $('compact').title=(mini?'Restore Pagewave':'Mini player')+' (Ctrl+Shift+M)';
    $('compact').innerHTML=icon(mini?'expand':'compact');
    updatePlayer();
    if(reading&&!mini)requestAnimationFrame(()=>{if(reading)reflow(reading.b.reader.word);});
  }catch(e){toast(e.message);}
  finally{resizing=false;}
}

// Find a passage without disturbing playback until the listener explicitly chooses Listen.
function findText(){
  const doc=reading,b=doc.b;
  modal('Find in book','<div id="findPanel"><input id="phrase" type="search" maxlength="150" placeholder="Find a phrase or character…" aria-label="Find in book">'+
    '<small id="hitCount" role="status">Search every section of this EPUB.</small><div id="hits"></div></div>');
  const field=$('phrase'),results=$('hits');
  let matches,hits=[],pending;
  const more=()=>{
    const rows=[];
    for(let i=0;i<40&&pending;i++){
      const hit=pending;
      const section=doc.sections[hit.section],text=section.blocks[hit.index].text;
      hit.at=Library.timeForWord(doc,b,queue,hit.section,hit.word);
      const index=hits.push(hit)-1;
      rows.push('<div class="hit" data-result="'+index+'"><button type="button"><small>'+esc(section.title)+'</small><span>'+
        (hit.start>56?'…':'')+esc(text.slice(Math.max(0,hit.start-56),hit.start))+'<mark>'+esc(text.slice(hit.start,hit.end))+'</mark>'+
        esc(text.slice(hit.end,hit.end+78))+(hit.end+78<text.length?'…':'')+'</span></button>'+
        '<button type="button" data-listen="yes" title="Play from this estimated position">'+icon('play')+'Listen<br>≈ '+clock(hit.at)+'</button></div>');
      pending=matches.next().value;
    }
    $('moreHits')?.remove();
    results.insertAdjacentHTML('beforeend',rows.join('')+(pending?'<button id="moreHits" type="button" class="secondary">More results</button>':''));
    $('hitCount').textContent=!field.value.trim()?'Search every section of this EPUB.':!hits.length?'No matches found.':
      hits.length+(pending?'+':'')+(hits.length===1?' match':' matches')+' · Audio times are estimates';
  };
  let debounce;
  field.oninput=()=>{
    clearTimeout(debounce);
    results.replaceChildren();hits=[];
    debounce=setTimeout(()=>{
      if(!dialog.open||!field.isConnected||reading!==doc)return;
      matches=Library.findPassages(doc,field.value);pending=matches.next().value;more();
    },100);
  };
  results.onclick=e=>{
    if(reading!==doc)return dialog.close();
    if(e.target.id==='moreHits')return more();
    const row=e.target.closest('[data-result]');
    if(!row)return;
    const hit=hits[+row.dataset.result];
    dialog.close();
    manual();
    showSection(hit.section,hit.word);
    const node=prose.children[hit.index+1].firstChild;
    const range=document.createRange();
    range.setStart(node,hit.start);range.setEnd(node,hit.end);
    CSS.highlights.set('found',new Highlight(range));
    if(e.target.closest('[data-listen]'))jumpTo(b,hit.at);
    pages.focus({preventScroll:true});
    saved();
  };
}

let sleepPlan=null,fadeLevel=1,sleepInterval;
function changeFade(level){
  if(fadeLevel===level)return;
  fadeLevel=level;studioVolume();mixScene();
}
function sleepRemaining(){
  if(!sleepPlan)return 0;
  if(sleepPlan.until)return (sleepPlan.until-Date.now())/1000;
  return (sleepPlan.end-current().pos)/state.rate;
}
function clearSleep(){
  clearInterval(sleepInterval);sleepPlan=null;changeFade(1);
  $('sleep').classList.remove('active');$('sleep').title='Sleep timer';
  delete $('sleep').dataset.left;
  $('sleepLeft')?.parentElement.remove();
}
function tickSleep(){
  if(!sleepPlan)return;
  const left=sleepRemaining();
  if(left<=0){
    const end=sleepPlan.end;
    audio.pause();
    clearSleep();
    if(end&&end<current().duration)start(current(),end,false);
    toast('Sleep timer ended');
    return;
  }
  changeFade(state.fadeSleep&&!audio.paused?Math.min(1,left/10):1);
  $('sleep').dataset.left=clock(Math.ceil(left));
  $('sleep').title='Sleep timer · '+$('sleep').dataset.left+' left';
  if($('sleepLeft'))$('sleepLeft').textContent=clock(Math.ceil(left))+' remaining';
}
function setSleep(minutes,stop){
  clearSleep();
  dialog.close();
  if(!minutes){toast('Sleep timer off');return;}
  remember();
  const first=queue.findLast(c=>c.at<=current().pos)?.at||0;
  if(!state.trackingPaused&&!stop)Habits.learnTimer(state.activity,minutes);
  current().sleepStart=current().pos;saved();
  sleepPlan=stop?{first,end:stop}:minutes==='chapter'?{first,end:queue.find(c=>c.at>current().pos)?.at??current().duration}:
    {until:Date.now()+minutes*60000};
  $('sleep').classList.add('active');
  sleepInterval=setInterval(tickSleep,200);tickSleep();
  if(stop)toast('Playback will stop at '+clock(stop));
  else if(state.bedBookmark)addBookmark('Sleep timer started');
  else toast(minutes==='chapter'?'Playback will stop at the chapter end.':'Playback will pause in '+minutes+' minutes.');
}
function sleepDialog(){
  modal('Sleep timer','<div id="bedtime">'+(sleepPlan?'<div class="lineHead"><strong id="sleepLeft"></strong><button type="button" data-min="0">Cancel timer</button></div>':'')+
    '<button type="button" class="chapterStop" data-min="chapter">'+icon('moon')+'End of this chapter<small>≈ '+duration(((queue.find(c=>c.at>current().pos)?.at??current().duration)-current().pos)/state.rate)+'</small></button>'+
    '<div class="minuteChoices">'+[10,15,30,45,60,90].map(n=>'<button type="button" data-min="'+n+'">'+n+' min</button>').join('')+'</div>'+
    '<label><input type="checkbox" id="fadeSleep" '+(state.fadeSleep?'checked':'')+'>Fade out over the last 10 seconds</label>'+
    '<label><input type="checkbox" id="bedBookmark" '+(state.bedBookmark?'checked':'')+'>Bookmark where I started the timer</label>'+
    '<small>Find your place tomorrow under Bookmarks. The queue will wait until you’re back.</small></div>');
  const b=current();
  $('bedtime').insertAdjacentHTML('beforeend','<div class="actions"><button type="button" class="secondary" id="sessionPlan">Plan a session</button>'+
    (b.sleepStart!=null?'<button type="button" class="secondary" id="sleepRecover">Find my place</button>':'')+'</div>');
  const usual=state.trackingPaused?0:Habits.usual(state.activity);
  if(usual&&!sleepPlan){
    const btn=document.createElement('button');btn.type='button';btn.className='secondary';
    btn.textContent='Your usual timer · '+usual+' min';btn.onclick=()=>setSleep(usual);$('bedtime').prepend(btn);
  }
  $('sessionPlan').onclick=()=>{
    modal('Plan a listening session','<p>Stop at the last chapter boundary that fits. If no chapter fits, pause at your time limit.</p>'+
      '<label class="field">Minutes available<input type="number" id="sessionMinutes" value="35" min="1" max="720" required></label><p id="sessionSuggestion"></p>','Set stop',()=>{
        remember();const minutes=+$('sessionMinutes').value;
        setSleep(minutes,Library.sessionEnd(b,queue,state.rate,minutes).end);return false;
      });
    const suggest=()=>{
      const minutes=+$('sessionMinutes').value;
      const pick=Library.sessionEnd(b,queue,state.rate,minutes);
      $('sessionSuggestion').textContent=minutes>0?(pick.boundary?'Chapter boundary':'Timed stop')+' at '+clock(pick.end)+' · '+clock((pick.end-b.pos)/state.rate)+' of listening at '+state.rate+'×':'Enter a listening time.';
    };
    $('sessionMinutes').oninput=suggest;suggest();
  };
  if($('sleepRecover'))$('sleepRecover').onclick=()=>{
    const end=b.pos,start=Math.min(b.sleepStart,end);
    const choices=[...new Set([start,...queue.map(c=>c.at).filter(at=>at>start&&at<end),...[5,10,15,30,45,60].map(m=>end-m*60*state.rate).filter(t=>t>start)])].sort((a,c)=>a-c);
    modal('Find my place','<p>Pick a spot from your last timer. You can undo the jump in the player.</p><div class="codex">'+choices.map((t,i)=>
      '<button type="button" class="secondary" data-recover="'+i+'">'+clock(t)+' · '+(i?esc(queue.findLast(c=>c.at<=t)?.title||b.title):'Timer started')+'</button>').join('')+'</div>');
    for(const btn of dialog.querySelectorAll('[data-recover]'))btn.onclick=()=>{dialog.close();clearSleep();jumpTo(b,choices[+btn.dataset.recover]);};
  };
  for(const key of ['fadeSleep','bedBookmark'])$(key).onchange=e=>{state[key]=e.target.checked;saved();};
  $('bedtime').onclick=e=>{
    const n=e.target.closest('[data-min]')?.dataset.min;
    if(n!=null)setSleep(n==='chapter'?n:+n);
  };
  tickSleep();
}
function listenAction(action,el,b){
  switch(action){
    case 'upNext':queueDialog();break;
    case 'playQueued':playQueued(b);break;
    case 'queueSeries':{
      const group=Library.seriesGroups(state.books).find(g=>g.books.includes(b));
      const count=enqueue(group.books.filter(item=>!item.done&&!item.dnf&&item!==current()));
      if(count)queueDialog();else toast('No more unfinished volumes to queue.');
      break;
    }
    case 'enqueue':case 'unqueue':{
      const editing=dialog.open&&$('lineup');
      if(action==='enqueue'){
        if(!enqueue([b])){toast('This book is already playing or queued.');break;}
      }else{dequeue(b.id);saved();}
      if(editing)queueDialog();
      else{dialog.close();toast(action==='enqueue'?'Added to play queue':'Removed from play queue');}
      break;
    }
    case 'moveEarlier':case 'moveLater':{
      const ids=state.upNext,i=ids.indexOf(b.id),j=i+(action==='moveEarlier'?-1:1);
      if(i>=0&&ids[j]){[ids[i],ids[j]]=[ids[j],ids[i]];saved();queueDialog();}
      break;
    }
    case 'compact':toggleMini();break;
    case 'sleep':sleepDialog();break;
    case 'ambience':sceneDialog();break;
    case 'findText':findText();break;
    default:return false;
  }
  return true;
}

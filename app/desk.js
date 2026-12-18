'use strict';

const Desk=(()=>{
  // Use calendar days, including today. Midnight offsets can change across DST.
  const day=d=>Date.parse(d+'T00:00:00Z')/86400000;
  const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(day(d))&&
    new Date(day(d)*86400000).toISOString().slice(0,10)===d;
  function validate(plan,duration){
    if(plan&&valid(plan.by)&&valid(plan.day)&&Number.isFinite(plan.start)&&plan.start>=0&&plan.start<=duration)
      return {by:plan.by,day:plan.day,start:plan.start};
  }
  function pace(b,plan,today,speed){
    const days=day(plan.by)-day(today)+1;
    const start=plan.day===today?plan.start:b.pos;
    const target=start+(b.duration-start)/Math.max(1,days);
    return {days,target,left:Math.max(0,b.duration-b.pos)/speed,
      today:Math.max(0,target-b.pos)/speed,
      progress:target<=start?1:Math.min(1,Math.max(0,(b.pos-start)/(target-start)))};
  }
  function search(books,query,kind,id){
    const words=query.toLowerCase().trim().split(/\s+/);
    const rows=[];
    for(const b of books){
      if(id&&b.id!==id)continue;
      for(const m of b.bookmarks||[]){
        if(kind==='note'&&!m.note||kind==='excerpt'&&!m.excerpt||kind==='audio'&&m.excerpt)continue;
        const text=[b.title,b.author,b.series,b.narrator,m.chapter,m.note,m.excerpt].join(' ').toLowerCase();
        if(words.every(word=>text.includes(word)))rows.push({b,m});
      }
    }
    return rows.sort((a,b)=>(b.m.created||0)-(a.m.created||0)||a.b.title.localeCompare(b.b.title)||a.m.at-b.m.at);
  }
  return {validate,pace,search};
})();
if(typeof module!=='undefined')module.exports=Desk;

function refreshPlan(b){
  const day=Library.dayKey(new Date());
  if(b.plan.day!==day)Object.assign(b.plan,{day,start:b.pos});
}
function planTime(seconds){
  if(seconds<=0)return '0 min';
  if(seconds<60)return Math.ceil(seconds)+' sec';
  const minutes=Math.ceil(seconds/60);
  return minutes<60?minutes+' min':Math.floor(minutes/60)+' hr'+(minutes%60?' '+minutes%60+' min':'');
}
function plannedRate(b){return b.speed||state.defaultRate||1;}
function planSummary(b,plan){
  const rate=plannedRate(b);
  const pace=Desk.pace(b,plan,Library.dayKey(new Date()),rate);
  const date=new Date(plan.by+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
  const message=pace.days<=0?'Deadline passed':pace.days===1?'Due today':pace.days+' days including today';
  return `<div class="pace">
    <small>${message} · ${date}</small>
    <strong>${pace.today?planTime(pace.today)+' left today':'Today’s target reached'}</strong>
    <progress max="1" value="${pace.progress}" aria-label="Today’s target"></progress>
    <span>Listen to ${clock(Math.ceil(pace.target))} · ${planTime(pace.left)} left at ${rate}×</span>
  </div>`;
}
function listeningPlan(b,back=()=>details(b)){
  const today=Library.dayKey(new Date());
  const after=days=>{
    const date=new Date(today+'T12:00:00');
    date.setDate(date.getDate()+days-1);
    return Library.dayKey(date);
  };
  if(b.plan)refreshPlan(b);
  modal('Listening plan',`<div id="planner">
    <div class="planHeading">${cover(b)}<div><h3>${esc(b.title)}</h3><small>${esc(b.author)}</small></div></div>
    <label>Finish by <input type="date" id="deadline" min="${today}" max="9999-12-31" value="${b.plan?.by||after(7)}" required></label>
    <div class="deskChoices">${[[1,'Today'],[7,'7 days'],[14,'14 days'],[30,'30 days']].map(([n,label])=>`<button type="button" data-days="${n}">${label}</button>`).join('')}</div>
    <div id="pacePreview" data-pace="${esc(b.id)}"></div>
    <p>Pagewave splits the remaining audio across the days left. Your target follows your place in the recording, including skips and rewinds.</p>
    </div>`,'Save plan',()=>{
      if(b.done){toast('This book is already finished.');return;}
      b.plan=draft();saved();back();return false;
    });
  const input=$('deadline');
  const draft=()=>b.plan?.by===input.value?b.plan:{by:input.value,day:today,start:b.pos};
  function preview(){
    if(!$('pacePreview'))return;
    $('pacePreview').innerHTML=input.value?planSummary(b,draft()):'Choose a finish date.';
    for(const btn of dialog.querySelectorAll('[data-days]'))btn.setAttribute('aria-pressed',after(+btn.dataset.days)===input.value);
  }
  for(const btn of dialog.querySelectorAll('[data-days]'))btn.onclick=()=>{input.value=after(+btn.dataset.days);preview();};
  input.oninput=preview;
  $('pacePreview').refreshPace=preview;
  const actions=dialog.querySelector('.actions');
  actions.querySelector('.secondary').removeAttribute('data-do');
  actions.querySelector('.secondary').onclick=back;
  if(b.plan){
    actions.insertAdjacentHTML('afterbegin','<button type="button" id="clearPlan">Remove plan</button>');
    $('clearPlan').onclick=()=>{delete b.plan;saved();back();};
  }
  preview();
}
function openDesk(view={tab:'marks',q:'',kind:'',id:'',limit:40}){
  const library=[...state.books].sort((a,b)=>Library.compare(a.title,b.title));
  const options=books=>books.map(b=>`<option value="${esc(b.id)}">${esc(b.title)} · ${esc(b.author)}</option>`).join('');
  const marks=view.tab==='marks';
  const available=library.filter(b=>!b.done);
  modal('Reading desk',`<div id="desk">
    <div class="deskChoices"><button type="button" data-desk="marks" aria-pressed="${marks}">${icon('bookmark')}Bookmarks</button>
    <button type="button" data-desk="plans" aria-pressed="${!marks}">${icon('calendar')}Listening plans</button></div>
    ${marks?`<input id="deskQuery" type="search" placeholder="Search notes, passages, chapters or authors" aria-label="Search bookmarks">
      <div class="deskFilters"><select id="deskBook" aria-label="Book"><option value="">All books</option>${options(library.filter(b=>b.bookmarks?.length))}</select>
      <select id="deskKind" aria-label="Type"><option value="">All bookmarks</option><option value="note">With notes</option><option value="excerpt">EPUB passages</option><option value="audio">Audio only</option></select></div>`:
      available.length?`<div class="deskFilters"><select id="planBook" aria-label="Choose a book">${options(available)}</select><button class="secondary" type="button" id="addPlan">Plan a finish</button></div>`:''}
    <small id="deskCount" role="status"></small><div id="deskList"></div></div>`);
  const list=$('deskList');
  const back=()=>openDesk(view);
  for(const btn of dialog.querySelectorAll('[data-desk]'))btn.onclick=()=>{view.tab=btn.dataset.desk;back();};
  if(!marks){
    if($('addPlan')){
      if(current()&&!current().done)$('planBook').value=current().id;
      $('addPlan').onclick=()=>listeningPlan(book($('planBook').value),back);
    }
    const plans=available.filter(b=>b.plan).sort((a,b)=>a.plan.by.localeCompare(b.plan.by));
    list.innerHTML=plans.map((b,i)=>{
      refreshPlan(b);
      return `<div class="deskPlan">${cover(b)}<div><b>${esc(b.title)}</b><div data-pace="${esc(b.id)}">${planSummary(b,b.plan)}</div></div>
        <button type="button" data-plan="${i}" class="icon" title="Adjust plan">${icon('edit')}</button>
        <button type="button" class="icon" data-do="play" data-id="${b.id}" title="Play or pause">${icon(isPlaying(b)?'pause':'play')}</button></div>`;
    }).join('')||'<p>Choose an unfinished book and set a date to see how long to listen each day.</p>';
    for(const btn of list.querySelectorAll('[data-plan]'))btn.onclick=()=>listeningPlan(plans[btn.dataset.plan],back);
    for(const el of list.querySelectorAll('[data-pace]'))el.refreshPace=()=>{
      const b=book(el.dataset.pace);
      if(b?.plan)el.innerHTML=planSummary(b,b.plan);
      else back();
    };
    return;
  }
  const query=$('deskQuery'),byBook=$('deskBook'),kind=$('deskKind');
  query.value=view.q;byBook.value=view.id;kind.value=view.kind;
  function draw(){
    Object.assign(view,{q:query.value,id:byBook.value,kind:kind.value});
    const results=Desk.search(library,view.q,view.kind,view.id);
    $('deskCount').textContent=results.length+' bookmark'+(results.length===1?'':'s');
    list.innerHTML=results.slice(0,view.limit).map(({b,m},i)=>`<div class="deskMark" data-index="${i}">
      <button type="button" data-open="jump" title="Return to this bookmark with playback paused">${cover(b)}
      <span><b>${esc(b.title)}</b><small>${esc(b.author)} · ${esc(m.chapter)} · ${clock(m.at)}</small>
      ${m.excerpt?'<q>'+esc(m.excerpt)+'</q>':''}${m.note?'<em>'+esc(m.note)+'</em>':''}</span></button>
      <div><button class="icon" type="button" data-open="edit" title="Edit note">${icon('edit')}</button>
      ${m.excerpt||m.note?'<button class="icon" type="button" data-open="card" title="Create quote card">'+icon('card')+'</button>':''}</div></div>`).join('')||
      (view.q||view.kind||view.id?'<p>No matches. Try another search or filter.</p>':'<p>Press Ctrl+B as you listen to save a bookmark. Select a passage in the EPUB first to include it.</p>');
    if(results.length>view.limit)list.insertAdjacentHTML('beforeend','<button type="button" class="secondary" id="moreMarks">Show more</button>');
    list.onclick=e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      if(btn.id==='moreMarks'){view.limit+=40;draw();return;}
      const {b,m}=results[btn.closest('[data-index]').dataset.index];
      view.scroll=list.scrollTop;
      if(btn.dataset.open==='card')return quoteCard(b,m,back);
      if(btn.dataset.open==='edit')return modal('Bookmark note',field('Note','note',m.note,false),'Save',data=>{
        m.note=data.get('note').trim();SharedJournal.change(b,'put',m);saved();back();return false;
      });
      jumpMark(b,m).catch(()=>toast('Audio restored. Reattach the EPUB to read along.'));
    };
    list.scrollTop=view.scroll||0;
  }
  query.oninput=byBook.onchange=kind.onchange=()=>{view.limit=40;view.scroll=0;draw();};
  draw();query.focus();
}

const cardPalettes={
  Tide:['#fbf2dc','#153e42','#c27635','#86b7af','#3c8688','#12545d'],
  Midnight:['#141e38','#fff3d7','#eabf79','#385573','#253955','#10172f'],
  Rose:['#f9e8e3','#55243a','#ac4f48','#e99f86','#b9555b','#78314c']
};
function drawCard(canvas,b,m,theme,note,stamp){
  const c=canvas.getContext('2d');
  const [paper,ink,gold,far,near,front]=cardPalettes[theme];
  c.fillStyle=paper;c.fillRect(0,0,1440,1800);
  c.textAlign='center';c.textBaseline='middle';
  c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(54,54,1332,1692);
  function print(text,font,y,colour,width=1160){
    c.font=font;c.fillStyle=colour;c.fillText(text,720,y,width);
  }
  function star(x,y,r){
    c.fillStyle=gold;c.beginPath();c.moveTo(x,y-r);
    c.quadraticCurveTo(x,y,x+r*.72,y);c.quadraticCurveTo(x,y,x,y+r);
    c.quadraticCurveTo(x,y,x-r*.72,y);c.quadraticCurveTo(x,y,x,y-r);c.fill();
  }
  star(190,185,28);star(240,136,13);star(1250,185,28);star(1200,136,13);
  print(note?'M Y   N O T E':'“',note?'600 40px Segoe UI':'250px Georgia',note?192:247,gold);
  const text=(note?m.note:m.excerpt).trim();
  // Wrap long unbroken words too. Fit the complete passage before drawing it.
  let size=94,lines;
  for(;size>=28;size-=2){
    c.font=size+'px Georgia';
    lines=[];
    let line='';
    for(const token of text.split(/\s+/)){
      if(line&&c.measureText(line+' '+token).width>1140){lines.push(line);line='';}
      if(line)line+=' ';
      for(const char of token){
        if(c.measureText(line+char).width>1140){lines.push(line);line='';}
        line+=char;
      }
    }
    if(line)lines.push(line);
    if(lines.length*size*1.32<=820)break;
  }
  if(size<28)throw Error('This text is too long for a card. Try a shorter passage.');
  lines.forEach((line,i)=>print(line,size+'px Georgia',696+(i-(lines.length-1)/2)*size*1.32,ink));
  c.fillStyle=gold;c.fillRect(535,1169,140,3);c.fillRect(765,1169,140,3);star(720,1170,26);
  print(b.title,'bold 54px Georgia',1260,ink);
  print(b.author||'Unknown author','41px Segoe UI',1336,ink);
  if(stamp)print(m.chapter+'   ·   '+clock(m.at),'34px Segoe UI',1413,gold);
  c.fillStyle=gold;c.beginPath();c.arc(720,1650,119,0,Math.PI*2);c.fill();
  star(322,1504,17);star(1048,1525,23);star(1110,1476,11);
  for(const [i,colour] of [far,near,front].entries()){
    c.beginPath();
    for(let x=0;x<=1440;x+=4){
      const y=1608+i*57+Math.sin(x/171+2*i)*38+Math.cos(x/98+i)*18;
      if(!x)c.moveTo(x,y);else c.lineTo(x,y);
    }
    c.lineTo(1440,1800);c.lineTo(0,1800);c.closePath();c.fillStyle=colour;c.fill();
  }
}
function quoteCard(b,m,back){
  modal('Quote card',`<div id="cardEditor">
    <canvas width="1440" height="1800" id="quotePreview" aria-label="Quote card preview"></canvas>
    <div class="cardControls"><h4>Text</h4>
    <select id="cardText" aria-label="Card text">${m.excerpt?'<option value="quote">EPUB passage</option>':''}${m.note?'<option value="note">My note</option>':''}</select>
    <h4>Colour</h4>${Object.entries(cardPalettes).map(([name,p])=>`<button type="button" data-palette="${name}"><i style="background:linear-gradient(135deg,${p[0]} 45%,${p[2]} 45% 60%,${p[5]} 60%)"></i>${name}</button>`).join('')}
    <label><input type="checkbox" id="cardTime" checked> Chapter and time</label>
    <small>1440 × 1800 PNG · Saved on this PC</small></div>
    </div><div id="cardResult" role="status"></div>
    <div class="actions"><button class="secondary" type="button" id="cardBack">Back</button><button class="primary" type="button" id="saveCard">${icon('download')}Save PNG</button></div>`);
  let palette='Tide';
  const canvas=$('quotePreview'),save=$('saveCard'),result=$('cardResult'),buttons=dialog.querySelectorAll('[data-palette]');
  function paint(){
    result.textContent='';
    for(const el of buttons)el.setAttribute('aria-pressed',el.dataset.palette===palette);
    try{
      drawCard(canvas,b,m,palette,$('cardText').value==='note',$('cardTime').checked);
      canvas.setAttribute('aria-label',$('cardText').value==='note'?m.note:m.excerpt);
      save.disabled=false;
    }catch(err){result.textContent=err.message;save.disabled=true;}
  }
  for(const el of buttons)el.onclick=()=>{palette=el.dataset.palette;paint();};
  $('cardTime').onchange=$('cardText').onchange=paint;
  $('cardBack').onclick=back;
  save.onclick=async()=>{
    save.disabled=true;result.textContent='';
    try{
      if(await call('saveCard',{png:canvas.toDataURL('image/png').split(',')[1]}))result.textContent='PNG saved to your PC.';
    }catch(err){result.textContent=err.message;}
    finally{save.disabled=false;}
  };
  paint();
}

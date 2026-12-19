'use strict';

// Keep completion history across replays. A title contributes once per calendar year.
function completeBook(b){
  delete b.plan;
  if(state.trackingPaused)return;
  const key=Library.dayKey(new Date());
  const finishes=state.activity.completed[b.id]??={};
  finishes[key.slice(0,4)]??=key;
}
function undoCompletion(b){
  if(state.trackingPaused)return;
  const record=state.activity.completed[b.id];
  if(record)delete record[new Date().getFullYear()];
}
function finishField(b){
  if(!b.done)return '';
  const when=Library.finishDate(state.activity,b.id);
  return '<label class="field">Finished on<input name="finishedOn" type="date" min="1000-01-01" max="'+
    Library.dayKey(new Date())+'" value="'+esc(when)+'" '+(when?'required':'')+'>'+
    '<small>'+(AbsShelf.linked(b)?'Syncs with this Audiobookshelf account. Review conflicting dates in Connections.':'Latest finish for this profile. Changes your reading statistics only.')+'</small></label>';
}
function saveFinishField(b,data){
  if(!b.done||!data.has('finishedOn'))return true;
  const before=Library.finishDate(state.activity,b.id),value=data.get('finishedOn');
  const error=Library.changeFinishDate(state.activity,b.id,value);
  if(!error){
    if(before!==value&&AbsShelf.linked(b))AbsShelf.dateEdited(b);
    return true;
  }
  const field=dialog.querySelector('[name=finishedOn]');
  field.setCustomValidity(error);field.reportValidity();field.oninput=()=>field.setCustomValidity('');
  return false;
}
let statsYear=new Date().getFullYear();
function listeningTime(seconds){
  if(seconds>0&&seconds<1)return 'Under 1 sec';
  if(seconds<60)return Math.floor(seconds)+' sec';
  return (seconds>=3600?Math.floor(seconds/3600)+' hr ':'')+Math.floor(seconds/60%60)+' min';
}
function progressLine(label,value,goal,formatted,unit){
  const target=goal?'<small>of '+goal+' '+unit+'</small>':'';
  return '<div class="goal"><span>'+(goal?'<svg viewBox="0 0 36 36" class="jrGoal" aria-hidden="true"><circle cx="18" cy="18" r="15"/><circle cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="'+Math.min(100,value*100/goal)+' 100"/></svg>':'')+label+'</span><div><strong>'+formatted+'</strong> '+target+'</div>'+
    (goal?'<progress aria-label="'+label+' goal" max="'+goal+'" value="'+Math.min(goal,value)+'"></progress><small>'+
      (value>=goal?'Goal reached':Math.floor(value/goal*100)+'% of goal')+'</small>':'<small>No goal set</small>')+'</div>';
}
function trackingSettings(){
  modal('Reading statistics',`<div class="tracking">
    <label><input id="countTime" type="checkbox" ${state.trackingPaused?'':'checked'}>Record listening time and finished books</label>
    <p>Turn this off while testing. Pagewave still saves your place, bookmarks and library changes. Sessions you skip won’t be added later.</p>
    <button type="button" class="secondary" data-do="annualGoals">${icon('edit')}Annual goals for ${new Date().getFullYear()}</button>
    <button type="button" class="secondary" data-jr="manage">Shared statistics</button>
    <button type="button" data-do="resetStats">Reset statistics…</button>
    <p>Clear this profile’s listening history, streaks and completion totals for every year. Manage Pi history separately under Devices. Keep your annual goals and your library.</p>
    </div><div class="actions"><button type="button" class="primary" data-do="close">Done</button></div>`);
  $('countTime').onchange=e=>{
    measurePlayback(true);
    state.trackingPaused=!e.target.checked;
    measurePlayback();
    saved();
    if(page==='stats')showStatistics();
  };
}
function confirmReset(){
  modal('Reset all statistics?',`<p>Listening time, streaks and recorded finishes for every year will be erased. This can’t be undone.</p>
    <p class="resetNote">Your books, finished status, listening positions, ratings, bookmarks and goals will stay as they are.</p>
    <label class="turnChoice"><input type="checkbox" name="pause" ${state.trackingPaused?'checked':''}>Keep tracking paused after reset</label>`,'Reset statistics',data=>{
    measurePlayback(true);
    state.activity={days:{},completed:{},earlier:[],goals:state.activity.goals};
    for(const b of [...state.books,...(state.absHidden||[])])if(b.done&&b.absId)b.absFinish={reset:true};
    state.trackingPaused=data.has('pause');
    state.journeyFrame=state.journeySky=false;
    document.body.classList.remove('jrFrame','jrBackdrop');
    statsYear=new Date().getFullYear();
    journeyMonth=journeyDay=null;
    measurePlayback();
    toast(state.trackingPaused?'Statistics reset. Tracking is paused.':'Statistics reset.');
  });
}
let journeyMonth=null,journeyDay=null,journeySort='latest';
// Reuse the formatters across calendar refreshes during listening.
const journeyDates={};
function monthName(i,style='long'){
  const format=journeyDates[style]??=new Intl.DateTimeFormat('en-GB',{month:style});
  return format.format(new Date(statsYear,i,1));
}
function showStatistics(){
  const container=$('collection');
  container.className='statistics';
  const {days,completed,goals}=state.activity;
  const years=new Set([new Date().getFullYear(),...Object.keys(days).map(k=>+k.slice(0,4)),
    ...Object.values(completed).flatMap(record=>Object.keys(record).map(Number)),...Object.keys(goals).map(Number)]);
  if(!years.has(statsYear))statsYear=new Date().getFullYear();
  container.innerHTML=`<div class="statHeading">
    <select id="statYear" aria-label="Statistics year">${[...years].sort((a,b)=>b-a).map(y=>'<option '+(y===statsYear?'selected':'')+'>'+y+'</option>').join('')}</select>
    <button data-do="tracking">${icon('settings')}${state.trackingPaused?'Tracking paused':'Tracking'}</button>
    <button data-do="wrapped" title="Monthly and yearly recap cards">Wrapped</button>
    <button data-do="passport" title="Stamps, achievements and trophy cabinet">${icon('chapters')}Passport</button>
    <button class="secondary" data-do="goals">${icon('edit')}Annual goals</button></div>
    <nav class="ixTabs" id="jrNav" aria-label="Statistics views"></nav>
    <div id="jrDetail"></div><div id="activity">
      <section class="goals"><div id="goalLines"></div><div class="coastline" aria-hidden="true"></div></section>
      <div class="streaks"></div>
      <div id="jrOverview"></div>
      <div class="history">
        <section class="yearGraph"><h3>Listening by month</h3><p id="yearNote"></p>
          <div class="months">${Array.from({length:12},(_,i)=>`<button data-month="${i}"><span class="bar"><i></i></span><small>${monthName(i,'short')}</small></button>`).join('')}</div>
        </section>
        <section class="dayGraph"><h3 id="monthLabel"></h3><p id="monthNote"></p>
          <div class="calendar"></div>
          <div class="calendarKey"><span data-level="1">Under 30m</span><span data-level="2">30m+</span><span data-level="3">1h+</span><span>Finished</span></div>
          <p id="dayNote" aria-live="polite"></p>
        </section>
      </div>
      <section id="journeyBooks"><div class="trailHeading"><h3>Books you finished</h3>
        <select id="finishFilter" aria-label="Filter finished books by month"><option value="">All year</option>${Array.from({length:12},(_,i)=>`<option value="${i}">${monthName(i)}</option>`).join('')}</select>
        <select id="finishSort" aria-label="Order finished books"><option value="latest">Latest first</option><option value="earliest">Earliest first</option><option value="rated">Highest rated</option></select></div>
        <div id="finishList"></div></section>
      <p class="totals"></p>
    </div>`;
  $('statYear').onchange=e=>{
    statsYear=+e.target.value;ReadingJourney.render();
    journeyMonth=journeyDay=null;
    refreshStatistics();
  };
  $('finishSort').value=journeySort;
  $('finishSort').onchange=e=>{journeySort=e.target.value;refreshStatistics();};
  const chooseMonth=m=>{
    journeyMonth=m;
    journeyDay=null;
    refreshStatistics();
  };
  $('finishFilter').onchange=e=>chooseMonth(e.target.value===''?null:+e.target.value);
  container.querySelector('.months').onclick=e=>{
    const btn=e.target.closest('[data-month]');
    if(btn)chooseMonth(journeyMonth===+btn.dataset.month?null:+btn.dataset.month);
  };
  container.querySelector('.calendar').onclick=e=>{
    const btn=e.target.closest('[data-day]');
    if(btn){
      journeyDay=journeyDay===+btn.dataset.day?null:+btn.dataset.day;
      refreshStatistics();
    }
  };
  ReadingJourney.render();
  refreshStatistics();
}
function refreshStatistics(){
  const panel=$('activity');
  if(!panel)return;
  const {months,seconds,active,finished,distinct,total}=Library.readingYear(state.activity,statsYear);
  const goal=state.activity.goals[statsYear]||{};
  const streak=Library.streaks(state.activity.days);
  $('goalLines').innerHTML=progressLine('Books finished',finished.length,goal.books,finished.length,'books')+
    progressLine('Listening time',seconds/3600,goal.hours,listeningTime(seconds),'hours');
  const currentYear=statsYear===new Date().getFullYear();
  panel.querySelector('.streaks').innerHTML=`
    <div>${icon('phones')}<strong>${active}</strong>listening ${active===1?'day':'days'}</div>
    <div>${icon('waves')}<strong>${streak.current}</strong>day streak</div>
    <div>${icon('star')}<strong>${streak.longest}</strong>best streak</div>`;
  panel.querySelector('.totals').textContent=`All time · ${listeningTime(total)} listened · ${distinct} distinct ${distinct===1?'book':'books'} finished`;

  const peak=Math.max(...months.map(m=>m.seconds));
  const best=months.findIndex(m=>m.seconds===peak);
  const monthIndex=journeyMonth??(currentYear?new Date().getMonth():best);
  const month=months[monthIndex];
  $('yearNote').textContent=peak?`Most listening in ${monthName(best)} · ${listeningTime(peak)}`:
    state.trackingPaused?'Tracking is paused.':'Play a book to start tracking your time.';
  for(const btn of panel.querySelectorAll('[data-month]')){
    const i=+btn.dataset.month,m=months[i];
    const label=`${monthName(i)} · ${listeningTime(m.seconds)} · ${m.finishes.length} finished`;
    btn.title=label;
    btn.setAttribute('aria-label',label);
    btn.setAttribute('aria-pressed',i===journeyMonth);
    btn.classList.toggle('shown',i===monthIndex);
    btn.querySelector('i').style.height=(m.seconds?Math.max(4,m.seconds/peak*100):0)+'%';
  }
  $('monthLabel').textContent=monthName(monthIndex);
  $('monthNote').textContent=`${listeningTime(month.seconds)} · ${month.active} active ${month.active===1?'day':'days'} · ${month.finishes.length} finished`;
  const calendar=panel.querySelector('.calendar');
  if(calendar.dataset.key!==month.days[0].key){
    calendar.dataset.key=month.days[0].key;
    const offset=(new Date(statsYear,monthIndex,1).getDay()+6)%7;
    calendar.innerHTML=Array.from('MTWTFSS',letter=>`<span>${letter}</span>`).join('')+
      month.days.map((day,i)=>`<button data-day="${i}" ${i===0?'style="grid-column:'+(offset+1)+'"':''}>${i+1}</button>`).join('');
  }
  function dayLabel(day){
    const format=journeyDates.day??=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short'});
    const date=format.format(new Date(day.key+'T12:00:00'));
    return `${date} · ${listeningTime(day.seconds)}${day.finishes.length?' · '+day.finishes.length+' finished':''}`;
  }
  for(const btn of calendar.querySelectorAll('button')){
    const i=+btn.dataset.day,day=month.days[i];
    btn.title=dayLabel(day);
    btn.setAttribute('aria-label',btn.title);
    btn.setAttribute('aria-pressed',i===journeyDay);
    btn.dataset.level=day.seconds>=3600?3:day.seconds>=1800?2:day.seconds>0?1:0;
    btn.classList.toggle('hasFinish',day.finishes.length>0);
  }
  const day=month.days[journeyDay];
  $('dayNote').textContent=day?dayLabel(day):'Pick a day to see your listening time.';
  $('finishFilter').value=journeyMonth??'';
  const entries=day?day.finishes:journeyMonth===null?finished:month.finishes;
  const trail=$('finishList'),key=JSON.stringify([statsYear,journeySort,journeyMonth,journeyDay,entries]);
  if(trail.dataset.key===key)return;
  trail.dataset.key=key;
  const books=new Map(state.books.map(b=>[b.id,b]));
  const cards=entries.slice().sort((a,b)=>{
    if(journeySort==='rated'){
      const diff=(books.get(b.id)?.rating||0)-(books.get(a.id)?.rating||0);
      if(diff)return diff;
    }
    return (journeySort==='earliest'?1:-1)*a.date.localeCompare(b.date);
  }).map(({id,date})=>{
    const b=books.get(id);
    if(!b)return '';
    const when=new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
    return `<button data-do="details" data-id="${esc(id)}" title="${esc(b.title)}">${cover(b)}
      <span><small>${when}${b.rating?`<b>${icon('star')}${b.rating}</b>`:''}</small>
      <strong>${esc(b.title)}</strong><small>${esc(b.author||'Unknown author')}</small></span></button>`;
  }).join('');
  const filtered=day||journeyMonth!==null;
  const scope=day?(journeyDay+1)+' '+monthName(monthIndex,'short'):monthName(monthIndex);
  const summary=filtered?`<button id="clearDates">${scope} · Show all year ${icon('close')}</button>`:'';
  const empty=entries.length?'These books are no longer in your library.':filtered?'No books finished in this period.':
    state.trackingPaused?'Tracking is paused. Turn it back on to record new finishes.':'Finish a book to see its cover and completion date here.';
  trail.innerHTML=summary+(cards?`<div class="finishTrail">${cards}</div>`:`<p>${empty}</p>`);
  if(filtered)$('clearDates').onclick=()=>{
    journeyMonth=journeyDay=null;
    refreshStatistics();
    $('finishFilter').focus({preventScroll:true});
  };
}
function editGoals(year=statsYear){
  const target=state.activity.goals[year]||{};
  function input(name,label){
    return '<label class="field">'+label+'<input type="number" min="1" step="1" max="10000" name="'+name+'" value="'+(target[name]||'')+'"></label>';
  }
  modal(year+' goals',input('hours','Listening hours')+input('books','Books to finish')+
    '<small>Leave a field empty to remove its goal.</small>','Save goals',data=>{
    state.activity.goals[year]={books:+data.get('books'),hours:+data.get('hours')};
  });
}

// This view never adds catalogue placeholders to the listening library.
const MissingBooks=(()=>{
  let view='',request=0,result=null,bound='',loading=false,error='';
  const account=()=>ownerActive()&&state.absSync?.account||'';
  const args=()=>({kind:'abs',account:account()});
  let epubReport=null,epubRequest=0;
  const reset=()=>{clearTimeout(epubTimer);epubFilter="all";request++;epubRequest++;epubReport=null;view=bound=error='';result=null;loading=false;};
  function tab(value,label){
    return '<button data-do="seriesView" data-view="'+value+'" aria-pressed="'+(view===value)+'">'+esc(label)+'</button>';
  }
  function tabs(){
    if(bound!==account())reset();
    return ownerActive()?'<div class="seriesViews" role="group" aria-label="Series view">'+tab('','My series')+
      '<button data-do="seriesView" data-view="missing" aria-pressed="'+!!view+'">Missing books</button></div>':'';
  }
  function redraw(){
    if(page==='series')showSeries($('search').value.trim().toLowerCase());
  }
  let checking=false,again=false,offline=false,watchEpoch=0;
  const transferStates=new Set(['queued','downloading','paused','stalled','checking','problem','arrived']);
  const schedule=seconds=>host.postMessage('liveDelay:'+seconds);
  let importJob=null,noticeKind='';
  function dismiss(){
    noticeKind='';
    $('importNotice').hidden=true;
    host.postMessage('clearImportAlert');
  }
  function stop(){
    importJob=null;watchEpoch++;again=false;offline=false;schedule(0);dismiss();
  }
  function openActivity(){
    if(!account()||switchingListener||document.querySelector('dialog[open]'))return;
    if(noticeKind==='source'){dismiss();navigate('all');findBook();return;}
    if(noticeKind==='cleanup'){
      dismiss();BookRequests.system(dialog,seriesApi(account()),null,null,'Cleanup');return;
    }
    dismiss();navigate('series');view='activity';load();
  }
  function notifyImport(outcome,title,detail=''){
    if(state.importAlerts===false)return;
    noticeKind=outcome;
    $('noticeActivity').textContent=outcome==='cleanup'?'Review cleanup':outcome==='source'?'Find a book':'View activity';
    if(outcome!=='ready'&&outcome!=='cleanup'&&outcome!=='source'&&outcome!=='verified')Edition.event(outcome==='imported'?'Import complete':'Import needs attention',title,'activityList');
    $('importHeading').textContent=({verified:'Recording checked',source:'Source available again',cleanup:'Ready for cleanup',ready:'Ready to import',imported:'Import complete',attention:'Import needs attention'})[outcome];
    $('importTitle').textContent=title;
    $('importDetail').textContent=detail;
    $('importDetail').hidden=!detail;
    $('importNotice').hidden=false;
    call('wizAlert',{outcome}).catch(()=>{}); // The in-app alert works if Windows silences banners.
  }
  function announceCleanup(info,id){
    if(!Array.isArray(info?.ids))return;
    if(!info.ids.length){
      if(noticeKind==='cleanup')dismiss();
      return;
    }
    const seen=state.cleanupNotices?.account===id?state.cleanupNotices.seen:[];
    if(state.importAlerts===false||noticeKind||!info.ids.some(k=>!seen.includes(k)))return;
    state.cleanupNotices={account:id,seen:[...new Set([...seen,...info.ids])].slice(-500)};
    saved();
    notifyImport('cleanup',info.ids.length+' verified duplicate'+(info.ids.length===1?'':'s')+' · '+diskSize(info.size),'Library copies stay. Review before removing.');
  }
  function announce(rows,id){
    const ready=rows.filter(r=>r.ready&&r.book!==importJob?.book);
    const seen=state.importNotices?.account===id?state.importNotices.seen:[];
    const fresh=ready.filter(r=>!seen.includes(r.transfer));
    const banner=$('importNotice');
    if((!ready.length&&noticeKind==='ready')||state.importAlerts===false){
      if(!banner.hidden)dismiss();
    }
    if(!fresh.length)return;
    state.importNotices={account:id,seen:[...new Set([...seen,...fresh.map(r=>r.transfer)])].slice(-500)};
    saved();
    notifyImport('ready',fresh.length===1?fresh[0].title:fresh.length+' recordings');
  }
  function repaint(){
    const active=document.activeElement,container=$('collection');
    const buttons=[...container.querySelectorAll('button,input')];
    const index=buttons.indexOf(active),top=container.scrollTop;
    redraw();
    container.scrollTop=top;
    if(index>=0){
      const options=[...container.querySelectorAll('button,input')];
      const match=options.find(el=>el.dataset.do===active.dataset.do&&el.dataset.book===active.dataset.book&&
        el.dataset.view===active.dataset.view&&el.dataset.op===active.dataset.op&&el.id===active.id);
      (match||options[index])?.focus({preventScroll:true});
    }
  }
  async function watch(){
    const id=account(),epoch=watchEpoch;
    if(!id||switchingListener){stop();return;}
    if(checking){again=true;return;}
    schedule(0);
    if($('listenerPanel').open){schedule(10);return;}
    checking=true;
    let delay=30;
    const current=()=>id===account()&&epoch===watchEpoch&&!switchingListener;
    try{
      const data=await call('wizRelease',{...args(),action:'activity'});
      if(!current()||$('listenerPanel').open)return;
      if(data?.paired===false||data?.linked===false){Edition.transfers([]);delay=0;dismiss();return;}
      if(data?.state!=='activity')throw new Error('Activity unavailable');
      const library=new Set(state.books.filter(b=>b.absKey===id&&!b.absUnavailable).map(b=>b.absId));
      const rows=data.rows.filter(r=>r.single||r.anchors.some(item=>library.has(item)));
      const discoveries=(data.discoveries||[]).filter(b=>library.has(b.anchor));
      if(discoveries.length)SeriesPicker.tagExact(discoveries,seriesApi(id));
      Edition.transfers(rows);
      const running=rows.some(r=>transferStates.has(r.status));
      delay=running?4:8;
      if(!running&&!(page==='series'&&view==='activity'))delay=30;
      announce(rows,id);
      if(state.importAlerts!==false&&data.reviews?.length){
        const seen=state.reviewNotices?.account===id?state.reviewNotices.seen:[];
        const complete=data.reviews.filter(r=>!seen.includes(r.id)&&rows.some(b=>b.ready&&b.book===r.book));
        if(complete.length&&(!noticeKind||noticeKind==='ready')){
          state.reviewNotices={account:id,seen:[...seen,...complete.map(r=>r.id)].slice(-100)};
          saved();
          notifyImport('verified',complete.length===1?complete[0].title:complete.length+' recordings',
            complete.some(r=>r.warning)?'Review the warnings in Activity.':'Open Activity to approve the import.');
        }
      }
      announceCleanup(data.cleanup,id);
      if(!noticeKind&&state.importAlerts!==false&&data.recoveries?.length){
        const seen=state.sourceNotices?.account===id?state.sourceNotices.seen:[];
        const fresh=data.recoveries.filter(r=>!seen.includes(r.id));
        if(fresh.length){
          state.sourceNotices={account:id,seen:[...seen,...fresh.map(r=>r.id)].slice(-100)};
          saved();
          notifyImport('source',fresh.map(r=>r.source).join(', '),'Review saved recordings in Find a book. No automatic retry.');
        }
      }
      const wasOffline=offline;offline=false;
      if(!view||!result?.paired||bound!==id)return;
      const byBook=new Map(rows.map(r=>[r.book,r]));
      const singles=rows.filter(r=>r.single);
      const singlesChanged=JSON.stringify(result.singles||[])!==JSON.stringify(singles);
      result.singles=singles;
      const found=JSON.stringify(result.discoveries||[])!==JSON.stringify(discoveries);
      result.discoveries=discoveries;
      let changed=wasOffline||found||singlesChanged,removed=false;
      for(const edition of result.editions)for(const b of edition.books){
        const live=byBook.get(b.book);
        if(live){
          if(b.status!==live.status||JSON.stringify(b.transfer)!==JSON.stringify(live))changed=true;
          b.status=live.status;b.transfer=live;
        }else if(b.transfer)removed=true;
      }
      if(removed&&!dialog.open){load();return;}
      if(changed)repaint();
    }catch{
      if(current()){
        const paint=!offline&&view&&result?.paired;
        if(!offline)Edition.event('Activity unavailable','Check the Wizarrd connection.','connect');
        offline=true;delay=20;
        if(paint)repaint();
      }
    }finally{
      checking=false;
      if(again){again=false;watch();}
      else if(current())schedule(delay);
    }
  }
  host.addEventListener('message',({data})=>{
    if(data.type==='activityTick')watch();
    if(data.type==='showActivity')openActivity();
  });
  function transferMeter(t){
    if(!t||!transferStates.has(t.status)||!Number.isFinite(t.progress))return '';
    const pct=Math.min(100,Math.floor(t.progress*100));
    const sizes=t.size?diskSize(t.progress*t.size)+' of '+diskSize(t.size):'';
    const speed=!offline&&t.live&&t.speed>0&&t.status==='downloading';
    const eta=speed&&t.size?Math.ceil((1-t.progress)*t.size/t.speed):0;
    const info=[sizes,speed&&diskSize(t.speed)+'/s',eta>0&&duration(eta)+' left',
      (offline||!t.live)&&t.status!=='arrived'&&'Last known progress'].filter(Boolean).join(' · ');
    return '<div class="transferMeter"><progress max="1" value="'+t.progress+'" aria-label="Download progress"></progress><strong>'+pct+'%</strong></div>'+
      (info?'<small>'+esc(info)+'</small>':'');
  }
  $('noticeActivity').onclick=openActivity;
  $('dismissImport').onclick=dismiss;
  $('collection').addEventListener('change',e=>{
    if(e.target.id!=='gapAlerts'||!account())return;
    state.importAlerts=e.target.checked;
    if(!state.importAlerts)dismiss();
    saved();
  });
  async function load(token=''){
    const seq=++request;
    bound=account();loading=true;error='';result=null;
    redraw();
    if(!bound){loading=false;return;}
    try{
      const data=await call('wizSeries',{...args(),token});
      if(seq===request&&bound===account()){
        result=data;
        if(data.paired){
          watch();
          if(view==='epubs')readEpubs();
        }else{
          if(view==='epubs')view='missing';
          stop();
        }
      }
    }catch(e){
      if(seq===request)error=e.message;
    }finally{
      if(seq===request){loading=false;redraw();}
    }
  }
  function link(){
    modal('Connect Wizarrd','<p>Use a dedicated Wizarrd API key. Pagewave reads series from port 8790 on your Audiobookshelf server. Only connect on a trusted network. HTTP sends this key unencrypted.</p>'+
      '<label class="field">API key<input name="token" type="password" required autocomplete="off" maxlength="64"></label>','Connect',data=>{
        dialog.querySelector('[name=token]').value='';
        load(data.get('token'));
      });
  }
  function pair(){
    modal('Pair downloads','<p>Use the pairing key from the Pagewave approval service on your Wizarrd server. Your series connection will still work without it.</p>'+
      '<label class="field">Pairing key<input name="pairing" type="password" autocomplete="off" required pattern="[0-9a-fA-F]{64}" maxlength="64"></label><p role="status" id="pairStatus"></p>',
      'Pair this PC',data=>{
        const status=$('pairStatus'),submit=dialog.querySelector('.primary');
        submit.disabled=true;
        status.textContent='Checking your connection…';
        call('wizRelease',{...args(),action:'ping',pairing:data.get('pairing')}).then(reply=>{
          if(!dialog.open||status!==$('pairStatus'))return;
          if(reply.state!=='paired')throw new Error('Pairing failed.');
          dialog.close();load();
        }).catch(e=>{status.textContent=e.message;submit.disabled=false;});
        dialog.querySelector('[name=pairing]').value='';
        return false;
      });
  }
  function importProblem(reply){
    if(reply.state==='blocked'&&reply.message)return reply.message;
    if(reply.state==='changed')return 'The review expired or the recording changed. Review it again in Activity.';
    if(reply.state==='busy')return 'Another import is in progress. Try again shortly.';
    return 'Couldn’t confirm the import. Refresh Activity before trying again.';
  }
  // A lost reply may still mean the server started. Only retry status reads.
  async function followImport(job,choice,current){
    const until=Date.now()+10*60*1000;
    let reply={state:'importing'},failures=0;
    if(choice){
      try{reply=await call('wizRelease',{...job,action:'approveImport',choice});}
      catch{ /* Check the original ticket below. */ }
    }
    while(current()&&['checking','importing'].includes(reply?.state)&&Date.now()<until){
      await new Promise(resolve=>setTimeout(resolve,1500*(1+failures)));
      if(!current())break;
      try{
        reply=await call('wizRelease',{...job,action:'importStatus'});
        failures=0;
      }catch{
        if(++failures>=3)break;
      }
    }
    return reply||{state:'uncertain'};
  }
  // The owner session owns the ticket. Closing the review or browsing away
  // must never stop tracking it or bring the listener back to Activity.
  async function trackImport(book,title,ticket,choice){
    if(importJob||!ticket||!bound||bound!==account()||switchingListener)return;
    const job=importJob={...args(),book,ticket};
    const current=()=>job===importJob&&job.account===account()&&!switchingListener;
    dialog.close();
    dismiss();
    repaint();
    const progress='Importing in the background · '+title;
    toast(progress);
    const reply=await followImport(job,choice,current);
    const active=current();
    if(job===importJob)importJob=null;
    if($('status').textContent===progress)$('status').hidden=true;
    if(!active)return;
    const ok=reply.state==='imported';
    const detail=ok?'Sync your library after Audiobookshelf scans the folder.':importProblem(reply);
    if(state.importAlerts!==false)notifyImport(ok?'imported':'attention',title,detail);
    else if(!ok)toast(detail,7000);
    if(page==='series'&&view==='activity'&&bound===job.account){
      if(!dialog.open){load();return;}
      repaint();
    }
    watch();
  }
  function reviewImport(book){
    const group=groups().find(g=>g.books.some(b=>b.book===book&&['verified','review'].includes(b.status)));
    if(!group||!result.paired||importJob||bound!==account())return;
    const seq=request;
    dialog.innerHTML='<section class="releaseSheet">'+dialogHeader('Review import')+
      '<div id="importPreview" tabindex="-1"></div></section>';
    dialog.showModal();
    const panel=$('importPreview');
    const current=()=>seq===request&&bound===account()&&page==='series'&&dialog.open&&panel===$('importPreview');
    const later='<button class="secondary" data-do="close">Later</button>';
    let ticket='',choice='',pending=false;
    let title=group.books.find(b=>b.book===book).title;
    function status(text,refresh=false){
      panel.innerHTML='<p role="status">'+esc(text)+'</p>'+(refresh?'<div class="actions"><button class="secondary" data-import="refresh">Refresh activity</button></div>':'');
    }
    function preview(d){
      title=d.title||title;
      const checks=[...d.checks].sort((a,b)=>Number(b.status==='warn')-Number(a.status==='warn'));
      const count=(n,unit)=>n+' '+unit+(n===1?'':'s');
      panel.innerHTML='<div class="releaseBook">'+cover(group.anchor)+'<div><small>'+esc(d.series||group.name)+
        (d.volume?' · #'+esc(d.volume):'')+'</small><h3>'+esc(d.title)+'</h3><span>'+esc(d.author||'Unknown author')+
        (d.narrator?' · Narrated by '+esc(d.narrator):'')+'</span></div></div>'+
        '<div class="releaseInfo"><strong>'+esc(d.release)+'</strong><span>'+esc(d.source||'Wizarrd')+' · '+diskSize(d.size)+' · '+
        count(d.audio,'audio track')+(d.files>d.audio?' · '+count(d.files-d.audio,'extra file'):'')+'</span></div>'+
        '<div class="importDestination"><small>New library folder</small><strong>'+esc(d.destination)+'</strong></div>'+
        '<details class="importChecks" '+(d.warning?'open':'')+'><summary>'+
        (d.warning?'Review before importing':count(checks.length,'check')+' passed')+'</summary><ul>'+
        checks.map(c=>'<li><strong>'+(c.status==='warn'?'Warning · ':'')+esc(c.name)+'</strong><span>'+esc(c.text)+'</span></li>').join('')+'</ul></details>'+
        (d.warning?'<label class="importAck"><input type="checkbox"> I’ve reviewed the warnings and want this recording.</label>':'')+
        '<div class="actions">'+later+'<button class="primary" data-import="approve" '+(d.warning?'disabled':'')+'>Approve import</button></div>';
      const check=panel.querySelector('input');
      if(d.cached)panel.querySelector('.importChecks').before(Object.assign(document.createElement('small'),{textContent:'Previous checks reused · files and destination rechecked.'}));
      if(check)check.onchange=()=>panel.querySelector('[data-import=approve]').disabled=!check.checked;
      panel.focus({preventScroll:true});
    }
    async function prepare(){
      pending=true;
      status('Checking the recording and destination…');
      const ask=action=>call('wizRelease',{...args(),book,action,ticket});
      try{
        let reply=await ask('reviewImport');
        ticket=reply.ticket;
        const until=Date.now()+10*60*1000;
        const progress=BookRequests.trackPanel();
        if(current()&&reply.state==='checking'){
          panel.replaceChildren(progress);
          const hide=document.createElement('button');
          hide.className='secondary';hide.textContent='Run in background';hide.onclick=()=>dialog.close();
          panel.append(hide);
        }
        while(current()&&reply.state==='checking'){
          progress.update(reply);
          if(Date.now()>until)throw new Error('The server is still busy. Refresh Activity shortly.');
          await new Promise(resolve=>setTimeout(resolve,550));
          if(!current())return;
          reply=await ask('importStatus');
        }
        if(!current())return;
        if(reply.state==='review'&&ticket&&reply.choice){
          choice=reply.choice;
          preview(reply.details);
        }else if(reply.state==='importing'&&ticket)trackImport(book,title,ticket);
        else if(reply.state==='imported'){
          dialog.close();load();
          toast('Imported. The book will appear after Audiobookshelf scans the folder.',7000);
        }else if(['blocked','changed','busy','uncertain'].includes(reply.state))status(importProblem(reply),true);
        else status('Couldn’t prepare the review. Check that the server supports import approvals.',true);
      }catch(e){if(current())status(e.message,true);}
      finally{pending=false;}
    }
    panel.onclick=e=>{
      const button=e.target.closest('[data-import]');
      if(!button||button.disabled||pending||!current())return;
      if(button.dataset.import==='refresh'){dialog.close();load();}
      else if(button.dataset.import==='approve'&&choice)trackImport(book,title,ticket,choice);
    };
    prepare();
  }
  function releases(book){
    const group=groups().find(g=>g.books.some(b=>b.book===book&&b.status==='missing'));
    if(!group||!result.paired)return;
    const item=group.books.find(b=>b.book===book);
    BookRequests.open(dialog,seriesApi(bound),()=>{openActivity();toast('Download queued. Review the import in Activity.');},item);
  }
  const pendingTransfers=new Set();
  function transferButtons(b){
    const t=b.transfer;
    if(offline||!result.paired||!t?.live||!t.control||!['paused','stalled','queued','downloading'].includes(t.status))return '';
    const button=(op,label,glyph='')=>'<button class="gapSearch" data-do="wizTransfer" data-book="'+esc(b.book)+
      '" data-op="'+op+'" aria-label="'+label+' download for '+esc(b.title)+'"'+
      (pendingTransfers.has(b.book)?' disabled':'')+'>'+glyph+label+'</button>';
    return '<div class="transferButtons">'+(t.status==='paused'?button('resume','Resume',icon('play')):
      button('pause','Pause',icon('pause')))+button('cancel','Cancel')+'</div>';
  }
  function manageTransfer(el){
    const {book,op}=el.dataset,id=account();
    const current=()=>!offline&&id&&id===account()&&bound===id&&result?.paired&&
      groups().flatMap(g=>g.books).find(b=>b.book===book)?.transfer;
    const t=current();
    if(!t?.live||!t.control||pendingTransfers.has(book)||!['pause','resume','cancel'].includes(op))return;
    async function send(){
      if(pendingTransfers.has(book))return;
      if(current()?.control!==t.control||switchingListener){
        toast('This download changed. Check Activity again.');
        watch();return;
      }
      pendingTransfers.add(book);
      repaint();
      let state;
      try{
        const reply=await call('wizRelease',{...args(),action:op+'Transfer',book,ticket:t.control});
        state=reply?.state;
      }catch{state='uncertain';}
      finally{pendingTransfers.delete(book);}
      if(id!==account()||switchingListener)return;
      const messages={paused:'Download paused.',resumed:'Download resumed.',cancelled:'Download cancelled. Partial files kept.',
        changed:'The download changed. Check Activity again.',busy:'The queue is busy. Try again shortly.'};
      toast(messages[state]||'Couldn’t confirm the change. Check Activity before trying again.');
      if(view&&bound===id){
        repaint();
        if(state==='cancelled'){load();return;}
      }
      watch();
    }
    if(op!=='cancel'){send();return;}
    modal('Cancel this download?','<p><strong>'+esc(t.title)+'</strong></p>'+
      '<p>Pagewave will remove the transfer and keep the partial files on the server. You can search for the book again manually. It won’t retry automatically.</p>',
      'Cancel download',()=>{dialog.close();send();return false;});
    const keep=dialog.querySelector('.actions .secondary');
    keep.textContent='Keep transfer';
    keep.focus();
  }
  async function findBook(){
      if(!ownerActive()||switchingListener)return;
      const id=account();
      if(!id)return modal('Find a book','<p>Connect Audiobookshelf and set up Wizarrd to search for books and series.</p><button type="button" class="primary" data-do="connections">Connections</button>');
      if(!result?.paired||bound!==id){
        // Read only the local pairing status. A catalogue search does not
        // require fetching the user's entire monitored series catalogue.
        let status;
        try{status=await call('wizStatus',args());}
        catch(e){toast(e.message);return;}
        if(id!==account()||switchingListener||dialog.open||($('libraryPages').hidden&&page!=='discover'))return;
        if(!status.paired){
          navigate('series');view='missing';load();
          toast(status.linked?'Choose Pair downloads to enable catalogue search.':'Choose Connect Wizarrd to enable catalogue search.');
          return;
        }
      }
      const send=seriesApi(id);
      BookRequests.openCatalogue(dialog,id,send,()=>{
        if(id!==account())return;
        openActivity();
        toast('Download queued. Review the import when it finishes.');
      },name=>SeriesPicker.open(dialog,send,name,null,openActivity,findBook));
  }
  function seriesApi(id){
    const api=params=>{
      if(!id||!ownerActive()||id!==account()||switchingListener)throw Error();
      return call('wizRelease',{...args(),...params});
    };
    api.filterScope=id;
    return api;
  }
  function action(name,el){
    if(!ownerActive())return;
    if(name==='wizTransfer')manageTransfer(el);
    if(name==='wizDiscover'&&result?.discoveries?.length&&bound===account()){
      return SeriesPicker.discovery(dialog,seriesApi(bound),result.discoveries,openActivity,()=>{view='missing';load();});
    }
    if(name==='wizHealth')return BookRequests.health(dialog,seriesApi(account()));
    if(name==='wizFind')return findBook();
    if(name==='wizPair')pair();
    if(name==='wizImport')reviewImport(el.dataset.book);
    if(name==='wizSearch')releases(el.dataset.book);
    if(name==='wizSeriesSearch'&&result?.paired&&bound===account()){
      const group=groups().find(g=>g.books.some(b=>b.book===el.dataset.book&&b.status==='missing'));
      if(group)SeriesPicker.open(dialog,seriesApi(bound),group.name,
        group.books.filter(b=>b.status==='missing'&&!b.transfer),openActivity);
    }
    if(name==='seriesView'){
      const next=el.dataset.view;
      if(!next)reset();
      else{
        const start=!view;
        view=next;
        if(start)load();
        else if(next==='epubs')readEpubs();
      }
      redraw();
      if(next==='activity')watch();
      const group=el.closest('.gapBar')?'.gapBar ':'.seriesList > .seriesViews ';
      document.querySelector(group+'[data-view="'+next+'"]')?.focus({preventScroll:true});
    }
    if(name==='wizReload'){
      if(view==='epubs'&&result?.paired)readEpubs();
      else load();
    }
    if(name==='wizLink')link();
    if(name==='wizOpen')call('wizOpen',{...args(),reference:el.dataset.reference||''}).catch(e=>toast(e.message));
    if(name==='wizForget')modal('Disconnect Wizarrd?','<p>Remove the saved key from this PC. Monitoring and downloads on your server will continue.</p>','Disconnect',()=>{
      stop();
      const seq=++request;
      call('wizRemove',args()).then(()=>{Explore.forget();if(seq===request)load();}).catch(e=>toast(e.message));
    });
  }
  function groups(){
    const library=new Map(state.books.filter(b=>b.absId&&b.absKey===bound&&!b.absUnavailable).map(b=>[b.absId,b]));
    const grouped=result.editions.map(e=>{
      const owned=e.books.map(b=>library.get(b.item)).filter(Boolean);
      const books=e.books.filter(b=>!library.has(b.item)&&!['owned','ignored'].includes(b.status))
        .sort((a,b)=>Number(a.volume)-Number(b.volume)||a.volume.localeCompare(b.volume,undefined,{numeric:true}));
      return {...e,anchor:owned[0],books};
    }).filter(e=>e.anchor);
    if(result.singles?.length)grouped.unshift({name:'Catalogue requests',single:true,
      anchor:{title:'Catalogue requests',author:'Wizarrd'},books:result.singles.map(t=>({
        book:t.book,title:t.title,author:t.author,volume:'',status:t.status,transfer:t
      }))});
    return grouped;
  }
  const epubStates={fetching:'Checking the listing',downloading:'Downloading on the Pi',ready:'Ready to review',
    importing:'Checking the audiobook folder',placing:'Adding the EPUB',imported:'Imported',blocked:'Needs attention',changed:'Book changed'};
  const epubBusy=r=>['fetching','downloading','importing','placing'].includes(r.review?.state);
  const choicesFor=r=>[...r.public,...r.index,...(r.catalogue||[])];
  const decisionKey=(row,h)=>JSON.stringify([bound,row.item||row.book,h.source,h.title,h.ref,h.size]);
  const decision=(row,h)=>state.epubReviews?.[decisionKey(row,h)]||'';
  let epubFilter='all',epubTimer;
  const reviewButton=(action,label,r,index=-1,primary=false)=>
    '<button type="button" class="'+(primary?'primary':'secondary')+'" data-ereview="'+action+'" data-book="'+esc(r.book)+
    '" data-hit="'+index+'">'+esc(label)+'</button>';
  function showEdition(row,hit,index){
    const label=decision(row,hit),buy=hit.kind==='store';
    if(epubFilter==='saved'&&label!=='saved'||epubFilter!=='dismissed'&&label==='dismissed'||
      epubFilter==='dismissed'&&label!=='dismissed')return '';
    const edition=hit.ref?'<button class="gapSearch" data-do="wizOpen" data-reference="'+esc(hit.ref)+'" aria-label="Open '+
      esc(hit.title)+' at '+esc(hit.source)+'">'+(buy?'View in store':'View edition')+' ↗</button>':'';
    const review=hit.choice&&row.ticket&&!row.review&&row.item&&!buy;
    return '<li><div><strong>'+esc(hit.title)+'</strong><small>'+
      esc([hit.source,hit.author,hit.size?diskSize(hit.size):''].filter(Boolean).join(' · '))+'</small>'+
      (buy?'<small class="editionPrice">'+esc(hit.price||'Check price')+' · EPUB export unconfirmed</small>':'')+
      (!row.item?'<small>Import the audiobook first.</small>':'')+
      (!buy&&!review&&!row.review&&!hit.ref&&row.item?'<small>Not verified for download. Check the Pi search task or file size.</small>':'')+'</div>'+
      '<div class="epActions">'+edition+(review&&label!=='dismissed'?reviewButton('download','Review download',row,index,true):'')+
      (label==='dismissed'?reviewButton('restore','Restore',row,index):reviewButton(label?'restore':'save',label?'Unsave':'Save for later',row,index)+
        reviewButton('dismiss','Dismiss',row,index))+'</div></li>';
  }
  function reviewStatus(row){
    const j=row.review;
    if(!j)return '';
    return '<div class="epStatus"><strong>'+esc(epubStates[j.state]||'Refresh status')+'</strong><span>'+esc(j.title||'')+'</span>'+
      (j.source?'<small>'+esc(j.source)+'</small>':'')+
      (j.state==='downloading'?'<progress max="1" value="'+Number(j.progress||0)+'" aria-label="EPUB download"></progress> '+Math.floor((j.progress||0)*100)+'%':'')+
      (j.message?'<p>'+esc(j.message)+'</p>':'')+'<div class="epActions">'+
      (j.state==='ready'?reviewButton('preview','Preview EPUB',row,-1,true):'')+
      (j.discard?reviewButton('discard',j.state==='ready'?'Discard preview':'Clear review',row):'')+'</div></div>';
  }
  function compareBook(row,local,title,author,more){
    return '<section class="epCompare"><div>'+cover(local)+'<div><small>Audiobook</small><h3>'+esc(local.title)+'</h3><p>'+esc(local.author)+'</p><small>'+
      esc([local.series,local.volume!=null?'Book '+local.volume:'',duration(local.duration)].filter(Boolean).join(' · '))+'</small></div></div>'+
      '<div>'+icon('chapters')+'<div><small>EPUB edition</small><h3>'+esc(title||'Title unknown')+'</h3><p>'+esc(author||'Author unknown')+'</p><small>'+esc(more)+'</small></div></div></section>';
  }
  async function reviewEpub(el){
    if(!account()||account()!==bound||view!=='epubs'||switchingListener)return;
    const action=el.dataset.ereview;
    if(action==='filter'){
      epubFilter=el.dataset.filter;
      redraw();
      document.querySelector('[data-filter="'+epubFilter+'"][data-ereview]')?.focus();
      return;
    }
    const row=epubReport?.rows?.find(r=>r.book===el.dataset.book);
    if(!row)return;
    const hit=choicesFor(row)[Number(el.dataset.hit)];
    if(['restore','save','dismiss'].includes(action)&&hit){
      const key=decisionKey(row,hit);
      state.epubReviews??={};
      if(action==='restore')delete state.epubReviews[key];
      else state.epubReviews[key]=action==='save'?'saved':'dismissed';
      saved();repaint();return;
    }
    const id=account(),send=seriesApi(id),ticket=row.ticket;
    const local=state.books.find(b=>b.absKey===id&&b.absId===row.item&&!b.absUnavailable);
    if(!local||!ticket)return;
    const valid=()=>account()===id&&view==='epubs'&&bound===id&&book(local.id)===local&&
      local.absId===row.item&&!local.absUnavailable&&!switchingListener;
    const request=(action,choice)=>send({action,book:row.book,ticket,choice});
    const confirm=(title,html,button,op,choice,ack)=>{
      if(!choice)return;
      modal(title,html+(ack?'<label class="epConsent"><input type="checkbox" required>'+esc(ack)+'</label>':'')+
        '<p id="epNotice" role="status"></p>',button,()=>{
          const status=$('epNotice'),submit=dialog.querySelector('.actions .primary');
          if(!valid()||submit.disabled)return false;
          submit.disabled=true;status.textContent='Sending your decision…';
          request(op,choice).then(reply=>{
            if(!valid())return;
            if(!['fetching','importing','cleared'].includes(reply.state)){
              status.textContent=reply.state==='busy'?'Another review is running. Close and refresh shortly.':'This review has changed. Close and refresh before approving.';
              return;
            }
            if(dialog.open&&status===$('epNotice'))dialog.close();
            readEpubs();
          }).catch(()=>{status.textContent='Could not confirm your request. Refresh the report before retrying.';});
          return false;
        });
    };
    if(action==='download'&&hit?.choice){
      const sharing=row.index.includes(hit);
      confirm('Review EPUB download',compareBook(row,local,hit.title,hit.author,[hit.source,hit.size?diskSize(hit.size):''].filter(Boolean).join(' · '))+
        '<p>The Pi will stage this edition for review. You’ll approve the import separately.</p>'+
        (sharing?'<p>Torrents can share your IP address and upload while downloading. The file format will be verified after download.</p>':''),
        'Approve download','epubDownload',hit.choice,sharing?'I’m authorised to download and share this edition.':'I’m authorised to download this edition.');
    }else if(action==='discard'){
      confirm('Clear this review?','<p>Remove the staged preview from Pagewave. The original transfer and library files stay where they are.</p>',
        'Clear review','epubDiscard',row.review?.discard);
    }else if(action==='preview'){
      modal('Preview EPUB','<p id="epLoading" role="status">Opening the verified text…</p>');
      const loading=$('epLoading');
      let data;
      try{data=await request('epubPreview');}catch{}
      if(!valid()||!dialog.open||loading!==$('epLoading'))return;
      if(data?.state!=='preview'||!data.preview){loading.textContent='Preview unavailable. Close and refresh the report.';return;}
      const p=data.preview;
      const info=[p.language,p.count+' sections',p.words.toLocaleString()+' words',diskSize(p.size)].filter(Boolean).join(' · ');
      confirm('Review EPUB import',compareBook(row,local,p.title,p.author,info)+
        '<details class="epContents"><summary>Contents · '+p.count+' sections</summary><ol>'+p.sections.map(t=>'<li>'+esc(t)+'</li>').join('')+
        '</ol>'+(p.count>p.sections.length?'<small>Showing the first '+p.sections.length+' sections.</small>':'')+'</details>'+
        '<label class="field epSelect">Preview a section<select id="epSample">'+p.sample.map((_,i)=>'<option value="'+i+'">'+esc(p.sections[i])+'</option>').join('')+
        '</select></label><div class="epSample" tabindex="0"></div><p>Add Pagewave.epub beside the audiobook on the Pi. Existing ebooks are protected.</p>',
        'Approve import','epubImport',data.choice,'I checked the book, language and edition.');
      const selector=$('epSample'),paper=dialog.querySelector('.epSample');
      selector.onchange=()=>{paper.textContent=p.sample[selector.selectedIndex];paper.scrollTop=0;};
      selector.onchange();
    }
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-ereview]');
    if(el)reviewEpub(el).catch(()=>toast('Refresh the EPUB report to review this match.'));
  });
  async function readEpubs(quiet=false){
    clearTimeout(epubTimer);
    const previous=epubReport;
    const id=account(),seq=++epubRequest;
    if(!id||id!==bound||!result?.paired)return;
    if(!quiet){epubReport=null;redraw();}
    let data;
    try{data=await seriesApi(id)({action:'epubs'});}
    catch{data={state:'offline'};}
    if(seq!==epubRequest||id!==account()||id!==bound||view!=='epubs'||switchingListener)return;
    epubReport=data||{state:'offline'};
    for(const row of data?.rows||[]){
      const was=previous?.rows?.find(r=>r.book===row.book);
      if(was&&epubBusy(was)&&['ready','imported','blocked'].includes(row.review?.state))
        Edition.event('EPUB · '+epubStates[row.review.state],row.title,'epubs');
    }
    if(data?.rows?.some(epubBusy))epubTimer=setTimeout(()=>{
      if(seq===epubRequest&&id===account()&&view==='epubs'&&!switchingListener)readEpubs(true);
    },3500);
    repaint();
  }
  function epubView(query,empty){
    const data=epubReport;
    if(!data)return empty('Checking for EPUBs…','Reading the latest search from your server.');
    if(data.state!=='epubs')return data.state==='offline'?
      empty('Search report unavailable','Check your Wizarrd connection, then choose Refresh.'):
      empty('Set up EPUB discovery','Install the Pagewave EPUB search task on your Wizarrd server, then choose Refresh after its first check.');
    const local=new Map(state.books.filter(b=>b.absKey===bound&&!b.absUnavailable).map(b=>[b.absId,b]));
    const rows=data.rows.filter(r=>!r.item||local.has(r.item));
    const hits=choicesFor;
    const epub=r=>hits(r).some(h=>h.kind!=='store');
    const matches=rows.filter(epub);
    Edition.epubs(matches);
    const stores=rows.filter(r=>hits(r).some(h=>h.kind==='store'));
    const shown=rows.filter(r=>[r.title,r.author].join(' ').toLowerCase().includes(query)&&
      (epubFilter==='all'||(epubFilter==='ready'?r.review?.state==='ready':hits(r).some(h=>decision(r,h)===epubFilter))));
    const sources=[...(data.catalogues||[]),...data.indexers].join(' · ')||'No ebook indexers active';
    const stamp=new Date(data.checked*1000).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
    const status=data.problems.length?'Some sources unavailable · '+data.problems.join(', '):
      Date.now()/1000-data.checked>1800?'Check the search task on your server. This report is over 30 minutes old.':'';
    const intro='<section class="epubReport" role="status"><h2>'+
      (matches.length===1?'1 possible EPUB match':matches.length?matches.length+' books with possible EPUBs':'No EPUB matches yet')+
      (stores.length?' · '+stores.length+' with store listings':'')+'</h2>'+
      '<p>'+rows.length+' without an EPUB · '+Number(data.attached)+' already attached · Last check '+esc(stamp)+'</p>'+
      '<small>Project Gutenberg · Standard Ebooks new releases · '+esc(sources)+'</small>'+
      (status?'<p class="gapSignal">'+esc(status)+'</p>':'')+
      (stores.length?'<p>Store prices are estimates. Check for a DRM-free EPUB before buying.</p>':'')+
      (data.review?'<p>Approve a download to preview its text on this PC. Importing takes a separate approval.</p>':
        '<p>Search only. Check the edition and your right to use it before downloading.</p>')+'</section>'+
      '<div class="epFilters" role="group" aria-label="Filter EPUBs">'+
      Object.entries({all:'All books',ready:'Ready to review',saved:'Saved',dismissed:'Dismissed'}).map(([id,label])=>
        '<button type="button" data-ereview="filter" data-filter="'+id+'" aria-pressed="'+(epubFilter===id)+'">'+label+'</button>').join('')+'</div>';
    if(!shown.length)return intro+(query?empty('No matching titles','Try another title or author.'):
      epubFilter==='all'?'':empty('Nothing here yet','Choose All books to see every search.'));
    const rank=r=>r.review?.state==='ready'?3:r.review?2:Number(epub(r));
    const cards=shown.filter(r=>r.review||hits(r).length).sort((a,b)=>rank(b)-rank(a)).map(r=>{
      const art=local.get(r.item)||r;
      const entries=hits(r).map((h,index)=>showEdition(r,h,index)).join('');
      const progress=['all','ready'].includes(epubFilter)?reviewStatus(r):'';
      if(!entries&&!progress)return '';
      return '<section class="gapSeries epubMatch">'+cover(art)+'<div><h3>'+esc(r.title)+'</h3><small>'+esc(r.author)+
        (r.waiting?' · More searches pending':'')+'</small>'+progress+'<ul>'+entries+'</ul></div></section>';
    }).join('');
    const rest=shown.filter(r=>!hits(r).length&&!r.review);
    if(!cards&&!rest.length)return intro+empty('No visible editions','Choose Dismissed to restore hidden editions.');
    return intro+cards+(rest.length?'<details class="epubList" '+(!cards?'open':'')+'><summary>Without matches · '+rest.length+'</summary>'+
      rest.map(r=>'<div><strong>'+esc(r.title)+'</strong><span>'+esc(r.author)+'</span><small>'+
        (r.waiting?'Search pending':'No match')+'</small></div>').join('')+'</details>':'');
  }
  const category=b=>['missing','upcoming'].includes(b.status)?b.status:'activity';
  function row(b){
    const date=/^(19|20)\d\d-\d\d-\d\d$/.test(b.date)?new Date(b.date+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'Date to be confirmed';
    const importing=importJob?.account===bound&&importJob.book===b.book;
    const label=importing?'Importing…':b.transfer?.verification?BookRequests.trackText(b.transfer.verification):category(b)==='activity'?({queued:'Queued',paused:'Paused',stalled:'Waiting for peers',checking:'Checking files',problem:'Client error',review:'Review needed',failed:'Failed',downloading:'Downloading',searching:'Searching',verified:'Verified',arrived:'Verifying',imported:'Imported · Awaiting sync'})[b.status]||'Check Wizarrd':date;
    const find=importing?'':result.paired&&['review','verified'].includes(b.status)?
      '<button class="gapSearch" '+(importJob?'disabled title="Wait for the current import to finish" ':'')+'data-do="wizImport" data-book="'+esc(b.book)+'" aria-label="Review import for '+esc(b.title)+'">Review import</button>':
      b.status==='missing'&&result.paired?'<button class="gapSearch" data-do="wizSearch" data-book="'+esc(b.book)+'" aria-label="Search for '+esc(b.title)+'">'+icon('search')+'Search</button>':'';
    return '<li><span class="gapVolume">'+(b.volume?'#'+esc(b.volume):'—')+'</span><div><strong>'+esc(b.title)+'</strong><small>'+esc(b.author)+'</small>'+transferMeter(b.transfer)+'</div><span class="gapDate">'+esc(label)+'</span>'+(find||transferButtons(b))+'</li>';
  }
  function render(query){
    const button=(action,label,cls='secondary')=>'<button class="'+cls+'" data-do="'+action+'">'+label+'</button>';
    const empty=(title,text,buttons='')=>'<div class="seriesEmpty" role="status"><h2>'+title+'</h2><p>'+text+'</p>'+buttons+'</div>';
    if(!bound)return empty('Connect Audiobookshelf','Sync your library with Audiobookshelf to see which volumes you’re missing.',button('connections','Connections','primary'));
    if(loading)return empty('Checking your series…','Reading the latest catalogue from Wizarrd.','<div class="edLoading" aria-hidden="true"></div>');
    const open=button('wizOpen','Open Wizarrd',result?.paired?'gapLink':'secondary');
    const pairing=result?.paired?'':button('wizPair','Pair downloads','primary');
    const refresh=button('wizReload','Refresh');
    const forget=button('wizForget','Disconnect','gapLink');
    if(!result?.linked)return empty(error?'Couldn’t read your series':'Find the gaps in your series',
      error?esc(error):'Connect Wizarrd to see missing volumes and upcoming releases for the books you own.',
      '<div class="gapActions">'+(error?refresh:open)+button('wizLink','Connect Wizarrd')+(error?forget:'')+'</div>');
    const all=groups(),books=all.flatMap(g=>g.books);
    const count=kind=>books.filter(b=>category(b)===kind).length;
    const alerts=result.paired&&view==='activity'?'<label class="gapAlerts"><input id="gapAlerts" type="checkbox" '+(state.importAlerts!==false?'checked':'')+'>Download, import and cleanup alerts</label>':'';
    const signal=result.paired&&view==='activity'&&offline?'<span class="gapSignal" role="status">Live updates unavailable · Retrying</span>':'';
    const discovered=result.discoveries?.length&&['missing','activity'].includes(view)?
      '<div class="gapSource">'+button('wizDiscover','Discovered series · '+result.discoveries.length)+
      '<span>'+esc(result.discoveries[0].series)+' · Review volumes and monitoring</span></div>':'';
    const top='<div class="gapBar"><div class="seriesViews" role="group" aria-label="Book status">'+tab('missing','Missing · '+count('missing'))+
      tab('upcoming','Upcoming · '+count('upcoming'))+tab('activity','Activity · '+count('activity'))+(result.paired?tab('epubs','EPUBs'):'')+'</div><div class="gapActions">'+alerts+(result.paired?button('wizFind','Find a book','primary'):'')+refresh+pairing+'</div></div>'+
      '<div class="gapSource">Wizarrd · '+all.filter(e=>!e.single).length+' monitored series'+(all.some(g=>g.stale)?' · Some catalogue entries may be out of date':'')+signal+open+forget+'</div>'+discovered;
    if(view==='epubs'&&result.paired)return top+epubView(query,empty);
    const sections=all.map(g=>{
      const entries=g.books.filter(b=>category(b)===view&&[g.name,b.title,b.author].join(' ').toLowerCase().includes(query));
      if(!entries.length)return '';
      const series=view==='missing'&&result.paired?'<button class="secondary" data-do="wizSeriesSearch" data-book="'+esc(entries[0].book)+'">Search series</button>':'';
      return '<section class="gapSeries">'+cover(g.anchor)+'<div><div class="msGroup"><h3>'+esc(g.name)+'</h3>'+series+'</div><ul>'+entries.map(row).join('')+'</ul></div></section>';
    }).join('');
    return top+(sections||empty(query?'No matches':!all.length?'No shared series':view==='missing'?'No missing volumes':view==='upcoming'?'No releases announced':'No current activity',
      query?'Try another title, author or series.':!all.length?'Check that Wizarrd monitors a series in your synced library.':'Refresh after the next Wizarrd scan.',query?button('clear','Clear search'):''));
  }
  return {tabs,reset,action,render,watch,active:()=>!!view};
})();

function showSeries(query){
  const container=$('collection');
  const groups=Library.seriesGroups(state.books).filter(g=>g.name.toLowerCase().includes(query)||
    g.books.some(b=>[b.title,b.author,b.narrator].join(' ').toLowerCase().includes(query)));
  container.className='seriesList';
  const tabs=MissingBooks.tabs();
  if(MissingBooks.active()){
    container.innerHTML=tabs+MissingBooks.render(query);
    return;
  }
  if(!groups.length){
    container.innerHTML=tabs+'<div class="seriesEmpty">'+icon('series')+'<h2>'+(query?'No matching series':'No series found yet')+'</h2><p>'+
      (query?'Try another title, author or series.':'Pagewave looks for series tags and titles like “River Road, Book 2”. Use Edit book to add a series and number yourself.')+
      '</p><button class="primary" data-do="'+(query?'clear':'all')+'">'+(query?'Clear search':'All books')+'</button></div>';
    return;
  }
  container.innerHTML=tabs+groups.map(g=>{
    const completed=g.books.filter(b=>b.done).length;
    return '<section class="sequence">'+Edition.series(g,completed)+'<div class="seriesHeading"><h3>'+esc(g.name)+'</h3><small>'+completed+' of '+g.books.length+' finished</small>'+
      '<button class="seriesMap" data-ex="map" data-key="'+esc(g.name)+'">Reading map</button>'+
      '<button class="seriesQueue" data-do="queueSeries" data-id="'+g.books[0].id+'" title="Queue remaining volumes after the last finished book">'+icon('queue')+'Queue series</button></div>'+
      (missingVolumes(g.books).length?'<p class="seriesGaps">Missing volumes · '+missingVolumes(g.books).join(', ')+'</p>':'')+
      g.books.map(b=>'<article data-id="'+b.id+'"><span class="volume">'+(b.volume!=null?'#'+esc(b.volume):'—')+'</span>'+
      '<button class="seriesBook" data-do="details">'+cover(b)+'<div class="meta"><strong>'+esc(b.title)+'</strong><span>'+esc(b.author||'Unknown author')+'</span></div></button>'+
      '<div class="progress"><span>'+left(b)+'</span><progress aria-label="Listening progress" value="'+percent(b)+'" max="100"></progress></div>'+
      '<button data-do="play" class="'+(g.next===b?'primary':'icon')+'" title="'+(isPlaying(b)?'Pause':'Play')+' '+esc(b.title)+'">'+
      icon(isPlaying(b)?'pause':'play')+(g.next===b?(isPlaying(b)?'Pause':b.pos?'Resume':'Up next'):'')+'</button>'+
      '<button class="icon" data-do="edit" title="Edit book and series">'+icon('edit')+'</button></article>').join('')+'</section>';
  }).join('');
}

function applyAppearance(){
  document.body.dataset.paper=state.theme;
  applyLook();
  $('reader').style.setProperty('--measure',state.margin+'em');
  $('reader').style.setProperty('--pageWidth',(96-(44-state.margin)*1.25)+'%');
}
function appearance(){
  modal('EPUB reader','<div class="themes">'+paperChoices()+
    '</div><div class="readerPrefs"><label>Layout<select id="readerLayout"><option value="pages">Pages</option><option value="scroll">Scroll</option></select></label>'+
    '<label>Text size<select id="readerFont">'+Array.from({length:20},(_,i)=>'<option value="'+(15+i)+'">'+(15+i)+' px</option>').join('')+'</select></label>'+
    '</div><label class="marginLabel" for="margin">Side margins</label><input id="margin" type="range" min="0" max="22" value="'+(44-state.margin)+'">'+
    '<div class="marginEnds"><small>Narrow</small><small>Wide</small></div>'+
    '<label class="turnChoice"><input type="checkbox" id="turns" '+(state.turns?'checked':'')+'>Animate page turns</label>'+
    '<div class="actions"><button type="button" class="primary" data-do="close">Done</button></div>');
  $('turns').onchange=e=>{state.turns=e.target.checked;saved();};
  const anchor=reading?.b.reader.word;
  $('readerLayout').value=paged()?'pages':'scroll';
  $('readerLayout').onchange=e=>{
    $('readingMode').value=e.target.value;
    if(reading)$('readingMode').dispatchEvent(new Event('change'));
    else {state.readingMode=e.target.value;saved();}
  };
  $('readerFont').value=state.fontSize||21;
  $('readerFont').onchange=e=>{
    state.fontSize=+e.target.value;
    if(reading){
      rememberReading();
      $('reader').style.setProperty('--size',state.fontSize+'px');
      reflow(reading.b.reader.word);
    }
    saved();
  };
  fill($('margin'));
  $('margin').oninput=e=>{
    fill(e.target);
    state.margin=44-Number(e.target.value);
    if(reading){
      applyAppearance();
      reflow(reading.b.reader.follow?reading.b.reader.word:anchor);
    }
  };
  $('margin').onchange=saved;
}
function animateTurn(step){
  if(!paged()||!state.turns||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  leaf.getAnimations().forEach(a=>a.cancel());
  leaf.animate([{transform:'translateX('+(step<0?-14:14)+'px)',opacity:.65},
    {transform:'translateX(0)',opacity:1}],{duration:175,easing:'cubic-bezier(.2,.7,.2,1)'});
}

function selectedPassage(){
  const selection=window.getSelection();
  if(!selection||selection.isCollapsed||!selection.rangeCount)return null;
  const range=selection.getRangeAt(0);
  const node=range.startContainer.parentElement?.closest('p,h2');
  if(!node||node.parentElement!==prose||!prose.contains(range.endContainer))return null;
  const block=currentSection().blocks[Array.from(prose.children).indexOf(node)-1];
  const prior=block.text.slice(0,range.startOffset);
  return {section:reading.b.reader.section,word:block.at+(prior.match(/\S+\s+/g)||[]).length,
    excerpt:selection.toString().trim().slice(0,300)};
}
function passageExcerpt(doc,place){
  const part=doc.sections[place.section].blocks.findLast(p=>p.at<=place.word);
  const offset=Math.max(0,place.word-part.at-8);
  const text=part.text.split(/\s+/).slice(offset).join(' ');
  return (offset?'…':'')+text.slice(0,235)+(text.length>235?'…':'');
}
$('bookmark').onmousedown=e=>e.preventDefault();
async function addBookmark(note=''){
  const b=current();
  if(!b)return;
  remember();
  const at=b.pos,chapters=Library.chapters(b);
  const mark={id:uid(),created:Date.now(),at,chapter:chapters.findLast(c=>c.at<=at)?.title||b.title};
  if(note)mark.note=note;
  const epub=b.reader?.epub;
  if(epub){
    try{
        const active=reading?.b===b&&!mini;
        const doc=reading?.b===b?reading:await readDocument(epub);
      if(b.reader?.epub===epub){
        const selected=active?selectedPassage():null;
        if(active&&!b.reader.follow)rememberReading();
        const place=selected||(active&&!b.reader.follow?{section:b.reader.section,word:b.reader.word}:passageAt(b,doc,at,chapters));
        Object.assign(mark,{epub,section:place.section,word:place.word,excerpt:selected?.excerpt||passageExcerpt(doc,place)});
      }
    }catch{ /* If text is unavailable the audio bookmark is still useful. */ }
  }
  if(!book(b.id))return;
  (b.bookmarks??=[]).push(mark);
  b.bookmarks.sort((a,b)=>a.at-b.at);
  SharedJournal.change(b,'put',mark);
  if(current()===b&&!playerInfo.hidden)updateBookOverview(b);
  saved();
  toast((mark.excerpt?'Passage and audio saved':'Audio bookmark saved')+' · '+clock(at));
}
function showMarks(b){
  const marks=b.bookmarks||[];
  const list=marks.length?marks.map(m=>'<div class="markRow" data-id="'+b.id+'" data-mark="'+m.id+'">'+
      '<button type="button" data-do="jumpMark" title="Go to bookmark"><strong>'+clock(m.at)+' · '+esc(m.chapter)+'</strong>'+
      (m.excerpt?'<span>'+esc(m.excerpt)+'</span>':'')+(m.note?'<em>'+esc(m.note)+'</em>':'')+'</button>'+
      (m.excerpt||m.note?'<button type="button" class="icon" data-do="quote" title="Create quote card">'+icon('card')+'</button>':'')+
      '<button type="button" class="icon" data-do="noteMark" title="Edit note">'+icon('edit')+'</button>'+
      '<button type="button" class="icon" data-do="deleteMark" title="Remove bookmark">'+icon('trash')+'</button></div>').join(''):
      '<p>Use the bookmark button in the player or press Ctrl+B. Select a passage in the reader first to save those words.</p>';
  modal('Bookmarks','<div class="bookmarks" data-id="'+b.id+'"><h3>'+esc(b.title)+'</h3>'+list+'</div><div class="actions"><button type="button" class="secondary" data-do="desk">'+icon('search')+'Search all bookmarks</button></div>');
}
async function jumpMark(b,mark){
  dialog.close();
  const linked=mark.epub&&b.reader?.epub===mark.epub;
  if(reading&&(!linked||reading.b!==b))leaveReader();
  if(linked)Object.assign(b.reader,{follow:false,section:mark.section,word:mark.word});
  start(b,mark.at,false);
  if(linked){
    if(reading?.b!==b)await openReader(b);
    else showSection(mark.section,mark.word);
    const node=prose.children[blockAt(mark.word)+1];
    node.classList.add('savedPassage');
    setTimeout(()=>node.classList.remove('savedPassage'),3500);
  }else if(mark.epub)toast('Audio restored. The original EPUB is no longer attached.');
  saved();
}
function featureAction(action,el,b){
  const id=el.closest('[data-mark]')?.dataset.mark;
  const mark=id&&b?.bookmarks?.find(m=>m.id===id);
  switch(action){
    case 'wizDiscover':case 'wizHealth':case 'wizFind':case 'wizTransfer':case 'wizPair':case 'wizImport':case 'wizSearch':case 'wizSeriesSearch':case 'seriesView':case 'wizOpen':case 'wizReload':case 'wizLink':case 'wizForget':
      MissingBooks.action(action,el);break;
    case 'desk':openDesk();break;
    case 'plan':listeningPlan(b);break;
    case 'quote':quoteCard(b,mark,()=>showMarks(b));break;
    case 'wrapped':Wrapped.show(statsYear);break;
    case 'passport':readingPassport();break;
    case 'tracking':trackingSettings();break;
    case 'resetStats':confirmReset();break;
    case 'goals':editGoals();break;
    case 'appearance':rememberReading();appearance();break;
    case 'theme':
      state.theme=el.dataset.theme;
      if(reading)applyAppearance();
      saved();
      dialog.querySelectorAll('[data-theme]').forEach(t=>t.setAttribute('aria-pressed',t===el));break;
    case 'bookmark':addBookmark();break;
    case 'marks':showMarks(b);break;
    case 'jumpMark':jumpMark(b,mark).catch(()=>toast('Audio restored. Reattach the EPUB to read along.'));break;
    case 'noteMark':modal('Bookmark note',field('Note','note',mark.note,false),'Save',data=>{
      mark.note=data.get('note').trim();SharedJournal.change(b,'put',mark);saved();showMarks(b);return false;
    });break;
    case 'deleteMark':modal('Remove bookmark?','<p>'+clock(mark.at)+' · '+esc(mark.chapter)+'</p>','Remove',()=>{
      b.bookmarks=b.bookmarks.filter(m=>m!==mark);SharedJournal.change(b,'delete',mark);saved();showMarks(b);return false;
    });break;
    default:return false;
  }
  return true;
}

'use strict';
function passportData(activity,books){
  const stamps=[];
  for(const b of books){
    for(const date of Object.values(activity.completed[b.id]||{}))stamps.push({b,date});
  }
  stamps.sort((a,b)=>b.date.localeCompare(a.date));
  const hours=Math.floor(Object.values(activity.days).reduce((a,b)=>a+b,0)/3600);
  const days=Library.streaks(activity.days).longest;
  const authors=new Set(stamps.map(x=>x.b.author?.trim().toLowerCase()).filter(Boolean)).size;
  const awards=[
    ['cup','First finish',stamps.length,1,'book'],
    ['moon','Night sky',hours,10,'hours'],
    ['beacon','Steady light',days,7,'days in a row'],
    ['compass','Explorer',authors,5,'authors'],
    ['','Well travelled',stamps.length,25,'books'],
    ['','Century club',hours,100,'hours']
  ].map(([kind,title,value,target,unit])=>({kind,title,value,target,unit,earned:value>=target}));
  const extras=JourneyData.milestones(activity,books).filter(v=>v[3]).map(v=>({kind:v[3],earned:v[2]>=1}));
  return {stamps,awards,extras};
}
function readingPassport(){
  const {stamps,awards}=passportData(state.activity,state.books);
  modal('Reading passport','<div id="passport"><div class="passTop">'+icon('chapters')+
    '<div><strong>'+stamps.length+' stamp'+(stamps.length===1?'':'s')+'</strong><span>'+awards.filter(x=>x.earned).length+' of '+awards.length+' achievements</span></div></div>'+
    '<div class="ixTools"><button type="button" class="secondary" data-jr="rewards">Trophy cabinet & rewards</button></div>'+Celebrate.collection()+'<div class="awardList">'+awards.map(a=>'<div class="award '+(a.earned?'earned':'')+'">'+
      (a.kind?ornamentArt(a.kind):icon('star'))+'<div><b>'+a.title+'</b><small>'+a.value+' / '+a.target+' '+a.unit+'</small>'+
      '<progress max="'+a.target+'" value="'+Math.min(a.target,a.value)+'"></progress><small>'+
      (a.kind?ornaments[a.kind][0]+(a.earned?' · Unlocked':' · Locked'):a.earned?'Earned':'In progress')+'</small></div></div>').join('')+
    '</div><p>Place your rewards in My bookcase → Add items → Decor.</p><h3>Travel log</h3><small>'+
      (state.trackingPaused?'Tracking is paused. ':'')+'One stamp per recorded book per year.</small><div class="stampList"></div></div>');
  const list=dialog.querySelector('.stampList');
  if(!stamps.length)list.textContent='Finish a book with tracking on to collect your first stamp.';
  for(const {b,date} of stamps){
    const btn=document.createElement('button');
    btn.type='button';
    btn.innerHTML='<span class="stamp">'+new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})+'</span>'+
      '<span class="meta"><strong>'+esc(b.title)+'</strong><small>'+esc(b.author)+'</small></span>'+icon('right');
    btn.onclick=()=>details(b);
    list.append(btn);
  }
}

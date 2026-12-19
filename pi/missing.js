'use strict';
window.CompanionShelf=(()=>{
  const {node,button,join,size,open}=BookRequests;
  const main=node('section',null,'msShelf'),sheet=node('dialog',null,'msDialog');
  main.hidden=true;
  // Let keyboard users move through a search term without navigating the library behind it.
  sheet.addEventListener('keydown',event=>event.stopPropagation());
  $('library').after(main);document.body.append(sheet);
  const entry=button('Missing books',()=>enter('missing'));
  entry.id='missingBooks';
  const actions=node('div',null,'msActions');
  function catalogue(){
    BookRequests.openCatalogue(sheet,profile?.searchScope,api,complete,name=>
      SeriesPicker.open(sheet,api,name,null,()=>enter('activity'),catalogue));
  }
  const shortcut=button('Find a book',()=>{
    if(!actions.hidden&&profile?.missing&&screen==='library')catalogue();
  },true);
  actions.hidden=true;actions.append(shortcut,entry);
  const filters=node('div',null,'msFilters');
  $('reload').after(filters,actions);
  filters.append($('filter'),$('reload'));
  $('findBook').placeholder='Filter my library';
  $('findBook').setAttribute('aria-label','Filter my library by title, author or narrator');
  const home=button('‹  Library',()=>window.Pocket?$('tabLibrary').click():library()),refresh=button('Refresh',()=>enter(tab));
  const top=node('div',null,'msTop'),head=node('div',null,'msTop');
  const find=button('Find a book',catalogue,true);
  top.append(home,refresh);head.append(node('h1','Missing books'),find);
  const tabs=node('div',null,'msTabs'),query=node('input'),message=node('p'),list=node('div');
  tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Book status');
  const labels={missing:'Missing',upcoming:'Upcoming',activity:'Activity'};
  const states={queued:'Queued',stalled:'Waiting for peers',paused:'Paused',downloading:'Downloading',
    checking:'Checking files',problem:'Client error',review:'Review needed',verified:'Verified',
    arrived:'Verifying',imported:'Imported · Awaiting sync'};
  let tab='missing',gaps=[],activity=[],discoveries=[],epoch=0,timer,unavailable=false;
  query.type='search';query.placeholder='Filter by book, author or series';
  query.setAttribute('aria-label',query.placeholder);query.oninput=paint;
  message.setAttribute('role','status');message.hidden=true;
  const signal=text=>{message.textContent=text;message.hidden=!text;};
  for(const [key,label] of Object.entries(labels)){
    const b=button(label,()=>{tab=key;query.value='';signal('');paint();});
    b.dataset.tab=key;tabs.append(b);
  }
  main.append(top,head,tabs,query,message,list);
  const alert=node('aside',null,'msCleanup');
  alert.hidden=true;alert.setAttribute('role','status');document.body.append(alert);
  let owner='',lastCheck=0,seen=[],checking=false;
  function hideAlert(){alert.hidden=true;}
  async function checkCleanup(){
    const scope=owner;
    if(!scope||checking||document.hidden||sheet.open||Date.now()-lastCheck<60000)return;
    checking=true;lastCheck=Date.now();
    try{
      const report=await api({action:'cleanupStatus'}),info=report.cleanup;
      if(scope!==owner||document.hidden||sheet.open)return;
      if(!alert.hidden&&alert.dataset.kind==='review')return;
      const reviews=(report.reviews||[]).filter(r=>!seen.includes(r.id));
      if(reviews.length){
        seen=[...seen,...reviews.map(r=>r.id)].slice(-500);
        try{localStorage.setItem('pwCleanup:'+scope,JSON.stringify(seen));}catch{}
        alert.dataset.kind='review';
        alert.replaceChildren(node('strong',(reviews.length===1?reviews[0].title:reviews.length+' recordings')+
          (reviews.some(r=>r.warning)?' · Check warnings':' · Checks complete')),
          button('View activity',()=>{hideAlert();enter('activity');},true),button('Dismiss',hideAlert));
        alert.hidden=false;return;
      }
      const sources=(report.recoveries||[]).filter(r=>!seen.includes(r.id));
      if(sources.length){
        seen=[...seen,...sources.map(r=>r.id)].slice(-500);
        try{localStorage.setItem('pwCleanup:'+scope,JSON.stringify(seen));}catch{}
        alert.dataset.kind='source';
        alert.replaceChildren(node('strong',sources.map(r=>r.source).join(', ')+' available again'),
          button('Find a book',()=>{hideAlert();show('library');catalogue();},true),button('Dismiss',hideAlert));
        alert.hidden=false;return;
      }
      if(!alert.hidden&&alert.dataset.kind==='source')return;
      if(scope!==owner||document.hidden||sheet.open||!Array.isArray(info?.ids))return;
      if(!info.ids.length){hideAlert();return;}
      if(!info.ids.some(id=>!seen.includes(id)))return;
      seen=[...new Set([...seen,...info.ids])].slice(-500);
      try{localStorage.setItem('pwCleanup:'+scope,JSON.stringify(seen));}catch{}
      alert.dataset.kind='cleanup';
      alert.replaceChildren(node('strong',info.ids.length+' ready for cleanup · '+size(info.size)),
        button('Review',()=>{hideAlert();BookRequests.system(sheet,api,null,null,'Cleanup');},true),
        button('Dismiss',hideAlert));
      alert.hidden=false;
    }catch{}finally{checking=false;}
  }
  setInterval(checkCleanup,15000);
  document.addEventListener('visibilitychange',checkCleanup);
  function display(id,allowed){
    const scope=allowed?profile?.searchScope:'';
    api.filterScope=scope;
    if(scope!==owner){
      hideAlert();owner=scope;seen=[];lastCheck=0;
      try{const ids=JSON.parse(localStorage.getItem('pwCleanup:'+owner));if(Array.isArray(ids))seen=ids;}catch{}
    }
    if(allowed)setTimeout(checkCleanup,0);
    window.Pocket?.permissions(allowed);
    if(!allowed)BookRequests.endSession();
    actions.hidden=id!=='library'||!allowed;main.hidden=id!=='missing'||!allowed;
    if(main.hidden){
      clearTimeout(timer);epoch++;sheet.close();sheet.replaceChildren();
      activity=[];gaps=[];discoveries=[];list.replaceChildren();query.value='';signal('');
    }
  }
  async function api(data){
    const librarySearch=screen==='library'&&!actions.hidden&&sheet.open;
    const safe=['poll','singleStatus','cleanupStatus','reliability','searchHealth','allowance'].includes(data.action);
    const reviewing=sheet.open&&sheet.querySelector('.rqNav button[aria-pressed=true]')?.textContent==='Cleanup'
      &&['cleanupList','cleanupHours','approveCleanup','approveCleanupBatch'].includes(data.action);
    if(!profile?.missing||(!safe&&main.hidden&&!librarySearch&&!reviewing))throw Error();
    const res=await request('/missing',JSON.stringify(data));
    if(res.status===401){lock(expired);throw Error();}
    if(!res.ok)throw Error();
    return res.json();
  }
  function complete(state){
    sheet.close();
    enter('activity',({queued:'Queued. Check here when verification finishes.',imported:'Imported. Refresh your library after Audiobookshelf scans.',
      paused:'Download paused.',resumed:'Download resumed.',cancelled:'Cancelled. Partial files kept.'})[state]||
      'Could not confirm the change. Check Activity before retrying.');
  }
  function control(row,action){
    const key=epoch;
    async function send(){
      if(key!==epoch)return;
      clearTimeout(timer);sheet.close();
      const lock=++epoch;
      list.replaceChildren();signal('Updating transfer…');
      try{
        const reply=await api({action:action+'Transfer',book:row.book,ticket:row.control});
        if(lock===epoch)complete(reply.state);
      }catch{if(lock===epoch)complete('uncertain');}
    }
    if(action!=='cancel'){send();return;}
    const wrap=node('section',null,'rqSheet');
    wrap.append(node('h2','Cancel this download?'),node('strong',row.title),
      node('p','This removes the transfer and keeps partial files on the server. Automatic retries stop.'),
      button('Keep transfer',()=>sheet.close()),button('Cancel download',send,true));
    sheet.replaceChildren(wrap);sheet.showModal();
  }
  function paint(){
    window.Pocket?.tab(tab);
    const byID=new Map(activity.map(b=>[b.book,b]));
    const rows=gaps.filter(b=>!byID.has(b.book)).concat(activity);
    for(const b of tabs.children){
      const k=b.dataset.tab;
      b.textContent=labels[k]+' '+(k==='activity'?activity.length:rows.filter(r=>r.status===k).length);
      b.setAttribute('aria-pressed',String(tab===k));
    }
    const filter=query.value.toLowerCase().trim(),fragment=document.createDocumentFragment();
    if(discoveries.length&&tab!=='upcoming'){
      const entry=node('div',null,'msGroup');
      entry.append(node('strong',discoveries[0].series),button('Discovered series · '+discoveries.length,()=>
        SeriesPicker.discovery(sheet,api,discoveries,()=>enter('activity'),()=>enter('missing'))));
      fragment.append(entry);
    }
    let last=null;
    for(const b of rows){
      if((labels[b.status]?b.status:'activity')!==tab)continue;
      if(!join([b.title,b.author,b.series]).toLowerCase().includes(filter))continue;
      const group=b.series||(b.single?'Catalogue requests':'Series downloads');
      if(tab==='missing'&&b.series){
        if(last!==b.group){
          const heading=node('div',null,'msGroup');
          const volumes=rows.filter(r=>r.status==='missing'&&r.group===b.group);
          heading.append(node('h2',group),button('Search series',()=>
            SeriesPicker.open(sheet,api,group,volumes,()=>enter('activity'))));
          fragment.append(heading);last=b.group;
        }
      }else if(last!==group){fragment.append(node('h2',group));last=group;}
      const row=node('article'),info=node('div');
      info.append(node('strong',(b.volume?'#'+b.volume+'  ·  ':'')+b.title));
      if(b.author)info.append(node('small',b.author));
      row.append(info);
      if(tab==='missing')row.append(button('Search',()=>open(sheet,api,complete,b)));
      if(tab==='upcoming')info.append(node('small',b.date||'Date to be confirmed'));
      if(tab==='activity'){
        info.append(node('small',b.verification?BookRequests.trackText(b.verification):states[b.status]||'Checking…','msPhase'));
        if(Number.isFinite(b.progress)){
          const meter=node('progress');meter.max=1;meter.value=b.progress;
          meter.setAttribute('aria-label','Progress for '+b.title);
          info.append(meter,node('small',join([Math.floor(100*b.progress)+'%',size(b.size),
            !unavailable&&b.live&&b.speed>0?(b.speed/1048576).toFixed(2)+' MiB/s':'',
            unavailable||!b.live?'Last known progress':''])));
        }
        if(b.ready&&!unavailable)row.append(button('Review import',()=>open(sheet,api,complete,b,true),true));
        if(b.control&&b.live&&!unavailable){
          const tools=node('div',null,'msTools'),paused=b.status==='paused';
          tools.append(button(paused?'Resume':'Pause',()=>control(b,paused?'resume':'pause')),
            button('Cancel',()=>control(b,'cancel')));
          row.append(tools);
        }
      }
      fragment.append(row);
    }
    if(!fragment.childNodes.length)fragment.append(node('p',filter?'No matching books.':
      ({missing:'No missing volumes. Try Find a book to explore another series.',upcoming:'No upcoming volumes.',activity:'No active transfers or imports.'})[tab]));
    list.replaceChildren(fragment);
  }
  async function watch(key){
    if(key!==epoch||main.hidden)return;
    try{
      if(!document.hidden&&!sheet.open){
        const data=await api({action:'activity'});
        if(key!==epoch)return;
        if(sheet.open){timer=setTimeout(()=>watch(key),5000);return;}
        const changed=JSON.stringify(data.rows)!==JSON.stringify(activity)||
          JSON.stringify(discoveries)!==JSON.stringify(data.discoveries||[]);
        discoveries=data.discoveries||[];SeriesPicker.tagExact(discoveries,api);
        if(unavailable)signal('');
        if(changed||unavailable){
          const removed=activity.some(old=>!data.rows.some(r=>r.book===old.book));
          activity=data.rows;unavailable=false;
          if(removed){enter(tab);return;}
          paint();
        }
      }
    }catch{
      if(key!==epoch)return;
      unavailable=true;signal('Live updates unavailable. Retrying…');paint();
    }
    if(key===epoch)timer=setTimeout(()=>watch(key),activity.length?5000:15000);
  }
  async function enter(next,text=''){
    if(!profile?.missing)return;
    clearTimeout(timer);
    const key=++epoch;tab=next;
    show('missing');query.value='';list.replaceChildren();signal('Checking Wizarrd…');
    refresh.disabled=true;
    for(const b of tabs.children)b.disabled=true;
    query.disabled=true;find.disabled=true;
    try{
      const [series,live]=await Promise.all([api({action:'gaps'}),api({action:'activity'})]);
      if(key!==epoch)return;
      gaps=series.rows.flatMap((e,group)=>e.books.map(b=>({...b,series:e.series,group})));
      discoveries=live.discoveries||[];SeriesPicker.tagExact(discoveries,api);
      activity=live.rows;unavailable=false;signal(text);paint();
      timer=setTimeout(()=>watch(key),activity.length?5000:15000);
    }catch{if(key===epoch){unavailable=true;signal('Could not load Wizarrd. Check your server and tap Refresh.');}}
    finally{
      if(key===epoch){
        refresh.disabled=false;find.disabled=false;
        if(!unavailable){for(const b of tabs.children)b.disabled=false;query.disabled=false;}
      }
    }
  }
  return {health:()=>BookRequests.health(sheet,api),screen:display,enter,catalogue,current:()=>tab};
})();

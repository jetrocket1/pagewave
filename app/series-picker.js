'use strict';
// Windows and Pi Companion use the same per-recording tickets. Nothing here
// in a recording search starts monitoring or imports files.
const SeriesPicker=(()=>{
  const {node,button,join,size,search}=BookRequests;
  const normal=s=>String(s??'').trim().replace(/\s+/g,' ').toLowerCase();
  const number=b=>String(b.volume??'').trim();
  const part=b=>number(b)?'Book '+number(b):'';
  const key=b=>number(b)?'v'+(Number(number(b))||normal(number(b))):'t'+normal(b.title);
  const detail=r=>BookRequests.recordingInfo(r);
  function eligible(rows,name,tracked){
    const seen=new Set();
    return rows.filter(b=>{
      if(tracked?b.status!=='missing'||!b.book||b.transfer:
        normal(b.series)!==normal(name)||!b.choice||['listed','upcoming'].includes(b.status))return false;
      const id=tracked?b.book:b.choice;
      if(seen.has(id))return false;
      seen.add(id);return true;
    }).sort((a,b)=>(number(a)||'~').localeCompare(number(b)||'~',undefined,{numeric:true}));
  }
  async function open(dialog,api,name,tracked,activity,back,prepared){
    const root=node('section',null,'rqSheet rqBrowse seriesPicker'),head=node('div',null,'rqHead');
    const panel=node('div',null,'rqBody'),foot=node('div',null,'seriesFoot');
    const heading=node('h2',name),close=button('Close',()=>dialog.close());
    head.append(heading,close);panel.tabIndex=-1;
    root.append(head,panel,foot);dialog.replaceChildren(root);
    dialog.setAttribute('aria-label','Search series · '+name);
    dialog.addEventListener('close',()=>dialog.removeAttribute('aria-label'),{once:true});
    if(!dialog.open)dialog.showModal();
    const updateSlots=BookRequests.allowance(dialog,root,head,api);
    const live=()=>dialog.open&&root.isConnected;
    const status=node('p','Checking available books…');
    status.setAttribute('role','status');
    const results=node('div'),choices=new Map();
    const leave=button(back?'Back to books':'Back',()=>{dialog.close();back?.();});
    const settings=BookRequests.searchPreferences(api);
    const loaded=[];
    let completed=false;
    function showCounts(){
      const found=loaded.filter(([,reply])=>reply.rows?.some(r=>r.choice));
      const shown=found.filter(([,reply])=>BookRequests.recordingMatches(reply.rows,settings.prefs).some(r=>r.choice));
      status.textContent=shown.length+' of '+loaded.length+' editions matched. '+
        (shown.length<found.length?'Adjust Filters to see hidden recordings.':shown.length?'Choose one recording per volume.':'Try another search later.');
    }
    const filters=BookRequests.filterControls(settings,false,()=>{
      const previous=[...choices.values()];
      choices.clear();results.replaceChildren();
      for(const [volume,reply] of loaded)add(volume,reply,previous);
      if(completed)showCounts();
      if(previous.length!==choices.size)status.textContent+=' Filtered-out selections were cleared.';
      update();
    });
    panel.append(status,filters,results);foot.append(leave);
    const showActivity=()=>{dialog.close();activity();};
    const focus=()=>{panel.scrollTop=0;panel.focus({preventScroll:true});};
    focus();
    async function run(action,book,fields={}){
      const params={book:book?.book||0,asin:book?.asin||''};
      const ask=()=>api({action,...params,...fields});
      let reply=await search(action,ask,live,()=>{status.textContent='Waiting for Wizarrd…';});
      const ticket=reply.ticket||fields.ticket,limit=Date.now()+600000;
      const label=status.textContent;
      while(live()&&['searching','sending'].includes(reply.state)){
        if(reply.stage&&reply.state==='searching')status.textContent=label+' · '+reply.seconds+'s'+
          (reply.ahead?' · '+reply.ahead+' ahead':'')+(reply.sources||[]).map(s=>' · '+s.name+': '+s.status).join('');
        if(!ticket||Date.now()>limit)throw Error();
        await new Promise(resolve=>setTimeout(resolve,1300));
        if(!live())throw Error();
        reply=await api({action:params.book?'poll':'singleStatus',...params,ticket});
      }
      return {...reply,ticket};
    }
    const review=button('Review selection',confirm,true);
    let sending=false,position=0,searching=true;
    function total(){
      const chosen=[...choices.values()];
      return join([chosen.length+' selected',size(chosen.reduce((n,c)=>n+Number(c.r.size||0),0))]);
    }
    function update(){
      review.disabled=!choices.size||searching;
      review.textContent=choices.size?'Review · '+total():'Review selection';
    }
    function add(b,result,previous=[]){
      const section=node('details',null,'seriesVolume'),summary=node('summary');
      summary.append(node('strong',join([part(b),b.title])),
        node('small',join([b.author,b.narrator,b.lang?.toUpperCase(),b.minutes&&b.minutes+' min'])));
      const all=result.rows?.filter(r=>r.choice)||[];
      const list=BookRequests.recordingMatches(all,settings.prefs);
      const caption=list.length+' recording'+(list.length===1?'':'s');
      const state=node('small',list.length?caption:all.length?'Filtered out · adjust Filters':result.partial?'Search incomplete':result.state==='ready'?'No recordings found':
        result.state==='changed'?'Already listed or expired':'Search unavailable');
      state.className='seriesState';summary.append(state);
      section.append(summary);results.append(section);
      if(result.partial&&all.length)state.append(' · Some sources unavailable');
      for(const r of list){
        const action=button('',()=>{
          const previous=choices.get(key(b));
          if(previous){
            choices.delete(key(b));previous.toggle(false);
          }
          if(previous?.r!==r){
            choices.set(key(b),{b,r,ticket:result.ticket,toggle});toggle(true);
          }
          update();
        });
        function toggle(on){
          action.setAttribute('aria-pressed',String(on));
          marker.textContent=on?'✓ Selected':'Select';
          state.textContent=on?'✓ '+join([r.source,size(r.size)]):caption;
          section.classList.toggle('picked',on);
        }
        const marker=node('span','Select');
        action.className='seriesOption';action.setAttribute('aria-pressed','false');
        action.append(node('strong',r.title),node('small',detail(r)),marker);section.append(action);
        if(previous.some(item=>item.b===b&&item.r===r)){
          choices.set(key(b),{b,r,ticket:result.ticket,toggle});toggle(true);
        }
      }
    }
    function confirm(){
      if(!live()||sending||searching||!choices.size)return;
      position=panel.scrollTop;
      panel.replaceChildren(node('p',total()),node('small','Torrents may upload while downloading. Approve only recordings you can download and share. You’ll review imports separately in Activity.'));
      for(const {b,r} of choices.values()){
        const row=node('div',null,'rqEntry');
        row.append(node('strong',join([part(b),b.title])),node('small',r.title),node('small',detail(r)));
        panel.append(row);
      }
      foot.replaceChildren(button('Edit',()=>{
        panel.replaceChildren(status,filters,results);panel.scrollTop=position;
        foot.replaceChildren(leave,review);review.focus();
      }),button('Approve '+choices.size+' download'+(choices.size===1?'':'s'),submit,true));
      updateSlots.guard(foot.lastElementChild,[...choices.values()].map(v=>v.r));
      if([...choices.values()].some(v=>v.r.sourceId)){
        const save=button('Save for later',async()=>{
          save.disabled=true;
          let count=0;
          for(const {b,r,ticket} of choices.values()){
            if(!live()||sending)break;
            try{
              const response=await api({action:'saveRecording',book:b.book||0,ticket,choice:r.choice});
              if(response.state==='saved')count++;
            }catch{break;}
          }
          save.textContent=count+' saved';updateSlots();
        });
        foot.lastElementChild.before(save);
      }
      focus();
    }
    async function submit(){
      if(!live()||sending)return;
      sending=true;
      if(!tracked)BookRequests.endSession();
      panel.replaceChildren(status,node('small','Keep this window open. Closing stops any approvals that haven’t been sent.'));
      foot.replaceChildren();focus();
      let queued=0,attempted=0;
      for(const {b,r,ticket} of choices.values()){
        if(!live())return;
        status.textContent='Sending '+(++attempted)+' of '+choices.size+'…';
        let state,limited;
        try{
          const reply=await run(tracked?'approve':'approveSingle',b,{ticket,choice:r.choice});
          state=reply.state;limited=state==='blocked'&&reply.issue==='limited';
        }
        catch{state='uncertain';}
        if(!live())return;
        const ok=state==='queued',known=['changed','blocked','busy'].includes(state);
        if(ok)queued++;
        panel.append(node('p',join([b.title,ok?'Queued':limited?'Source unavailable · check saved recordings':known?'Not queued · Search again':'Unconfirmed · Check Activity'])));
        if(limited||(!ok&&!known))break;
      }
      updateSlots();
      const skipped=choices.size-attempted;
      status.textContent=queued+' of '+choices.size+' queued.'+(skipped?' '+skipped+' not sent.':'');
      foot.append(button('View Activity',showActivity,true));focus();
    }
    try{
      const cat=tracked?null:prepared||await run('catalogue',null,{query:name});
      if(!live())return;
      if(cat&&cat.state!=='catalogue')throw Error();
      const rows=eligible(tracked||cat.rows,name,!!tracked);
      if(!rows.length){
        status.textContent='No available volumes found. Check Missing books for monitored titles or try another series name.';
        return;
      }
      // Each source lookup runs individually. Display completed results as
      // they arrive, and stop submitting work when this sheet is dismissed.
      const queue=button('Finish searches on Pi',async()=>{
        queue.disabled=true;
        try{
          const reply=await api({action:'queueSeries',book:tracked?rows[0].book:0,ticket:cat?.ticket||'',query:name});
          if(reply.state!=='scheduled')throw Error();
          if(!live())return;
          BookRequests.system(dialog,api,showActivity);
        }catch{queue.textContent='Check System health';queue.disabled=false;queue.onclick=()=>BookRequests.system(dialog,api,showActivity);}
      });
      foot.append(queue,review);update();
      let count=0;
      for(const b of rows){
        if(!live())return;
        status.textContent='Searching '+(++count)+' of '+rows.length+' · '+b.title;
        const result=tracked?await run('start',b):await run('recordings',b,{ticket:cat.ticket,choice:b.choice});
        if(!live())return;
        const reply=result.state==='ready'&&result.ticket?result:{state:result.state};
        loaded.push([b,reply]);add(b,reply);
      }
      queue.remove();searching=false;update();
      completed=true;showCounts();
    }catch{
      if(live()){
        searching=false;update();
        status.textContent='Search interrupted. Review any matches below or go back and search again.';
      }
    }
  }
  // An exact edition can be tagged once per session. A refused change stays
  // available for review. No automatic retries of a write with a lost response.
  const attempted=new Set();
  async function tagExact(rows,api){
    for(const item of rows){
      if(!item.exact||item.linked||attempted.has(item.ticket))continue;
      attempted.add(item.ticket);
      try{
        const reply=await api({action:'seriesAuto',ticket:item.ticket});
        if(reply.state!=='seriesLinked')break;
      }catch{break;}
    }
  }
  const describe=b=>join([b.series,part(b)]);
  function discovery(dialog,api,items,activity,refresh){
    const root=node('section',null,'rqSheet rqBrowse'),head=node('div',null,'rqHead');
    const heading=node('h2','Discovered series'),body=node('div',null,'rqBody');
    head.append(heading,button('Close',()=>dialog.close()));
    body.tabIndex=-1;
    root.append(head,body);dialog.replaceChildren(root);
    dialog.setAttribute('aria-label','Discovered series');
    if(!dialog.open)dialog.showModal();
    const live=()=>dialog.open&&root.isConnected;
    let generation=0;
    const draw=(title,...content)=>{
      heading.textContent=title;body.replaceChildren(...content);
      body.scrollTop=0;body.focus({preventScroll:true});
    };
    function list(){
      generation++;
      draw('Discovered series',node('small','From books in your library. Choose a series to compare volumes.'));
      for(const b of items){
        const row=node('article',null,'rqEntry');
        row.append(node('strong',describe(b)),node('small',join([b.title,b.author])),
          node('small',b.linked?'In your library':b.exact?'Edition matched':'Check this match'),
          button('View series',()=>view(b)));
        body.append(row);
      }
    }
    async function view(item,action='seriesView'){
      const key=++generation;
      const current=()=>live()&&key===generation;
      const ask=action=>api({action,ticket:item.ticket});
      draw(item.series,node('p',action==='seriesView'?'Checking volumes…':'Saving your choice…'));
      try{
        const result=await ask(action);
        if(!current())return;
        if(result.state==='catalogue'){
          return open(dialog,api,item.series,null,activity,()=>discovery(dialog,api,items,activity,refresh),result);
        }
        if(result.state==='seriesLinked'){item.linked=true;return view(item);}
        if(result.state==='seriesMonitored'){
          draw(item.series,node('p','Monitoring future releases. Downloads and imports still need approval.'),
            button('Show missing books',()=>{dialog.close();refresh();},true));
          return;
        }
        if(result.state!=='seriesView'){
          const msg=result.state==='protected'?'The library entry is locked, already grouped or not editable. Check Audiobookshelf.':
            result.state==='blocked'?'Check the existing monitoring settings in Wizarrd. No automation rules were changed.':
            'Refresh Missing books to check the latest series details.';
          draw(item.series,node('p',msg),button('Refresh',()=>{dialog.close();refresh();}));return;
        }
        const b=result.item,rows=result.rows;
        const count=state=>rows.filter(r=>r.status===state).length;
        const stats=join([count('owned')+' owned',count('missing')+' missing',count('upcoming')+' upcoming']);
        const tools=node('div',null,'rqActions');
        draw(b.series,node('strong',stats),node('small',join([b.title,b.author,part(b)])));
        if(count('missing'))tools.append(button('Search missing books',()=>view(item,'seriesSearch'),true));
        if(b.linked)tools.append(button('Monitor series',()=>view(item,'seriesMonitor')));
        else tools.append(button('Review match',()=>{
          draw('Review match',node('h3',b.title),node('small',b.author),
            node('p','Add '+describe(b)+' to this audiobook in Audiobookshelf? Your files and progress stay in place.'),
            button('Back',()=>view(item)),button('Save series',()=>view(item,'seriesApply'),true));
        }));
        body.append(node('p',b.linked?'Monitoring checks for future volumes. Downloads stay manual.':
          'Check the title and author before adding series details.'),tools);
        const labels={owned:'Owned',missing:'Missing',upcoming:'Upcoming',listed:'Already listed'};
        for(const r of rows){
          const row=node('div',null,'rqEntry');
          row.append(node('strong',join([part(r),r.title])),node('small',join([labels[r.status],r.status==='upcoming'&&r.date])));
          body.append(row);
        }
        body.append(button('Back to discoveries',list));
      }catch{
        if(current())draw(item.series,node('p','Could not confirm the series status. Refresh Missing books.'),
          button('Refresh',()=>{dialog.close();refresh();}));
      }
    }
    list();
  }
  return {open,eligible,discovery,tagExact};
})();

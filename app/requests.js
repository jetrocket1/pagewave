'use strict';
// Shared by the Windows owner view and the opt-in Pi Companion.
const BookRequests=(()=>{
  function node(tag,text,cls){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    return el;
  }
  function button(label,fn,primary=false){
    const b=node('button',label,primary?'rqGo':'');
    b.type='button';b.onclick=fn;return b;
  }
  const size=n=>n?Math.round(n/1048576).toLocaleString()+' MiB':'';
  const join=parts=>parts.filter(Boolean).join(' · ');
  // Only retry explicit refusals of read-only searches. A lost response
  // or an approval must never cause a second submission.
  async function search(action,ask,active,waiting){
    let reply=await ask();
    if(!['catalogue','recordings','start'].includes(action))return reply;
    for(const delay of [1300,2600,3900,5200]){
      if(reply.state!=='busy'||!active())break;
      waiting();
      await new Promise(resolve=>setTimeout(resolve,delay));
      if(!active())break;
      reply=await ask();
    }
    return reply;
  }
  // Only query strings go to local storage. Results and server choices stay
  // in this page's memory, scoped to the current signed-in catalogue owner.
  const stages={online:'Online',unconfigured:'No indexers configured',queued:'Waiting in queue',checking:'Checking book details',catalogueSearch:'Searching Audible',
    prowlarr:'Checking Prowlarr',sources:'Checking recording sources',scoring:'Checking editions',
    ready:'Results ready',catalogue:'Catalogue ready',limited:'Rate limited',auth:'Sign-in required',
    network:'Connection failed · check network or VPN',timeout:'Timed out',paused:'Paused by Prowlarr',
    unavailable:'Unavailable',failed:'Search failed',done:'Finished',pacing:'Spacing requests to this source',
    waiting:'Waiting for reply',cancelled:'Cancelled',changed:'Selection changed'};
  function describe(info){
    const line=node('div',null,'rqTrace');
    line.append(node('strong',join([info.partial?'Search incomplete':stages[info.issue||info.stage]||'Contacting Wizarrd',
      info.ahead?info.ahead+' ahead':'',info.seconds!=null?info.seconds+'s':''])));
    for(const s of info.sources||[]){
      const row=node('div',null,'rqSource');
      row.append(node('strong',s.name),node('small',join([stages[s.status]||'Checking',
        s.attempt?'Attempt '+s.attempt:'',s.count?s.count+(s.count===1?' candidate':' candidates'):'',s.ms?Math.round(s.ms/100)/10+'s':''])));
      line.append(row);
    }
    return line;
  }
  // Preferences belong to this device's paired account. Catalogue constraints
  // apply to editions, never to the reported contents of a recording.
  const formats=['M4B','MP3','M4A','AAC','FLAC','OGG','OPUS'];
  const formatLabels={'':'All formats',prefer:'Prefer M4B',...Object.fromEntries(formats.map(f=>[f,f+' only'])),unknown:'Format unknown'};
  function runtimeMinutes(value){
    if(!value.trim())return 0;
    const m=/^(\d{1,3}):([0-5]\d)$/.exec(value.trim());
    return m?(+m[1]*60 + +m[2] || null):null;
  }
  function searchPreferences(api){
    const key=api.filterScope?'pagewave.filters.'+api.filterScope:null;
    let stored;
    try{if(key)stored=JSON.parse(localStorage.getItem(key));}catch{}
    const prefs={
      format:Object.hasOwn(formatLabels,stored?.format)?stored.format:'',
      strong:stored?.strong===true,unabridged:stored?.unabridged===true,
      narrator:'',runtime:''
    };
    function save(){
      if(!key)return;
      const {format,strong,unabridged}=prefs;
      try{localStorage.setItem(key,JSON.stringify({format,strong,unabridged}));}catch{}
    }
    return {prefs,save};
  }
  function editionMatches(b,p){
    return (!p.narrator||String(b.narrator||'').toLowerCase().includes(p.narrator.toLowerCase()))&&
      (!p.runtime||Number(b.minutes)===runtimeMinutes(p.runtime));
  }
  function listingFormats(row){
    return (row.title||'').replaceAll('_',' ').toUpperCase().match(/\b(?:M4B|MP3|M4A|AAC|FLAC|OGG|OPUS)\b/g)||[];
  }
  function recordingMatches(rows,p){
    const filtered=rows.filter(r=>{
      if(p.strong&&!r.confident)return false;
      if(p.unabridged){
        const title=(r.title||'').replaceAll('_',' ');
        if(!/\bunabridged\b/i.test(title)||/\babridged\b/i.test(title))return false;
      }
      const tags=listingFormats(r);
      return !p.format||p.format==='prefer'||(p.format==='unknown'?!tags.length:tags.includes(p.format));
    });
    if(p.format==='prefer')filtered.sort((a,b)=>Number(listingFormats(b).includes('M4B'))-Number(listingFormats(a).includes('M4B')));
    return filtered;
  }
  function filterControls(settings,editions,apply){
    const {prefs:p,save}=settings;
    const box=node('details',null,'rqFilters'),summary=node('summary'),body=node('div',null,'rqFields');
    const format=node('select'),strong=node('input'),full=node('input');
    const narrator=node('input'),runtime=node('input');
    const field=(name,input,check=false)=>{
      const label=node('label');
      input.setAttribute('aria-label',name);
      if(check){input.type='checkbox';label.className='rqTick';label.append(input,document.createTextNode(name));}
      else label.append(node('span',name),input);
      body.append(label);
    };
    if(editions){
      narrator.placeholder='Any narrator';narrator.maxLength=80;
      runtime.placeholder='Any length, e.g. 22:15';runtime.maxLength=6;
      field('Narrator',narrator);field('Catalogue runtime (hours:minutes)',runtime);
      body.append(node('small','Narrator and runtime filter catalogue editions for this search session.'));
    }
    for(const [value,label] of Object.entries(formatLabels))format.add(new Option(label,value));
    field('Recording format',format);
    field('Strong matches only',strong,true);
    field('Labelled unabridged only',full,true);
    body.append(node('small','Recording filters are saved on this device. Strict filters hide listings without matching labels. Audio is checked after download.'));
    function sync(){
      narrator.value=p.narrator;runtime.value=p.runtime;
      format.value=p.format;strong.checked=p.strong;full.checked=p.unabridged;
      summary.textContent=join(['Filters',editions&&p.narrator,editions&&p.runtime,p.format&&formatLabels[p.format],
        p.strong&&'Strong matches',p.unabridged&&'Unabridged']);
    }
    const submit=button('Apply filters',()=>{
      if(editions){
        runtime.setCustomValidity(runtimeMinutes(runtime.value)===null?'Enter hours and minutes, for example 22:15.':'');
        if(!runtime.reportValidity())return;
        p.narrator=narrator.value.trim();p.runtime=runtime.value.trim();
      }
      p.format=format.value;p.strong=strong.checked;p.unabridged=full.checked;
      save();box.open=false;sync();apply();
    },true);
    runtime.oninput=()=>runtime.setCustomValidity('');
    const reset=button('Reset filters',()=>{
      format.value='';strong.checked=full.checked=false;narrator.value=runtime.value='';submit.click();
    });
    const actions=node('div',null,'rqActions');
    actions.append(reset,submit);body.append(actions);
    box.append(summary,body);sync();return box;
  }
  function recordingInfo(r){
    const verdict=r.confident?'Strong match':'Check edition';
    const score=Number.isInteger(r.matchScore)?' · '+r.matchScore+'/100':'';
    return join([verdict+score,r.matchDetails,r.source,size(r.size)]);
  }
  function trackText(r){
    if(!r?.total)return 'Checking the recording…';
    const time=r.eta>0?(r.eta<60?' · Under a minute left':' · About '+Math.ceil(r.eta/60)+' min left'):'';
    return 'Checking track '+r.track+' of '+r.total+time;
  }
  function trackPanel(){
    const panel=node('div',null,'rqVerify'),text=node('strong'),meter=node('progress');
    meter.setAttribute('aria-label','Audio verification');
    panel.append(text,meter,node('small','The Pi will keep checking if you leave. Return to Activity to review the result.'));
    panel.update=(r={})=>{
      text.textContent=trackText(r);
      if(r.total){meter.max=r.total;meter.value=r.track-1;}
    };
    panel.update();
    return panel;
  }
  const background=new Set();
  function later(label,resume){
    const b=button(label,()=>{if(document.querySelector('dialog[open]'))return;
      b.remove();background.delete(b);resume();},true);
    let rack=document.querySelector('.rqRack');
    if(!rack){rack=node('div',null,'rqRack');rack.setAttribute('aria-live','polite');document.body.append(rack);}
    background.add(b);rack.append(b);return b;
  }
  // A rolling slot returns when its own grab expires. Refresh the signed count
  // at that boundary rather than assuming another device hasn't used it.
  function allowance(dialog,root,head,request,showSaved,onSources){
    const box=node('div',null,'rqQuota');
    head.after(box);
    box.hidden=true;
    let timer,rows=[],until=0,loading=false,again=false,sources=null,gate;
    function check(){
      if(!gate||!root.contains(gate.button))return;
      const counts=new Map();
      gate.button.disabled=gate.items.some(item=>{
        const r=sources?.find(row=>item.sourceId?row.sourceId===item.sourceId:row.source===item.source);
        if(!r)return !!item.sourceId;
        const n=(counts.get(r)||0)+1;counts.set(r,n);
        return r.availability==='paused'||r.availability==='unknown'||r.status==='unknown'||(Number.isInteger(r.left)&&r.left<n);
      });
      gate.button.title=gate.button.disabled?'Check source availability and remaining slots':'';
    }
    refresh.guard=(button,items)=>{gate={button,items};check();};
    const live=()=>dialog.open&&root.isConnected&&box.isConnected;
    const clock=n=>[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':');
    function tick(){
      if(!live())return;
      const now=Date.now();
      if(!document.hidden&&now>=until)return refresh();
      for(const {el,end,prefix} of rows){
        const left=Math.ceil((end-now)/1000);
        if(!document.hidden&&left<=0)return refresh();
        el.textContent=prefix+clock(Math.max(0,left));
      }
      timer=setTimeout(tick,1000);
    }
    async function refresh(){
      if(!live())return;
      if(loading){again=true;return;}
      loading=true;clearTimeout(timer);
      let info;
      try{info=await request({action:'allowance'});}catch{}
      loading=false;
      if(!live())return;
      if(again){again=false;return refresh();}
      rows=[];box.replaceChildren();
      const entries=info?.state==='allowance'&&Array.isArray(info.rows)?info.rows:[];
      sources=entries;check();onSources?.(entries);
      if(showSaved&&info?.saved?.length){
        box.append(button('Saved recordings ('+info.saved.length+')',()=>showSaved(info.saved)));
      }
      for(const item of entries){
        const line=node('div',null,'rqBudget');
        const {status,source,limit,left,nextIn,hours}=item;
        const valid=status==='limited'&&Number.isInteger(limit)&&limit>0&&Number.isInteger(left)&&
          left>=0&&left<=limit&&[1,24].includes(hours)&&Number.isInteger(nextIn)&&nextIn>=0;
        const label=valid?left+' of '+limit+' downloads left':status==='uncapped'?'No local download limit':'Allowance unavailable';
        if(item.availability==='paused'){
          const pause=node('strong');
          pause.setAttribute('role','timer');
          rows.push({el:pause,end:Date.now()+item.cooldown*1000,prefix:'Source paused · recheck in '});
          line.append(pause,node('div',item.reason||'Prowlarr paused this source','rqReason'));
        }else if(item.availability==='unknown')line.append(node('strong',item.reason||'Source status unavailable'));
        else if(item.recovery)line.append(node('strong','Source available again'));
        line.append(node('strong',label));
        if(valid&&nextIn>0){
          const el=node('span');
          el.setAttribute('role','timer');
          rows.push({el,end:Date.now()+nextIn*1000,prefix:'Next slot in '});line.append(el);
        }
        line.append(node('small',join([source,valid?'Rolling '+hours+'h':''])));
        if(valid){
          const meter=node('meter');
          meter.setAttribute('aria-label','Remaining downloads for '+source);
          meter.max=limit;meter.value=left;
          line.append(meter);
        }
        box.append(line);
      }
      if(info?.state==='unavailable'||!info)box.append(node('small','Download allowance unavailable'));
      box.hidden=!box.childElementCount;
      until=Date.now()+60000;
      tick();
    }
    refresh();
    return refresh;
  }
  function system(dialog,request,done,seriesAction,initial='Activity',back){
    const root=node('section',null,'rqSheet rqBrowse'),head=node('div',null,'rqHead'),body=node('div',null,'rqBody');
    head.append(node('h2','System health'),button('Close',()=>dialog.close()));
    const nav=node('div',null,'rqNav'),list=node('div');
    let selected=initial,data;
    function line(parent,title,detail){
      const item=node('div',null,'rqEntry');
      item.append(node('strong',title),node('small',detail));parent.append(item);return item;
    }
    let generation=0;
    async function cleanup(message={action:'cleanupList'}){
      const key=++generation,active=()=>dialog.open&&dialog.contains(list)&&key===generation;
      list.textContent='Checking download copies…';
      try{
        const result=await request(message);
        if(!active())return;
        if(result?.state!=='cleanup')throw Error();
        list.replaceChildren();
        if(result.notice)list.append(node('p',result.notice));
        if(result.busy){
          const status=node('p','Checking files on the Pi. You can close this window.');
          status.setAttribute('role','status');list.append(status);
          setTimeout(()=>{if(active())cleanup();},3500);return;
        }
        const label=node('label','Review after import','rqDelay'),select=node('select');
        for(const h of [0,24,72,168,336,720]){
          const option=node('option',h===0?'Immediately':h===24?'24 hours':h/24+' days');
          option.value=h;option.selected=h===result.hours;select.append(option);
        }
        select.onchange=()=>cleanup({action:'cleanupHours',book:Number(select.value)});
        label.append(select);list.append(label,node('small','Applies to all devices. Pagewave checks automatically. Removal requires your approval.'));
        if(!result.rows.length)list.append(node('p','No download folders to review.'));
        const ready=result.rows.filter(r=>r.ticket);
        if(result.batchTicket&&ready.length>1){
          const total=size(ready.reduce((sum,r)=>sum+r.size,0));
          list.append(button('Review all '+ready.length+' · '+total,()=>{
            const keep=button('Keep all files',()=>cleanup());
            list.replaceChildren(node('h3','Remove '+ready.length+' duplicates?'),
              node('p','Permanently remove these download folders ('+total+') and their stopped qBittorrent entries. Library copies stay. Changed or active downloads are skipped.'));
            for(const r of ready)line(list,r.title,size(r.size));
            list.append(keep,button('Remove all '+ready.length,()=>cleanup({action:'approveCleanupBatch',ticket:result.batchTicket})));
            body.scrollTop=0;keep.focus({preventScroll:true});
          },true));
        }
        for(const r of result.rows){
          const row=line(list,r.title,join([size(r.size),r.detail]));
          if(!r.ticket)continue;
          row.append(button('Review',()=>{
            const keep=button('Keep files',()=>cleanup());
            list.replaceChildren(node('h3',r.title),node('p','Permanently remove the duplicate download folder ('+size(r.size)+') and its stopped qBittorrent entry? The Audiobookshelf copy stays.'),
              keep,button('Remove duplicate',()=>cleanup({action:'approveCleanup',ticket:r.ticket})));
            body.scrollTop=0;keep.focus();
          }));
        }
        list.append(button('Refresh',()=>cleanup()));
      }catch{
        if(active()){
          list.textContent=message.action.startsWith('approveCleanup')?'Removal unconfirmed. Refresh to check the latest status.':'Review unavailable. Check that Wizarrd and Companion are updated.';
          list.append(button('Refresh',()=>cleanup()));
        }
      }
    }
    function paint(){
      generation++;
      list.replaceChildren();
      for(const b of nav.children)b.setAttribute('aria-pressed',String(b.textContent===selected));
      refresh.hidden=selected==='Cleanup';
      if(selected==='Cleanup'){cleanup();return;}
      if(selected==='Activity'){
        list.append(node('p','Approval history · newest first'));
        for(const item of data.history){
          const d=node('details',null,'rqReceipt'),summary=node('summary'),latest=item.events[0];
          summary.append(node('strong',item.title),node('small',latest.message),
            node('small',new Date(latest.at*1000).toLocaleString()));
          d.append(summary,node('small',join([item.release,'Reference '+item.reference])));
          for(const e of item.events)d.append(node('p',join([new Date(e.at*1000).toLocaleString(),e.message])));
          list.append(d);
        }
        if(!data.history.length)list.append(node('small','New approvals will appear here, even after a restart.'));
      }else if(selected==='Searches'){
        list.append(node('p','Shared on this server for 24 hours. Refreshing a search never approves a download.'));
        for(const task of data.pending){
          const row=line(list,task.query||task.book.title,join([task.book.author,task.state==='expired'?'Choices expired':task.state]));
          row.append(button(task.state==='expired'?'Search again':'View search',()=>{
            const tracked=task.book.book?task.book:null;
            const memory=tracked?null:{query:task.query,selected:task.query?null:task.book,save(){},until:Date.now()+600000};
            open(dialog,request,done||(()=>system(dialog,request,done,seriesAction)),tracked,false,memory,seriesAction,task);
          }));
        }
        if(!data.pending.length)list.append(node('small','No searches to resume.'));
      }else{
        const issue=data.attention||(data.issues.length?['Library review needed','Review the flagged records below.']:null);
        list.append(issue?summary(...issue):summary('Checks complete','Review service responses and library checks below.',true));
        const services=node('div',null,'rqChecks');
        for(const check of data.checks)line(services,check.name,join([check.text,check.ms!=null&&check.ms+' ms']));
        list.append(services);
        list.append(node('h3','Library checks'));
        for(const issue of data.issues)line(list,issue.name,issue.text);
        if(!data.issues.length)list.append(node('small','No discrepancies found in the checked records.'));
        list.append(button('Search health',()=>health(dialog,request,back,done,seriesAction)));
      }
    }
    for(const name of ['Activity','Searches','Checks','Cleanup'])nav.append(button(name,()=>{selected=name;if(!data&&name!=='Cleanup')refresh.click();else paint();body.scrollTop=0;}));
    const refresh=button('Run diagnostics',async()=>{
      refresh.disabled=true;nav.hidden=true;list.textContent='Checking services…';
      try{
        data=await request({action:'reliability'});
        if(data?.state!=='reliability')throw Error();
        nav.hidden=false;paint();
      }catch{list.textContent='Cannot read the system report. Check pairing and the v10 Wizarrd integration.';}
      finally{refresh.disabled=false;}
    });
    body.append(nav,list,refresh);if(back)body.append(button('Back to search',back));root.append(head,body);dialog.replaceChildren(root);
    dialog.setAttribute('aria-label','System health');dialog.showModal();
    if(initial==='Cleanup')paint();else refresh.click();
  }
  function summary(title,hint,ok=false){
    const lead=node('div',null,'rqSummary');
    lead.setAttribute('role','status');
    if(ok)lead.classList.add('rqClear');
    lead.append(node('strong',title),node('small',hint));
    return lead;
  }
  function searchSummary(data,slots){
    if(data.attention)return summary(...data.attention);
    if(data.manager!=='online')return summary('Check Prowlarr','Check the service and its sources on the Pi, then refresh.');
    if(data.vpn!=='healthy')return summary('Check the VPN','Confirm that the tunnel is connected, then refresh.');
    if(!slots)return summary('Checking sources…','Waiting for the download allowance.');
    if(!slots.length)return summary('Sources unconfirmed','Refresh to check your configured sources.');
    if(slots.some(r=>r.availability==='paused'))
      return summary(slots.length===1?'Source paused':'Some sources are paused','Wait for the source countdown before retrying. Download slots are separate.');
    if(slots.some(r=>r.availability!=='ready'||r.status==='unknown'))
      return summary('Source status unclear','Refresh before approving a download.');
    if(slots.some(r=>r.left===0))return summary('Download limit reached','You can search now. Wait for a new slot on that source to download.');
    const last=data.rows[0];
    if(last?.partial||last?.issue||['timeout','failed'].includes(last?.stage))
      return summary('Last search incomplete','Services are online. Check the latest search below before retrying.');
    return summary('Ready to search',last?'Prowlarr and the VPN are online.':'No recent searches. Try a title to check results.',true);
  }
  function health(dialog,request,back,done,seriesAction){
    const root=node('section',null,'rqSheet rqBrowse rqHealth'),head=node('div',null,'rqHead'),body=node('div',null,'rqBody');
    const lead=node('div'),list=node('div'),actions=node('div',null,'rqActions');
    head.append(node('h2','Search health'),button('Close',()=>dialog.close()));
    let updateSlots,slots,data;
    const show=()=>{if(data)lead.replaceChildren(searchSummary(data,slots));};
    const refresh=button('Refresh',async()=>{
      refresh.disabled=true;data=null;slots=null;
      lead.replaceChildren(summary('Checking services…','Contacting Wizarrd on the Pi.'));
      list.replaceChildren();
      try{
        const pending=request({action:'searchHealth'});
        if(updateSlots)updateSlots();
        else updateSlots=allowance(dialog,root,actions,request,null,rows=>{slots=rows;show();});
        const result=await pending;
        if(!dialog.open||!dialog.contains(root))return;
        if(!Array.isArray(result?.rows))throw Error();
        data=result;show();
        const services=node('div',null,'rqServices');
        services.append(node('span',join(['Prowlarr',stages[data.manager]||'Unknown',data.latency!=null&&data.latency+' ms'])),
          node('span','VPN '+(data.vpn||'unknown')));
        list.append(services);
        if(data.vpnDetail)list.append(node('small',data.vpnDetail));
        if(data.vpnHistory)list.append(node('small',data.vpnHistory));
        if(data.rows.length)list.append(node('h3','Recent searches'));
        for(const row of data.rows){
          const item=node('details',null,'rqSearchLog'),label=node('summary');
          const age=row.age<60?'Just now':Math.floor(row.age/60)+' min ago';
          const state=row.partial?'Partial results':stages[row.issue||row.stage]||'Checking';
          label.append(node('strong',row.kind),node('small',join([state,age])));
          item.append(label,describe(row));list.append(item);
        }
      }catch{
        lead.replaceChildren(summary('Wizarrd unavailable','Check your connection to the Pi, then refresh.'));
      }finally{refresh.disabled=false;}
    });
    actions.append(refresh,button('System health',()=>system(dialog,request,done,seriesAction,'Checks',back)));
    body.append(lead,actions,list);
    if(back)body.append(button('Back to search',back));
    root.append(head,body);dialog.replaceChildren(root);
    dialog.setAttribute('aria-label','Search health');dialog.showModal();refresh.click();
  }
  let session;
  function endSession(){session=null;for(const b of background)b.remove();background.clear();}
  function openCatalogue(dialog,scope,request,done,seriesAction){
    if(!scope)return;
    if(session?.scope!==scope){
      const key='pagewave.recent.'+scope;
      let recent=[];
      try{
        const stored=JSON.parse(localStorage.getItem(key));
        if(Array.isArray(stored))recent=stored.filter(s=>typeof s==='string'&&s.length>=2&&s.length<=120).slice(0,6);
      }catch{}
      session={scope,recent,save(term){
        this.recent=term?[term,...this.recent.filter(s=>s.toLowerCase()!==term.toLowerCase())].slice(0,6):[];
        try{
          if(term)localStorage.setItem(key,JSON.stringify(this.recent));
          else localStorage.removeItem(key);
        }catch{}
      }};
    }
    open(dialog,request,done,null,false,session,seriesAction);
  }
  function open(dialog,request,done,book=null,review=false,memory=null,seriesAction=null,resume=null){
    const root=node('section',null,'rqSheet rqBrowse'),panel=node('div',null,'rqBody'),header=node('div',null,'rqHead');
    const heading=node('h2',review?'Review import':book?'Find a recording':'Find a book');
    const close=()=>dialog.close();
    header.append(heading,button('Close',close));
    root.append(header,panel);dialog.replaceChildren(root);
    dialog.setAttribute('aria-label',heading.textContent);
    dialog.addEventListener('close',()=>dialog.removeAttribute('aria-label'),{once:true});
    panel.tabIndex=-1;
    dialog.showModal();
    const updateSlots=review?null:allowance(dialog,root,header,request,savedChoices);
    let busy=false,query=memory?.query||'',catalogue=memory?.catalogue||null,selected=memory?.selected||book;
    const settings=searchPreferences(request);
    if(memory?.filters)Object.assign(settings.prefs,memory.filters);
    const fresh=()=>!memory||Date.now()<memory.until;
    let view='';
    const scroll=()=>{if(memory&&view&&dialog.open&&root.isConnected)memory[view]=panel.scrollTop;};
    panel.addEventListener('scroll',scroll);
    const active=()=>dialog.open&&root.isConnected&&(!memory||resume||memory===session);
    const status=text=>{const p=node('p',text);p.setAttribute('role','status');return p;};
    function draw(...children){
      scroll();view='';
      panel.replaceChildren(...children);panel.scrollTop=0;panel.focus({preventScroll:true});
    }
    function entry(title,detail,...buttons){
      const row=node('div',null,'rqEntry');
      row.append(node('strong',title),node('small',detail),...buttons);return row;
    }
    function searchForm(){
      const form=node('form',null,'rqSearch'),field=node('input');
      field.type='search';field.required=true;field.minLength=2;field.maxLength=120;
      field.autocomplete='off';field.placeholder='Title, author or series';field.value=query;
      field.setAttribute('aria-label','Title, author or series');
      const submit=node('button','Search','rqGo');submit.type='submit';
      form.append(field,submit);
      form.onsubmit=e=>{
        e.preventDefault();const term=field.value.trim();
        if(term.length>=2&&!busy){
          query=term;catalogue=null;memory.save(term);run('catalogue',{query});
        }
      };
      return form;
    }
    function recent(){
      if(!memory?.recent.length)return;
      const head=node('div',null,'rqRecentHead'),items=node('div',null,'rqRecent');
      head.append(node('small','Recent searches'),button('Clear history',()=>{
        view='';memory.save(null);memory.query=query='';memory.catalogue=catalogue=null;
        memory.recording=memory.selected=null;memory.booksTop=memory.hitsTop=0;titles();
      }));
      for(const term of memory.recent){
        const chip=button(term,()=>{
          const form=panel.querySelector('form');
          form.querySelector('input').value=term;form.requestSubmit();
        });
        chip.title=term;items.append(chip);
      }
      panel.append(head,items);
    }
    function extraSource(title,back){
      function lookup(live){
        const result=status(live?'Searching live listings…':'Checking shared shelf…');
        draw(button('Back to results',back),node('h3','I Am Going To Read','rqExternal'),
          node('strong',title),node('small','Search only · Narrator and runtime unverified'),result);
        request({action:'externalSearch',query:title,live}).then(reply=>{
          if(!active()||!result.isConnected)return;
          if(reply.state==='external'){
            const count=reply.rows.length;
            result.textContent=(live?'Live listings':'Shared shelf')+' · '+(count?count+' possible match'+(count===1?'':'es'):'No matches');
            for(const row of reply.rows)panel.append(entry(row.title,join([row.author,row.format,size(row.size)])));
          }else result.textContent=({timeout:'Source timed out. Try again later.',limited:'Source rate limited. Try later.',
            busy:'Another lookup is running. Try again shortly.'})[reply.state]||'Source unavailable. Check Pi Companion.';
          panel.append(button(live?'Check shared shelf':'Send title to live search',()=>lookup(!live)));
        }).catch(()=>{result.textContent='Check the connection to Pi Companion 12.2 or later.';});
      }
      return button('Check I Am Going To Read',()=>lookup(false));
    }
    function edition(b,action){
      const row=node('article',null,'rqEntry rqEdition'),details=node('div');
      if(typeof b.cover==='string'&&b.cover.length<=32768&&/^\/9j\/[A-Za-z0-9+/]+=*$/.test(b.cover)){
        const image=node('img');image.alt='';image.loading='lazy';image.decoding='async';
        image.onerror=()=>image.remove();
        image.src='data:image/jpeg;base64,'+b.cover;
        row.append(image);
      }
      details.append(node('strong',b.title));
      const line=(text,cls)=>{if(text)details.append(node('small',text,cls));};
      if(b.series)line(join([b.series,b.volume!=null&&b.volume!==''?'Book '+b.volume:'']),'rqRating');
      if(b.subtitle&&b.subtitle!==b.title)line(b.subtitle);
      line(join([b.author,b.narrator&&'Read by '+b.narrator]),'rqCredit');
      line(join([b.lang?.toUpperCase(),b.date,b.minutes&&Math.floor(b.minutes/60)+'h '+b.minutes%60+'m']));
      const score=b.rating>0&&b.rating<=5?'★ '+Number(b.rating).toFixed(1)+
        (b.ratings>0?' ('+Number(b.ratings).toLocaleString()+' ratings)':''):'';
      line(join([score,...(Array.isArray(b.genres)?b.genres.slice(0,3):[])]),'rqRating');
      if(action)details.append(action);
      row.append(details);return row;
    }
    function titles(){
      const rows=(catalogue?.rows||[]).filter(b=>editionMatches(b,settings.prefs));
      const form=searchForm();
      draw(form,filterControls(settings,true,()=>{
        query=form.querySelector('input').value;
        if(memory){
          memory.filters={narrator:settings.prefs.narrator,runtime:settings.prefs.runtime};
          memory.booksTop=0;
        }
        titles();panel.scrollTop=0;
      }),node('small','Search any series, even one you haven’t started. Wizarrd sends your query to the Audible catalogue.'));
      recent();
      const shortcuts=node('div',null,'rqActions rqShortcuts');
      const back=()=>{
        dialog.replaceChildren(root);dialog.setAttribute('aria-label',heading.textContent);
        updateSlots?.();shortcuts.querySelector('button').focus();
      };
      shortcuts.append(button('Search health',()=>health(dialog,request,back,done,seriesAction)),
        button('System health',()=>system(dialog,request,done,seriesAction,'Checks',back)));
      panel.append(shortcuts);
      if(!catalogue){panel.querySelector('input').focus();return;}
      if(memory)memory.recording=null;
      if(!fresh())panel.append(status('Saved results. Search again to refresh the choices.'));
      panel.append(status(rows.length?rows.length+' edition'+(rows.length===1?'':'s'):catalogue.rows.length?'No editions match these filters. Reset filters to see all editions.':'No editions found. Try a title, author or series name.'));
      const shown=new Set();
      for(const b of rows){
        const name=b.series?.trim();
        if(seriesAction&&name&&!shown.has(name.toLowerCase())){
          shown.add(name.toLowerCase());
          const series=button('Search series',()=>{
            scroll();
            seriesAction(name);
          });
          const group=node('div',null,'msGroup');
          group.append(node('strong',name),series);panel.append(group);
        }
        const find=button(b.status==='upcoming'?'Upcoming':!b.choice?'Already listed':'Find recordings',()=>{
          if(!fresh()){titles();panel.scrollTop=0;return;}
          selected=b;run('recordings',{ticket:catalogue.ticket,choice:b.choice});
        });
        find.disabled=!b.choice||!fresh();
        const item=edition(b,find);
        if(b.choice&&b.status!=='upcoming')find.after(extraSource(b.title,titles));
        panel.append(item);
      }
      view='booksTop';panel.scrollTop=memory?.booksTop||0;
    }
    function retry(result){
      return button('Retry failed sources',()=>run('retrySources',{ticket:result.ticket}));
    }
    function savedChoices(rows){
      if(busy)return;
      draw(node('h3','Saved recordings'),node('small','Available for up to 24 hours or until Wizarrd restarts. Review each recording before approving.'));
      for(const row of rows){
        const act=async action=>{
          if(busy)return;
          busy=true;
          try{
            const reply=await request({action,ticket:row.ticket});
            if(!active())return;
            if(reply?.state==='forgotten'){item.remove();updateSlots();return;}
            if(reply?.state!=='ready')throw Error();
            const b=reply.bookInfo;
            open(dialog,request,done,b.book?b:null,false,b.book?null:{selected:b,until:Date.now()+600000},seriesAction,{held:reply});
          }catch{if(active())draw(status('This choice could not be verified. Check Activity or run a fresh search.'));}
          finally{busy=false;}
        };
        const item=entry(row.title,join([row.source,size(row.size)]),button('Open recording',()=>act('resumeRecording')),button('Forget',()=>act('forgetRecording')));
        panel.append(item);
      }
    }
    function releases(result){
      const back=button('Back to books',titles);
      const summary=book?entry(selected.title,join([selected.author,selected.narrator])):edition(selected);
      function list(){
        const rows=resume?.held?result.rows:recordingMatches(result.rows,settings.prefs);
        const filters=filterControls(settings,false,()=>{
          if(memory)memory.hitsTop=0;
          list();panel.scrollTop=0;
        });
        const line=!result.rows.length?(result.partial?'Search incomplete.':'No matching recordings found.'):!rows.length?'No recordings match these filters. Reset filters to see all listings.':
          rows.length<result.rows.length?rows.length+' of '+result.rows.length+' recordings shown.':'Compare the recordings below.';
        draw(...(book?[]:[back]),summary,...(resume?.held?[]:[filters]),status(line+
          (result.partial?' Some sources didn’t respond. Check source status before retrying.':'')));
        if(result.sources?.length)panel.append(describe(result));
        if(!resume?.held)panel.append(extraSource(selected.title,list));
        if(result.partial)panel.append(retry(result));
        if(!fresh())panel.append(status('These recording choices expired. Go back to books and search again.'));
        for(const r of rows){
          const detail=recordingInfo(r);
          const reviewButton=button('Review',()=>{
            if(!fresh()){list();return;}
            draw(node('h3','Approve this download?'),summary,entry(r.title,detail),
              node('p','Torrents can upload while downloading. Only approve recordings you have permission to download and share. Review the import separately in Activity.'),
              button('Back to results',list),
              button('Approve download',()=>run(book?'approve':'approveSingle',{ticket:result.ticket,choice:r.choice}),true));
            const controls=panel.querySelectorAll('button');
            controls[controls.length-2].dataset.release='back';
            const confirm=controls[controls.length-1];
            confirm.dataset.release='approve';
            updateSlots.guard(confirm,[r]);
            if(r.sourceId){
              const save=button('Save for later',async()=>{
                save.disabled=true;
                try{
                  const out=await request({action:'saveRecording',book:book?.book||0,ticket:result.ticket,choice:r.choice});
                  if(out.state!=='saved')throw Error();
                  save.textContent='Saved for later';updateSlots();
                }catch{save.textContent='Could not save · refresh results';}
              });
              confirm.before(save);
            }
          });
          reviewButton.dataset.release='review';
          reviewButton.disabled=!fresh();
          const releaseRow=entry(r.title,detail,reviewButton);
          if(r.confident)releaseRow.classList.add('rqStrong');
          panel.append(releaseRow);
        }
        view='hitsTop';panel.scrollTop=memory?.hitsTop||0;
      }
      list();
    }
    function importPreview(result){
      const d=result.details;
      draw(entry(d.title,join([d.author,d.narrator,d.series,d.volume&&'#'+d.volume])),
        entry(d.release,join([d.source,size(d.size),d.audio+' audio track'+(d.audio===1?'':'s'),d.files+' file'+(d.files===1?'':'s')])),
        entry('New library folder',d.destination));
      if(d.cached)panel.append(node('small','Previous checks reused · files and destination rechecked.'));
      for(const check of d.checks)panel.append(entry((check.status==='warn'?'Warning · ':'')+check.name,check.text));
      const approve=button('Approve import',()=>run('approveImport',{ticket:result.ticket,choice:result.choice}),true);
      if(d.warning){
        const label=node('label',null,'rqWarning'),input=node('input');
        input.type='checkbox';approve.disabled=true;
        input.onchange=()=>{approve.disabled=!input.checked;};
        label.append(input,'I’ve reviewed the warnings and want this recording.');panel.append(label);
      }
      panel.append(button('Later',close),approve);
    }
    // A timeout can happen after delivery. Never resend an approval to find out.
    async function checkApproval(ticket,issue){
      const title=selected?.title||book?.title||'Selected recording';
      draw(node('h3',title),status('Checking the approval and Activity…'));
      let receipt=null,activity=null;
      const read=action=>request({action,book:book?.book||0,...(action==='activity'?{}:{ticket})});
      try{receipt=await read(book?'poll':'singleStatus');}catch{}
      if(!active())return;
      if(receipt?.state==='queued'){close();done('queued');return;}
      const sending=receipt?.state==='sending';
      try{activity=await read('activity');}catch{}
      if(!active())return;
      const rows=activity?.state==='activity'?activity.rows:null;
      const normal=v=>String(v||'').trim().toLowerCase();
      const match=rows?.find(r=>book?String(r.book)===String(book.book):
        r.single&&normal(r.title)===normal(title)&&normal(r.author)===normal(selected?.author));
      const why={network:'The server lost contact with a source.',auth:'A connected service refused access.',
        limited:'A source is limiting requests.',timeout:'A connected service timed out.'}[receipt?.issue||issue];
      const summary=match?'Activity lists this title · '+match.status+'. Check the edition there before approving anything else.':
        sending?'Wizarrd is still processing your approval. Please wait.':
        rows?'No matching transfer is visible in Activity yet. Check again before approving another copy.':
        'Activity is unavailable. Check your connection before trying again.';
      const check=button('Check again',()=>checkApproval(ticket,issue),true);
      check.dataset.checkApproval='true';
      draw(node('h3',title),status(match?'Possible matching transfer':'Download unconfirmed'),
        ...(why?[node('p',why)]:[]),node('p',summary),check,button('Close',close));
    }
    async function run(action,fields={}){
      if(busy||!active())return;
      if(memory&&action==='approveSingle'){
        if(!fresh()){titles();return;}
        memory.recording=null;memory.until=0;
      }
      busy=true;
      const committing=action.startsWith('approve');
      const ask=(action,params)=>request({action,book:book?.book||0,...(book?.asin?{asin:book.asin}:{}),...params});
      const unknown='Check Activity before trying again. The server may have received your approval.';
      draw(status(({catalogue:'Searching the catalogue…',reviewImport:'Checking the recording…',
        approveImport:'Importing on your server…',approveSingle:'Sending approval…',approve:'Sending approval…'})[action]||
        'Searching your sources…'));
      try{
        let reply=await search(action,()=>ask(action,fields),active,()=>{
          draw(status('Wizarrd is busy. Retrying your search automatically…'));
        });
        if(!active())return;

        if(reply.state==='busy'&&['catalogue','recordings','start'].includes(action)){
          draw(status('Wizarrd is still busy. Your search hasn’t started yet.'),
            button('Retry search',()=>run(action,fields),true),
            ...(!book?[button('Back to search',titles)]:[]));
          return;
        }
        let ticket=reply.ticket||fields.ticket;
        const searching=['catalogue','recordings','start','retrySources','reopenSearch'].includes(action);
        const until=Date.now()+(searching?105000:600000);
        let chip=null,stopped=false,trace,preview;
        const live=()=>!stopped&&(chip?background.has(chip):active());
        const label=action==='catalogue'||(!selected&&!book)?query:selected?.title||'Search';
        const update=()=>{
          trace.replaceChildren(describe(reply));preview.replaceChildren();
          if(reply.rows?.length){
            const shown=action==='catalogue'?reply.rows.filter(b=>editionMatches(b,settings.prefs)):recordingMatches(reply.rows,settings.prefs);
            preview.append(node('strong',shown.length+(shown.length===1?' match so far':' matches so far')));
            for(const hit of shown.slice(0,6))preview.append(entry(hit.title,join([hit.source,size(hit.size)])));
          }
        };
        if(searching&&reply.state==='searching'){
          trace=node('div');preview=node('div');
          const cancel=button('Cancel search',async()=>{
            stopped=true;cancel.disabled=true;
            try{await ask('stopSearch',{ticket});if(active())draw(status('Search closed.'),button('Return',book?close:titles));}
            catch{if(active())draw(status('Could not confirm cancellation. No download was requested.'));}
          });
          const hide=button('Run in background',()=>{
            chip=later('Searching · '+label,()=>{
              if(memory&&!resume)session=memory;
              chip=null;dialog.replaceChildren(root);dialog.setAttribute('aria-label',heading.textContent);
              dialog.showModal();panel.focus();
            });
            close();
          },true);
          const actions=node('div',null,'rqActions');
          actions.append(hide,cancel);
          draw(node('h3',label),trace,actions,preview);update();
        }
        if(review&&reply.state==='checking'){
          trace=trackPanel();
          draw(node('h3',book.title),trace,button('Run in background',close));
        }
        while(live()&&['searching','sending','checking','importing'].includes(reply.state)){
          if(trace?.update&&reply.state==='checking')trace.update(reply);
          if(Date.now()>until){if(!searching)throw Error();reply={state:'timeout'};break;}
          await new Promise(resolve=>setTimeout(resolve,chip?3000:1400));
          if(!live())return;
          try{reply=await ask(review?'importStatus':book?'poll':'singleStatus',{ticket});}
          catch(e){if(!searching)throw e;reply={state:'offline'};}
          if(trace&&live()&&reply.state==='searching')update();
        }
        if(!live())return;
        if(chip&&memory){memory={...memory};}
        if(chip)chip.textContent=(['ready','catalogue'].includes(reply.state)?'Results ready':'Check search')+' · '+label;
        reply.ticket=ticket;
        if((committing&&!review&&reply.state==='blocked')||(searching&&reply.partial))updateSlots?.();
        if(searching&&['timeout','offline','failed','cancelled'].includes(reply.state)){
          draw(status(reply.state==='offline'?'Lost contact with Wizarrd. Check your connection.':stages[reply.state]),
            describe(reply),...(['failed','timeout'].includes(reply.state)?[retry(reply)]:[]),button('Return',book?close:titles));
        }else if(reply.state==='catalogue'){
          catalogue=reply;
          Object.assign(memory,{query,catalogue,until:Date.now()+600000,selected:null,recording:null,booksTop:0,hitsTop:0});
          titles();
        }
        else if(reply.state==='ready'){
          if(memory)Object.assign(memory,{selected,recording:reply,hitsTop:0});
          releases(reply);
        }
        else if(reply.state==='uncertain'&&committing&&!review)await checkApproval(ticket,reply.issue);
        else if(reply.state==='review')importPreview(reply);
        else if(['queued','imported'].includes(reply.state)){close();done(reply.state);}
        else{
          if(memory&&reply.state==='changed'){memory.until=0;memory.recording=null;}
          const msg={busy:'Another request is running. Try again shortly.',changed:'The selection changed or expired. Search again.',
            blocked:reply.message,uncertain:unknown};
          draw(status(msg[reply.state]||(committing?unknown:'Search unavailable. Check the Wizarrd integration.')),
            ...(!book&&!committing?[button('Back to search',titles)]:[]));
        }
      }catch{
        if(active()&&committing&&!review)await checkApproval(fields.ticket);
        else if(active())draw(status(committing?unknown:'Cannot reach the search service. Check your connection and server version.'));
      }finally{busy=false;}
    }
    if(resume?.held)releases(resume.held);else if(resume)run('reopenSearch',{ticket:resume.ticket});else if(book)run(review?'reviewImport':'start');else if(memory?.recording&&fresh())releases(memory.recording);else titles();
  }
  return {searchPreferences,filterControls,recordingMatches,editionMatches,runtimeMinutes,recordingInfo,trackText,trackPanel,allowance,health,system,open,openCatalogue,endSession,node,button,join,size,search};
})();

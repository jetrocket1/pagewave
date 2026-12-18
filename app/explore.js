'use strict';
const Explore=(()=>{
  const I=Insights,el=()=>$('collection'),views={map:'Series Universe',dna:'Book DNA',editions:'Editions',calendar:'Calendar',doctor:'Library Doctor',sets:'Smart collections'};
  let past=false,tab='map',series='',order='recommended',doctorFilter='',scan=null,loading=false,failed='',groups=[],expanded='',ratingGroup=[];
  const prefs=()=>state.explore??={};
  const config=()=>prefs().calendar??={authors:[],series:[...new Set(state.books.map(b=>b.series).filter(Boolean))],manual:[]};
  const connected=()=>ownerActive()&&state.absSync?.account||'';
  const report=()=>connected()&&prefs().catalogue?.id===connected()?prefs().catalogue:null;
  const lines=()=>report()?.entries||[];
  const options=(list,value)=>list.map(([id,label])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(label)}</option>`).join('');
  const button=(op,label,data='',cls='secondary')=>`<button type="button" class="${cls}" data-ex="${op}" data-key="${esc(data)}">${esc(label)}</button>`;
  const link=(b,action,label,cls='secondary')=>`<button type="button" class="${cls}" data-id="${esc(b.id)}" data-do="${action}">${esc(label)}</button>`;
  const match=(b,q)=>!q||[b.title,b.author,b.narrator,b.series,b.genre,b.themes].join(' ').toLowerCase().includes(q);
  const head=(title,text,tools='')=>`<div class="ixHeading"><div><h2>${esc(title)}</h2><p>${esc(text)}</p></div><div class="ixActions">${tools}</div></div>`;
  const empty=text=>`<p class="ixEmpty" role="status">${esc(text)}</p>`;
  function row(b,meta,tools=''){
    return `<div class="ixRow"><button type="button" class="ixBook" data-do="details" data-id="${esc(b.id)}">${cover(b)}<span><strong>${esc(b.title)}</strong><small>${esc(meta)}</small></span></button><div class="ixActions">${tools}</div></div>`;
  }
  function open(which,key=''){
    if(!Object.hasOwn(views,which))return;
    if(dialog.open)dialog.close();
    tab=which;expanded='';
    if(key&&which==='map'){series=key;order='recommended';}
    if(key&&which==='editions')expanded=key;
    navigate('explore');
    if(which==='calendar')refreshIfNeeded();
    el().querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  }
  function renderPage(query){
    const node=el();
    node.className='insights';
    node.innerHTML=`<nav class="ixTabs" aria-label="Explore library">${Object.entries(views).map(([id,name])=>
      `<button data-ex="tab" data-key="${id}" aria-pressed="${tab===id}">${name}</button>`).join('')}</nav>`+
      ({map:universe,dna:portrait,editions,calendar,doctor,sets})[tab](query);
  }
  function redraw(){
    if(page!=='explore')return;
    const active=document.activeElement,top=el().scrollTop;
    renderPage($('search').value.trim().toLowerCase());
    el().scrollTop=top;
    if(active?.dataset.ex){
      [...el().querySelectorAll('[data-ex]')].find(b=>b.dataset.ex===active.dataset.ex&&b.dataset.key===active.dataset.key)?.focus({preventScroll:true});
    }
  }
  function refreshIfNeeded(){
    if(connected()&&(!report()||Date.now()-report().stamp>3600000))refresh();
  }
  const plan=()=>prefs().routes?.find(r=>r.name===series)||{};
  const dates=()=>Object.fromEntries(lines().filter(e=>e.item&&I.validDate(e.date)).map(e=>[e.item,e.date]));
  function universe(q){
    groups=Library.seriesGroups(state.books).filter(g=>g.books.some(b=>match(b,q)));
    if(!groups.length)return head('Series Universe','Give a book a series and volume in Edit book to start a reading map.')+empty(q?'No series match this search.':'No series yet.');
    const group=groups.find(g=>g.name===series)||groups.find(g=>g.books.includes(current()))||groups[0];
    series=group.name;
    const route=plan(),published=dates();
    const pub=Object.fromEntries(state.books.map(b=>[b.id,published[b.absId]]));
    const books=I.path(state.books,series,route,order,pub);
    const through=books.findLastIndex(b=>b.done);
    const next=books.slice(through+1).find(Library.inProgress)||books.slice(through+1).find(b=>!b.dnf&&!b.done);
    const labels={recommended:route.ids?'Your reading order':'Volume order',chronology:'Story order',publication:'Release order'};
    const missing=missingVolumes(group.books.map(b=>I.edition(b).includes('Part ')&&b.volume>1?{volume:Math.floor(b.volume)}:b));
    let unknown=0;
    const nodes=books.map((b,i)=>{
      const role=route.roles?.[b.id]||((!group.books.includes(b))?'Spin-off':b.volume!=null&&b.volume%1&&!I.edition(b).includes('Part ')?'Side story':'Main story');
      const meta=order==='chronology'?route.chrono?.[b.id]:order==='publication'?(b.publication||pub[b.id]):null;
      if(order!=='recommended'&&meta==null)unknown++;
      const tag=order==='recommended'?(b.volume!=null?'#'+b.volume:''):meta!=null?String(meta):'Unplaced';
      const pos=b.done?'Finished':b.dnf?'DNF':b===next?(b.pos?'Resume':'Up next'):b.pos?percent(b)+'%':'Unread';
      return `<li class="${b.done?'ixDone':b===next?'ixNext':''} ${role!=='Main story'?'ixSide':''}"><button data-id="${esc(b.id)}" data-do="details">
        <small>${esc([tag,role].filter(Boolean).join(' · '))}</small>${cover(b)}<i aria-hidden="true"></i><strong>${esc(b.title)}</strong><span>${pos}</span>
        </button></li>`;
    }).join('');
    return `<div class="ixControls"><select data-ex="series" aria-label="Series">${options(groups.map(g=>[g.name,g.name]),series)}</select>
      <select data-ex="order" aria-label="Reading order">${options([['recommended','Recommended'],['publication','Publication'],['chronology','Chronological']],order)}</select>
      ${button('route','Edit route')}</div>
      <section class="ixUniverse" aria-label="Series Universe"><div class="ixHeading"><div><h2>${esc(series)}</h2>
      <p>${labels[order]} · ${books.filter(b=>b.done).length} of ${books.length} finished</p></div>
      ${next?link(next,'play',isPlaying(next)?'Pause':next.pos?'Resume':'Play next','primary'):''}</div>
      <ol class="ixPath" tabindex="0" aria-label="Reading path">${nodes}</ol></section>
      ${unknown?empty(unknown+' unplaced. Add '+(order==='chronology'?'story positions':'publication dates')+' in Edit route. Unplaced books appear last.'):''}
      ${missing.length?empty('Missing volumes · '+missing.join(', ')):''}
      <div class="ixTools">${button('calendar','Release calendar')}${button('editions','Compare editions')}</div>`;
  }
  function editRoute(){
    const initial=plan(),pub=dates(),group=groups.find(g=>g.name===series);
    const rows=I.path(state.books,series,initial).map(b=>({b,role:initial.roles?.[b.id]||
      (!group.books.includes(b)?'Spin-off':b.volume!=null&&b.volume%1&&!I.edition(b).includes('Part ')?'Side story':'Main story'),
      chrono:initial.chrono?.[b.id]??'',date:b.publication||pub[b.absId]||''}));
    modal('Edit route','<p>Arrange the recommended order for '+esc(series)+'. Add a related title to connect a novella or spin-off. Leave unknown dates and story positions blank.</p><div id="ixRoute"></div>','Save route',()=>{
      const routes=prefs().routes??=[];
      const updated={name:series,ids:rows.map(r=>r.b.id),extra:rows.filter(r=>!group.books.includes(r.b)).map(r=>r.b.id),
        roles:Object.fromEntries(rows.map(r=>[r.b.id,r.role])),chrono:Object.fromEntries(rows.filter(r=>r.chrono!=='').map(r=>[r.b.id,+r.chrono]))};
      prefs().routes=routes.filter(r=>r.name!==series).concat(updated);
      for(const r of rows)if(r.date!==pub[r.b.absId]||r.b.publication)r.b.publication=r.date;
    });
    const list=$('ixRoute');
    function paint(){
      const spare=state.books.filter(b=>!rows.some(r=>r.b===b)).sort(Library.seriesOrder);
      list.innerHTML=rows.map(({b,role,chrono,date},i)=>`<fieldset data-row="${i}"><legend>${i+1}. ${esc(b.title)}</legend>
        <label>Role<select name="role">${options(['Main story','Novella','Side story','Spin-off'].map(v=>[v,v]),role)}</select></label>
        <label>Story position<input name="chrono" type="number" step="any" value="${esc(chrono)}"></label>
        <label>Published<input type="date" name="date" value="${esc(date)}"></label>
        <button type="button" data-shift="-1" aria-label="Move up" ${!i?'disabled':''}>↑</button><button type="button" data-shift="1" aria-label="Move down" ${i===rows.length-1?'disabled':''}>↓</button>
        ${!group.books.includes(b)?'<button type="button" data-shift="0">Unlink</button>':''}</fieldset>`).join('')+
        (spare.length?`<label class="field">Link a related book<select name="related"><option value="">Choose from library…</option>${options(spare.map(b=>[b.id,[b.title,b.author].filter(Boolean).join(' · ')]),'')}</select></label>`:'');
    }
    list.oninput=e=>{
      const input=e.target,i=input.closest('fieldset')?.dataset.row;
      if(i!=null&&['role','chrono','date'].includes(input.name))rows[i][input.name]=input.value;
    };
    list.onchange=e=>{
      if(e.target.name==='related'&&book(e.target.value)){
        const b=book(e.target.value);rows.push({b,role:'Spin-off',date:b.publication||pub[b.absId]||'',chrono:''});paint();
        list.querySelector('fieldset:last-of-type select')?.focus();
      }
    };
    list.onclick=e=>{
      const btn=e.target.closest('[data-shift]');if(!btn)return;
      const i=+btn.closest('fieldset').dataset.row,n=+btn.dataset.shift,[item]=rows.splice(i,1);
      if(n)rows.splice(i+n,0,item);
      paint();list.querySelectorAll('fieldset')[i+n]?.querySelector('select')?.focus();
    };
    paint();
  }
  function portrait(q){
    const data=I.dna(state.books.filter(b=>match(b,q)),state.activity);
    ratingGroup=[];
    const plot=(k,label)=>{
      const list=data[k].slice(0,6);
      return `<section><h3>${label}</h3>${list.map(x=>`<button class="ixRank" data-ex="rank" data-key="${ratingGroup.push(x)-1}">
        <span>${esc(x.name)}</span><small>${x.books.length} ${x.books.length===1?'book':'books'} · ${duration(x.seconds)}</small>
        <i style="width:${Math.max(1,100*x.score/list[0].score)}%"></i></button>`).join('')||
        '<small>'+(k==='themes'?'Add themes in book details.':'Rate a book or start listening to see patterns.')+'</small>'}</section>`;
    };
    const peak=values=>values.indexOf(Math.max(...values)),day=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const hour=n=>new Date(2000,1,1,n).toLocaleTimeString([],{hour:'numeric'});
    const max=Math.max(...data.hours);
    const rhythm=max?`<section class="ixRhythm"><h3>Your listening day</h3>
      <p>Most listening around ${esc(hour(peak(data.hours)))} · Busiest day is ${day[peak(data.week)]}</p>
      <div role="img" aria-label="Listening by hour, peak at ${esc(hour(peak(data.hours)))}">${data.hours.map((n,i)=>`<i style="height:${Math.max(3,n/max*100)}%" title="${esc(hour(i))} · ${duration(n)}"></i>`).join('')}</div>
      <small>Midnight<span>6 am</span><span>Noon</span><span>6 pm</span><span>Midnight</span></small></section>`:empty('Hourly patterns appear after Pagewave records listening time.');
    return head('Book DNA','Ranked by stars, favourites, finishes and listening. Select a name to see the books behind it.')+
      `<div class="ixPlots">${plot('genres','Genres')}${plot('narrators','Narrators')}${plot('themes','Themes')}${plot('authors','Authors')}</div>`+
      '<p class="ixNote">Themes use your tags first, then keywords in titles, series and genres. Times use recorded listening on this profile.</p>'+rhythm;
  }
  function listBooks(title,books){
    modal(title,'<div class="ixList">'+books.map(b=>row(b,[b.author,b.rating?b.rating+' ★':'',left(b)].filter(Boolean).join(' · '),link(b,'play',isPlaying(b)?'Pause':'Play'))).join('')+'</div>');
  }
  function displayBook(items){
    return items.find(b=>b.id===state.current&&Library.inProgress(b))||items.find(b=>b.preferredEdition)||items.find(Library.inProgress)||items[0];
  }
  function editions(q){
    const works=I.works(state.books).filter(a=>a.some(b=>match(b,q))).sort((a,b)=>b.length-a.length||Library.compare(a[0].title,b[0].title));
    const matches=works.filter(a=>a.length>1);
    const group=`<label class="ixCheck"><input type="checkbox" data-ex="group" ${state.combineEditions?'checked':''}> Group in All books</label>`;
    const title=head('Editions','Match recordings by title and author. Listening progress and bookmarks stay with each edition.',group);
    return title+(works.length?works.map(items=>{
      const main=displayBook(items),open=expanded?items.some(b=>b.id===expanded):items===matches[0];
      const epub=items.find(b=>b.reader?.epub);
      return `<details class="ixWork" ${open?'open':''}><summary>${cover(main)}<span><strong>${esc(I.title(main))}</strong>
        <small>${esc(main.author)} · ${items.length===1?'One recording':items.length+' recordings'}${items.some(I.hasEpub)?' · EPUB':''}</small></span></summary>
        ${items.map(b=>row(b,[I.edition(b),b.narrator,duration(b.duration),left(b),b.preferredEdition?'Preferred':'',I.hasEpub(b)?'EPUB':''].filter(Boolean).join(' · '),
          (items.length>1&&!b.preferredEdition?button('prefer','Prefer',b.id):'')+
          (epub&&!I.hasEpub(b)&&ownerActive()?button('shareText','Use EPUB',b.id):'')+
          link(b,'details','Details')+link(b,'play',isPlaying(b)?'Pause':'Play','primary'))).join('')}
        <div class="ixTools">${button('match','Manage editions',main.id)}</div></details>`;
    }).join(''):empty('No matching recordings.'));
  }
  function manage(b){
    const selected=state.books.filter(x=>I.key(x)===I.key(b));
    const list=state.books.slice().sort((a,c)=>Number(!selected.includes(a))-Number(!selected.includes(c))||Library.compare(a.title,c.title));
    modal('Manage editions','<p>Choose recordings of the same work as <strong>'+esc(b.title)+'</strong>. Uncheck an edition to keep it separate. No files are moved.</p>'+
      '<div class="checks ixChoice">'+list.map(x=>`<label><input type="checkbox" name="ids" value="${esc(x.id)}" ${selected.includes(x)?'checked':''} ${x===b?'disabled':''}>${esc([x.title,x.author,I.edition(x),duration(x.duration)].filter(Boolean).join(' · '))}</label>`).join('')+'</div>',
      'Save group',data=>{
        const ids=new Set([...data.getAll('ids'),b.id]),work=uid();
        for(const x of list){
          if(ids.has(x.id)){x.workId=work;x.preferredEdition=x===b;}
          else if(selected.includes(x)){x.workId=uid();delete x.preferredEdition;}
        }
        expanded=b.id;
      });
  }
  function annotate(b){
    modal('Reading notes',field('Themes · separated by commas','themes',b.themes,false)+
      field('Edition label','editionLabel',b.editionLabel,false)+
      `<label class="field">Publication date<input type="date" name="publication" value="${esc(b.publication)}"></label>`,
      'Save',data=>{for(const name of ['themes','editionLabel','publication'])b[name]=data.get(name).trim();});
  }
  function sets(q){
    const groups=Object.entries(I.presets).map(([id,name])=>({id,name,items:state.books.filter(b=>I.inCollection(b,id))}));
    return head('Smart collections','These selections update with your library. Pin one to My shelves for quick access.',button('new','New smart shelf'))+
      groups.filter(g=>!q||g.name.toLowerCase().includes(q)||g.items.some(b=>match(b,q))).map(g=>{
        const pin=state.shelves.find(s=>s.rule?.preset===g.id);
        const rules={short:'Up to six hours',series:'Series books still to finish',epic:'Epic fantasy tags or fantasy over 12 hours',read:'Has an EPUB',six:'Rated six stars',cast:'GraphicAudio or dramatised'};
        return `<section class="ixSet"><div class="ixFan">${g.items.slice(0,3).map(cover).join('')}</div>
          <div><h3>${g.name}</h3><small>${rules[g.id]} · ${g.items.length} books</small></div><div class="ixActions">
          ${g.items.length?button('preview','Preview',g.id):''}${pin?button('shelf','View shelf',pin.id):button('pin','Pin shelf',g.id)}</div></section>`;
      }).join('');
  }
  let epoch=0;
  function forget(){
    epoch++;delete prefs().catalogue;saved();
  }
  async function refresh(){
    const request=epoch;
    const id=connected();if(!id||loading)return;
    loading=true;failed='';redraw();
    try{
      const result=await call('wizSeries',{kind:'abs',account:id});
      if(id!==connected()||switchingListener||request!==epoch)return;
      if(!result?.linked){delete prefs().catalogue;saved();failed='Connect Wizarrd in Series → Missing books to load releases.';return;}
      const entries=result.editions.flatMap(e=>e.books.filter(b=>I.validDate(b.date)).map(b=>({
        title:b.title,series:e.name,volume:b.volume,date:b.date,author:b.author,item:b.item
      })));
      prefs().catalogue={id,entries,stamp:Date.now(),stale:result.editions.some(e=>e.stale)};saved();
    }catch{failed='Couldn’t refresh Wizarrd. Check your connection and try again.';}
    finally{loading=false;redraw();}
  }
  function calendar(q){
    const c=config(),data=report(),today=Library.dayKey(new Date());
    const dates=I.calendar(lines(),c,today,past).filter(e=>match(e,q));
    let month='';
    return head('Release calendar','Follow authors and series in your monitored Wizarrd catalogue, or add a date yourself.',
      button('follow','Following')+button('addDate','Add date','', 'primary'))+
      `<div class="ixTabs"><button data-ex="upcoming" aria-pressed="${!past}">Upcoming</button><button data-ex="past" aria-pressed="${past}">Past releases</button></div>
      <div class="ixStatus" role="status">${connected()?button('refresh',loading?'Refreshing…':'Refresh'):''}
      ${esc([failed, data?'Last sync '+new Date(data.stamp).toLocaleString():'',data?.stale?'Some series may be out of date':'',
      !connected()?'Local dates only':!data&&!loading&&!failed?'Refresh to load monitored series':'',
      c.authors.length+' authors · '+c.series.length+' series'].filter(Boolean).join(' · '))}</div>`+
      (dates.map(e=>{
        const date=new Date(e.date+'T12:00:00'),name=date.toLocaleDateString(undefined,{month:'long',year:'numeric'});
        const label=month===name?'':'<h3 class="ixMonth">'+esc(name)+'</h3>';month=name;
        return label+`<div class="ixRelease"><time datetime="${e.date}">${date.getDate()}<small>${esc(date.toLocaleDateString(undefined,{weekday:'short'}))}</small></time>
          <div><strong>${esc(e.title)}</strong><small>${esc([e.author,e.series,e.volume?'#'+e.volume:'',e.manual?'Personal':'Wizarrd'].filter(Boolean).join(' · '))}</small></div>
          <b>${past?'Released':e.days===0?'Today':e.days===1?'Tomorrow':e.days+' days'}</b>${e.manual?button('changeDate','Edit',e.id):''}</div>`;
      }).join('')||empty(q?'No events match your search.':past?'No earlier releases for these follows.':'No upcoming dates yet. View past releases, change Following or add an announcement.'));
  }
  function follow(){
    const c=config(),books=[...state.books,...lines()];
    const fields=(names,values,key)=>`<div class="checks">${[...new Set([...names,...values].filter(Boolean))].sort(Library.compare).map(n=>
      `<label><input type="checkbox" name="${key}" value="${esc(n)}" ${values.includes(n)?'checked':''}>${esc(n)}</label>`).join('')||'None yet'}</div>`;
    modal('Following','<p>Filters the release dates Wizarrd already tracks. This does not change any download settings.</p><h3>Authors</h3>'+
      fields(books.flatMap(b=>I.tags(b.author)),c.authors,'authors')+field('Add an author','other','',false)+
      '<h3>Series</h3>'+fields(books.map(b=>b.series),c.series,'series'),'Save follows',data=>{
        c.authors=[...new Set([...data.getAll('authors'),data.get('other').trim()].filter(Boolean))];
        c.series=data.getAll('series');
      });
  }
  function dateForm(id){
    const c=config(),e=c.manual.find(v=>v.id===id)||{};
    modal(e.id?'Edit release':'Add release',field('Title','title',e.title)+field('Author','author',e.author,false)+field('Series','series',e.series,false)+
      `<label class="field">Release date<input required type="date" name="date" value="${esc(e.date)}"></label>`+
      (e.id?'<label><input type="checkbox" name="delete"> Remove this date</label>':''),'Save',data=>{
        c.manual=c.manual.filter(x=>x.id!==id);
        if(!data.has('delete')){
          past=data.get('date')<Library.dayKey(new Date());
          c.manual.push({...Object.fromEntries(data),manual:true,id:e.id||uid()});
        }
      });
  }
  function progressText(){
    if(!scan)return 'Optional full decode of local audio, including offline copies. Streams and network drives are skipped. Large books can take a while.';
    return [scan.running?'Checking audio…':scan.cancel?'Scan stopped':'Scan complete',scan.checked+' files checked',scan.skipped+' skipped',scan.error].filter(Boolean).join(' · ');
  }
  function doctor(q){
    const issues=I.diagnose(state.books).concat(scan?.issues.filter(x=>book(x.b.id)===x.b)||[]);
    const filtered=issues.filter(x=>match(x.b,q));
    const controls=['','Metadata','Chapters','Duplicates','Audio'].map(kind=>{
      const n=filtered.filter(x=>!kind||x.kind===kind).length;
      return `<button data-ex="filter" data-key="${kind}" aria-pressed="${doctorFilter===kind}">${kind||'All'} (${n})</button>`;
    }).join('');
    return head('Library Doctor','Review possible problems. Nothing is moved, repaired or deleted.',
      ownerActive()?button(scan?.running?'cancel':'scan',scan?.running?'Stop scan':'Check local audio'):'')+
      (ownerActive()?`<p class="ixStatus" id="ixProgress" role="status">${esc(progressText())}</p>`:'')+
      `<div class="ixTabs">${controls}</div>`+
      (filtered.filter(x=>!doctorFilter||x.kind===doctorFilter).map(({b,kind,reason})=>
        row(b,kind+' · '+reason,(kind==='Duplicates'?button('editions','Compare',b.id):'')+
        (kind==='Metadata'&&allowedAction('edit')?link(b,'edit','Edit'):'')+link(b,'details','Details'))).join('')||empty('No flags for this selection.'));
  }
  async function scanAudio(){
    if(!ownerActive()||scan?.running)return;
    const job=scan={running:true,checked:0,skipped:0,issues:[]};
    const tracks=state.books.flatMap(b=>(b.tracks||[]).map(({src},index)=>({b,src,index})));
    redraw();
    try{
      for(const {b,src,index} of tracks){
        if(job.cancel||switchingListener||!ownerActive())break;
        if(!/^file:\/\/\//i.test(src)){job.skipped++;continue;}
        const status=await call('checkAudio',{book:b.id,index,src});
        if(status==='cancelled'||job.cancel)break;
        if(status==='unavailable'){job.error='FFmpeg is unavailable.';break;}
        if(status==='skipped'){job.skipped++;continue;}
        job.checked++;
        if(status!=='ok'){
          const cause={missing:'File missing or inaccessible',timeout:'Check timed out',decode:'Could not decode this audio'};
          job.issues.push({b,kind:'Audio',reason:'Track '+(index+1)+' · '+(cause[status]||'Check failed')});
        }
        if($('ixProgress'))$('ixProgress').textContent=progressText();
      }
    }catch{job.error='Unable to complete the file check.';}
    finally{job.running=false;if(tab==='doctor')redraw();}
  }
  function pin(k){
    if(!Object.hasOwn(I.presets,k))return;
    const base=I.presets[k];
    let name=base,n=1;
    while(state.shelves.some(s=>s.name.toLowerCase()===name.toLowerCase()))name=base+' '+(++n);
    const id=uid();
    state.shelves.push({id,name,rule:ruleFrom({preset:k})});
    saved();navigate(id);
  }
  document.addEventListener('click',e=>{
    const target=e.target.closest('button[data-ex]');
    if(!target)return;
    const op=target.dataset.ex,k=target.dataset.key,b=book(k);
    switch(op){
      case 'tab':return open(k);
      case 'map':case 'calendar':case 'editions':return open(op,k);
      case 'route':return editRoute();
      case 'rank':return listBooks(ratingGroup[k].name,ratingGroup[k].books);
      case 'match':return manage(b);
      case 'notes':return annotate(b);
      case 'prefer':
        for(const x of state.books)if(I.key(x)===I.key(b))x.preferredEdition=x===b;
        expanded=b.id;saved();return redraw();
      case 'shareText':{
        const source=state.books.find(x=>I.key(x)===I.key(b)&&x.reader?.epub);
        if(ownerActive()&&source&&!I.hasEpub(b)){
          b.reader={epub:source.reader.epub,section:0,offset:0,follow:false};
          expanded=b.id;saved();redraw();toast('EPUB attached');
        }
        return;
      }
      case 'preview':return listBooks(I.presets[k],state.books.filter(x=>I.inCollection(x,k)));
      case 'pin':return pin(k);
      case 'new':shelfForm();return $('autoShelf').click();
      case 'shelf':return navigate(k);
      case 'past':case 'upcoming':past=op==='past';return redraw();
      case 'refresh':return refresh();
      case 'follow':return follow();
      case 'addDate':return dateForm();
      case 'changeDate':return dateForm(k);
      case 'filter':doctorFilter=k;return redraw();
      case 'scan':return scanAudio();
      case 'cancel':if(scan?.running){scan.cancel=true;call('cancelAudioCheck').catch(()=>{});}return;
    }
  });
  document.addEventListener('change',e=>{
    switch(e.target.dataset.ex){
      case 'series':series=e.target.value;break;
      case 'order':order=e.target.value;if(order==='publication')refreshIfNeeded();break;
      case 'group':
        state.combineEditions=e.target.checked;
        if(state.combineEditions){state.stackSeries=false;if(state.view==='spines')state.view='grid';}
        saved();break;
      default:return;
    }
    redraw();
  });
  function syncPlayer(){
    if(page!=='explore')return;
    for(const btn of el().querySelectorAll('[data-do=play]')){
      const b=book(btn.dataset.id);
      if(b)btn.textContent=isPlaying(b)?'Pause':btn.closest('.ixUniverse')?(b.pos?'Resume':'Play next'):'Play';
    }
  }
  return {render:renderPage,open,displayBook,syncPlayer,forget,follow,
    // A Home preview must never initialise follows from a partial library.
    upcoming:()=>state.explore?.calendar?I.calendar(lines(),state.explore.calendar,Library.dayKey(new Date()),false):[]};
})();

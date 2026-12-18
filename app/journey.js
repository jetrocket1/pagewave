'use strict';
const ReadingJourney=(()=>{
  const D=JourneyData;
  let tab='overview',r,groups=[],scope='',zoom=1;
  const sections={overview:'Overview',patterns:'Patterns',records:'Records',series:'Series',timeline:'Timeline',universe:'Universe',devices:'Devices'};
  const label=date=>new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
  const dateIn=n=>{const d=new Date();d.setDate(d.getDate()+n);return label(Library.dayKey(d));};
  const time=n=>n==null?'—':listeningTime(n);
  const tag=(text,cls='')=>`<p class="jrNote ${cls}">${esc(text)}</p>`;
  const button=(key,text,value='',cls='secondary')=>`<button type="button" class="${cls}" data-jr="${key}" data-value="${esc(value)}">${esc(text)}</button>`;
  const coverBtn=b=>`<button class="jrCover" data-do="details" data-id="${esc(b.id)}" title="${esc(b.title)}" aria-label="${esc(b.title)}">${cover(b)}</button>`;
  const metrics=items=>'<dl class="jrFigures">'+items.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')+'</dl>';
  const palette=['#338b79','#d58544','#788bd6','#c96978','#8d9254','#885e98','#6c848c'];
  function group(title,books){return groups.push({title,books:[...new Set(books.filter(Boolean))]})-1;}
  const subset=test=>r.entries.filter(test).map(x=>x.b);
  function bars(rows){
    const max=Math.max(1,...rows.map(x=>x.n));
    return rows.map(x=>`<button class="jrBar" data-jr="group" data-value="${group(x.name,x.books)}"><span>${esc(x.name)}</span>
      <i><b style="width:${x.n*100/max}%;background:${x.color||'var(--green)'}"></b></i><small>${esc(x.value??time(x.n))}</small></button>`).join('');
  }
  function trend(){
    const max=Math.max(1,...[...r.months,...r.previous].map(m=>m.seconds));
    const y=n=>116-106*n/max;
    const path=months=>months.map((m,i)=>(i?'L':'M')+(20+40*i)+' '+y(m.seconds)).join(' ');
    const series=path(r.months);
    return `<section class="jrTrend"><h3>Listening over time</h3>
      <p><b>${r.year}</b> <span>Compared with ${r.year-1}</span></p>
      <svg viewBox="0 0 480 125" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="jrFill" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/></linearGradient></defs>
        <path d="M0 10H480 M0 63H480 M0 116H480" stroke="var(--line)"/>
        <path d="${series} L460 116H20Z" fill="url(#jrFill)"/>
        <path d="${path(r.previous)}" fill="none" stroke="var(--muted)" stroke-dasharray="5 4" stroke-width="1.5"/>
        <path d="${series}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
        ${r.months.map((m,i)=>`<circle cx="${20+40*i}" cy="${y(m.seconds)}" r="3" fill="currentColor"/>`).join('')}</svg>
      <div>${r.months.map((m,i)=>{
        const name=monthName(i)+' · '+time(m.seconds)+' vs '+time(r.previous[i].seconds);
        return `<button title="${name}" aria-label="${name}" data-jr="group" data-value="${group(name,subset(x=>x.days.some(d=>+d.slice(5,7)===i+1)))}"><span>${monthName(i,'short')}</span></button>`;
      }).join('')}</div></section>`;
  }
  function overview(){
    const target=state.activity.goals[r.year];
    const current=r.year===new Date().getFullYear();
    const f=r.forecast;
    return `<div class="jrSplit">${trend()}<section><h3>${current?'At your pace':'Year in review'}</h3>
      ${current&&r.seconds?metrics([['Year-end estimate',Math.round(f.books)+' books'],['Projected time',Math.round(f.hours)+' hr'],['Books per month',f.perMonth.toFixed(1)],['Daily listening goal',f.daily==null?'Set hours':f.daily?time(Math.ceil(f.daily)):'Met']]):tag(current?'Your forecast starts when you listen this year.':r.finished.length+' finishes · '+time(r.seconds)+' listened.')}
      ${current&&r.seconds?tag('Based on your daily average since January.'+(target?.books?' '+(f.books>=target.books?'On pace for your book goal.':'Behind your book goal.') :'')):''}
      ${r.seconds?tag('Equivalent to '+(r.seconds/7200).toFixed(1)+' two-hour films, '+(r.seconds/28800).toFixed(1)+' long-haul flights of 8 hours or '+(r.seconds/86400).toFixed(1)+' days.'):''}
      </section></div>`;
  }
  function patterns(){
    const days=r.months.flatMap(m=>m.days);
    const pad=(new Date(days[0].key+'T12:00:00').getDay()+6)%7;
    const mx=Math.max(1,...r.hours);
    let at=0;
    const sum=r.genres.reduce((s,x)=>s+x.value,0);
    const slices=r.genres.map((g,i)=>{
      const start=at;at+=g.value/sum*100;
      return palette[i%7]+' '+start+'% '+at+'%';
    });
    const clock=r.hours.map((n,i)=>{
      const name=String(i).padStart(2,'0')+':00 · '+time(n);
      const ids=(state.activity.visits||[]).filter(v=>v.date.startsWith(r.year+'-')&&new Date(v.start).getHours()===i).map(v=>book(v.book));
      return `<button data-jr="group" data-value="${group('Started at '+name,ids)}" aria-label="${name}" title="${name}" style="transform:rotate(${i*15}deg)"><i style="height:${4+96*n/mx}%"></i></button>`;
    }).join('');
    return `<h3>Year in days</h3>${tag('More colour means more listening. Choose a day to see its books.')}
      <div class="jrScroll"><div class="jrMonthNames">${r.months.map((m,i)=>'<small>'+monthName(i,'short')+'</small>').join('')}</div><div class="jrHeat" style="--weeks:${Math.ceil((days.length+pad)/7)}">${'<i></i>'.repeat(pad)}
      ${days.map(d=>`<button data-jr="day" data-value="${d.key}" aria-label="${label(d.key)} · ${time(d.seconds)}" title="${label(d.key)} · ${time(d.seconds)}" style="--density:${d.seconds?Math.min(100,23+d.seconds/85):0}%"></button>`).join('')}</div></div>
      <div class="jrSplit">
      <section><h3>Listening clock</h3><div class="jrClock">${clock}<b>${mx>1?'Peak<br>'+String(r.hours.indexOf(mx)).padStart(2,'0')+':00':'No hours'}</b></div>${tag('Midnight at the top. Select an hour for sessions started then.')}</section>
      <section><h3>Weekdays</h3>${bars(r.weekdays.map((n,i)=>({n,name:['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][i],books:subset(x=>x.days.some(d=>(new Date(d+'T12:00:00').getDay()+6)%7===i))})))}</section>
      <section><h3>Time by genre</h3>${sum?`<div class="jrRing" style="background:conic-gradient(${slices.join(',')})"><strong>${time(sum)}</strong></div>`+bars(r.genres.map((x,i)=>({n:x.value,name:x.name,books:[...x.books],color:palette[i%7]}))):tag('No book-level listening recorded.')}</section>
      <section><h3>Your ratings</h3>${bars(r.ratings.map((list,i)=>({name:Library.ratingValues[i]+' ★',n:list.length,value:list.length,books:list.map(x=>x.b)})).filter((row,i)=>row.n||Number.isInteger(Library.ratingValues[i])).reverse())}${tag('Current ratings of books heard or finished this year.')}</section></div>`;
  }
  function records(){
    const longest=[...r.linked].filter(x=>x.finish).sort((x,y)=>y.b.duration-x.b.duration)[0];
    const attempts=r.linked.length;
    const sessions=r.visits,top=Math.max(0,...Object.entries(state.activity.records||{}).filter(([d])=>d.startsWith(r.year+'-')).map(([,v])=>v.max||0));
    return `<div class="ixHeading"><h3>Listening records</h3>${button('rewards','Trophy cabinet')}</div>${metrics([
      ['Average session',time(r.session)],['Longest session',top?time(top):'—'],['Average speed',r.speed?r.speed.toFixed(2)+'×':'—'],
      [r.saved<0?'Extra time at lower speeds':'Time saved',sessions.length?time(Math.abs(r.saved)):'—'],
      ['Average time to finish',r.meanDays?r.meanDays.toFixed(1)+' days':'—'],
      ['Completion rate',attempts?Math.round(100*r.linked.filter(x=>x.finish).length/attempts)+'%':'—']
    ])}${tag('Completion rate counts finishes among books heard or finished in the selected year. Session averages and speed use recorded visits since v8. A book or day change or a five-minute break starts a new session. Time to finish starts at the first recorded listening day.')}
    <div class="jrSplit"><section><h3>Most heard voices</h3>${bars(r.narrators.slice(0,6).map(x=>({name:x.name,n:x.value,books:[...x.books]})))||tag('Narrators appear after listening.')}</section>
    <section><h3>Most visited worlds</h3>${bars(r.series.slice(0,6).map(x=>({name:x.name,n:x.value,books:[...x.books]})))||tag('No series history yet.')}</section></div>
    ${longest?tag('Longest finish · '+longest.b.title+' · '+time(longest.b.duration)):''}
    <div class="ixTools">${button('dna','Explore Book DNA')}${button('share','Create a share card')}</div>
    <h3>By book</h3>${r.linked.slice().sort((a,b)=>b.seconds-a.seconds).map(entry).join('')||tag('Listen to a book to see its record.')}`;
  }
  function entry(x){
    const b=x.b;
    return `<div class="jrBook">${coverBtn(b)}<div><strong>${esc(b.title)}</strong>
      <small>${esc([x.finish?'Finished '+label(x.finish):left(b),time(x.seconds)+' heard',x.days.length+' days',b.rating?b.rating+' ★':''].filter(Boolean).join(' · '))}</small></div>
      ${button('book','View stats',b.id)}</div>`;
  }
  function bookStats(b){
    const x=r.entries.find(v=>v.b===b);if(!x)return;
    const longest=Math.max(0,...x.visits.map(v=>v.seconds));
    const notes=(b.bookmarks||[]).filter(m=>m.note||m.passage);
    modal(b.title,tag('Listening in '+r.year)+metrics([['Listened',time(x.seconds)],['First recorded',x.first?label(x.first):'—'],['Longest visit',longest?time(longest):'—'],['Finished',x.finish?label(x.finish):'—'],['Visits since v8',x.visits.length],['Rating',b.rating?b.rating+' ★':'—']])+
      (notes.length?'<h3>Bookmarks & notes</h3>'+notes.map(m=>tag(clock(m.at)+' · '+(m.note||m.passage))).join(''):'')+
      `<div class="ixTools"><button class="primary" type="button" data-id="${esc(b.id)}" data-do="details">Open book</button></div>`);
  }
  function series(){
    const view=D.outlook(state.books,state.activity,state.defaultRate);
    const b=current(),n=b&&view.remaining(b),eta=view.eta(n);
    const names=view.groups;
    return `<h3>From here to the last page</h3>${metrics([['Library remaining',time(view.backlog)],['Last 28 days',time(view.pace)+'/day'],['Days to clear',view.eta(view.backlog)||'—']])}
    ${n?tag(b.title+' · '+time(n)+' remaining'+(eta?' · Estimated finish '+dateIn(eta):'')):''}
    ${tag('All owned recordings at their saved speeds, excluding finished and DNF books. Each estimate assumes your full 28-day pace goes to that selection.')}
    ${names.map(g=>`<section class="jrSeries"><div class="ixHeading"><h3>${esc(g.name)}</h3>${button('route','Reading map',g.name)}</div>
      <progress max="${g.books.length}" value="${g.done}" aria-label="Series completion"></progress>
      ${tag(g.done+' of '+g.books.length+' finished · '+Math.round(100*g.done/g.books.length)+'% · '+time(g.invested)+' heard · '+time(g.seconds)+' left'+(g.eta?' · Around '+dateIn(g.eta):''))}
      <div class="jrVolumes">${g.books.map(b=>`<div>${coverBtn(b)}<small>${esc(b.volume??'–')} · ${b.rating?b.rating+' ★':'—'}</small><i style="width:${(b.rating||0)*100/6}%"></i></div>`).join('')}</div>
      ${g.rated.length?tag('Average '+Number(g.average.toFixed(2))+' ★ · Highest '+g.rated[0].title+(g.rated.at(-1).rating!==g.rated[0].rating?' · Lowest '+g.rated.at(-1).title:'')):''}
      ${g.gap!=null?tag('Average gap between volumes · '+g.gap.toFixed(1)+' days'):''}</section>`).join('')||tag('Add series information in Edit book to see your progress.')}`;
  }
  function timeline(){
    const decisions=state.activity.decisions||[],events=[];
    for(const x of r.entries){
      const add=(date,action)=>{if(date?.startsWith(r.year+'-'))events.push({date,action,x});};
      add(x.first,'First recorded listen');
      if(x.finish){
        add(x.finish,'Finished'+(x.first&&x.first<=x.finish?' in '+(D.span(x.first,x.finish)+1)+' days':''));
      }
      for(const d of decisions)if(d.book===x.b.id)add(d.date,d.dnf?'Marked DNF':'Returned to shelf');
    }
    for(const g of Library.seriesGroups(state.books)){
      const dates=g.books.map(b=>Library.finishDate(state.activity,b.id));
      if(g.books.length<2||dates.includes(''))continue;
      const date=dates.slice().sort().at(-1);
      if(date.startsWith(r.year+'-'))events.push({date,action:'Finished all owned volumes · '+g.name,x:r.entries.find(x=>x.b===g.books[dates.indexOf(date)])});
    }
    events.sort((a,b)=>b.date.localeCompare(a.date));
    return `<div class="ixHeading"><h3>Your ${r.year} bookshelf</h3>${button('share','Create a share card')}</div>
      <div class="jrShelf">${r.finished.map(x=>book(x.id)).filter(Boolean).map(coverBtn).join('')||tag('Your finishes will appear here.')}</div>
      ${events.map(e=>`<div class="jrEvent"><small>${label(e.date)} · ${esc(e.action)}</small>${entry(e.x)}</div>`).join('')||tag('No recorded events for this year.')}`;
  }
  function universe(){
    const sets=new Map(),genres=[...new Set(state.books.map(b=>b.genre||'Uncategorised'))].sort();
    const records=new Map(r.entries.map(x=>[x.b,x]));
    for(const b of state.books.slice().sort(Library.seriesOrder)){
      const name=b.series||'Standalone books';
      if(!sets.has(name))sets.set(name,[]);
      sets.get(name).push(b);
    }
    const key=b=>b.rating===6?'#ffd475':palette[genres.indexOf(b.genre||'Uncategorised')%7];
    const art=[...sets].filter(([name])=>!scope||scope===name).map(([name,items])=>{
      const positions=items.map((b,i)=>({b,x:60+i*115,y:93+Math.round(Math.sin(i*2.6+name.length)*36)}));
      return `<section><button class="jrWorld" data-jr="scope" data-value="${esc(scope?'':name)}">${esc(name)} · ${items.length} ${scope?'↩':'↗'}</button>
        <div class="jrStars" style="width:${items.length*115+15}px">
        <svg width="100%" height="100%" aria-hidden="true"><polyline points="${positions.map(p=>p.x+','+p.y).join(' ')}" fill="none" stroke="#82dcd4" opacity=".45"/></svg>
        ${positions.map(({b,x,y})=>{
          const log=records.get(b);
          return `<button class="${Library.inProgress(b)?'jrLit':''}" style="left:${x}px;top:${y}px;--glow:${key(b)};--radius:${10+Math.min(22,Math.sqrt(log.seconds/3600)*5)}px" title="${esc(b.title+' · '+time(log.seconds))}" data-jr="book" data-value="${esc(b.id)}"><i></i><span>${esc(b.title)}</span></button>`;
        }).join('')}</div></section>`;
    }).join('');
    return `<div class="ixHeading"><div><h3>Reading universe</h3>${tag('Stars grow with listening time this year. Six-star books shine gold. A halo marks a book in progress.')}</div>
       <div class="ixActions">${scope?button('scope','All series'):''}${button('minus','Zoom out')}${button('plus','Zoom in')}</div></div>
       <div class="jrNight"><div class="jrLegend">${genres.map((g,i)=>`<span style="--glow:${palette[i%7]}">${esc(g)}</span>`).join('')}</div>
       <div class="jrScroll"><div class="jrSky" style="zoom:${zoom}">${art||'Your first star appears when you add a book.'}</div></div></div>`;
  }
  function rewards(){
    const list=D.milestones(state.activity,state.books);
    modal('Trophy cabinet','<div class="jrRewards">'+list.map(([name,hint,n,art])=>`<div>${art?ornamentArt(art):icon('star')}<div><strong>${name}</strong><small>${hint}</small>
      <progress value="${Math.min(1,n)}" max="1"></progress><small>${n>=1?'Earned':Math.floor(n*100)+'%'}${art?' · '+ornaments[art][0]:''}</small></div></div>`).join('')+'</div>'+tag('Place unlocked decorations in My bookcase → Add items → Decor.')+
      (list.some(v=>v[2]>=1)?button('frame',state.journeyFrame?'Remove gold profile frame':'Wear gold profile frame'):'')+
      (list.filter(v=>v[2]>=1).length>=2?button('sky',state.journeySky?'Restore usual backdrop':'Use starry player backdrop'):''));
  }
  function render(){
    if(!$('jrNav'))return;
    r=D.report(state.activity,state.books,statsYear);
    groups=[];
    $('jrNav').innerHTML=Object.entries(sections).map(([key,name])=>`<button data-jr="tab" data-value="${key}" aria-pressed="${tab===key}">${name}</button>`).join('');
    $('activity').hidden=tab!=='overview';
    $('statYear').disabled=tab==='series'||tab==='devices';
    $('statYear').title=$('statYear').disabled?'This view includes all years':'Statistics year';
    $('jrOverview').innerHTML=tab==='overview'?overview():'';
    $('jrDetail').innerHTML=tab==='overview'?'':({patterns,records,series,timeline,universe,devices:JourneySync.view})[tab]();
    if(tab==='devices')JourneySync.refresh();
  }
  function go(name){
    tab=name;scope='';zoom=1;
    if(dialog.open)dialog.close();
    render();$('collection').scrollTop=0;
    $('jrNav').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  }
  document.addEventListener('click',e=>{
    const btn=e.target.closest('[data-jr]');if(!btn)return;
    const {jr,value}=btn.dataset;
    switch(jr){
      case 'tab':return go(value);
      case 'group':{
        const g=groups[value];
        return modal(g.title,g.books.map(b=>entry(r.entries.find(x=>x.b===b))).join('')||tag('No individual books recorded for this selection.'));
      }
      case 'day':journeyMonth=+value.slice(5,7)-1;journeyDay=+value.slice(8)-1;go('overview');refreshStatistics();$('dayNote').scrollIntoView({block:'center'});return;
      case 'book':return bookStats(book(value));
      case 'dna':return Explore.open('dna');
      case 'route':return Explore.open('map',value);
      case 'scope':scope=value;zoom=scope?1.25:1;return render();
      case 'minus':case 'plus':zoom=Math.min(2,Math.max(.75,zoom+(jr==='plus'?.25:-.25)));$('collection').querySelector('.jrSky').style.zoom=zoom;return;
      case 'rewards':return rewards();
      case 'share':return share();
      case 'frame':state.journeyFrame=!state.journeyFrame;break;
      case 'sky':state.journeySky=!state.journeySky;break;
      default:return;
    }
    saved();dialog.close();window.requestAnimationFrame(()=>{document.body.classList.toggle('jrFrame',!!state.journeyFrame);document.body.classList.toggle('jrBackdrop',!!state.journeySky);});
  });
  function share(){
    r=D.report(state.activity,state.books,statsYear);
    const names=['Year in books','Favourites','Top narrators','Series highlights','Milestones','Reading personality','Cover collage'];
    modal('Create a share card',`<label class="field">Collection<select id="jrKind">${names.map(n=>'<option>'+n+'</option>').join('')}</select></label>
      <label class="field">Format<select id="jrShape"><option>Portrait</option><option>Square</option><option>Story</option></select></label>
      <div id="jrPreview"></div><p id="jrMessage" role="status"></p><div class="actions"><button type="button" class="primary" id="jrSave">Save PNG</button></div>`);
    const preview=$('jrPreview'),save=$('jrSave'),status=$('jrMessage');
    let seq=0;
    async function draw(){
      const token=++seq,kind=$('jrKind').selectedIndex,shape=$('jrShape').selectedIndex;
      save.disabled=true;status.textContent='';
      const c=document.createElement('canvas'),ctx=c.getContext('2d');
      c.width=shape===2?1080:1440;c.height=[1800,1440,1920][shape];
      const w=c.width,h=c.height;
      const fill=ctx.createLinearGradient(0,0,w,h);fill.addColorStop(0,'#0b252b');fill.addColorStop(1,'#23574f');
      ctx.fillStyle=fill;ctx.fillRect(0,0,w,h);
      const line=(str,y,size=52,colour='#fff7e4')=>{
        ctx.fillStyle=colour;ctx.font=size+'px Georgia';ctx.fillText(str,80,y,w-160);
      };
      line('PAGEWAVE     /     '+r.year,128,40,'#f7c680');line(names[kind],270,96);
      line(time(r.seconds)+' listened   ·   '+r.finished.length+' finished',360,48);
      const covers=(kind===1?r.linked.filter(x=>x.b.fav||x.b.rating>=5).sort((a,b)=>b.b.rating-a.b.rating).map(x=>x.b):r.finished.map(x=>book(x.id)).filter(Boolean));
      const lists=[[],[],r.narrators.slice(0,5).map(x=>x.name+' · '+time(x.value)),
        r.series.slice(0,5).map(x=>x.name+' · '+time(x.value)),D.milestones(state.activity,state.books).filter(v=>v[2]>=1).map(v=>v[0]),
        Celebrate.badges(state.activity,state.books).filter(v=>v[2]>=1).map(v=>v[0])];
      const list=lists[kind];
      let count=0;
      if(list&&kind>=2){
        count=list.length;
        list.forEach((name,i)=>line((i+1)+'     '+name,530+i*96,54));
      }else{
        const items=kind===6?covers:covers.slice(0,9);
        count=items.length;
        const cols=Math.max(2,Math.ceil(Math.sqrt(count*(w-160)/(h-510))));
        const size=Math.floor(Math.min((w-160)/cols,(h-510)/Math.ceil(count/cols)));
        for(const [i,b] of items.entries()){
          if(seq!==token||!preview.isConnected)return;
          const x=80+i%cols*size,y=440+Math.floor(i/cols)*size;
          const side=Math.max(1,size-10);
          ctx.fillStyle=palette[i%7];ctx.fillRect(x,y,side,side);
          ctx.fillStyle='#fff';ctx.font=Math.max(12,side/9)+'px Georgia';ctx.fillText(b.title,x+side*.06,y+side*.55,side*.88);
          if(b.customCover||b.cover)try{
            const img=new Image();img.src=b.customCover||b.cover;await img.decode();
            const tmp=document.createElement('canvas');tmp.width=tmp.height=Math.min(520,side);
            const sub=tmp.getContext('2d');sub.drawImage(img,0,0,tmp.width,tmp.height);
            sub.getImageData(0,0,1,1);ctx.drawImage(tmp,x,y,side,side);
          }catch{/* Keep the lettered jacket when artwork is inaccessible. */}
        }
      }
      if(!count)line('Your next chapter awaits.',590,58,'#f7c680');
      if(seq!==token||!preview.isConnected)return;
      preview.replaceChildren(c);save.disabled=!count;
      status.textContent=count?'Only the image shown here is saved.':'No entries yet. Choose another collection.';
      save.onclick=async()=>{
        save.disabled=true;
        try{
          if(await call('saveCard',{png:c.toDataURL().split(',')[1]}))status.textContent='PNG saved.';
        }catch{status.textContent='Could not save this image. Try a smaller selection.';}
        finally{if(token===seq)save.disabled=false;}
      };
    }
    $('jrKind').onchange=$('jrShape').onchange=draw;draw();
  }
  return {render,go};
})();

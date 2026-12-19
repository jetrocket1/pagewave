'use strict';
const JourneySync=(()=>{
  let busy=false,lastCheck=0,enabled=false,sequence=0;
  const account=()=>ownerActive()&&!switchingListener&&state.absSync?.account;
  const allowed=()=>account()&&state.journeyConnection===account();
  const send=(action,fields={})=>call('journey',{kind:'abs',account:account(),message:JSON.stringify({action,...fields})});
  function view(){
    return '<h3>Listening across devices</h3><p class="jrNote">Shared Audiobookshelf sessions since pairing. The other views use this Windows profile. Syncing playback positions is independent.</p>'+
      '<section id="jrAccount" role="status">Checking connection…</section>';
  }
  const button=(action,name)=>'<button type="button" class="secondary" data-sync-journey="'+action+'">'+name+'</button>';
  async function refresh(action='report'){
    const pane=$('jrAccount'),user=account(),ticket=++sequence;
    if(!pane)return;
    if(!user){pane.textContent='The owner can pair a home Audiobookshelf account in Connections.';return;}
    if(!allowed()&&action==='report'){
      pane.innerHTML=button('pair','Connect to Pi Companion');return;
    }
    pane.textContent='Checking Pi Companion…';
    try{
      const report=await send(action);
      if(user!==account()||ticket!==sequence)return;
      enabled=report.enabled;lastCheck=Date.now();
      if(action==='enable'){state.journeyConnection=user;saved();return refresh();}
      if(action==='erase'){delete state.journeyConnection;saved();}
      if(!enabled){
        pane.innerHTML='<p class="jrNote">Sharing is off.</p>'+button('pair','Enable shared statistics')+' '+button('clear','Erase Pi history…');return;
      }
      const devices=report.devices,amount=devices.reduce((n,x)=>n+x.elapsed,0);
      const chart=report.days||[],peak=Math.max(1,...chart.map(d=>d.elapsed));
      const scroll=chart.length?'<h3>Last four weeks</h3><div class="jrSharedDays">'+chart.map(d=>
        '<div title="'+esc(d.day)+' · '+listeningTime(d.elapsed/1000)+'"><i style="height:'+Math.round(100*d.elapsed/peak)+'px"></i><small>'+esc(d.day.slice(5))+'</small></div>').join('')+'</div>':'';
      pane.innerHTML='<div class="ixTools">'+button('report','Refresh')+button('disable','Pause on all devices')+button('clear','Erase Pi history…')+'</div>'+
        '<div class="jrSplit"><section><h3>'+listeningTime(amount/1000)+' across devices</h3>'+
        (devices.map(d=>'<div class="jrDevice"><strong>'+esc(d.device)+'</strong><progress value="'+Number(d.elapsed)+'" max="'+amount+'"></progress><small>'+
        listeningTime(d.elapsed/1000)+' · '+Number(d.sessions)+' sessions · '+(d.media/d.elapsed).toFixed(2)+'×</small></div>').join('')||'<p class="jrNote">Start listening on a connected device to see it here.</p>')+
        '</section><section><h3>Most heard</h3>'+report.top.map(row=>{
          const b=state.books.find(x=>x.absKey===user&&x.absId===row.book);
          return b?'<button class="ixBook" data-do="details" data-id="'+esc(b.id)+'">'+cover(b)+'<span>'+esc(b.title)+'<br><small>'+listeningTime(row.elapsed/1000)+'</small></span></button>':'';
        }).join('')+'</section></div>'+
        scroll+'<p class="jrNote">The Pi records book IDs, device type, session times and speed. Windows uploads only while tracking is on. '+(state.absSync?.friends?'Pagewave Server uses HTTPS.':'Home HTTP is unencrypted.')+'</p>';
    }catch{
      if(ticket===sequence)pane.innerHTML='<p>Couldn’t reach shared statistics. Check Companion v8 and your authorised account.</p>'+button('report','Try again');
    }
  }
  async function note(b,stop){
    if(!allowed()||!b?.absId||b.absKey!==account()||state.trackingPaused||busy)return;
    const visit=state.activity.visits?.at(-1),now=Date.now(),id=account();
    if(!visit||visit.device!=='Windows'||visit.book!==b.id||(!stop&&now-lastCheck<15000))return;
    busy=true;lastCheck=now;
    try{
      if(!enabled){
        enabled=(await send('status')).enabled;
        if(!enabled||!allowed()||id!==account())return;
      }
      const result=await send('record',{id:visit.id,device:'Windows',book:b.absId,start:visit.start,
        elapsed:Math.round(visit.seconds*1000),media:Math.round(visit.media*1000)});
      if(id===account())enabled=result.enabled;
    }catch{/* A later cumulative update can recover a missed interval. */}
    finally{busy=false;}
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-jr=manage]')){
      dialog.close();navigate('stats');ReadingJourney.go('devices');return;
    }
    const op=e.target.closest('[data-sync-journey]')?.dataset.syncJourney;
    if(!op)return;
    if(op==='pair'||op==='clear'){
      const pair=op==='pair';
      modal(pair?'Connect shared statistics?':'Erase shared statistics?',pair?
        state.absSync?.friends?'<p>Send listening times, book IDs, device type and playback speed to your Pagewave Server over HTTPS?</p>':
        '<p>Use the Companion on your Audiobookshelf host, port 46328. This shares your access token, book IDs, session times, device and playback rate over unencrypted home HTTP. Enable only on a trusted network.</p>':
        '<p>Permanently delete the sessions on your Pi for this account and turn off sharing. Local history and listening positions stay intact.</p>',
        pair?'Connect':'Erase Pi history',()=>{dialog.close();refresh(pair?'enable':'erase');return false;});
    }else refresh(op);
  });
  return {view,refresh,note};
})();

const SharedRatings=(()=>{
  const owner=()=>ownerActive()&&!switchingListener&&state.absSync?.account;
  const scope=()=>owner()&&(state.ratingConnection??state.journeyConnection)===owner()?owner():null;
  const bound=b=>scope()&&b?.absKey===scope()&&b.absId;
  const items=()=>state.books.filter(bound);
  const read=b=>({...b.ratingSync,id:b.absId,score:b.rating||0});
  let changed=false,failed=false;
  function refreshBar(b){
    const el=dialog.querySelector('.ratingBar');
    if(el?.dataset.id===b.id)el.outerHTML=ratingControls(b);
  }
  const shared=ratingReplica({scope,items,read,
    write(b,{score,base=0,rev='',other}){
      if(!bound(b)||!state.books.includes(b))return;
      const first=other&&!b.ratingSync?.other;
      b.rating=score;b.ratingSync={base,rev,other};
      changed=true;saved();refreshBar(b);
      if(first)toast('Two ratings for '+b.title+'. Choose one in the book details.',7500);
    },
    send:rows=>call('journey',{kind:'abs',account:scope(),message:JSON.stringify({action:'ratings',rows})}),
    notify(ok){
      const status=failed===ok;
      failed=!ok;
      if(changed){render();updatePlayer();changed=false;}
      if(status&&dialog.open){
        const b=book(dialog.querySelector('.ratingBar')?.dataset.id);
        if(b)refreshBar(b);
      }
      bind();
    }
  });
  function choices(b){
    if(!bound(b))return '';
    const other=b.ratingSync?.other;
    if(!other)return failed?'<small>Ratings offline · will retry</small>':'';
    const label=n=>n?n+' ★':'Unrated';
    return '<div class="ratingConflict">Choose a rating'+
      '<button type="button" class="secondary" data-do="localStars">This PC · '+label(b.rating)+'</button>'+
      '<button type="button" class="secondary" data-do="piStars">Pi · '+label(other.score)+'</button></div>';
  }
  function bind(){
    const link=$('absRatings'),review=$('reviewRatings');
    if(!link||!owner())return;
    link.checked=!!scope();
    link.onchange=()=>{
      if(!link.checked){state.ratingConnection='';saved();bind();return;}
      state.ratingConnection=owner();saved();shared.sync();bind();
    };
    const conflicts=items().filter(b=>b.ratingSync?.other);
    review.hidden=!conflicts.length;review.textContent='Review ratings ('+conflicts.length+')';
    review.onclick=()=>details(conflicts[0]);
  }
  return {...shared,choices,bind};
})();

const SharedJournal=(()=>{
  const account=()=>ownerActive()&&!switchingListener&&state.absSync?.account;
  const scope=()=>account()&&state.journalConnection===account()?account():null;
  const bound=b=>scope()&&b?.absKey===scope()&&b.absId;
  let changed=false,failed=false;
  function read(b){
    if(!bound(b))return {};
    if(!b.journal||b.journal.book!==b.absId||b.journal.account!==scope()){
      const pending=[];
      for(const m of b.bookmarks||[]){
        if(!/^[a-f0-9-]{32,36}$/.test(m.id))m.id=uid();
        pending.push(journalEdit('seed',m,uid()));
      }
      if(b.dnf)pending.push(journalEdit('initial',true,uid()));
      b.journal={account:scope(),book:b.absId,pending};
    }
    return b.journal;
  }
  function refresh(b){
    if(!dialog.open)return;
    const bar=dialog.querySelector('.ratingBar');
    if(bar?.dataset.id===b.id)bar.outerHTML=ratingControls(b);
    if(dialog.querySelector('.bookmarks')?.dataset.id===b.id)showMarks(b);
  }
  function apply(b,row){
    if(!bound(b)||!state.books.includes(b))return;
    const local=new Map((b.bookmarks||[]).map(m=>[m.id,m])),chapters=Library.chapters(b);
    b.bookmarks=row.marks.map(m=>{
      if(!/^[a-f0-9-]{32,36}$/.test(m.id)||!Number.isSafeInteger(m.at)||typeof m.note!=='string')throw Error('Invalid bookmark');
      const at=Math.min(b.duration,m.at/1000);
      const mark=local.get(m.id)||{id:m.id,at,created:m.created,chapter:chapters.findLast(c=>c.at<=at)?.title||b.title};
      mark.note=m.note;return mark;
    });
    if(!!b.dnf!==row.dnf){
      b.dnf=row.dnf;
      if(b.dnf){
        if(current()===b&&!audio.paused){remember();audio.pause();}
        dequeue(b.id);
      }
    }
    changed=true;refresh(b);
  }
  const api=journalClient({scope,id:b=>bound(b)||'',items:()=>state.books.filter(bound),
    read,apply,store(b,log){Object.assign(read(b),log);saved();},
    send:msg=>call('journey',{kind:'abs',account:scope(),message:JSON.stringify(msg)}),
    status(ok){
      if(!ok&&!failed)toast('Bookmarks and DNF saved locally. Pagewave will retry Pi sync.');
      failed=!ok;
      if(changed){render();updatePlayer();changed=false;}
      bind();
    }
  });
  function bind(){
    const input=$('absJournal');
    if(!input||!account())return;
    input.checked=!!scope();
    input.onchange=()=>{
      state.journalConnection=input.checked?account():'';
      if(input.checked)api.sync();
      saved();bind();
    };
    $('journalHint').textContent=failed&&scope()?'Waiting for Pi Companion · automatic retry':
      state.absSync?.friends?'Bookmarks, notes and DNF sync over HTTPS. EPUB passages stay on this PC.':
      'Shares your account token, audio bookmarks, notes and DNF over home HTTP. EPUB passages stay on this PC.';
  }
  function change(b,op,mark){
    if(!bound(b))return;
    read(b);
    api.change(b,journalEdit(op,mark,uid()));
  }
  return {change,bind,bound,sync:api.sync};
})();

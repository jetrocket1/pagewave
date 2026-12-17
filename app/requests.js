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
  let session;
  function endSession(){session=null;}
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
  function open(dialog,request,done,book=null,review=false,memory=null,seriesAction=null){
    const root=node('section',null,'rqSheet rqBrowse'),panel=node('div',null,'rqBody'),header=node('div',null,'rqHead');
    const heading=node('h2',review?'Review import':book?'Find a recording':'Find a book');
    const close=()=>dialog.close();
    header.append(heading,button('Close',close));
    root.append(header,panel);dialog.replaceChildren(root);
    dialog.setAttribute('aria-label',heading.textContent);
    dialog.addEventListener('close',()=>dialog.removeAttribute('aria-label'),{once:true});
    panel.tabIndex=-1;
    dialog.showModal();
    let busy=false,query=memory?.query||'',catalogue=memory?.catalogue||null,selected=memory?.selected||book;
    const fresh=()=>!memory||Date.now()<memory.until;
    let view='';
    const scroll=()=>{if(memory&&view&&dialog.open&&root.isConnected)memory[view]=panel.scrollTop;};
    panel.addEventListener('scroll',scroll);
    const active=()=>dialog.open&&root.isConnected&&(!memory||memory===session);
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
      const rows=catalogue?.rows||[];
      draw(searchForm(),node('small','Search any series, even one you haven’t started. Wizarrd sends your query to the Audible catalogue.'));
      recent();
      if(!catalogue){panel.querySelector('input').focus();return;}
      if(memory)memory.recording=null;
      if(!fresh())panel.append(status('Saved results. Search again to refresh the choices.'));
      panel.append(status(rows.length?rows.length+' edition'+(rows.length===1?'':'s'):'No editions found. Try a title, author or series name.'));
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
        panel.append(edition(b,find));
      }
      view='booksTop';panel.scrollTop=memory?.booksTop||0;
    }
    function releases(result){
      const back=button('Back to books',titles);
      const summary=book?entry(selected.title,join([selected.author,selected.narrator])):edition(selected);
      function list(){
        draw(...(book?[]:[back]),summary,status((result.rows.length?'Compare the recordings below.':'No matching recordings found.')+
          (result.partial?' Some sources didn’t respond.':'')));
        if(!fresh())panel.append(status('These recording choices expired. Go back to books and search again.'));
        for(const r of result.rows){
          const detail=join([r.source,size(r.size),r.confident?'Strong match':'Check edition']);
          const reviewButton=button('Review',()=>{
            if(!fresh()){list();return;}
            draw(summary,entry(r.title,detail),
              node('p','Torrents can upload while downloading. Only approve recordings you have permission to download and share. Review the import separately in Activity.'),
              button('Back to results',list),
              button('Approve download',()=>run(book?'approve':'approveSingle',{ticket:result.ticket,choice:r.choice}),true));
          });
          reviewButton.disabled=!fresh();
          panel.append(entry(r.title,detail,reviewButton));
        }
        view='hitsTop';panel.scrollTop=memory?.hitsTop||0;
      }
      list();
    }
    function preview(result){
      const d=result.details;
      draw(entry(d.title,join([d.author,d.narrator,d.series,d.volume&&'#'+d.volume])),
        entry(d.release,join([d.source,size(d.size),d.audio+' audio track'+(d.audio===1?'':'s'),d.files+' file'+(d.files===1?'':'s')])),
        entry('New library folder',d.destination));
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
    async function run(action,fields={}){
      if(busy||!active())return;
      if(memory&&action==='approveSingle'){
        if(!fresh()){titles();return;}
        memory.recording=null;memory.until=0;
      }
      busy=true;
      const committing=action.startsWith('approve');
      const ask=(action,params)=>request({action,book:book?.book||0,...params});
      const unknown='Check Activity before trying again. The server may have received your approval.';
      draw(status(({catalogue:'Searching the catalogue…',reviewImport:'Checking the recording…',
        approveImport:'Importing on your server…',approveSingle:'Sending approval…',approve:'Sending approval…'})[action]||
        'Searching your sources…'));
      try{
        let reply=await search(action,()=>ask(action,fields),active,()=>{
          draw(status('Wizarrd is busy. Retrying your search automatically…'));
        });
        if(!active())return;
        if(reply.state==='searching')draw(status(action==='catalogue'?'Searching the catalogue…':'Searching your sources…'));
        if(reply.state==='busy'&&['catalogue','recordings','start'].includes(action)){
          draw(status('Wizarrd is still busy. Your search hasn’t started yet.'),
            button('Retry search',()=>run(action,fields),true),
            ...(!book?[button('Back to search',titles)]:[]));
          return;
        }
        const ticket=reply.ticket||fields.ticket,until=Date.now()+10*60*1000;
        while(active()&&['searching','sending','checking','importing'].includes(reply.state)){
          if(Date.now()>until)throw Error();
          await new Promise(resolve=>setTimeout(resolve,1300));
          if(!active())return;
          reply=await ask(review?'importStatus':book?'poll':'singleStatus',{ticket});
        }
        if(!active())return;
        reply.ticket=ticket;
        if(reply.state==='catalogue'){
          catalogue=reply;
          Object.assign(memory,{query,catalogue,until:Date.now()+600000,selected:null,recording:null,booksTop:0,hitsTop:0});
          titles();
        }
        else if(reply.state==='ready'){
          if(memory)Object.assign(memory,{selected,recording:reply,hitsTop:0});
          releases(reply);
        }
        else if(reply.state==='review')preview(reply);
        else if(['queued','imported'].includes(reply.state)){close();done(reply.state);}
        else{
          if(memory&&reply.state==='changed'){memory.until=0;memory.recording=null;}
          const msg={busy:'Another request is running. Try again shortly.',changed:'The selection changed or expired. Search again.',
            blocked:reply.message,uncertain:unknown};
          draw(status(msg[reply.state]||(committing?unknown:'Search unavailable. Check the Wizarrd integration.')),
            ...(!book&&!committing?[button('Back to search',titles)]:[]));
        }
      }catch{
        if(active())draw(status(committing?unknown:'Cannot reach the search service. Check your connection and server version.'));
      }finally{busy=false;}
    }
    if(book)run(review?'reviewImport':'start');else if(memory?.recording&&fresh())releases(memory.recording);else titles();
  }
  return {open,openCatalogue,endSession,node,button,join,size,search};
})();

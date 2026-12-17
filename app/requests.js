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
  function open(dialog,request,done,book=null,review=false){
    const root=node('section',null,'rqSheet'),panel=node('div'),header=node('div',null,'rqHead');
    const heading=node('h2',review?'Review import':book?'Find a recording':'Find a book');
    const close=()=>dialog.close();
    header.append(heading,button('Close',close));
    root.append(header,panel);dialog.replaceChildren(root);
    dialog.setAttribute('aria-label',heading.textContent);
    dialog.addEventListener('close',()=>dialog.removeAttribute('aria-label'),{once:true});
    panel.tabIndex=-1;
    dialog.showModal();
    let busy=false,query='',catalogue=null,selected=book;
    const active=()=>dialog.open&&root.isConnected;
    const status=text=>{const p=node('p',text);p.setAttribute('role','status');return p;};
    function draw(...children){
      panel.replaceChildren(...children);dialog.scrollTop=0;panel.focus({preventScroll:true});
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
        e.preventDefault();query=field.value.trim();
        if(query.length>=2)run('catalogue',{query});
      };
      return form;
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
      if(!catalogue){panel.querySelector('input').focus();return;}
      panel.append(status(rows.length?rows.length+' edition'+(rows.length===1?'':'s'):'No editions found. Try a title, author or series name.'));
      for(const b of rows){
        const find=button(b.status==='upcoming'?'Upcoming':!b.choice?'Already listed':'Find recordings',()=>{
          selected=b;run('recordings',{ticket:catalogue.ticket,choice:b.choice});
        });
        find.disabled=!b.choice;
        panel.append(edition(b,find));
      }
    }
    function releases(result){
      const back=button('Back to books',titles);
      const summary=book?entry(selected.title,join([selected.author,selected.narrator])):edition(selected);
      function list(){
        draw(...(book?[]:[back]),summary,status((result.rows.length?'Compare the recordings below.':'No matching recordings found.')+
          (result.partial?' Some sources didn’t respond.':'')));
        for(const r of result.rows){
          const detail=join([r.source,size(r.size),r.confident?'Strong match':'Check edition']);
          panel.append(entry(r.title,detail,button('Review',()=>{
            draw(summary,entry(r.title,detail),
              node('p','Torrents can upload while downloading. Only approve recordings you have permission to download and share. Review the import separately in Activity.'),
              button('Back to results',list),
              button('Approve download',()=>run(book?'approve':'approveSingle',{ticket:result.ticket,choice:r.choice}),true));
          })));
        }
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
        if(reply.state==='catalogue'){catalogue=reply;titles();}
        else if(reply.state==='ready')releases(reply);
        else if(reply.state==='review')preview(reply);
        else if(['queued','imported'].includes(reply.state)){close();done(reply.state);}
        else{
          const msg={busy:'Another request is running. Try again shortly.',changed:'The selection changed or expired. Search again.',
            blocked:reply.message,uncertain:unknown};
          draw(status(msg[reply.state]||(committing?unknown:'Search unavailable. Check the Wizarrd integration.')),
            ...(!book&&!committing?[button('Back to search',titles)]:[]));
        }
      }catch{
        if(active())draw(status(committing?unknown:'Cannot reach the search service. Check your connection and server version.'));
      }finally{busy=false;}
    }
    if(book)run(review?'reviewImport':'start');else titles();
  }
  return {open,node,button,join,size,search};
})();

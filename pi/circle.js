'use strict';
window.Friends=(()=>{
  const el=(tag,label='',cls='')=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    n.textContent=label;return n;
  };
  const button=(label,fn,style='')=>{
    const b=el('button',label,style);b.type='button';b.onclick=fn;return b;
  };
  const hint=msg=>el('p',msg);
  function field(label,limit=120){
    const input=el('input');input.placeholder=label;input.maxLength=limit;input.setAttribute('aria-label',label);
    return input;
  }
  function choose(label,items){
    const select=el('select');select.setAttribute('aria-label',label);
    select.append(new Option(label,''));
    for(const [key,text] of items)select.append(new Option(text,key));
    return select;
  }
  function check(label,on=false){
    const box=el('input'),row=el('label');box.type='checkbox';box.checked=on;
    row.append(box,label);return {row,box};
  }
  const modal=el('dialog','','circle'),body=el('div','','circleBody'),menu=el('nav'),notice=el('p');
  const top=el('div','','circleTop');
  top.append(el('h2','Pagewave Friends'),button('Close',()=>modal.close()));
  notice.setAttribute('role','status');modal.setAttribute('aria-label','Pagewave Friends');
  modal.append(top,menu,notice,body);document.body.append(modal);
  modal.addEventListener('keydown',e=>e.stopPropagation());
  let current,data,tab,loading=false,revision=0;
  const card=(...nodes)=>{const c=el('article');c.append(...nodes);return c;};
  const section=title=>body.append(el('h3',title));
  const bookList=()=>choose('Choose a shared book',data.books.map(b=>[b.id,b.title]));
  const title=id=>data.books.find(b=>b.id===id)?.title||'Unavailable';
  const memberOptions=(r={})=>{
    const ask=check('Catalogue & requests',!!r.requests),social=check('Clubs & sharing',!!r.social);
    return {rows:[ask.row,social.row],read:()=>({requests:ask.box.checked,social:social.box.checked})};
  };
  async function send(action,params={},callback){
    if(loading||profile?.searchScope!==current)return;
    const seq=++revision;
    loading=true;notice.textContent=action==='search'?'Searching the catalogue…':'Please wait…';
    try{
      const resp=await request('/circle',JSON.stringify({action,...params}));
      if(seq!==revision||!modal.open||profile?.searchScope!==current)return;
      if(!resp.ok)throw Error();
      const result=await resp.json();
      if(seq!==revision||!modal.open||profile?.searchScope!==current)return;
      notice.textContent='';
      if(callback){callback(result);return;}
      data=result;paint();
      if(action!=='view')notice.textContent=action==='request'?'Request sent to your host.':'Saved';
    }catch{
      if(seq===revision)notice.textContent=action==='search'?'Catalogue unavailable. Try again later or enter the title and author.':
        'Couldn’t confirm this action. Check your details and permissions, then reopen Friends.';
    }finally{if(seq===revision)loading=false;}
  }
  function manage(){
    section('Invite a listener');
    body.append(hint(data.host+' · Only titles tagged “Pagewave Friends” are shared.'),
      hint('In Audiobookshelf create a User with access only to that tag. Turn off download, upload, update, delete and e-reader creation. Give each friend their own account.'));
    const area=el('div');
    body.append(button('Choose an account',()=>send('accounts',{},({accounts})=>{
      const available=accounts.filter(name=>!data.members.some(m=>m.name===name&&m.state==='active'));
      if(!available.length){area.replaceChildren(hint('No eligible accounts. Check tag permissions and account type.'));return;}
      const select=choose('Audiobookshelf user',available.map(a=>[a,a])),opts=memberOptions();
      area.replaceChildren(select,...opts.rows,button('Create one-time link',()=>{
        if(!select.value){notice.textContent='Select an account first.';return;}
        send('invite',{name:select.value,...opts.read()},({link})=>{
          const input=field('Private invitation',512);input.readOnly=true;input.value=link;input.onclick=()=>input.select();
          area.replaceChildren(hint('Valid for 24 hours. Send privately. Creating a new link cancels the previous one.'),input,
            button('Select link',()=>{input.focus();input.select();}),button('Done',()=>send('view')));
        });
      },'primary'));
    }),'primary'),area);
    section('Listeners');
    if(!data.members.length)body.append(hint('No invitations yet.'));
    for(const m of data.members){
      const opts=memberOptions(m), expired=m.state==='invited'&&Date.now()>m.expires*1000;
      const row=card(el('strong',m.name+' · '+(expired?'expired':m.state)));
      if(m.state!=='revoked')row.append(...opts.rows,button('Save access',()=>send('permissions',{name:m.name,...opts.read()})),
        button('Revoke',()=>{if(confirm('End Friends access for '+m.name+'?'))send('revoke',{name:m.name});}));
      body.append(row);
    }
  }
  function shelves(){
    section('My shelves');
    body.append(hint('Private to your account. Choose any title from the shared library.'));
    if(data.books.length){
      const b=bookList(),s=field('Shelf name',40);
      body.append(b,s,button('Add to shelf',()=>send('shelf',{book:b.value,label:s.value,remove:false}),'primary'));
    }else body.append(hint('No books shared yet.'));
    let label='';
    for(const row of data.shelves){
      if(label!==row.label)section(label=row.label);
      body.append(card(el('strong',title(row.book)),button('Listen',()=>{
        const book=books.find(b=>b.id===row.book);
        if(book){modal.close();openBook(book);}else notice.textContent='Refresh your library first.';
      }),button('Remove',()=>send('shelf',{...row,remove:true}))));
    }
  }
  function requests(){
    if(!data.admin&&data.requests){
      section('Request a book');
      const q=field('Title or author'),results=el('div'),name=field('Book title'),author=field('Author');
      const search=()=>send('search',{query:q.value},reply=>{
        results.replaceChildren(hint(reply.results.length?'Choose an edition to fill in your request.':'No matches. Enter the details below.'));
        for(const r of reply.results)results.append(button([r.title,r.author,r.narrator].filter(Boolean).join(' · '),()=>{
          name.value=r.title;author.value=r.author;results.replaceChildren();name.focus();
        }));
      });
      q.onkeydown=e=>{if(e.key==='Enter')search();};
      body.append(hint('Search sends your query to the Audible catalogue through Wizarrd. You can also enter a request directly.'),
        q,button('Search catalogue',search),results,name,author,button('Send request',()=>send('request',{title:name.value,author:author.value}),'primary'));
    }
    section(data.admin?'Review requests':'My requests');
    if(data.admin)body.append(hint('Approval records your decision. You choose recordings and imports separately in Find a book.'));
    if(!data.queue.length)body.append(hint('No requests yet.'));
    for(const r of data.queue){
      const row=card(el('strong',r.title+' · '+r.author),hint(r.name+' · '+r.state));
      const decide=state=>send('decide',{state,id:r.id});
      if(data.admin&&r.state==='Pending')row.append(button('Approve',()=>decide('Approved'),'primary'),button('Decline',()=>decide('Declined')));
      if(data.admin&&r.state==='Approved')row.append(button('Find a book',()=>{
        modal.close();CompanionShelf.catalogue();
        const input=document.querySelector('.rqSearch input');if(input){input.value=r.title;input.focus();}
      }),button('Mark available',()=>decide('Available')));
      body.append(row);
    }
  }
  function posts(club=null){
    for(const p of data.posts.filter(p=>p.club===club)){
      const row=card(el('strong',title(p.book)),hint(p.name+' · '+(club?'Through '+p.gate+'%':p.kind)),el('div',p.message));
      if(p.removable)row.append(button('Remove',()=>send('remove',{id:p.id})));
      body.append(row);
    }
  }
  function feed(){
    section('Friends’ activity');
    body.append(hint('Only posts you choose to share appear here. Keep public reviews spoiler-free. Your notes and listening history stay private.'));
    if(data.books.length){
      const book=bookList(),kind=choose('Post type',['Recommendation','Review','Update'].map(k=>[k,k])),message=field('Write a short post',600);
      body.append(book,kind,message,button('Share with friends',()=>send('post',{book:book.value,kind:kind.value,message:message.value}),'primary'));
    }
    posts();
  }
  function clubs(){
    if(data.admin){
      section('Start a private club');
      const name=field('Club name',60),book=bookList(),opts=data.people.map(p=>({...p,...check(p.name)}));
      if(!opts.length)body.append(hint('Give a listener access to clubs and sharing first.'));
      else body.append(name,book,...opts.map(o=>o.row),button('Create club',()=>send('club',{
        title:name.value,book:book.value,members:opts.filter(o=>o.box.checked).map(o=>o.id)
      }),'primary'));
    }
    if(!data.clubs.length)body.append(hint('Your private book clubs will appear here.'));
    for(const c of data.clubs){
      section(c.title);
      const gate=field('Spoilers through %'),message=field('Message for this club',600);
      gate.type='number';gate.min=0;gate.max=100;gate.value=c.level;
      body.append(el('strong',title(c.book)),hint('You’re at '+c.level+'%. Set the minimum progress needed to see your message. Later discussions stay hidden.'),
        gate,message,button('Post to club',()=>send('post',{kind:'Discussion',message:message.value,book:c.book,club:c.id,gate:Number(gate.value)}),'primary'));
      posts(c.id);
    }
  }
  function challenge(){
    section('Monthly listening challenge');
    body.append(hint(data.month+' · '+data.goal+' minutes · resets monthly at midnight UTC'),
      hint('Joining shares your name and monthly listening minutes with the group. Turn on Statistics to count listening. You can leave at any time.'),
      button(data.joined?'Leave challenge':'Join challenge',()=>send('join',{join:!data.joined}),'primary'));
    if(data.admin){
      const goal=field('Monthly goal in minutes');goal.type='number';goal.value=data.goal;
      body.append(goal,button('Set minutes',()=>send('goal',{minutes:Number(goal.value)})));
    }
    for(const [i,r] of data.board.entries()){
      const bar=el('progress');bar.max=data.goal;bar.value=r.minutes;
      bar.setAttribute('aria-label',r.name+' listening goal');
      body.append(card(el('strong',(i+1)+'. '+r.name+' · '+r.minutes+' min'),bar));
    }
  }
  function paint(){
    const pages={};
    if(data.admin)pages.Listeners=manage;
    pages.Shelves=shelves;
    if(data.requests||data.queue.length)pages.Requests=requests;
    if(data.social)Object.assign(pages,{Activity:feed,Clubs:clubs,Challenge:challenge});
    if(!pages[tab])tab=Object.keys(pages)[0];
    menu.replaceChildren();body.replaceChildren();
    for(const label of Object.keys(pages)){
      const b=button(label,()=>{if(!loading){tab=label;notice.textContent='';paint();menu.querySelector('[aria-pressed=true]').focus();}});
      b.setAttribute('aria-pressed',String(label===tab));menu.append(b);
    }
    pages[tab]();modal.scrollTop=0;
  }
  modal.addEventListener('close',()=>{revision++;loading=false;data=null;body.replaceChildren();menu.replaceChildren();});
  return {open(){
    if(!profile?.circle||modal.open)return;
    current=profile.searchScope;tab='';modal.showModal();send('view');
  }};
})();

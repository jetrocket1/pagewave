'use strict';
// The owner keeps the original library. Listeners store personal data keyed by stable book ID.
// Shared fields are explicitly listed so new private fields cannot leak into other profiles.
const Profiles=(()=>{
  const shared=new Set('id title author narrator series volume seriesEdited narratorEdited tracks duration cover customCover added provider remote offline'.split(' '));
  function open(raw){
    if(raw?.householdVersion===1)return raw;
    return {householdVersion:1,owner:{id:'owner',name:'Owner',avatar:'library'},library:raw||{},members:[],ask:false};
  }
  function project(root,person){
    if(person===root.owner)return root.library;
    const books=(root.library.books||[]).filter(b=>allowed(person,b)).map(b=>{
      const info=Object.fromEntries(Object.entries(b).filter(([key])=>shared.has(key)));
      const entry=person.items?.[b.id];
      const copy={pos:0,played:0,shelves:[],fav:false,done:false,...structuredClone(info),...structuredClone(entry)};
      const epub=b.reader?.epub;
      if(!epub)delete copy.reader;
      else if(copy.reader?.epub!==epub)copy.reader={epub,section:0,offset:0,follow:false};
      return copy;
    });
    const prefs=structuredClone(person.prefs||{}),ids=new Set(books.map(b=>b.id));
    for(const row of prefs.bookcase?.rows||[])row.items=row.items.filter(item=>!item.book||ids.has(item.book));
    return {...prefs,books,current:ids.has(prefs.current)?prefs.current:null,
      upNext:(prefs.upNext||[]).filter(id=>ids.has(id)),scanOnLaunch:false};
  }
  function commit(root,person,snapshot){
    if(!person)return root;
    if(person===root.owner){root.library=snapshot;return root;}
    const {books,...prefs}=snapshot;
    person.prefs=prefs;
    person.items??={};
    for(const b of books)person.items[b.id]=Object.fromEntries(Object.entries(b).filter(([key])=>!shared.has(key)));
    return root;
  }
  function allowed(person,b){return !person.allowed||person.allowed.includes(b.id);}
  return {open,project,commit,allowed};
})();
if(typeof module!=='undefined')module.exports=Profiles;

let household,listener,switchingListener=false;
const ownerActive=()=>!!listener&&listener===household.owner;
const ownerTools=new Set('add files folder scan folders connections libraryTools downloads offline relink edit remove findCover attach sharePanel'.split(' '));
function allowedAction(action){
  return !!listener&&(ownerActive()||!ownerTools.has(action));
}
function profileSnapshot(){
  return Profiles.commit(household,listener,listener?librarySnapshot():null);
}
function people(){return [household.owner,...household.members];}
function loadHousehold(data){
  household=Profiles.open(JSON.parse(data.contents));
  const target=people().find(p=>p.id===data.listener);
  listener=target||(!data.listener&&!household.ask&&people().find(p=>!p.pin&&p.id===(household.start||'owner')));
  document.body.classList.toggle('awaitProfile',!listener);
  if(!listener){
    state.look=normaliseLook();applyLook();chooseListener();return false;
  }
  Object.assign(state,Profiles.project(household,listener));
  if(!ownerActive()){
    document.body.classList.add('member');
    state.dashboard??={name:listener.name};
  }
  paintListener();
  return true;
}
function paintListener(){
  const button=$('listeners');
  button.title=button.ariaLabel=listener.name+' · Switch profile';
  if(household.members.length||listener.photo||listener.avatar!=='library')button.innerHTML=avatar(listener);
}
const avatarChoices={library:'Books',phones:'Headphones',moon:'Moon',heart:'Heart',star:'Star',mountains:'Mountains',waves:'Sea',bookmark:'Bookmark'};
function avatar(person){
  if(person.photo)return '<img class="portrait" alt="" src="'+esc(person.photo)+'">';
  const key=Object.hasOwn(avatarChoices,person.avatar)?person.avatar:'library';
  return '<i class="portrait" data-face="'+key+'">'+icon(key)+'</i>';
}
function listenerMessage(message){$('listenerMessage').textContent=message;}
function listenerDialog(title,body){
  const panel=$('listenerPanel');
  panel.innerHTML='<div class="listenerHead"><h2 id="listenerHeading">'+title+'</h2>'+
    (listener?'<button class="icon" id="closeListeners" aria-label="Close">'+icon('close')+'</button>':'')+
    '</div>'+body+'<div id="listenerMessage" role="status"></div>';
  if(listener)$('closeListeners').onclick=()=>panel.close();
  panel.oncancel=e=>{if(!listener||switchingListener)e.preventDefault();};
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
  panel.querySelector('button:not(#closeListeners),input')?.focus();
}
function chooseListener(){
  const cards=people().map(p=>'<div><button class="listenerCard" data-listen="'+p.id+'" aria-pressed="'+(p===listener)+'">'+avatar(p)+
    '<b>'+esc(p.name)+'</b><small>'+(p===household.owner?'Library owner':'Listener')+(p.pin?' · PIN':'')+'</small></button>'+
    (ownerActive()||p===listener?'<button class="editListener" data-person="'+p.id+'" aria-label="Edit '+esc(p.name)+'">Edit</button>':'')+'</div>').join('');
  const admin=ownerActive()?'<div class="listenerActions"><button class="secondary" id="newListener">'+icon('plus')+'Add profile</button>'+
    '<label>At startup<select id="listenerStart"><option value="">Ask who’s listening</option>'+people().map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select></label></div>':'';
  listenerDialog('Who’s listening?','<div class="listeners">'+cards+'</div>'+admin+
    (listener?'<button id="lockListeners" class="secondary">Lock and switch</button>':''));
  if(listener)$('lockListeners').onclick=()=>switchListener('locked');
  const panel=$('listenerPanel');
  for(const el of panel.querySelectorAll('[data-listen]'))el.onclick=()=>selectListener(people().find(p=>p.id===el.dataset.listen));
  for(const el of panel.querySelectorAll('[data-person]'))el.onclick=()=>editListener(people().find(p=>p.id===el.dataset.person));
  if(ownerActive()){
    $('newListener').onclick=()=>editListener();
    $('listenerStart').value=household.ask?'':household.start||'owner';
    $('listenerStart').onchange=e=>{household.ask=!e.target.value;household.start=e.target.value;saved();};
  }
  if(shareSet)listenerMessage('Switching listeners stops the current Connect session.');
}
function editListener(person){
  if(!ownerActive()&&listener!==person)return;
  const draft=person||{id:uid(),name:'',avatar:'phones'};
  listenerDialog(person?'Edit profile':'Add profile','<form id="personForm"><label class="field">Name<input name="name" required maxlength="32" value="'+esc(draft.name)+'"></label>'+
    '<fieldset><legend>Avatar</legend>'+Object.keys(avatarChoices).map(key=>'<label title="'+avatarChoices[key]+'"><input type="radio" name="avatar" aria-label="'+avatarChoices[key]+'" value="'+key+'" '+(draft.avatar===key?'checked':'')+'>'+avatar({avatar:key})+'</label>').join('')+
    '</fieldset>'+personOptions(draft)+'<p>Audio files, covers and EPUBs are shared. Your progress, notes, shelves and preferences are personal.</p>'+
    '<div class="actions"><button type="button" id="cancelProfile">Back</button><button class="primary">Save profile</button></div></form>');
  $('cancelProfile').onclick=chooseListener;
  wirePersonOptions($('personForm'));
  $('personForm').onsubmit=async e=>{
    e.preventDefault();
    const form=new FormData(e.target),name=form.get('name').trim();
    if(!name||people().some(p=>p!==person&&p.name.toLowerCase()===name.toLowerCase()))return listenerMessage('Choose a different name.');
    const formNode=e.target;
    formNode.inert=true;
    try{await savePersonOptions(draft,form);}
    catch(error){listenerMessage(error.message);return;}
    finally{formNode.inert=false;}
    draft.name=name;draft.avatar=form.get('avatar');
    if(!person){household.members.push(draft);household.ask=true;}
    paintListener();saved();chooseListener();
  };
}
async function selectListener(person){
  if(!person||switchingListener)return;
  if(person===listener){$('listenerPanel').close();return;}
  if(person.pin)return requestPin(person);
  return switchListener(person.id);
}
async function switchListener(id){
  if(switchingListener)return;
  if(scanning||busy||downloading.size||attachTo&&calls.size)return listenerMessage('Please wait for the current library operation to finish.');
  switchingListener=true;
  try{
    if(listener){audio.pause();remember();rememberReading();endSession();}
    const contents=JSON.stringify(profileSnapshot());
    listenerMessage('Opening profile…');
    await call('switchListener',{listener:id,contents});
  }catch(err){switchingListener=false;listenerMessage(err.message);}
}
if(typeof document!=='undefined')$('listeners').onclick=chooseListener;

// A profile PIN controls the Pagewave UI. It does not encrypt library.json.
async function pinDigest(pin,salt){
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);
  const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:600000,hash:'SHA-256'},key,256);
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
async function setListenerPin(person,pin){
  const salt=uid();
  person.pin={salt,digest:await pinDigest(pin,salt)};
}
async function pinMatches(person,pin){
  const lock=person.pin;
  if(!lock)return true;
  if(lock.retry>Date.now())return false;
  const valid=lock.digest===await pinDigest(pin,lock.salt);
  if(valid)delete lock.failures;
  else{
    lock.failures=(lock.failures||0)+1;
    if(lock.failures>=5){lock.retry=Date.now()+60000;lock.failures=0;}
  }
  saved();
  return valid;
}
function requestPin(person){
  listenerDialog('Unlock '+esc(person.name),'<form id="unlockForm"><label class="field">Profile PIN<input type="password" autocomplete="off" required inputmode="numeric" maxlength="8" pattern="[0-9]{4,8}"></label>'+
    '<div class="actions"><button type="button" id="backToNames">Back</button><button class="primary">Unlock</button></div></form>');
  $('backToNames').onclick=chooseListener;
  const form=$('unlockForm');
  form.onsubmit=async e=>{
    e.preventDefault();
    const input=form.querySelector('input'),submit=form.querySelector('.primary');
    if(submit.disabled)return;
    submit.disabled=true;
    try{
      const valid=await pinMatches(person,input.value);
      if(!form.isConnected||!$('listenerPanel').open)return;
      if(valid)return switchListener(person.id);
      input.value='';input.focus();
      listenerMessage(person.pin.retry>Date.now()?'Too many tries. Wait a minute.':'Incorrect PIN. Try again.');
    }finally{submit.disabled=false;}
  };
}
function personOptions(draft){
  const access=ownerActive()&&draft!==household.owner;
  return '<div class="profilePicture"><label>Profile photo<input type="file" name="photo" accept="image/jpeg,image/png" id="portraitFile"></label>'+
    (draft.photo?'<label><input type="checkbox" name="noPhoto"> Remove photo</label>':'')+'</div>'+
    '<details id="pinOptions"><summary>'+(draft.pin?'Change profile PIN':'Set a profile PIN')+'</summary>'+
    '<p>Use 4 to 8 digits. This locks the profile inside Pagewave. Anyone with access to the Windows files can still read local data.</p>'+
    (draft.pin&&draft===listener?pinField('oldPin','Current PIN'):'')+
    pinField('newPin','New PIN')+pinField('confirmPin','Repeat PIN')+
    (draft.pin?'<label><input name="clearPin" type="checkbox"> Remove PIN</label>':'')+'</details>'+
    (access?'<details id="accessOptions"><summary>Library access</summary>'+
      '<label class="field">Available books<select name="access"><option value="all">All books, including new ones</option><option value="selected" '+(draft.allowed?'selected':'')+'>Only selected books</option></select></label>'+
      '<div id="accessList"><input type="search" placeholder="Find a title or author" aria-label="Find a title or author">'+
      state.books.slice().sort(Library.seriesOrder).map(b=>'<label><input type="checkbox" name="allow" value="'+esc(b.id)+'" '+(draft.allowed?.includes(b.id)?'checked':'')+'><span>'+esc(b.title)+'<small>'+esc(b.author)+'</small></span></label>').join('')+
      '</div></details>':'');
}
function pinField(name,label){
  return '<label class="field">'+label+'<input type="password" autocomplete="new-password" inputmode="numeric" name="'+name+'" maxlength="8"></label>';
}
function wirePersonOptions(form){
  if(form.elements.access){
    const list=$('accessList');
    form.elements.access.onchange=()=>list.hidden=form.elements.access.value!=='selected';
    form.elements.access.onchange();
    list.querySelector('input').oninput=e=>{
      const q=e.target.value.toLowerCase().trim();
      for(const label of list.querySelectorAll('label'))label.hidden=!label.textContent.toLowerCase().includes(q);
    };
  }
}
async function savePersonOptions(draft,values){
  const pin=values.get('newPin'),remove=values.has('clearPin');
  if(pin||remove||values.get('confirmPin')){
    if(draft===listener&&draft.pin&&!await pinMatches(draft,values.get('oldPin')))throw Error('Check your current PIN and try again.');
    if(!remove&&(!/^\d{4,8}$/.test(pin)||pin!==values.get('confirmPin')))throw Error('Enter the same 4 to 8 digits twice.');
  }
  const photo=values.get('photo');
  const src=photo?.size?await call('framePhoto',{},photo):null;
  if(pin&&!remove)await setListenerPin(draft,pin);
  if(remove)delete draft.pin;
  if(src)draft.photo=src;
  else if(values.has('noPhoto'))delete draft.photo;
  if(ownerActive()&&values.has('access')){
    if(values.get('access')==='selected')draft.allowed=values.getAll('allow');
    else delete draft.allowed;
  }
}

'use strict';
// The owner keeps the original library. Listeners store personal data keyed by stable book ID.
// Shared fields are explicitly listed so new private fields cannot leak into other profiles.
const Profiles=(()=>{
  const shared=new Set('id title author narrator genre synopsis series volume seriesEdited narratorEdited tracks duration cover customCover added provider remote offline'.split(' '));
  function open(raw){
    if(raw?.householdVersion===1)return raw;
    return {householdVersion:1,owner:{id:'owner',name:'Owner',avatar:'library'},library:raw||{},members:[],ask:false};
  }
  function projectBook(person,b){
    const info=Object.fromEntries(Object.entries(b).filter(([key])=>shared.has(key)));
    const entry=person.items?.[b.id];
    const copy={pos:0,played:0,shelves:[],fav:false,done:false,...structuredClone(info),...structuredClone(entry)};
    const epub=!person.audioOnly&&b.reader?.epub;
    if(!epub)delete copy.reader;
    else if(copy.reader?.epub!==epub)copy.reader={epub,section:0,offset:0,follow:false};
    return copy;
  }
  function project(root,person){
    if(person===root.owner)return root.library;
    const books=(root.library.books||[]).filter(b=>allowed(person,b)).map(b=>projectBook(person,b));
    const prefs=structuredClone(person.prefs||{}),ids=new Set(books.map(b=>b.id));
    for(const row of prefs.bookcase?.rows||[])row.items=row.items.filter(item=>!item.book||ids.has(item.book));
    return {...prefs,books,current:ids.has(prefs.current)?prefs.current:null,
      upNext:(prefs.upNext||[]).filter(id=>ids.has(id)),scanOnLaunch:false};
  }
  function commit(root,person,snapshot){
    if(!person||person.guest)return root;
    if(person===root.owner){root.library=snapshot;return root;}
    const {books,...prefs}=snapshot;
    person.prefs=prefs;
    person.items??={};
    for(const b of books)person.items[b.id]=Object.fromEntries(Object.entries(b).filter(([key])=>!shared.has(key)));
    return root;
  }
  function allowed(person,b){
    if((person.child||person.guest)&&(!person.allowed||b.remote&&!b.offline))return false;
    return !person.allowed||person.allowed.includes(b.id);
  }
  return {open,project,projectBook,commit,allowed};
})();
if(typeof module!=='undefined')module.exports=Profiles;

let household,listener,switchingListener=false;
const ownerActive=()=>!!listener&&listener===household.owner;
const ownerTools=new Set('add files folder scan folders connections friends friendsOpen friendsManage serverDashboard seriesView wizHealth wizFind wizTransfer wizPair wizImport wizSearch wizSeriesSearch wizOpen wizReload wizLink wizForget libraryTools downloads storage offline relink edit remove findCover attach sharePanel'.split(' '));
function allowedAction(action){
  return !!listener&&(ownerActive()||!ownerTools.has(action));
}
function profileSnapshot(){
  return Profiles.commit(household,listener,listener?librarySnapshot():null);
}
function people(){return [household.owner,...household.members,...(household.guest?.enabled?[household.guest]:[])];}
function loadHousehold(data){
  household=Profiles.open(JSON.parse(data.contents));
  const target=people().find(p=>p.id===data.listener);
  listener=target||(!data.listener&&!household.ask&&people().find(p=>!guardian(p).pin&&p.id===(household.start||'owner')));
  document.body.classList.toggle('awaitProfile',!listener);
  if(!listener){
    state.look=normaliseLook();applyLook();chooseListener();return false;
  }
  Object.assign(state,Profiles.project(household,listener));
  document.body.classList.toggle('jrFrame',!!state.journeyFrame);
  document.body.classList.toggle('jrBackdrop',!!state.journeySky);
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
  button.innerHTML='<i class="pagewaveMark foxSlot" aria-hidden="true"></i><span class="profileTitle">Pagewave</span>'+
    avatar(listener)+'<span class="profileName">'+esc(listener.name)+
    '<svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1l5 5 5-5" stroke="currentColor" fill="none" stroke-width="2"/></svg></span>';
  PagewaveFox.mount(button.querySelector('.pagewaveMark'));
}
function avatar(person){
  const key=Object.hasOwn(avatarChoices,person.avatar)?person.avatar:'library';
  return '<i class="portrait" aria-hidden="true" data-face="'+key+'">'+
    (person.photo?'<img alt="" src="'+esc(person.photo)+'">':portraitArt[key])+'</i>';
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
  const cards=people().map(p=>'<div class="listenerEntry"><button class="listenerCard" data-listen="'+p.id+'" aria-pressed="'+(p===listener)+'"><span class="profileFace">'+avatar(p)+(p===listener?'<i class="currentFace">'+icon('check')+'</i>':'')+'</span>'+
    '<b>'+esc(p.name)+'</b><small>'+(p===household.owner?'Library owner':p.child?'Child':p.guest?'Temporary':'Listener')+(guardian(p).pin?' · PIN':'')+'</small></button>'+
    (ownerActive()||p===listener&&!p.guest&&!p.child?'<button class="editListener" data-person="'+p.id+'" aria-label="Edit '+esc(p.name)+'">'+icon('edit')+'Edit</button>':'')+'</div>').join('');
  const admin=ownerActive()?'<button class="primary" id="newListener">'+icon('plus')+'Add profile</button>'+
    (!household.guest?.enabled?'<button id="setupGuest" class="secondary">Set up guest</button>':''):'';
  const startup=ownerActive()?'<label class="profileStart">At startup<select id="listenerStart"><option value="">Ask who’s listening</option>'+
    people().map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select></label>':'';
  listenerDialog('Who’s listening?','<div class="listeners">'+cards+'</div>'+startup+
    (listener?'<div class="listenerActions">'+admin+'<button id="lockListeners">'+icon('swap')+
      (listener.guest?'End guest session':'Lock and switch')+'</button></div>':''));
  if($('setupGuest'))$('setupGuest').onclick=()=>editListener(guestPerson());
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
function portraitEditor(draft){
  const choices=Object.entries(avatarChoices).map(([key,title])=>
    '<label title="'+title+'"><input type="radio" name="avatar" aria-label="'+title+'" value="'+key+'" '+
    (!draft.photo&&draft.avatar===key?'checked':'')+'>'+avatar({avatar:key})+'</label>').join('');
  return '<div class="profileIdentity"><div id="portraitPreview">'+avatar(draft)+'</div><div>'+
    '<label class="field">Name<input name="name" required maxlength="32" value="'+esc(draft.name)+'"></label>'+
    '<div class="photoActions"><button type="button" id="choosePhoto">'+(draft.photo?'Change photo':'Upload photo')+'</button>'+
    '<button type="button" id="removePhoto" '+(draft.photo?'':'hidden')+'>Remove photo</button></div>'+
    '<input type="file" name="photo" accept="image/jpeg,image/png" id="portraitFile" hidden>'+
    '<input type="hidden" name="noPhoto" disabled></div></div>'+
    '<fieldset><legend>Choose an avatar</legend><div class="portraitChoices">'+choices+'</div></fieldset>';
}
function wirePortrait(form,draft){
  const file=form.elements.photo,preview=$('portraitPreview'),remove=$('removePhoto'),choose=$('choosePhoto');
  function useArt(key){
    file.value='';
    form.elements.noPhoto.disabled=false;
    remove.hidden=true;choose.textContent='Upload photo';
    preview.innerHTML=avatar({avatar:key});
  }
  for(const radio of form.querySelectorAll('[name=avatar]'))radio.onchange=()=>useArt(radio.value);
  choose.onclick=()=>file.click();
  remove.onclick=()=>{
    const key=Object.hasOwn(avatarChoices,draft.avatar)?draft.avatar:'library';
    form.elements.avatar.value=key;useArt(key);choose.focus();
  };
  file.onchange=()=>{
    const photo=file.files[0];
    if(!photo)return;
    const reader=new FileReader();
    reader.onload=()=>{
      if(!form.isConnected||file.files[0]!==photo)return;
      for(const radio of form.querySelectorAll('[name=avatar]'))radio.checked=false;
      preview.innerHTML=avatar({photo:reader.result});
      remove.hidden=false;choose.textContent='Change photo';
    };
    reader.onerror=()=>{
      if(form.isConnected&&file.files[0]===photo)listenerMessage('Could not preview this photo. Choose another image.');
    };
    reader.readAsDataURL(photo);
  };
}
function editListener(person){
  if(!ownerActive()&&(listener!==person||person.guest||person.child))return;
  const unused=Object.keys(avatarChoices).find(key=>!people().some(p=>p.avatar===key));
  const draft=person||{id:uid(),name:'',avatar:unused||'phones'};
  listenerDialog(person?'Edit profile':'Add profile','<form id="personForm">'+portraitEditor(draft)+personOptions(draft)+
    '<div class="actions"><button type="button" id="cancelProfile">Back</button><button class="primary">Save profile</button></div></form>');
  $('cancelProfile').onclick=chooseListener;
  wirePortrait($('personForm'),draft);
  wirePersonOptions($('personForm'));
  wireParentOptions($('personForm'),draft);
  $('personForm').onsubmit=async e=>{
    e.preventDefault();
    const form=new FormData(e.target),name=form.get('name').trim();
    if(!name||people().some(p=>p!==person&&p.name.toLowerCase()===name.toLowerCase()))return listenerMessage('Choose a different name.');
    const formNode=e.target;
    formNode.inert=true;
    try{await savePersonOptions(draft,form);}
    catch(error){listenerMessage(error.message);return;}
    finally{formNode.inert=false;}
    familySettings(draft,form);
    draft.name=name;draft.avatar=form.get('avatar')||draft.avatar;
    if(draft.guest)household.guest=draft;
    if(!person){household.members.push(draft);household.ask=true;}
    paintListener();saved();chooseListener();
  };
}
async function selectListener(person){
  if(!person||switchingListener)return;
  if(person===listener){$('listenerPanel').close();return;}
  if(guardian(person).pin)return requestPin(person);
  return switchListener(person.id);
}
async function switchListener(id){
  if(switchingListener)return;
  if(scanning||busy||downloading.size||attachTo&&calls.size)return listenerMessage('Please wait for the current library operation to finish.');
  switchingListener=true;
  try{
    if(listener){BookRequests.endSession();audio.pause();remember();rememberReading();endSession();}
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
  listenerDialog('Unlock '+esc(person.name),'<form id="unlockForm">'+avatar(person)+'<label class="field">'+(guardian(person)===person?'Profile':'Owner')+' PIN<input type="password" autocomplete="off" required inputmode="numeric" maxlength="8" pattern="[0-9]{4,8}"></label>'+
    '<div class="actions"><button type="button" id="backToNames">Back</button><button class="primary">Unlock</button></div></form>');
  $('backToNames').onclick=chooseListener;
  const form=$('unlockForm');
  form.onsubmit=async e=>{
    e.preventDefault();
    const input=form.querySelector('input'),submit=form.querySelector('.primary');
    if(submit.disabled)return;
    submit.disabled=true;
    try{
      const valid=await pinMatches(guardian(person),input.value);
      if(!form.isConnected||!$('listenerPanel').open)return;
      if(valid)return switchListener(person.id);
      input.value='';input.focus();
      listenerMessage(guardian(person).pin.retry>Date.now()?'Too many tries. Wait a minute.':'Incorrect PIN. Try again.');
    }finally{submit.disabled=false;}
  };
}
function personOptions(draft){
  const access=ownerActive()&&draft!==household.owner;
  return parentOptions(draft)+(draft.guest?'':'<details id="pinOptions"><summary>'+(draft.pin?'Change profile PIN':'Set a profile PIN')+'</summary>'+
    '<p>Use 4 to 8 digits. This locks the profile inside Pagewave. Anyone with access to the Windows files can still read local data.</p>'+
    (draft.pin&&draft===listener?pinField('oldPin','Current PIN'):'')+
    pinField('newPin','New PIN')+pinField('confirmPin','Repeat PIN')+
    (draft.pin?'<label><input name="clearPin" type="checkbox"> Remove PIN</label>':'')+'</details>')+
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
  if((values.has('child')||values.has('guestEnabled'))&&!household.owner.pin)throw Error('Set a PIN on the owner profile first to protect the full library.');
  if(draft===household.owner&&familyMode()&&values.has('clearPin'))throw Error('Keep the owner PIN while child or guest profiles are enabled.');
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

function familyMode(){
  return !!household.guest?.enabled||household.members.some(p=>p.child);
}
function guestPerson(){
  return household.guest||{id:'guest',guest:true,name:'Guest',avatar:'waves',allowed:[],enabled:false};
}
function guardian(person){
  if(person.pin||!familyMode())return person;
  const children=household.members.filter(p=>p.child).length;
  if(person.child&&children===1||person.guest&&!children)return person;
  return household.owner;
}
function parentOptions(draft){
  if(!ownerActive()||draft===household.owner)return '';
  if(draft.guest)return '<label class="familyChoice"><input type="checkbox" name="guestEnabled" '+(draft.enabled?'checked':'')+'> Allow guest listening</label><p>Guest listening history and changes are discarded at sign-out or close. Select the books to share below.</p>';
  return '<label class="familyChoice"><input type="checkbox" name="child" '+(draft.child?'checked':'')+'> Child profile</label>'+
    '<div id="parentRules"><small>Only selected local or downloaded books. New books stay hidden until you add them.</small>'+
    '<label><input type="checkbox" name="allowReading" '+(draft.audioOnly?'':'checked')+'> Allow attached EPUBs</label>'+
    '<label>Listening minutes per day<input name="minutes" type="number" min="0" max="1440" value="'+(draft.minutes||0)+'"></label><small>Use 0 for unlimited listening. Timed profiles listen on this PC only.</small></div>';
}
function wireParentOptions(form,draft){
  if(!ownerActive()||draft===household.owner)return;
  function sync(){
    const limited=draft.guest||form.elements.child.checked;
    if($('parentRules'))$('parentRules').hidden=!limited;
    const choice=form.elements.access;
    choice.options[0].disabled=limited;
    if(limited){
      choice.value='selected';
      $('accessOptions').open=true;
    }
    for(const row of $('accessList').querySelectorAll('label')){
      const b=book(row.querySelector('input').value);
      row.classList.toggle('noStream',!!(limited&&b?.remote&&!b.offline));
    }
    choice.onchange();
  }
  if(form.elements.child)form.elements.child.onchange=sync;
  sync();
}
function familySettings(draft,values){
  if(!ownerActive())return;
  if(draft.guest)draft.enabled=values.has('guestEnabled');
  else if(draft!==household.owner){
    draft.child=values.has('child');
    draft.audioOnly=draft.child&&!values.has('allowReading');
    draft.minutes=draft.child?Number(values.get('minutes')):0;
  }
  if(draft.child||draft.guest)draft.allowed=values.getAll('allow');
  if(familyMode()||draft.child||draft.enabled)household.ask=true;
}
function minutesUsed(person,now){
  return person.usage?.day===Library.dayKey(new Date(now))?person.usage.seconds:0;
}
function timeUp(){
  return !!listener?.minutes&&minutesUsed(listener,Date.now())>=listener.minutes*60;
}
function countChildTime(delta,now){
  if(!listener?.minutes||!delta)return;
  listener.usage={day:Library.dayKey(new Date(now)),seconds:minutesUsed(listener,now)+delta};
  if(timeUp()&&!audio.paused){
    audio.pause();toast('Listening time is up for today.',6500);
  }
}

'use strict';

const settingsPanel=$('settingsPanel');
function refreshSettings(){
  const black=state.look.scheme==='Black';
  $('trueBlack').checked=black;
  $('appVersion').textContent=updateInfo?.current?'v'+updateInfo.current:'';
  $('schemeName').textContent=(black?'True black':state.look.scheme)+' · Colours, headings & shelves';
  $('trackingBadge').textContent=(state.trackingPaused?'Paused':'Tracking on')+' · Annual goals & reset';
  $('folderSummary').textContent='Scan at startup '+(state.scanOnLaunch?'on':'off')+' · Manage folders';
  const count=state.books.filter(b=>b.remote&&b.offline).length;
  $('downloadSummary').textContent=count?count+' downloaded · Manage space':'Review storage & remove copies';
}
function showSettings(previous){
  refreshSettings();
  if(!previous)$('findSettings').value='';
  filterSettings(previous?Math.max(0,preferenceGroups.findIndex(g=>g[2].includes(previous))):0);
  settingsPanel.showModal();
  if(previous)settingsPanel.querySelector('[data-do="'+previous+'"]')?.focus();
  else{settingsPanel.querySelector('.settingsGrid').scrollTop=0;$('findSettings').focus();}
}
$('settings').onclick=()=>showSettings();
$('dismissSettings').onclick=()=>settingsPanel.close();
dismissOnBackdrop(settingsPanel);
dialog.addEventListener('close',()=>{if(!dialog.open)delete dialog.dataset.settings;});
$('trueBlack').onchange=e=>{
  const prior=normaliseLook({scheme:state.previousScheme}).scheme;
  saveLook({...state.look,scheme:e.target.checked?'Black':prior==='Black'?'Evergreen':prior});
  refreshSettings();
};

function prefToggle(id,label,hint,on){
  return `<label class="prefCheck"><input type="checkbox" id="${id}" ${on?'checked':''}>
    <span>${label}${hint?'<small>'+esc(hint)+'</small>':''}</span></label>`;
}
function prefSlider(id,label,value,min,max,step,unit){
  return `<label class="prefRange"><span>${label}</span><output for="${id}">${value}${unit}</output>
    <input id="${id}" type="range" value="${value}" min="${min}" max="${max}" step="${step}" data-unit="${unit}"></label>`;
}
function prepareSliders(){
  for(const range of dialog.querySelectorAll('.prefRange input')){
    range.oninput=()=>{
      range.previousElementSibling.value=range.value+range.dataset.unit;
      fill(range);
    };
    range.oninput();
  }
}
function playbackPreferences(){
  const max=state.extendedSpeed?3:2;
  modal('Playback',`<div class="prefs">
    ${prefSlider('defaultSpeed','Speed for new books',state.defaultRate||1,.5,max,.05,'×')}
    <small>Books you’ve played keep their own speeds.</small>
    ${prefToggle('extendedPref','Allow speeds up to 3×','',state.extendedSpeed)}
    ${prefToggle('chapterPref','Use chapter time','Show progress within the current chapter when available.',state.chapterTime)}
    ${playerOptionsForm()}
    ${prefToggle('smartResume','Smart resume','Replay 10 seconds after a break of 5 minutes or more.',state.smartResume!==false)}
    ${prefToggle('mediaPriority','Prioritise headset controls','Reserve Windows media keys for Pagewave while it’s open.',state.mediaPriority)}
    <p id="toolsNotice" role="status"></p>
    ${prefToggle('queuePref','Play the next GraphicAudio part or queued book automatically','',state.autoNext)}
    <h4>Sleep timer</h4>
    ${prefToggle('fadePref','Fade out over the last 10 seconds','',state.fadeSleep)}
    ${prefToggle('bedPref','Bookmark where I started the timer','',state.bedBookmark)}
    </div><div class="actions"><button type="button" class="primary" data-do="close">Done</button></div>`);
  prepareSliders();
  wirePlayerOptions();
  $('defaultSpeed').onchange=e=>{
    state.defaultRate=e.target.valueAsNumber;
    if(!current())setSpeed(state.defaultRate);
    saved();
  };
  $('extendedPref').onchange=e=>{
    $('extendedSpeed').checked=e.target.checked;
    $('extendedSpeed').dispatchEvent(new Event('change'));
  };
  for(const [id,key] of Object.entries({chapterPref:'chapterTime',smartResume:'smartResume',queuePref:'autoNext',fadePref:'fadeSleep',bedPref:'bedBookmark'})){
    $(id).onchange=e=>{
      state[key]=e.target.checked;
      if(key==='chapterTime'&&current())showTimeline(current());
      saved();
    };
  }
  $('mediaPriority').onchange=async e=>{
    const box=e.target;
    box.disabled=true;
    $('toolsNotice').textContent='';
    await setMediaPriority(box.checked);
    box.checked=state.mediaPriority;
    box.disabled=false;
    saved();
  };
}
function casePreferences(){
  const c=state.bookcase||newBookcase();
  modal('My bookcase',`<div class="prefs">
    <label class="woodPref">Wood<select name="finish">
      <option value="walnut">Walnut</option><option value="oak">Honey oak</option>
      <option value="ebony">Ebony</option><option value="birch">Birch</option>
    </select></label>
    ${prefSlider('caseSizePref','Display size',c.scale,65,140,5,'%')}
    ${prefToggle('caseLitPref','Warm lights','',c.lit)}
    ${prefToggle('caseHomePref','Open my bookcase at startup','',c.home)}
    ${prefToggle('stackPref','Group by series in All books','The current volume stays on top of each stack.',state.stackSeries)}
    </div>`,'Save',data=>{
      state.bookcase={...c,wood:data.get('finish'),scale:$('caseSizePref').valueAsNumber,
        lit:$('caseLitPref').checked,home:$('caseHomePref').checked};
      state.stackSeries=$('stackPref').checked;
    });
  dialog.querySelector('[name=finish]').value=c.wood;
  prepareSliders();
}

const preferenceGroups=[
  ['Personalisation','paint',['profiles','navigation','customise','sidebar','homePrefs','appearance','casePrefs']],
  ['Listening','phones',['playbackPrefs','studio','ambience','tracking']],
  ['Library & files','library',['folders','libraryTools','storage','downloads']],
  ['Connections','cloud',['serverDashboard','connections','wizHealth','sharePanel']],
  ['Pagewave','settings',['updates','help']]
];
const settingsKeywords={customise:'theme dark mode true black fonts colours',appearance:'read text pages margins font',sidebar:'navigation shortcuts pin hide',homePrefs:'dashboard widgets greeting startup name',casePrefs:'decorations shelf wood',playbackPrefs:'skip rewind volume timer controls chapters speed smart resume headset waveform',tracking:'reset annual goals pause statistics',libraryTools:'relink restore backup moved',connections:'google drive audiobookshelf jellyfin server dashboard pi companion wizarrd',sharePanel:'fire tv android sharing sync',studio:'equaliser equalizer normalisation voice enhancement',ambience:'soundscapes background rain waves fire'};
settingsKeywords.storage='disk usage capacity space available free size network drive files downloads audiobookshelf jellyfin google';
const prefEntries=Array.from(settingsPanel.querySelectorAll('[data-do]'));
let prefSection=0;
function filterSettings(group=prefSection){
  prefSection=group;
  const query=$('findSettings').value.toLowerCase().trim();
  for(const [i,btn] of Array.from($('prefSections').children).entries())btn.setAttribute('aria-pressed',String(i===group&&!query));
  let found=0;
  for(const entry of prefEntries){
    const action=entry.dataset.do;
    const text=(entry.textContent+' '+(settingsKeywords[action]||'')).toLowerCase();
    entry.hidden=!allowedAction(action)||(query?!query.split(/\s+/).every(word=>text.includes(word)):!preferenceGroups[group][2].includes(action));
    if(!entry.hidden)found++;
  }
  for(const section of settingsPanel.querySelectorAll('.settingsGrid section'))section.hidden=!section.querySelector('button:not([hidden])');
  $('noPreferences').hidden=found>0;
}
function setupPreferences(){
  const sections=settingsPanel.querySelector('.settingsGrid');
  const groups=preferenceGroups.map(([label,symbol,actions],index)=>{
    const section=document.createElement('section');
    section.innerHTML='<h3>'+label+'</h3>';
    section.append(...actions.map(action=>prefEntries.find(el=>el.dataset.do===action)));
    const btn=document.createElement('button');
    btn.innerHTML=icon(symbol)+label;
    btn.onclick=()=>{$('findSettings').value='';filterSettings(index);sections.scrollTop=0;};
    $('prefSections').append(btn);
    return section;
  });
  sections.replaceChildren(...groups);
  sections.insertAdjacentHTML('beforeend','<p id="noPreferences" hidden>No matching settings. Try another keyword.</p>');
  $('findSettings').oninput=()=>{filterSettings();sections.scrollTop=0;};
  $('findSettings').onkeydown=e=>{
    if(e.key==='Enter')sections.querySelector('button:not([hidden])')?.click();
  };
}
setupPreferences();

function commandList(query){
  const match=text=>query.toLowerCase().trim().split(/\s+/).every(word=>text.toLowerCase().includes(word));
  const actions=[];
  function add(label,detail,symbol,run,keywords='',key=detail+':'+label){
    if(match([label,detail,keywords].join(' ')))actions.push({label,detail,symbol,run,key});
  }
  const visit=fn=>()=>{
    if(reading)leaveReader();
    setExpanded(false);
    fn();
  };
  if(current()){
    add(audio.paused?'Resume listening':'Pause listening',current().title,audio.paused?'play':'pause',()=>playerAction('toggle'),'','playback');
    for(const [menu,commands] of playerCommands())for(const [key,name,symbol,run] of commands)add(name,menu,symbol,run,'','tool:'+key);
  }
  for(const [id,[label,symbol]] of sidebarItems()){
    if(['label','listening','collectionGroup','manageGroup','activity','downloads','history','shelfGroup','queue','scan','mystery','settings'].includes(id))continue;
    add(label,'Go to',symbol,visit(()=>id==='desk'?openDesk():navigate(id.replace(/^shelf-/,''))),id==='all'?'my library':'','nav:'+id);
  }
  add('Settings','Pagewave','settings',()=>showSettings());
  if(ownerActive()){
    add('Add books','Library','plus',visit(()=>$('add').click()),'import folder files');
    add('Scan for books','Library','updates',visit(()=>$('scan').click()),'update folders');
  }
  for(const [key,name] of Object.entries({overview:'Reading journey',patterns:'Listening patterns',records:'Listening records',series:'Series statistics',timeline:'Reading timeline',universe:'Reading universe',devices:'Shared statistics'})){
    add(name,'Statistics','calendar',visit(()=>{navigate('stats');ReadingJourney.go(key);}),key==='devices'?'devices sync companion':key==='patterns'?'heatmap genre ratings clock':'');
  }
  for(const [key,name] of Object.entries({map:'Series Universe',dna:'Book DNA',editions:'Compare editions',calendar:'Release calendar',doctor:'Library Doctor',sets:'Smart collections'})){
    add(name,'My Library · Explore','library',visit(()=>Explore.open(key)));
  }
  add('Mystery pick','Library','shuffle',visit(()=>$('mystery').click()),'random');
  add('Listening plans','Reading desk','calendar',()=>openDesk({tab:'plans'}),'finish by planner goals');
  if(!current())add('Play queue','Listening','queue',()=>$('queueButton').click(),'','tool:queue');
  for(const el of prefEntries){
    if(!allowedAction(el.dataset.do))continue;
    const name=el.querySelector('span').firstChild.textContent;
    add(name,'Settings',el.dataset.icon,visit(()=>{showSettings();el.click();}),el.textContent+' '+(settingsKeywords[el.dataset.do]||''),'settings:'+el.dataset.do);
  }
  if(!query.trim())return actions;
  const books=[];
  for(const b of state.books){
    if(!match([b.title,b.author,b.narrator,b.series].join(' ')))continue;
    books.push({label:b.title,detail:[b.author,b.narrator,b.series].filter(Boolean).join(' · ')||'Book',symbol:'library',run:visit(()=>details(b))});
    if(books.length===40)break;
  }
  const marks=Desk.search(state.books,query,'','').slice(0,12).map(({b,m})=>({
    label:m.note||m.excerpt||m.chapter||'Bookmark',detail:b.title+' · '+clock(m.at),symbol:'bookmark',
    run:()=>openDesk({tab:'marks',id:b.id,q:query,kind:'',limit:40})
  }));
  return [...actions,...books,...marks];
}
function commandPalette(){
  if(mini||dialog.open||$('commands').open||$('listenerPanel').open)return;
  if(settingsPanel.open)settingsPanel.close();
  const panel=$('commands'),find=$('commandQuery'),list=$('commandResults');
  let rows,active;
  const pin=$('palettePin');
  function updatePin(){
    const key=rows[active]?.key;
    pin.hidden=!key;
    if(!key)return;
    const on=state.sidebar?.pins?.includes(key);
    pin.innerHTML=icon('pin')+(on?'Unpin from sidebar':'Pin to sidebar');
    pin.setAttribute('aria-label',(on?'Unpin ':'Pin ')+rows[active].label);
  }
  pin.onclick=()=>{
    const key=rows[active]?.key;
    if(!key)return;
    const layout=Sidebar.layout(state.sidebar,state.shelves);
    if(layout.pins.includes(key))layout.pins=layout.pins.filter(k=>k!==key);
    else layout.pins.push(key);
    state.sidebar=layout;
    saved();showSidePins();updatePin();find.focus();
  };
  function select(index){
    if(!rows.length)return;
    active=(index+rows.length)%rows.length;
    updatePin();
    for(const [i,btn] of Array.from(list.children).entries())btn.setAttribute('aria-selected',String(active===i));
    find.setAttribute('aria-activedescendant','command-'+active);
    list.children[active].scrollIntoView({block:'nearest'});
  }
  function draw(){
    rows=commandList(find.value);active=0;
    list.innerHTML=rows.map(({label,detail,symbol},i)=>'<button tabindex="-1" role="option" id="command-'+i+'" data-index="'+i+'">'+icon(symbol)+
      '<span>'+esc(label)+'</span><small>'+esc(detail)+'</small></button>').join('');
    $('commandEmpty').hidden=!!rows.length;
    find.removeAttribute('aria-activedescendant');updatePin();select(0);
  }
  function run(index){
    const choice=rows[index];
    if(choice){panel.close();choice.run();}
  }
  find.oninput=draw;
  find.onkeydown=e=>{
    if(e.isComposing)return;
    if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();select(active+(e.key==='ArrowUp'?-1:1));}
    if(e.key==='Enter'){e.preventDefault();run(active);}
  };
  list.onclick=e=>{const btn=e.target.closest('[data-index]');if(btn)run(+btn.dataset.index);};
  list.oncontextmenu=e=>{
    const btn=e.target.closest('[data-index]');
    if(btn&&rows[+btn.dataset.index]?.key){e.preventDefault();select(+btn.dataset.index);pin.focus();}
  };
  find.value='';panel.showModal();find.focus();draw();
}
$('commands').onkeydown=e=>e.stopPropagation();
$('commandTrigger').onclick=commandPalette;
$('commandClose').onclick=()=>$('commands').close();
document.addEventListener('keydown',e=>{
  if(e.ctrlKey&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='k'){
    e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)commandPalette();
  }
},true);

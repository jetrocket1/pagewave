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
  settingsPanel.showModal();
  if(previous)settingsPanel.querySelector('[data-do="'+previous+'"]')?.focus();
  else settingsPanel.scrollTop=0;
}
$('settings').onclick=()=>showSettings();
$('dismissSettings').onclick=()=>settingsPanel.close();
settingsPanel.onclick=e=>{if(e.target===settingsPanel)settingsPanel.close();};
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
    ${prefToggle('queuePref','Play the next queued book automatically','',state.autoNext)}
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

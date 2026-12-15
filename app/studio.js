'use strict';

// The studio only processes narration. Soundscapes have a separate mixer.
const studioBands=[100,300,1000,3000,8000];
const studioPresets={Flat:[0,0,0,0,0],Warm:[3,2,0,-1,-2],Clarity:[-3,-2,1,3,1],Soft:[0,1,0,-2,-4]};
let studioContext,studioChain,studioFailure;
function narratorKey(b){
  const name=b?.narrator?.trim().toLowerCase().replace(/\s+/g,' ');
  return name?'voice:'+name:'';
}
function studioSettings(b){
  const key=narratorKey(b),custom=key&&state.narrators?.[key];
  const raw=custom||state.studio||{};
  return {enabled:!!raw.enabled,voice:!!raw.voice,level:!!raw.level,
    gains:studioBands.map((_,i)=>Math.max(-6,Math.min(6,Number(raw.gains?.[i])||0)))};
}
function studioVolume(){
  const volume=state.volume*fadeLevel;
  if(studioChain){
    studioChain.output.gain.setTargetAtTime(volume,studioContext.currentTime,.012);
  }else audio.volume=volume;
}
function releaseStudio(){
  const chain=studioChain;
  if(!chain)return;
  studioChain=null;
  clearInterval(chain.timer);
  for(const node of chain.nodes)node.disconnect();
  host.postMessage('studio:'+JSON.stringify({id:chain.id}));
}
function configureStudio(b){
  const profile=studioSettings(b);
  const enabled=profile.enabled&&(!studioFailure||studioFailure!==activeTrack?.track.src);
  $('studioButton').setAttribute('aria-pressed',!!enabled);
  if(!studioChain)return;
  const now=studioContext.currentTime,chain=studioChain;
  const adjust=(param,value)=>param.setTargetAtTime(value,now,.035);
  chain.filters.forEach((node,i)=>adjust(node.gain,enabled?profile.gains[i]:0));
  adjust(chain.presence.gain,enabled&&profile.voice?3.8:0);
  adjust(chain.low.gain,enabled&&profile.voice?-4:0);
  chain.normalise=enabled&&profile.level;
  if(!chain.normalise)adjust(chain.trim.gain,1);
  adjust(chain.compressor.threshold,chain.normalise?-21:enabled?-4:0);
  adjust(chain.compressor.ratio,chain.normalise?3:enabled?12:1);
}
function studioSource(source,b,src){
  const profile=studioSettings(b);
  if(!profile.enabled||src===studioFailure)return src;
  try{
    const ctx=studioContext??=new AudioContext();
    const filter=(type,freq)=>{
      const node=ctx.createBiquadFilter();
      node.type=type;node.frequency.value=freq;node.Q.value=.9;return node;
    };
    const filters=studioBands.map((hz,i)=>filter(i===0?'lowshelf':i===4?'highshelf':'peaking',hz));
    const low=filter('lowshelf',180),presence=filter('peaking',2500);
    const meter=ctx.createAnalyser(),trim=ctx.createGain(),compressor=ctx.createDynamicsCompressor(),output=ctx.createGain();
    meter.fftSize=4096;
    compressor.attack.value=.006;compressor.release.value=.28;compressor.knee.value=4;
    output.gain.value=state.volume*fadeLevel;
    const id=uid(),samples=new Float32Array(meter.fftSize);
    const nodes=[ctx.createMediaElementSource(source),...filters,low,presence,meter,trim,compressor,output];
    const chain=studioChain={id,nodes,filters,low,presence,meter,trim,compressor,output};
    nodes.reduce((left,right)=>left.connect(right)).connect(ctx.destination);
    chain.timer=setInterval(()=>{
      if(!chain.normalise||source.paused||ctx.state!=='running')return;
      meter.getFloatTimeDomainData(samples);
      let sum=0;
      for(const value of samples)sum+=value*value;
      const rms=Math.sqrt(sum/samples.length);
      // Hold gain in pauses. Smooth a bounded speech-level correction before
      // compression, with a faster response to unexpectedly loud passages.
      if(rms<.005)return;
      const target=Math.max(.32,Math.min(2.5,.09/rms));
      trim.gain.setTargetAtTime(target,ctx.currentTime,target<trim.gain.value ? .2 : 1.4);
    },100);
    source.volume=1;
    configureStudio(b);
    source.crossOrigin='anonymous';
    host.postMessage('studio:'+JSON.stringify({id,src}));
    return mediaRoot+'studio/'+id;
  }catch{
    studioFailure=src;
    releaseStudio();
    toast('Narrator Studio is unavailable. Playing the original audio.');
    return src;
  }
}
function studioApply(b){
  studioFailure=null;
  if(b===current()&&activeTrack&&!studioChain&&studioSettings(b).enabled){
    const playing=!audio.paused;
    remember();activeTrack=null;
    start(b,b.pos,playing,true);
  }
  configureStudio(current());
  saved();
}
function narratorStudio(){
  const b=current(),key=narratorKey(b);
  let own=!!(key&&state.narrators?.[key]),profile=studioSettings(b);
  modal('Narrator Studio',`<div class="studioPanel prefs">
    <div class="studioHead"><span>${esc(b?.narrator||'All narrators')}</span>
    <label><input type="checkbox" id="studioOn"> Enable</label></div>
    <div class="studioPresets">${Object.keys(studioPresets).map(name=>'<button type="button">'+name+'</button>').join('')}</div>
    <div class="eqBands">${studioBands.map((hz,i)=>'<label><output>0 dB</output><input type="range" min="-6" max="6" step="1" aria-label="'+hz+' Hz" data-band="'+i+'"><span>'+(hz<1000?hz+' Hz':hz/1000+' kHz')+'</span></label>').join('')}</div>
    ${prefToggle('studioVoice','Voice enhancement','Lift consonants and reduce low rumble.',profile.voice)}
    ${prefToggle('studioLevel','Volume normalisation','Even out quiet speech and loud passages.',profile.level)}
    ${key?prefToggle('studioOwn','Remember for this narrator','Use a separate profile for this narrator credit.',own):'<small>These settings apply to all books without a narrator profile.</small>'}
    <small id="studioStatus" role="status"></small>
    </div><div class="actions"><button type="button" class="secondary" id="studioReset">Reset</button><button type="button" data-do="close" class="primary">Done</button></div>`);
  const inputs=Array.from(dialog.querySelectorAll('[data-band]'));
  const presets=Array.from(dialog.querySelectorAll('.studioPresets button'));
  function paint(){
    $('studioOn').checked=profile.enabled;
    $('studioVoice').checked=profile.voice;$('studioLevel').checked=profile.level;
    inputs.forEach((el,i)=>{
      const v=profile.gains[i];el.value=v;fill(el);
      el.previousElementSibling.textContent=(v>0?'+':'')+v+' dB';
      el.setAttribute('aria-valuetext',v+' dB');
    });
    presets.forEach(btn=>btn.setAttribute('aria-pressed',studioPresets[btn.textContent].every((v,i)=>v===profile.gains[i])));
    $('studioStatus').textContent=own?'Saved for '+b.narrator:'Editing the default listening profile.';
  }
  function save(enable=true){
    if(enable)profile.enabled=true;
    const copy={...profile,gains:profile.gains.slice()};
    if(own)(state.narrators??={})[key]=copy;
    else state.studio=copy;
    paint();studioApply(b);
  }
  $('studioOn').onchange=e=>{profile.enabled=e.target.checked;save(false);};
  $('studioVoice').onchange=e=>{profile.voice=e.target.checked;save();};
  $('studioLevel').onchange=e=>{profile.level=e.target.checked;save();};
  inputs.forEach((el,i)=>el.oninput=()=>{profile.gains[i]=el.valueAsNumber;save();});
  presets.forEach(btn=>btn.onclick=()=>{profile.gains=studioPresets[btn.textContent].slice();save();});
  if(key)$('studioOwn').onchange=e=>{
    own=e.target.checked;
    if(!own){delete state.narrators[key];profile=studioSettings(b);}
    save(false);
  };
  $('studioReset').onclick=()=>{profile={enabled:false,voice:false,level:false,gains:studioPresets.Flat.slice()};save(false);};
  paint();
}

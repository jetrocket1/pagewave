'use strict';
// Stereo textures are synthesised locally. Leave media elements on their native audio
// path so local files and authenticated streams keep the same playback behaviour.
const scenes={rain:'Window rain',surf:'Night tide',fire:'Hearth'};
let soundContext,sceneGain,sceneSource,sceneName,quietTimer;
function makeScene(ctx,name){
  const hz=24000,period=hz*24,overlap=hz/2,length=period+overlap;
  const buffer=ctx.createBuffer(2,period,hz);
  for(let channel=0;channel<2;channel++){
    const wave=new Float32Array(length);
    let low=0,mid=0,deep=0;
    for(let i=0;i<length;i++){
      const white=Math.random()*2-1,t=i/hz;
      low+=.045*(white-low);mid+=.36*(white-mid);deep+=.012*(white-deep);
      if(name==='surf'){
        const swell=.5-.29*Math.cos(t*Math.PI/4+channel*.24)-.16*Math.cos(t*Math.PI/3);
        wave[i]=low*.54+deep*.6+(mid-low)*swell*swell*.55;
      }else if(name==='fire')wave[i]=deep*.95+low*.24+mid*.018;
      else wave[i]=(.07*white+.24*mid+.38*low)*(.84+.13*Math.sin(t*Math.PI/6));
    }
    // Short, irregular taps against glass or a burst of embers.
    if(name!=='surf'){
      const fire=name==='fire';
      for(let n=0;n<(fire?112:440);n++){
        const offset=Math.floor(Math.random()*length),size=(fire?95:240)+Math.random()*650;
        const amp=fire ? .13+.45*Math.random()**3 : .035+.10*Math.random();
        const freq=(fire?350:730)+Math.random()*1800;
        for(let j=0;j<size;j++){
          const click=fire?Math.random()*2-1:Math.sin(2*Math.PI*freq*j/hz);
          wave[(offset+j)%length]+=click*amp*Math.exp(-j*6/size);
        }
      }
    }
    // Blend the tail into the first half-second at equal power for a seamless loop.
    for(let i=0;i<overlap;i++){
      const angle=i*Math.PI/(2*overlap);
      wave[i]=wave[i]*Math.sin(angle)+wave[period+i]*Math.cos(angle);
    }
    buffer.getChannelData(channel).set(wave.subarray(0,period));
  }
  return buffer;
}
function mixScene(){
  const enabled=!!scenes[state.scene];
  $('soundscapes').hidden=state.playerOptions?.sounds===false&&!enabled;
  $('soundscapes').setAttribute('aria-pressed',enabled);
  $('soundscapes').title=enabled?'Soundscapes · '+scenes[state.scene]:'Soundscapes';
  if(!enabled&&!soundContext)return;
  if(enabled&&!soundContext){
    soundContext=new AudioContext();
    sceneGain=soundContext.createGain();
    sceneGain.gain.value=0;sceneGain.connect(soundContext.destination);
  }
  const ctx=soundContext;
  if(sceneName!==state.scene){
    if(sceneSource){sceneSource.stop();sceneSource.disconnect();sceneSource=null;}
    sceneName=state.scene;
    if(enabled){
      sceneSource=ctx.createBufferSource();
      sceneSource.buffer=makeScene(ctx,sceneName);
      sceneSource.loop=true;sceneSource.connect(sceneGain);sceneSource.start();
    }
  }
  const audible=enabled&&!audio.paused&&!audio.ended&&!audio.error&&audio.readyState>=3&&state.volume>0;
  clearTimeout(quietTimer);
  if(audible&&ctx.state==='suspended')ctx.resume();
  sceneGain.gain.setTargetAtTime(audible?state.soundLevel*state.volume*fadeLevel:0,ctx.currentTime,.045);
  if(!audible)quietTimer=setTimeout(()=>ctx.suspend(),350);
}
function sceneDialog(){
  const art={
    rain:'M8 26a7 7 0 0 1 2-13 10 10 0 0 1 19-2 8 8 0 1 1 3 15M14 23l-4 9M23 22l-6 14M30 25l-4 9',
    surf:'M4 25q5-5 10 0t10 0t10 0t10 0M4 32q5-5 10 0t10 0t10 0t10 0M15 17a11 11 0 0 0 17-9 12 12 0 0 1-17 9z',
    fire:'M22 37C5 35 8 21 15 15q0 7 4 6C23 17 26 11 21 3q20 12 12 27q-2 5-7 6q5-8-3-12q-9 10-1 13Z'
  };
  modal('Soundscapes','<div id="scenePanel"><p>Layer a little background sound beneath your book.</p><div class="sceneChoices">'+
    Object.entries(scenes).map(([key,label])=>'<button type="button" data-scene="'+key+'"><svg viewBox="0 0 48 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+art[key]+'"/></svg>'+label+'</button>').join('')+
    '</div><label for="sceneVolume">Background volume <output id="scenePercent"></output></label>'+
    '<input id="sceneVolume" type="range" min="0" max="100" value="'+Math.round(state.soundLevel*100)+'">'+
    '<small>Starts and pauses with your audiobook.</small><div class="actions"><button type="button" id="sceneOff" data-scene="off">Turn off</button>'+
    '<button type="button" data-do="close" class="primary">Done</button></div></div>');
  const refresh=()=>{
    dialog.querySelectorAll('[data-scene]').forEach(el=>el.setAttribute('aria-pressed',state.scene===el.dataset.scene));
    $('sceneOff').disabled=state.scene==='off';
    $('scenePercent').textContent=$('sceneVolume').value+'%';
    fill($('sceneVolume'));
  };
  $('scenePanel').onclick=e=>{
    const name=e.target.closest('[data-scene]')?.dataset.scene;
    if(!name)return;
    state.scene=name;
    mixScene();refresh();saved();
  };
  $('sceneVolume').oninput=e=>{state.soundLevel=e.target.value/100;mixScene();refresh();};
  $('sceneVolume').onchange=saved;
  refresh();
}

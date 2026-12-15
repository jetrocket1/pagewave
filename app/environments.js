'use strict';
// Paint a stable landscape once, then animate only light, water and weather.
// The same renderer provides small previews without starting any timers.
function landscape(canvas,kind){
  if(Object.hasOwn(storyScenes,kind))return storyLandscape(canvas,kind);
  const w=1280,h=720,ctx=canvas.getContext('2d',{alpha:false});
  ctx.resetTransform();
  const still=document.createElement('canvas');
  still.width=canvas.width;still.height=canvas.height;
  let g=still.getContext('2d');
  g.scale(still.width/w,still.height/h);
  let seed=173;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
  const dots=range(340,()=>[random()*w,random()*h,random(),random()]);
  function wash(y,end,...colors){
    const grad=g.createLinearGradient(0,y,0,end);
    colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
    g.fillStyle=grad;g.fillRect(0,y,w,end-y);
  }
  function point(x,y,r,color){
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill();
  }
  function glow(x,y,r,color){
    const grad=g.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,color);grad.addColorStop(1,'transparent');
    g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2);
  }
  function pine(x,y,size,color){
    g.fillStyle=color;
    g.fillRect(x-size*.012,y-size,size*.024,size);
    for(let k=1;k<13;k++){
      const level=y-size+size*k/14,r=size*(k+2)*.015*(k%2?1:.87);
      g.beginPath();g.moveTo(x,level-size*.13);
      for(let i=-4;i<=4;i++)g.lineTo(x+i*r*.25,level+size*(random()*.06+.048*Math.abs(i)/4));
      g.fill();
    }
  }
  function ridge(y,amp,color,trees=0){
    const phase=random()*8,heights=[];
    let drift=0;
    g.beginPath();g.moveTo(0,h);
    for(let x=0;x<=w;x+=2){
      drift=drift*.94+random()*5-2.5;
      const level=y+amp*(.46*Math.sin(x/119+phase)+.28*Math.sin(x/59-phase)+.14*Math.cos(x/29+phase))+drift;
      heights.push(level);g.lineTo(x,level);
    }
    g.lineTo(w,h);g.fillStyle=color;g.fill();
    if(y===360){
      // Faceted light down the slopes facing the moon or the setting sun.
      g.save();g.clip();
      for(let i=0;i<heights.length-3;i+=3){
        const height=heights[i],slope=heights[i+3]-height;
        if(height>366||(fire?slope>=0:slope<=0))continue;
        g.fillStyle=fire?'#ffb67426':'#bbdeff50';
        g.beginPath();g.moveTo(i*2,height-3);
        g.lineTo(i*2+8,height+slope-3);
        g.lineTo(i*2+(fire?-1:1)*(370-height)*.34,Math.min(389,height+12+Math.abs(slope)*4));
        g.fill();
      }
      g.restore();
    }
    if(trees)for(let i=0;i<w;i+=6)pine(i,heights[i/2]+6,trees*(.25+random()),color);
  }
  const rain=kind==='rain',fire=kind==='fire';
  if(rain){
    wash(0,h,'#101329','#5a6291','#ff987a','#442e54','#11182f');
    glow(335,320,390,'#ffa25a');
    for(let j=0;j<4;j++){
      for(let x=-10;x<w;){
        const width=24+random()*65,top=220+j*73+random()*170;
        g.fillStyle=['#535276','#343a5b','#232d4b','#0d1832'][j];
        g.fillRect(x,top,width,h-top);
        g.fillRect(x+width*.38,top-18,width*.24,20);
        if(random()>.78)g.fillRect(x+width*.5,top-85,2,90);
        for(let a=x+5;a<x+width-6;a+=10)for(let y=top+9;y<h;y+=15){
          if(random()<.64)continue;
          g.fillStyle=random()<.78?'#ffd39a99':'#9acfff88';
          g.fillRect(a,y,5,7);
        }
        x+=width-1;
      }
    }
    for(const [x,y,r] of dots.slice(0,95))glow(x,470+y*.37,6+r*33,r>.4?'#ffc384ba':'#9cdfff99');
  }else{
    wash(0,490,...(fire?['#241930','#a04344','#ffb15c','#ffe5aa']:['#070e32','#22285d','#4065a0','#90e7df']));
    for(const [x,y,r] of dots)point(x,y,r*1.3,'#f6f3ffbb');
    const x=fire?360:935,y=fire?295:123;
    glow(x,y,fire?240:111,fire?'#ffb842':'#e3ecff66');
    point(x,y,fire?61:26,fire?'#ffefbd':'#fffbe3');
    ridge(360,115,fire?'#883941':'#374670');
    ridge(409,110,fire?'#532338':'#1a2851',19);
    ridge(455,66,fire?'#331932':'#0e1934',27);
    if(!fire){
      wash(485,h,'#517b98','#1c4361','#0c1934');
      for(const [x,y,r] of dots){
        g.fillStyle='#9dedff26';
        g.fillRect(x,486+y*.32,3+r*34,1+r);
      }
    }
    ridge(fire?535:676,55,fire?'#190f23':'#080f20',fire?74:0);
    for(let j=0;j<34;j++){
      const side=random()*245;
      pine(j%2?side:w-side,h+45,(282-side)*(1+random()),'#090e1b');
    }
    if(fire){
      glow(638,590,340,'#e244196b');
      for(let i=0;i<12;i++){
        g.save();g.translate(630+random()*100-50,603+random()*25);g.rotate(random()-.5);
        g.fillStyle=i%3?'#281115':'#93361c';g.fillRect(-90,-10,180,20);g.restore();
      }
    }
  }
  if(rain&&canvas.width>400){
    ctx.filter='blur(3px)';ctx.drawImage(still,0,0);ctx.filter='none';
    g.drawImage(canvas,0,0,w,h);
  }
  g=ctx;
  g.scale(canvas.width/w,canvas.height/h);
  return t=>{
    g.drawImage(still,0,0,w,h);
    if(rain){
      g.lineCap='round';
      for(const [x,y,r,v] of dots){
        const z=(y+t*(75+v*266))%(h+60)-20;
        g.strokeStyle='rgba(200,227,255,'+(.08+r*.25)+')';g.lineWidth=.5+r;
        g.beginPath();g.moveTo(x-z*.08+33,z);g.lineTo(x-z*.08+33-v*2,z+5+v*22);g.stroke();
        const down=(y+t*(v>.8?18:0))%h;
        point(x,down,r*3.8,'#14173299');point(x-r,down+r,r*1.8,'#ebfaff9c');
      }
    }else if(fire){
      g.globalCompositeOperation='lighter';
      glow(640,565,210+13*Math.sin(t*5),'#f2520d99');
      for(let j=0;j<27;j++){
        const x=579+j*4.6,y=604+11*Math.cos(j),lift=(2+Math.sin(j*8+t*4))*(65-Math.abs(j-13)*3.7);
        const bend=28*Math.cos(t*3+j*.65);
        g.fillStyle=j%3?'#f64e0526':'#ed9b1c66';
        g.beginPath();g.moveTo(x-15,y);g.bezierCurveTo(x-34,y-lift*.45,x+12,y-lift*.55,x+bend,y-lift);
        g.bezierCurveTo(x+bend,y-lift*.6,x+38,y-lift*.3,x+14,y);g.fill();
      }
      for(const [x,y,r,v] of dots.slice(0,96)){
        const life=(y/720+t*(.12+v*.2))%1;
        g.globalAlpha=1-life;
        point(548+x*.14+Math.sin(t*2+x)*life*78,603-380*life,2*r,'#ffb356');
      }
    }else{
      g.globalCompositeOperation='screen';
      for(let k=0;k<2;k++){
        const curtain=g.createLinearGradient(0,0,0,208);
        curtain.addColorStop(0,'transparent');curtain.addColorStop(.82,k?'#846bdb61':'#21eba8a3');curtain.addColorStop(1,'transparent');
        g.fillStyle=curtain;
        for(let x=0;x<w+45;x+=3){
          const fold=Math.sin(x/118+t*.21+k*3)+.4*Math.sin(x/64-t*.26);
          const base=174+fold*59+26*Math.cos(x/225-t*.33);
          g.globalAlpha=.62+.18*Math.cos(x/23+t*.18)+.09*Math.sin(x*2);
          g.save();g.translate(x,base-183);g.transform(1,0,-.19,1,0,0);g.fillRect(0,0,3.2,208);g.restore();
        }
      }
      for(const [x,y,r,v] of dots){
        g.globalAlpha=.4+.34*Math.sin(t*1.5+x);
        if(y<263)point(x,y,r*1.45,'#e5fdff');
        if(x>195&&x<1080){
          g.fillStyle=x>870&&x<997?'#fff3c588':'#4ddfb565';
          g.fillRect(x+Math.sin(t*v+x)*14,487+y*.2,r*35,1+r*.9);
        }
      }
    }
    g.globalAlpha=1;g.globalCompositeOperation='source-over';
  };
}

const environments={cover:'Cover colours',aurora:'Northern lights',rain:'Rainy skyline',fire:'Ember woods',...storyScenes};
const worldTones={
  original:['Original','saturate(1)'],gold:['Golden hour','sepia(.46) saturate(1.45)'],
  dusk:['Dusk','hue-rotate(-26deg) saturate(.86)'],vivid:['Vivid','saturate(1.5) contrast(1.05)'],
  ink:['Silver screen','grayscale(1) contrast(1.12)']
};
function worldPrefs(book=current()){
  const p=book?.environmentPrefs||(book?.series&&state.seriesWorlds?.find(s=>s.name===book.series)?.prefs)||state;
  return {
    kind:Object.hasOwn(environments,p.environment)?p.environment:'cover',
    tone:Object.hasOwn(worldTones,p.worldTone)?p.worldTone:'original',
    dim:Number.isFinite(p.worldDim)?Math.max(0,Math.min(75,p.worldDim)):15,
    speed:[.5,1,1.5,2].includes(p.worldSpeed)?p.worldSpeed:1,
    still:!!p.stillWorld
  };
}
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
let world,focusTimer;
function stopWorld(){
  if(world)cancelAnimationFrame(world.frame);
  world=null;
  $('worldCanvas').hidden=true;
}
function animateWorld(){
  if(!world)return;
  cancelAnimationFrame(world.frame);
  world.frame=0;
  if(document.hidden||motionPreference.matches||world.still||audio.paused)return;
  let previous=performance.now();
  const tick=now=>{
    if(now-previous>=50){
      world.time+=world.speed*Math.min(100,now-previous)/1000;
      previous=now;
      world.render(world.time);
    }
    world.frame=requestAnimationFrame(tick);
  };
  world.frame=requestAnimationFrame(tick);
}
function showWorld(){
  const cinema=document.body.classList.contains('cinema');
  const canvas=$('worldCanvas'),{kind,dim,tone,speed,still}=worldPrefs();
  document.body.classList.toggle('stillWorld',still);
  $('worldButton').title='Listening environments · '+environments[kind];
  $('worldShade').hidden=!cinema;
  if(!cinema||kind==='cover')stopWorld();
  else if(kind!==world?.kind){
    stopWorld();
    world={kind,render:landscape(canvas,kind),time:0};
    world.render(0);canvas.hidden=false;
  }
  if(world)Object.assign(world,{speed,still});
  canvas.style.filter=worldTones[tone][1];
  $('playerShade').style.filter=cinema&&kind==='cover'?worldTones[tone][1]:'';
  $('playerShade').style.setProperty('--coverDuration',32/speed+'s');
  $('worldShade').style.setProperty('--dimming',dim/100);
  animateWorld();
}
function updateFocus(b){
  if(!document.body.classList.contains('focusListening'))return;
  $('focusTitle').textContent=b.title;
  $('focusChapter').textContent=$('playingChapter').textContent;
  $('focusTime').textContent=clock(b.pos)+' / '+clock(b.duration);
  $('focusMeter').value=b.pos/Math.max(1,b.duration);
  const line=$('captionLine');
  if($('focusWords').textContent!==line.textContent)$('focusWords').replaceChildren(...Array.from(line.childNodes,n=>n.cloneNode(true)));
}
function hideControls(){
  focusTimer=null;
  if(!document.body.classList.contains('focusListening')||audio.paused||document.hidden)return;
  if(dialog.open||menu.matches(':popover-open')||$('speedPanel').matches(':popover-open')||
    document.querySelector('#player :focus-visible')||scrubber.matches(':active')){
    focusTimer=setTimeout(hideControls,1500);return;
  }
  document.body.classList.add('quietListening');
}
function revealControls(){
  if(!document.body.classList.contains('focusListening'))return;
  document.body.classList.remove('quietListening');
  clearTimeout(focusTimer);
  if(!audio.paused)focusTimer=setTimeout(hideControls,3500);
}
function focusListening(enabled){
  clearTimeout(focusTimer);
  document.body.classList.remove('quietListening');
  document.body.classList.toggle('focusListening',enabled);
  $('leaveFocus').hidden=!enabled;
  if(enabled){
    updateFocus(current());
    $('player').focus({preventScroll:true});
    revealControls();
  }
}
$('leaveFocus').onclick=()=>{focusListening(false);$('worldButton').focus();};
motionPreference.addEventListener('change',animateWorld);
document.addEventListener('visibilitychange',()=>{animateWorld();revealControls();});
document.addEventListener('pointermove',revealControls);
document.addEventListener('keydown',revealControls,true);
document.addEventListener('focusin',revealControls);
$('worldButton').onclick=()=>{
  const b=current();
  if(!b)return;
  const opts=worldPrefs(b);
  let choice=opts.kind;
  modal('Listening environments','<div class="worldOptions">'+
    '<div class="worldChoices" role="group" aria-label="Choose a background">'+Object.entries(environments).map(([kind,name])=>
      '<button type="button" data-world="'+kind+'">'+(kind==='cover'?'<span class="coverPreview">'+cover(b)+'</span>':'<canvas width="256" height="144" aria-hidden="true"></canvas>')+'<span>'+name+'</span></button>').join('')+'</div>'+
    '<div class="worldSettings"><div class="worldSample" aria-hidden="true"><canvas width="600" height="338"></canvas><span class="coverPreview">'+cover(b)+'</span></div>'+
    '<div class="worldCaption"><strong id="worldName"></strong><button type="button" id="worldReset">Use defaults</button></div>'+
    '<label>Colour<select id="worldTone">'+Object.entries(worldTones).map(([key,[name]])=>'<option value="'+key+'">'+name+'</option>').join('')+'</select></label>'+
    '<label for="dimWorld">Dim background <output id="dimValue"></output></label>'+
    '<input id="dimWorld" type="range" min="0" max="75">'+
    '<label><input type="checkbox" id="moveWorld"><span id="moveLabel">Animate during playback</span></label>'+
    '<label>Motion speed<select id="worldSpeed"><option value="0.5">Half speed</option><option value="1">Normal</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label>'+
    '<label title="Leave unchecked to set your profile default."><input type="checkbox" id="bookWorld">Only for this book</label>'+
    (b.series?'<label><input type="checkbox" id="seriesWorld">Use for this series</label>':'')+
    '</div></div><div class="worldFoot"><small>Focus mode hides the controls. Move the pointer to bring them back.</small>'+
    '<button type="button" class="secondary" id="enterWorld">Full screen</button>'+
    '<button type="button" class="primary" id="enterFocus">Focus mode</button></div>');
  const choices=dialog.querySelectorAll('[data-world]'),sample=dialog.querySelector('.worldSample');
  const canvas=sample.querySelector('canvas'),art=sample.querySelector('.coverPreview');
  const dim=$('dimWorld'),move=$('moveWorld'),tone=$('worldTone'),speed=$('worldSpeed');
  let renderSample,time=0,then=0,frame=0;
  function preview(now){
    frame=0;
    if(!dialog.open||!sample.isConnected||!renderSample||!move.checked||motionPreference.matches||document.hidden)return;
    if(now-then>=65){
      time+=Math.min(110,now-then)*Number(speed.value)/1000;
      then=now;renderSample(time);
    }
    frame=requestAnimationFrame(preview);
  }
  function style(){
    $('dimValue').textContent=dim.value+'%';fill(dim);
    sample.style.filter=worldTones[tone.value][1]+' brightness('+(1-dim.value/100)+')';
    move.disabled=motionPreference.matches;
    $('moveLabel').textContent=move.disabled?'Motion disabled by Windows':'Animate during playback';
    speed.disabled=move.disabled||!move.checked;
    if(!frame&&!speed.disabled&&renderSample)frame=requestAnimationFrame(preview);
  }
  function select(kind){
    choice=kind;time=0;
    choices.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.world===kind)));
    $('worldName').textContent=environments[kind];
    art.hidden=kind!=='cover';canvas.hidden=!art.hidden;
    renderSample=canvas.hidden?null:landscape(canvas,kind);
    if(renderSample)renderSample(0);
    style();
  }
  function apply(prefs){
    dim.value=prefs.dim;tone.value=prefs.tone;speed.value=prefs.speed;move.checked=!prefs.still;
    select(prefs.kind);
  }
  for(const btn of choices){
    const kind=btn.dataset.world;
    if(kind!=='cover')landscape(btn.querySelector('canvas'),kind)(0);
    btn.onclick=()=>select(kind);
  }
  dim.oninput=tone.onchange=move.onchange=speed.onchange=style;
  $('bookWorld').checked=!!b.environmentPrefs;
  if(b.series){
    $('seriesWorld').checked=!b.environmentPrefs&&!!state.seriesWorlds?.some(s=>s.name===b.series);
    $('bookWorld').onchange=()=>{if($('bookWorld').checked)$('seriesWorld').checked=false;};
    $('seriesWorld').onchange=()=>{if($('seriesWorld').checked)$('bookWorld').checked=false;};
  }
  $('worldReset').onclick=()=>{apply(worldPrefs(null));$('bookWorld').checked=false;if($('seriesWorld'))$('seriesWorld').checked=false;};
  apply(opts);
  const enter=async focus=>{
    if(current()!==b){dialog.close();return toast('The playing book changed. Choose its environment again.');}
    const prefs={environment:choice,worldDim:dim.valueAsNumber,worldTone:tone.value,worldSpeed:Number(speed.value),stillWorld:!move.checked};
    if($('bookWorld').checked)b.environmentPrefs=prefs;
    else{
      delete b.environmentPrefs;
      if(b.series)state.seriesWorlds=(state.seriesWorlds||[]).filter(s=>s.name!==b.series);
      if($('seriesWorld')?.checked)state.seriesWorlds.push({name:b.series,prefs});
      else Object.assign(state,prefs);
    }
    dialog.close();saved();
    if(!document.body.classList.contains('cinema'))await setImmersive(true);
    if(document.body.classList.contains('cinema')){
      showWorld();focusListening(focus);
    }
  };
  $('enterWorld').onclick=()=>enter(false);
  $('enterFocus').onclick=()=>enter(true);
};

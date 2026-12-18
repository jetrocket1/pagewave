'use strict';
// Paper, panel, text, secondary text, sidebar, accent and foil.
function palette(paper,controls,ink,muted,pine,green,gold,dark=false){
  return {paper,controls,ink,muted,pine,green,gold,dark};
}
const schemes={
  Adaptive:palette('#141b20','#202b32','#faf6eb','#bcc7ca','#0d1418','#f4c58d','#f4c58d',true),
  'Midnight Luxe':palette('#1b1b20','#28282e','#fff6e8','#c9c3bd','#121216','#ebcda2','#ebcda2',true),
  Obsidian:palette('#000000','#101012','#ffffff','#bbbbbf','#000000','#d8dce5','#f2f3fa',true),
  'Emerald Library':palette('#112722','#1d3831','#f4f1df','#bacac2','#241e19','#e7bc77','#e7bc77',true),
  'Royal Archive':palette('#101a34','#1d2b4a','#faf5e9','#bfcbdb','#0b1123','#ecc16d','#ecc16d',true),
  Cosmic:palette('#201830','#302447','#f7f2ff','#cbc1df','#150f23','#a0cdff','#ccadff',true),
  Parchment:palette('#f5ebd6','#fff8e8','#402b1b','#735940','#402f25','#84451f','#f4cc95'),
  Nordic:palette('#f6f8fa','#ffffff','#233446','#526476','#233344','#355c80','#b0d8ff'),
  Evergreen:palette('#faf8f1','#fffef9','#203730','#63695e','#183f36','#21604b','#f1bf79'),
  Coast:palette('#eef6fa','#fbfdff','#19374e','#506877','#143959','#146497','#9ee1ed'),
  Blush:palette('#fff3f1','#fffbfa','#492839','#795764','#572b41','#a1365a','#ffbfaa'),
  Honey:palette('#fff4dc','#fffbf0','#402b1f','#755b43','#503323','#914811','#ffd481'),
  Midnight:palette('#141e32','#1d2b44','#e5eeff','#b2c1dd','#0d1425','#91c4ff','#ffd18d',true),
  Orchid:palette('#251e32','#32293f','#f6ecff','#cfbfdc','#191326','#d4adff','#f7bde2',true),
  Ember:palette('#2a1e1d','#392825','#ffefe2','#dfc1b2','#1b1113','#ffa57e','#ffd68a',true),
  Graphite:palette('#191a1d','#24262a','#f0f1f3','#bcbec6','#101113','#c5cfde','#f0f1f3',true),
  Black:palette('#000000','#111111','#f3f3f3','#b9b9b9','#000000','#8de5c4','#ffcf89',true)
};
const papers={
  paper:schemes.Evergreen,
  sepia:palette('#f2e4c7','#f9efd7','#4d3927','#715d42','#503323','#764319','#ffda93'),
  dark:palette('#182320','#202f2a','#eceae0','#b6c4ba','#13221f','#91c9a7','#f1bf79',true),
  midnight:schemes.Midnight,blush:schemes.Blush,black:schemes.Black
};
const accents={Auto:'',Jade:'#168468',Ocean:'#237bd2',Iris:'#9252dc',Berry:'#cd427a',Copper:'#d56631'};
function normaliseLook(value){
  const v=value||{};
  return {
    scheme:typeof v.scheme==='string'&&Object.hasOwn(schemes,v.scheme)?v.scheme:'Evergreen',
    accent:typeof v.accent==='string'&&/^#[0-9a-f]{6}$/i.test(v.accent)?v.accent.toLowerCase():'',
    covers:Number.isInteger(v.covers)?Math.max(120,Math.min(230,v.covers)):157,
    boards:v.boards!==false,modern:v.modern===true
  };
}
function luminance(hex){
  const rgb=hex.slice(1).match(/../g).map(pair=>parseInt(pair,16)/255)
    .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
// Keep the selected hue usable for small links on both the page and raised panels.
function readableAccent(choice,p){
  if(!choice)return p.green;
  const background=p.dark?Math.max(luminance(p.controls),luminance('#101216')):luminance(p.paper);
  const channels=choice.slice(1).match(/../g).map(pair=>parseInt(pair,16));
  for(let i=0;i<=100;i++){
    const hex='#'+channels.map(v=>Math.round(v+((p.dark?255:0)-v)*i/100).toString(16).padStart(2,'0')).join('');
    const ratio=(luminance(hex)+.05)/(background+.05);
    if(p.dark?ratio>=4.5:ratio<=1/4.5)return hex;
  }
  return p.green;
}
function applyLook(look=state.look){
  const root=document.documentElement;
  const paper=document.body.dataset.paper;
  const fixed=!mini&&Object.hasOwn(papers,paper);
  const base=fixed?papers[paper]:schemes[look.scheme];
  const p=base===schemes.Adaptive&&window.Edition?Edition.adaptive(base):base;
  root.dataset.tone=p.dark?'dark':'light';
  root.toggleAttribute('data-black',p===schemes.Black||p===schemes.Obsidian);
  root.dataset.scheme=look.scheme;
  root.classList.toggle('modern',look.modern);
  root.classList.toggle('noBoards',!look.boards);
  root.style.setProperty('--coverSize',look.covers+'px');
  for(const key of ['paper','controls','ink','muted','pine'])root.style.setProperty('--'+key,p[key]);
  const foil=look.accent&&!fixed?readableAccent(look.accent,{dark:true,controls:p.pine}):p.gold;
  root.style.setProperty('--gold',foil);
  root.style.setProperty('--green',readableAccent(fixed?'':look.accent,p));
}
function paperChoices(){
  return [...Object.entries(papers),['app',schemes[state.look.scheme]]].map(([id,p])=>
    `<button type="button" data-do="theme" data-theme="${id}" style="--sample:${p.paper};color:${p.ink}" aria-pressed="${state.theme===id}">
       <span>Aa</span>${id==='app'?'Match app':id==='black'?'True black':id}</button>`).join('');
}
function saveLook(look){
  if(look.scheme==='Black'&&state.look.scheme!=='Black')state.previousScheme=state.look.scheme;
  state.look=look;
  applyLook();saved();
}
function customise(){
  let draft={...state.look};
  const choices=Object.entries(schemes).map(([name,p])=>
    `<button type="button" data-scheme="${name}">
      <span class="sample" style="--wall:${p.paper};--rail:${p.pine};--book:${p.green};--foil:${p.gold}" aria-hidden="true"><i></i><i></i><i></i></span>
      ${name==='Black'?'True black':name}</button>`).join('');
  const colours=Object.entries(accents).map(([name,value])=>
    `<button type="button" title="${name}" aria-label="${name}" data-accent="${value}" style="--swatch:${value||'var(--natural)'}">${icon('check')}</button>`).join('');
  modal('Appearance',`<div id="lookPanel">
    <div><h4>Colour scheme</h4><div class="schemes">${choices}</div></div>
    <div>
    <h4>Accent colour <small id="colourName"></small></h4>
    <div class="accents">${colours}<label title="Pick a custom colour">${icon('plus')}<input id="customColour" type="color" aria-label="Custom accent colour"></label></div>
    <small>Pagewave adjusts your colour for contrast.</small>
    <div class="lookRow"><strong>Headings</strong><div class="typeChoices">
      <button type="button" data-font="classic">Classic</button><button type="button" data-font="modern">Modern</button>
    </div></div>
    <h4><label for="coverSize">Shelf view</label><small id="sizeLabel"></small></h4>
    <input id="coverSize" type="range" min="120" max="230" aria-label="Cover size">
    <div class="marginEnds"><small>Smaller covers</small><small>Larger covers</small></div>
    <label class="turnChoice"><input type="checkbox" id="boards">Show wooden shelves</label></div>
    </div>
    <div class="actions"><button type="button" id="resetLook">Reset</button>
    <button type="button" class="secondary" data-do="close">Cancel</button>
    <button class="primary">Save</button></div>`);
  const panel=$('lookPanel');
  function preview(){
    applyLook(draft);
    const natural=schemes[draft.scheme].green;
    panel.style.setProperty('--natural',natural);
    for(const btn of panel.querySelectorAll('button')){
      const {scheme,accent,font}=btn.dataset;
      const selected=font?(font==='modern')===draft.modern:scheme?scheme===draft.scheme:accent===draft.accent;
      btn.setAttribute('aria-pressed',selected);
    }
    const name=Object.keys(accents).find(key=>accents[key]===draft.accent);
    $('colourName').textContent=name||draft.accent.toUpperCase();
    $('customColour').value=draft.accent||natural;
    $('customColour').parentElement.classList.toggle('selected',!name);
    $('boards').checked=draft.boards;
    $('coverSize').value=draft.covers;
    $('sizeLabel').textContent=Math.round(draft.covers/157*100)+'%';
    fill($('coverSize'));
  }
  panel.onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn)return;
    const {scheme,accent,font}=btn.dataset;
    if(scheme)draft.scheme=scheme;
    if(accent!==undefined)draft.accent=accent;
    if(font)draft.modern=font==='modern';
    preview();
  };
  $('customColour').oninput=e=>{draft.accent=e.target.value;preview();};
  $('coverSize').oninput=e=>{draft.covers=e.target.valueAsNumber;preview();};
  $('boards').onchange=e=>{draft.boards=e.target.checked;preview();};
  $('resetLook').onclick=()=>{draft=normaliseLook();preview();};
  // Only a saved choice belongs in the library, even if playback autosaves mid-preview.
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault();saveLook(draft);dialog.close();
  };
  dialog.addEventListener('close',()=>applyLook(),{once:true});
  preview();
  panel.querySelector('.schemes [aria-pressed=true]').focus();
}
if(typeof module!=='undefined')module.exports={schemes,papers,accents,normaliseLook,luminance,readableAccent};

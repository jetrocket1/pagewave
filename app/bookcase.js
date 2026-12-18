'use strict';
let caseMode='',selectedKey='',caseWidth=0;
const caseHistory=[],caseArea=$('collection');
const caseItem=(kind,extra={})=>({key:uid(),kind,size:100,...extra});
const caseRow=(...items)=>({align:'center',items});
const onCase=id=>state.bookcase?.rows.some(row=>row.items.some(i=>i.book===id));
const caseTitle=i=>i.book?book(i.book)?.title:ornaments[i.kind][0];
const caseSelected=()=>state.bookcase.rows.flatMap(row=>row.items).find(i=>i.key===selectedKey);
function newBookcase(){
  const rows=[caseRow(caseItem('plant'),caseItem('lamp')),caseRow(caseItem('print'),caseItem('cat'))];
  const picks=state.books.filter(b=>b.fav||b.rating>=5)
    .sort((a,b)=>Number(!!b.fav)-Number(!!a.fav)||(b.rating||0)-(a.rating||0)).slice(0,12);
  picks.forEach((b,n)=>{
    const list=rows[n%2].items;
    list.splice(-1,0,caseItem([0,1,6,9].includes(n)?'face':'spine',{book:b.id}));
  });
  return {rows,wood:'walnut',scale:100,lit:true,home:false};
}
function removeCaseBook(id){
  caseHistory.length=0;
  if(state.bookcase)for(const row of state.bookcase.rows)row.items=row.items.filter(i=>i.book!==id);
}
function rememberCase(){
  caseHistory.push({snapshot:JSON.stringify(state.bookcase),selectedKey});
  if(caseHistory.length>30)caseHistory.shift();
}
function changeCase(fn){
  rememberCase();fn();saved();
  if(page==='case')renderCase();
}
function insertCaseItems(index,items){
  const row=state.bookcase.rows[index]||state.bookcase.rows[0];
  const last=row.items.at(-1);
  row.items.splice(row.items.length-(last&&!last.book?1:0),0,...items);
  selectedKey=items[0].key;
}
function caseControl(action,symbol,title,disabled=false){
  return '<button type="button" class="icon" data-do="case'+action+'" title="'+title+'" aria-label="'+title+'" '+(disabled?'disabled':'')+'>'+icon(symbol)+'</button>';
}
function renderCase(){
  if(!state.bookcase){state.bookcase=newBookcase();saved();}
  caseArea.className='bookcase';
  const c=state.bookcase,editing=caseMode==='arrange',style=caseMode==='style';
  const bar=$('caseTools'),item=caseSelected();
  const undo=caseControl('Undo','undo','Undo change (Ctrl+Z)',!caseHistory.length);
  $('arrange').innerHTML=icon(editing?'check':'edit')+(editing?'Done':'Arrange');
  $('arrange').setAttribute('aria-pressed',editing);
  document.querySelector('[data-do=caseStyle]').setAttribute('aria-pressed',style);
  bar.hidden=!caseMode;
  if(style){
    bar.innerHTML='<label>Wood<select id="wood">'+['Walnut','Honey oak','Ebony','Birch'].map((w,n)=>{
      const value=['walnut','oak','ebony','birch'][n];
      return '<option value="'+value+'" '+(c.wood===value?'selected':'')+'>'+w+'</option>';
    }).join('')+'</select></label>'+scaleInput('Display size',c.scale,65,140)+
      '<label><input id="caseLight" type="checkbox" '+(c.lit?'checked':'')+'>Warm lights</label>'+
      '<label><input id="caseHome" type="checkbox" '+(c.home?'checked':'')+'>Open at startup</label>'+undo;
    bar.insertAdjacentHTML('beforeend','<label>Room<select id="roomLook">'+Object.entries(roomLooks).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')+'</select></label>');
    $('roomLook').value=c.room||'plain';
    $('roomLook').onchange=e=>changeCase(()=>c.room=e.target.value);
    $('wood').onchange=e=>changeCase(()=>c.wood=e.target.value);
    $('caseLight').onchange=e=>changeCase(()=>c.lit=e.target.checked);
    $('caseHome').onchange=e=>changeCase(()=>c.home=e.target.checked);
    wireScale(c,'scale');
  }else if(editing){
    let tools='<span class="caseHint">Select an item to resize it, or drag it to another shelf.</span>';
    if(item){
      const index=c.rows.findIndex(r=>r.items.includes(item)),row=c.rows[index],pos=row.items.indexOf(item);
      tools='<b class="caseName">'+esc(caseTitle(item))+'</b>'+scaleInput('Size',item.size,55,160)+
        (item.book?'<button class="caseText" data-do="caseTurn">'+(item.kind==='face'?'Show spine':'Show cover')+'</button>':'')+
        '<div class="caseArrows">'+caseControl('Left','left','Move left',pos===0)+caseControl('Right','right','Move right',pos===row.items.length-1)+
        caseControl('Up','earlier','Move up a shelf',!index)+caseControl('Down','later','Move down a shelf',index===c.rows.length-1)+
        caseControl('Remove','trash','Take off display')+'</div>';
    }
    bar.innerHTML=tools+undo+'<button class="caseText" data-do="caseNew">'+icon('plus')+'Shelf</button>';
    if(item)wireScale(item,'size');
  }else bar.replaceChildren();
  paintCase();
}
function scaleInput(text,value,min,max){
  return '<label class="caseScale">'+text+'<input id="caseScale" type="range" min="'+min+'" max="'+max+'" step="5" value="'+value+'"><output>'+value+'%</output></label>';
}
function wireScale(target,prop){
  const input=$('caseScale');
  fill(input);
  let started=false;
  input.oninput=()=>{
    if(!started){rememberCase();started=true;}
    target[prop]=+input.value;
    input.nextElementSibling.textContent=input.value+'%';
    fill(input);paintCase();
  };
  input.onchange=()=>{
    started=false;saved();
    document.querySelector('[data-do=caseUndo]').disabled=false;
  };
}
function displaySize(item,base){
  const b=item.book&&book(item.book);
  const variant=b?Array.from(b.title).reduce((n,ch)=>n+ch.codePointAt(0),0)%7:0;
  const [w,h]=b?[item.kind==='face' ? .73 : .19+variant*.009,.91+variant*.018]:ornaments[item.kind].slice(1);
  const scale=item.size/100*base;
  return {item,width:Math.round(w*scale),height:Math.round(h*scale)};
}
function caseObject({item,width,height}){
  const edit=caseMode==='arrange',b=item.book&&book(item.book);
  let art;
  if(b){
    art=cover(b);
    if(item.kind==='spine')art=art.replace(/<img[^>]*>/,'');
  }else if(item.kind==='photo')art='<span class="pictureFrame"><img alt="" src="'+esc(item.src)+'"></span>';
  else if(item.kind==='space')art=edit?'<span>↔</span>':'';
  else art=ornamentArt(item.kind);
  const title=esc(caseTitle(item));
  const btn=edit||b?'button':'div';
  return '<'+btn+' class="caseItem '+item.kind+(edit&&selectedKey===item.key?' picked':'')+'" data-key="'+item.key+'" '+
    (edit?'data-do="caseSelect"':b?'data-id="'+b.id+'" data-do="details"':'')+' aria-label="'+title+'" title="'+title+
    '" style="width:'+width+'px;height:'+height+'px">'+art+'</'+btn+'>';
}
function paintCase(){
  const c=state.bookcase,edit=caseMode==='arrange';
  const style=getComputedStyle(caseArea);
  caseWidth=caseArea.clientWidth;
  const inside=Math.max(250,caseWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-72);
  const base=Math.min(206,Math.max(125,inside*.235))*c.scale/100;
  const empty=!c.rows.some(row=>row.items.some(i=>i.book));
  let html='<div class="cabinet '+c.wood+(c.lit?' lit':'')+(edit?' editing':'')+'">';
  c.rows.forEach(({items,align},row)=>{
    const planks=Library.packShelf(items.map(i=>displaySize(i,base)),inside,6);
    let at=0;
    for(const [n,plank] of planks.entries()){
      html+='<section class="casePlank" data-row="'+row+'" data-start="'+at+'" aria-label="Shelf '+(row+1)+'">';
      if(edit&&!n)html+='<div class="rowEdit">Shelf '+(row+1)+'<select aria-label="Shelf '+(row+1)+' alignment" data-align="'+row+'">'+
        [['flex-start','Left'],['center','Centre'],['flex-end','Right'],['space-evenly','Spread']].map(([v,t])=>'<option value="'+v+'" '+(align===v?'selected':'')+'>'+t+'</option>').join('')+
        '</select><button data-do="caseAdd">+ Items</button>'+(!items.length&&c.rows.length>1?caseControl('DeleteRow','trash','Remove empty shelf'):'')+'</div>';
      html+='<div class="booksOnShelf" style="justify-content:'+align+';min-height:'+Math.round(base*.93)+'px">'+
        plank.map(caseObject).join('')+'</div>';
      if(!edit&&!n&&empty&&!row&&items.length>0&&items.length<=2)html+='<button data-do="caseAdd" class="caseWelcome">'+icon('plus')+'Choose books</button>';
      if(!items.length&&!edit)html+='<button data-do="caseAdd" class="caseWelcome">+ Add to this shelf</button>';
      html+='</section>';at+=plank.length;
    }
  });
  caseArea.innerHTML=readingRoom(c)+html+'</div>';
  if($('roomSound'))$('roomSound').onclick=sceneDialog;
  if($('roomFire'))$('roomFire').onclick=()=>changeCase(()=>c.cold=!c.cold);
}
const roomLooks={plain:'Cabinet only',grove:'Pine retreat',dusk:'Autumn sunset',midnight:'Moonlit study'};
function readingRoom(c){
  if(!Object.hasOwn(roomLooks,c.room)||c.room==='plain'||caseMode==='arrange')return '';
  const ridge=Array.from({length:20},(_,i)=>'<path transform="translate('+i*14+' '+(105+(i*29)%23)+') scale('+(0.45+(i%5)/7)+')" d="M0 0h-16l10-17h-6l9-15h-4l9-19 9 19H7l9 15h-5L21 0Z"/>').join('');
  return `<section class="readingRoom ${c.room} ${c.cold?'cold':''}" aria-label="Reading room">
    <div class="roomView" aria-hidden="true"><svg viewBox="0 0 265 115" preserveAspectRatio="xMidYMid slice">
      <circle cx="178" cy="35" r="18" fill="#ffedbf"/><path d="M0 67L65 28 130 80 199 55 265 85V115H0" fill="#374e59" opacity=".5"/>
      <path d="M0 61Q80 103 150 78T265 50V115H0" fill="#254447" opacity=".75"/><g fill="#162e30">${ridge}</g></svg></div>
    <span class="roomPlant">${ornamentArt('plant')}</span>
    <div class="roomWords"><strong>${roomLooks[c.room]}</strong><button type="button" id="roomSound">${icon('waves')} Soundscapes</button></div>
    <button type="button" id="roomFire" title="${c.cold?'Light the fire':'Put the fire out'}" aria-pressed="${!c.cold}"><i></i><i></i><i></i></button>
    <span class="roomCat">${ornamentArt('cat')}</span></section>`;
}
function renderSpines(books){
  const wood=state.bookcase?.wood||'walnut';
  const items=books.map(b=>{
    const id=esc(b.id),title=esc([b.title,b.author].filter(Boolean).join(' · '));
    const width=Math.min(70,Math.max(39,Math.round(37+Math.log2(1+b.duration/3600)*5)));
    const height=199+Array.from(b.title).reduce((sum,ch)=>(sum+ch.codePointAt(0))%34,0);
    return '<button class="caseItem spine" data-id="'+id+'" data-do="details" title="'+title+'" aria-label="'+title+'" style="width:'+width+'px;height:'+height+'px">'+
      cover(b).replace(/<img[^>]*>/,'')+'</button>';
  });
  caseArea.innerHTML='<div class="cabinet lit '+esc(wood)+'"><div class="allSpines">'+items.join('')+'</div></div>';
}
new ResizeObserver(()=>{
  requestAnimationFrame(()=>{
    if(page==='case'&&caseArea.clientWidth&&caseArea.clientWidth!==caseWidth)paintCase();
  });
}).observe(caseArea);
caseArea.addEventListener('change',e=>{
  if(e.target.matches('[data-align]'))changeCase(()=>state.bookcase.rows[+e.target.dataset.align].align=e.target.value);
});

// Keep a draft selection even if the user changes search or filters.
function addToCase(index){
  const {awards,extras}=passportData(state.activity,state.books);
  const locked=new Set([...awards,...extras].filter(a=>!a.earned&&a.kind).map(a=>a.kind));
  const c=state.bookcase,chosen=new Set();
  const books=state.books.filter(b=>!onCase(b.id)).sort((a,b)=>Number(!!b.fav)-Number(!!a.fav)||(b.rating||0)-(a.rating||0)||Library.compare(a.title,b.title));
  modal('Add to bookcase','<div id="addCase"><div class="pickCase"><select id="caseTarget" aria-label="Destination shelf">'+
    c.rows.map((r,i)=>'<option value="'+i+'" '+(index===i?'selected':'')+'>Shelf '+(i+1)+'</option>').join('')+
    '</select><button type="button" id="pickBooks" aria-pressed="true">Books</button><button type="button" id="pickArt" aria-pressed="false">Decor</button></div>'+
    '<div id="caseLibrary"><div class="pickFilters"><input type="search" id="pickQuery" aria-label="Search books" placeholder="Search by title or author"><label><input id="pickLiked" type="checkbox">Favourites</label></div>'+
    '<div id="pickList"></div><div class="actions"><select id="caseFormat" aria-label="Display as"><option value="face">Covers</option><option value="spine">Spines</option><option value="mix">Mixed</option></select>'+
    '<button type="button" class="primary" id="placeBooks" disabled>Add books</button></div></div>'+
    '<div id="pickDecor" hidden>'+Object.entries(ornaments).filter(([kind])=>!locked.has(kind)).map(([kind,[label]])=>
      '<button type="button" data-art="'+kind+'">'+(kind==='space'?'<span>↔</span>':kind==='photo'?icon('plus'):ornamentArt(kind))+label+'</button>').join('')+'</div></div>');
  const target=()=>+$('caseTarget').value;
  function showBooks(show){
    $('caseLibrary').hidden=!show;$('pickDecor').hidden=show;
    $('pickBooks').setAttribute('aria-pressed',show);$('pickArt').setAttribute('aria-pressed',!show);
    if(show)$('pickQuery').focus();
  }
  function showList(){
    const q=$('pickQuery').value.toLowerCase().trim();
    const filtered=books.filter(b=>(!$('pickLiked').checked||b.fav)&&(b.title+' '+b.author).toLowerCase().includes(q));
    $('pickList').innerHTML=filtered.map(b=>'<label>'+cover(b)+'<div class="meta"><strong>'+esc(b.title)+'</strong><span>'+esc(b.author||'Unknown author')+'</span></div>'+
      (b.fav?icon('heart'):'')+(b.rating?'<small>★ '+b.rating+'</small>':'')+
      '<input type="checkbox" value="'+b.id+'" '+(chosen.has(b.id)?'checked':'')+'></label>').join('')||
      '<p>'+(!state.books.length?'Add audiobooks to your library first. You can still add decor.':books.length?'No matching books.':'Every book in your library is on display.')+'</p>';
  }
  $('pickBooks').onclick=()=>showBooks(true);$('pickArt').onclick=()=>showBooks(false);
  $('pickLiked').onchange=showList;$('pickQuery').oninput=showList;
  $('pickList').onchange=e=>{
    if(e.target.checked)chosen.add(e.target.value);else chosen.delete(e.target.value);
    $('placeBooks').disabled=!chosen.size;
    $('placeBooks').textContent=chosen.size?'Add '+chosen.size+(chosen.size===1?' book':' books'):'Add books';
  };
  $('placeBooks').onclick=()=>{
    const kind=$('caseFormat').value;
    const items=[...chosen].map((id,n)=>caseItem(kind==='mix'?(n%3===0?'face':'spine'):kind,{book:id}));
    place(target(),items);
  };
  $('pickDecor').onclick=e=>{
    const kind=e.target.closest('[data-art]')?.dataset.art;
    if(!kind)return;
    const row=target();
    if(kind!=='photo')return place(row,[caseItem(kind)]);
    const picker=$('framePhoto');
    picker.onchange=async()=>{
      const file=picker.files[0];picker.value='';
      if(!file)return;
      const panel=$('addCase');
      try{
        const src=await call('framePhoto',{},file);
        if(panel.isConnected&&dialog.open)place(row,[caseItem('photo',{src})]);
      }catch{
        if(panel.isConnected&&dialog.open)panel.insertAdjacentHTML('beforeend','<p role="alert">Could not read this picture. Choose a JPEG or PNG.</p>');
      }
    };
    picker.click();
  };
  showList();showBooks(books.length>0);
}
function place(row,items){
  dialog.close();
  changeCase(()=>insertCaseItems(row,items));
  revealCaseItem();
}
function revealCaseItem(){
  const node=caseArea.querySelector('.caseItem.picked')||caseArea.querySelector('[data-key="'+selectedKey+'"]');
  node?.scrollIntoView({block:'nearest'});
}
function undoCase(){
  if(!caseHistory.length)return;
  const last=caseHistory.pop();
  state.bookcase=JSON.parse(last.snapshot);selectedKey=last.selectedKey;saved();renderCase();
}
function caseAction(action,el,b){
  if(action==='casePin'||action==='caseUnpin'){
    dialog.close();
    if(!state.bookcase){state.bookcase=newBookcase();saved();}
    if(action==='casePin'){
      if(!onCase(b.id))changeCase(()=>insertCaseItems(0,[caseItem('face',{book:b.id})]));
      toast('Displayed in My bookcase');
    }else{
      changeCase(()=>{for(const r of state.bookcase.rows)r.items=r.items.filter(i=>i.book!==b.id);});
      toast('Taken off display. Your book stays in the library.');
    }
    return;
  }
  const c=state.bookcase,row=Number(el.closest('.casePlank')?.dataset.row||0);
  if(action==='caseAdd')return addToCase(row);
  if(action==='caseStyle'||action==='caseArrange'){
    const mode=action==='caseStyle'?'style':'arrange';
    caseMode=caseMode===mode?'':mode;
    selectedKey='';renderCase();return;
  }
  if(action==='caseUndo')return undoCase();
  if(action==='caseNew'){
    changeCase(()=>c.rows.push(caseRow()));
    caseArea.scrollTop=caseArea.scrollHeight;return;
  }
  if(action==='caseDeleteRow'&&!c.rows[row].items.length&&c.rows.length>1)return changeCase(()=>c.rows.splice(row,1));
  if(action==='caseSelect'){
    selectedKey=el.dataset.key;renderCase();revealCaseItem();return;
  }
  const item=caseSelected();
  if(!item)return;
  const r=c.rows.findIndex(s=>s.items.includes(item)),list=c.rows[r].items,i=list.indexOf(item);
  changeCase(()=>{
    switch(action){
      case 'caseTurn':item.kind=item.kind==='spine'?'face':'spine';break;
      case 'caseRemove':list.splice(i,1);selectedKey='';break;
      case 'caseLeft':Library.moveDisplayItem(c.rows,item.key,r,i-1);break;
      case 'caseRight':Library.moveDisplayItem(c.rows,item.key,r,i+2);break;
      case 'caseUp':Library.moveDisplayItem(c.rows,item.key,r-1,i);break;
      case 'caseDown':Library.moveDisplayItem(c.rows,item.key,r+1,i);break;
    }
  });
  revealCaseItem();
}
document.addEventListener('keydown',e=>{
  if(page==='case'&&!dialog.open&&!reading&&!mini&&caseMode&&e.ctrlKey&&e.key.toLowerCase()==='z'){
    e.preventDefault();undoCase();
  }
});

// Capture on the scroll area so moving across a plank or its controls keeps the drag alive.
let caseDrag;
caseArea.addEventListener('pointerdown',e=>{
  const node=e.target.closest('.caseItem');
  if(caseMode!=='arrange'||!node||e.button!==0||!e.isPrimary)return;
  caseDrag={id:e.pointerId,node,x:e.clientX,y:e.clientY};
});
function locateDrop(){
  const drag=caseDrag;
  const plank=document.elementFromPoint(drag.x,drag.y)?.closest('.casePlank');
  drag.marker?.remove();drag.target=null;
  if(!plank)return;
  const nodes=[...plank.querySelectorAll('.caseItem')];
  const before=nodes.find(n=>{const r=n.getBoundingClientRect();return drag.x<r.left+r.width/2;});
  const rect=plank.getBoundingClientRect();
  const x=before?before.getBoundingClientRect().left-3:nodes.length?nodes.at(-1).getBoundingClientRect().right+3:rect.left+rect.width/2;
  drag.target={row:+plank.dataset.row,index:+plank.dataset.start+(before?nodes.indexOf(before):nodes.length)};
  drag.marker.style.left=(x-rect.left)+'px';
  plank.append(drag.marker);
}
function scrollCaseDrag(){
  if(!caseDrag?.ghost)return;
  const rect=caseArea.getBoundingClientRect();
  const delta=caseDrag.y<rect.top+32?-9:caseDrag.y>rect.bottom-32?9:0;
  if(delta){caseArea.scrollTop+=delta;locateDrop();}
  caseDrag.frame=requestAnimationFrame(scrollCaseDrag);
}
caseArea.addEventListener('pointermove',e=>{
  const d=caseDrag;
  if(!d||d.id!==e.pointerId)return;
  if(!d.ghost){
    if(!(e.buttons&1)){caseDrag=null;return;}
    if(Math.hypot(d.x-e.clientX,d.y-e.clientY)<5)return;
    caseArea.setPointerCapture(e.pointerId);
    d.ghost=d.node.cloneNode(true);d.ghost.classList.add('caseGhost');
    d.marker=document.createElement('i');d.marker.className='dropLine';
    document.body.append(d.ghost);d.node.classList.add('moving');
    scrollCaseDrag();
  }
  d.x=e.clientX;d.y=e.clientY;
  d.ghost.style.left=d.x+'px';d.ghost.style.top=d.y+'px';locateDrop();
});
function finishCaseDrag(e){
  const d=caseDrag;
  if(!d||d.id!==e.pointerId)return;
  caseDrag=null;
  if(!d.ghost)return;
  cancelAnimationFrame(d.frame);d.ghost.remove();d.marker.remove();d.node.classList.remove('moving');
  if(e.type==='pointerup'&&d.target&&page==='case'){
    selectedKey=d.node.dataset.key;
    changeCase(()=>Library.moveDisplayItem(state.bookcase.rows,selectedKey,d.target.row,d.target.index));
  }
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])caseArea.addEventListener(type,finishCaseDrag);

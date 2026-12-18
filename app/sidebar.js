'use strict';

const headings=new Set(['listening','collectionGroup','manageGroup']);
const Sidebar=(()=>{
  function layout(raw,shelves){
    const simple=raw?.simple??!Array.isArray(raw?.menu);
    const defaults={
      menu:['all','progress','queue','label','fav','series','case','stats','history','shelfGroup'],
      history:['finished','dnf','desk'], shelves:shelves.map(s=>'shelf-'+s.id), tools:['settings','mystery','scan']
    };
    const list=value=>Array.isArray(value)?value:[];
    if(simple){
      defaults.menu=['all','case','desk','stats','queue','fav','shelfGroup','progress','label','series','history'];
      defaults.history=['finished','dnf'];
    }
    if(simple)defaults.menu.unshift('home');
    else defaults.menu.push('home');
    const classic=!simple||Array.isArray(raw?.menu)&&!raw.menu.some(id=>headings.has(id));
    if(!classic)defaults.menu=['home','all','discover','case','listening','progress','fav','queue','desk',
      'collectionGroup','series','shelfGroup','stats','manageGroup','downloads','activity','label','history'];

    const result={simple,collapsed:!!raw?.collapsed,folded:list(raw?.folded).filter(id=>headings.has(id))};
    result.pins=[...new Set(list(raw?.pins).filter(id=>typeof id==='string'&&id.length<=120))];
    for(const [key,ids] of Object.entries(defaults)){
      const allowed=new Set(ids);
      result[key]=[...new Set([...list(raw?.[key]).filter(id=>allowed.has(id)),...ids])];
    }
    const valid=new Set(Object.values(defaults).flat());
    const hidden=raw?.hidden??(simple?['label','history']:[]);
    result.hidden=[...new Set(list(hidden).filter(id=>id!=='settings'&&valid.has(id)))];
    return result;
  }
  // Insert relative to a visible neighbour, keeping any hidden items in the list.
  function move(order,id,target,after){
    if(id===target||!order.includes(id)||!order.includes(target))return;
    order.splice(order.indexOf(id),1);
    order.splice(order.indexOf(target)+Number(after),0,id);
  }
  return {layout,move};
})();
if(typeof module!=='undefined')module.exports=Sidebar;

function sidebarItems(){
  return new Map([
    ['home',['Home','home']],['discover',['Discover','search']],['downloads',['Downloads','download']],
    ['activity',['Activity','bell']],['listening',['Listening','phones']],['collectionGroup',['Collection','library']],['manageGroup',['Manage','settings']],
    ...filters.map(([id,name,symbol])=>[id,[name,symbol]]),
    ['queue',['Play queue','queue']],['label',['Library heading','list']],
    ['series',['Series','series']],['case',['My bookcase','bookcase']],['stats',['Statistics','stats']],
    ['history',['History','history']],['shelfGroup',['My shelves','shelf']],
    ['desk',['Reading desk','bookmark']],
    ...state.shelves.map(s=>['shelf-'+s.id,[s.name,s.rule?'stacks':'shelf']]),
    ['settings',['Settings','settings']],['mystery',['Mystery pick','shuffle']],['scan',['Scan for books','updates']]
  ]);
}
function sidebarGroups(){
  $('shelfHeading').hidden=!state.shelves.length;
  $('firstShelf').hidden=!!state.shelves.length;
  $('historyNav').hidden=!state.historyOpen;
  $('shelves').hidden=!!state.shelvesClosed;
  $('historyToggle').setAttribute('aria-expanded',!$('historyNav').hidden);
  $('shelvesToggle').setAttribute('aria-expanded',!$('shelves').hidden);
}
function setupSidebar(){
  $('collapseNav').onclick=()=>{
    const layout=Sidebar.layout(state.sidebar,state.shelves);
    layout.collapsed=!layout.collapsed;
    state.sidebar=layout;
    renderSidebar(state.books);saved();
  };
  for(const [id,key] of [['historyToggle','historyOpen'],['shelvesToggle','shelvesClosed']]){
    $(id).onclick=()=>{
      state[key]=!state[key];
      sidebarGroups();
      saved();
    };
  }
  const side=document.querySelector('aside');
  side.oncontextmenu=e=>{
    e.preventDefault();
    if(!dialog.open&&!settingsPanel.open)editSidebar();
  };
  bindSidebarDrag(side,$('sideScroll'),(group,id,target,after)=>{
    const layout=Sidebar.layout(state.sidebar,state.shelves);
    Sidebar.move(layout[group],id,target,after);
    state.sidebar=layout;
    renderSidebar(state.books);
    saved();
  });
}
if(typeof document!=='undefined')setupSidebar();

let sidebarDraft;
function renderSidebar(books){
  const layout=Sidebar.layout(sidebarDraft||state.sidebar,state.shelves);
  const hidden=new Set(layout.hidden),items=sidebarItems();
  document.body.classList.toggle('thinNav',layout.collapsed);
  $('collapseNav').setAttribute('aria-expanded',String(!layout.collapsed));
  $('collapseNav').title=layout.collapsed?'Expand sidebar':'Collapse sidebar';
  $('collapseNav').setAttribute('aria-label',$('collapseNav').title);
  if(layout.simple){
    items.set('series',['My series','series']);items.set('stats',['Reading journey','stats']);
  }
  if(layout.simple)items.set('all',['My Library','library']);
  const counts=new Map(filters.map(([id,,,f])=>[id,books.filter(f).length]));
  counts.set('series',new Set(books.filter(b=>b.series).map(b=>b.series.trim().toLowerCase().replace(/\s+/g,' '))).size);
  for(const s of state.shelves)counts.set('shelf-'+s.id,books.filter(b=>onShelf(b,s)).length);
  queueCount();
  const elements={queue:$('queueButton'),label:$('libraryLabel'),history:$('historyGroup'),shelfGroup:$('shelfGroup'),
    settings:$('settings'),mystery:$('mystery'),scan:$('scan')};
  const lists={menu:$('nav'),history:$('historyNav'),shelves:$('shelves'),tools:document.querySelector('.sideActions')};
  for(const [group,parent] of Object.entries(lists)){
    parent.dataset.sideList=group;
    let folded=false;
    const rows=layout[group].map(id=>{
      let node=elements[id];
      if(!node){
        const [name,symbol]=items.get(id),n=counts.get(id);
        node=document.createElement('button');
        if(headings.has(id)){
          node.className='sectionSwitch';
          node.setAttribute('aria-expanded',!layout.folded.includes(id));
          node.onclick=()=>{
            layout.folded=layout.folded.includes(id)?layout.folded.filter(k=>k!==id):[...layout.folded,id];
            state.sidebar=layout;renderSidebar(state.books);saved();
            parent.querySelector('[data-side='+id+']')?.focus();
          };
        }else if(id==='activity')node.dataset.ed=id;
        else node.dataset.do=['desk','downloads'].includes(id)?id:'nav';
        node.dataset.id=group==='shelves'?id.slice(6):id;
        if(page===node.dataset.id)node.setAttribute('aria-current','page');
        node.innerHTML=icon(symbol)+'<span title="'+esc(name)+'">'+esc(name)+'</span>'+(n?'<small>'+n+'</small>':'');
      }
      node.dataset.side=id;
      node.title=items.get(id)[0];
      if(node.tagName==='BUTTON')node.setAttribute('aria-label',node.title);
      const section=headings.has(id);
      if(section)folded=!layout.collapsed&&!hidden.has(id)&&layout.folded.includes(id);
      node.hidden=hidden.has(id)||(section?layout.collapsed:folded)||(!ownerActive()&&['downloads','manageGroup'].includes(id))||(id==='history'&&layout.history.every(k=>hidden.has(k)));
      return node;
    });
    parent.replaceChildren(...rows);
  }
  const menu=layout.menu.filter(id=>!hidden.has(id)&&!(id==='history'&&elements.history.hidden));
  const label=menu.indexOf('label');
  elements.label.hidden=label<0||!menu.slice(label+1).some(k=>k!=='shelfGroup');
  sidebarGroups();
  showSidePins();
  window.Edition?.badge();
  const connection=$('edConnection');
  connection.hidden=!ownerActive()||!state.absSync?.account;
  if(!connection.hidden&&connection.account!==state.absSync.account){
    connection.account=state.absSync.account;
    connection.textContent='Audiobookshelf';
    connection.title='Open connections';
  }
  if(layout.simple&&libraryPages.includes(page)&&!$('nav').querySelector(':scope > [aria-current]:not([hidden])')){
    const library=$('nav').querySelector('[data-side=all]');
    if(!library.hidden)library.setAttribute('aria-current','page');
  }
}

// Pointer gestures only. Native file drops continue to belong to audiobook import.
function bindSidebarDrag(root,scroller,apply){
  root.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||e.target.closest('input,[data-move],[data-do=new]'))return;
    const row=e.target.closest('[data-side]');
    if(!row||!root.contains(row))return;
    const parent=row.parentElement,group=parent.dataset.sideList;
    const pointer=e.pointerId;
    let dragging=false,target=null,after=false,frame=0,x=e.clientX,y=e.clientY;
    function clear(){
      target?.classList.remove('insertBefore','insertAfter');
      target=null;
    }
    function mark(){
      clear();
      const bounds=parent.getBoundingClientRect();
      if(x<bounds.left||x>bounds.right||y<bounds.top-8||y>bounds.bottom+8)return;
      const vertical=group!=='tools'||root.id==='sideRows';
      for(const candidate of parent.children){
        if(candidate.hidden||!candidate.offsetHeight)continue;
        const rect=candidate.getBoundingClientRect();
        after=vertical?y>rect.top+rect.height/2:x>rect.left+rect.width/2;
        target=candidate;
        if(!after)break;
      }
      if(target&&target!==row)target.classList.add(after?'insertAfter':'insertBefore');
    }
    function autoScroll(){
      if(!dragging)return;
      const r=scroller.getBoundingClientRect();
      if(scroller.contains(row)&&x>=r.left&&x<=r.right){
        const step=y<r.top+24?-7:y>r.bottom-24?7:0;
        if(step){scroller.scrollTop+=step;mark();}
      }
      frame=requestAnimationFrame(autoScroll);
    }
    function move(event){
      if(event.pointerId!==pointer)return;
      x=event.clientX;y=event.clientY;
      if(!dragging){
        if(Math.hypot(x-e.clientX,y-e.clientY)<6)return;
        if(!root.isConnected||!row.isConnected)return finish();
        dragging=true;
        root.setPointerCapture(pointer);
        row.classList.add('sideMoving');
        autoScroll();
      }
      mark();
    }
    function release(event){
      if(event.pointerId!==pointer)return;
      const dest=target?.dataset.side;
      finish();
      if(dest&&dest!==row.dataset.side)apply(group,row.dataset.side,dest,after);
    }
    function escape(event){
      if(event.key==='Escape'){if(dragging)event.preventDefault();finish();}
    }
    function finish(){
      clear();cancelAnimationFrame(frame);
      row.classList.remove('sideMoving');
      window.removeEventListener('pointermove',move);
      window.removeEventListener('pointerup',release);
      window.removeEventListener('pointercancel',finish);
      window.removeEventListener('blur',finish);
      window.removeEventListener('keydown',escape,true);
      if(root.hasPointerCapture(pointer))root.releasePointerCapture(pointer);
    }
    window.addEventListener('pointermove',move);
    window.addEventListener('pointerup',release);
    window.addEventListener('pointercancel',finish);
    window.addEventListener('blur',finish);
    window.addEventListener('keydown',escape,true);
  });
}

function editSidebar(){
  const items=sidebarItems(),tabs={menu:'Menu',history:'History',shelves:'My shelves',tools:'Bottom bar'};
  let group='menu';
  sidebarDraft=Sidebar.layout(state.sidebar,state.shelves);
  modal('Customise sidebar','<div id="sideEditor">'+
    '<p>Drag to reorder or use the arrows. Untick an item to hide it.</p>'+
    '<div class="sideTabs">'+Object.entries(tabs).map(([key,name])=>'<button type="button" data-tab="'+key+'">'+name+'</button>').join('')+'</div>'+
    '<div id="sideRows"></div><small id="sideHint" role="status"></small></div>','Save',()=>{
      state.sidebar=Sidebar.layout(sidebarDraft,state.shelves);
      sidebarDraft=null;
    });
  const rows=$('sideRows'),editor=$('sideEditor');
  const reset=document.createElement('button');
  reset.type='button';reset.id='sideReset';reset.textContent='Restore defaults';
  dialog.querySelector('.actions').prepend(reset);
  function draw(){
    const hidden=new Set(sidebarDraft.hidden);
    for(const tab of editor.querySelectorAll('[data-tab]'))tab.setAttribute('aria-pressed',tab.dataset.tab===group);
    rows.dataset.sideList=group;
    const ids=sidebarDraft[group];
    rows.innerHTML=ids.map((id,index)=>{
      const [name,symbol]=items.get(id),label=esc(name);
      const arrow=(move,title,iconName,disabled)=>'<button class="icon" type="button" data-move="'+move+'" title="'+title+'" aria-label="'+title+' · '+label+'" '+(disabled?'disabled':'')+'>'+icon(iconName)+'</button>';
      return '<div class="sideRow" data-side="'+esc(id)+'">'+
        '<i class="grip" aria-hidden="true"></i>'+icon(symbol)+'<span title="'+label+'">'+label+'</span>'+
        arrow(-1,'Move up','earlier',!index)+arrow(1,'Move down','later',index===ids.length-1)+
        '<input type="checkbox" aria-label="Show '+label+'" '+(hidden.has(id)?'':'checked')+
        (id==='settings'?' disabled title="Settings stays available so you can restore hidden items"':'')+'></div>';
    }).join('')||'<p>Create a shelf in your library to arrange it here.</p>';
    const parent=group==='history'?'history':group==='shelves'?'shelfGroup':null;
    $('sideHint').textContent=parent&&hidden.has(parent)?'This group is hidden. Show it in Menu to see these items.':
      group==='tools'?'The bottom bar runs from left to right. Settings always stays visible.':
      group==='shelves'?'Hiding a shelf keeps its books and rules.':
      group==='history'?'History disappears when all items are hidden.':'Changes appear in the sidebar as you edit.';
    renderSidebar(state.books);
  }
  function reorder(key,id,target,after,control){
    Sidebar.move(sidebarDraft[key],id,target,after);
    draw();
    const row=rows.children[sidebarDraft[key].indexOf(id)];
    row.scrollIntoView({block:'nearest'});
    if(control){
      const button=row.querySelector('[data-move="'+control+'"]');
      (button.disabled?row.querySelector('[data-move]:enabled'):button)?.focus({preventScroll:true});
    }
  }
  bindSidebarDrag(rows,rows,reorder);
  editor.onclick=e=>{
    const tab=e.target.closest('[data-tab]'),button=e.target.closest('[data-move]');
    if(tab){group=tab.dataset.tab;draw();rows.scrollTop=0;}
    if(button){
      const id=button.parentElement.dataset.side,step=Number(button.dataset.move),ids=sidebarDraft[group];
      reorder(group,id,ids[ids.indexOf(id)+step],step>0,step);
    }
  };
  rows.onchange=e=>{
    const id=e.target.parentElement.dataset.side;
    if(e.target.checked)sidebarDraft.hidden=sidebarDraft.hidden.filter(k=>k!==id);
    else sidebarDraft.hidden.push(id);
    renderSidebar(state.books);
  };
  reset.onclick=()=>{
    sidebarDraft=Sidebar.layout({simple:sidebarDraft.simple},state.shelves);
    group='menu';draw();rows.scrollTop=0;
    $('sideHint').textContent='Default order and visibility restored. Save to keep these changes.';
  };
  dialog.addEventListener('close',()=>{
    sidebarDraft=null;
    renderSidebar(state.books);
  },{once:true});
  draw();
}

const navigationProfiles={
  simple:['Simple','Home, library, bookcase and shelves. Keep only the essentials on the player.'],
  balanced:['Balanced','Add the Reading desk, statistics, queue, favourites and a bookmark shortcut.'],
  power:['Power user','All sidebar destinations and full bottom player controls.']
};
function activeProfile(){
  return state.navPreset||(state.sidebar?'original':'balanced');
}
function selectNavigation(preset){
  if(!Object.hasOwn(navigationProfiles,preset)&&preset!=='original')return;
  const old=activeProfile();
  if(old===preset)return;
  const layouts=state.navLayouts??={};
  layouts[old]={sidebar:Sidebar.layout(state.sidebar,state.shelves),pins:dockPins(),full:!!state.fullControls};
  const chosen=layouts[preset];
  const sidebar=Sidebar.layout(chosen?.sidebar||{simple:preset!=='power'},state.shelves);
  if(!chosen){
    const previous=layouts[old].sidebar;
    sidebar.shelves=previous.shelves;
    sidebar.hidden.push(...previous.hidden.filter(k=>k.startsWith('shelf-')));
    if(preset==='simple')sidebar.hidden.push('progress','series','listening','manageGroup','collectionGroup','downloads','activity','stats','desk','queue','fav','scan','mystery');
    if(preset==='power'){
      sidebar.menu=sidebar.menu.filter(k=>k!=='home');
      sidebar.menu.unshift('home');
    }
  }
  state.navPreset=preset;
  state.sidebar=sidebar;
  state.fullControls=chosen?.full??(preset==='power');
  state.dockPins=chosen?.pins??(preset==='simple'?[]:['mark']);
  paintPins();render();saved();
}
function navigationPreferences(){
  const choices={...navigationProfiles};
  if(activeProfile()==='original'||state.navLayouts?.original)choices.original=['Original layout','Your sidebar and player from before switching presets.'];
  modal('Navigation','<p>Each layout remembers your sidebar and bottom player shortcuts.</p><div id="profiles">'+
    Object.entries(choices).map(([key,[label,desc]])=>'<label><input type="radio" name="layout" value="'+key+'" '+(activeProfile()===key?'checked':'')+'><span><strong>'+label+'</strong><small>'+desc+'</small></span></label>').join('')+
    '</div><p>Press Ctrl+K to find hidden features. Right-click the sidebar to arrange individual shortcuts.</p>','Apply layout',form=>selectNavigation(form.get('layout')));
}

function showSidePins(){
  const panel=$('sidePins'),ids=state.sidebar?.pins||[];
  panel.hidden=!ids.length;
  if(panel.hidden)return;
  const commands=commandList('');
  panel.innerHTML='<h3>Pinned</h3>';
  for(const key of ids){
    const command=commands.find(entry=>entry.key===key);
    if(!command)continue;
    const btn=document.createElement('button');
    btn.title=command.label;
    btn.setAttribute('aria-label',command.label);
    btn.innerHTML=icon(command.symbol)+'<span>'+esc(command.label)+'</span>';
    btn.onclick=()=>commandList('').find(c=>c.key===key)?.run();
    panel.append(btn);
  }
  panel.hidden=panel.children.length===1;
}

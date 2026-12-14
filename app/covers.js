'use strict';

function findCover(b){
  modal(b.customCover?'Change cover':'Find cover',
    '<section id="coverPanel">'+
    '<div class="localCover"><button class="secondary" type="button" id="chooseCover">'+icon('folder')+'Choose from PC</button>'+
    '<span>JPEG or PNG up to 25 MB. Your picture stays on this PC.</span></div>'+
    '<p>Search sends the title and optional author below to Open Library.</p>'+
    '<div class="coverQuery">'+field('Title','title',b.title)+field('Author (optional)','author',b.author,false)+
    '<button class="primary" id="coverSearch">'+icon('search')+'Search</button></div>'+
    '<input id="coverFile" type="file" hidden accept=".jpg,.jpeg,.png">'+
    '<p role="status" id="coverStatus"></p><div id="coverResults"></div>'+
    '<div class="actions">'+(b.customCover?'<button type="button" id="restoreCover">Restore original cover</button>':'')+
    '<button type="button" class="secondary" id="cancelCover">Cancel</button>'+
    '<button type="button" class="primary" id="useCover" disabled>Use cover</button></div></section>');

  const panel=$('coverPanel'), form=panel.closest('form'), results=$('coverResults'), status=$('coverStatus');
  const search=$('coverSearch'), use=$('useCover');
  let turn=0, selected=null, saving=false;
  const active=n=>n===turn && panel.isConnected && dialog.open && book(b.id)===b;
  dialog.scrollTop=0;
  $('cancelCover').onclick=()=>details(b);

  function apply(url){
    if(url)b.customCover=url;
    else delete b.customCover;
    saved();render();updatePlayer();details(b);
  }
  if(b.customCover)$('restoreCover').onclick=()=>apply(null);

  const picker=$('coverFile');
  $('chooseCover').onclick=()=>picker.click();
  picker.onchange=async()=>{
    const file=picker.files[0];
    picker.value='';
    if(!file||saving)return;
    const n=++turn;
    selected=null;
    search.disabled=false;
    use.disabled=true;
    results.replaceChildren();
    status.textContent='Preparing preview…';
    try{
      const preview=await call('previewLocalCover',{},file);
      if(!active(n))return;
      const image=new Image();
      image.alt='Preview of '+file.name;
      image.src=preview.src;
      await image.decode();
      if(!active(n))return;
      results.append(image);
      status.textContent=file.name;
      selected={key:preview.key};
      use.disabled=false;
    }catch(error){
      if(active(n))status.textContent=error.message;
    }
  };

  async function showMatches(n,query){
    const rows=await call('coverSearch',query);
    if(!active(n))return;
    search.disabled=false;
    if(!rows.length){
      status.textContent='No covers found. Try a shorter title or leave the author blank.';
      return;
    }
    status.textContent='Loading covers…';
    // Reserve the grid so the controls stay put while previews arrive.
    const slots=rows.map(()=>{
      const slot=document.createElement('div');
      slot.className='coverSlot';
      slot.setAttribute('aria-hidden','true');
      results.append(slot);
      return slot;
    });
    let count=0;
    for(const [index,row] of rows.entries()){
      if(!active(n))return;
      let src;
      try{src=await call('coverPreview',{coverId:row.coverId});}
      catch{slots[index].remove();continue;}
      if(!active(n))return;
      const option=document.createElement('button');
      option.type='button';
      option.setAttribute('aria-pressed','false');
      option.setAttribute('aria-label',[row.title,row.author,'Cover '+(++count)].filter(Boolean).join(', '));
      option.title=[row.title,row.author].filter(Boolean).join(' · ');
      option.innerHTML='<img alt=""><strong>'+esc(row.title)+'</strong><small>'+esc(row.author)+'</small>';
      option.querySelector('img').src=src;
      option.onclick=()=>{
        if(saving)return;
        results.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
        option.setAttribute('aria-pressed','true');
        selected={coverId:row.coverId};
        use.disabled=false;
      };
      slots[index].replaceWith(option);
      status.textContent='Choose a cover to save on this PC.';
    }
    if(active(n)&&!count)status.textContent='Couldn’t load the covers. Check your connection and try again.';
  }

  form.oninput=()=>{
    if(saving)return;
    ++turn;
    results.replaceChildren();
    selected=null;
    status.textContent='';
    use.disabled=true;
    search.disabled=false;
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    if(search.disabled||saving)return;
    const n=++turn;
    results.replaceChildren();
    selected=null;
    search.disabled=use.disabled=true;
    status.textContent='Searching Open Library…';
    const data=new FormData(form);
    try{await showMatches(n,{title:data.get('title').trim(),author:data.get('author').trim()});}
    catch(error){if(active(n))status.textContent=error.message;}
    finally{if(active(n))search.disabled=false;}
  };

  use.onclick=async()=>{
    if(!selected||saving)return;
    const n=++turn;
    saving=true;
    panel.inert=true;
    status.textContent='Saving cover…';
    try{
      const url=await call(selected.key?'saveLocalCover':'coverSave',selected);
      if(active(n))apply(url);
    }catch{
      if(active(n)){
        panel.inert=false;
        saving=false;
        status.textContent='Couldn’t save this cover. Search again or try another cover.';
      }
    }
  };
}

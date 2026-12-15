'use strict';
const Rooms=(()=>{
  const themes={day:'Daylight',cover:'Cover colours',season:'Seasons',fire:'Ember woods',aurora:'Northern lights',rain:'Rainy skyline',photo:'My wallpaper',plain:'Plain'};
  function options(p){
    return '<label class="field">Home background<select id="roomScene">'+Object.entries(themes).map(([id,t])=>'<option value="'+id+'">'+t+'</option>').join('')+
      '</select></label><label id="roomPhoto" class="field">Wallpaper on this PC<input type="file" accept="image/jpeg,image/png" id="roomFile"><small id="roomStatus"></small></label>'+
      '<label class="turnChoice"><input id="nightLight" type="checkbox" '+(p.night?'checked':'')+'> Dim Pagewave from 9 pm to 6 am</label>';
  }
  function setup(p){
    const root=$('roomScene'),status=$('roomStatus'),input=$('roomFile');
    root.value=Object.hasOwn(themes,p.room)?p.room:'day';
    root.onchange=()=>$('roomPhoto').hidden=root.value!=='photo';root.onchange();
    status.textContent=p.wallpaper?'Using your saved image.':'Choose a JPEG or PNG.';
    input.onchange=async()=>{
      const file=input.files[0];if(!file)return;
      const form=input.form;
      form.inert=true;status.textContent='Preparing wallpaper…';
      try{
        const image=await call('previewLocalCover',{},file);
        if(!input.isConnected)return;
        p.wallpaper=await call('saveLocalCover',{key:image.key});
        status.textContent=file.name;
      }catch(e){status.textContent=e.message;}
      finally{form.inert=false;}
    };
  }
  function light(){
    const h=new Date().getHours();
    document.documentElement.classList.toggle('nightLight',!!state.dashboard?.night&&(h>=21||h<6));
  }
  function paint(p,b){
    const hero=document.querySelector('.homeLead');if(!hero)return;
    const selected=p.room||'day',month=new Date().getMonth();
    const style=selected==='season'?['aurora','rain','day','fire'][Math.floor(((month+1)%12)/3)]:selected;
    hero.dataset.room=style;
    let backdrop;
    if(['aurora','rain','fire'].includes(style)){
      backdrop=document.createElement('canvas');backdrop.width=800;backdrop.height=450;
      landscape(backdrop,style)(0);
    }else if(style==='photo'||style==='cover'){
      const src=style==='photo'?p.wallpaper:b.customCover||b.cover;
      if(!src||!src.startsWith('file:///'))return;
      backdrop=new Image();backdrop.alt='';backdrop.src=src;backdrop.onerror=()=>backdrop.remove();
    }
    if(backdrop){backdrop.className='roomBackdrop';backdrop.setAttribute('aria-hidden','true');hero.prepend(backdrop);}
    if(selected==='season'&&month===11){
      const lights=document.createElement('i');lights.className='roomLights';hero.append(lights);
    }
  }
  return {options,setup,light,paint};
})();

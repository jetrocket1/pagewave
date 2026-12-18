'use strict';
// Artwork comes from pagewave.svg via branding.ps1 -Refresh. No media samples are read.
const PagewaveFox=(()=>{
  const paths=/* fox paths */[["#ec5c10","M 54 85 C 51 65 57 39 65 28 C 68 23 86 36 103 53 L 54 85 Z M 202 85 C 205 65 199 39 191 28 C 188 23 170 36 153 53 L 202 85 Z"],["#74240d","M 65 71 C 65 62 68 49 72 44 C 79 46 85 51 90 57 L 65 71 Z M 191 71 C 191 62 188 49 184 44 C 177 46 171 51 166 57 L 191 71 Z"],["#ec5c10","M 128 60 C 99 60 78 71 64 90 C 73 98 68 126 61 142 C 83 136 107 141 128 160 C 149 141 173 136 195 142 C 188 126 183 98 192 90 C 178 71 157 60 128 60 Z"],["#ffab09","M 67 120 C 87 117 107 126 123 149 L 123 156 C 106 143 83 135 61 142 C 64 136 66 126 67 120 Z M 189 120 C 169 117 149 126 133 149 L 133 156 C 150 143 173 135 195 142 C 192 136 190 126 189 120 Z"],["#003a31","M 78 109 C 88 99 110 103 114 119 C 114 121 113 121 111 119 C 101 109 91 108 80 112 C 78 113 77 111 78 109 Z M 178 109 C 168 99 146 103 142 119 C 142 121 143 121 145 119 C 155 109 165 108 176 112 C 178 113 179 111 178 109 Z"],["#fff2dc","M 128 45 C 91 45 62 63 50 92 L 56 95 C 68 67 95 51 128 51 C 161 51 188 67 200 95 L 206 92 C 194 63 165 45 128 45 Z"],["#fff2dc","M 51 87 C 65 85 69 98 62 129 C 60 142 53 147 42 143 C 31 139 29 127 33 110 C 36 96 41 88 51 87 Z M 205 87 C 191 85 187 98 194 129 C 196 142 203 147 214 143 C 225 139 227 127 223 110 C 220 96 215 88 205 87 Z"],["#003a31","M 118 148 C 118 142 138 142 138 148 C 138 152 131 160 128 160 C 125 160 118 152 118 148 Z"],["#fff2dc","M 44 153 C 70 137 102 142 128 161 C 154 142 186 137 212 153 L 212 217 C 183 209 152 214 128 231 C 104 214 73 209 44 217 Z"]]/* end fox paths */;
  const ns='http://www.w3.org/2000/svg';
  const node=(parent,name,attrs={})=>{
    const part=document.createElementNS(ns,name);
    for(const [key,value] of Object.entries(attrs))part.setAttribute(key,value);
    parent.append(part);
    return part;
  };
  function mount(slot){
    const picture=node(slot,'svg',{viewBox:'0 0 256 256','aria-hidden':'true',focusable:'false',class:'foxArt'});
    const head=node(picture,'g',{class:'foxHead'});
    // Ears, brow, cheeks, eyes, headband, cushions and nose move together.
    paths.slice(0,9).forEach(([fill,d],i)=>node(i===8?picture:head,'path',{fill,d,class:i===4?'foxEyes':'foxPart'}));
    for(let i=0;i<5;i++){
      const h=[24,38,54,38,24][i],w=i===2?20:17;
      node(picture,'rect',{class:'foxBar foxBar'+i,x:128+(i-2)*28-w/2,y:190-h/2,width:w,height:h,rx:w/2,fill:'#003a31'});
    }
    node(picture,'path',{class:'foxDream',fill:'none',stroke:'#ffce72','stroke-width':10,'stroke-linecap':'round',
      'stroke-linejoin':'round',d:'M 101 16 H 128 L 101 41 H 128'});
  }
  let bound,heard=false;
  const root=document.documentElement;
  function paint(next){
    if(root.dataset.fox!==next)root.dataset.fox=next;
  }
  function sync(e){
    if(e&&e.target!==bound)return;
    if(e&&['emptied','ended','error','loadstart'].includes(e.type))heard=false;
    if(bound.error||bound.ended||!bound.getAttribute('src'))return paint('idle');
    if(bound.paused)return paint(heard?'sleeping':'idle');
    if(bound.seeking||bound.readyState<3||e?.type==='waiting'||e?.type==='play')return paint('idle');
    if(e?.type==='playing'||e?.type==='seeked')heard=true;
    paint(heard?'listening':'idle');
  }
  const events=['playing','play','pause','ended','emptied','loadstart','error','waiting','seeking','seeked'];
  function watch(media){
    if(bound===media)return;
    if(bound)for(const name of events)bound.removeEventListener(name,sync);
    bound=media;heard=false;
    for(const name of events)media.addEventListener(name,sync);
    paint('idle');
  }
  const visibility=()=>root.classList.toggle('foxHidden',document.hidden);
  document.addEventListener('visibilitychange',visibility);
  visibility();
  document.querySelectorAll('.foxSlot').forEach(mount);
  return {watch,mount};
})();
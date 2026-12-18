'use strict';
// The portrait module draws with solid paths, circles and a square background.
// Fail the build if an illustration uses an unsupported SVG primitive.
const fs=require('node:fs'),path=require('node:path');
const art=require('../app/portraits.js');
function vector(svg){
  const items=[];
  const rest=svg.replace(/^<svg [^>]*>|<\/svg>$/g,'').replace(/<(rect|circle|path) ([^>]+)\/>/g,(_,type,attributes)=>{
    const a=Object.fromEntries([...attributes.matchAll(/([a-z]+)="([^"]+)"/g)].map(m=>[m[1],m[2]]));
    let d=a.d;
    if(type==='rect')d='M0 0H100V100H0Z';
    if(type==='circle'){
      const x=Number(a.cx),y=Number(a.cy),r=Number(a.r);
      d=`M${x-r} ${y}a${r} ${r} 0 1 0 ${r*2} 0a${r} ${r} 0 1 0 ${-r*2} 0Z`;
    }
    if(!d||!/^[\dMmQqAaLlCcVvHhZz .,-]+$/.test(d)||!/^#[\da-f]{6}$/i.test(a.fill))throw Error(attributes);
    let part=`<path android:fillColor="${a.fill}" android:pathData="${d}"/>`;
    if(a.transform){
      const [,x,y,scale]=a.transform.match(/^translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)$/);
      part=`<group android:translateX="${x}" android:translateY="${y}" android:scaleX="${scale}" android:scaleY="${scale}">${part}</group>`;
    }
    items.push(part);return '';
  });
  if(rest||!items.length)throw Error('Unsupported portrait '+rest);
  return '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="128dp" android:height="128dp" android:viewportWidth="100" android:viewportHeight="100">\n'+items.join('\n')+'\n</vector>';
}
if(require.main===module){
  const out=process.argv[2];
  const draw=path.join(out,'res','drawable');
  fs.mkdirSync(draw,{recursive:true});
  // Keep the foreground inside the mask on round and square launchers.
  const adaptive=path.join(out,'res','drawable-anydpi-v26');
  fs.mkdirSync(adaptive,{recursive:true});
  const ns='xmlns:android="http://schemas.android.com/apk/res/android"';
  const fox=fs.readFileSync(path.join(__dirname,'../app/pagewave.svg'),'utf8')
    .replace(/<title>.*?<\/title>/,'').replace(/>\s+</g,'><').trim();
  const parts=fox.match(/<path [^>]+\/>/g);
  if(parts.length!==12)throw Error('Check mascot layers');
  for(const [name,layer] of Object.entries({head:[0,1,2,3,5,6,7],eyes:[4],book:[8]})){
    const svg='<svg viewBox="0 0 256 256">'+layer.map(i=>parts[i]).join('')+'</svg>';
    fs.writeFileSync(path.join(draw,'fox_'+name+'.xml'),vector(svg).replaceAll('="100"','="256"'));
  }
  const foreground=vector(fox).replaceAll('="100"','="256"')
    .replace('<path ', '<group android:pivotX="128" android:pivotY="128" android:scaleX="0.69" android:scaleY="0.69"><path ')
    .replace('</vector>','</group></vector>');
  fs.writeFileSync(path.join(draw,'fox.xml'),foreground);
  fs.writeFileSync(path.join(draw,'launcher.xml'),'<bitmap '+ns+' android:src="@drawable/icon"/>');
  fs.writeFileSync(path.join(adaptive,'launcher.xml'),'<adaptive-icon '+ns+'><background><shape android:shape="rectangle"><solid android:color="#003a31"/></shape></background><foreground android:drawable="@drawable/fox"/></adaptive-icon>');
  // Notification icons use only alpha. Cut the waveform out of a small open book.
  fs.writeFileSync(path.join(draw,'playing.xml'),'<vector '+ns+' android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">'+
    '<path android:fillColor="#ffffffff" android:fillType="evenOdd" android:pathData="M2 11a10 10 0 0 1 20 0h-2a8 8 0 0 0-16 0Z M1 10h3v6H1Z M20 10h3v6h-3Z M5 10Q8 9 12 12Q16 9 19 10V21Q16 20 12 23Q8 20 5 21Z M7 14h2v4H7Z M11 13h2v7H11Z M15 14h2v4H15Z"/></vector>');
  const cases=[];
  for(const [key,svg] of Object.entries(art)){
    fs.writeFileSync(path.join(draw,'face_'+key+'.xml'),vector(svg));
    cases.push(`case "${key}": return R.drawable.face_${key};`);
  }
  fs.writeFileSync(path.join(out,'gen','Faces.java'),`package app.pagewave.tv;
final class Faces {
    static int drawable(String key) {
        switch(key) {
            ${cases.join('\n            ')}
            default: return R.drawable.face_library;
        }
    }
}`);
}
module.exports=vector;

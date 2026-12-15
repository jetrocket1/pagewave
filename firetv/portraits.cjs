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

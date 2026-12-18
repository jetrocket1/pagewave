import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs';

// Use an isolated, warm WebView profile and synthetic books. Never read the installed library.
const root='build/preview/', dir=root+'test-perf/';
mkdirSync(dir,{recursive:true});
for(const count of [34,340]){
  const books=Array.from({length:count},(_,i)=>({
    id:'book-'+i,title:'Volume '+(i+1),series:'Series '+Math.floor(i/5),volume:i%5+1,
    author:'Author '+i%25,narrator:'Voice '+i%17,shelves:[],done:false,
    pos:i===0?150:0,played:i===0?Date.now():0,added:i,duration:54000,
    tracks:[{name:'Volume '+i,seconds:54000,src:'https://stream.pagewave.invalid/'+i,
      chapters:Array.from({length:54},(_,j)=>({start:j*1000,title:'Chapter '+(j+1)+' of the audiobook'}))}]
  }));
  const fixture={householdVersion:1,owner:{id:'owner',name:'Reader',avatar:'library'},members:[],
    library:{books,current:books[0].id,scanOnLaunch:false,autoUpdates:false,startView:'home'}};
  const runs=[];
  for(let n=0;n<4;n++){
    writeFileSync(dir+'library.json',JSON.stringify(fixture));
    const start=Date.now();
    const child=spawnSync(root+'Pagewave.exe',['perf'],{windowsHide:true,timeout:30000});
    assert.equal(child.status,0,String(child.error||'Check build/preview/failure.txt'));
    const path=root+'performance.json';
    assert.ok(statSync(path).mtimeMs>=start-10,'No new performance report');
    const {launch,metrics}=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
    assert.equal(metrics.count,count);
    assert.equal(metrics.reachable,true,'Last cover must scroll into view and accept keyboard focus');
    delete metrics.reachable;
    assert.equal(metrics.hits,books.filter(b=>b.title.startsWith('Volume 1')).length);
    assert.equal(metrics.filtered,books.filter(b=>b.author==='Author 1').length);
    const backup=JSON.parse(readFileSync(dir+'before-restore.json','utf8').replace(/^\uFEFF/,''));
    assert.equal(backup.library.books[0].pos,169,'Backup must include the last queued save');
    const snapshot=JSON.parse(readFileSync(dir+'library.json','utf8').replace(/^\uFEFF/,''));
    assert.equal(snapshot.library.books[0].pos,170);
    if(n)runs.push({launch,...metrics});
  }
  const medians=Object.fromEntries(Object.keys(runs[0]).map(k=>[k,+runs.map(r=>r[k]).sort((a,b)=>a-b)[1].toFixed(1)]));
  console.log('Warm medians (ms and counts)',medians);
}

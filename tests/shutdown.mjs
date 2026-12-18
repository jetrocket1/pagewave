import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,statSync} from 'node:fs';

// Exercise the real WebView message bridge, close handler and disk snapshot.
// Only the remote Audiobookshelf responses are simulated by the test binary.
for(const mode of ['idle','progress','busy','page','conflict','error','offline']){
  const start=Date.now();
  const child=spawnSync('build/preview/Pagewave.exe',['shutdown',mode],{windowsHide:true,timeout:20000});
  assert.equal(child.status,0,mode+' failed '+(child.error||''));
  const path='build/preview/shutdown-'+mode+'.json';
  assert.ok(statSync(path).mtimeMs>=start-10,'Missing fresh shutdown report');
  const result=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
  const book=result.snapshot.library.books[0];
  assert.equal(result.mode,mode);
  assert.equal(result.reads,mode==='idle'?0:1);
  const pushed=mode==='progress'||mode==='busy';
  assert.equal(result.writes,pushed?1:0);
  assert.equal(result.pages,mode==='page'?1:0);
  assert.equal(book.pos,mode==='idle'||mode==='page'?5:17);
  assert.equal(book.absBase.pos,pushed?17:5);
  if(mode==='page')assert.equal(book.reader.pageBase,12000);
  if(mode==='conflict')assert.equal(book.absConflict.pos,23);
  if(mode==='offline')assert.ok(result.ms>=1100);
  assert.ok(result.ms<(mode==='offline'?2200:1100),mode+' waited '+result.ms+' ms');
  console.log('PASS',mode,result.ms+' ms');
}

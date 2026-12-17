'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {decide,suggest,server}=require('../app/audiobookshelf');
test('finish dates require a choice on first mismatch and after independent edits',()=>{
  const {dateDecision}=require('../app/audiobookshelf');
  const a='2024-02-29',b='2024-03-01',c='2025-01-02';
  assert.equal(dateDecision(a,b),'conflict');
  assert.equal(dateDecision(a,b,c),'conflict');
  assert.equal(dateDecision(a,b,a),'pull');
  assert.equal(dateDecision(a,b,b),'push');
  assert.equal(dateDecision(a,a),'equal');
  assert.equal(dateDecision('',a),'pull');
  assert.equal(dateDecision(a,'',a),'conflict');
});
test('Only a primary EPUB with a safe file identifier can be imported',()=>{
  const {primaryEpub}=require('../app/audiobookshelf');
  assert.equal(primaryEpub({ebookFile:{ino:22,metadata:{ext:'.EPUB'}}}),'22');
  assert.equal(primaryEpub({ebookFile:{ino:'../foo',ebookFormat:'epub'}}),'');
  assert.equal(primaryEpub({ebookFile:{ino:22,ebookFormat:'pdf'}}),'');
  assert.equal(primaryEpub({ebookFileFormat:'epub'}),'');
});
test('Player save mark only confirms an acknowledged matching position',()=>{
  const {saveState}=require('../app/audiobookshelf');
  const b={pos:23,done:false};
  assert.equal(saveState(b),'');
  b.absBase={...b,revision:'sent'};
  assert.equal(saveState(b),'synced');
  b.pos=29;
  assert.equal(saveState(b),'pending');
  assert.equal(saveState(b,'network'),'paused');
  b.absConflict={pos:11};
  assert.equal(saveState(b,'network'),'conflict');
  delete b.absConflict;b.absUnavailable=true;
  assert.equal(saveState(b),'unavailable');
});
const at=(pos,done=false)=>({pos,done});
const title={title:'An Island',author:'R. Jones',tracks:[{name:'Chapter 1.m4b'}],duration:900};
test('Audiobookshelf migration suggests only unambiguous recording matches',()=>{
  const local={...title,title:'An ISLAND!',tracks:[{name:'Renamed.m4b'}]};
  assert.equal(suggest([title],[local])[0],local);
  assert.equal(suggest([title],[{...local,author:'Different author'}])[0],null);
  assert.equal(suggest([title],[{...local,duration:911}])[0],null);
  assert.equal(suggest([title],[local,{...local}])[0],null);
  assert.deepEqual(suggest([title,title],[local]),[null,null]);
  assert.equal(suggest([{...title,title:'Changed title'}],[title])[0],title);
  assert.equal(suggest([{...title,remote:'new'}],[{...title,remote:'another user'}])[0],null);
});
test('First sync preserves local-only positions and protects existing server progress',()=>{
  assert.equal(decide(at(10),at(0)),'push');
  assert.equal(decide(at(0),at(13)),'pull');
  assert.equal(decide(at(12),at(11)),'conflict');
  assert.equal(decide(at(12),at(12.01)),'equal');
  assert.equal(decide(at(0,true),at(21)),'conflict');
});
test('Deliberate rewinds and replay are distinct from conflicting updates',()=>{
  assert.equal(decide(at(5),at(20),at(20)),'push');
  assert.equal(decide(at(20),at(5),at(20)),'pull');
  assert.equal(decide(at(30),at(10),at(20)),'conflict');
  assert.equal(decide(at(1),at(50,true),at(50,true)),'push');
  assert.equal(decide(at(20),at(0),{...at(20),revision:'1'}),'conflict');
  assert.equal(decide(at(20),at(0,true),at(20)),'pull');
});
test('Never treat malformed server data as a reset',()=>{
  assert.throws(()=>server({currentTime:-1,isFinished:false,lastUpdate:1},100));
  assert.throws(()=>server({currentTime:15},100));
  assert.throws(()=>server({lastUpdate:1,isFinished:false},100));
  assert.deepEqual(server({currentTime:0,isFinished:true,lastUpdate:100},42),{...at(42,true),revision:'100',played:100});
});

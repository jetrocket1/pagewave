'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const replica=require('../app/rating-sync');
const rev='a'.repeat(16),newRev='b'.repeat(16);
function device(data,send){
  const outcomes=[];
  let user='owner';
  const api=replica({scope:()=>user,items:()=>data,read:b=>b,write:(b,value)=>{
    const id=b.id;
    for(const k of Object.keys(b))delete b[k];
    Object.assign(b,{id,...value});
  },send,notify:ok=>outcomes.push(ok)});
  return {...api,outcomes,leave(){user=null;}};
}
test('different scores require a choice and local wins only against the reviewed revision',async()=>{
  for(const local of [true,false]){
    const b={id:'x',score:4.75};
    let requests=0;
    const d=device([b],async rows=>{
      if(++requests===1)return {rows:[[20,rev,true]]};
      assert.deepEqual(rows,[['x',local?19:20,20,rev]]);
      return {rows:[[local?19:20,newRev,false]]};
    });
    await d.sync();
    assert.equal(b.score,4.75);assert.equal(b.other.score,5);
    await d.choose(b,local);
    assert.equal(b.score,local?4.75:5);assert.equal(b.other,undefined);
    assert.deepEqual(d.outcomes,[true,true]);
  }
});
test('a failed request keeps an offline clear, and an old account response is ignored',async()=>{
  const b={id:'x',score:0,base:4.5,rev};
  const d=device([b],async()=>{throw Error();});
  await d.sync();assert.deepEqual(d.outcomes,[false]);assert.equal(b.base,4.5);
  const switched=device([b],async()=>{switched.leave();return {rows:[[21,newRev,true]]};});
  await switched.sync();assert.equal(b.other,undefined);
});
test('a later edit survives a reply in flight and is sent against the new revision',async()=>{
  const b={id:'x',score:4};
  let n=0;
  const d=device([b],async rows=>{
    if(!n++){b.score=4.5;return {rows:[[16,rev,false]]};}
    assert.deepEqual(rows,[['x',18,16,rev]]);return {rows:[[18,newRev,false]]};
  });
  await d.sync();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(b.score,4.5);assert.equal(b.rev,newRev);assert.equal(n,2);
});
test('a 34-book library stays inside the small request limit',async()=>{
  const list=Array.from({length:34},(_,i)=>({id:String(i),score:0}));
  const sizes=[];
  await device(list,async rows=>{sizes.push(rows.length);return {rows:rows.map(()=>[0,'',false])};}).sync();
  assert.deepEqual(sizes,[16,16,2]);
});

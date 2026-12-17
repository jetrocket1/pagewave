const test=require('node:test');
const assert=require('node:assert/strict');
const {nextPart}=require('../app/welcome.js');
const part=(id,title)=>({id,title,series:'Red Rising (GraphicAudio)',author:'Pierce Brown'});
const one=part('1','Morning Star (Part 1 of 2) (Dramatized Adaptation)');
const two=part('2','Morning Star (2 of 2) (Dramatized Adaptation)');

test('continue the matching GraphicAudio recording only',()=>{
  assert.equal(nextPart(one,[two,one]),two);
  assert.equal(nextPart(two,[one,two]),undefined);
  for(const change of [{author:'Another writer'},{series:'Another series'},{done:true},{dnf:true},
    {stale:true},{title:'Morning Star (Part 2 of 3)'},{title:'Iron Gold (2 of 2)'}])
    assert.equal(nextPart(one,[{...two,...change}]),undefined);
  assert.equal(nextPart(one,[two,{...two,id:'other'}]),undefined);
});

test('title groups can continue through later parts, without skipping gaps',()=>{
  const b=part('9','Night [Graphic Audio] Pt. 9/10');
  const c=part('10','Night (10 of 10)');
  assert.equal(nextPart(b,[c]),c);
  assert.equal(nextPart(part('1','Night Part 1'),[c]),undefined);
  assert.equal(nextPart(part('1','Night Disc 1'),[c]),undefined);
  const ordinary=n=>({...part(String(n),'Night Part '+n),series:'Ordinary'});
  assert.equal(nextPart(ordinary(1),[ordinary(2)]),undefined);
});

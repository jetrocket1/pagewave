const test=require('node:test'),assert=require('node:assert/strict'),w=require('../app/welcome');
test('home greetings and tones respect local time and hide private preferences',()=>{
  assert.equal(w.greeting('Lee',12),'Good afternoon, Lee');
  assert.equal(w.greeting('',18),'Good evening');
  assert.deepEqual(w.profile({tone:'unknown',secret:'hidden'},'Lee'),{nickname:'Lee',tone:'Cosy',room:'day',night:false});
  assert.equal(new Set(w.tones.map(t=>w.line(t,{pos:1,duration:3}))).size,4);
  assert.match(w.line('Cosy',{pos:2,played:1},259200001),/3 days/);
});

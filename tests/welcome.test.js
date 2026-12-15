const test=require('node:test'),assert=require('node:assert/strict'),w=require('../app/welcome');
const h=require('../app/habits');
test('routines use measured listening time and speed-adjusted chapter boundaries',()=>{
  const b={id:'a',pos:0,duration:3600,tracks:[{seconds:3600,chapters:[{start:600}]}]};
  assert.equal(h.fit([b],5,1),undefined);assert.equal(h.fit([b],5,2).seconds,300);
  const a={};h.learnTimer(a,15);assert.equal(h.usual(a),0);h.learnTimer(a,15);assert.equal(h.usual(a),15);
  const end=new Date(2025,10,1,19,30).getTime();
  h.note(a,b,2,end);h.note(a,b,3,end+3000);assert.equal(h.typical(a),19);assert.equal(a.run.length,5);
  h.note(a,b,4,end+310000);assert.equal(a.run.length,4);
});
test('home greetings and tones respect local time and hide private preferences',()=>{
  assert.equal(w.greeting('Lee',12),'Good afternoon, Lee');
  assert.equal(w.greeting('',18),'Good evening');
  assert.deepEqual(w.profile({tone:'unknown',secret:'hidden'},'Lee'),{nickname:'Lee',tone:'Cosy',room:'day',night:false});
  assert.equal(new Set(w.tones.map(t=>w.line(t,{pos:1,duration:3}))).size,4);
  assert.match(w.line('Cosy',{pos:2,played:1},259200001),/3 days/);
});

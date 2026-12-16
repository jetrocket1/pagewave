const test=require('node:test'),assert=require('node:assert/strict'),w=require('../app/welcome');
const wrapped=require('../app/wrapped');
test('Wrapped filters by month and preserves days without detailed history',()=>{
  const books=[{id:'1',title:'One',author:'A',narrator:'N',series:'Ocean'}],activity={days:{'2026-01-31':70,'2026-02-01':40,'2025-02-01':2},completed:{1:{2026:'2026-02-01'}}};
  h.note(activity,books[0],10,new Date(2026,1,1,8).getTime());
  const m=wrapped.report(activity,books,'2026-02');
  assert.deepEqual([m.total,m.weekday,m.hour,m.author,m.narrator,m.world,m.finished,m.longest],[40,'Sunday','08:00','A','N','Ocean',1,10]);
  const y=wrapped.report(activity,[],'2026');
  assert.equal(y.total,110);assert.equal(y.author,'—');assert.equal(y.timeline[0].completed[0],'Book removed');
  assert.equal(wrapped.report({},books,'2026').timeline.length,0);
});
const c=require('../app/celebrate');
test('passport counts distinct volumes and genres and skips a finished sequel',()=>{
  const books=['Fantasy','SF','Horror'].map((genre,i)=>({genre,series:'a',volume:i+1,id:String(i),title:'T'+i,done:i<2}));
  assert.equal(c.next(books[0],books),books[2]);
  const activity={completed:{0:{2024:'a',2025:'b'}},records:{a:{books:{0:3600,1:60,2:60},fast:1800,max:3600,hours:[1800]}}};
  assert.equal(c.badges(activity,books).filter(a=>a[2]>=1).length,5);
  activity.completed[1]={2025:'a'};
  assert.ok(c.badges(activity,books).every(a=>a[2]>=1));
  assert.ok(c.badges({},books).every(a=>a[2]===0));
});
test('handoff is recent, private to other devices and never offered over a conflict',()=>{
  const b={played:Date.now(),pos:20,duration:50,handoff:{from:'Fire TV',device:'a'}};
  assert.equal(w.handoff(b),'Fire TV');assert.equal(w.handoff(b,'a'),'');
  assert.equal(w.handoff(b,'b'),'Fire TV');assert.equal(w.handoff({...b,handoff:null},'a'),'Windows');
  for(const change of [{played:1},{done:true},{dnf:true},{absConflict:{}},{progressHidden:true},{pos:0}])
    assert.equal(w.handoff({...b,...change}),'');
});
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

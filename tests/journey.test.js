'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const J=require('../app/insights');
const Habits=require('../app/habits');
const book={id:'id',duration:144000,series:'An archipelago',title:'Shelter',volume:1,genre:'Adventure',narrator:'Sasha',pos:900,rating:5,speed:1.5};
const second={...book,id:'next',title:'A cove',volume:2,done:true,rating:6};
const end=new Date(2024,1,29,21).getTime();
const make=()=>({days:{'2024-02-29':60},goals:{2024:{hours:20}},completed:{id:{2024:'2024-03-03'}}});
test('legacy time stays in charts without fabricated session values',()=>{
  const r=J.report(make(),[book],2024,new Date(2024,2,5));
  assert.equal(r.months.flatMap(m=>m.days).length,366);
  assert.equal(r.weekdays[3],60);assert.equal(r.session,null);assert.equal(r.speed,null);
  assert.equal(r.meanDays,null);assert.equal(r.ratings[19].length,1);
  assert.equal(r.forecast.hours,60/3600*366/65);
});
test('speed is time weighted and session breaks do not add time',()=>{
  const a=make();
  Habits.note(a,book,10,end,1);Habits.note(a,book,5,end+5000,2);
  Habits.note(a,book,10,end+400000,1.5);
  Habits.note(a,book,5,end+405000,1,'Connect');
  Habits.note(a,book,0,end+410000);
  const r=J.report(a,[book],2024);
  assert.equal(r.visits.length,3);assert.equal(r.session,10);assert.equal(r.saved,10);
  assert.equal(r.meanDays,4);assert.equal(r.genres[0].value,30);
  assert.equal(r.devices[0].value,25);assert.equal(r.narrators[0].name,'Sasha');
  assert.equal(r.hours[21],30);
});
test('pace uses wall time over a rolling 28 days and omits DNF and finishes',()=>{
  const a=make(),v=J.outlook([book,second,{...book,id:'third',dnf:true,series:''}],a,1,new Date(end));
  assert.equal(v.pace,60/28);assert.equal(v.backlog,95400);
  assert.equal(v.groups[0].done,1);assert.equal(v.groups[0].average,5.5);
  assert.equal(J.outlook([book],a,1,new Date(2025,1,1)).groups[0].eta,null);
});
test('trophies come from recorded completions and ignore reset finishes',()=>{
  const a=make();const books=[book,second];
  assert.equal(J.milestones(a,books)[1][2],0);
  assert.equal(J.milestones(a,books)[5][2],1);
  a.completed.next={2024:'2024-03-14'};
  assert.equal(J.milestones(a,books)[1][2],1);
  a.completed={};assert.equal(J.milestones(a,books)[5][2],0);
});

test('quarter scores keep their own bucket, distinct from exceptional',()=>{
  const r=J.report(make(),[{...book,rating:5.75}],2024,new Date(2024,2,5));
  assert.equal(r.ratings[22].length,1);
  assert.equal(r.ratings[23].length,0);
});

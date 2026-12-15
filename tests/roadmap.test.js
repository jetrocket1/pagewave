const test=require('node:test'),assert=require('node:assert/strict');
const {sessionEnd}=require('../app/library.js'),{visibleLinks}=require('../app/codex.js');
test('Session stops use the last full chapter at playback speed, with a timed fallback',()=>{
  const b={duration:1800,pos:120},parts=[{at:0},{at:600},{at:900}];
  assert.deepEqual(sessionEnd(b,parts,1,10),{end:600,boundary:true});
  assert.deepEqual(sessionEnd(b,parts,1.5,10),{end:900,boundary:true});
  assert.deepEqual(sessionEnd(b,parts,.5,10),{end:420,boundary:false});
  assert.deepEqual(sessionEnd(b,parts,2,90),{end:1800,boundary:true});
});
test('Relationships observe the reading cutoff within paragraphs and sections',()=>{
  const a={section:1,index:2,offset:30,label:'friends'},b={section:2,index:0,offset:0,label:'rivals'};
  assert.deepEqual(visibleLinks({links:[a,b]},{section:1,index:2,offset:29}),[]);
  assert.deepEqual(visibleLinks({links:[a,b]},a),[a]);
  assert.deepEqual(visibleLinks({links:[a,b]},b),[a,b]);
});

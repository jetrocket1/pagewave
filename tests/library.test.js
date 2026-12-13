const {test}=require('node:test');
const assert=require('node:assert/strict');
const lib=require('../app/library');
function track(name,fields={}){
  return {name,src:'file:///F/'+name+'.mp3',dir:'F',folder:'Novel',ext:'.mp3',seconds:45,chapters:[],...fields};
}
test('untagged parts are grouped in natural order',()=>{
  const [b]=lib.group(['Chapter 10','Chapter 1','Chapter 2'].map(t=>track(t)));
  assert.equal(b.title,'Novel');
  assert.deepEqual(b.tracks.map(t=>t.name),['Chapter 1','Chapter 2','Chapter 10']);
  assert.equal(b.duration,135);
  assert.deepEqual(lib.chapters(b).map(c=>c.at),[0,45,90]);
  assert.equal(lib.locate(b,45).i,1);
  assert.equal(lib.locate(b,92).time,2);
});
test('standalone M4Bs, distinct albums and explicit grouping',()=>{
  const a=track('01',{album:'A'}),b=track('02',{album:'B'}),c=track('03',{album:'B',ext:'.m4b'});
  assert.equal(lib.group([a,b,c]).length,3);
  assert.equal(lib.group([a,b,c],'combine').length,1);
  assert.equal(lib.group([a,{...b,album:'A'}],'separate').length,2);
});
test('chapters use cumulative file offsets and preserve untitled introductions',()=>{
  const tracks=[track('First'),track('Second',{chapters:[{start:3,title:'Interlude'},{start:20,title:'Return'}]})];
  assert.deepEqual(lib.chapters({tracks}).map(c=>c.at),[0,45,48,65]);
});

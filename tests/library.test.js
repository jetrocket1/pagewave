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
test('series names prevent separate volumes from being merged as chapters',()=>{
  const books=lib.group(['North, Book 10 - Snow','North, Book 2 - Wind','North, Book 1.5 - Rain'].map(t=>track(t)));
  assert.equal(books.length,3);
  books[2].done=true;
  const [series]=lib.seriesGroups(books);
  assert.deepEqual(series.books.map(b=>b.volume),[1.5,2,10]);
  assert.equal(series.next.volume,2);
});
test('series tags, folder names, title suffixes and manual overrides',()=>{
  const books=lib.group([track('Snow',{series:'River',volume:'3'}),track('Wind (River #2)'),track('Rain',{folder:'Book 1 - Rain',dir:'C:\\Authors\\River\\Book 1 - Rain'})]);
  books.push(...lib.group([track('River - 04 - Spring')]));
  assert.deepEqual(lib.seriesGroups(books)[0].books.map(b=>b.volume),[1,2,3,4]);
  books[0].series='';books[0].seriesEdited=true;lib.detectSeries(books[0]);
  assert.equal(books[0].series,'');
});
test('elapsed listening time excludes seek jumps and accounts for speed',()=>{
  const sample={position:4,time:2000,rate:2};
  assert.equal(lib.listeningDelta(sample,8,4000),2);
  assert.equal(lib.listeningDelta(sample,44,4000),0);
  assert.equal(lib.listeningDelta(sample,2,4000),0);
  assert.equal(lib.listeningDelta(sample,4,9000),0);
});
test('EPUB search uses literal phrases and keeps section and word anchors',()=>{
  const doc={sections:[{blocks:[{text:'A.B is not Axb. A.B again!',at:0}]},{blocks:[{text:'Here is a.b   again!',at:6}]}]};
  const hits=Array.from(lib.findPassages(doc,'a.b'));
  assert.deepEqual(hits.map(h=>[h.section,h.word]),[[0,0],[0,4],[1,8]]);
  assert.deepEqual(Array.from(lib.findPassages(doc,'A.B again!')).map(h=>h.word),[4,8]);
  assert.deepEqual(Array.from(lib.findPassages(doc,'  ')),[]);
});
test('Listen from a passage reverses the chapter mapping and respects manual alignment',()=>{
  const doc={words:200,sections:[{start:0,end:120},{start:120,end:200}]};
  const b={reader:{},duration:100};
  assert.equal(lib.timeForWord(doc,b,[{at:0},{at:70}],1,160),85);
  assert.equal(lib.timeForWord(doc,b,[{at:0}],1,160),80);
  b.reader.shift=1;
  assert.equal(lib.timeForWord(doc,b,[{at:0}],1,160),50);
});
test('split activity at local midnight, with streaks across years and missed days',()=>{
  const days={};
  lib.addListening(days,5,new Date(2027,0,1,0,0,2).getTime());
  assert.deepEqual(days,{'2026-12-31':3,'2027-01-01':2});
  assert.deepEqual(lib.streaks(days,new Date(2027,0,2)),{current:2,longest:2});
  assert.deepEqual(lib.streaks(days,new Date(2027,0,3)),{current:0,longest:2});
});

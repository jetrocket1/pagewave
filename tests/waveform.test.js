const test=require('node:test'),assert=require('node:assert/strict');
const {segments,columns,windowAt,timestamp}=require('../app/waveform.js');

test('only overlapping tiles of a chapter spanning multiple files are requested',()=>{
  const tracks=[{src:'part1',seconds:1210},{src:'part2',seconds:620}];
  const parts=segments(tracks,1190,40);
  assert.deepEqual(parts.map(x=>[x.src,x.tile,x.at,x.until]),[
    ['part1',1,600,1200],['part1',2,1200,1210],['part2',0,1210,1810]
  ]);
  assert.deepEqual(segments(tracks,600,600).map(x=>x.tile),[1]);
  assert.equal(segments(tracks,1210,120)[0].src,'part2');
});
test('amplitude follows the actual audio across tracks and distinguishes silence from missing data',()=>{
  const parts=[{at:0,until:1,levels:new Uint8Array(20).fill(10)},
    {at:1,until:2,levels:new Uint8Array(20).fill(0)}];
  assert.deepEqual([...columns(parts,0,3,3)],[10,0,-1]);
  assert.deepEqual([...columns(parts,.5,1,2)],[10,0]);
  assert.equal(columns(parts,0,2,1)[0],Math.sqrt(50));
});
test('fine seeking holds its time scale until playback leaves the window',()=>{
  const first=windowAt(7200,1);
  assert.deepEqual(first,{start:0,length:60,elapsed:1});
  assert.equal(windowAt(7200,59,first).start,0);
  assert.equal(windowAt(7200,60,first).start,30);
  assert.equal(windowAt(7200,7199).start,7140);
  assert.deepEqual(windowAt(42,14),{start:7,length:14,elapsed:7});
  assert.equal(windowAt(.5,.2).length,.5);
});
test('absolute jumps accept minutes, hours and tenths without confusing chapter numbers',()=>{
  assert.equal(timestamp(' 01:05:11.3 '),3911.3);
  assert.equal(timestamp('82:54'),4974);
  assert.equal(timestamp('0:00'),0);
  for(const invalid of ['12','-1:20','1:61','1:99:00','12:01.45','12:00x'])assert.equal(timestamp(invalid),null);
});

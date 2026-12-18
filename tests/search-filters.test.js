'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function loadFilters(){
  const values=new Map();
  const localStorage={getItem:key=>values.get(key),setItem:(key,val)=>values.set(key,val)};
  const code=fs.readFileSync(require.resolve('../app/requests.js'),'utf8');
  return vm.runInNewContext(code+'\nBookRequests',{localStorage});
}

test('narrator and exact catalogue runtime require evidence from that edition',()=>{
  const {runtimeMinutes,editionMatches}=loadFilters();
  assert.equal(runtimeMinutes(' 22:15 '),1335);
  for(const bad of ['22:60','0:00','2:3','-1:00','22.15'])assert.equal(runtimeMinutes(bad),null);
  const p={runtime:'22:15',narrator:'pacey'};
  const b={minutes:1335,narrator:'Steven Pacey'};
  assert(editionMatches(b,p));
  assert(!editionMatches({...b,minutes:1224},p));
  assert(!editionMatches({minutes:1335},p));
  assert(editionMatches({},{}));
});

test('prefer keeps order and unlabelled choices, strict filters use recording evidence only',()=>{
  const {recordingMatches}=loadFilters();
  const mp3={title:'Book_MP3_unabridged',confident:false};
  const unknown={title:'NotMP3 · narrator listed',confident:true};
  const first={title:'Book [M4B] unabridged',confident:true};
  const second={title:'Mixed editions .m4b abridged/unabridged',confident:true};
  const rows=Object.freeze([mp3,unknown,first,second]);
  assert.deepEqual(recordingMatches(rows,{}),rows);
  assert.deepEqual(recordingMatches(rows,{format:'prefer'}),[first,second,mp3,unknown]);
  assert.deepEqual(recordingMatches(rows,{format:'unknown'}),[unknown]);
  assert.deepEqual(recordingMatches(rows,{format:'MP3'}),[mp3]);
  assert.deepEqual(recordingMatches(rows,{strong:true,unabridged:true}),[first]);
  assert.deepEqual(recordingMatches(rows,{format:'M4B',strong:true}),[first,second]);
});

test('only recording preferences persist for the same listener',()=>{
  const {searchPreferences}=loadFilters();
  const listener={filterScope:'one'};
  const current=searchPreferences(listener);
  Object.assign(current.prefs,{format:'FLAC',strong:true,unabridged:true,runtime:'22:15',narrator:'Pacey'});
  current.save();
  const saved=searchPreferences(listener).prefs;
  assert.equal(saved.format,'FLAC');
  assert(saved.strong&&saved.unabridged);
  assert.equal(saved.narrator,'');
  assert.equal(saved.runtime,'');
  assert.equal(searchPreferences({filterScope:'two'}).prefs.format,'');
  assert.equal(searchPreferences({}).prefs.strong,false);
});

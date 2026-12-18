'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {journalEdit,journalClient}=require('../app/journal');
const m={id:'a'.repeat(32),at:62.375,created:42,note:'Hello',epub:'local',excerpt:'private',word:101,section:7};
test('journal wire format only contains audio anchor, identifiers and personal note',()=>{
  assert.deepEqual(journalEdit('put',m,'n'),{op:'put',nonce:'n',id:m.id,at:62375,created:42,note:'Hello'});
  assert.deepEqual(journalEdit('delete',m,'n'),{op:'delete',nonce:'n',id:m.id});
  assert.deepEqual(journalEdit('dnf',true,'n'),{op:'dnf',nonce:'n',value:true});
});
test('offline changes reuse the receipt and clear only after acknowledgement',async()=>{
  const b={id:'book',log:{pending:[journalEdit('put',m,'same')]}},sent=[];
  let online=false,user='owner';
  const api=journalClient({scope:()=>user,id:x=>x.id,items:()=>[b],read:x=>x.log,
    store(x,log){x.log=log;},apply(x,row){x.marks=row.marks;},status(){},
    async send({edit}){
      if(edit)sent.push(edit.nonce);
      if(!online)throw Error();
      return {journals:[edit?{marks:[edit],rev:'new'}:null]};
    }});
  await api.sync();assert.equal(b.log.pending.length,1);
  online=true;await api.sync();assert.equal(b.log.pending.length,0);
  assert.deepEqual(sent,['same','same']);assert.equal(b.marks[0].at,62375);
});
test('a profile switch prevents a previous response from changing this library',async()=>{
  let user='owner',changed=false;
  const api=journalClient({scope:()=>user,id:()=> 'book',items:()=>[{}],read:()=>({}),
    store(){changed=true;},apply(){changed=true;},status(){},
    async send(){user='guest';return {journals:[{dnf:true}]};}});
  await api.sync();assert.equal(changed,false);
});

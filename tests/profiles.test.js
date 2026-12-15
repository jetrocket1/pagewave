'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const P=require('../app/profiles');
function fixture(){
  const owner={books:[{id:'a',title:'Title',tracks:[{src:'audio'}],rating:6,pos:13,fav:true,
    reader:{epub:'ebook',word:417,characters:[{name:'Owner only'}]},bookmarks:[{at:10}]}],
    current:'a',shelves:[{name:'Owner only'}],activity:{days:{today:42}}};
  const root=P.open(owner),person={id:'b',name:'Listener'};
  root.members.push(person);
  return {owner,person,root};
}
test('migration keeps existing fields and isolates listener reading data',()=>{
  const {owner,person,root}=fixture();
  assert.equal(P.project(root,root.owner),owner);
  const profile=P.project(root,person),b=profile.books[0];
  assert.equal(b.reader.epub,'ebook');
  assert.equal(b.reader.characters,undefined);
  assert.equal(b.pos,0);
  assert.equal(profile.current,null);
  assert.equal(profile.activity,undefined);
  b.pos=4;b.reader.word=23;b.rating=2;b.tracks[0].src='other';
  P.commit(root,person,profile);
  assert.equal(person.items.a.tracks,undefined);
  const reopened=P.open(JSON.parse(JSON.stringify(root)));
  const copy=P.project(reopened,reopened.members[0]).books[0];
  assert.deepEqual([copy.pos,copy.rating,copy.reader.word,copy.tracks[0].src],[4,2,23,'audio']);
  assert.deepEqual([owner.books[0].pos,owner.books[0].rating,owner.books[0].reader.word],[13,6,417]);
});
test('shared metadata follows relinking, EPUB replacement and library removals',()=>{
  const {owner,person,root}=fixture();
  const profile=P.project(root,person);
  profile.books[0].reader.word=12;profile.books[0].pos=9;profile.current='a';profile.upNext=['a'];
  P.commit(root,person,profile);
  owner.books[0].tracks[0].src='new';owner.books[0].reader.epub='new';
  const b=P.project(root,person).books[0];
  assert.equal(b.pos,9);assert.equal(b.tracks[0].src,'new');assert.equal(b.reader.word,undefined);
  owner.books=[];
  assert.deepEqual(P.project(root,person).upNext,[]);
  assert.equal(P.project(root,person).current,null);
});

test('a selected library hides future additions, queue entries and bookcase references without deleting progress',()=>{
  const {owner,person,root}=fixture();
  person.prefs={current:'a',upNext:['a'],bookcase:{rows:[{items:[{book:'a'},{kind:'lamp'}]}]}};
  person.items={a:{pos:5}};
  person.allowed=[];
  const restricted=P.project(root,person);
  assert.equal(restricted.books.length,0);
  assert.equal(restricted.current,null);
  assert.equal(restricted.bookcase.rows[0].items.length,1);
  P.commit(root,person,restricted);
  owner.books.push({id:'later'});
  person.allowed=['a'];
  assert.deepEqual(P.project(root,person).books.map(b=>b.pos),[5]);
});

test('family rules exclude streams and hide attached EPUBs, guests leave no history',()=>{
  const {owner,person,root}=fixture();
  owner.books.push({id:'stream',remote:true},{id:'local',remote:true,offline:true});
  Object.assign(person,{child:true,audioOnly:true});
  assert.deepEqual(P.project(root,person).books,[]);
  person.allowed=['a','stream','local'];
  const child=P.project(root,person);
  assert.deepEqual(child.books.map(b=>b.id),['a','local']);
  assert.equal(child.books[0].reader,undefined);
  const guest={guest:true,allowed:['a']},session=P.project(root,guest);
  session.books[0].pos=42;
  P.commit(root,guest,session);
  assert.equal(P.project(root,guest).books[0].pos,0);
  assert.equal(owner.books[0].pos,13);
});

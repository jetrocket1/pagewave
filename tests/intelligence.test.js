'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const I=require('../app/intelligence');
const D=require('../app/discovery');
const Profiles=require('../app/profiles');
const a={id:'a',title:'Summer',author:'A. Vale',narrator:'Jo',series:'Seasons',volume:2,genre:'Epic fantasy',
  duration:4800,tracks:[{src:'file:///a.mp3',seconds:4800}],rating:6,reader:{epub:'file'},done:true};
const b={...a,id:'b',title:'Spring',volume:1,tracks:[{src:'file:///b.mp3',seconds:4800}],done:false};
test('editions match without merging file, text or listening state',()=>{
  const parts=[1,2].map(n=>({...a,id:String(n),title:'Summer (Part '+n+' of 2) (Dramatized Adaptation)',reader:null,pos:n}));
  const books=[a,...parts,{...a,id:'c',author:'A. Gray'},{...a,id:'d',workId:'own'}];
  const original=structuredClone(books);
  assert.deepEqual(I.works(books).map(v=>v.length),[3,1,1]);
  assert.equal(I.edition(parts[0]),'GraphicAudio · Part 1 of 2');
  assert.equal(I.title({title:'11/22/63'}),'11/22/63');
  assert.equal(I.hasEpub(parts[0]),false);
  assert.equal(I.hasEpub(a),true);
  assert.equal(I.works([{...a,author:''},{...b,title:a.title,author:''}]).length,2);
  assert.deepEqual(books,original);
});
test('related books and reading orders stay specific to their route',()=>{
  const books=[a,b,{...b,id:'c',title:'Storms',series:'Weather',publication:'2020-04-02'}];
  const plan={ids:['b','c','a'],extra:['c'],chrono:{a:1,b:2}};
  const ids=(...args)=>I.path(books,'Seasons',...args).map(v=>v.id);
  assert.deepEqual(ids(),['b','a']);
  assert.deepEqual(ids(plan),['b','c','a']);
  assert.deepEqual(ids(plan,'publication',{b:'2019-03-01'}),['b','c','a']);
  assert.deepEqual(ids(plan,'chronology'),['a','b','c']);
  assert.deepEqual(ids({...plan,extra:[]}),['b','a']);
});
test('countdowns use calendar days, ignore expired and invalid dates and prefer personal duplicates',()=>{
  const event={title:'Fall',series:'Seasons',author:'A. Vale',date:'2028-03-27'};
  const catalog=[event,{...event,date:'2028-03-24'},{...event,date:'2028-02-31'},
    {...event,title:'Stars',series:'Night',date:'2028-03-25',author:'Another, Friend'},
    {...event,title:'Other',series:'Dawn',author:'Another'}];
  const prefs={authors:['friend'],series:['seasons'],manual:[{...event,manual:true}]};
  const releases=I.calendar(catalog,prefs,'2028-03-25');
  assert.deepEqual(releases.map(e=>[e.title,e.days]),[['Stars',0],['Fall',2]]);
  assert.ok(releases[1].manual);
  assert.deepEqual(I.calendar(catalog,{},'2028-03-25'),[]);
  assert.deepEqual(I.calendar(catalog,prefs,'2028-03-25',true).map(e=>e.days),[-1]);
});
test('DNA respects explicit themes and DNF and sums listening from the selected profile',()=>{
  const books=[{...a,narrator:'Jo, Kit',themes:'Seasons, Water'},{...b,title:'Magic Castle',rating:1},{...b,id:'c',title:'Space',dnf:true}];
  const stats=I.dna(books,{records:{'2026-03-01':{books:{a:10,b:4},hours:[0,14]}}});
  assert.equal(stats.narrators[0].seconds,14);
  assert.equal(stats.narrators[1].seconds,10);
  assert.equal(stats.week[0],14);
  assert.equal(stats.hours[1],14);
  assert.deepEqual(stats.themes.map(x=>x.name),['Seasons','Water','Magic']);
  assert.equal(I.dna([b],{}).genres[0].seconds,0);
});
test('collections remain live and compose with smart shelf filters',()=>{
  for(const preset of ['epic','short','read','six'])assert.ok(D.matchesRule(a,D.ruleFrom({preset})));
  assert.equal(D.matchesRule({...b,done:true},D.ruleFrom({preset:'series'})),false);
  assert.ok(D.matchesRule(b,D.ruleFrom({preset:'series',match:'fantasy'})));
  assert.ok(!I.inCollection({...b,dnf:true},'series'));
  assert.ok(I.inCollection({...a,reader:null,absEpub:'ino'},'read'));
  assert.ok(!I.inCollection({...a,duration:0},'short'));
  assert.ok(I.inCollection({...a,editionLabel:'GraphicAudio'},'cast'));
  assert.ok(!D.ruleFrom({preset:'constructor'}).preset);
});
test('doctor reports conflicts, chapter gaps and damaged metadata without writing',()=>{
  assert.deepEqual(I.diagnose([a,b].map(x=>({...x,duration:1800}))),[]);
  assert.equal(I.diagnose([a])[0].kind,'Chapters');
  const books=[a,{...b,volume:2,tracks:a.tracks},{...a,id:'c',tracks:[{seconds:0,chapters:[{start:0,title:'Chapter 1'},{start:1,title:'Chapter 3'}]}]}];
  const before=structuredClone(books),report=I.diagnose(books);
  assert.deepEqual(new Set(report.map(x=>x.kind)),new Set(['Audio','Duplicates','Chapters','Metadata']));
  assert.ok(report.some(x=>x.reason.includes('jumps')));
  assert.deepEqual(books,before);
});
test('owner follows, manual edition choices and tags stay private',()=>{
  const root=Profiles.open({books:[{...a,workId:'secret',themes:'Wind'}],explore:{calendar:{authors:['Secret']}}});
  const person={id:'one'};
  const view=Profiles.project(root,person);
  assert.equal(view.books[0].workId,undefined);
  assert.equal(view.books[0].themes,undefined);
  assert.equal(view.explore,undefined);
  view.explore={routes:[]};
  Profiles.commit(root,person,view);
  assert.deepEqual(Profiles.project(root,person).explore,{routes:[]});
  assert.equal(root.library.explore.routes,undefined);
});

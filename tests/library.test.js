const {test}=require('node:test');
const assert=require('node:assert/strict');
const lib=require('../app/library');
test('long timelines find exact chapter boundaries without scanning the book',()=>{
  let reads=0;
  const chapters=Array.from({length:4096},(_,i)=>({get at(){reads++;return i*10;},seconds:10}));
  for(const pos of [0,9.999,10,16384,40959,40960]){
    reads=0;
    const range=lib.timeline(chapters,pos,40960,true);
    assert.equal(range.index,Math.min(4095,Math.floor(pos/10)));
    assert.ok(reads<=14);
  }
  assert.equal(lib.timeline([],0,30,false).index,-1);
});
test('smart resume only replays after a real break and keeps the saved position intact',()=>{
  const b={pos:42,pausedAt:1000};
  assert.equal(lib.resumePosition(b,300999,true),42);
  assert.equal(lib.resumePosition(b,301000,true),32);
  assert.equal(lib.resumePosition(b,301000,false),42);
  assert.equal(b.pos,42);
  assert.equal(lib.resumePosition({...b,pos:4},301000,true),0);
});
test('paragraph correction works both ways without seeking beyond the audio',()=>{
  const doc={sections:[{start:0,end:100}],words:100},chapters=[{at:0}];
  const b={reader:{correction:15},duration:100};
  assert.equal(lib.timeForWord(doc,b,chapters,0,50),35);
  assert.equal(lib.timeForWord(doc,b,chapters,0,1),0);
  b.reader.correction=-15;
  assert.equal(lib.timeForWord(doc,b,chapters,0,95),100);
});
test('stack follows the current volume, advances past finished and DNF, and keeps reading order',()=>{
  const items=[1,2,3,4,5].map(id=>({id,played:0}));
  const front=id=>lib.stackCovers(items,id)[0].id;
  assert.equal(front(),1);
  items[3].played=4;
  assert.equal(front(4),4);
  assert.equal(front('other'),4);
  items[3].done=true;
  assert.equal(front(4),5);
  items[4].dnf=true;
  items[0].done=true;
  assert.equal(front(4),2);
  items[1].played=3;
  assert.equal(front(2),2);
  items.forEach(b=>b.done=true);
  assert.equal(front(),4);
  assert.deepEqual(items.map(b=>b.id),[1,2,3,4,5]);
});
test('finish date edits move one completion, preserve replays and never change listening time',()=>{
  const a={days:{'2025-01-01':16},completed:{book:{2023:'2023-12-04',2025:'2025-03-04'}},earlier:['other']};
  const edit=d=>lib.changeFinishDate(a,'book',d,'2026-07-10');
  assert.ok(edit('2023-08-01'));assert.ok(edit('2026-07-11'));assert.ok(edit('2026-02-29'));
  assert.equal(lib.finishDate(a,'book'),'2025-03-04');
  assert.equal(edit('2024-02-29'),'');
  assert.deepEqual(a.completed.book,{2023:'2023-12-04',2024:'2024-02-29'});
  assert.equal(lib.readingYear(a,2024).finished.length,1);
  assert.equal(lib.readingYear(a,2025).finished.length,0);
  assert.equal(lib.changeFinishDate(a,'other','2024-01-01','2026-07-10'),'');
  assert.deepEqual(a.earlier,[]);
  assert.equal(lib.readingYear(a,2025).seconds,16);
});
test('an unmarked back catalogue never replaces the sequel to book four',()=>{
  const books=[8,5,2,4,1,3,6,7].map(volume=>({id:volume,series:'DCC',volume,done:volume===4}));
  const group=()=>lib.seriesGroups(books)[0];
  assert.equal(group().next.volume,5);
  assert.deepEqual(group().remaining.map(b=>b.volume),[5,6,7,8]);
  assert.equal(lib.stackCovers(group().books)[0].volume,5);
  books[1].dnf=true;
  assert.equal(group().next.volume,6);
  books[0].done=true;
  assert.equal(group().next,undefined);
  assert.equal(lib.stackCovers(group().books)[0].volume,8);
  assert.equal(books.find(b=>b.volume===1).done,false);
});
test('series stacks keep standalone matches, honour the shelf sort and order volumes numerically',()=>{
  const books=[{series:'Sea Glass',volume:10},{title:'West'},{series:'SEA  glass ',volume:2},
    {title:'East'},{series:'Other',volume:1},{series:'Sea Glass',volume:1.5}];
  assert.deepEqual(lib.seriesStacks(books),[[books[5],books[2],books[0]],[books[1]],[books[3]],[books[4]]]);
  assert.deepEqual(lib.seriesStacks(books.slice(0,2)),[[books[0]],[books[1]]]);
});
test('reading year handles leap days, repeat finishes, reset history and distinct lifetime books',()=>{
  const a={days:{'2024-02-29':5400,'2024-03-01':.5,'2023-12-31':100},earlier:['a','old'],
    completed:{a:{2023:'2023-12-31',2024:'2024-02-29'},b:{2024:'2024-02-29'},removed:{}}};
  const year=lib.readingYear(a,2024);
  assert.equal(year.months[1].days.length,29);
  assert.deepEqual(year.months[1].days[28].finishes.map(f=>f.id),['a','b']);
  assert.equal(year.active,1);
  assert.equal(year.seconds,5400.5);
  assert.equal(year.total,5500.5);
  assert.equal(year.distinct,3);
  assert.equal(lib.readingYear(a,2023).months[1].days.length,28);
  assert.equal(lib.readingYear({days:{},completed:{}},2026).finished.length,0);
});
test('All books keeps related volumes together with numeric and unknown book numbers',()=>{
  const books=[{title:'River'},...[10,8,null,1.5,1,2].map(volume=>({title:'Part '+volume,series:volume===1?' RIVER ':'River',volume})),{title:'Another book'}];
  assert.deepEqual(books.sort(lib.seriesOrder).map(b=>b.volume),[undefined,undefined,1,1.5,2,8,10,null]);
});
test('hiding from In progress preserves listening position and narrator tags',()=>{
  const [book]=lib.group([track('Book',{narrator:'Jo Rivers'})]);
  assert.equal(book.narrator,'Jo Rivers');
  assert.deepEqual(lib.narrators({narrator:'Jo Rivers, Pat Hill'}),['Jo Rivers','Pat Hill']);
  book.played=1;book.pos=8;
  assert.equal(lib.inProgress(book),true);
  book.progressHidden=true;
  assert.equal(lib.inProgress(book),false);
  assert.equal(book.pos,8);
});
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
  const parts=lib.chapters({tracks});
  assert.deepEqual(parts.map(c=>c.seconds),[45,3,17,25]);
  assert.deepEqual(lib.timeline(parts,48,90,true),{index:2,local:true,start:48,length:17,elapsed:0});
  assert.deepEqual(lib.timeline(parts,56,90,false),{index:2,local:false,start:0,length:90,elapsed:56});
  assert.equal(lib.timeline(parts,90,90,true).elapsed,25);
});
test('chapter time uses the book clock when there is just one track without markers',()=>{
  const parts=lib.chapters({tracks:[track('Only track')]});
  assert.deepEqual(lib.timeline(parts,30,45,true),{index:0,local:false,start:0,length:45,elapsed:30});
});
test('out-of-order and duplicate chapter markers cannot create a zero-length slider',()=>{
  const parts=lib.chapters({tracks:[track('Opening',{chapters:[{start:24.25},{start:0.05},{start:0.05},{start:24.25},{start:-1},{start:45}]})]});
  assert.deepEqual(parts.map(c=>[c.at,c.seconds]),[[0,24.25],[24.25,20.75]]);
  assert.equal(lib.timeline(parts,24.24,45,true).index,0);
  const r=lib.timeline(parts,30,45,true);
  assert.equal(r.start+r.elapsed,30);
});
test('chapter finish uses only the current chapter and real listening speed, including across midnight',()=>{
  const start=Date.UTC(2026,0,1,23,50);
  const parts=[{at:0,seconds:300},{at:300,seconds:1800},{at:2100,seconds:600}];
  const range=lib.timeline(parts,660,2700,true);
  assert.deepEqual(lib.chapterEstimate(range,1.5,start),{seconds:960,finish:Date.UTC(2026,0,2,0,6)});
  assert.equal(lib.chapterEstimate(range,0.5,start).seconds,2880);
  assert.equal(lib.chapterEstimate(range,3,start).seconds,480);
  assert.equal(lib.chapterEstimate(lib.timeline(parts,2100,2700,true),2,start).seconds,300);
  assert.equal(lib.chapterEstimate(lib.timeline(parts,2700,2700,true),2,start).seconds,0);
  assert.equal(lib.chapterEstimate(lib.timeline(parts,660,2700,false),1.5,start),null);
  assert.equal(lib.chapterEstimate(range,0,start),null);
});
test('name finder stops at the exact selection, newest paragraph first, with no later context',()=>{
  const text='Mira crossed the water. When Mira returned, the secret was out.';
  const doc={sections:[
    {blocks:[{text:'Mira brought a map.'},{text:'MIRANDA'}]},
    {blocks:[{text:'Mira & Mira’s sister.'},{text}, {get text(){throw Error('later block');}}]},
    {get blocks(){throw Error('later section');}}
  ]};
  const selection={section:1,index:1,offset:text.lastIndexOf('Mira'),name:'Mira'};
  const hits=[...lib.earlierPassages(doc,selection)];
  assert.deepEqual(hits.map(h=>h.text),['Mira crossed the water. When','Mira & Mira’s sister.','Mira brought a map.']);
  assert.deepEqual(hits.map(h=>h.matches.length),[1,2,1]);
  assert.deepEqual([...lib.earlierPassages(doc,{...selection,section:0,index:0,offset:0})],[]);
  assert.deepEqual([...lib.earlierPassages(doc,{...selection,offset:999})],[]);
});
test('name finder matches Unicode names and literal punctuation without partial words',()=>{
  const text="Joanne met ANN, Annette, D’Arcy  Jones, Zoe\u0308 and A.B. AxB";
  const doc={sections:[{blocks:[{text},{text:'now'}]}]};
  const find=name=>[...lib.earlierPassages(doc,{section:0,index:1,offset:0,name})]
    .flatMap(h=>h.matches.map(m=>h.text.slice(m.start,m.end)));
  assert.deepEqual(find('Ann'),['ANN']);
  assert.deepEqual(find("D'Arcy Jones"),['D’Arcy  Jones']);
  assert.deepEqual(find('ZOË'),['Zoë']);
  assert.deepEqual(find('A.B'),['A.B']);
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
test('bookcase keeps the same order when the window changes size',()=>{
  const items=[{width:60},{width:34},{width:55},{width:30}];
  assert.deepEqual(lib.packShelf(items,100,6).map(p=>p.length),[2,2]);
  assert.deepEqual(lib.packShelf(items,50,6).flat(),items);
  assert.deepEqual(lib.packShelf(items,200,6),[items]);
  assert.deepEqual(lib.packShelf([],200,6),[[]]);
});
test('bookcase drops target a gap before removing the item from its old spot',()=>{
  const rows=[{items:[{key:'a'},{key:'b'},{key:'c'}]},{items:[]}];
  lib.moveDisplayItem(rows,'a',0,3);
  assert.deepEqual(rows[0].items.map(i=>i.key),['b','c','a']);
  lib.moveDisplayItem(rows,'c',1,0);
  lib.moveDisplayItem(rows,'a',1,0);
  lib.moveDisplayItem(rows,'b',2,0);
  assert.deepEqual(rows.map(r=>r.items.map(i=>i.key)),[['b'],['a','c']]);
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

test('codex uses only earlier words and finished earlier numbered volumes',()=>{
  const {codexNames,previousVolumes,knownAt}=require('../app/codex.js');
  const doc={sections:[{blocks:[{text:'Mara met Mara. Finn met Finn.'},{get text(){throw Error('future');}}]}]};
  const point={section:0,index:0,offset:14};
  assert.deepEqual(codexNames(doc,point),[['Mara',2]]);
  assert.equal(knownAt({...point,offset:15},point),false);
  const b={series:'Sea',volume:2,reader:{epub:'b'}},old={series:' SEA ',volume:1,reader:{epub:'a'},done:true};
  assert.deepEqual(previousVolumes([old,b,{...old,volume:3},{...old,volume:null},{...old,dnf:true},{...old,done:false},{...old,series:'Hill'}],b),[old]);
});

test('missing volumes ignore duplicates and fractional novellas and never infer a final volume',()=>{
  const {missingVolumes,matchesRule,ruleFrom}=require('../app/discovery.js');
  assert.deepEqual(missingVolumes([2,2.5,4,4,8].map(volume=>({volume}))),['1','3','5–7']);
  const r=ruleFrom({status:'open',rating:'4',hours:'6',epub:'on',match:'RIVERS'});
  const b={rating:5,duration:18000,narrator:'Jo Rivers',reader:{epub:'a'}};
  assert.ok(matchesRule(b,r));
  for(const change of [{done:true},{dnf:true},{rating:3},{duration:24000},{reader:null}])assert.ok(!matchesRule({...b,...change},r));
});

const timing=require('../app/timing');
test('word timing is reversible, ordered, and rejects inconsistent points',()=>{
  const first=[{word:15,at:10}];
  assert.equal(timing.add(first,{word:3,at:18},40),null);
  const points=timing.add(first,{word:45,at:20},40);
  assert.equal(timing.add(points,{word:15,at:11},40).length,2);
  assert.equal(timing.valid(points,40,45),false);
  assert.equal(timing.valid(points,20),false);
  for(const word of [0,4,15,22,45,65,99]){
    const at=lib.timeForWord({words:100},{reader:{points},duration:40},[],0,word);
    assert.ok(Math.abs(timing.interpolate(points,'at',at,'word',100,40)-word)<1e-7);
  }
});
test('local timed captions match unique text and ignore ambiguous and unrelated cues',()=>{
  const doc={sections:[{blocks:[{text:'Once upon a time. Once upon a time. The sky turned grey.',at:0}]}]};
  const cues='1\n00:00:01,000 --> 00:00:03,000\nOnce upon a time\n\n2\n00:00:03,000 --> 00:00:05,000\nThe sky turned\n\n3\n00:00:07,000 --> 00:00:08,000\nNothing in common';
  const result=timing.transcript(doc,cues,30);
  assert.equal(result.matched,1);
  assert.deepEqual(result.points[0],{at:3,word:8});
  const vtt='WEBVTT\n\n00:01.000 --> 00:02.000\nThe\n\n00:02.000 --> 00:03.000\nSKY\n\n00:03.000 --> 00:04.000\nturned';
  assert.deepEqual(timing.transcript(doc,vtt,30).points,[{at:1,word:8},{at:2,word:9},{at:3,word:10}]);
});
test('recaps stop mid-paragraph, personalise by earlier names and bookmarks and never read ahead',()=>{
  const blocks=['A voice called across the sea.','Jack found a lantern.','The path was empty.','The sun rose again.','A morning mist. Future surprise.'].map((text,i)=>({text,at:i*10}));
  blocks.push({get text(){throw Error('Read ahead')}});
  const characters=[{name:'Jack',section:0,index:1,offset:3},{name:'mist',section:0,index:5,offset:0}];
  const doc={sections:[{blocks}],b:{reader:{epub:'e',characters},bookmarks:[{epub:'e',word:1},{epub:'e',word:44}]}};
  const limit={section:0,index:4,offset:15};
  const result=timing.recapItems(doc,limit,'brief');
  assert.deepEqual(result.map(x=>x.label),['Bookmarked','Saved character','Earlier passage']);
  assert.equal(result.at(-1).text,'A morning mist.');
  assert.deepEqual(timing.recapItems(doc,{section:0,index:0,offset:0},'personal'),[]);
});

const sidebar=require('../app/sidebar');
test('sidebar reconciles saved choices with new shelves and keeps Settings reachable',()=>{
  const input={menu:['series','series','bad'],shelves:['shelf-gone','shelf-b'],hidden:['settings','stats','stats','shelf-gone','shelf-b']};
  const result=sidebar.layout(input,[{id:'a'},{id:'b'}]);
  assert.deepEqual(result.shelves,['shelf-b','shelf-a']);
  assert.deepEqual(result.hidden,['stats','shelf-b']);
  assert.deepEqual(result.menu.slice(0,3),['series','all','progress']);
  assert.deepEqual(result.tools,['settings','mystery','scan']);
  assert.deepEqual(sidebar.layout({menu:42,tools:null},[]),sidebar.layout(null,[]));
});
test('sidebar supports moving in either direction without losing hidden neighbours',()=>{
  const order=['a','hidden','b','c'];
  sidebar.move(order,'a','c',true);
  assert.deepEqual(order,['hidden','b','c','a']);
  sidebar.move(order,'a','b',false);
  sidebar.move(order,'missing','a',true);
  assert.deepEqual(order,['hidden','a','b','c']);
});

const desk=require('../app/desk');
test('finish-by targets count local calendar days, adjust for speed and roll over',()=>{
  const b={duration:10800,pos:1800};
  const plan={start:0,day:'2026-03-28',by:'2026-03-30'};
  assert.deepEqual(desk.pace(b,plan,plan.day,2),{days:3,target:3600,left:4500,today:900,progress:.5});
  assert.equal(desk.pace(b,plan,'2026-03-29',1).target,6300);
  assert.equal(desk.pace(b,plan,plan.by,1).today,9000);
  assert.equal(desk.pace(b,plan,'2026-03-31',1).today,9000);
  assert.equal(desk.pace({...b,pos:3700},plan,plan.day,1).today,0);
  assert.deepEqual(desk.validate(plan,b.duration),plan);
  assert.equal(desk.validate({...plan,by:'2026-02-30'},b.duration),undefined);
  assert.equal(desk.validate({...plan,start:-1},b.duration),undefined);
});
test('reading desk searches across books and keeps older bookmarks accessible',()=>{
  const a={title:'Storm',author:'María',id:'a',bookmarks:[{chapter:'Dawn',excerpt:'Stars over water',created:42}]};
  const b={title:'River',author:'María',id:'b',bookmarks:[{note:'More stars'}]};
  const books=[b,a,{title:'Early'}];
  assert.deepEqual(desk.search(books,'STARS maría').map(r=>r.b.id),['a','b']);
  assert.equal(desk.search(books,'stars','note')[0].b,b);
  assert.equal(desk.search(books,'dawn','excerpt')[0].b,a);
  assert.equal(desk.search(books,'','audio').length,1);
  assert.equal(desk.search(books,'water','','b').length,0);
});

test('navigation keeps legacy order, filters bad pins and separates new library defaults',()=>{
  const fresh=sidebar.layout(null,[]);
  assert.equal(fresh.simple,true);
  assert.equal(fresh.menu[0],'home');
  assert.ok(!fresh.hidden.includes('progress'));
  assert.deepEqual(fresh.menu.slice(0,5),['home','all','discover','case','listening']);
  const legacy=sidebar.layout({menu:['stats','all'],pins:['settings:downloads',false,'settings:downloads']},[]);
  assert.equal(legacy.simple,false);
  assert.deepEqual(legacy.menu.slice(0,2),['stats','all']);
  assert.deepEqual(legacy.pins,['settings:downloads']);
  assert.deepEqual(sidebar.layout(legacy,[]),legacy);
});

test('quarter stars are exact scores and valid smart shelf thresholds',()=>{
  const {matchesRule,ruleFrom}=require('../app/discovery.js');
  assert.equal(lib.ratingValues.length,24);
  for(let i=1;i<=24;i++){
    const rating=i/4;
    assert.ok(lib.validRating(rating));
    const rule=ruleFrom({rating:String(rating)});
    assert.equal(rule.rating,rating);
    assert.ok(matchesRule({rating},rule));
    assert.ok(!matchesRule({rating:rating-.25},rule));
  }
  assert.ok(lib.validRating(0));
  for(const bad of [-.25,6.25,1.1,'4',null,NaN,Infinity])assert.ok(!lib.validRating(bad));
});

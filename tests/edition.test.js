'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {recommendations,colours,plainSynopsis}=require('../app/edition');
const {schemes,luminance}=require('../app/appearance');
const {layout}=require('../app/sidebar');

test('Discover ranks books within a profile and respects series order',()=>{
  const lead={author:'S. Miller',played:9001,fav:true};
  const familiar={author:'s. miller',added:1};
  const other={author:'Someone else',added:3};
  const next={series:'Stars',author:'Someone else',added:4};
  const later={series:'Stars',author:'S. Miller',added:5};
  const library=[other,lead,later,familiar,next,{done:true},{dnf:true},{pos:20}];
  assert.deepEqual(recommendations(library,lead,[{next}]),[familiar,next,other]);
  assert.deepEqual(recommendations([other,familiar],null,[]),[other,familiar]);
  assert.equal(library[0],other);
});

test('Adaptive preserves contrast even with extreme cover colours',()=>{
  const ratio=(a,b)=>(luminance(a)+.05)/(luminance(b)+.05);
  for(const r of [0,127,255])for(const g of [0,127,255])for(const b of [0,127,255]){
    const p=colours(schemes.Adaptive,[r,g,b]);
    for(const fg of [p.ink,p.muted,p.green])for(const bg of [p.controls,p.paper])
      assert.ok(ratio(fg,bg)>=4.5);
    assert.ok(ratio(p.gold,p.pine)>=4.5);
    assert.ok(ratio(p.green,'#101216')>=4.5);
  }
  assert.equal(colours(schemes.Adaptive,null),schemes.Adaptive);
});

test('Book synopsis is bounded plain text before HTML escaping',()=>{
  assert.equal(plainSynopsis(' <p>Salt &amp; Stone</p><br/>Book 3'), 'Salt & Stone Book 3');
  assert.equal(plainSynopsis('x'.repeat(50000)).length,6000);
});

test('Grouped layout round trips with independent collapse choices and a classic fallback',()=>{
  const grouped=layout({folded:['manageGroup','listening','other']},[]);
  assert.deepEqual(grouped.folded,['manageGroup','listening']);
  assert.deepEqual(layout(grouped,[]),grouped);
  assert.equal(grouped.menu.includes('activity'),true);
  const classic=layout({menu:['all','progress']},[]);
  assert.equal(classic.menu.includes('listening'),false);
  assert.deepEqual(layout(classic,[]),classic);
});

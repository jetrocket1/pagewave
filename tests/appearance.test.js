const {test}=require('node:test');
const assert=require('node:assert/strict');
const {schemes,papers,accents,normaliseLook,luminance,readableAccent}=require('../app/appearance');
const contrast=(x,y)=>{
  const a=luminance(x),b=luminance(y);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
};

test('older libraries and malformed settings fall back to the original appearance',()=>{
  const original={scheme:'Evergreen',covers:157,accent:'',boards:true,modern:false};
  assert.deepEqual(normaliseLook(),original);
  assert.deepEqual(normaliseLook({scheme:'constructor',covers:'huge',accent:'invalid',boards:0,modern:'yes'}),original);
  assert.equal(normaliseLook({covers:-1}).covers,120);
  assert.equal(normaliseLook({covers:300}).covers,230);
  const saved={scheme:'Orchid',covers:185,accent:'#aabbcc',boards:false,modern:true};
  assert.deepEqual(normaliseLook(saved),saved);
});

test('true black uses an unlit background in the app and reader and survives normalisation',()=>{
  assert.equal(schemes.Black.paper,'#000000');
  assert.equal(schemes.Black.pine,'#000000');
  assert.equal(papers.black,schemes.Black);
  assert.equal(normaliseLook({scheme:'Black'}).scheme,'Black');
});

test('all schemes and reading papers have readable text, controls and custom accents',()=>{
  const custom=['#000000','#ffffff','#808080','#ffff00','#00ffff','#ff0000','#00ff00','#0000ff'];
  for(const [name,p] of Object.entries({...schemes,...papers})){
    for(const surface of [p.paper,p.controls]){
      for(const colour of [p.ink,p.muted])assert.ok(contrast(surface,colour)>=4.5,name+' '+colour);
      for(const choice of [...Object.values(accents),...custom]){
        const accent=readableAccent(choice,p);
        assert.ok(contrast(surface,accent)>=4.5,name+' '+choice+' against '+surface);
        assert.ok(contrast(p.dark?'#101216':'#ffffff',accent)>=4.5,name+' action '+choice);
      }
    }
    assert.ok(contrast(p.pine,p.gold)>=4.5,name+' sidebar');
  }
});

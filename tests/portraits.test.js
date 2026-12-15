'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const art=require('../app/portraits.js'),vector=require('../firetv/portraits.cjs');
test('each desktop avatar compiles to a distinct Android vector with all painted shapes',()=>{
  const names=['library','phones','moon','heart','star','mountains','waves','bookmark'];
  const files=names.map(key=>{
    const svg=art[key],xml=vector(svg);
    assert.equal(xml.match(/<path /g).length,svg.match(/<(rect|path|circle) /g).length);
    assert.ok(!/NaN|undefined/.test(xml));
    return xml;
  });
  assert.equal(new Set(files).size,names.length);
  assert.throws(()=>vector('<svg viewBox="0 0 100 100"><image/></svg>'));
});

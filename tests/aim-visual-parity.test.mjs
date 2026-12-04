// Compatibility profile only. Current generated official arrow
// geometry/touch matrix is in official-assets-runtime.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {battleLayout,theme} from '../scripts/ui-layout.mjs';
import {runLua} from '../scripts/test-lua.mjs';
test('compatibility aim uses its configured fixed pool and reticle',()=>{
 const layer=battleLayout().controls.find(c=>c.name==='stage').children.find(c=>c.name==='dragLayer');
 const count=theme.layout.cardDrag.aimDots;
 assert(!layer.children.some(c=>c.name.startsWith('aimGlow')));
 assert.equal(layer.children.filter(c=>/^aim\d+$/.test(c.name)).length,count);
 for(let i=1;i<=count;i++){
  const part=layer.children.find(c=>c.name==='aim'+i);
  assert.ok(part && part.visible===false);
 }
 const reticle=layer.children.find(c=>c.name==='reticle');
 assert.equal(reticle.kind,'image');
});
test('compatibility card aim follows lock and free aim and cancels on both input modes',()=>{
 const result=runLua('tests/lua/aim_visual_parity.lua');
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,/AIM_VISUAL_PARITY_PASS 3/);
});

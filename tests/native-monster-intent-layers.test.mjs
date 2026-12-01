import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {enemyUnitTemplate,battleLayout,theme} from '../scripts/ui-layout.mjs';
import {buildUI,assertNativeUiCapacity} from '../scripts/build-ui.mjs';
import {monsterActorTemplateName,monsterActorInventory} from '../scripts/monster-art.mjs';
const descendants=n=>[n,...(n.children??n.controls??[]).flatMap(descendants)];
const layers=new Set(['intentVfxBehind','intentVfxAfter']);
function assertNonFocusableCursorHits(children,hits) {
  for(const hit of hits) {
    const node=children.find(item=>item.name===hit);
    assert.ok(node,hit);
    assert.equal(node.kind,'cursorArea');
    assert.equal(Object.hasOwn(node,'focusable'),false);
  }
}
function assertLayers(actor) {
  const names=actor.children.map(n=>n.name),start=names.indexOf('intentVfxBehind');
  assert.deepEqual(names.slice(start,start+6),['intentVfxBehind','intentIcon','intentBadge','intentExtra','intentVfxAfter','intent']);
  for(const name of layers) {
    const matches=descendants(actor).filter(n=>n.name===name);assert.equal(matches.length,1);
    assert.deepEqual(matches[0],{name,kind:'container',position:[0,0],size:[...actor.size],visible:true,children:[]});
  }
  assertNativeUiCapacity(actor);
}
test('enemy intent effect layers add exactly two empty draw-order roots without changing hero or existing actor fields',()=>{
  const actor=enemyUnitTemplate();assertLayers(actor);assert.equal(actor.children.length,35);
  const intent=actor.children.find(n=>n.name==='intent');assert.equal(intent.text.valign,'middle');
  assert.equal(actor.blockCursor,true);
  const hits=actor.children.filter(n=>n.name==='hpHit');
  assert.deepEqual(hits,[{name:'hpHit',kind:'cursorArea',size:theme.layout.hpBar.size,visible:false}]);
  assertNonFocusableCursorHits(actor.children,['intentHit','hit']);
  const hero=descendants(battleLayout()).find(n=>n.name==='hero');
  assertNonFocusableCursorHits(hero.children,['hit']);
  const statusRow=hero.children.find(node=>node.name==='statusRow');
  const {statusIcon,nativeText}=theme.layout;
  const counts=statusRow.children.filter(node=>/^count\d+$/.test(node.name));
  assert.equal(counts.length,10);
  for(const count of counts)
    assert.deepEqual(count.size,[Math.max(statusIcon.size,nativeText.lineHeight),nativeText.lineHeight]);
  assertNonFocusableCursorHits(statusRow.children,['hit',...Array.from({length:10},(_,index)=>`hit${index+1}`)]);
  assert(!descendants(hero).some(n=>layers.has(n.name)));
  const second=enemyUnitTemplate('second');second.children.find(n=>n.name==='intentVfxBehind').children.push({name:'local'});
  assertLayers(enemyUnitTemplate());
});
test('actual candidate build emits both ordered layers in its complete 648-control actor template',t=>{
  const dir=mkdtempSync(join(tmpdir(),'monster-intent-layers-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  buildUI(dir,undefined,{artFeatures:{monsters:true}});
  const templates=JSON.parse(readFileSync(join(dir,'game-ui-templates.json')));
  const actors=templates.filter(n=>n.name===monsterActorTemplateName);assert.equal(actors.length,1);
  const actor=actors[0];assertLayers(actor);assert.equal(actor.children.length,36);assert.equal(actor.visible,false);
  assert.equal(descendants(actor).length,648);assert.equal(monsterActorInventory(actor).controlsPerActor,648);
  assert.deepEqual(actor.children.slice(1),enemyUnitTemplate().children);
  assert.equal(descendants(actor).filter(n=>/^shape\d+$/.test(n.name)).length,600);
  assert.deepEqual(actor.children.find(n=>n.name==='statusRow').children,[]);
  const layout=JSON.parse(readFileSync(join(dir,'game-ui.json')));
  for(const tree of [layout,...templates])assertNativeUiCapacity(tree);
  assert(!descendants(layout).some(n=>layers.has(n.name)),'no live actor instances or hero layers added');
});

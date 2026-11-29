import {preReadableUnitTypography} from './helpers/readable-unit-typography-inverse.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {enemyUnitTemplate,battleLayout} from '../scripts/ui-layout.mjs';
import {buildUI,assertNativeUiCapacity} from '../scripts/build-ui.mjs';
import {monsterActorTemplateName,monsterActorInventory} from '../scripts/monster-art.mjs';
const descendants=n=>[n,...(n.children??n.controls??[]).flatMap(descendants)];
const digest=n=>createHash('sha256').update(JSON.stringify(n)).digest('hex');
const layers=new Set(['intentVfxBehind','intentVfxAfter']);
function assertLayers(actor) {
  const names=actor.children.map(n=>n.name),start=names.indexOf('intentVfxBehind');
  assert.deepEqual(names.slice(start,start+6),['intentVfxBehind','intentIcon','intentBadge','intentExtra','intentVfxAfter','intent']);
  for(const name of layers) {
    const matches=descendants(actor).filter(n=>n.name===name);assert.equal(matches.length,1);
    assert.deepEqual(matches[0],{name,kind:'container',position:[0,0],size:[...actor.size],visible:true,children:[]});
  }
  assertNativeUiCapacity(actor);
}
function assertReviewedHpHit(actor) {
  // #897 added one hidden HP cursor area and made the enemy root block the cursor.
  assert.equal(actor.blockCursor,true,'reviewed enemy cursor owner');
  assert.equal(descendants(actor).filter(n=>n.name==='hpHit').length,1,'exactly one reviewed enemy HP hit');
  const index=actor.children.findIndex(n=>n.name==='hpHit');
  assert(index>0,'reviewed enemy HP hit is a direct control');
  assert.deepEqual(actor.children[index],{name:'hpHit',kind:'cursorArea',size:[320/3,12],visible:false},'reviewed enemy HP hit control');
  assert.deepEqual(actor.children.slice(index-1,index+2).map(n=>n.name),
    ['floating','hpHit','intentVfxBehind'],'reviewed enemy HP hit order');
  return index;
}
function uniqueIndex(children,name) {
  const index=children.findIndex(n=>n.name===name);
  assert(index>=0&&index===children.findLastIndex(n=>n.name===name),'unique reviewed control '+name);
  return index;
}
function restoreCursorFocus(children,name) {
  // #902 removed gamepad focus. Restore only this named old field and its exact original key order.
  const index=uniqueIndex(children,name),control=children[index];
  assert(control.kind==='cursorArea'&&Object.hasOwn(control,'size')&&!Object.hasOwn(control,'focusable'),
    'reviewed gamepad removal '+name);
  children[index]=Object.fromEntries(Object.entries(control).flatMap(([key,value])=>
    key==='size'?[[key,value],['focusable',true]]:[[key,value]]));
}
function assertFrozenActor(actor) {
  const index=assertReviewedHpHit(actor);
  const prior=structuredClone(actor);
  prior.children.splice(index,1);
  delete prior.blockCursor;
  for(const name of ['hit','intentHit'])restoreCursorFocus(prior.children,name);
  prior.children=prior.children.filter(n=>!layers.has(n.name));
  // Approved native readability delta: horizontal intent values are vertically centered.
  const intent=prior.children.find(n=>n.name==='intent');assert.equal(intent.text.valign,'middle');
  intent.text.valign='top'; // Retain the frozen digest for every other existing actor field.
  assert.equal(digest(preReadableUnitTypography(prior)),
    'e17a5a9bdaa32056b274d7b12d2a492eee381d4fc70f70c521a4d9b705232f5d','original enemy actor digest');
}
function assertFrozenHero(hero) {
  const prior=structuredClone(hero);
  const row=prior.children[uniqueIndex(prior.children,'statusRow')];
  restoreCursorFocus(prior.children,'hit');
  restoreCursorFocus(row.children,'hit');
  for(let i=1;i<=10;i++) {
    restoreCursorFocus(row.children,'hit'+i);
    // #887 widened precisely the ten stack counters, not their height or other geometry.
    const count=row.children[uniqueIndex(row.children,'count'+i)];
    assert.equal(count.kind,'text','reviewed status count kind');
    assert.deepEqual(count.size,[40,40],'reviewed status count width');
    count.size[0]=64/3;
  }
  assert.equal(digest(preReadableUnitTypography(prior,{hero:true})),
    'ee457437376d90ded5fe29ce2018ed9266eda755a59779022c9571b8439a3d97','original hero digest');
}
test('enemy intent effect layers add exactly two empty draw-order roots without changing hero or existing actor fields',()=>{
  const actor=enemyUnitTemplate();assertLayers(actor);assert.equal(actor.children.length,35);
  assertFrozenActor(actor);
  const i=assertReviewedHpHit(actor);
  for(const [mutate,error] of [
    [a=>{a.blockCursor=false;},/reviewed enemy cursor owner/],
    [a=>a.children.splice(i,1),/exactly one reviewed enemy HP hit/],
    [a=>a.children.push(structuredClone(a.children[i])),/exactly one reviewed enemy HP hit/],
    [a=>{a.children[i].kind='container';},/reviewed enemy HP hit control/],
    [a=>{a.children[i].visible=true;},/reviewed enemy HP hit control/],
    [a=>{a.children[i].size[0]+=1;},/reviewed enemy HP hit control/],
    [a=>{const [hit]=a.children.splice(i,1);a.children.splice(i-1,0,hit);},/reviewed enemy HP hit order/],
    [a=>{a.children.find(n=>n.name==='intentHit').focusable=true;},/reviewed gamepad removal intentHit/],
    [a=>{a.children.find(n=>n.name==='portrait').size[0]+=1;},/original enemy actor digest/],
  ]) {
    const drift=structuredClone(actor);mutate(drift);assert.throws(()=>assertFrozenActor(drift),error);
  }
  const hero=descendants(battleLayout()).find(n=>n.name==='hero');
  assertFrozenHero(hero);
  const drift=structuredClone(hero);
  descendants(drift).find(n=>n.name==='count10').size[0]=39;
  assert.throws(()=>assertFrozenHero(drift),/reviewed status count width/);
  const foreign=structuredClone(hero);
  foreign.children.find(n=>n.name==='portrait').size[0]+=1;
  assert.throws(()=>assertFrozenHero(foreign),/original hero digest/);
  assert(!descendants(hero).some(n=>layers.has(n.name)));
  const second=enemyUnitTemplate('second');second.children.find(n=>n.name==='intentVfxBehind').children.push({name:'local'});
  assertLayers(enemyUnitTemplate());
});
test('actual candidate build emits both ordered layers in its complete 648-control actor template',t=>{
  const dir=mkdtempSync(join(tmpdir(),'monster-intent-layers-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  buildUI(dir,undefined,{artFeatures:{monsters:true}});
  const templates=JSON.parse(readFileSync(join(dir,'game-ui-templates.json')));
  const actors=templates.filter(n=>n.name===monsterActorTemplateName);assert.equal(actors.length,1);
  const actor=actors[0];assertLayers(actor);assertReviewedHpHit(actor);
  assert.equal(actor.children.length,36);assert.equal(actor.visible,false);
  assert.equal(descendants(actor).length,648);assert.equal(monsterActorInventory(actor).controlsPerActor,648);
  assert.deepEqual(actor.children.slice(1),enemyUnitTemplate().children);
  assert.equal(descendants(actor).filter(n=>/^shape\d+$/.test(n.name)).length,600);
  assert.deepEqual(actor.children.find(n=>n.name==='statusRow').children,[]);
  const layout=JSON.parse(readFileSync(join(dir,'game-ui.json')));
  for(const tree of [layout,...templates])assertNativeUiCapacity(tree);
  assert(!descendants(layout).some(n=>layers.has(n.name)),'no live actor instances or hero layers added');
});

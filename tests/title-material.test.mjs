import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {menuRedScene,menuRedBackground} from '../scripts/menu-red-scene.mjs';
import {prepareTitleMaterials,bindTitleMaterials} from '../scripts/page-material-templates.mjs';

test('title batch relocation preserves every authored transform, draw order and image',()=>{
  const logo=menuRedBackground(JSON.parse(readFileSync('data/presentation/native-menu-sts1-logo.json')),true);
  logo.name='sts1TitleLogo';
  const scenery=[menuRedScene(),{name:'v25MainMenu',children:[logo]}];
  const layout={controls:[{name:'stage',children:[{name:'menuPanel',children:scenery}]}]};
  const original=structuredClone(layout),templates=[];
  prepareTitleMaterials(layout,templates);
  const ids=Object.fromEntries(templates.map((t,i)=>[t.name,100+i]));
  const groups=bindTitleMaterials(ids,Object.values(ids),templates);
  assert.deepEqual(groups.map(g=>g.parts.length),[18,11]);
  assert.equal(groups.flatMap(g=>g.parts).reduce((sum,p)=>sum+p.nodes,0),1829);
  for(const [i,group] of groups.entries()){
    const mount=scenery[i].children[0];
    assert.deepEqual(mount.children,[]);
    mount.children=group.parts.map((p,index)=>({...templates.find(t=>t.name===p.name),name:'batch'+index}));
  }
  assert.deepEqual(layout,original);
  assert.throws(()=>bindTitleMaterials(ids,[...Object.values(ids),100],templates),/Invalid title batch/);
  ids[templates[0].name]=2**32;
  assert.throws(()=>bindTitleMaterials(ids,Object.values(ids),templates),/Invalid title batch/);
});

test('title batches publish together and cancel, retire and recover through native readback',()=>{
  const cli=createRequire(import.meta.url).resolve('fengari-node-cli/src/lua-cli.js');
  assert.match(execFileSync(process.execPath,[cli,'tests/lua/title_material.lua'],{encoding:'utf8'}),/RELIC_SHAPES_PASS/);
});

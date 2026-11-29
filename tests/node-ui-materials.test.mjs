import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {buildUI} from '../scripts/build-ui.mjs';
import {buildLuaData,toLua} from '../scripts/build-lua-data.mjs';
import {prepareNodeCardMaterials,prepareNodeRoomScenery,nodeRoomSceneryNames} from '../scripts/node-ui-layout.mjs';
import {luaTimeoutMs} from '../scripts/ci-timeout-policy.mjs';
import {bindCardQuality} from '../scripts/card-quality-templates.mjs';

test('official node faces retire on cover, return and Match resolution',t=>{
  const out=mkdtempSync(join(tmpdir(),'node-materials-'));
  t.after(()=>rmSync(out,{force:true,recursive:true}));
  buildUI(out,undefined,{officialAssets:true,nativePageLifecycle:true,refinedReleaseMonsterArt:true});
  buildLuaData('data',join(out,'abyss_data.lua'));
  const read=name=>JSON.parse(readFileSync(join(out,name)));
  const layout=read('game-ui.json'),templates=read('game-ui-templates.json');
  const child=(n,k)=>(n.controls??n.children).find(c=>c.name===k);
  const panel=child(child(layout,'stage'),'nodePanel');
  const back=child(child(child(panel,'shopView'),'card1'),'stsReferenceBack');
  // Exercise both the standalone migration and its generated release projection.
  if(back.children.length)prepareNodeCardMaterials(layout,templates);
  if (!templates.some(t=>t.name===nodeRoomSceneryNames[0])) prepareNodeRoomScenery(layout,templates);
  const hosts=[];
  function visit(node,path){
    if(node.name==='stsReferenceBack'||node.name==='stsReferenceChrome'){
      assert.deepEqual(node.children,[],path);hosts.push(path);
    }
    for(const item of node.children??[])visit(item,path+'/'+item.name);
  }
  visit(panel,'nodePanel');
  assert.equal(new Set(hosts).size,50);
  assert.ok(!hosts.some(path=>path.includes("/eventView/previewCard/")));
  const forge=templates.find(c=>c.name==='AbyssForgeCard');
  assert.deepEqual(child(forge,'stsReferenceBack').children,[]);
  assert.deepEqual(child(forge,'stsReferenceChrome').children,[]);
  const roomTemplates=templates.filter(t=>t===forge||nodeRoomSceneryNames.includes(t.name)||/^AbyssCardQuality(history|[ABC])(Back|Chrome)$/.test(t.name));
  writeFileSync(join(out,'abyss_ui_templates.lua'),'return '+toLua(Object.fromEntries(roomTemplates.map(t=>[t.name,t]))));
  const ids=Object.fromEntries(templates.map((entry,i)=>[entry.name,i+1]));
  const count=n=>1+(n.children??[]).reduce((sum,c)=>sum+count(c),0);
  const scenes=Object.fromEntries(nodeRoomSceneryNames.map(name=>{
    const tree=templates.find(n=>n.name===name);
    return [name,{name,templateIndex:ids[name],nodes:count(tree)}];
  }));
  writeFileSync(join(out,'room_scenery.lua'),'return '+toLua(scenes));
  const tiers=bindCardQuality(ids,Object.values(ids),templates);
  const active=Object.fromEntries(Object.entries(tiers).map(([tier,rows])=>[tier,rows.slice(0,2)]));
  writeFileSync(join(out,'abyss_deck_browser_binding.lua'),'return {parts={}}');
  writeFileSync(join(out,'room_parts.lua'),'return '+toLua(active));
  writeFileSync(join(out,'abyss_ui_layout.lua'),'return '+toLua([panel]));
  const cli=createRequire(import.meta.url).resolve('fengari-node-cli/src/lua-cli.js');
  const run=spawnSync(process.execPath,[cli,'-e',"dofile('tests/helpers/node-ui-materials.lua')"],{
    encoding:'utf8',timeout:luaTimeoutMs.veryHeavy,env:{...process.env,LUA_PATH:out.replaceAll('\\','/')+'/?.lua;src/lua/?.lua;;'}});
  assert.ifError(run.error);
  assert.equal(run.status,0,run.stdout+run.stderr);
  assert.match(run.stdout,/NODE_MATERIALS_PASS/);
});

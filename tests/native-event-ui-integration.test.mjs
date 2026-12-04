import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {nativeAudioBuildArgs} from '../scripts/build-native-audio-game.mjs';
import {buildLuaData,luaString,toLua} from '../scripts/build-lua-data.mjs';
import {buildUI} from '../scripts/build-ui.mjs';
import {nodeLayout} from '../scripts/node-ui-layout.mjs';
import {runLua} from '../scripts/test-lua.mjs';
const find=(item,name)=>item.name===name?item:(item.children||item.controls||[]).map(child=>find(child,name)).find(Boolean);
test('production node layout registers reused Match faces and its sole new input',()=>{
  const picker=find(nodeLayout(),'pickerView');
  assert.ok(find(picker,'matchRetry'),'production picker must register Match retry');
  const grid=find(picker,'forgeGrid');assert.equal(grid.children.length,12);
  for(const cell of grid.children){
    assert.ok(find(cell,'matchBack'),'production face must have a concealment overlay');
    assert.equal(cell.children.filter(child=>child.kind==='cursorArea').length,1);
  }
});
test('production quality builds retain twelve Match faces with only active rendering paths',t=>{
  const directory=mkdtempSync(join(tmpdir(),'match-quality-layout-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const {options}=nativeAudioBuildArgs(['base.gil','--work-key=offline-candidate']);
  buildUI(directory,undefined,options);
  const read=name=>JSON.parse(readFileSync(join(directory,name+'.json'),'utf8'));
  const grid=find(find(read('game-ui'),'pickerView'),'forgeGrid');
  const direct=(node,name)=>node.children.find(part=>part.name===name);
  const count=node=>1+(node.children??[]).reduce((sum,part)=>sum+count(part),0);
  assert.equal(count(grid),565);
  assert.equal(grid.children.length,12);
  for(const cell of grid.children){
    assert.equal(cell.children.filter(part=>part.kind==='cursorArea').length,1);
    assert.equal(direct(cell,'hit').kind,'cursorArea');
    for(const name of ['matchBack','name','type','description','cost','stsReferenceCost','art_attack'])assert.ok(direct(cell,name));
    for(const name of ['stsReferenceBack','stsReferenceChrome','blockedPill'])assert.deepEqual(direct(cell,name).children,[]);
    assert.deepEqual(direct(cell,'skin').children.map(part=>part.name),['attack','skill','power']);
    assert(direct(cell,'skin').children.every(part=>part.visible===false&&!part.children.length));
  }
  const forge=read('game-ui-templates').find(({name})=>name==='AbyssForgeCard');
  assert.ok(direct(forge,'skin'));
  assert.ok(direct(forge,'blockedPill').children.length);
  assert.ok(find(find(nodeLayout(),'forgeGrid'),'skin'),'legacy Match still uses its authored shell');

  buildLuaData('data',join(directory,'abyss_data.lua'));
  const modules=readdirSync(directory).filter(name=>name.endsWith('.lua')).map(name=>name.slice(0,-4));
  const entry=join(directory,'match-quality.lua');
  writeFileSync(entry,`
local generated=${luaString(directory)}
for _,name in ipairs(${toLua(modules)}) do
    package.preload[name]=assert(loadfile(generated..'/'..name..'.lua'))
end
dofile('tests/lua/support/match_quality_fallback.lua')
`);
  const result=runLua(entry);
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/MATCH_QUALITY_FALLBACK_PASS/);
});
for(const fixture of ['duplicator_event_integration','match_event_integration'])test(`production native event ${fixture}`,()=>{
  const result=runLua(`tests/lua/${fixture}.lua`);
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/ACT2_EVENT_UI_PASS|MATCH_EVENT_INTEGRATION_PASS/);
});

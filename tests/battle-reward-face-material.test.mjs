import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildUI} from '../scripts/build-ui.mjs';
import {buildLuaData,toLua} from '../scripts/build-lua-data.mjs';
import {nativeAudioBuildArgs} from '../scripts/build-native-audio-game.mjs';
import {bindPageMaterials} from '../scripts/page-material-templates.mjs';
import {stsRewardRowNames} from '../scripts/sts-reward-row-layout.mjs';
import {runLua} from '../scripts/test-lua.mjs';

const child=(node,name)=>(node?.children??node?.controls??[]).find(part=>part.name===name);
const states=['normal','hover','pressed','disabled'];

test('reward rows reveal only complete native backing and recover after a refused retirement',t=>{
  const dir=mkdtempSync(join(tmpdir(),'battle-reward-material-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const {options}=nativeAudioBuildArgs(['base.gil','--work-key=offline-candidate']);
  buildUI(dir,undefined,{...options,experimentalCharacters:false});
  buildLuaData('data',join(dir,'abyss_data.lua'));
  const read=name=>JSON.parse(readFileSync(join(dir,name),'utf8'));
  const templates=read('game-ui-templates.json');
  const indices=Object.fromEntries(templates.map(({name},i)=>[name,i+1]));
  const binding=bindPageMaterials(indices,Object.values(indices),templates);
  const battle=child(child(read('game-ui.json'),'stage'),'battlePanel');
  for(const name of stsRewardRowNames){
    const button=child(battle,name)??child(child(battle,'potionHelp'),name);
    assert.equal(button.kind,'presetButton');
    for(const state of states){
      const variant=child(button,state),shell=child(variant,'stsRewardFace');
      const material=templates.find(part=>part.name===binding.rewardFaces[state].name);
      assert.deepEqual(shell.children,[]);
      assert.deepEqual(shell.size,material.size);
      assert.equal(binding.rewardFaces[state].nodes,7);
      assert.equal(child(variant,'label').kind,'text');
    }
  }
  const entry=join(dir,'battle-reward-material.lua');
  writeFileSync(entry,`package.path=${toLua(dir+'/?.lua;')}..package.path\n`+
    `assert(loadfile('tests/lua/support/battle_reward_face_material.lua'))(${toLua(binding)})\n`);
  const result=runLua(entry);
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/BATTLE_REWARD_FACE_MATERIAL_PASS/);
});

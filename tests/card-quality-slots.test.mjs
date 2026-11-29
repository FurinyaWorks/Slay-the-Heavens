import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {buildUI} from '../scripts/build-ui.mjs';
import {buildLuaData} from '../scripts/build-lua-data.mjs';
import {qualityNames,bindCardQuality,bindBrowserQuality,browserQualityManifest,cardQualityBindingSource} from '../scripts/card-quality-templates.mjs';

test('official hand materials switch within the same slots and retire under full-screen pile covers',t=>{
  const out=mkdtempSync(join(tmpdir(),'quality-slots-'));
  t.after(()=>rmSync(out,{recursive:true,force:true}));
  buildUI(out,undefined,{officialAssets:true,nativePageLifecycle:true,refinedReleaseMonsterArt:true});
  buildLuaData('data',join(out,'abyss_data.lua'));
  const templates=JSON.parse(readFileSync(join(out,'game-ui-templates.json')));
  const ids=Object.fromEntries(templates.map((tree,i)=>[tree.name,i+1]));
  const tiers=bindCardQuality(ids,Object.values(ids),templates);
  const alias={...ids,[qualityNames[1]]:ids[qualityNames[0]]};
  assert.throws(()=>bindCardQuality(alias,Object.values(alias),templates),/aliased/);
  const parts=JSON.parse(readFileSync(join(out,browserQualityManifest)));
  const browser=bindBrowserQuality(parts,ids,Object.values(ids),templates);
  writeFileSync(join(out,'abyss_card_quality_binding.lua'),cardQualityBindingSource(tiers,browser));
  const cli=createRequire(import.meta.url).resolve('fengari-node-cli/src/lua-cli.js');
  const run=spawnSync(process.execPath,[cli,'-e',"dofile('tests/lua/card_quality_slot_factory.lua')"],{encoding:'utf8',
    timeout:60000,env:{...process.env,LUA_PATH:out.replaceAll('\\','/')+'/?.lua;src/lua/?.lua;;'}});
  assert.ifError(run.error);
  assert.equal(run.status,0,run.stdout+run.stderr);
  assert.match(run.stdout,/QUALITY_SLOT_PASS/);
});

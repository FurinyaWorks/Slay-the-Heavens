import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {runLua} from '../scripts/test-lua.mjs';
import {candidateScriptFiles} from '../scripts/native-candidate-scripts.mjs';

test('reaction facade preserves both nil restorations and ordinary writes',()=>{
 const result=runLua('tests/lua/combat_reactions_independence.lua');
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,/COMBAT_REACTIONS_INDEPENDENCE_PASS/);
});
test('candidate script inventory includes combat reaction admission exactly once',()=>{
 assert.equal(candidateScriptFiles('src/lua','build/lua',[]).filter(row=>row.name==='abyss_combat_reactions').length,1);
});
test('Nob uses the shared source-owned legacy admission without rerouting typed queues',()=>{
 const result=runLua('tests/lua/nob_reaction_admission.lua');
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,/NOB_REACTION_ADMISSION_PASS/);
});

test('Combat Reactions preserves pinned admission oracle and dynamic facade',()=>{
 const result=runLua('tests/lua/combat_reactions.lua');
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,/dynamic restoration PASS/);
});

test('admission regression checks kill queue ordering, ownership, identity and drain mutations',()=>{
 const source=readFileSync('src/lua/abyss_combat_reactions.lua','utf8');
 const mutants=[
  ['top/bottom',source.replaceAll('if top then','if not top then')],
  ['typed ownership',source.replace('if state.actionQueue then','if false then')],
  ['effect identity',source.replaceAll('effect=effect','effect={op=effect.op}')],
  ['accidental drain',source.replace('if state.actionQueue then',"if state.actionQueue then state.actionQueue.actions={} end\n    if state.actionQueue then")],
 ];
 const dir=mkdtempSync(join(tmpdir(),'combat-reactions-'));
 try{for(const [name,mutant]of mutants){
  assert.notEqual(mutant,source,name+' mutation applied');
  const module=join(dir,'mutant.lua'),fixture=join(dir,'fixture.lua');
  writeFileSync(module,mutant);writeFileSync(fixture,`ABYSS_REACTIONS_FILE=${JSON.stringify(module)};dofile(${JSON.stringify(resolve('tests/lua/combat_reactions.lua'))})`);
  const result=runLua(fixture);assert.notEqual(result.status,0,name+' must fail');
  assert.match(result.stderr,/~=|identity|typed|bottom return/,name+' must fail a behavioral assertion');
 }}finally{rmSync(dir,{recursive:true,force:true});}
});

test('advanced Plated dispatch observes a replacement made between TOP and BOTTOM admissions',()=>{
 const fixture='tests/lua/support/dispatch_plated_reaction.lua';
 const baseline=runLua(fixture);
 assert.equal(baseline.status,0,baseline.stdout+baseline.stderr);
 assert.match(baseline.stdout,/PLATED_DISPATCH_LIVE_ADMISSION_PASS/);

 const path='src/lua/abyss_combat_effect_dispatch.lua';
 const source=readFileSync(path,'utf8');
 const declaration="local Reactions=require('abyss_combat_reactions')";
 const mutation=source.replace(declaration,declaration+'\nlocal enqueueReaction=Reactions.enqueueReaction')
  .replace('action.effect,Reactions.enqueueReaction)','action.effect,enqueueReaction)');
 assert.notEqual(mutation,source);
 const dir=mkdtempSync(join(tmpdir(),'plated-dispatch-'));
 try{
  const module=join(dir,'dispatch.lua'),entry=join(dir,'entry.lua');
  writeFileSync(module,mutation);
  writeFileSync(entry,`package.preload.abyss_combat_effect_dispatch=assert(loadfile(${JSON.stringify(module)}))\ndofile(${JSON.stringify(resolve(fixture))})\n`);
  const mutant=runLua(entry);
  assert.notEqual(mutant.status,0);
  assert.match(mutant.stderr,/Dispatch must read the live TOP then BOTTOM admission slot/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

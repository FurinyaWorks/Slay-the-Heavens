import test from 'node:test';
import luaparse from 'luaparse';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runLua } from '../scripts/test-lua.mjs';

const entryPath = 'src/lua/abyss_ui.lua';

function resolveOptionsTable(startsRoot,arg){
 if(arg?.type==='TableConstructorExpression')return arg;
 if(arg?.type==='CallExpression'&&arg.base?.type==='Identifier'&&arg.base.name==='setmetatable'){
  const first=arg.arguments?.[0];
  if(first?.type==='TableConstructorExpression')return first;
  if(first?.type==='Identifier'){
   const matches=[];
   const findLocal=node=>{
    if(!node||typeof node!=='object')return;
    if(node.type==='LocalStatement'){
     node.variables.forEach((variable,i)=>{
      if(variable?.type==='Identifier'&&variable.name===first.name&&node.init[i])matches.push(node.init[i]);
     });
    }
    for(const value of Object.values(node))if(Array.isArray(value))value.forEach(findLocal);else if(value&&typeof value==='object')findLocal(value);
   };
   findLocal(startsRoot);
   assert.equal(matches.length,1,'one local '+first.name+' options table');
   return matches[0];
  }
 }
 return arg;
}

function assertCurrentCampaignEntry(source){
 const ast=luaparse.parse(source,{luaVersion:'5.3'});
 const starts=ast.body.filter(node=>node.type==='FunctionDeclaration'&&node.identifier?.name==='OnStart');
 assert.equal(starts.length,1,'one real current OnStart');
 const constructors=[],updates=[];
 const visit=node=>{
  if(!node||typeof node!=='object')return;
  if(node.type==='CallExpression'&&node.base?.type==='MemberExpression'){
   if(node.base.base?.name==='GameUI'&&node.base.identifier.name==='new')constructors.push(node);
   if(node.base.base?.name==='script'&&node.base.identifier.name==='EnableUpdate')updates.push(node);
  }
  for(const value of Object.values(node))if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')visit(value);
 };
 visit(starts[0]);assert.equal(constructors.length,1,'one actual GameUI constructor');
 const options=resolveOptionsTable(starts[0],constructors[0].arguments[4]);assert.equal(options?.type,'TableConstructorExpression');
 const field=name=>{const rows=options.fields.filter(row=>row.type==='TableKeyString'&&row.key.name===name);assert.equal(rows.length,1,'one current '+name+' field');return rows[0].value;};
 assert.equal(field('campaign').type,'BooleanLiteral');assert.equal(field('campaign').value,true);
 assert.equal(field('campaignProfile').type,'StringLiteral');
 assert.ok(['"release-three-act"',"'release-three-act'"].includes(field('campaignProfile').raw),'current three-act release profile');
 assert.equal(updates.length,1,'startup enables the real update loop exactly once');
 assert.equal(updates[0].arguments[0]?.type,'BooleanLiteral');assert.equal(updates[0].arguments[0].value,true);
}
test('current native entry keeps one enabled three-act release campaign constructor and real update loop',()=>{
 const source=readFileSync(entryPath,'utf8');assertCurrentCampaignEntry(source);
 assertCurrentCampaignEntry(source.replaceAll('\r\n','\n').replaceAll('\n','\r\n'));
 for(const [before,after]of [['campaign = true','campaign = false'],['campaign = true,',''],['campaign = true,','campaign = true, campaign = true,'],
  ['campaignProfile = "release-three-act",',''],['release-three-act','full-source'],['release-three-act','competition-two-act'],
  ['campaignProfile = "release-three-act",','campaignProfile = "release-three-act", campaignProfile = "release-three-act",'],
  ['script:EnableUpdate(true)','script:EnableUpdate(false)']]){
  const mutant=source.replace(before,after);assert.notEqual(mutant,source,'current negative control changes real source');assert.throws(()=>assertCurrentCampaignEntry(mutant));
 }
});

test('formal OnStart reaches the release-three-act dual-class endpoint and retains explicit competition-two-act compatibility', () => {
  const result = runLua('tests/lua/formal_campaign_entry.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /FORMAL_CAMPAIGN_ENTRY_PASS 4; controlled room completions; native\/natural NOT_RUN/);
});

// Keep the original future-campaign scenario under an explicit test-only full-source profile.
test('explicit full-source future/test host retains the original Act3 and locked Act4 scenario', () => {
  const result = runLua('tests/lua/full_source_campaign_entry.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /FULL_SOURCE_CAMPAIGN_ENTRY_PASS 3; controlled room completions; native\/natural NOT_RUN/);
});

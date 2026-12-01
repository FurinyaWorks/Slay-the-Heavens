import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import luaparse from 'luaparse';
import {runStatic,reviewResponsibilityComplexity} from '../scripts/check-lua-static.mjs';
import {discoverSources,measureSources} from '../scripts/lua-quality-metrics.mjs';
import {analyzeSources} from '../scripts/check-architecture.mjs';

const file='src/lua/abyss_act1_events.lua';
const read=p=>readFileSync(p,'utf8').replaceAll('\r\n','\n');
const handlers=['sssserpent','big_fish','accursed_blacksmith','scrap_ooze','transmogrifier','bonfire'];

test('Act1 local choices have a CC15 dispatcher and event-owned handlers',()=>{
 const sources=discoverSources();const rows=runStatic(['--max-cyclomatic-complexity','0','--only','561']).diagnostics;
 const measured=measureSources(sources,rows);assert.deepEqual(measured.errors,[]);
 const functions=measured.modules.find(m=>m.file===file).functions;
 assert.equal(functions.find(f=>f.name==='M.choose').complexity<=15,true,'M.choose must remain at CC15 or less');
 for(const name of handlers)assert(functions.some(f=>f.name==='choiceHandlers.'+name),'event-owned handler '+name);
 const report=reviewResponsibilityComplexity(rows,sources);assert.deepEqual(report.errors,[]);
});

function replay(source,fixture,group){
 mkdirSync('build/act1-choice',{recursive:true});
 const dir=mkdtempSync('build/act1-choice/vm-');
 try{
  const output=join(dir,'graph.jsonl');
  const result=spawnSync(process.execPath,['--max-old-space-size=768','tests/helpers/act1-choice-vm.mjs'],{
   input:JSON.stringify({source,fixture,output,group}),encoding:'utf8',timeout:60000,maxBuffer:1024**2,
  });
  assert.equal(result.error,undefined,result.error?.message);assert.equal(result.status,0,result.stderr);
  return {...JSON.parse(result.stdout),graph:readFileSync(output)};
 }finally{rmSync(dir,{recursive:true,force:true});}
}

test('Act1 graph framing preserves original complete bytes for escaped labels and graph values',()=>{
 mkdirSync('build/act1-choice',{recursive:true});
 const dir=mkdtempSync('build/act1-choice/framing-'),fixture=join(dir,'probe.lua');
 try{
  writeFileSync(fixture,String.raw`local label='label "quote" \\ backslash\n\t\0 中文 😀'
local owner={value='中文\0😀',words={'0000000000000000','0000000000000063'},counter=0}
local key={};local callback=function()end
local thread=coroutine.create(function()end)
local root=setmetatable({owner=owner,alias=owner,[key]=key,[true]=false,[0]='zero',[-1]='negative',callback=callback,thread=thread,returns=table.pack(false,nil,'error \"body\"\nline',nil)}, {__index={meta='kept'}})
root.self=root
ACT1_GRAPH_WRITE(root,label)
owner.counter=1;owner.words[2]='0000000000000064';root.alias={value=owner.value};root.returns=table.pack(false,nil,'error \"body\"\nline')
ACT1_GRAPH_WRITE(root,'mutation')
ACT1_GRAPH_WRITE(nil,'empty')
`);
  const result=replay(read(file),fixture);
  assert.equal(result.status,0,result.error);assert.equal(result.checkpoints,3);assert.deepEqual(result.logs,[]);
  assert.equal(result.bytes,2180);assert.equal(result.graph.length,2180);
  assert.equal(createHash('sha256').update(result.graph).digest('hex'),'e17ea907c393e5d4e29df9ff781b989309f4dc2a8ae42ccfd36997707cab0d24');
  for(const line of result.graph.toString().trimEnd().split('\n')){
   const {label,graph}=JSON.parse(line);assert.equal(line,JSON.stringify({label,graph}),'original JSON framing');
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});

for(const fixture of ['tests/lua/act1_event_content.lua','tests/lua/scrap_ooze.lua','tests/lua/transmogrifier.lua'])
 test(`${fixture}: current VM passes with observed state graphs`,()=>{
  const current=replay(read(file),fixture);
  assert.equal(current.status,0,current.error);
  assert(current.checkpoints>0);
 });

test('Act1 architecture analysis passes with zero errors',()=>{
 const sources=Object.fromEntries(Object.entries(discoverSources()).map(([p,s])=>[p.slice(8,-4).replaceAll('/','.'),s]));
 const policy=JSON.parse(read('config/architecture.json'));
 assert.deepEqual(analyzeSources(sources,policy).errors,[]);
});

test('every extracted Act1 root and nested callback keeps the existing CC15 hard gate',()=>{
 for(const name of ['M.choose','bonfireReward','bonfireCurseReward',...handlers.map(n=>'choiceHandlers.'+n)]){
  const source=`function ${name}() return function() end end`;
  const row=(column,subject)=>({file,line:1,column,code:'W561',message:`cyclomatic complexity of ${subject} is too high (16 > 0)`});
  const errors=reviewResponsibilityComplexity([row(1,'main chunk'),row(1,`function '${name}'`),row(source.indexOf('function()')+1,'function')],{[file]:source}).errors;
  assert(errors.some(e=>e.message===`Responsibility complexity 16 exceeds 15: function '${name}'`));
  assert(errors.some(e=>e.message==='Responsibility complexity 16 exceeds 15: function'));
 }
 assert(reviewResponsibilityComplexity([],{[file]:'function M.choose()end'}).errors.some(e=>e.message.includes('missing or duplicated')));
});

for(const [name,from,to,fixture,expected] of [
 ['serpent gold',"Run.gainGold(staged,175)","Run.gainGold(staged,176)",'tests/lua/act1_event_content.lua','275.0 ~= 274'],
 ['blacksmith upgrade count',"(instance.upgraded and 1 or 0))+1","(instance.upgraded and 1 or 0))+2",'tests/helpers/act1-choice-boundaries.lua','2 ~= 1'],
 ['inclusive ooze threshold',"if roll>=99-event.chance then","if roll>99-event.chance then",'tests/lua/scrap_ooze.lua','nil ~= result'],
])test(`existing behavior assertions reject parsed ${name} semantic mutation`,()=>{
 const source=read(file);assert.equal(source.split(from).length,2,'one actual mutation site');
 const mutant=source.replace(from,to);luaparse.parse(mutant,{luaVersion:'5.3'});
 const result=replay(mutant,fixture,fixture.includes('boundaries')?1:undefined);assert.equal(result.status,2,'actual assertion failure');
 assert.match(result.error,new RegExp('^'+fixture.replaceAll('.','\\.')+':'+(fixture.includes('boundaries')?'13':'4')+': '));
 assert(result.error.endsWith(expected),result.error);
});

for(const group of [1,2,3,4])test(`Act1 failure boundaries ${group}/4 pass in live VM`,()=>{
 const current=replay(read(file),'tests/helpers/act1-choice-boundaries.lua',group);
 assert.equal(current.status,0,current.error);
 assert(current.checkpoints>0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import luaparse from 'luaparse';
import {runStatic,reviewResponsibilityComplexity} from '../scripts/check-lua-static.mjs';
import {discoverSources,measureSources} from '../scripts/lua-quality-metrics.mjs';
import {analyzeSources} from '../scripts/check-architecture.mjs';

const file='src/lua/abyss_defect_engine_cards.lua';
const read=p=>readFileSync(p,'utf8').replaceAll('\r\n','\n');

test('Defect pure-plan dispatcher and extracted responsibilities retain CC15',()=>{
 const sources=discoverSources(),rows=runStatic(['--max-cyclomatic-complexity','0','--only','561']).diagnostics;
 const measured=measureSources(sources,rows);assert.deepEqual(measured.errors,[]);
 const functions=measured.modules.find(m=>m.file===file).functions;
 assert(functions.find(f=>f.name==='M.planEffect').complexity<=15,'planEffect CC15');
 assert.deepEqual(reviewResponsibilityComplexity(rows,sources).errors,[]);
});

function replay(source,fixture,{group,mode='runtime'}={}){
 mkdirSync('build/defect-plan',{recursive:true});const dir=mkdtempSync('build/defect-plan/vm-');
 try{
  const output=join(dir,'graph.jsonl'),result=spawnSync(process.execPath,['--max-old-space-size=768','tests/helpers/defect-plan-vm.mjs'],{
   input:JSON.stringify({source,fixture,mode,group,output}),encoding:'utf8',timeout:30000,maxBuffer:1024**2,
  });
  assert.equal(result.error,undefined,result.error?.message);assert.equal(result.status,0,result.stderr);
  return {...JSON.parse(result.stdout),graph:readFileSync(output)};
 }finally{rmSync(dir,{recursive:true,force:true});}
}

const boundaryProofs=[];
function runLive(fixture,options={}){
 const current=replay(read(file),fixture,options);
 assert.equal(current.status,0,current.error);
 assert(current.checkpoints>0);
 if(options.mode==='plans')boundaryProofs.push(current);
 return current;
}

test('existing complete Defect engine gameplay fixture passes in live VM',()=>runLive('tests/lua/defect_engine_build.lua'));

const roots=['M.planEffect','change',...['growClaws','loseSteamBlock','reduceStreamlineCost','aggregateEnergy','autoShields','blizzardDamage','chaosOrbs','chillOrbs','randomEngineAttack','engineRandomRounds','sunderDamage','engineSunderRefund','tempestOrbs','engineChannelRounds','engineEvokeRounds'].map(n=>'planHandlers.'+n)];
test('every pure planner and nested callback retains the same CC15 hard limit',()=>{
 for(const name of roots){
  const source=`function ${name}()return function()end end`;
  const row=(column,subject)=>({file,line:1,column,code:'W561',message:`cyclomatic complexity of ${subject} is too high (16 > 0)`});
  const errors=reviewResponsibilityComplexity([row(1,'main chunk'),row(1,`function '${name}'`),row(source.indexOf('function()')+1,'function')],{[file]:source}).errors;
  assert(errors.some(e=>e.message===`Responsibility complexity 16 exceeds 15: function '${name}'`));
  assert(errors.some(e=>e.message==='Responsibility complexity 16 exceeds 15: function'));
 }
 assert(reviewResponsibilityComplexity([],{[file]:'function M.planEffect()end'}).errors.some(e=>e.message.includes('missing or duplicated')));
});

test('Defect engine architecture analysis passes with zero errors',()=>{
 const sources=Object.fromEntries(Object.entries(discoverSources()).map(([p,s])=>[p.slice(8,-4).replaceAll('/','.'),s]));
 const policy=JSON.parse(read('config/architecture.json'));
 assert.deepEqual(analyzeSources(sources,policy).errors,[]);
});

for(const group of [1,2,3,4])test(`Defect planner boundaries ${group}/4 pass in live VM`,()=>runLive('tests/helpers/defect-plan-boundaries.lua',{mode:'plans',group}));

test('the boundary partitions execute every actual planner and every registered case exactly once',()=>{
 assert.equal(boundaryProofs.length,4);
 const source=read(file),names=[...source.matchAll(/^function planHandlers\.([^ (]+)\(/gm)].map(m=>m[1]);
 const aliases=[...source.matchAll(/^planHandlers\.([^ =]+)=planHandlers\./gm)].map(m=>m[1]);
 assert.equal(names.length,15);assert.equal(aliases.length,2);
 const executed=new Set(boundaryProofs.flatMap(p=>p.labels).filter(x=>x.startsWith('plan:')).map(x=>x.slice(5)));
 for(const op of [...names,...aliases])assert(executed.has(op),'unexecuted planner '+op);
 const cases=boundaryProofs.flatMap(p=>p.logs.flatMap(line=>{const m=/^PASS defect boundaries (\d+) /.exec(line);return m?[Number(m[1])]:[]})).sort((a,b)=>a-b);
 assert.deepEqual(cases,Array.from({length:13},(_,i)=>i+1));
});

for(const [name,from,to,group,expected]of [
 ['Claw exhaust exclusion','ipairs({state.hand,state.draw,state.discard})','ipairs({state.hand,state.draw,state.discard,state.exhaust})',1,'4 ~= 3'],
 ['random input RNG purity',"Random.cloneState(assert(state.cardRandomRng,'random attack requires cardRandomRng'))","assert(state.cardRandomRng,'random attack requires cardRandomRng')",4,'1 ~= 0'],
 ['X free payment','p.consumeAllEnergy=context.freeToPlayOnce~=true','p.consumeAllEnergy=context.freeToPlayOnce==true',2,'false ~= true'],
 ['final evoke continuation','p.top[2]=nextRound(op,1,effect.remaining-1)end','p.top[2]=nextRound(op,1,effect.remaining)end',3,'2 ~= 1'],
])test(`real boundary assertions reject ${name} semantic mutation`,t=>{
 const source=read(file);assert.equal(source.split(from).length,2,'one real mutation site');
 const mutant=source.replace(from,to);luaparse.parse(mutant,{luaVersion:'5.3'});
 const result=replay(mutant,'tests/helpers/defect-plan-boundaries.lua',{mode:'plans',group});
 assert.equal(result.status,2,'actual Lua assertion rather than harness failure');
 assert.equal(result.error,'tests/helpers/defect-plan-boundaries.lua:10: '+expected);
 t.diagnostic(JSON.stringify({name,error:result.error}));
});

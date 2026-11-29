import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, cpSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import luaparse from 'luaparse';
import { runLua } from './test-lua.mjs';
import { sha256 } from './evidence-files.mjs';

const require = createRequire(import.meta.url);
const { to_jsstring, to_luastring } = require('fengari');
const { luaO_chunkid } = require('fengari/src/lobject.js');
const { LUA_IDSIZE } = require('fengari/src/luaconf.js');
const criticalIds = ['M1', 'M2', 'M3', 'M4'];

export function selectMutations(operators, args) {
  const byId = new Map(operators.map(operator => [operator.id, operator]));
  if (byId.size !== operators.length || criticalIds.some(id => !byId.has(id))) {
    throw new Error('Expected distinct mutation IDs including the four critical operators');
  }
  const ids = [];
  for (let index = 0; index < args.length; index += 2) {
    const id = args[index + 1];
    if (args[index] !== '--id' || !byId.has(id) || ids.includes(id)) {
      throw new Error('Select each registered mutation with a distinct --id <ID>');
    }
    ids.push(id);
  }
  return (ids.length ? ids : criticalIds).map(id => byId.get(id));
}

export function classifyMutation(result, proof) {
  if(result.error)return result.error.code==='ETIMEDOUT'?'timeout':'infrastructure_error';
  if(result.signal||result.status==null)return 'infrastructure_error';
  if(result.status===0)return 'survived';
  if(result.status!==1)return 'infrastructure_error';
  if(!proof)return 'inconclusive';
  const source = proof.directory
    ? to_jsstring(luaO_chunkid(to_luastring('@' + resolve(proof.directory, proof.file)), LUA_IDSIZE))
    : proof.file;
  const location = `${source.replaceAll('\\', '/')}:${proof.line}:`;
  const [message, traceback, builtin, caller] = (result.stderr ?? '').replaceAll('\\', '/').split(/\r?\n/);
  const assertion = `${location} ${proof.marker}`;
  return (message === assertion || message.startsWith(assertion + ' '))
    && traceback === 'stack traceback:'
    && /^\t\[JS\]: in function '(assert|error)'$/.test(builtin)
    && caller?.startsWith(`\t${location} `)
    ? 'killed_by_assertion' : 'inconclusive';
}
function invoke(script,cwd,{timeout=15000,caseName}={}) {
  try{return runLua(script,{cwd,timeout,caseName});}catch(error){return {status:null,stdout:'',stderr:error.message,error:{code:error.cause?.code??'RUNNER_ERROR'}};}
}
export function runMutation(operator,{root=process.cwd(),runner=invoke,deadline=Date.now()+120000}={}) {
  const started=Date.now();
  const sourceFile=join(root,operator.source),rawSource=readFileSync(sourceFile),source=rawSource.toString('utf8').replaceAll('\r\n','\n');
  const rawTest=readFileSync(join(root,operator.test)),testSource=rawTest.toString('utf8').replaceAll('\r\n','\n');
  const lines=testSource.split('\n'),origins=lines.flatMap((line,i)=>line.includes(operator.assertionSource)?[i+1]:[]);
  const report={id:operator.id,sourceSha256:sha256(rawSource),testSha256:sha256(rawTest),runtime:process.version,
    diff:{before:operator.before,after:operator.after},baseline:'not_run',syntax:'not_run',status:'not_run',test:operator.test,caseName:operator.caseName};
  let directory;
  try{
    if(origins.length!==1)throw new Error('Assertion origin must be unique');
    directory=mkdtempSync(join(tmpdir(),'abyss-mutation-'));
    for(const dir of ['src/lua','build/lua','tests/lua'])cpSync(join(root,dir),join(directory,dir),{recursive:true});
    const baseline=runner(operator.test,directory,{timeout:Math.max(1,Math.min(15000,deadline-Date.now())),caseName:operator.caseName});report.baselineResult=baseline;
    const baselineStatus=classifyMutation(baseline);
    if(baselineStatus!=='survived'){report.baseline='fail';report.status=baselineStatus;return report;}
    report.baseline='pass';
    if(source.split(operator.before).length!==2){report.status='invalid_mutant';report.reason='Non-unique or missing source anchor';return report;}
    const mutant=source.replace(operator.before,operator.after);
    try{luaparse.parse(Buffer.from(mutant).toString('latin1'),{luaVersion:'5.3',encodingMode:'pseudo-latin1'});report.syntax='pass';}
    catch(error){report.syntax='fail';report.status='invalid_mutant';report.reason=error.message;return report;}
    writeFileSync(join(directory,operator.source),mutant);
    report.assertion={file:operator.test,line:origins[0],marker:operator.marker};
    const result=runner(operator.test,directory,{timeout:Math.max(1,Math.min(15000,deadline-Date.now())),caseName:operator.caseName});report.result=result;report.status=classifyMutation(result,{...report.assertion,directory});
    return report;
  }catch(error){report.status='infrastructure_error';report.reason=error.message;return report;}
  finally{
    report.durationMs=Date.now()-started;report.originalUnchanged=sha256(readFileSync(sourceFile))===report.sourceSha256;
    // Only remove the directory returned by mkdtemp above; never a caller path.
    if (directory) rmSync(directory,{recursive:true,force:true});
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  try{
    const args=process.argv.slice(2);
    const operators=selectMutations(JSON.parse(readFileSync('config/critical-mutations.json','utf8')),args);
    const started=Date.now(),results=[];
    for(const operator of operators) {
      if(Date.now()-started>=120000) {results.push({id:operator.id,status:'not_run',reason:'120s round budget'});continue;}
      const result=runMutation(operator,{deadline:started+120000});results.push(result);console.log(`${result.id}: ${result.status} (${result.durationMs}ms)`);
    }
    const dir=join('build/test-strength',randomUUID());mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'report.json'),JSON.stringify({scope:args.length?'Selected registered Lua regressions':'Four critical Lua regressions',results,durationMs:Date.now()-started},null,2)+'\n');
    console.log(`Mutation evidence: ${join(dir,'report.json')}`);
    if(results.some(row=>row.status!=='killed_by_assertion'||!row.originalUnchanged))process.exitCode=1;
  }catch(error){console.error(error.message);process.exitCode=1;}
}

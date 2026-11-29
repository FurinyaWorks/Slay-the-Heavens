// Historical CI inputs only. Full discovery, execution, costs and thresholds stay raw.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {types} from 'node:util';
import {join,resolve} from 'node:path';
import {exactSourceContinuation} from './exact-source-continuation.mjs';
const hash=source=>createHash('sha256').update(source).digest('hex');
const gitBlob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const lf=source=>source.replaceAll('\r\n','\n');
const bytes=readFileSync(new URL('./v212-historical-source.json.gz',import.meta.url));
assert.equal(hash(bytes),'50e582430985b738585ec5690b442affb29b27cfda40ecd5c11e03acde012186','immutable v2.1.2 Git source continuation');
const packet=JSON.parse(gunzipSync(bytes));
assert.equal(packet.schemaVersion,1);assert.equal(packet.normalization,'LF');
assert.equal(packet.beforeCommit,'2ab5404e44c5a57a89d6ffedbacd5bbb1ceb03a3');
assert.equal(packet.afterCommit,'96a5a53ff1e6f58f97029effff8faaca34840112');
const freeze=v=>{if(v&&typeof v==='object'&&!Object.isFrozen(v)){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
function completeText(source){
 if(typeof source!=='string')return null;
 const normalized=lf(source);
 return source===normalized||source===normalized.replaceAll('\n','\r\n')?normalized:null;
}
function matches(source,binding){
 const normalized=completeText(source);
 return !!binding&&normalized!==null&&hash(normalized)===binding.sha256&&gitBlob(normalized)===binding.gitBlob;
}
for(const [path,row]of Object.entries(packet.files)){
 assert(matches(row.before.source,row.before),'complete v2.1.2 predecessor: '+path);
 if(row.after){assert.match(row.after.sha256,/^[0-9a-f]{64}$/);assert.match(row.after.gitBlob,/^[0-9a-f]{40}$/);}
}
const continuations=new Map(Object.entries(packet.files).filter(([,row])=>row.after).map(([path,row])=>[path,exactSourceContinuation({path,...row})]));
for(const [path,row]of Object.entries(packet.runtimeReceipt.files))if(row.before)assert(matches(row.before.source,row.before),'immutable runtime receipt predecessor: '+path);
assert.equal(packet.menuCheckpoint.commit,'dd410cdfba19475b99ae3e2aa89a5d1aa36d2e7c');
for(const [path,binding]of Object.entries(packet.menuCheckpoint.sources))assert(matches(binding.source,binding),'complete menu checkpoint Git source: '+path);
for(const checkpoint of Object.values(packet.historicalCheckpoints??{}))for(const [path,binding]of Object.entries(checkpoint.files))
 assert(matches(binding.before.source,binding.before),'complete historical checkpoint Git source: '+path);
export const v212HistoricalProof=freeze(packet);
let activeBatch=null;
export function withV212RuntimeBatch(callback,{read=readFileSync,identity=packet.afterTree}={}){
 assert.equal(identity,packet.afterTree,'known runtime batch identity');
 assert.equal(typeof callback,'function','synchronous runtime batch callback');
 assert(!types.isAsyncFunction(callback),'synchronous runtime batch callback');
 if(activeBatch){
  assert.equal(read,activeBatch.read,'different runtime batch reader cannot inherit authorization');
  assert.equal(identity,activeBatch.identity,'same runtime batch identity');
  const result=callback();assert(!result||typeof result.then!=='function','synchronous runtime batch callback');return result;
 }
 assertV212RuntimeCurrent(read);
 activeBatch={read,identity};let result;
 try{
  result=callback();assert(!result||typeof result.then!=='function','synchronous runtime batch callback');
 }finally{activeBatch=null;}
 assertV212RuntimeCurrent(read);
 return result;
}
function runtimePath(path){return path==='config/architecture.json'||path.startsWith('src/lua/');}
export function v212RuntimeProjectionReader(read,runtimeRead=readFileSync){
 return(path,...args)=>typeof path==='string'&&runtimePath(path)
  ?withV212RuntimeBatch(()=>read(path,...args),{read:runtimeRead}):read(path,...args);
}
export function assertV212RuntimeCurrent(read=readFileSync){
 for(const [path,binding]of Object.entries(packet.currentRuntime)){
  let source;try{source=read(path,'utf8');}catch(error){assert.fail('v2.1.2 linked runtime missing: '+path+': '+error.message);}
  assert(matches(source,binding),'v2.1.2 linked runtime identity: '+path);
 }
}
// Explicit current-source admission. The old epoch and its owner/read contracts
// remain unchanged; current bytes can enter its oracle only after raw validation.
export function v212CurrentSourceEpoch(epoch,{sourceRoot=process.cwd()}={}){
 assert.equal(typeof epoch.preCombinedSource,'function','synchronous current source projection');
 assert(!types.isAsyncFunction(epoch.preCombinedSource),'synchronous current source projection');
 assert(Object.isFrozen(epoch.proof.current),'immutable original runtime receipt');
 assert.equal(hash(JSON.stringify(epoch.proof.current)),packet.runtimeReceipt.sourceEpochCurrentSha256,'original runtime receipt for current admission');
 const owners=Object.freeze(Object.keys(packet.currentRuntime).sort());
 const root=resolve(sourceRoot);
 const historicalRead=path=>Object.hasOwn(epoch.proof.current,path)?epoch.proof.current[path]?.source??null:null;
 function verify(read){
  const actual=['config/architecture.json',...readdirSync(join(root,'src/lua'),{recursive:true})
   .filter(path=>path.endsWith('.lua')).map(path=>'src/lua/'+path.replaceAll('\\','/'))].sort();
  assert.deepEqual(actual,owners,'complete raw v2.1.2 runtime discovery');
  assertV212RuntimeCurrent(read);
 }
 return Object.freeze({owners,preCombinedSource(path,source,{target,readSource=path=>readFileSync(join(root,path),'utf8')}={}){
  assert(Object.hasOwn(epoch.proof.targets,target),'unknown source target');
  if(!Object.hasOwn(epoch.proof.current,path)||!Object.hasOwn(packet.currentRuntime,path)
   ||!matches(source,packet.currentRuntime[path]))return source;
  assert.equal(typeof readSource,'function','current runtime reader');
  verify(readSource);
  const result=epoch.preCombinedSource(path,epoch.proof.current[path].source,{target,readSource:historicalRead});
  assert(!result||typeof result.then!=='function','synchronous current source projection');
  // No live sample or authorization survives this invocation. In particular,
  // a successful entry cannot authorize bytes changed during the projection.
  verify(readSource);
  return result;
 }});
}
export function beforeV212Wiring(path,source){
 const row=packet.wiring?.[path];
 if(!row||!matches(source,row.after))return source;
 return source.includes('\r\n')?row.before.source.replaceAll('\n','\r\n'):row.before.source;
}
function checkpoint(view){
 assert(Object.hasOwn(packet.historicalCheckpoints,view),'known historical Git checkpoint');
 return packet.historicalCheckpoints[view];
}
function sourceRow(path,runtimeReceipt=false){
 const rows=typeof runtimeReceipt==='string'?checkpoint(runtimeReceipt).files:
  runtimeReceipt&&Object.hasOwn(packet.runtimeReceipt.files,path)?packet.runtimeReceipt.files:packet.files;
 return Object.hasOwn(rows,path)?rows[path]:undefined;
}
export function beforeV212HistoricalSource(path,source,read=readFileSync,runtimeReceipt=false){
 if(typeof path!=='string'||(!sourceRow(path,runtimeReceipt)&&!Object.hasOwn(packet.wiring??{},path)))return source;
 const input=source;source=beforeV212Wiring(path,source);
 const row=sourceRow(path,runtimeReceipt);
 if(!row?.before||!row.after||!matches(source,row.after))return source;
 if(runtimePath(path)&&activeBatch?.read!==read)assertV212RuntimeCurrent(read);
 const prior=typeof runtimeReceipt==='string'||runtimeReceipt&&Object.hasOwn(packet.runtimeReceipt.files,path)?row.before.source:continuations.get(path).project(path,source,row.before);
 return typeof input==='string'&&input.includes('\r\n')?prior.replaceAll('\n','\r\n'):prior;
}
export function v212HistoricalRead(read=readFileSync,runtimeRead=read,runtimeReceipt=false){
 if(typeof runtimeReceipt==='string')checkpoint(runtimeReceipt);
 else assert.equal(typeof runtimeReceipt,'boolean','known historical source view');
 return(path,encoding)=>{
  if(typeof path!=='string'||(!sourceRow(path,runtimeReceipt)&&!Object.hasOwn(packet.wiring??{},path)))return read(path,encoding);
  const row=sourceRow(path,runtimeReceipt);let raw;
  try{raw=read(path,encoding);}catch(error){
   if(error.code!=='ENOENT'||row?.after!==null||!row.before)throw error;
   if(activeBatch?.read!==runtimeRead)assertV212RuntimeCurrent(runtimeRead);
   return encoding?row.before.source:Buffer.from(row.before.source);
  }
  if(typeof raw!=='string'&&!Buffer.isBuffer(raw))return raw;
  const source=typeof raw==='string'?raw:raw.toString('utf8');
  const prior=beforeV212HistoricalSource(path,source,runtimeRead,runtimeReceipt);
  return typeof raw==='string'?prior:prior===source?raw:Buffer.from(prior);
 };
}
function inventory(kind){assert(['js','lua'].includes(kind),'known v2.1.2 inventory');return packet.inventory;}
export function assertV212RawInventory(paths,kind='js'){
 assert.deepEqual([...paths].sort(),inventory(kind).after[kind],'complete raw v2.1.2 '+(kind==='lua'?'Lua discovery':kind)+' inventory');
}
export function beforeV212Inventory(paths,kind='js',read=readFileSync){
 const proof=inventory(kind),added=proof.after[kind].filter(path=>!proof.before[kind].includes(path));
 if(!added.some(path=>paths.includes(path)))return [...paths];
 assertV212RawInventory(paths,kind);
 for(const path of added)assert(matches(read(path,'utf8'),proof.added[path]),'fresh added inventory source (v2.1.2): '+path);
 for(const path of proof.before[kind].filter(path=>!proof.after[kind].includes(path))){
  try{readFileSync(path,'utf8');assert.fail('retired v2.1.2 inventory source still exists: '+path);}catch(error){if(error.code!=='ENOENT')throw error;}
 }
 return [...proof.before[kind]];
}
export function beforeV212RuntimeInventory(paths,read=readFileSync){
 assert.deepEqual([...paths].sort(),Object.keys(packet.currentRuntime).sort(),'complete raw v2.1.2 runtime discovery');
 if(activeBatch?.read!==read)assertV212RuntimeCurrent(read);
 return [...packet.runtimeReceipt.paths];
}
// docs/CI.md records the Owner's 2026-11-07 retirement of prediction admission.
// This named receipt retains the last passing historical inputs and assertions.
// Actual raw Full discovery, costs and physical guards are checked separately.
export function v212MenuCheckpoint(read=readFileSync){
 const checkpoint=packet.menuCheckpoint;
 // The imported scheduling functions and costs still have these exact Git bytes.
 // A later implementation cannot silently borrow this checkpoint's authorization.
 for(const path of checkpoint.algorithmInputs)assert(matches(read(path,'utf8'),checkpoint.sources[path]),'fresh menu checkpoint scheduling source: '+path);
 return checkpoint;
}
export function v212MenuPriorInventory(paths,kind='js'){
 inventory(kind);
 assert.deepEqual([...paths].sort(),packet.menuCheckpoint.inventory[kind],'complete menu checkpoint '+(kind==='lua'?'Lua':'JS')+' discovery');
 return [...packet.inventory.before[kind]];
}
export function v212MenuCheckpointRead(path,encoding){
 assert(Object.hasOwn(packet.menuCheckpoint.sources,path),'known menu checkpoint source: '+path);
 const source=packet.menuCheckpoint.sources[path].source;
 return encoding?source:Buffer.from(source);
}
// The 725/1356 observations belong to this exact successful Hosted source tree.
// Later removals do not alter that historical capacity witness or raw Full discovery.
export function v212CalibrationCheckpoint(read=readFileSync){
 v212MenuCheckpoint(read); // Authenticate the unchanged imported scheduling code.
 return packet.calibrationCheckpoint;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,existsSync,rmSync,symlinkSync,renameSync,copyFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {actorPresenceBefore,actorPresenceSourceProof as proof,preActorPresenceSource as project,actorPresenceReader,prepareActorPresenceRetirement as retire} from './helpers/actor-presence-source-inverse.mjs';
import {preM7FinalSource,m7FinalReader} from './helpers/m7-core-final-source-inverse.mjs';
import {preRelicQuerySource,relicQueryReader} from './helpers/relic-query-source-inverse.mjs';
import {prepareRound3CatalogModuleRetirement as retireHistoricalCatalog} from './helpers/round3-catalog-source-inverse.mjs';
import {copyCurrentSourceFixture} from './helpers/isolated-current-source.mjs';
import {preActorPresenceSource as frozenProject,actorPresenceReader as frozenReader} from './helpers/epochs/actor/tests/helpers/actor-presence-source-inverse.mjs';
import {prepareRound3CatalogModuleRetirement as frozenCatalogRetirement,round3CatalogProof} from './helpers/epochs/develop/tests/helpers/round3-catalog-source-inverse.mjs';
import {sourceEpoch} from './helpers/combined-epoch/source-epoch.mjs';
import {v212CurrentSourceEpoch,v212HistoricalProof} from './helpers/v212-historical-source.mjs';
const read=p=>readFileSync(p,'utf8').replaceAll('\r\n','\n');
const hash=s=>createHash('sha256').update(s).digest('hex');
const owners=Object.keys(proof.files),originals=owners.filter(p=>Object.hasOwn(proof.files[p],'beforeSource'));
const historicalRead=path=>{const source=sourceEpoch.proof.targets.actor.files[path]?.source;assert.equal(hash(source),proof.files[path].afterSha256,'authenticated original actor after source: '+path);return source;};
const leaf='src/lua/abyss_actor_presence.lua',config='config/architecture.json';
const isolated=t=>{const directory=mkdtempSync(join(tmpdir(),'actor-presence-source-'));t.after(()=>rmSync(directory,{recursive:true,force:true}));return directory;};
function write(root,path,source){const target=join(root,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,source);return target;}
function link(t,target,path,type){
 try{symlinkSync(target,path,type);return true;}
 catch(error){if(!['EPERM','EACCES','ENOTSUP'].includes(error.code))throw error;t.skip('symlink unavailable: '+error.code);return false;}
}

test('the immutable archive authenticates all 333 complete sources without inventing leaf history',()=>{
 assert.equal(Object.keys(actorPresenceBefore.files).length,333);
 assert.equal(actorPresenceBefore.revision,'2ad07111e3d5b5cb52b4229860b3b780941e29a9');
 for(const [name,row]of Object.entries(actorPresenceBefore.files)){
  assert.equal(row.path,'src/lua/'+name+'.lua');assert.equal(hash(row.source),row.sha256);
  assert.equal(createHash('sha1').update(`blob ${Buffer.byteLength(row.source)}\0`).update(row.source).digest('hex'),row.gitBlob);
  assert(Object.isFrozen(row));
 }
 assert.equal(actorPresenceBefore.files.abyss_actor_presence,undefined);
 assert.deepEqual(Object.keys(proof.files[leaf]),['afterSha256']);
 assert(Object.isFrozen(actorPresenceBefore)&&Object.isFrozen(actorPresenceBefore.files));
 assert(Object.isFrozen(proof)&&Object.isFrozen(proof.files));
 assert.equal(owners.length,6);assert.equal(originals.length,5);
});

test('every exact entry freshly reads each of the six raw owners once through nested readers',()=>{
 // The original 6-owner contract is tested against its authenticated epoch, not today's wider closure.
 const project=frozenProject,actorPresenceReader=frozenReader,read=historicalRead;
 for(const path of originals)for(const wrapper of [r=>r,actorPresenceReader,r=>actorPresenceReader(actorPresenceReader(r))]){
  const counts=new Map(),reader=wrapper(p=>{counts.set(p,(counts.get(p)??0)+1);return read(p);});
  for(let repeat=1;repeat<=2;repeat++){
   assert.equal(project(path,read(path),{readSource:reader}),proof.files[path].beforeSource);
   assert.deepEqual([...counts.entries()],owners.map(p=>[p,repeat]));
  }
 }
 for(const path of originals){
  let reads=0;const wrapped=actorPresenceReader(p=>{reads++;return read(p);});
  assert.equal(actorPresenceReader(wrapped),wrapped);
  assert.equal(wrapped(path),proof.files[path].beforeSource);assert.equal(reads,owners.length+1);
 }
});

test('warm source authorization rejects changed, missing and non-string raw owners rather than caching permission',()=>{
 // The original 6-owner contract is tested against its authenticated epoch, not today's wider closure.
 const project=frozenProject,actorPresenceReader=frozenReader,read=historicalRead;
 for(const path of originals)for(const bad of owners)for(const kind of ['changed','missing','null','buffer','throw']){
  let broken=false;
  const raw=p=>{
   if(p===bad&&broken){
    if(kind==='throw')throw Error('reader sentinel');
    return kind==='changed'?read(p)+'\n':kind==='missing'?undefined:kind==='buffer'?Buffer.from(read(p)):null;
   }
   return read(p);
  };
  const wrapped=actorPresenceReader(raw);
  assert.equal(project(path,read(path),{readSource:wrapped}),proof.files[path].beforeSource);broken=true;
  assert.throws(()=>project(path,read(path),{readSource:wrapped}),/Actor presence linked owner/);
 }
 for(const reader of [null,{},'invalid'])assert.throws(()=>project(originals[0],read(originals[0]),{readSource:reader}),/linked reader/);
});

test('old, foreign, partial and witness-only inputs grant no linked I/O, even with an invalid reader',()=>{
 let reads=0;const readSource=()=>{reads++;throw Error('unexpected read');};
 const cases=[];
 for(const path of originals)for(const value of [proof.files[path].beforeSource,read(path)+'\n-- foreign',null,undefined,{},Buffer.from(read(path)),'',read(path).slice(1)])cases.push([path,value]);
 cases.push([leaf,read(leaf)],['foreign',read(originals[0])]);
 for(const [path,value]of cases)for(const reader of [readSource,null])assert.equal(project(path,value,{readSource:reader}),value);
 assert.equal(reads,0);
});

test('historical six-owner CRLF and input-only JSON layout equivalence never relax linked raw bytes or exact tokens',()=>{
 const read=historicalRead,project=(path,source,options={})=>frozenProject(path,source,{readSource:read,...options});
 for(const path of originals)assert.equal(project(path,read(path).replaceAll('\n','\r\n'),{readSource:p=>read(p).replaceAll('\n','\r\n')}),proof.files[path].beforeSource);
 const source=read(config),compact=JSON.stringify(JSON.parse(source));
 for(const formatted of [compact,JSON.stringify(JSON.parse(source),null,'\t'),source+'\n\t ']){
  assert.equal(project(config,formatted),proof.files[config].beforeSource);
  assert.throws(()=>project(config,formatted,{readSource:p=>p===config?formatted:read(p)}),/linked owner identity/);
 }
 const foreign=JSON.parse(source);foreign.unreviewed=true;
 const reordered=Object.fromEntries(Object.entries(JSON.parse(source)).reverse());
 const variants=[source.replace('"abyss_actor_presence": "core"','"abyss_actor_presence": "core", "abyss_actor_presence": "core"'),source.replace('"layers"','"laye\\u0072s"'),source.replace('"abyss_actor_presence": "core"','"abyss_actor_presence": "co\\u0072e"'),source.replace('"abyss_actor_presence"','"abyss_actor_presenc\\u0065"'),JSON.stringify(foreign),JSON.stringify(reordered),'\ufeff'+source,source+'-- invalid'];
 let reads=0;for(const value of variants){assert.notEqual(value,source);assert.equal(project(config,value,{readSource:()=>{reads++;throw Error('unexpected');}}),value);}assert.equal(reads,0);
});

test('the historical final M7 outer seam and existing relic chain preserve their exact older epochs',()=>{
 const read=path=>sourceEpoch.proof.current[path]?.source??null;
 const historicalM7=(path,source,options={})=>preM7FinalSource(path,source,{readSource:read,...options});
 const historicalRelic=(path,source,options={})=>preRelicQuerySource(path,source,{readSource:read,...options});
 for(const path of originals){
  assert.equal(historicalM7(path,read(path)),proof.files[path].beforeSource);
  assert.equal(m7FinalReader(read)(path),proof.files[path].beforeSource);
  assert.equal(historicalM7(path,read(path),{readSource:m7FinalReader(m7FinalReader(read))}),proof.files[path].beforeSource);
 }
 for(const path of ['src/lua/abyss_actor.lua',config]){
  const projected=historicalRelic(path,read(path));assert.notEqual(projected,read(path));assert.notEqual(projected,proof.files[path].beforeSource);
  assert.equal(relicQueryReader(read)(path),projected);
  assert.throws(()=>historicalRelic(path,read(path),{readSource:p=>p===leaf?read(p)+'\n':read(p)}),/linked owner/);
 }
});

test('a detached historical actor facade and the actual 371-owner public default reject filesystem drift',async t=>{
 const root=isolated(t),canonical=path=>sourceEpoch.proof.current[path]?.source??null;
 const raw=copyCurrentSourceFixture(root,{readSource:canonical});
 for(const [path,row]of Object.entries(sourceEpoch.proof.current))write(root,path,row.source);
 const {preActorPresenceSource:detached}=await import(pathToFileURL(join(root,'tests/helpers/actor-presence-source-inverse.mjs')));
 for(const owner of owners){
  const path=originals[0],source=canonical(path);
  assert.equal(detached(path,source,{readSource:raw}),proof.files[path].beforeSource);
  write(root,owner,canonical(owner)+'\n');assert.throws(()=>detached(path,source,{readSource:raw}),/linked owner identity/);
  rmSync(join(root,owner));assert.throws(()=>detached(path,source,{readSource:raw}),/linked owner missing/);
  write(root,owner,canonical(owner));
 }
 rmSync(join(root,'src/lua'),{recursive:true,force:true});
 const actualRead=copyCurrentSourceFixture(root),facade='tests/helpers/actor-presence-source-inverse.mjs',m7Facade='tests/helpers/m7-core-final-source-inverse.mjs';
 for(const path of [facade,m7Facade])assert.equal(hash(readFileSync(path,'utf8')),v212HistoricalProof.wiring[path].after.sha256,'complete current public facade: '+path);
 for(const path of [facade,m7Facade,'tests/helpers/v212-historical-source.mjs','tests/helpers/v212-historical-source.json.gz'])copyFileSync(path,join(root,path));
 const {preActorPresenceSource:actualProject,actorPresenceReader:actualReader}=await import(pathToFileURL(join(root,facade)).href+'?actual-v212');
 const {preM7FinalSource:actualM7}=await import(pathToFileURL(join(root,m7Facade)).href+'?actual-v212');
 const actualOwners=v212CurrentSourceEpoch(sourceEpoch,{sourceRoot:root}).owners;
 assert.equal(actualOwners.length,371);
 const actual=Object.fromEntries(actualOwners.map(path=>[path,actualRead(path)]));
 for(const path of owners)assert.equal(sourceEpoch.combinedReader(canonical,'actor')(path),sourceEpoch.proof.targets.actor.files[path].source,'complete actor target equals the original projection: '+path);
 for(const path of originals){
  assert.equal(actualProject(path,actual[path]),proof.files[path].beforeSource,'actual default actor facade');
  assert.equal(actualReader()(path),proof.files[path].beforeSource,'actual default actor wrapper');
  assert.equal(actualM7(path,actual[path]),proof.files[path].beforeSource,'actual default public M7 seam');
 }
 const path=originals[0],source=actual[path],expected=proof.files[path].beforeSource;
 let oldReads=0;
 assert.equal(actualProject(path,source,{readSource:p=>{oldReads++;return canonical(p);}}),source,'an explicit old reader cannot acquire current admission');assert.equal(oldReads,0);
 assert.throws(()=>actualProject(path,canonical(path)),/linked owner identity/,'a historical source cannot borrow the actual raw tree');
 for(const owner of actualOwners){
  write(root,owner,actual[owner]+'\n');assert.throws(()=>actualProject(path,source),error=>{assert.match(error.message,/linked runtime identity/);assert(error.message.includes(owner));return true;});
  rmSync(join(root,owner));assert.throws(()=>actualProject(path,source),owner===config?/linked runtime missing/:/complete raw v2\.1\.2 runtime discovery/);
  write(root,owner,actual[owner]);assert.equal(actualProject(path,source),expected);
 }
 for(const owner of actualOwners)write(root,owner,actual[owner].replaceAll('\n','\r\n'));
 for(const path of originals)assert.equal(actualProject(path,actual[path].replaceAll('\n','\r\n')),proof.files[path].beforeSource,'actual complete CRLF closure');
 const cwd=process.cwd();try{process.chdir(tmpdir());assert.equal(actualProject(path,source),expected,'actual discovery and reads use the same detached module root');}finally{process.chdir(cwd);}
});

test('presence retirement verifies bytes twice and rejects live tree or file aliases',t=>{
 assert.throws(()=>retire(process.cwd()),/separate historical destination/);
 const root=isolated(t),target=write(root,leaf,read(leaf));
 const cleanup=retire(root);assert(existsSync(target));
 write(root,leaf,read(leaf)+'\n');assert.throws(cleanup,/unreviewed/);assert(existsSync(target));
 write(root,leaf,read(leaf));retire(root)();assert(!existsSync(target));assert(existsSync(leaf));
 retire(root)();
 if(!link(t,join(process.cwd(),leaf),target,'file'))return;
 assert.throws(()=>retire(root),/aliases live source/);assert(existsSync(leaf));
});

test('presence retirement rejects retargeting between preparation and deletion',t=>{
 const root=isolated(t),source=join(root,'source'),destination=join(root,'destination');
 write(source,leaf,read(leaf));write(destination,leaf,read(leaf));
 const cleanup=retire(destination,{sourceRoot:source});
 renameSync(join(destination,'src/lua'),join(destination,'src/saved-lua'));
 if(!link(t,join(source,'src/lua'),join(destination,'src/lua'),process.platform==='win32'?'junction':'dir'))return;
 assert.throws(cleanup,/target changed/);assert(existsSync(join(source,leaf)));assert(existsSync(join(destination,'src/saved-lua/abyss_actor_presence.lua')));
});

test('the existing historical retirement entry handles presence leaf present and absent without weakening old guards',t=>{
 const catalog='src/lua/abyss_combat_catalog.lua';
 for(const present of [false,true])for(const oldPresent of [false,true]){
  const root=isolated(t);if(present)write(root,leaf,read(leaf));if(oldPresent)write(root,catalog,read(catalog));
  const cleanup=retireHistoricalCatalog(root);assert.equal(existsSync(join(root,leaf)),present);assert.equal(existsSync(join(root,catalog)),oldPresent);
  cleanup();assert(!existsSync(join(root,leaf)));assert(!existsSync(join(root,catalog)));assert(existsSync(leaf)&&existsSync(catalog));
 }
 const root=isolated(t);write(root,leaf,read(leaf));write(root,catalog,read(catalog));
 const cleanup=retireHistoricalCatalog(root);write(root,leaf,read(leaf)+'\n');
 assert.throws(cleanup,/unreviewed Actor presence/);assert(existsSync(join(root,leaf))&&existsSync(join(root,catalog)));
 write(root,catalog,read(catalog)+'\n');
 assert.throws(cleanup,/complete retirement catalog identity/);
 // Preparation authenticates leaf closures before catalog bytes; a prepared cleanup checks catalog first.
 assert.throws(()=>retireHistoricalCatalog(root),/unreviewed Actor presence module destination/);
 assert(existsSync(join(root,leaf))&&existsSync(join(root,catalog)));
 write(root,leaf,read(leaf));assert.throws(()=>retireHistoricalCatalog(root),/complete retirement catalog identity/);
 assert(existsSync(join(root,leaf))&&existsSync(join(root,catalog)));
});

test('current round3 retirement rejects a prepared target disappearing before any other target is deleted',t=>{
 const root=isolated(t),sourceRoot=join(root,'source'),destination=join(root,'historical');
 for(const path of v212CurrentSourceEpoch(sourceEpoch).owners)write(sourceRoot,path,read(path));
 const paths=['src/lua/abyss_combat_catalog.lua','src/lua/abyss_colorless_catalog.lua','src/lua/abyss_relic_potion_hooks.lua','src/lua/abyss_actor_presence.lua'];
 for(const path of paths)write(destination,path,read(path));
 const cleanup=retireHistoricalCatalog(destination,{sourceRoot}),missing=paths.at(-1);
 rmSync(join(destination,missing));
 assert.throws(cleanup,/retirement target missing after preparation/);
 for(const path of paths.slice(0,-1))assert(existsSync(join(destination,path)),'no partial retirement after a prepared target disappears: '+path);
 write(destination,missing,read(missing));retireHistoricalCatalog(destination,{sourceRoot})();
 for(const path of paths)assert(!existsSync(join(destination,path)));
});


test('the frozen catalog retirement retains its original identity errors before and after preparation',t=>{
 const catalog='src/lua/abyss_combat_catalog.lua',source=actorPresenceBefore.files.abyss_combat_catalog.source;
 assert.equal(hash(source),round3CatalogProof.files[catalog].afterSha256);
 const root=isolated(t),target=write(root,catalog,source),cleanup=frozenCatalogRetirement(root);
 write(root,catalog,source+'\n');
 assert.throws(cleanup,/unreviewed catalog module destination/);
 assert.throws(()=>frozenCatalogRetirement(root),/unreviewed catalog module destination/);
 assert(existsSync(target));write(root,catalog,source);frozenCatalogRetirement(root)();assert(!existsSync(target));
});

test('the historical 116-owner actor facade freshly rejects every frozen raw owner after warm nested reads',()=>{
 const read=path=>sourceEpoch.proof.current[path]?.source??null;
 const current=Object.fromEntries(sourceEpoch.proof.owners.map(p=>[p,read(p)]));
 for(const path of originals){
  let bad=null,mode='good',seen=[];
  const raw=p=>{seen.push(p);if(p===bad){
   if(mode==='throw')throw Error('expanded reader sentinel');
   if(mode==='missing')return undefined;if(mode==='null')return null;
   if(mode==='buffer')return Buffer.from(current[p]);if(mode==='changed')return current[p]+'\n';
  }return current[p]??read(p);};
  const wrapped=actorPresenceReader(actorPresenceReader(raw));assert.equal(actorPresenceReader(wrapped),wrapped);
  const check=()=>assert.equal(project(path,read(path),{readSource:wrapped}),proof.files[path].beforeSource);
  check();const first=[...seen];for(const owner of sourceEpoch.proof.owners)assert(first.includes(owner),'fresh current owner: '+owner);
  seen=[];check();assert.deepEqual(seen,first,'warm calls repeat the complete raw-read sequence');
  for(bad of sourceEpoch.proof.owners)for(mode of ['changed','missing','null','buffer','throw']){
   seen=[];assert.throws(check,error=>{assert.match(error.message,/linked owner/);assert(error.message.includes(bad));if(mode==='throw')assert.match(error.message,/expanded reader sentinel/);return true;});
   assert(seen.includes(bad));const previous=mode;mode='good';check();mode=previous;
  }
 }
 for(const readSource of [null,{},'invalid'])for(const path of originals)assert.throws(()=>project(path,read(path),{readSource}),/linked (?:owner )?reader/);
});

import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {beforeDeckBrowserBackflow,beforeInputRetirementStsSuite} from './input-retirement-source.mjs';
import {beforeKnownMasterBackflowSource} from './master-backflow-source.mjs';
import {beforeReleaseEnemyClearance} from './release-enemy-clearance-source.mjs';
import {inputRetirementStsWitness} from './input-retirement-sts-binding.mjs';
import {stsStylePriorRuntime} from './sts-style-prior-runtime.mjs';

const normalize=source=>source.replaceAll('\r\n','\n');
const hash=(source,algorithm='sha256')=>createHash(algorithm).update(source).digest('hex');
const blob=source=>hash(`blob ${Buffer.byteLength(source)}\0${source}`,'sha1');
const deckPagesTest='tests/deck-pages.test.mjs';
const inputRetirementJsTests=[
 deckPagesTest,'tests/input-device-scope.test.mjs',
 'tests/pointer-cover-ownership.test.mjs','tests/relic-view-input.test.mjs',
];
const inputRetirementLuaTests=Object.freeze({
 'tests/lua/pointer_cover_ownership.lua':['eb14e1f188aa70fb74dfc3095f20e77878568d415c2d847d49d30584b2a835f2','ac0a41487871098126b45c7df0ba2d4737ebe127'],
 'tests/lua/relic_view_input.lua':['8e9ee14e9294e7ab4245964673024361733963f959900b8ea72cc52a9de14525','58909591f427a365c40e2a05d3fe607412b4b83f'],
});
// #951 changes the live encounter/monster references in both input fixtures.
const releaseTextLuaTests=Object.freeze({
 'tests/lua/pointer_cover_ownership.lua':['e2e18e5a78cfbe453baf7cac36a078a4a799ddba27f1d8608e47b03a48ee4c6d','242a7b4b930715aaf1a514b9ef66c92777674678'],
 'tests/lua/relic_view_input.lua':['ccb71a4413a589eb0e9e6900abb28d4182360bf00136980027d9ec364a9b8361','bb983e8616bc39f986c920a8a38cfc6678d13912'],
});
const retiredInputLuaTests=[
 'tests/lua/controller.lua','tests/lua/controller_current.lua','tests/lua/controller_host.lua',
 'tests/lua/controller_rooms.lua','tests/lua/deck_controller_lifecycle.lua',
 'tests/lua/potion_controller_cancel_composition.lua','tests/lua/relic_view_controller_click.lua',
];
function assertInputRetirementLuaSources(read,requireLive=false){
 let liveEpoch;
 for(const [path,[sha,id]] of Object.entries(inputRetirementLuaTests)){
  const raw=read(path,'utf8');
  const source=beforeKnownMasterBackflowSource(path,path==='tests/lua/relic_view_input.lua'
   ?beforeReleaseEnemyClearance(path,raw):raw);
  const message='fresh Lua input retirement inventory source: '+path;
  assert(typeof source==='string'&&!source.includes('\r\r\n'),message);
  const lf=normalize(source),digest=hash(lf),gitBlob=blob(lf);
  const [liveSha,liveBlob]=releaseTextLuaTests[path];
  const live=digest===liveSha&&gitBlob===liveBlob;
  assert(live||!requireLive&&digest===sha&&gitBlob===id,message);
  assert(liveEpoch===undefined||liveEpoch===live,message);
  liveEpoch=live;
 }
 for(const path of retiredInputLuaTests)
  assert.throws(()=>read(path,'utf8'),{code:'ENOENT'},'retired Lua input inventory source must be absent: '+path);
}
export function assertInputRetirementLuaCurrent(read=readFileSync){
 assertInputRetirementLuaSources(read,true);
}
// Authenticate approved deck and relic successors at this historical reader.
// Live Full continues to execute the current tests.
function historicalStsSuite(paths,read){
 const readFixtureWitness=(path,encoding)=>{
  const source=read(path,encoding);
  if(encoding!=='utf8')return source;
  if(path===deckPagesTest)return beforeDeckBrowserBackflow(path,beforeKnownMasterBackflowSource(path,source));
  return path==='tests/relic-view-input.test.mjs'?beforeReleaseEnemyClearance(path,source):source;
 };
 return beforeInputRetirementStsSuite(paths,readFixtureWitness,inputRetirementStsWitness);
}
// These historical inventories use the prior test names. Current Full
// inventory, discovery and runners continue to use the tests on disk.
export function beforeInputRetirementTestInventory(paths,kind,read=readFileSync,{required=false,requireLive=false}={}){
 assert(kind==='js'||kind==='lua','known input retirement inventory kind');
 const added=kind==='js'?inputRetirementJsTests:Object.keys(inputRetirementLuaTests);
 if(!required&&!added.some(path=>paths.includes(path)))return paths;
 if(kind==='js')return historicalStsSuite(paths,read).paths;
 const names=new Set(paths);
 assert.equal(names.size,paths.length,'unique live Lua discovery inventory for input retirement');
 for(const path of added)
  assert(names.delete(path),'missing Lua input retirement inventory source: '+path);
 for(const path of retiredInputLuaTests){
  assert(!names.has(path),'retired Lua input fixture must be absent from discovery inventory: '+path);
  names.add(path);
 }
 assertInputRetirementLuaSources(read,requireLive);
 return [...names].sort();
}
// A frozen receipt can name a retired test only by its complete checked
// predecessor hash, after authenticating the actual current Lua cohort.
export function readRetiredInputLuaReceipt(path,digest,read=readFileSync,row=stsStylePriorRuntime.files[path]){
 if(!retiredInputLuaTests.includes(path))return undefined;
 if(!row||row.sha256!==digest)return undefined;
 assertInputRetirementLuaSources(read);
 assert.equal(hash(row.source),digest,'immutable retired Lua receipt: '+path);
 assert.equal(blob(row.source),row.gitBlob,'immutable retired Lua receipt blob: '+path);
 return row.source;
}
export function readRetiredInputTestReceipt(path,digest,read=readFileSync){
 if(path!=='tests/relic-view-controller-click.test.mjs')
  return readRetiredInputLuaReceipt(path,digest,read);
 if(digest!=='85c750ee51df46f92a27d76003d1cb89138c6745cee7df41c64b8db831439759')return undefined;
 const prior=historicalStsSuite(inputRetirementJsTests,read);
 const source=prior.read(path,'utf8');
 assert.equal(hash(source),digest,'immutable retired JS receipt: '+path);
 return source;
}

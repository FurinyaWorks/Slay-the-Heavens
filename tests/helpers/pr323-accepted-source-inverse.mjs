import {preLuaTimeoutPolicySource} from './lua-timeout-policy-source-inverse.mjs';
import {preCardOriginSource} from './card-origin-source-inverse.mjs';
import {preMultiHistoricalUiTest} from './multi-historical-ui-tests.mjs';
import {beforeOfficialBackgroundFixture} from './official-background-fixture-source.mjs';
import {preIntegrationSource,prepareIntegrationRetirement} from './pr372-integration-source.mjs';
import {architectureSourceFormat} from './architecture-source-format.mjs';
import {preCardDescOverflowSource} from './card-desc-overflow-inverse.mjs';
import {preBattleLifeSource} from './battle-life-source-inverse.mjs';
import {preBossUiFaultFixtureSource} from './boss-ui-fault-fixture-inverse.mjs';
import {relicCompletionInverse,requireRelicCompletionSource} from './relic-completion-inverse.mjs';
import {preHeroVisualSource} from './hero-visual-source-inverse.mjs';
import {preRelicViewUiSource} from './relic-view-ui-inverse.mjs';
import {preEventProductionSource} from './event-production-source-inverse.mjs';
// Exact outer composition only. Both accepted20a and original323 witnesses stay immutable.
import assert from 'node:assert/strict';
import {preNestedSnapshotOwnerSource} from './nested-command-snapshot-owner-inverse.mjs';
import {prePlayerDeathSource} from './player-death-transition-inverse.mjs';
import {preDeathSettlementGuardSource} from './death-settlement-guard-inverse.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {exactSourceMatches} from './source-fingerprint.mjs';
const normalize=source=>source.replaceAll('\r\n','\n');
const hash=source=>createHash('sha256').update(source).digest('hex');
const bytes=readFileSync(new URL('../fixtures/pr323-accepted-source-inverse.json',import.meta.url),'utf8');
assert.equal(hash(normalize(bytes)),'dea381bb8e2167ab13e01115f91f4b90dc42757b27627968d0549008a3ab8a03','complete accepted20a/original323 composition witness');
export const pr323AcceptedSourceInverse=JSON.parse(bytes);
const proof=pr323AcceptedSourceInverse;
// Architecture consumes JSON values. Permit layout whitespace only, then still
// require the original complete identity. Comparing tokens also prevents JSON.parse
// from hiding duplicate keys, changed string escapes, or numeric spellings.
// #412 registered exactly two scoring modules. Recover the complete pre-score
// architecture bytes before applying the existing immutable history chain.
function preRunScoreArchitecture(path,source){
 if(path!=='config/architecture.json'||typeof source!=='string')return source;
 try{
  const {formatted,tokensEqual}=architectureSourceFormat(path,source);
  if(!tokensEqual||hash(formatted)!=='009a174ae8da6d258c7631e97e8549494b5111748024b68036af5acce6fa0521')return source;
  const live=preCardOriginSource(path,normalize(readFileSync(new URL('../../config/architecture.json',import.meta.url),'utf8')));
  if(hash(live)!=='640bb51f60c831ad2162de7907b5b7e6a241dfa6f50b15b8527234eb2da47b64')return source;
  const previous=live.replace('    "abyss_run_score": "core",\n    "abyss_run_scoring": "core",\n','');
  assert.equal(hash(previous),'1a8c11ac9930e5eab26526f2a5a1318469c39dcbabf174ba8ecba01cc127afb1','complete pre-#412 architecture identity');
  return previous;
 }catch{return source;}
}
export function normalizePr323CompositionSource(path,source){
 source=preLuaTimeoutPolicySource(path,source);
 source=preRunScoreArchitecture(path,preCardOriginSource(path,source));
 source=preMultiHistoricalUiTest(path,source);
 source=preIntegrationSource(path,source);
 source=preCardDescOverflowSource(path,source);
 source=preBossUiFaultFixtureSource(path,source);
 // Preserve architecture's existing token-only whitespace allowance before the
 // exact outer inverse. The live spelling must itself match the whole hash.
 if(path==='config/architecture.json'&&typeof source==='string'&&relicCompletionInverse.files[path]){
  try{
   const live=readFileSync(path,'utf8');
   const tokens=text=>text.replace(/"(?:\\.|[^"\\])*"|[ \t\r\n]+/g,token=>token.startsWith('"')?token:'');
   // Only token-equivalent inputs can consume this live witness. Validate its
   // linked owners freshly before accepting it, not for unrelated mutations.
   if(tokens(source)===tokens(live)){requireRelicCompletionSource(path,live);source=live;}
  }catch{ /* Foreign source bytes stay exposed to the strict inner guard. */ }
 }
 source=preBattleLifeSource(path,source);
 if(path!=='config/architecture.json'||typeof source!=='string')return source;
 try{
  const formatted=JSON.stringify(JSON.parse(source),null,2)+'\n';
  const tokens=text=>text.replace(/"(?:\\.|[^"\\])*"|[ \t\r\n]+/g,token=>token.startsWith('"')?token:'');
  const projected=preEventProductionSource(path,preRelicViewUiSource(path,preHeroVisualSource(path,preBattleLifeSource(path,formatted))));
  if(tokens(source)===tokens(formatted)&&hash(projected)===proof.files[path].afterSha256)return projected;
 }catch{ /* Unknown syntax remains visible to the strict source guard. */ }
 return source;
}
assert.equal(proof.schemaVersion,1);
assert.equal(proof.acceptedBase,'20a74da73ff5379a748e6b9687b258e2c9a22bf8');
assert.equal(proof.originalPrHead,'39dab5e901616e7432df83d8c9dfc07305f01de6');
assert.ok(proof.files&&Object.keys(proof.files).length>0,'complete composition source inventory');
for(const [path,binding]of Object.entries(proof.files)){
 assert.ok(path&&!path.startsWith('/')&&!path.includes('\\')&&!path.split('/').some(part=>!part||part==='.'||part==='..'),'relative composition source path');
 assert.match(binding.afterSha256,/^[a-f0-9]{64}$/,'complete combined source identity: '+path);
 for(const target of ['accepted','original']){
  const source=binding[target+'Source'],expected=binding[target+'Sha256'];
  assert.ok(source===null||typeof source==='string','complete prior source: '+path);
  assert.equal(source===null?null:hash(normalize(source)),expected,'complete '+target+' prior source identity: '+path);
 }
}
export function requirePr323Source(path,source){
 return requireHistoricalPr323Source(path,normalizePr323HistoryInput(path,source));
}
// Original complete-source contract, independent of later production adapters.
export function requireHistoricalPr323Source(path,source){
 const binding=proof.files[path];
 assert.ok(binding,'registered accepted20a/original323 composition source: '+path);
 assert.equal(typeof source,'string','combined composition source must exist: '+path);
 assert.equal(hash(normalize(source)),binding.afterSha256,'unreviewed integrated PR323 composition source: '+path);
 return binding;
}
function project(path,source,target){
 return projectHistoricalPr323Source(path,normalizePr323HistoryInput(path,source),target);
}
// Expose the existing full composition step so one materialization can validate
// and project the same normalized bytes without running that step twice.
// Restore the exact original fixture before the immutable PR323 proof.
function beforeShopV4Fixture(path,source){
 if(path!=="tests/lua/original_v4_ui.lua"||typeof source!=='string'||source.includes('\r\r\n'))return source;
 const lf=normalize(source);
 if(hash(lf)!=='71356bd2162f34c375ccf3de38413f5764ebc53e3b44c3910fae263bd2b2459d')return source;
 const prior=lf.replace("local advanceShop=dofile('tests/lua/support/shop_timeline.lua')\n",'').replace("local room=path(ui.root,'nodePanel/shopRoom')\nlocal shelf=path(ui.root,'nodePanel/shopView')\nassert(room.visible and not shelf.visible, 'the complete shop room appears before the shelf')\nassert(path(ui.root,'nodePanel/merchant/talk/hit').click())\nassert(room.visible and not shelf.visible, 'cold shelf preparation must stay behind the room')\nadvanceShop(ui)\nassert(shelf.visible and not room.visible and not ui.nodeUI.shopBusy, 'the staged shelf must become interactive')\n",'');
 assert.equal(hash(prior),'672033876fabe45c44bdb5fd0cb47f53353c332bd948ad7ce670141d6e25ea9b','exact original shop fixture predecessor');
 return source.includes('\r\n')?prior.replaceAll('\n','\r\n'):prior;
}
export function normalizePr323HistoryInput(path,source){
 source=beforeOfficialBackgroundFixture(path,source);
 source=preCardOriginSource(path,source);
 source=preMultiHistoricalUiTest(path,source);
 source=preBattleLifeSource(path,preCardDescOverflowSource(path,source));
 if(typeof source!=='string')return source;
 if(proof.files[path])source=preEventProductionSource(path,preRelicViewUiSource(path,preHeroVisualSource(path,source)));
 source=normalizePr323CompositionSource(path,source);
 if(proof.files[path])source=preNestedSnapshotOwnerSource(path,source);

 source=preDeathSettlementGuardSource(path,source);
 source=prePlayerDeathSource(path,source);
 return source;
}
export function projectHistoricalPr323Source(path,source,target){
 assert.ok(['accepted','original'].includes(target),'registered PR323 historical target');
 if(typeof source!=='string')return source;
 const normalized=normalize(source),binding=proof.files[path];
 // Unknown/partial sources remain visible to the original strict inner guards.
 if(!binding||hash(normalized)!==binding.afterSha256)return normalized;
 return binding[target+'Source']===null?null:normalize(binding[target+'Source']);
}
const releaseArchitecture={
 sha256:'cec427dcede62ac3efe295bfc976eb58cffb073a69bab7be12da02051de58dbe',
 gitBlob:'fc35277cdbd7809afbe934cfdb63b6ee0828abe5',
};
// #1080 registers the event reward preview owner in Release architecture.
const releasePreviewArchitecture={
 sha256:'4a622b868cadc22316cb7396ed31178bbe32ca58e15cbf6596f53cca4c755bf9',
 gitBlob:'7e5927ec6626673d9c06023bf1999b4ded03723d',
};
function matchesReleasePreviewArchitecture(source){
 if(typeof source!=='string')return false;
 const lf=normalize(source);
 return !lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'))&&
  exactSourceMatches(lf,releasePreviewArchitecture);
}
export function preAcceptedPr323Source(path,source){
 // The current Release config is admitted by the combined epoch with fresh owners.
 if(path==='config/architecture.json'&&
  (exactSourceMatches(source,releaseArchitecture)||matchesReleasePreviewArchitecture(source)))return source;
 return project(path,source,'accepted');
}
export function preOriginalPr323Source(path,source){return project(path,source,'original');}
export function readAcceptedPr323Source(path){return preAcceptedPr323Source(path,readFileSync(path,'utf8'));}

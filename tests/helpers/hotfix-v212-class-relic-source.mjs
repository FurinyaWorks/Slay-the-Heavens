// Exact v2.1.2 test-only fixture continuation into frozen historical CI.
// Present-day Lua execution and its raw discovery always use the current tests.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const hash=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const rows={
 "tests/lua/support/official_background_native_fixture.lua": {
  "path": "tests/lua/support/official_background_native_fixture.lua",
  "beforeSha256": "b7e4e67a55eeaa593cd5d511b9001f31ae9dd40fbb672c241324af599670186b",
  "beforeBlob": "411240107ced3aaa65b56254fa8fe384b1d8331a",
  "afterSha256": "362938fe41a9b602bc54c0513f3cc195a5181989c856936c7b8a29764b8efe1a",
  "afterBlob": "3237e779e0d4db36353fd5d212f78163fa9532e1",
  "hunks": [
   {
    "at": 60,
    "before": "  assert(F.start(self.ui));assert(self.attempts==0,'ordinary play eagerly created artwork')\n  for _=1,80 do\n   if not self.ui.starting and not self.ui.prologue:covering()and not self.ui.pageReveal:covered()then break end\n   OnUpdate(0.05)",
    "after": "  local function pageReady()\n   return not self.ui.starting and not (self.ui.prologue and self.ui.prologue:covering()) and not self.ui.pageReveal:covered()"
   },
   {
    "at": 63,
    "before": "  assert(self.ui.run and not self.ui.starting and not self.ui.prologue:covering()and not self.ui.pageReveal:covered(),'native artwork opening did not finish')",
    "after": "  local function finishPage()\n   for _=1,240 do\n    if pageReady()then return end\n    assert(self.ui.pageReveal.state~='failed',self.ui.pageReveal.error)\n    OnUpdate(0.05)\n   end\n   error('native artwork opening did not finish')\n  end\n  finishPage();assert(self.ui:start())\n  finishPage();assert(self.ui:selectCharacter('traveler'))\n  finishPage();assert(self.ui:selectElement('ironclad'))\n  finishPage();assert(self.ui:confirmCharacter())\n  assert(self.attempts==0,'ordinary play eagerly created artwork')\n  finishPage()\n  assert(self.ui.run and pageReady(),'native artwork opening did not finish')"
   },
   {
    "at": 80,
    "before": "  assert(self.root:GetChild('menuPanel'):GetChild('result'):GetChild('viewEasterEgg'):GetChild('hit').click())",
    "after": "  finishPage()\n  assert(self.root:GetChild('menuPanel'):GetChild('result'):GetChild('viewEasterEgg'):GetChild('hit').click())"
   }
  ]
 },
 "tests/lua/library_event_rng.lua": {
  "path": "tests/lua/library_event_rng.lua",
  "beforeSha256": "ad4cb9658539a64f00897a083a3a98ad0a55c821f256f2107f43a94878de9a9e",
  "beforeBlob": "a549b0c6c83888814a58f71aba4a6de56e96b678",
  "afterSha256": "b358d9b455aa4fd96603b7e2ca8f3457cee72e64783767c28eac6466cc6dd214",
  "afterBlob": "d5f8fa89f83d72be19d3239a821b0f01055011d0",
  "hunks": [
   {
    "at": 5,
    "before": "H.test('all four complete source-ordered reward rarity buckets and actual canonical capabilities',function()",
    "after": "local function checkSourceIdentity(actual,expected,localId)\n -- The frozen Library oracle keeps the registered name; #949 renamed that same slot.\n if expected=='Calculated Gamble' then\n  eq(actual,'Calculated Exchange')\n  if localId then eq(localId,'calculated_exchange')end\n else eq(actual,expected)end\nend\nH.test('all four complete source-ordered reward rarity buckets and actual canonical capabilities',function()"
   },
   {
    "at": 20,
    "before": "    local d=assert(definition(r,id));eq(d.sourceId,wanted[rarity][i]);eq(d.rarity,rarity)",
    "after": "    local expected=wanted[rarity][i]\n    if expected=='Calculated Gamble' then\n     eq(character,'silent');eq(rarity,'uncommon');eq(i,13)\n    end\n    local d=assert(definition(r,id));checkSourceIdentity(d.sourceId,expected,id);eq(d.rarity,rarity)"
   },
   {
    "at": 52,
    "before": "   if attempt.accepted then previewIndex=previewIndex+1;eq(preview[previewIndex],attempt.sourceId)end",
    "after": "   if attempt.accepted then previewIndex=previewIndex+1;checkSourceIdentity(preview[previewIndex],attempt.sourceId)end"
   },
   {
    "at": 55,
    "before": "   eq(card.sourceCardId,case.offers[i]);eq(card.uid,nil);eq(card.upgraded,false)",
    "after": "   checkSourceIdentity(card.sourceCardId,case.offers[i],assert(card.cardId));eq(card.uid,nil);eq(card.upgraded,false)"
   }
  ]
 },
 "tests/lua/class_relic_pool_default.lua": {
  "path": "tests/lua/class_relic_pool_default.lua",
  "beforeSha256": "ee386b22060e8b2a28a97e44a0e6ce75ee361f6e04d1db650209fb451b94fb83",
  "beforeBlob": "0b3acb90416eea8e35f3a7a6ca7f515ff61687f6",
  "afterSha256": "e48a9032d0949a50fea24ceeb4f24885b5daf29fcadce2cef99a54c4d6db83bb",
  "afterBlob": "ae7571f5ef2a4c83145ba661d8802fbc68aeda34",
  "hunks": [
   {
    "at": 1,
    "before": "local vectors=dofile('tests/fixtures/sts1-class-relic-pool-vectors.lua').ironclad.cases\nlocal function same(a,b)\n assert(type(a)==type(b));if type(a)~='table'then assert(a==b,tostring(a)..' ~= '..tostring(b));return end\n for k,v in pairs(a)do same(v,b[k])end;for k in pairs(b)do assert(a[k]~=nil)end\nend\nfor _,case in ipairs(vectors)do\n local r=Run.new(D,case.seed);same(r.relicPool.queues,case.queues);assert(r.relicPool.rng.counter==5)\nend",
    "after": "local vectors=dofile('tests/fixtures/sts1-class-relic-pool-vectors.lua').ironclad.cases\nlocal current=dofile('tests/lua/support/current_class_relic_pool_vectors.lua')\nfor _,case in ipairs(vectors)do\n local r=Run.new(D,case.seed);current.assertVector(r,case)\nend"
   },
   {
    "at": 7,
    "before": " local r=Run.new(D,'0',{experimental=true,character=role})\n same(r.relicPool.queues,vectors[1].queues);assert(r.relicPool.rng.counter==5)\n assert(r.data.relicSource.character==nil,'original V4 has no newly inferred STS class')",
    "after": " local r=Run.new(D,'0',{experimental=true,character=role})\n current.assertVector(r,vectors[1])\n assert(r.data.relicSource.character==nil,'original V4 has no newly inferred STS class')"
   }
  ]
 },
 "tests/lua/support/class_relic_pool_cases.lua": {
  "path": "tests/lua/support/class_relic_pool_cases.lua",
  "beforeSha256": "2c39474106aef142061f30e0e81afa8cfe0a39cf779122e17c984f1f25e3152c",
  "beforeBlob": "cf22328ca6d8c4aa9ff8182c5cd10c9e732ac731",
  "afterSha256": "9c316cc686ec73fed5c0e7e1f23354c27219fbf0120031aad2286c85eb1ae6bd",
  "afterBlob": "46d8345b01be4838398bbec5dc92ebf85242f02c",
  "hunks": [
   {
    "at": 3,
    "before": "local Shop,Rewards,T=require('abyss_shop'),require('abyss_relic_rewards'),require('abyss_treasure')\nlocal vectors=dofile('tests/fixtures/sts1-class-relic-pool-vectors.lua')",
    "after": "local Shop,Rewards,T=require('abyss_shop'),require('abyss_relic_rewards'),require('abyss_treasure')\nlocal current=dofile('tests/lua/support/current_class_relic_pool_vectors.lua')\nlocal vectors=dofile('tests/fixtures/sts1-class-relic-pool-vectors.lua')"
   },
   {
    "at": 17,
    "before": "  local r=Run.new(D,case.seed,{experimental=true,character=character})\n  same(r.relicPool.queues,case.queues);assert(r.relicPool.rng.counter==case.relicRngCounterAfter)\n  assert(r.data.relicSource.character==character and r.relicPool.catalog.character==character)",
    "after": "  local r=Run.new(D,case.seed,{experimental=true,character=character})\n  current.assertVector(r,case)\n  assert(r.data.relicSource.character==character and r.relicPool.catalog.character==character)"
   },
   {
    "at": 21,
    "before": "  assert(seen[marker[character]],'class relic missing')\n  same(P.restore(P.snapshot(r.relicPool),r.data.relicSource).queues,case.queues)\n  count=count+1",
    "after": "  assert(seen[marker[character]],'class relic missing')\n  count=count+1"
   }
  ]
 },
 "tests/helpers/run-hud-ci-source.mjs": {
  "path": "tests/helpers/run-hud-ci-source.mjs",
  "beforeSha256": "b3d6e5263fcdb25a102cfacdea2cc76a382f83056f34099968e68476ec3b59aa",
  "beforeBlob": "b4c317eaabfd516ae8b09ff3f371fb3ec2d6345f",
  "afterSha256": "923fd289fa8bc6bd054ab8abccb42fb3dc7891f95743452eee4cb08d8c5a0b92",
  "afterBlob": "ddb00feff1d37245864946e2f14488ba414073fc",
  "hunks": [
   {
    "at": 9,
    "before": "import {preMenuRedCiSource} from './menu-red-ci-source.mjs';\nconst hash=s=>createHash('sha256').update(s).digest('hex');",
    "after": "import {preMenuRedCiSource} from './menu-red-ci-source.mjs';\nimport {beforeHotfixV212RelicFixtureSource} from './hotfix-v212-class-relic-source.mjs';\nconst hash=s=>createHash('sha256').update(s).digest('hex');"
   },
   {
    "at": 46,
    "before": " const raw=read(path,encoding),text=typeof raw==='string'?raw:raw.toString('utf8');\n const prior=preRunHudCiSource(path,text);\n return typeof raw==='string'?prior:prior===text?raw:Buffer.from(prior);",
    "after": " const raw=read(path,encoding),text=typeof raw==='string'?raw:raw.toString('utf8');\n const prior=preRunHudCiSource(path,beforeHotfixV212RelicFixtureSource(path,text));\n return typeof raw==='string'?prior:prior===text?raw:Buffer.from(prior);"
   }
  ]
 },
 "tests/helpers/fork-preflight-source.mjs": {
  "path": "tests/helpers/fork-preflight-source.mjs",
  "beforeSha256": "86cdee86bcba4970f3a7014cdd65be989859d12d395cd2d75d1b2e3daf91f0b0",
  "beforeBlob": "65739893377cb639c1b2653a2e0d06fbf5ac0844",
  "afterSha256": "c8cb80d8148ab16a22c089fa08207168db032f66905bde272a56cfa781f13904",
  "afterBlob": "1a2cdcdbfe1ad26ae0023d0e00003e5b4fb7f6d7",
  "hunks": [
   {
    "at": 0,
    "before": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixCardOriginFixtureSource,beforeHotfixCardOriginPreflightSource} from './hotfix-v212-card-origin-source.mjs';",
    "after": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixV212RelicFixtureSource} from './hotfix-v212-class-relic-source.mjs';\nimport {beforeHotfixCardOriginFixtureSource,beforeHotfixCardOriginPreflightSource} from './hotfix-v212-card-origin-source.mjs';"
   },
   {
    "at": 317,
    "before": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,beforeHotfixBootstrapPreflightSource(path,beforeHotfixCardOriginPreflightSource(path,source))))))));",
    "after": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeHotfixV212RelicFixtureSource(path,source);\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,beforeHotfixBootstrapPreflightSource(path,beforeHotfixCardOriginPreflightSource(path,source))))))));"
   },
   {
    "at": 555,
    "before": " if(Object.hasOwn(Object.prototype,path))return source;\n if(view==='release-bootstrap')source=beforeHotfixCardOriginFixtureSource(path,beforeHotfixBootstrapWorkflowSource(path,source));",
    "after": " if(Object.hasOwn(Object.prototype,path))return source;\n source=beforeHotfixV212RelicFixtureSource(path,source);\n if(view==='release-bootstrap')source=beforeHotfixCardOriginFixtureSource(path,beforeHotfixBootstrapWorkflowSource(path,source));"
   }
  ]
 }
};
export function beforeHotfixV212RelicFixtureSource(path,source){
 if(!Object.hasOwn(rows,path)||typeof source!=='string')return source;
 const row=rows[path],lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||(source!==lf&&source!==lf.replaceAll('\n','\r\n'))
   ||hash(lf)!==row.afterSha256||blob(lf)!==row.afterBlob)return source;
 const prior=restoreExactFixtureHunks(row,path,lf);
 assert.equal(hash(prior),row.beforeSha256,'exact original Hotfix fixture: '+path);
 assert.equal(blob(prior),row.beforeBlob,'exact original Hotfix fixture Git blob: '+path);
 return source===lf?prior:prior.replaceAll('\n','\r\n');
}

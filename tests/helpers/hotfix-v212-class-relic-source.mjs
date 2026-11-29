// Exact v2.1.2 test-only #949 fixture continuation into frozen historical CI.
// Present-day Lua execution and its raw discovery always use the current tests.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const hash=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const rows={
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
 assert.equal(hash(prior),row.beforeSha256,'exact original class relic fixture: '+path);
 assert.equal(blob(prior),row.beforeBlob,'exact original class relic fixture Git blob: '+path);
 return source===lf?prior:prior.replaceAll('\n','\r\n');
}

// Exact v2.1.2 test-only fixture continuation into frozen historical CI.
// Present-day Lua execution and its raw discovery always use the current tests.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const hash=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const rows={
  "tests/ci-summary-runners.test.mjs": {
   "path": "tests/ci-summary-runners.test.mjs",
   "beforeSha256": "4d3654d6309e49bd9a2984e071243659db59223d3cd9c8fe7633665ebf38d7ca",
   "beforeBlob": "494fe1558e6837de207d5c413df210881f0657b3",
   "afterSha256": "4693168e391b26f9a92e528d96ed10594880671b3c59ac8950f206550adde729",
   "afterBlob": "24642b61523c3a7e275818d5dfc2da8a861cfb85",
   "hunks": [
    {
     "at": 12,
     "before": "import {beforeHostedCheckoutWorkflow} from './helpers/hosted-checkout-workflow.mjs';\n\nconst workflow = beforePreflightSource('.github/workflows/quality.yml', readFileSync('.github/workflows/quality.yml', 'utf8')).replaceAll('\\r\\n', '\\n');\nconst job = (name,source=workflow) => source.match(new RegExp(`^  ${name}:\\\\n([\\\\s\\\\S]*?)(?=^  [\\\\w-]+:|(?![\\\\s\\\\S]))`, 'm'))[1];",
     "after": "import {beforeHostedCheckoutWorkflow} from './helpers/hosted-checkout-workflow.mjs';\nimport {beforeHotfixBootstrapWorkflowSource} from './helpers/hotfix-v212-bootstrap-workflow-source.mjs';\n\nconst qualityPath = '.github/workflows/quality.yml';\nconst currentWorkflow = () => readFileSync(qualityPath, 'utf8').replaceAll('\\r\\n', '\\n');\nconst workflow = closeoutRead('pr620')(qualityPath, 'utf8').replaceAll('\\r\\n', '\\n');\nconst job = (name,source=workflow) => source.match(new RegExp(`^  ${name}:\\\\n([\\\\s\\\\S]*?)(?=^  [\\\\w-]+:|(?![\\\\s\\\\S]))`, 'm'))[1];"
    },
    {
     "at": 21,
     "before": "test('current control jobs use the existing standard hosted pool after slim acquisition failures', () => {\n  const current = readFileSync('.github/workflows/quality.yml', 'utf8').replaceAll('\\r\\n', '\\n');\n  for (const name of ['impact', 'check', 'engineering-posix']) {",
     "after": "test('current control jobs use the existing standard hosted pool after slim acquisition failures', () => {\n  const current = currentWorkflow();\n  assert.doesNotMatch(current, /^    runs-on: ubuntu-slim$/m);\n  for (const name of ['impact', 'check', 'engineering-posix']) {"
    },
    {
     "at": 33,
     "before": "\ntest('only the lightweight impact planner and two required summaries use slim', () => {\n  assert.equal((workflow.match(/^    runs-on: ubuntu-slim$/gm) ?? []).length, 3);",
     "after": "\ntest('[historical PR620 workflow] only the lightweight impact planner and two required summaries use slim', () => {\n  assert.equal((workflow.match(/^    runs-on: ubuntu-slim$/gm) ?? []).length, 3);"
    },
    {
     "at": 67,
     "before": "test('draft Quality is deferred, Ready and integration retain the real gates', () => {\n  const types = workflow.match(/^    types: \\[([^\\]]+)\\]/m)[1].split(',').map(value => value.trim());\n  for (const type of ['opened', 'synchronize', 'reopened', 'ready_for_review', 'converted_to_draft', 'labeled', 'unlabeled'])\n    assert.ok(types.includes(type), type);\n  assert.match(workflow, /^  cancel-in-progress: true$/m);\n  for (const name of ['impact', 'presentation', 'check', 'engineering-posix']) {\n    const condition = job(name).match(/^    if: (.+)$/m)?.[1];\n    assert.ok(condition, name + ' must explicitly gate drafts');",
     "after": "test('draft Quality is deferred, Ready and integration retain the real gates', () => {\n  const current = currentWorkflow();\n  const types = current.match(/^    types: \\[([^\\]]+)\\]/m)[1].split(',').map(value => value.trim());\n  for (const type of ['opened', 'synchronize', 'reopened', 'ready_for_review', 'converted_to_draft', 'labeled', 'unlabeled'])\n    assert.ok(types.includes(type), type);\n  assert.match(current, /^  cancel-in-progress: true$/m);\n  for (const name of ['impact', 'check', 'engineering-posix']) {\n    const condition = job(name, current).match(/^    if: (.+)$/m)?.[1];\n    assert.ok(condition, name + ' must explicitly gate drafts');"
    },
    {
     "at": 86,
     "before": "  }\n  const fast = job('fast');\n  assert.match(fast, /^        os: \\[ubuntu-24\\.04, windows-2025\\]$/m);\n  assert.match(fast, /^    timeout-minutes: \\$\\{\\{ matrix\\.os == 'windows-2025' && 45 \\|\\| 30 \\}\\}$/m);\n  assert.match(job('rules'), /timeout-minutes: \\$\\{\\{ inputs\\.runner_pool == 'local-special' && 75 \\|\\| 45 \\}\\}/);\n  assert.match(job('engineering-posix-shards'), /^    timeout-minutes: 30$/m);\n});",
     "after": "  }\n  // Presentation and the POSIX matrix inherit draft deferral from the\n  // explicit impact dependency, and must not execute after a failed plan.\n  for (const name of ['presentation', 'engineering-posix-shards']) {\n    const body = job(name, current);\n    assert.match(body, /^    needs: impact$/m);\n    const condition = body.match(/^    if: (.+)$/m)?.[1];\n    assert.ok(condition, name + ' must gate on its impact dependency');\n    const expression = condition.replace(/^\\$\\{\\{\\s*|\\s*\\}\\}$/g, '');\n    const evaluate = compileFunction('return (' + expression + ');', ['needs', 'cancelled']);\n    for (const result of ['success', 'failure', 'skipped', 'cancelled', undefined])\n      for (const mode of ['fast', 'full'])\n        for (const cancelled of [false, true])\n          assert.equal(evaluate({impact:{result,outputs:{mode}}}, () => cancelled),\n            !cancelled && result==='success' && (name==='presentation'||mode==='full'),\n            name + '/' + result + '/' + mode + '/cancelled=' + cancelled);\n  }\n  const fast = job('fast', current);\n  assert.match(fast, /^        os: \\[ubuntu-24\\.04, windows-2025\\]$/m);\n  assert.match(fast, /^    timeout-minutes: \\$\\{\\{ matrix\\.os == 'windows-2025' && 45 \\|\\| 30 \\}\\}$/m);\n  assert.match(job('rules', current), /timeout-minutes: \\$\\{\\{ inputs\\.runner_pool == 'local-special' && 75 \\|\\| 45 \\}\\}/);\n  assert.match(job('engineering-posix-shards', current), /^    timeout-minutes: 30$/m);\n});"
    },
    {
     "at": 268,
     "before": "\ntest('preflight continuation authenticates complete LF/CRLF input and rejects foreign or partial bytes',()=>{\n const path='.github/workflows/quality.yml',live=readFileSync(path,'utf8').replaceAll('\\r\\n','\\n');\n const before=beforePreflightSource(path,live);assert.notEqual(before,live);\n for(const eol of ['\\n','\\r\\n']){\n  const input=live.replaceAll('\\n',eol);\n  assert.equal(beforePreflightSource(path,input),before.replaceAll('\\n',eol));\n  for(const drift of [input+'# foreign'+eol,input.replace('contents: read','contents: write'),\n   input.replace('    needs: impact'+eol,''),input.replace('run: node scripts/ci-media-lfs.mjs','run: echo forged')])\n   assert.equal(beforePreflightSource(path,drift),drift,'unbound workflow stays visible');\n }",
     "after": "\nfunction preHotfixWorkflow(path,hotfix){\n const source=beforeHotfixBootstrapWorkflowSource(path,hotfix);\n assert.notEqual(source,hotfix,'exact #1113 Hotfix workflow');\n assert.match(hotfix,/^        run: node scripts\\/release-ci\\.mjs verify-hotfix-pr$/m);\n assert.doesNotMatch(source,/verify-hotfix-pr/);\n return source;\n}\n\ntest('preflight continuation authenticates complete LF/CRLF input and rejects foreign or partial bytes',()=>{\n const path=qualityPath,hotfix=currentWorkflow(),live=preHotfixWorkflow(path,hotfix);\n const before=beforePreflightSource(path,live);assert.notEqual(before,live);\n for(const eol of ['\\n','\\r\\n']){\n  const input=live.replaceAll('\\n',eol),current=hotfix.replaceAll('\\n',eol);\n  assert.equal(beforePreflightSource(path,input),before.replaceAll('\\n',eol));\n  assert.equal(beforePreflightSource(path,current),current,'default history must not remove the Hotfix gate');\n  for(const drift of [input+'# foreign'+eol,input.replace('contents: read','contents: write'),\n   input.replace('    needs: impact'+eol,''),input.replace('run: node scripts/ci-media-lfs.mjs','run: echo forged')]){\n   assert.notEqual(drift,input);\n   assert.equal(beforePreflightSource(path,drift),drift,'unbound workflow stays visible');\n  }\n }"
    },
    {
     "at": 296,
     "before": "test('combined preflight selects a complete fixed Release predecessor without masking source drift',()=>{\n const path='.github/workflows/quality.yml',live=readFileSync(path,'utf8').replaceAll('\\r\\n','\\n');\n const prior=beforePreflightSource(path,live),release=beforePreflightSource(path,live,'release-bootstrap');\n assert.notEqual(prior,release);assert.notEqual(live,release);\n assert.match(release,/release-ci.mjs verify-pr/);assert.doesNotMatch(release,/fork-preflight.mjs/);",
     "after": "test('combined preflight selects a complete fixed Release predecessor without masking source drift',()=>{\n const path=qualityPath,hotfix=currentWorkflow(),live=preHotfixWorkflow(path,hotfix);\n const prior=beforePreflightSource(path,live),release=beforePreflightSource(path,hotfix,'release-bootstrap');\n assert.notEqual(prior,release);assert.notEqual(hotfix,release);\n assert.equal(release,beforePreflightSource(path,live,'release-bootstrap'));\n assert.doesNotMatch(release,/verify-hotfix-pr/);\n assert.match(release,/release-ci.mjs verify-pr/);assert.doesNotMatch(release,/fork-preflight.mjs/);"
    },
    {
     "at": 304,
     "before": " for(const eol of ['\\n','\\r\\n']){\n  const source=live.replaceAll('\\n',eol);\n  assert.equal(beforePreflightSource(path,source,'release-bootstrap'),release.replaceAll('\\n',eol));\n  for(const changed of [source+'# foreign'+eol,source.replace('verify-pr','forged'),\n   source.replace('run: node scripts/ci-media-lfs.mjs','run: echo skipped')])\n   assert.equal(beforePreflightSource(path,changed,'release-bootstrap'),changed);\n }\n const bad=live.replaceAll('\\n','\\r\\r\\n');assert.equal(beforePreflightSource(path,bad,'release-bootstrap'),bad);\n for(const source of [Buffer.from(live),null,{},17])assert.equal(beforePreflightSource(path,source,'release-bootstrap'),source);\n assert.equal(beforePreflightSource('__proto__',live,'release-bootstrap'),live);",
     "after": " for(const eol of ['\\n','\\r\\n']){\n  const source=hotfix.replaceAll('\\n',eol);\n  assert.equal(beforePreflightSource(path,source,'release-bootstrap'),release.replaceAll('\\n',eol));\n  for(const changed of [source+'# foreign'+eol,source.replace('verify-pr','forged'),\n   source.replace('run: node scripts/ci-media-lfs.mjs','run: echo skipped'),\n   source.replace('verify-hotfix-pr','forged-hotfix'),\n   source.replace(\"&& startsWith(github.event.pull_request.head.ref, 'hotfix/')\",\n    \"&& startsWith(github.event.pull_request.head.ref, 'release/')\")]){\n   assert.notEqual(changed,source);\n   assert.equal(beforePreflightSource(path,changed,'release-bootstrap'),changed);\n  }\n }\n const bad=hotfix.replaceAll('\\n','\\r\\r\\n');assert.equal(beforePreflightSource(path,bad,'release-bootstrap'),bad);\n for(const source of [Buffer.from(hotfix),null,{},17])assert.equal(beforePreflightSource(path,source,'release-bootstrap'),source);\n assert.equal(beforePreflightSource('__proto__',live,'release-bootstrap'),live);"
    }
   ]
  },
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

import assert from 'node:assert/strict';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {exactSourceMatches} from './source-fingerprint.mjs';

// Preserve the exact pre-backflow test sources for historical replay.
const performanceBackflow = {
  "tests/release-performance-artifacts.test.mjs": {
    "path": "tests/release-performance-artifacts.test.mjs",
    "beforeSha256": "ae395fc5c6635e7b555f3e7e6b34c14362bbf1af6ad56c38c47c2061e618296d",
    "beforeBlob": "541fe7eb8b8a0446ca78c1d229fb40f0b392bd86",
    "afterSha256": "ff0f24a4c37f6d1d1953542e33fae71d6c2b3664fe4dc11bdcafb8fd3bb3e439",
    "afterBlob": "6715f2ed88f1fdc052264cb5ee2dbd650075501f",
    "hunks": [
      {
        "at": 16,
        "before": "\nfunction fixture() {\n  const files = {'candidate.gil': Buffer.from('artifact fixture')};",
        "after": "\nfunction fixture(targetRef = target) {\n  const files = {'candidate.gil': Buffer.from('artifact fixture')};"
      },
      {
        "at": 22,
        "before": "  const workKey = 'release_220';\n  const version = 'v' + target.version;\n  const receipt = {receiptSchema:'github-actions-gil-v1', sourceCommit:head, sourceBranch:target.branch, sourceDirty:false,\n    candidate, buildId, payloadDigest, liveWriteEnabled:false, release:{version, workKey, notesSha256:'1'.repeat(64)},\n    sha256:candidate.sha256, bgmGraphReadback:{id:123, status:'pass'}, staticCheck:'pass', moduleReadback:'pass', artFeatures:{flags:{}}};\n  const manifest = {sourceCommit:head, sourceBranch:target.branch, version, controllerSha, buildId, payloadDigest, candidate,\n    nativeAudit:'pass', platformVersion:null, requestId, baseSha256:'3'.repeat(64), toolCommit:'4'.repeat(40), encoderSha256:'5'.repeat(64),",
        "after": "  const workKey = 'release_220';\n  const version = 'v' + targetRef.version;\n  const receipt = {receiptSchema:'github-actions-gil-v1', sourceCommit:head, sourceBranch:targetRef.branch, sourceDirty:false,\n    candidate, buildId, payloadDigest, liveWriteEnabled:false, release:{version, workKey, notesSha256:'1'.repeat(64)},\n    sha256:candidate.sha256, bgmGraphReadback:{id:123, status:'pass'}, staticCheck:'pass', moduleReadback:'pass', artFeatures:{flags:{}}};\n  const manifest = {sourceCommit:head, sourceBranch:targetRef.branch, version, controllerSha, buildId, payloadDigest, candidate,\n    nativeAudit:'pass', platformVersion:null, requestId, baseSha256:'3'.repeat(64), toolCommit:'4'.repeat(40), encoderSha256:'5'.repeat(64),"
      },
      {
        "at": 39,
        "before": "    event:'workflow_dispatch', head_branch:'develop', head_sha:controllerSha, status:'completed', conclusion:'success',\n    display_title:'GIL candidate / ' + target.branch + ' / ' + head};\n  const attempt = {...run, run_started_at:'2026-11-25T12:00:00Z'};",
        "after": "    event:'workflow_dispatch', head_branch:'develop', head_sha:controllerSha, status:'completed', conclusion:'success',\n    display_title:'GIL candidate / ' + targetRef.branch + ' / ' + head};\n  const attempt = {...run, run_started_at:'2026-11-25T12:00:00Z'};"
      },
      {
        "at": 149,
        "before": "  assert.deepEqual(proof.gilBytes, f.files['candidate.gil']);\n});",
        "after": "  assert.deepEqual(proof.gilBytes, f.files['candidate.gil']);\n});\n\ntest('v2.1.2 artifact custody binds its hotfix version and cannot borrow a different receipt version', async () => {\n  const frozen = {...target,branch:'hotfix/v2.1.2',version:'2.1.2'};\n  const proof = fixture(frozen);\n  const result = await verifyGilArtifact(proof.request, 1, frozen, proof.load);\n  assert.equal(result.receipt.release.version, 'v2.1.2');\n  await assert.rejects(verifyGilArtifact(proof.request, 1, {...frozen,version:'2.2.0'}, proof.load));\n});"
      }
    ]
  },
  "tests/release-performance-verification.test.mjs": {
    "path": "tests/release-performance-verification.test.mjs",
    "beforeSha256": "81aad82bba133bcf372158c5163cb328438a7b4027065436105c2dbaea243fbf",
    "beforeBlob": "bceaa4f82678d4f0d810328042db9a92120b72af",
    "afterSha256": "7d4b9ed0ab6176504f6636047bbba3119637b7bcb0227411e4468388ec5d2b91",
    "afterBlob": "f4a76f5535a48b96a96418f07de2aa30a0bd59a1",
    "hunks": [
      {
        "at": 17,
        "before": "\nfunction fixture(source = full, formalAttempt = 2, gilArtifactId = 30, gilAttempt = 1) {\n  const {branch} = source;",
        "after": "\nfunction fixture(source = full, formalAttempt = 2, gilArtifactId = 30, gilAttempt = 1, changeReport = () => {}) {\n  const {branch} = source;"
      },
      {
        "at": 54,
        "before": "  responses.set('/actions/runs/40/artifacts?per_page=100&page=1', {artifacts:[artifact]});\n  const report = Buffer.from(JSON.stringify(reportFixture()));\n  const evidence = {schemaVersion:1, kind:'release-performance', source:{head, branch, version, tree}, runId:40, attempt:formalAttempt,",
        "after": "  responses.set('/actions/runs/40/artifacts?per_page=100&page=1', {artifacts:[artifact]});\n  const input = reportFixture(version);\n  changeReport(input);\n  const report = Buffer.from(JSON.stringify(input));\n  const evidence = {schemaVersion:1, kind:'release-performance', source:{head, branch, version, tree}, runId:40, attempt:formalAttempt,"
      },
      {
        "at": 114,
        "before": "  await assert.rejects(current.check(), /Frozen Full changed during performance verification/);\n});",
        "after": "  await assert.rejects(current.check(), /Frozen Full changed during performance verification/);\n});\n\ntest('publication remains blocked when a complete formal report requires regression review', async () => {\n  const run = fixture(full, 2, 30, 1, report => {\n    report.status = 'REVIEW_REQUIRED';\n    for (const sample of report.results.stress.candidate.samples) sample.rows[0].elapsedMs = 1.5;\n    report.results.stress.signals = [\n      {phase:'begin',metric:'elapsedMs',before:{p50:1,p95:1,p99:1},after:{p50:1.5,p95:1.5,p99:1.5}},\n    ];\n  });\n  await assert.rejects(run.check(), /regression signals require resolution/);\n});\n\ntest('the frozen v2.1.2 Hotfix uses zero chapter slots and cannot change its source version', async () => {\n  const run = fixture({...full,branch:'hotfix/v2.1.2'});\n  assert.equal((await run.check()).branch, 'hotfix/v2.1.2');\n  run.options.readSource = () => ({version:'2.2.0',tree,workloadSha256});\n  await assert.rejects(run.check(), /Frozen engineering source identity differs/);\n});"
      }
    ]
  },
  "tests/release-performance.test.mjs": {
    "path": "tests/release-performance.test.mjs",
    "beforeSha256": "0fef6761800e815ef402e807163b8da69731dcb342f1e0b6aef72ae639ff1791",
    "beforeBlob": "97d582db5f715a20a804b3a91b83154defbd2b9d",
    "afterSha256": "3fae7f119fe4ba8f360c8e2e13b4950f0509d6d575d7a3d01f437aa5fb160df7",
    "afterBlob": "63d9d5f8871e971465fe8af8b6492f97bb1e088d",
    "hunks": [
      {
        "at": 1,
        "before": "import {execFileSync} from 'node:child_process';\nimport {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';\nimport {tmpdir} from 'node:os';\nimport {join} from 'node:path';\nimport {createHash} from 'node:crypto';",
        "after": "import {execFileSync} from 'node:child_process';\nimport {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';\nimport {tmpdir} from 'node:os';\nimport {join} from 'node:path';\nimport {fileURLToPath} from 'node:url';\nimport {createHash} from 'node:crypto';"
      },
      {
        "at": 12,
        "before": "\nimport {head, tree, published, sha256, receipt, reportFixture} from './helpers/release-performance-fixture.mjs';\n\nconst verifyResourceReport = (report, sourceCommit, sourceTree, reference, build) =>\n  verifyFormalReport(report, sourceCommit, sourceTree, reference, build, sha256);\n",
        "after": "\nimport {performanceLayout, verifyPerformanceLayoutSource, verifyNativePerformanceLayout} from '../scripts/runtime-baseline/release-performance-layout.mjs';\nimport {head, tree, published, sha256, receipt, reportFixture} from './helpers/release-performance-fixture.mjs';\n\nconst shared = JSON.parse(readFileSync(new URL('./fixtures/release-performance-v211-shared-scene.json', import.meta.url)));\n// Match the formal verifier's committed Git bytes, not checkout line endings.\nconst gitSource = (ref, path) => execFileSync('git', ['--no-replace-objects', 'show', ref + ':' + path],\n  {cwd:fileURLToPath(new URL('..', import.meta.url))});\nconst legacySource = gitSource('HEAD', 'scripts/v25-battle-scene.mjs');\nconst readLegacy = path => {assert.equal(path, 'scripts/v25-battle-scene.mjs'); return legacySource;};\n\ntest('accepts the approved v2.1 shared scene from the published GIL and frozen source', () => {\n  const contract = verifyPerformanceLayoutSource('2.1.2', readLegacy);\n  assert.equal(contract.sceneSlots, 0);\n  assert.deepEqual(verifyNativePerformanceLayout([{name:'battlePanel', children:[shared]}], ['abyss_ui'], '2.1.2'), {\n    version:'2.1.2', sceneHost:'v25BattleScene', sceneSlots:0,\n    sceneSha256:'6bc039381e84ac25117741f2d1968ac963d2ddedb96df2a26471250afd6fdc92',\n  });\n});\n\ntest('rejects absent, forged or duplicate legacy backgrounds even when their report would claim zero slots', () => {\n  for (const scenes of [[], [{name:'v25BattleScene',kind:'container',children:[]}], [shared, shared]]) {\n    assert.throws(() => verifyNativePerformanceLayout([{name:'battlePanel',children:scenes}], ['abyss_ui'], '2.1.2'), /approved|ambiguous/);\n  }\n  const altered = structuredClone(shared); altered.position[0] += 1;\n  assert.throws(() => verifyNativePerformanceLayout([{name:'battlePanel',children:[altered]}], ['abyss_ui'], '2.1.2'), /approved/);\n  assert.throws(() => verifyNativePerformanceLayout([{name:'battlePanel',children:[shared]}], ['abyss_ui','abyss_chapter_battle_scene_data'], '2.1.2'), /chapter/);\n  assert.throws(() => verifyPerformanceLayoutSource('2.1.2', () => Buffer.concat([legacySource, Buffer.from(' ')])), /approved.*source/);\n});\n\ntest('v2.2 keeps the chapter-scene contract and cannot claim the historical shared layout', () => {\n  assert.equal(performanceLayout('2.2.0').sceneSlots, 249);\n  assert.throws(() => verifyNativePerformanceLayout([{name:'battlePanel',children:[shared]}], ['abyss_ui'], '2.2.0'), /chapter/);\n  assert.throws(() => verifyNativePerformanceLayout([{name:'battlePanel',children:[{name:'chapterBattleScene'}]}], ['abyss_ui'], '2.2.0'), /paint data/);\n});\n\ntest('authenticates the chapter scene and geometry delivered by the Release backflow', () => {\n  const committedSource = path => gitSource('HEAD', path);\n  assert.equal(verifyPerformanceLayoutSource('2.2.0', committedSource).sceneSlots, 249);\n  const changedGeometry = path => path.endsWith('geometry.mjs')\n    ? Buffer.concat([committedSource(path), Buffer.from(' ')])\n    : committedSource(path);\n  assert.throws(() => verifyPerformanceLayoutSource('2.2.0', changedGeometry), /approved.*source/);\n});\n\ntest('no missing or unreviewed version receives a weaker layout by default', () => {\n  for (const version of [undefined, '', '2.0.9', '2.3.0', '3.0.0', '2.01.2', 'v2.1.2', '2.1.2-rc']) {\n    assert.throws(() => performanceLayout(version), /approved.*version/);\n  }\n});\n\nconst verifyResourceReport = (report, sourceCommit, sourceTree, reference, build) =>\n  verifyFormalReport(report, sourceCommit, sourceTree, reference, build, sha256, '2.2.0');\n\ntest('frozen v2.1.2 accepts its shared Act II scene without skipping any tier or recovery', () => {\n  const report = reportFixture('2.1.2');\n  assert.deepEqual(verifyFormalReport(report, head, tree, published, receipt, sha256, '2.1.2'), {});\n});\n\ntest('frozen version rejects unknown layout contracts and a chapter scene relabelled as a patch', () => {\n  for (const version of ['2.0.9', '2.3.0', '3.0.0', 'v2.1.2', '2.1.2-rc', undefined]) {\n    assert.throws(() => verifyFormalReport(reportFixture(), head, tree, published, receipt, sha256, version),\n      /approved.*(version|layout)|layout.*version/);\n  }\n  assert.throws(() => verifyFormalReport(reportFixture(), head, tree, published, receipt, sha256, '2.1.2'),\n    /approved slot count|frozen engineering version/);\n});\n"
      },
      {
        "at": 124,
        "before": "  }\n  const modernBaseline = reportFixture();\n  for (const tier of Object.values(modernBaseline.results)) {\n    for (const sample of tier.baseline.samples) sample.act2.scenario.sceneSlots = 249;\n  }\n  assert.deepEqual(verifyResourceReport(modernBaseline, head, tree, published, receipt), {});\n});",
        "after": "  }\n  const modernBaseline = reportFixture('2.2.1', '2.2.0');\n  assert.deepEqual(verifyFormalReport(modernBaseline, head, tree, {...published, version:'2.2.0'}, receipt, sha256, '2.2.1'), {});\n  assert.throws(() => verifyFormalReport(modernBaseline, head, tree, published, receipt, sha256, '2.2.1'),\n    /frozen engineering version/);\n});"
      },
      {
        "at": 178,
        "before": "  assert.throws(() => verifyResourceReport(cleared, head, tree, published, receipt), /signals differ from samples/);\n});",
        "after": "  assert.throws(() => verifyResourceReport(cleared, head, tree, published, receipt), /signals differ from samples/);\n});\n\ntest('recomputes a real review-required signal and rejects falsified summary statuses', () => {\n  const report = reportFixture();\n  const signal = {phase:'begin', metric:'elapsedMs', before:{p50:1,p95:1,p99:1}, after:{p50:1.5,p95:1.5,p99:1.5}};\n  for (const sample of report.results.stress.candidate.samples) sample.rows[0].elapsedMs = 1.5;\n  report.results.stress.signals = [signal];\n  report.status = 'REVIEW_REQUIRED';\n  assert.deepEqual(verifyResourceReport(report, head, tree, published, receipt), {stress:[signal]});\n  report.status = 'PASS';\n  assert.throws(() => verifyResourceReport(report, head, tree, published, receipt), /status differs from measured signals/);\n  const fakeReview = reportFixture(); fakeReview.status = 'REVIEW_REQUIRED';\n  assert.throws(() => verifyResourceReport(fakeReview, head, tree, published, receipt), /status differs from measured signals/);\n});"
      }
    ]
  }
};

export function beforePerformanceBackflow(path, source) {
  if (!Object.hasOwn(performanceBackflow, path) || typeof source !== 'string') return source;
  const lf = source.replaceAll('\r\n', '\n');
  if (source !== lf && source !== lf.replaceAll('\n', '\r\n')) return source;
  const proof = performanceBackflow[path];
  if (!exactSourceMatches(source, {sha256:proof.afterSha256, gitBlob:proof.afterBlob})) return source;
  const prior = restoreExactFixtureHunks(proof, path, source);
  assert(exactSourceMatches(prior, {sha256:proof.beforeSha256, gitBlob:proof.beforeBlob}),
    'Exact performance test predecessor: ' + path);
  return source.includes('\r\n') ? prior.replaceAll('\n', '\r\n') : prior;
}

export function currentPerformancePredecessor(path, source) {
  if (!Object.hasOwn(performanceBackflow, path)) return source;
  const prior = beforePerformanceBackflow(path, source);
  assert.notEqual(prior, source, 'Fresh performance test source: ' + path);
  return prior;
}

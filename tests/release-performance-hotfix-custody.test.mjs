import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {beforeHotfixPublicationGate, hotfixPublicationGate} from './helpers/release-ci-workflow.mjs';
import {formalPublishBranch, publicationTarget} from '../scripts/release-ci.mjs';
import {requireReleasePerformance} from '../scripts/runtime-baseline/require-release-performance.mjs';
import {sha256} from '../scripts/runtime-baseline/release-performance-artifacts.mjs';
import {head, tree, published, sha256 as workloadSha256, reportFixture, receipt, moduleDigestsSha256} from './helpers/release-performance-fixture.mjs';

const repo = 'FurinyaWorks/Slay-the-Heavens';
const repository = {id:1429751262,full_name:repo};
const branch = 'release/v2.2.0';
const full = {repo, branch, head, runId:10, attempt:3, checkoutArtifactId:60};

function fixture(source = full, formalAttempt = 2, gilArtifactId = 30, gilAttempt = 1, changeReport = () => {}) {
  const {branch} = source;
  const version = branch.split('/v').at(-1);
  const refPath = '/git/ref/heads/' + branch;
  const workflowPath = '/actions/workflows/performance-regression.yml/runs?event=workflow_dispatch&branch=' +
    encodeURIComponent(branch) + '&head_sha=' + head + '&per_page=100&page=1';
  const fullPath = '/actions/workflows/quality.yml/runs?event=workflow_dispatch&branch=' +
    encodeURIComponent(branch) + '&per_page=100&page=1';
  const controller = '1'.repeat(40);
  const gil = {name:'gil-candidate-v' + version + '-' + head + '-' + '2'.repeat(64), id:gilArtifactId, runId:20, attempt:gilAttempt, controllerSha:controller,
    digest:'sha256:' + '3'.repeat(64), gilSha256:'4'.repeat(64), payloadDigest:'5'.repeat(64), buildId:'f960b8ee-5310-47d9-b21b-3bea1ef578c1',
    receiptSha256:'6'.repeat(64), manifestSha256:'7'.repeat(64), qualityRun:source.runId, qualityAttempt:source.attempt,
    qualityCheckoutArtifact:source.checkoutArtifactId};
  const formal = {name:'release-performance-40-' + formalAttempt, id:50, runId:40, attempt:formalAttempt, controllerSha:head, digest:'sha256:' + '8'.repeat(64)};
  const responses = new Map();
  const addPublished = (target, ref, path, display_title, step) => {
    const run = {id:target.runId, run_attempt:target.attempt, path:'.github/workflows/' + path, head_sha:target.controllerSha,
      head_branch:ref, repository, head_repository:repository, event:'workflow_dispatch', status:'completed', conclusion:'success', display_title};
    const artifact = {name:target.name, id:target.id, digest:target.digest, expired:false, expires_at:'2099-11-25T00:00:00Z',
      created_at:'2026-11-25T12:02:00Z', workflow_run:{id:target.runId, repository_id:repository.id, head_repository_id:repository.id,
        head_branch:ref, head_sha:target.controllerSha}};
    const pathPrefix = '/actions/runs/' + target.runId;
    const attemptPrefix = pathPrefix + '/attempts/' + target.attempt;
    responses.set('/actions/artifacts/' + target.id, artifact);
    responses.set(pathPrefix, run);
    responses.set(attemptPrefix, {...run, run_started_at:'2026-11-25T12:00:00Z'});
    responses.set(attemptPrefix + '/jobs?per_page=100', {jobs:[{run_attempt:target.attempt, head_sha:target.controllerSha,
      conclusion:'success', steps:[{name:step, conclusion:'success'}]}]});
    return {artifact, run};
  };
  const {run, artifact} = addPublished(formal, branch, 'performance-regression.yml', 'Formal resource release / ' + branch + ' / ' + head,
    'Bind formal resource report to audited GIL');
  addPublished(gil, 'develop', 'gil-candidate.yml', 'GIL candidate / ' + branch + ' / ' + head, 'Verify the archived download');
  responses.set(refPath, {ref:'refs/heads/' + branch, object:{type:'commit', sha:head}});
  responses.set(workflowPath, {workflow_runs:[run]});
  responses.set(fullPath, {workflow_runs:[{id:source.runId, run_attempt:source.attempt, head_sha:head, status:'completed', conclusion:'success'}]});
  responses.set('/actions/runs/40/artifacts?per_page=100&page=1', {artifacts:[artifact]});
  const input = reportFixture(version);
  changeReport(input);
  const report = Buffer.from(JSON.stringify(input));
  const evidence = {schemaVersion:1, kind:'release-performance', source:{head, branch, version, tree}, runId:40, attempt:formalAttempt,
    gil, published, workloadSha256, reportSha256:sha256(report), artFeatures:receipt.artFeatures, moduleDigestsSha256};
  const options = {
    readSource:() => ({version, tree, workloadSha256}), readBaseline:async () => published,
    readArtifact:async locator => {
      assert.equal(locator.id, 50);
      return {'report.json':report, 'evidence.json':Buffer.from(JSON.stringify(evidence))};
    },
  };
  const request = async path => responses.get(path.slice(('/repos/' + repo).length));
  return {options, request, check:() => requireReleasePerformance(source, request, options), responses, evidence, run,
    refPath, workflowPath, fullPath};
}

test('requires the same frozen source, latest successful attempt and audited GIL before publication', async () => {
  const run = fixture();
  const proof = await run.check();
  assert.equal(proof.reportSha256, run.evidence.reportSha256);
  assert.equal(proof.gil.gilSha256, run.evidence.gil.gilSha256);
  assert.equal(proof.artifactId, 50);
  assert.equal(proof.attempt, 2);
});

test('no evidence or a newer failing formal run blocks a prior green result', async () => {
  const missing = fixture();
  missing.responses.set(missing.workflowPath, {workflow_runs:[]});
  await assert.rejects(missing.check(), /Latest formal release performance run must pass/);
  const failing = fixture();
  failing.responses.get(failing.workflowPath).workflow_runs.push({...failing.run, id:41, conclusion:'failure'});
  await assert.rejects(failing.check(), /Latest formal release performance run must pass/);
  const old = fixture();
  old.run.run_attempt = 3;
  await assert.rejects(old.check(), /one sealed artifact/);
});

test('rejects report tampering, a different original GIL, or a moving freeze', async () => {
  const tampered = fixture();
  tampered.evidence.reportSha256 = '9'.repeat(64);
  await assert.rejects(tampered.check(), /downloaded report differ/);
  const changed = fixture();
  changed.responses.get('/actions/artifacts/30').digest = 'sha256:' + '9'.repeat(64);
  await assert.rejects(changed.check(), /Audited GIL archive changed/);
  const moving = fixture();
  const original = moving.options.readArtifact;
  moving.options.readArtifact = async locator => {
    moving.responses.get(moving.refPath).object.sha = 'f'.repeat(40);
    return original(locator);
  };
  await assert.rejects(moving.check(), /Release HEAD changed/);
});

test('a new Full attempt or checkout receipt on the same run and source invalidates the GIL and formal result', async () => {
  const current = fixture();
  await assert.rejects(requireReleasePerformance({...full, attempt:4}, current.request, current.options), /current frozen Full run, attempt/);
  await assert.rejects(requireReleasePerformance({...full, checkoutArtifactId:61}, current.request, current.options), /checkout artifact differ/);
  current.responses.get(current.fullPath).workflow_runs[0].run_attempt = 4;
  await assert.rejects(current.check(), /Frozen Full changed during performance verification/);
});

test('Hotfix-to-master uses the hosted formal performance and GIL custody check', async () => {
  const branch = 'hotfix/v2.2.1';
  const event = {pull_request:{base:{ref:'master',repo:repository},head:{ref:branch,sha:head,repo:repository}}};
  const target = publicationTarget(event, repo, true);
  assert.deepEqual(target, {branch,head});
  const hotfix = fixture({...full,...target});
  assert.equal((await hotfix.check()).branch, branch);
  hotfix.responses.get(hotfix.fullPath).workflow_runs[0].run_attempt = 4;
  await assert.rejects(hotfix.check(), /Frozen Full changed during performance verification/);
  hotfix.responses.get(hotfix.fullPath).workflow_runs[0].run_attempt = 3;
  hotfix.run.run_attempt = 3;
  await assert.rejects(hotfix.check(), /one sealed artifact/);

});

test('rejects a foreign, unversioned, protected or non-Hotfix publication ref', () => {
  const source = {ref:'hotfix/v2.2.1',sha:head,repo:repository};
  const base = {ref:'master',repo:repository};
  for (const ref of ['master','develop','hotfix/v02.2.1','hotfix/v2.2','hotfix/v2.2.1-rc','refs/heads/hotfix/v2.2.1']) {
    assert(!formalPublishBranch(ref));
    assert.throws(() => publicationTarget({pull_request:{base,head:{...source,ref}}}, repo, true), /same-repository Hotfix/);
  }
  for (const head of [{...source,ref:'release/v2.2.1'}, {...source,repo:{...repository,id:999}}, {...source,sha:'develop'}]) {
    assert.throws(() => publicationTarget({pull_request:{base,head}}, repo, true), /same-repository Hotfix/);
  }
  for (const other of [{...base,ref:'develop'}, {...base,repo:{...repository,id:999}}]) {
    assert.throws(() => publicationTarget({pull_request:{base:other,head:source}}, repo, true), /same-repository Hotfix/);
  }
});


test('publication remains blocked when a complete formal report requires regression review', async () => {
  const f = fixture(full, 2, 30, 1, report => {
    report.status = 'REVIEW_REQUIRED';
    for (const sample of report.results.stress.candidate.samples) sample.rows[0].elapsedMs = 1.5;
    report.results.stress.signals = [{phase:'begin',metric:'elapsedMs',before:{p50:1,p95:1,p99:1},after:{p50:1.5,p95:1.5,p99:1.5}}];
  });
  await assert.rejects(f.check(), /regression signals require resolution/);
});

test('the frozen v2.1.2 Hotfix uses zero chapter slots and cannot change its source version', async () => {
  const f = fixture({...full,branch:'hotfix/v2.1.2'});
  assert.equal((await f.check()).branch, 'hotfix/v2.1.2');
  f.options.readSource = () => ({version:'2.2.0',tree,workloadSha256});
  await assert.rejects(f.check(), /Frozen engineering source identity differs/);
});

test('the Quality admission job invokes the hotfix publication verifier for Hotfix-to-master PRs', () => {
  const quality = readFileSync(new URL('../.github/workflows/quality.yml', import.meta.url), 'utf8').replaceAll('\r\n','\n');
  const impact = quality.split('\n  impact:')[1].split(/\n  [a-z-]+:/)[0];
  const gate = impact.split('      - name: Require frozen Hotfix Full and formal performance before publication\n')[1]?.split('      - ')[0];
  assert(gate, 'Hotfix publication verifier is absent from Quality admission job');
  assert.match(gate, /if: github[.]event_name == 'pull_request' && github[.]event[.]pull_request[.]base[.]ref == 'master' && startsWith\(github[.]event[.]pull_request[.]head[.]ref, 'hotfix\/'\)/);
  assert.match(gate, /run: node scripts\/release-ci[.]mjs verify-hotfix-pr/);
});

test('historical workflow inverse removes only the exact reviewed hotfix publication gate', () => {
  const live = readFileSync(new URL('../.github/workflows/quality.yml', import.meta.url), 'utf8').replaceAll('\r\n','\n');
  const expected = live.replace(hotfixPublicationGate, '');
  assert.notEqual(expected, live);
  for (const eol of ['\n','\r\n']) {
    const current = live.replaceAll('\n', eol);
    assert.equal(beforeHotfixPublicationGate(current), expected.replaceAll('\n', eol));
    for (const drift of [current + '# foreign' + eol, current.replace('verify-hotfix-pr','verify-pr'),
      current.replace('contents: read','contents: write'), current + hotfixPublicationGate.replaceAll('\n',eol)]) {
      assert.equal(beforeHotfixPublicationGate(drift), drift);
    }
  }
});

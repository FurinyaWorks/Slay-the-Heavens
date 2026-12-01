import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {findReleaseArtifact} from '../scripts/gil-candidate.mjs';
import {artifactName, releaseBuildRequest} from '../scripts/gil-candidate-preflight.mjs';

const hash = input => createHash('sha256').update(input).digest('hex');

test('GIL builds triggered by push are limited to explicit diagnostic branches', () => {
  const workflow = readFileSync(new URL('../.github/workflows/gil-build.yml', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const branches = workflow.match(/^  push:\n    branches: \[([^\n]+)\]/m)?.[1].split(', ');
  assert.deepEqual(branches, ["'test/gil-build/**'"]);
});

test('verified release GIL artifacts are reused only for matching policy, work-key and source checks', async () => {
  const inputs = ['scripts/gil-candidate.mjs', 'scripts/gil-candidate-preflight.mjs',
    'scripts/runtime-baseline/published-baseline.mjs', 'scripts/runtime-baseline/release-performance-artifacts.mjs',
    'scripts/verified-artifact-zip.mjs', '.github/workflows/gil-build.yml'];
  const current = inputs.map(path => hash(`policy:${path}`));
  const checks = {quality:10, qualityAttempt:2, qualityCheckoutArtifact:90, licenses:11};
  const target = {branch:'release/v2.2.0', version:'v2.2.0'};
  const head = '1f1349ca0d46531e4c7ce9dc06f1ca615282c6e4';
  const build = (files, workKey = 'confirmed-release', evidence = checks) => releaseBuildRequest(workKey, head, target, evidence, files);
  const request = build(current);
  const calls = [];
  const gilSha256 = hash('verified GIL bytes');
  const locate = async (wanted, existing, {evidence = checks, proof = {}, licensesRun = checks.licenses} = {}) => {
    const name = artifactName(existing);
    const id = 317;
    const binding = {id, name, custody:existing.custody, gilSha256, qualityRun:checks.quality,
      qualityAttempt:checks.qualityAttempt, qualityCheckoutArtifact:checks.qualityCheckoutArtifact, ...proof};
    const manifest = {baseSha256:existing.baseSha256, toolCommit:existing.toolCommit, encoderSha256:existing.encoderSha256,
      parameters:existing.configuration, sourceChecks:{licensesRun}};
    return findReleaseArtifact(wanted, evidence, '4', async path => {
      if (path === 'actions/runs/3170') return {status:'completed', conclusion:'success'};
      assert.match(path, /^actions\/artifacts\?name=/);
      const queried = new URL(`https://example.test/${path}`).searchParams.get('name');
      calls.push(queried);
      return queried === name ? {artifacts:[{id, name, workflow_run:{id:3170}, expires_at:'2099-01-01T00:00:00Z'}], total_count:1}
        : {artifacts:[], total_count:0};
    }, async (artifactId, expected) => {
      assert.equal(artifactId, id);
      assert.deepEqual(expected, {branch:target.branch, head, version:'2.2.0'});
      return {binding, manifest};
    });
  };

  const reused = await locate(request, request);
  assert.equal(reused?.id, 317);
  assert.equal(reused.gilSha256, gilSha256);
  assert.deepEqual(calls.splice(0), [artifactName(request)]);

  const changedPolicy = build([...current.slice(0, -1), hash('policy:.github/workflows/gil-build.yml:modified')]);
  assert.equal(await locate(changedPolicy, request), undefined);
  assert.deepEqual(calls.splice(0), [artifactName(changedPolicy)]);
  assert.equal(await locate(build(current, 'other-production'), request), undefined);
  const newerFull = {...checks, qualityAttempt:3};
  assert.equal(await locate(build(current, 'confirmed-release', newerFull), request, {evidence:newerFull}), undefined);
  await assert.rejects(locate(request, request, {proof:{qualityAttempt:1}}), /current frozen Full/);
  await assert.rejects(locate(request, request, {licensesRun:12}), /current production request/);
});

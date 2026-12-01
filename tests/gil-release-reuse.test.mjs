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
  assert.deepEqual(branches, ["'test/gil-build/**'", "'ci/full/gil-build/**'"]);
});

test('diagnostic-only triggers still reuse the verified pre-migration release GIL', async () => {
  const inputs = ['scripts/gil-candidate.mjs', 'scripts/gil-candidate-preflight.mjs',
    'scripts/runtime-baseline/published-baseline.mjs', 'scripts/runtime-baseline/release-performance-artifacts.mjs',
    'scripts/verified-artifact-zip.mjs', '.github/workflows/gil-build.yml'];
  const source = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const current = inputs.map(path => hash(source(path)));
  const previous = [
    '03808ddb78683f4749a496350339f5c2622891475e543867766c470f24a5b3e7',
    '18480ebbad596343e5342c75935d24e165610406220f2e5264e54ad397434a26',
    'd02481b885efb0aa4e86951dab8c86fdc28864c4e463bae9b6dc6d0fcb86f7f2',
    '842f2def14a7d793ee0b714201f096679d1dc5a8ae31c8d5e72bf735979d9588',
    '2ea667ebedb6202c899f0a86ed4a8794a2101f013157a046658038f4a8f6bfd1',
    'c08ad6555b8f3c7914625f96f730076a5a7ce1e03b9edeeaa8729ded00530bb9',
  ];
  const checks = {quality:10, qualityAttempt:2, qualityCheckoutArtifact:90, licenses:11};
  const target = {branch:'release/v2.2.0', version:'v2.2.0'};
  const head = '1f1349ca0d46531e4c7ce9dc06f1ca615282c6e4';
  const build = (files, workKey = 'confirmed-release', evidence = checks) => releaseBuildRequest(workKey, head, target, evidence, files);
  const old = build(previous);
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

  const reused = await locate(request, old);
  assert.equal(reused?.id, 317);
  assert.equal(reused.gilSha256, gilSha256);
  assert.deepEqual(calls.splice(0), [artifactName(request), artifactName(old)]);
  assert.equal((await locate(request, request)).id, 317);
  assert.deepEqual(calls.splice(0), [artifactName(request)]);

  const changedWorkflow = source(inputs.at(-1)).replace('windows-2025', 'windows-2022');
  const changedPolicy = build([...current.slice(0, -1), hash(changedWorkflow)]);
  assert.equal(await locate(changedPolicy, old), undefined);
  assert.deepEqual(calls.splice(0), [artifactName(changedPolicy)]);
  assert.equal(await locate(build(current, 'other-production'), old), undefined);
  const newerFull = {...checks, qualityAttempt:3};
  assert.equal(await locate(build(current, 'confirmed-release', newerFull), old, {evidence:newerFull}), undefined);
  await assert.rejects(locate(request, old, {proof:{qualityAttempt:1}}), /current frozen Full/);
  await assert.rejects(locate(request, old, {licensesRun:12}), /current production request/);
});

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createWriteStream, readFileSync, writeFileSync, appendFileSync, mkdirSync, copyFileSync, renameSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { api, artifactName, buildOnlyRequest, candidateTarget, digest, encoderSha256, releaseBuildRequest, releaseBuildTarget,
  GateError, profile, repository, requireGate, sha, toolCommit, validationTarget, verifySource } from './gil-candidate-preflight.mjs';
import { releaseRequestBeforeTriggerChange } from './gil-release-trigger-migration.mjs';
import { assertFullMatches, verifyGilArtifact } from './runtime-baseline/release-performance-artifacts.mjs';
import { githubRequest } from './release-ci.mjs';
import { hostedGilReceipt } from './hosted-gil-receipt.mjs';
import { downloadLegacyGilArchive, legacyGilArchive, resolveLegacyPublishedBaseline, supportsPublishedGilSeed } from './runtime-baseline/published-baseline.mjs';
import { transparentCardIconsProfile } from './art/transparent-card-icons.mjs';
import { qualityNames } from './card-quality-templates.mjs';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const artifactFiles = ['candidate.gil', 'candidate.json', 'manifest.json'];
const basePath = () => join(process.env.RUNNER_TEMP, 'gil-base.gil');
const hash = data => createHash('sha256').update(data).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const moduleAt = (root, path) => import(pathToFileURL(resolve(root, path)).href);

export async function findReleaseArtifact(request, checks, nowRun, lookup = api,
    verify = (id, target) => verifyGilArtifact(githubRequest, id, target)) {
  const current = await findNamedReleaseArtifact(request, checks, nowRun, lookup, verify);
  if (current) return current;
  const previous = releaseRequestBeforeTriggerChange(request, checks);
  if (previous) return findNamedReleaseArtifact(previous, checks, nowRun, lookup, verify);
}

async function findNamedReleaseArtifact(request, checks, nowRun, lookup, verify) {
  const name = artifactName(request);
  const { artifacts, total_count: count } = await lookup(`actions/artifacts?name=${encodeURIComponent(name)}&per_page=100`);
  requireGate(Array.isArray(artifacts) && count === artifacts.length, 'Could not enumerate matching GIL Artifacts.');
  const accepted = [];
  let expired = false;
  for (const artifact of artifacts) {
    const runId = artifact.workflow_run?.id;
    if (artifact.name !== name || !runId) continue;
    requireGate(String(runId) !== nowRun, 'This run already uploaded the GIL. Use a fresh dispatch to avoid overwriting its Artifact.');
    const run = await lookup(`actions/runs/${runId}`);
    if (run.status !== 'completed' || run.conclusion !== 'success') continue;
    if (artifact.expired || Date.parse(artifact.expires_at) <= Date.now()) {
      expired = true;
      continue;
    }
    accepted.push(artifact.id);
  }
  requireGate(accepted.length <= 1, 'More than one successful Artifact matches this release build.');
  requireGate(accepted.length === 1 || !expired, 'The existing GIL Artifact expired. Freeze new candidate evidence before building.');
  if (!accepted.length) return;
  const { binding, manifest } = await verify(accepted[0],
    { branch: request.branch, head: request.sourceSha, version: request.version.slice(1) });
  requireGate(binding.id === accepted[0] && binding.name === name && binding.custody === request.custody,
    'Existing GIL does not match the selected archive or unified build custody.');
  assertFullMatches(binding, { runId: checks.quality, attempt: checks.qualityAttempt, checkoutArtifactId: checks.qualityCheckoutArtifact });
  if (request.configuration) requireGate(manifest.baseSha256 === request.baseSha256 && manifest.toolCommit === request.toolCommit &&
    manifest.encoderSha256 === request.encoderSha256 && manifest.parameters.workKey === request.configuration.workKey &&
    manifest.sourceChecks.licensesRun === checks.licenses, 'Existing GIL does not match the current production request and Licenses run.');
  return binding;
}

async function preflight() {
  const { GITHUB_SHA: controllerSha, GITHUB_REF: ref, GITHUB_REPOSITORY_ID: repoId, GITHUB_EVENT_NAME: event,
    SOURCE_SHA: source, SOURCE_REF: branch } = process.env;
  const upstream = event === 'workflow_run' ? json(process.env.GITHUB_EVENT_PATH).workflow_run : undefined;
  const release = releaseBuildTarget({ repoId, ref, controllerSha, source, branch, event, upstream });
  const target = release ?? validationTarget(repoId, ref, source);
  requireGate(release || (source === controllerSha && branch === target.branch), 'Validation source differs from the workflow checkout.');
  const controlRoot = fileURLToPath(new URL('..', import.meta.url));
  cleanHead(controlRoot, controllerSha, 'Controller');
  if (!release) {
    const sourceVersion = json(join(controlRoot, 'package.json')).version;
    if (!supportsPublishedGilSeed(sourceVersion)) {
      appendFileSync(process.env.GITHUB_OUTPUT, 'build=false\n');
      appendFileSync(process.env.GITHUB_STEP_SUMMARY,
        `Skipped GIL build for \`${source}\`: source version v${sourceVersion} must be newer than seed ${legacyGilArchive.release}.\n`);
      return;
    }
  }
  let checks;
  if (release) {
    try {
      checks = await verifySource(source, api, target);
    } catch (error) {
      if (!(error instanceof GateError) || event === 'workflow_dispatch') throw error;
      appendFileSync(process.env.GITHUB_OUTPUT, 'build=false\n');
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Release GIL gate: ${error.message}\n`);
      return;
    }
  }
  const policy = {
    controllerSha,
    checkedFiles: [import.meta.url, new URL('./gil-candidate-preflight.mjs', import.meta.url),
      new URL('./runtime-baseline/published-baseline.mjs', import.meta.url),
      new URL('./runtime-baseline/release-performance-artifacts.mjs', import.meta.url),
      new URL('./verified-artifact-zip.mjs', import.meta.url),
      new URL('../.github/workflows/gil-build.yml', import.meta.url)]
      .map(url => hash(readFileSync(new URL(url)))),
  };
  const request = release ? releaseBuildRequest(process.env.GIL_PRODUCTION_WORK_KEY, source, target, checks, policy.checkedFiles)
    : buildOnlyRequest(source, policy, target);
  const existing = release && await findReleaseArtifact(request, checks, process.env.GITHUB_RUN_ID);
  const ciSummary = checks ? ['quality', 'licenses'].map(name => `[${name}](https://github.com/${repository}/actions/runs/${checks[name]})`)
    : ['Build validation. Frozen source CI evidence is not attached.'];
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Source \`${target.branch}@${source}\` · ${ciSummary.join(' · ')}\n`);
  if (existing) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `\n[Download the verified GIL](https://github.com/${repository}/actions/runs/${existing.runId}/artifacts/${existing.id}) (artifact ID ${existing.id})\n` +
      `GIL SHA-256: \`${existing.gilSha256}\`\n`);
    return;
  }
  // A frozen manual controller can only look up its original request name.
  // Keep that upload identity for the exact trigger migration in either order.
  const archiveRequest = release ? releaseRequestBeforeTriggerChange(request, checks) ?? request : request;
  appendFileSync(process.env.GITHUB_OUTPUT, [
    'build=true', `archive=${Boolean(release)}`, `base_sha256=${request.baseSha256}`, `work_key=${request.configuration.workKey}`,
    `tool_commit=${toolCommit}`, `request_id=${archiveRequest.id}`, `release_version=${target.version ?? ''}`,
    `artifact_name=${artifactName(archiveRequest)}`, ...(checks ? [`quality_run=${checks.quality}`, `licenses_run=${checks.licenses}`,
      `quality_attempt=${checks.qualityAttempt}`, `quality_checkout_artifact=${checks.qualityCheckoutArtifact}`] : []),
  ].join('\n') + '\n');
}

async function downloadBase() {
  const expectedSha = process.env.BASE_SHA256;
  const usePublishedBase = expectedSha === legacyGilArchive.sha256;
  requireGate(usePublishedBase || process.env.GIL_BASE_URL, 'Missing protected GIL_BASE_URL for the approved base GIL.');
  const partial = basePath() + '.part';
  try {
    if (usePublishedBase) {
      console.log('Published base: verifying the Release, annotated tag, build source and archived receipt.');
      try { await resolveLegacyPublishedBaseline(); }
      catch { throw new GateError('Could not verify the pinned published GIL Release and source metadata.'); }
      console.log('Published base: checking the pinned LFS pointer and downloading its media object.');
      try { await downloadLegacyGilArchive(partial); }
      catch (error) { throw new GateError(`Could not obtain the pinned published GIL media. ${error.message}`); }
    } else {
      const url = new URL(process.env.GIL_BASE_URL);
      requireGate(url.protocol === 'https:' && !url.username && !url.password, 'Base GIL URL must use HTTPS without userinfo.');
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(300000) });
      requireGate(response.ok && response.body, `Base GIL download failed (HTTP ${response.status}).`);
      await pipeline(response.body, createWriteStream(partial, { flags: 'wx' }));
    }
    const bytes = readFileSync(partial);
    requireGate(hash(bytes) === expectedSha, 'Base GIL SHA-256 differs from the expected SHA-256.');
    requireGate(!usePublishedBase || bytes.length === legacyGilArchive.bytes, 'Published base GIL size differs from the archive.');
    renameSync(partial, basePath());
  } finally {
    rmSync(partial, { force: true });
  }
}

export function verifyPublishedRebase(baseBytes, finalBytes, { container, fields }) {
  const base = fields(container(baseBytes));
  const final = fields(container(finalBytes));
  requireGate(baseBytes.subarray(4, 16).equals(finalBytes.subarray(4, 16)) && base.length === final.length,
    'Published GIL container structure changed during the rebuild.');
  const changed = [];
  for (const [index, section] of base.entries()) {
    const rebuilt = final[index];
    requireGate(section.id === rebuilt.id && section.wire === rebuilt.wire,
      'Published GIL section layout changed during the rebuild.');
    if (section.raw.equals(rebuilt.raw)) continue;
    // Production rebuild owns the native UI/signal records, graphs, and Lua scripts.
    requireGate([9, 10, 50].includes(section.id), `Published GIL scene data changed in section ${section.id}.`);
    changed.push(section.id);
  }
  return changed;
}

function git(root, args, env = process.env) {
  return execFileSync('git', args, { cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
function cleanHead(root, expected, label) {
  requireGate(sha.test(expected) && git(root, ['rev-parse', 'HEAD']) === expected &&
    !git(root, ['status', '--porcelain', '--untracked-files=all']), `${label} checkout is dirty or has the wrong commit.`);
}
function toolchain(root = 'miliastra-mcp') {
  requireGate(hash(readFileSync(join(root, 'src/scene-save.mjs'))) === encoderSha256, 'Pinned MCP encoder SHA-256 mismatch.');
  cleanHead(root, toolCommit, 'MCP');
}

async function assets() {
  const root = resolve('source');
  const { lfsEnvironment, lfsArguments } = await moduleAt(root, 'scripts/ci-reviewed-lfs.mjs');
  const { mediaByPath, mediaPointer } = await moduleAt(root, 'scripts/ci-media-lfs.mjs');
  const { sourceInputs } = await moduleAt(root, 'scripts/build-native-candidate.mjs');
  const { nativeAudioBuildArgs } = await moduleAt(root, 'scripts/build-native-audio-game.mjs');
  git(root, ['lfs', 'install', '--local', '--skip-smudge']);
  cleanHead(root, process.env.SOURCE_SHA, 'Source');
  if (process.env.BASE_SHA256 === legacyGilArchive.sha256)
    requireGate(supportsPublishedGilSeed(json(join(root, 'package.json')).version),
      `Source version must be newer than the published GIL seed ${legacyGilArchive.release}.`);
  const { options } = nativeAudioBuildArgs([]);
  requireGate(options.officialAssets && options.refinedReleaseMonsterArt && options.nativePageLifecycle &&
    options.artFeatures?.cards === true && options.qualityMaterials === true && !options.ineffaCharacter,
    'This source does not have the approved default production preset.');
  const files = sourceInputs(root, options).map(row => relative(root, resolve(root, row.path)).replaceAll('\\', '/'))
    .map(path => mediaByPath.get(path)).filter(Boolean);
  for (const row of files) {
    const file = join(root, row.path);
    const data = readFileSync(file);
    if (data.length === row.bytes && hash(data) === row.sha256) continue;
    requireGate(data.equals(mediaPointer(row)), 'Production LFS pointer differs from the reviewed manifest.');
    let bytes;
    try {
      bytes = execFileSync('git', [...lfsArguments.slice(0, -6), 'lfs', 'smudge', '--', row.path], {
        cwd: root, env: { ...lfsEnvironment(), GIT_LFS_SKIP_SMUDGE: '0' }, input: data,
        maxBuffer: row.bytes + 4096, timeout: 90000, stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch { throw new GateError('Could not download a reviewed production LFS object.'); }
    requireGate(bytes.length === row.bytes && hash(bytes) === row.sha256, 'Production LFS asset size or SHA-256 mismatch.');
    writeFileSync(file, bytes);
    // Refresh the sparse index through the clean filter. The following clean-head check rejects any staged delta.
    git(root, ['add', '--', row.path]);
  }
  cleanHead(root, process.env.SOURCE_SHA, 'Source');
  console.log(`Verified production LFS assets: ${files.length} files, ${files.reduce((sum, row) => sum + row.bytes, 0)} bytes.`);
}

export function verifyReceipts({ full, audio, fullReceipt, fullGil, finalGil, sourceSha, baseSha256, workKey, version }) {
  const validQuality = row => {
    const indices = row.cardQuality?.templateIndices;
    if (!indices || typeof indices !== 'object' || Array.isArray(indices)) return false;
    const values = Object.values(indices);
    return qualityNames.every(name => Object.hasOwn(indices, name)) &&
      values.every(index => Number.isSafeInteger(index) && index > 0) &&
      new Set(values).size === values.length;
  };
  requireGate(uuid.test(full.buildId) && audio.buildId === full.buildId && digest.test(full.payloadDigest) &&
    audio.payloadDigest === full.payloadDigest && [full, audio].every(row => row.sourceCommit === sourceSha &&
      row.sourceDirty === false && row.liveWriteEnabled === false && row.release?.workKey === workKey &&
      row.officialAssetsProfile === profile && row.uiProfile?.nativePageLifecycle === true &&
      !row.uiProfile?.ineffaCharacter && row.artFeatures?.flags?.cards === true &&
      row.readyCardArt?.enabled === true && row.readyCardArt?.renderProfile === transparentCardIconsProfile &&
      row.readyCardArt?.assetCount === 75 && validQuality(row) &&
      row.nativeMonsterArt?.assetCount === 42 && row.nativeMonsterArt?.bindingCount === 42 &&
      row.toolchainIdentity?.sourceSha256 === encoderSha256), 'Candidate source, production preset or toolchain receipt mismatch.');
  requireGate(version ? [full, audio].every(row => row.release.version === version &&
    digest.test(row.release.notesSha256) && row.release.notesSha256 === full.release.notesSha256) :
    !full.release?.notesSha256 && !audio.release?.notesSha256, 'Candidate release version or notes provenance mismatch.');
  requireGate(full.baseMap?.sha256 === baseSha256 && full.statuses?.staticCheck === 'pass' &&
    audio.sourceReceipt?.sha256 === hash(fullReceipt) && audio.sourceReceipt?.bytes === fullReceipt.length &&
    full.candidate?.sha256 === fullGil.sha256 && full.candidate?.bytes === fullGil.bytes &&
    audio.baseSha256 === fullGil.sha256 && audio.baseAfter === fullGil.sha256 &&
    finalGil.bytes > 0 && finalGil.sha256 !== fullGil.sha256 && audio.candidate?.bytes === finalGil.bytes &&
    audio.sha256 === finalGil.sha256 && audio.candidate?.sha256 === finalGil.sha256,
  'Base, intermediate or final audio GIL size or SHA-256 mismatch.');
  requireGate(audio.checked?.ok === true && audio.checked.errors === 0 && audio.compiled?.written?.length === 1 &&
    Number.isSafeInteger(audio.compiled.written[0].graphId) && audio.moduleDigests?.abyss_bgm &&
    JSON.stringify(audio.moduleDigests) === JSON.stringify(full.moduleDigests), 'Missing successful BGM assembly, static check or module readback.');
}

function diagnose() {
  const prefix = 'build/hosted-gil';
  const workspaces = existsSync(join(prefix, 'full')) ? readdirSync(join(prefix, 'full')).filter(id => uuid.test(id)) : [];
  const files = dir => existsSync(dir) ? readdirSync(dir) : [];
  const full = workspaces.length === 1 ? files(join(prefix, 'full', workspaces[0])) : [];
  const audio = files(join(prefix, 'audio'));
  const lastFull = full.map(name => /^(\d+)-(\w+)\.json$/.exec(name)).filter(Boolean).sort((a, b) => Number(b[1]) - Number(a[1]))[0];
  console.error(`Native build failed. Full receipt present: ${full.includes('candidate.json')}. Last full step: ${lastFull?.[2] ?? 'none'}. BGM graph write attempted: ${audio.includes('write_graphs-result.json')}.`);
}

async function deliver() {
  const { SOURCE_SHA: sourceSha, BASE_SHA256: baseSha256, WORK_KEY: workKey, REQUEST_ID: requestId,
    MILIASTRA_MCP_ROOT: toolRoot, GIL_BUILD_SECONDS, GIL_RECEIVED_BYTES, SOURCE_REF: branch,
    RELEASE_VERSION: version } = process.env;
  cleanHead('.', sourceSha, 'Source');
  toolchain(toolRoot);
  const baseBytes = readFileSync(basePath());
  requireGate(hash(baseBytes) === baseSha256, 'Base GIL changed during the build.');
  const out = 'build/hosted-gil';
  const audio = json(join(out, 'audio/candidate.json'));
  requireGate(uuid.test(audio.buildId), 'Invalid audio build ID.');
  const fullRoot = join(out, 'full', audio.buildId);
  const fullReceipt = readFileSync(join(fullRoot, 'candidate.json'));
  const full = JSON.parse(fullReceipt);
  const { fileRecord } = await moduleAt('.', 'scripts/evidence-files.mjs');
  const mapPath = resolve(out, 'audio/candidate.gil');
  const finalGil = fileRecord(mapPath, out);
  const fullGil = fileRecord(join(fullRoot, basename(full.mapPath)), fullRoot);
  verifyReceipts({ full, audio, fullReceipt, fullGil, finalGil, sourceSha, baseSha256, workKey, version });
  const publishedBase = baseSha256 === legacyGilArchive.sha256;
  const baseProvenance = publishedBase ? { ...legacyGilArchive,
    rebuiltSections: verifyPublishedRebase(baseBytes, readFileSync(mapPath), await moduleAt(toolRoot, 'src/scene/wire.mjs')) }
    : { kind: 'protected-gil-url' };
  const { inspectFile } = await moduleAt(toolRoot, 'src/adapter.mjs');
  const { nativeBgmSignals } = await moduleAt('.', 'scripts/native-bgm-graph.mjs');
  const inspection = inspectFile(mapPath);
  const graphId = audio.compiled.written[0].graphId;
  requireGate(inspection.sha256 === finalGil.sha256 && inspection.graphs.some(graph => graph.id === graphId &&
    graph.name === '_GSTS_ABYSS_BGM' && graph.nodeCount > 0) &&
    Object.values(nativeBgmSignals).every(signal => inspection.signals.some(ref => ref.name === signal)),
  'Final GIL readback has no compiled BGM graph with the expected cue signals.');
  const artifact = 'build/gil-artifact';
  mkdirSync(artifact);
  const candidate = { path: 'candidate.gil', bytes: finalGil.bytes, sha256: finalGil.sha256 };
  copyFileSync(mapPath, join(artifact, candidate.path));
  requireGate(fileRecord(join(artifact, candidate.path)).sha256 === candidate.sha256, 'Artifact copy hash mismatch.');
  const receiptPath = join(artifact, 'candidate.json');
  const receipt = hostedGilReceipt('.', fullRoot, full, audio, candidate, branch);
  writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
  const { auditNativeCandidate } = await moduleAt('.', 'scripts/audit-native-candidate.mjs');
  const audit = await auditNativeCandidate({ source: sourceSha, candidate: join(artifact, candidate.path), receipt: receiptPath,
    output: join(out, 'audit'), bgm: true });
  requireGate(audit.ok && audit.candidate.sha256Before === candidate.sha256 && audit.candidate.sha256After === candidate.sha256,
    'Final GIL failed the independent native scripts, UI, templates or graph audit.');
  const qualityRun = Number(process.env.QUALITY_RUN);
  const archiveApproved = process.env.GIL_RELEASE_ARTIFACT === 'true';
  const sourceChecks = archiveApproved ? { qualityRun, licensesRun: Number(process.env.LICENSES_RUN) } : null;
  if (version) {
    const expected = { quality: qualityRun, qualityAttempt: Number(process.env.QUALITY_ATTEMPT),
      qualityCheckoutArtifact: Number(process.env.QUALITY_CHECKOUT_ARTIFACT), licenses: Number(process.env.LICENSES_RUN) };
    const current = await verifySource(sourceSha, api, candidateTarget(branch, sourceSha));
    requireGate(Object.keys(expected).every(key => expected[key] === current[key]),
      'Frozen Quality Full or Licenses changed during the GIL build. Start again with the current successful evidence.');
    Object.assign(sourceChecks, { qualityAttempt: current.qualityAttempt, qualityCheckoutArtifact: current.qualityCheckoutArtifact });
  }
  writeFileSync(join(artifact, 'manifest.json'), JSON.stringify({
    sourceCommit: sourceSha, sourceBranch: branch, version: receipt.release.version, buildId: receipt.buildId,
    payloadDigest: receipt.payloadDigest, candidate, requestId, baseSha256, baseProvenance, toolCommit, encoderSha256,
    controllerSha: process.env.GITHUB_SHA,
    sourceChecks,
    receipts: { nativeSha256: hash(fullReceipt), audioSha256: fileRecord(join(out, 'audio/candidate.json')).sha256 },
    nativeAudit: 'pass',
    archiveApproved,
    ...(archiveApproved ? { custody: 'gil-build-v1' } : {}),
    platformVersion: null,
    parameters: { workKey, profile, nativePageLifecycle: true, releaseCandidate: Boolean(version), liveWrite: false },
    buildSeconds: Number(GIL_BUILD_SECONDS), runnerReceivedBytesBeforeUpload: Number(GIL_RECEIVED_BYTES) }, null, 2) + '\n');
  writeFileSync(join(artifact, 'SHA256SUMS'), artifactSums(artifact));
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\nGIL: \`${finalGil.sha256}\` · ${finalGil.bytes} bytes · native build ${GIL_BUILD_SECONDS} s · runner received ${GIL_RECEIVED_BYTES} bytes before upload\n`);
}

function artifactSums(directory) {
  return artifactFiles.map(name => `${hash(readFileSync(join(directory, name)))}  ${name}\n`).join('');
}

export function verifyDownloadedArtifact(upload, download) {
  const entries = readdirSync(download);
  const expected = readFileSync(join(upload, 'SHA256SUMS'), 'utf8');
  requireGate(entries.length === artifactFiles.length + 1 && [...artifactFiles, 'SHA256SUMS'].every(name => entries.includes(name)) &&
    readFileSync(join(download, 'SHA256SUMS'), 'utf8') === expected && artifactSums(download) === expected,
  'Downloaded GIL artifact contents or SHA-256 differ from the audited upload.');
}

function readback() {
  verifyDownloadedArtifact('source/build/gil-artifact', 'source/build/gil-readback');
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, 'Downloaded the archived artifact on the runner and verified SHA-256 for the GIL, receipt and manifest.\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const phase = process.argv[2];
  try {
    await ({ preflight, base: downloadBase, toolchain, assets, diagnose, deliver, readback })[phase]();
  } catch (error) {
    console.error(error instanceof GateError ? error.message : `GIL candidate ${phase} failed. Raw tool output may contain private input data.`);
    process.exitCode = 1;
  }
}

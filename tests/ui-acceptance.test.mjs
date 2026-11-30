import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { artFeatureReceipt } from '../scripts/art-features.mjs';
import { payloadDigest, sourceInputs } from '../scripts/build-native-candidate.mjs';
import { fileRecord, sha256 } from '../scripts/evidence-files.mjs';
import { loadUiReferences, reusedReference } from '../scripts/check-ui-references.mjs';
import { approvedDesignDigest, criticalUiChecks, reviewUiAcceptance, uiCandidateTargetVersion, verifyUiCandidateInputs } from '../scripts/verify-ui-acceptance.mjs';

function hostedUiFixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'abyss-hosted-ui-'));
  t.after(() => rmSync(directory, {recursive: true, force: true}));
  const root = join(directory, 'source');
  const toolRoot = join(directory, 'mcp');
  mkdirSync(join(root, 'scripts'), {recursive: true});
  mkdirSync(join(toolRoot, 'src'), {recursive: true});
  const sourcePath = join(toolRoot, 'src/scene-save.mjs');
  const helperPath = join(root, 'scripts/native-client-check.mjs');
  const candidateFile = join(directory, 'candidate.gil');
  writeFileSync(join(root, 'package.json'), '{"version":"2.2.0"}');
  writeFileSync(sourcePath, 'encoder');
  writeFileSync(helperPath, 'helper');
  writeFileSync(candidateFile, 'downloaded candidate');
  const source = fileRecord(sourcePath);
  const helper = fileRecord(helperPath);
  const toolchainIdentity = {sourcePath, helperPath, sourceSha256: source.sha256, sourceBytes: source.bytes,
    helperSha256: helper.sha256, helperBytes: helper.bytes};
  const artFeatures = artFeatureReceipt({});
  const inputs = sourceInputs(root, {artFeatures: artFeatures.flags, toolchainIdentity});
  const encoderPayloadPaths = ['D:/actions/mcp/src/scene-save.mjs', 'D:/actions/source/scripts/native-client-check.mjs'];
  const [encoder, check] = inputs.slice(-2);
  const receipt = {
    receiptSchema: 'github-actions-gil-v1', candidate: {path: 'candidate.gil', sha256: fileRecord(candidateFile).sha256},
    buildId: 'fixture-build', release: {version: 'v2.2.0'}, artFeatures, encoderPayloadPaths,
    toolchainIdentity: {...toolchainIdentity, sourcePath: 'src/scene-save.mjs', helperPath: 'scripts/native-client-check.mjs'},
    payloadDigest: payloadDigest([...inputs.slice(0, -2), {...encoder, path: encoderPayloadPaths[0]},
      {...check, path: encoderPayloadPaths[1]}]),
  };
  return {directory, root, toolRoot, sourcePath, candidateFile, receipt, inputs};
}

test('UI acceptance verifies hosted candidate bytes using local encoder files and the original payload labels', t => {
  const {root, toolRoot, sourcePath, candidateFile, receipt, inputs} = hostedUiFixture(t);
  const originalToolRoot = process.env.MILIASTRA_MCP_ROOT;
  process.env.MILIASTRA_MCP_ROOT = toolRoot;
  t.after(() => {
    if (originalToolRoot === undefined) delete process.env.MILIASTRA_MCP_ROOT;
    else process.env.MILIASTRA_MCP_ROOT = originalToolRoot;
  });
  const verify = () => verifyUiCandidateInputs(receipt, candidateFile, {root});
  assert.notEqual(receipt.payloadDigest, payloadDigest(inputs));
  assert.doesNotThrow(verify);
  writeFileSync(sourcePath, 'changed encoder');
  assert.throws(verify, /Native UI encoder input changed: source/);
  writeFileSync(sourcePath, 'encoder');
  writeFileSync(candidateFile, 'different candidate');
  assert.throws(verify, /Candidate receipt\/payload is stale/);
});

function completeReview({candidateHash, buildId, runId, payloadDigest, baselineRevision}, imageHash) {
  return {
    schemaVersion: 1, buildId, runId, payloadDigest, baselineRevision,
    screens: Object.fromEntries(Object.entries(criticalUiChecks).map(([screen, fields]) => [screen, {
      status: 'pass', candidateHash, buildId, runId, baseline: 'actual.png', baselineHash: imageHash,
      captureSource: 'official-client', deviceClass: 'phone', inputMethod: 'touch', deviceModel: 'synthetic validator fixture only',
      screenshot: 'actual.png', screenshotHash: imageHash, reviewer: 'fixture only', reviewedAt: '2026-10-01T00:00:00Z',
      reviewScope: 'validator fixture, not real game acceptance', operations: ['fixture click'], unresolved: [],
      sharedScreenshotReason: 'synthetic shared fixture for validator only', checks: Object.fromEntries(fields.map(field => [field, true])),
    }])),
  };
}

test('UI CLI binds the same design and startup across working directories and rejects stale evidence', t => {
  const {directory, root, toolRoot, candidateFile, receipt} = hostedUiFixture(t);
  const manifest = join(directory, 'review.json');
  const startupFile = join(directory, 'startup-evidence.json');
  const runId = 'current-run';
  const runDir = join(directory, runId);
  const log = join(runDir, 'log.gia');
  const prints = [{clientScript: true, text: 'ABYSS_BUILD fixture-build'}, {clientScript: true, text: 'ABYSS_UI ready'}];
  mkdirSync(runDir);
  writeFileSync(log, JSON.stringify(prints));
  const design = join(root, 'docs/design');
  const referencePath = 'docs/evidence/menu.png';
  const index = join(design, 'ui-references.json');
  mkdirSync(design, {recursive: true});
  mkdirSync(join(root, 'docs/evidence'));
  const image = new URL('../docs/evidence/sts1-main-menu-20261121/runtime-menu-normal.png', import.meta.url);
  for (const file of [join(design, 'actual.png'), join(root, referencePath), join(runDir, 'actual.png')]) copyFileSync(image, file);
  const imageHash = sha256(readFileSync(image));
  const approved = {codePath: 'scripts/native-client-check.mjs', state: 'menu', targetVersion: 'v2.2.0',
    revision: 'first', status: 'APPROVED', backlogTask: 'TASK-118', supersedes: [], acceptanceScreen: 'menu',
    reference: {path: 'docs/design/actual.png', sha256: imageHash}, acceptanceImage: {path: referencePath, sha256: imageHash}};
  const writeIndex = () => writeFileSync(index, JSON.stringify({references: [approved]}, null, 2) + '\n');
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'commit.gpgsign=false', ...args], {cwd: root, encoding: 'utf8'}).trim();
  writeIndex();
  // Commit an LFS pointer but exercise the verifier with the hydrated bytes.
  const hydrated = readFileSync(image);
  writeFileSync(join(root, referencePath), 'version https://git-lfs.github.com/spec/v1\n' +
    `oid sha256:${imageHash}\nsize ${hydrated.length}\n`);
  git('init', '-q', '--object-format=sha1');
  git('add', '.');
  git('commit', '-qm', 'frozen source');
  copyFileSync(image, join(root, referencePath));
  receipt.sourceCommit = git('rev-parse', 'HEAD');
  writeFileSync(join(directory, 'candidate.json'), JSON.stringify(receipt));
  const review = completeReview({buildId: receipt.buildId, candidateHash: receipt.candidate.sha256, runId,
    payloadDigest: receipt.payloadDigest, baselineRevision: approvedDesignDigest(design, undefined, 'v2.2.0')}, imageHash);
  review.designSourceCommit = receipt.sourceCommit;
  review.screens.menu.baseline = referencePath;
  review.screens.character.checks.initialRelic = true;
  writeFileSync(manifest, JSON.stringify(review));
  writeFileSync(join(toolRoot, 'src/debug-log.mjs'), `
    import { createHash } from 'node:crypto';
    export const inspectDebugLog = bytes => ({
      prints: JSON.parse(bytes), nextOffset: null, sourceHash: createHash('sha256').update(bytes).digest('hex'),
    });
  `);
  const expected = {runId, runDir, mapPath: candidateFile, buildId: receipt.buildId,
    candidateHash: receipt.candidate.sha256, startedAt: 0};
  const statusSnapshot = {state: 'succeeded', runId, runDir,
    steps: [{step: 'log-subscribed', clientScripts: true}], log: {file: log, prints}};
  const cli = fileURLToPath(new URL('../scripts/verify-ui-acceptance.mjs', import.meta.url));
  const verify = (changes = {}, cwd = root, args = ['--source-root', root, manifest]) => {
    const context = {...expected, ...changes};
    writeFileSync(join(runDir, 'request.json'), JSON.stringify({runDir, mapPath: context.mapPath, clientScriptLog: true}));
    writeFileSync(startupFile, JSON.stringify({runId, buildId: receipt.buildId,
      candidateHash: receipt.candidate.sha256, expected: context, statusSnapshot}));
    return spawnSync(process.execPath, [cli, ...args, candidateFile],
      {cwd, encoding: 'utf8', env: {...process.env, MILIASTRA_MCP_ROOT: toolRoot}});
  };
  for (const cwd of [root, directory]) {
    const result = verify({}, cwd);
    assert.equal(result.status, 0, result.stderr);
  }
  // The root's default review may be recorded after the frozen design was committed.
  copyFileSync(manifest, join(design, 'ui-acceptance.json'));
  const defaults = verify({}, root, []);
  assert.equal(defaults.status, 0, defaults.stderr);
  const argumentDefault = verify({}, directory, ['--source-root', root]);
  assert.equal(argumentDefault.status, 0, argumentDefault.stderr);
  writeFileSync(manifest, '{}');
  assert.match(verify().stderr, /UI acceptance incomplete/, 'valid startup reaches screenshot acceptance');
  // A reviewer cannot introduce a new baseline under the frozen root, even with matching bytes.
  const untracked = structuredClone(review);
  untracked.screens.exit.baseline = 'untracked.png';
  copyFileSync(image, join(design, 'untracked.png'));
  writeFileSync(manifest, JSON.stringify(untracked));
  assert.match(verify().stderr, /frozen source checkout/);
  writeFileSync(manifest, JSON.stringify(review));
  const alias = join(directory, 'source-alias');
  symlinkSync(root, alias, 'junction');
  const throughAlias = verify({}, directory, ['--source-root', alias, manifest]);
  assert.equal(throughAlias.status, 0, throughAlias.stderr);
  const identity = {...expected, payloadDigest: receipt.payloadDigest, baselineRevision: review.baselineRevision,
    designSourceCommit: receipt.sourceCommit, targetVersion: approved.targetVersion};
  assert.deepEqual(reviewUiAcceptance(review, identity, {referenceRoot: alias, baselineRoot: join(alias, 'docs/design'),
    evidenceRoot: runDir, references: [approved]}), []);
  const anotherMap = join(directory, 'another.gil');
  writeFileSync(anotherMap, readFileSync(candidateFile));
  for (const changes of [{mapPath: anotherMap}, {candidateHash: 'f'.repeat(64)}, {buildId: 'other-build'}, {runId: 'other-run'}]) {
    assert.match(verify(changes).stderr, /Startup evidence belongs to another candidate\/build\/run/);
  }
  const frozenIndex = readFileSync(index, 'utf8');
  writeFileSync(index, frozenIndex.replaceAll('\n', '\r\n'));
  const windowsCheckout = verify({}, directory);
  assert.equal(windowsCheckout.status, 0, windowsCheckout.stderr);
  writeFileSync(index, frozenIndex);
  approved.revision = 'next';
  writeIndex();
  assert.match(verify().stderr, /frozen source checkout/);
  git('update-index', '--assume-unchanged', 'docs/design/ui-references.json');
  const hiddenDirty = structuredClone(review);
  hiddenDirty.baselineRevision = approvedDesignDigest(design, undefined, 'v2.2.0');
  writeFileSync(manifest, JSON.stringify(hiddenDirty));
  assert.match(verify({}, directory).stderr, /frozen source checkout/);
  git('update-index', '--no-assume-unchanged', 'docs/design/ui-references.json');
  writeFileSync(manifest, JSON.stringify(review));
  git('commit', '-qam', 'different approved design');
  assert.match(verify().stderr, /frozen source checkout/);
  receipt.sourceCommit = git('rev-parse', 'HEAD');
  writeFileSync(join(directory, 'candidate.json'), JSON.stringify(receipt));
  const stale = verify();
  assert.notEqual(stale.status, 0);
  assert.match(stale.stderr, /Review does not match the frozen design source commit/);
  assert.match(stale.stderr, /Approved design revision changed or is missing/);
});

test('UI proof accepts complete decoded fixture and rejects missing fields, changed images and invalid reviews',()=>{
  const dir=mkdtempSync(join(tmpdir(),'abyss-ui-proof-'));
  try {
    const image=join(dir,'actual.png');
    const result=spawnSync(process.env.ABYSS_PYTHON||'python',['-c','from PIL import Image; import sys; Image.new("RGB",(2,2)).save(sys.argv[1])',image],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    const hash='a'.repeat(64),imageHash=sha256(readFileSync(image));
    const expected={candidateHash:hash,buildId:'fixture',runId:'fixture-run',payloadDigest:'b'.repeat(64),baselineRevision:'c'.repeat(64)};
    const manifest=completeReview(expected,imageHash);
    const options={evidenceRoot:dir,baselineRoot:dir},check=m=>reviewUiAcceptance(m,expected,options);
    assert.deepEqual(check(manifest),[]);
    for (const field of ['baseline', 'screenshot']) {
      for (const absolute of [image, '/image.png', 'C:/captures/image.png', String.raw`\\server\share\image.png`]) {
        const bad = structuredClone(manifest);
        bad.screens.exit[field] = absolute;
        const errors = check(bad);
        assert(errors.some(error => error.includes(`/screens/exit/${field} must match pattern`)), absolute);
        assert(errors.some(error => error.includes(`exit: ${field} missing or invalid (relative path required)`)), absolute);
      }
    }
    const oldMenu=structuredClone(manifest);
    delete oldMenu.screens.menu.checks.title;
    delete oldMenu.screens.menu.checks.quit;
    oldMenu.screens.menu.checks.instructions=true;
    for(const field of ['title','quit'])assert(check(oldMenu).includes(`menu: ${field} not verified in game`));
    const selection = {targetVersion:'v2.0.0', status:'APPROVED', acceptanceScreen:'menu', reference:{sha256:imageHash}};
    assert.deepEqual(reviewUiAcceptance(manifest,expected,{...options,references:[selection]}),[]);
    const stale = {...selection, status:'SUPERSEDED'};
    assert(reviewUiAcceptance(manifest,expected,{...options,references:[stale]}).some(e=>e.includes('retired design reference')));
    const mismatched = {...selection, reference:{sha256:'f'.repeat(64)}};
    assert(reviewUiAcceptance(manifest,expected,{...options,references:[mismatched]}).some(e=>e.startsWith('menu:')&&e.includes('approved screen reference required')));
    for(const [field,value,match] of [['reviewedAt','bad date',/reviewed/],['reviewedAt','2026-02-31T00:00:00Z',/reviewed/],['reviewer','',/reviewed/],['screenshot','missing.png',/screenshot/],['screenshotHash','f'.repeat(64),/hash mismatch/],['runId','other',/another build/]]) {
      const bad=structuredClone(manifest);bad.screens.battle[field]=value;assert(check(bad).some(e=>match.test(e)),field);
    }
    for (const screen of ['character','potions','exit','battleHud','battleMobileAim']) {
      assert.ok(criticalUiChecks[screen]?.length, screen);
      const absent = structuredClone(manifest); delete absent.screens[screen];
      assert(check(absent).some(error => error.startsWith(`${screen}:`)), screen);
      for (const field of criticalUiChecks[screen]) {
        const incomplete = structuredClone(manifest); delete incomplete.screens[screen].checks[field];
        assert(check(incomplete).some(error => error.includes(`${screen}: ${field} not verified in game`)), `${screen}/${field}`);
      }
    }
    const missing=structuredClone(manifest);delete missing.screens.battle.checks.actorHpAndMaxHp;
    assert(check(missing).some(e=>e.includes('actorHpAndMaxHp')));
    for(const [field,value,match]of [['captureSource','simulator',/official client capture/],['deviceClass','pc',/actual phone/],['inputMethod','mouse',/actual phone/],['deviceModel','',/actual phone/]]){
      const bad=structuredClone(manifest);bad.screens.battleMobileAim[field]=value;
      assert(check(bad).some(e=>match.test(e)),field);
    }
    for(const field of ['gold','hpAndMaxHp']) {
      assert(criticalUiChecks.map.includes(field));
      const absent=structuredClone(manifest);delete absent.screens.map.checks[field];
      assert(check(absent).some(e=>e.includes(field)));
    }
    mkdirSync(join(dir,'directory.png'));writeFileSync(join(dir,'empty.png'),'');
    for(const screenshot of ['directory.png','empty.png']) {
      const invalid=structuredClone(manifest);invalid.screens.battle.screenshot=screenshot;
      assert(check(invalid).some(e=>e.includes('screenshot missing or invalid')));
    }
    const shared=structuredClone(manifest);delete shared.screens.battle.sharedScreenshotReason;
    assert(check(shared).some(e=>e.includes('shared screenshot')));
    writeFileSync(image,'fake png');
    for(const row of Object.values(manifest.screens))row.baselineHash=row.screenshotHash=sha256(readFileSync(image));
    assert(check(manifest).some(error=>error.includes('Image decode failed')));
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('published menu approval accepts its recorded reference image and rejects another real image', () => {
  const references = loadUiReferences();
  const image = 'docs/evidence/sts1-main-menu-20261121/original-sts1-reference.jpg';
  const imageHash = '07ba0a65572376c22c687436afba469993376184a58126578aca52ab00fcd39e';
  const expected = {
    buildId: 'fixture', runId: 'fixture-run', payloadDigest: 'b'.repeat(64),
    candidateHash: 'a'.repeat(64), baselineRevision: 'c'.repeat(64), targetVersion: 'v2.0.0',
  };
  const otherImage = 'docs/evidence/sts1-main-menu-20261121/runtime-menu-normal.png';
  const otherHash = sha256(readFileSync(otherImage));
  const manifest = {
    schemaVersion: 1, buildId: expected.buildId, runId: expected.runId, payloadDigest: expected.payloadDigest,
    baselineRevision: expected.baselineRevision,
    screens: {menu: {
      status: 'pass', candidateHash: expected.candidateHash, buildId: expected.buildId, runId: expected.runId,
      baseline: image, baselineHash: imageHash, screenshot: otherImage, screenshotHash: otherHash,
      captureSource: 'official-client', reviewer: 'validator fixture', reviewedAt: '2026-10-01T00:00:00Z',
      reviewScope: 'asset identity fixture only', operations: ['test start'], unresolved: [],
      checks: Object.fromEntries(criticalUiChecks.menu.map(field => [field, true])),
    }},
  };
  const errors = (targetVersion = expected.targetVersion, rows = references) =>
    reviewUiAcceptance(manifest, {...expected, targetVersion}, {references: rows}).filter(error => error.startsWith('menu:'));
  assert.deepEqual(errors(), []);
  assert.deepEqual(errors('v2.2.0'), []);
  const menu = references.find(row => row.acceptanceScreen === 'menu');
  const changedMenu = {...menu, targetVersion: 'v2.2.0', acceptanceScreen: undefined, acceptanceImage: undefined};
  assert(errors('v2.2.0', [...references, changedMenu]).includes('menu: current approved screen reference required'));
  manifest.screens.menu.baseline = otherImage;
  manifest.screens.menu.baselineHash = otherHash;
  assert(errors().some(error => error.includes('approved screen reference required')));
});

test('new links and hash references may not reuse a retired approval image', () => {
  const approved = loadUiReferences().find(row => row.acceptanceScreen === 'menu');
  const retired = {...approved, acceptanceScreen: undefined, status: 'SUPERSEDED'};
  const source = 'docs/design/UI_DESIGN.md';
  const image = approved.acceptanceImage;
  const pathMatch = reusedReference('[旧图](../evidence/sts1-main-menu-20261121/original-sts1-reference.jpg)', source, [retired]);
  const shaMatch = reusedReference(image.sha256, 'PR description', [retired]);
  assert.deepEqual(pathMatch?.reference, image);
  assert.deepEqual(shaMatch?.reference, image);
  assert.deepEqual(reusedReference(approved.reference.path, source, [retired])?.reference, approved.reference);
});

test('v2.2 uses its registered design and checks the approved selection contents', () => {
  const references = loadUiReferences();
  assert.notEqual(approvedDesignDigest(undefined, references, 'v2.2.0'), approvedDesignDigest(undefined, references, 'v2.0.0'));
  assert.throws(() => approvedDesignDigest(undefined, references, 'v2.3.0'), /No approved UI design for v2\.3\.0/);
  const checks = Object.fromEntries(criticalUiChecks.character.filter(field => field !== 'initialDeck').map(field => [field, true]));
  checks.initialRelic = true;
  const manifest = {screens: {character: {status: 'pass', checks}}};
  const getErrors = targetVersion => reviewUiAcceptance(manifest, {targetVersion}, {references});
  assert(getErrors('v2.0.0').includes('character: initialDeck not verified in game'));
  assert(!getErrors('v2.2.0').includes('character: initialDeck not verified in game'));
  delete checks.initialRelic;
  assert(getErrors('v2.2.0').includes('character: initialRelic not verified in game'));
  delete checks.confirm;
  assert(getErrors('v2.2.0').includes('character: confirm not verified in game'));
});

test('receipt cannot substitute a different engineering version for the verified package', () => {
  const root = mkdtempSync(join(tmpdir(), 'abyss-ui-version-'));
  try {
    writeFileSync(join(root, 'package.json'), JSON.stringify({version: '2.2.0'}));
    assert.equal(uiCandidateTargetVersion({release: {version: 'v2.2.0'}}, root), 'v2.2.0');
    assert.equal(uiCandidateTargetVersion({}, root), 'v2.2.0');
    assert.throws(() => uiCandidateTargetVersion({release: {version: 'v2.0.0'}}, root), /release version differs/);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});


test('approved baseline binds only active approvals for the candidate version', () => {
  const root = mkdtempSync(join(tmpdir(), 'abyss-current-ui-baseline-'));
  try {
    const design = join(root,'docs','design');
    for (const name of ['prototype', 'screens', 'ui-canvas']) mkdirSync(join(design,name),{recursive:true});
    const codePath = 'scripts/menu-layout.mjs', state = 'menuPanel';
    mkdirSync(join(root,'scripts')); writeFileSync(join(root,codePath),'export {};');
    const create = (revision,status,path,text) => {
      writeFileSync(join(root,path),text);
      return {codePath,state,targetVersion:'v2.0.0',revision,status,backlogTask:'TASK-103',
        reference:{path,sha256:sha256(text)},supersedes:[]};
    };
    const path = 'docs/design/approved.png', archive = 'docs/design/ui-canvas/PatchNotes.dc.html';
    const active = create('current','APPROVED',path,'approved menu');
    const old = create('historical','SUPERSEDED',archive,'retired canvas');
    function writeIndex(references) {
      writeFileSync(join(design,'ui-references.json'),JSON.stringify({references}));
    }
    writeIndex([active,old]);
    const before = approvedDesignDigest(design);
    writeFileSync(join(design,'prototype','menu.html'),'old HTML');
    writeFileSync(join(design,'screens','menu.png'),'old image');
    writeIndex([active,create('historical','SUPERSEDED',archive,'retired update')]);
    assert.equal(approvedDesignDigest(design),before);
    writeFileSync(join(root,path),'changed');
    assert.throws(()=>approvedDesignDigest(design),/SHA-256 mismatch/);
    writeIndex([create('next','APPROVED',path,'changed'),old]);
    writeFileSync(join(root,archive),'retired canvas');
    assert.notEqual(approvedDesignDigest(design),before);
    for (const checks of Object.values(criticalUiChecks)) {
      for (const check of ['native1280x720','pcSafeArea','mobileSafeArea','fontAndLayers','input','capacityAndPerformance']) assert.ok(checks.includes(check));
    }
  } finally { rmSync(root,{recursive:true,force:true}); }
});

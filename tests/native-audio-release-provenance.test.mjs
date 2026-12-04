import {portraitInventory,portraitRuntimeInputs as portraitSourceInputs} from '../scripts/official-portraits.mjs';
import {artFeatureReceipt,artBuildOptionsFromReceipt} from '../scripts/art-features.mjs';
import {officialAssetsProfile,refinedReleaseOfficialAssetsProfile,refinedReleaseOfficialAssetFlags} from '../scripts/official-assets-profile.mjs';
import {uiProfileReceipt} from '../scripts/ui-profile.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { buildNativeAudioGame, defaultNativeCardArt, nativeAudioBuildArgs } from '../scripts/build-native-audio-game.mjs';
import { sourceInputs, payloadDigest, nativeCandidateBuildArgs, buildNativeCandidate, buildNativeCandidateFromToolchain } from '../scripts/build-native-candidate.mjs';
import {monsterActorInventory,monsterActorTemplate,monsterActorTiers} from '../scripts/monster-art.mjs';
import { fileRecord } from '../scripts/evidence-files.mjs';
import {deckBrowserParts} from '../scripts/deck-ui-layout.mjs';
import { gitSourceIdentity } from '../scripts/release-notes.mjs';
import { buildUI } from '../scripts/build-ui.mjs';
import {prepareRefinedReleaseMonsterArt,refinedReleaseMonsterRegistry} from '../scripts/refined-release-monsters.mjs';

const qualityTemplateIndices = {
  AbyssCardQualityhistoryBack: 1470123480, AbyssCardQualityhistoryChrome: 1470123481, AbyssCardQualityhistoryRim: 1470123482,
  AbyssCardQualityABack: 1470123483, AbyssCardQualityAChrome: 1470123484, AbyssCardQualityARim: 1470123485,
  AbyssCardQualityBBack: 1470123486, AbyssCardQualityBChrome: 1470123487, AbyssCardQualityBRim: 1470123488,
  AbyssCardQualityCBack: 1470123489, AbyssCardQualityCChrome: 1470123490, AbyssCardQualityCRim: 1470123491,
};

function fixture(t, mutate = () => {}, {refined=false, mutateFull=()=>{}}={}) {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'abyss-audio-release-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'data')); writeFileSync(join(root, 'data/input.json'), '{}');
  const registryPath=join(root,refinedReleaseMonsterRegistry);
  if(refined){
    mkdirSync(join(root,'data/release'));
    writeFileSync(registryPath,readFileSync(new URL('../'+refinedReleaseMonsterRegistry,import.meta.url)));
  }
  writeFileSync(join(root, '.gitignore'), 'build/\n'); writeFileSync(join(root, 'base.gil'), 'original base');
  for (const args of [['init', '-q'], ['add', '.'], ['-c', 'user.name=Release Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture']]) {
    const git = spawnSync('git', args, { cwd: root, encoding: 'utf8' }); assert.equal(git.status, 0, git.stderr);
  }
  let full, observed, audioCalls = 0;
  const buildFull = async options => {
    observed = options;
    const directory = join(options.output, '7cf6f22e-2f12-44bb-9f01-aad514071a5f');
    mkdirSync(directory, { recursive: true });
    const mapPath = join(directory, 'candidate.gil'), receiptPath = join(directory, 'candidate.json');
    writeFileSync(mapPath, 'complete game');
    const monster=options.refinedReleaseMonsterArt?prepareRefinedReleaseMonsterArt(JSON.parse(readFileSync(registryPath,'utf8'))):null;
    const monsterReceipt=monster?{enabled:true,assetCount:Object.keys(monster.assets).length,bindingCount:Object.keys(monster.bindings).length,
      capacity:monster.poolCapacity,allocation:monster.surfaceAllocation,inputs:[{...fileRecord(registryPath,root),path:refinedReleaseMonsterRegistry}]}:null;
    const actors=monster?monsterActorTiers(monster):null;
    const tiers=actors?Object.fromEntries(actors.templates.slice(1).map((t,i)=>[t.name,{...monsterActorInventory(t),templateIndex:1470123462+i}])):null;
    const templateIndexByDefinition=actors?Object.fromEntries(Object.entries(actors.templateByDefinition).map(([id,name])=>[id,tiers[name].templateIndex])):null;
    const portraitFlags = options.officialAssets ? { ...options.artFeatures, cards: false } : options.artFeatures;
    full = { mapPath, receiptPath, artFeatures:artFeatureReceipt(options.artFeatures), buildId: '7cf6f22e-2f12-44bb-9f01-aad514071a5f', candidate: fileRecord(mapPath), ...gitSourceIdentity(root),
      payloadDigest: payloadDigest(sourceInputs(root,{artFeatures:options.artFeatures,nativeCardArt:options.nativeCardArt,readyCardArt:options.readyCardArt,officialAssets:options.officialAssets,refinedReleaseMonsterArt:options.refinedReleaseMonsterArt})),
      ...(options.officialAssets?{officialAssetsProfile:monster?refinedReleaseOfficialAssetsProfile:officialAssetsProfile,uiProfile:uiProfileReceipt(options.nativePageLifecycle)}:{}),
      ...(monster?{refinedReleaseMonsterArt:true,nativeMonsterArt:monsterReceipt}:{}),
      ...(options.qualityMaterials ? {cardQuality: {templateIndices: {...qualityTemplateIndices}}} : {}),
      deckBrowser:{templateIndex:1470123470,maxFaces:10,parts:deckBrowserParts.map((part,i)=>({...part,templateIndex:1470123471+i}))},
      monsterActors:{...monsterActorInventory(monsterActorTemplate(null)),templateIndex:1470123460,containerTemplateIndex:1470123458,powerTemplateIndex:1470123461,...(actors?{tiers,templateIndexByDefinition}:{})},
      ...(options.artFeatures.menuBackground?{officialBackground: {templateIndex:1470123456,peakDynamicControls:13201,inputs:[{sha256:'c'.repeat(64)}]}}:{}),
      ...(portraitFlags.selectionAvatar||portraitFlags.battlePortrait||portraitFlags.cards||portraitFlags.menuBackground?{officialPortraits: {...portraitInventory(portraitFlags,{officialAssets:options.officialAssets}),imageTemplateIndex:1470123457,containerTemplateIndex:1470123458,
        ...(options.officialAssets?{selectionHalfImageTemplateIndex:1470123459}:{}),inputs:portraitSourceInputs(portraitFlags).map(path=>({path,sha256:'d'.repeat(64),bytes:1}))}}:{}),
      ...(options.artFeatures.cards?{readyCardArt: options.officialAssets
        ? {enabled:true,renderProfile:'transparent-icons-120x82-v1',canvas:[120,82],transparentForeground:true,assetCount:75,
            imageTemplateIndex:1470123457,containerTemplateIndex:1470123458,halfImageTemplateIndex:1470123459,
            inputs:[{path:'art/cards/traveler-geo-transparent/native-icons-120x82.json',sha256:'e'.repeat(64),bytes:1}]}
        : {enabled:true,assetCount:75,imageTemplateIndex:1470123457,containerTemplateIndex:1470123458}}:{}),
      release: { version: 'v0.1.1', workKey: options.workKey,
        ...(options.releaseCandidate ? { notesSha256: 'b'.repeat(64) } : {}) } };
    const savedReceipt = mutateFull(full) ?? full;
    writeFileSync(receiptPath, JSON.stringify(savedReceipt)); return full;
  };
  const run = (script, [baseMap, directory, sourceReceipt]) => {
    audioCalls++;
    assert.equal(script, 'scripts/build-native-bgm-candidate.mjs');
    assert.equal(baseMap, full.mapPath, 'must consume exact returned UUID candidate, not shared stale path');
    assert.equal(sourceReceipt, full.receiptPath, 'BGM stage must preserve this exact packaged build and startup marker');
    assert.equal(existsSync(join(observed.output, 'candidate.json')), false);
    mkdirSync(directory, { recursive: true }); const mapPath = join(directory, 'audio.gil');
    writeFileSync(mapPath, 'complete game plus music');
    const audio = { mapPath, artFeatures:full.artFeatures, sha256: fileRecord(mapPath).sha256, baseMap,
      candidate: fileRecord(mapPath), buildId: full.buildId,
      ...(full.officialAssetsProfile?{officialAssetsProfile:full.officialAssetsProfile,uiProfile:full.uiProfile}:{}),
      ...(full.refinedReleaseMonsterArt?{refinedReleaseMonsterArt:true,nativeMonsterArt:full.nativeMonsterArt}:{}),
      baseSha256: full.candidate.sha256, baseAfter: full.candidate.sha256,
      liveWriteEnabled: false, officialImport: 'NOT_TESTED', playtest: 'NOT_TESTED', listening: 'NOT_TESTED' };
    mutate({ audio, full, root, mapPath });
    writeFileSync(join(directory, 'candidate.json'), JSON.stringify(audio));
  };
  return { root, run: options => buildNativeAudioGame({ root, baseMap: 'base.gil', buildFull, run, ...options }), get full() { return full; }, get observed() { return observed; }, get audioCalls() { return audioCalls; } };
}

test('actual audio entrypoint follows UUID full receipt and binds FINAL audio hash/version/source/notes', async t => {
  const f = fixture(t), result = await f.run({ output: 'build/native-audio-game', releaseCandidate: true, workKey: 'alpha-test',artFeatures:{cards:true,menuBackground:true,selectionAvatar:true,battlePortrait:true} });
  assert.equal(f.observed.releaseCandidate, true); assert.equal(f.observed.workKey, 'alpha-test');
  assert.equal(result.receiptPath, join(f.root, 'build/native-audio-game/audio/candidate.json'));
  assert.equal(result.sha256, fileRecord(result.mapPath).sha256);
  assert.notEqual(result.sha256, f.full.candidate.sha256, 'publication copies the final audio artifact hash');
  assert.deepEqual(result.candidate, fileRecord(result.mapPath)); assert.equal(result.buildId, f.full.buildId);
  assert.deepEqual(result.release, { version: 'v0.1.1', workKey: 'alpha-test', notesSha256: 'b'.repeat(64) });
  assert.equal(result.sourceCommit, gitSourceIdentity(f.root).sourceCommit); assert.equal(result.sourceDirty, false);
  assert.deepEqual(result.sourceReceipt, fileRecord(f.full.receiptPath));
  assert.deepEqual(result.deckBrowser,f.full.deckBrowser,'final audio receipt retains candidate-local deck browser bindings');
  assert.deepEqual(JSON.parse(readFileSync(result.receiptPath)).deckBrowser,f.full.deckBrowser);
  assert.deepEqual(result.officialBackground,f.full.officialBackground,'final audio candidate retains exact runtime binding/provenance');
  assert.deepEqual(result.officialPortraits,f.full.officialPortraits,'final audio candidate retains exact portrait binding/provenance');
  assert.deepEqual(result.artFeatures,f.full.artFeatures);
  assert.deepEqual(result.monsterActors,f.full.monsterActors,'audio receipt must retain full candidate actor/group/power binding and inventory');
  assert.deepEqual(JSON.parse(readFileSync(result.receiptPath)).monsterActors,f.full.monsterActors);
  assert.deepEqual(result.readyCardArt,f.full.readyCardArt,'final audio candidate retains all75 artwork binding/provenance');
  assert.equal(JSON.parse(readFileSync(result.receiptPath)).sha256, result.sha256);
  assert.equal(result.liveWriteEnabled, false); assert.equal(result.officialImport, 'NOT_TESTED');
});
test('ordinary audio packaging does not opt into frozen notes or assert publication', async t => {
  const f = fixture(t), result = await f.run();
  assert.equal(f.observed.releaseCandidate, false);
  assert.equal('notesSha256' in result.release, false);
  assert.equal('publishedAt' in result, false); assert.equal('workId' in result, false);
  assert.equal(f.observed.nativeCardArt, undefined,'ordinary audio build must not implicitly select static card art');
  assert.notEqual(f.observed.readyCardArt,false);
});
test('repeated default builds preserve the first candidate and publish a fresh receipt', async t => {
  const f = fixture(t);
  const first = await f.run();
  const firstReceipt = readFileSync(first.receiptPath);
  const second = await f.run();
  assert.notEqual(second.receiptPath, first.receiptPath);
  assert.notEqual(second.mapPath, first.mapPath);
  assert.deepEqual(readFileSync(first.receiptPath), firstReceipt);
  assert.deepEqual(fileRecord(first.mapPath), first.candidate);
});
test('an occupied explicit audio output is rejected before another full build', async t => {
  const f = fixture(t), output = 'build/release';
  const first = await f.run({ output });
  const firstReceipt = readFileSync(first.receiptPath);
  assert.equal(first.receiptPath, join(f.root, output, 'audio/candidate.json'));
  const priorOptions = f.observed;
  await assert.rejects(f.run({ output }), /Audio output already exists/);
  assert.equal(f.observed, priorOptions);
  assert.deepEqual(readFileSync(first.receiptPath), firstReceipt);
  assert.deepEqual(fileRecord(first.mapPath), first.candidate);
});
test('normal build CLI enables formal v3 cards and quality materials by default and preserves independent art, opt-outs, legacy parsing and release options', async t => {
  const ordinary = nativeAudioBuildArgs(['base.gil']);
  assert.deepEqual(ordinary.paths, ['base.gil']);
  assert.equal(ordinary.options.nativeCardArt,undefined);
  assert.notEqual(ordinary.options.readyCardArt,false);
  assert.deepEqual(ordinary.options.artFeatures,{...refinedReleaseOfficialAssetFlags,cards:true});
  assert.equal(ordinary.options.refinedReleaseMonsterArt,true);
  assert.equal(ordinary.options.officialAssets,true);
  assert.equal(ordinary.options.nativePageLifecycle,true);
  assert.equal(ordinary.options.qualityMaterials,true);
  const legacyUi=nativeAudioBuildArgs(['base.gil','--art-version=legacy']);
  assert.equal(legacyUi.options.officialAssets,undefined);
  assert.equal(legacyUi.options.qualityMaterials,undefined);
  assert.equal(legacyUi.options.artFeatures.menuBackground,true);
  assert.throws(()=>nativeAudioBuildArgs(['base.gil','--art-version=legacy','--official-assets']),/Conflicting UI profile/);
  const disabled = nativeAudioBuildArgs(['base.gil', '--art-version=legacy', '--native-card-art-count=0']);
  assert.deepEqual(disabled.options.nativeCardArt, { count: 0 });
  assert.equal(disabled.options.readyCardArt,false);
  const f = fixture(t,undefined,{refined:true}); await f.run(disabled.options);
  assert.deepEqual(f.observed.nativeCardArt, { count: 0 });
  assert.equal(f.observed.readyCardArt,false);
  const noReady=nativeAudioBuildArgs(['base.gil','--no-ready-card-art']);
  assert.equal(noReady.options.readyCardArt,false);
  assert.equal(noReady.options.artFeatures.cards,false);
  assert.equal(noReady.options.officialAssets,true);
  await f.run(noReady.options);assert.equal(f.observed.readyCardArt,false);
  for(const count of [1,5,10]) {
    const chosen=nativeAudioBuildArgs(['base.gil',`--native-card-art-registry=${defaultNativeCardArt.registry}`,`--native-card-art-count=${count}`]);
    assert.deepEqual(chosen.options.nativeCardArt,{registry:defaultNativeCardArt.registry,hosts:Array.from({length:count},(_,i)=>`battlePanel/card${i+1}`)});
  }
  const custom = nativeAudioBuildArgs(['base.gil', 'out', '--release-candidate', '--work-key=alpha-test',
    '--native-card-art-registry=custom.json', '--native-card-art-host=battlePanel/card2']);
  assert.deepEqual(custom.paths, ['base.gil', 'out']);
  assert.equal(custom.options.releaseCandidate, true);
  assert.deepEqual(custom.options.nativeCardArt, { registry: 'custom.json', hosts: ['battlePanel/card2'] });
  await assert.rejects(f.run({ nativeCardArt: custom.options.nativeCardArt }),/ENOENT/,'forwarding cannot make a nonexistent custom registry packageable');
  assert.deepEqual(f.observed.nativeCardArt, custom.options.nativeCardArt);
  for (const args of [['--native-card-art-count=10'], ['--native-card-art-registry='], ['--native-card-art-unknown=1']])
    assert.throws(() => nativeAudioBuildArgs(['base.gil', ...args]), /native art|Native art|registry/);
});
test('default release CLI keeps the approved layout in the final audio receipt', async t => {
  const f = fixture(t,undefined,{refined:true});
  for(const flag of ['--art-cards=false','--no-ready-card-art','--native-card-art-count=0','--art-menu-background=false','--art-battle-portrait=true']){
    const {options}=nativeAudioBuildArgs(['base.gil','--release-candidate',flag]);
    assert.equal(options.officialAssets,true,flag);
    assert.equal(options.nativePageLifecycle,true,flag);
    assert.equal(options.refinedReleaseMonsterArt,true,flag);
    assert.equal(options.nativeCardArt,undefined,flag);
  }
  const {options} = nativeAudioBuildArgs(['base.gil', '--release-candidate', '--work-key=release-test', '--no-ready-card-art']);
  const result = await f.run(options);
  assert.equal(f.observed.officialAssets, true);
  assert.equal(f.observed.nativePageLifecycle, true);
  assert.equal(result.officialAssetsProfile,refinedReleaseOfficialAssetsProfile);
  assert.equal(result.refinedReleaseMonsterArt,true);
  assert.deepEqual(result.nativeMonsterArt,f.full.nativeMonsterArt);
  assert.equal(result.nativeMonsterArt.assetCount,42);
  assert.equal(result.nativeMonsterArt.bindingCount,42);
  assert.equal(result.nativeMonsterArt.capacity,115);
  assert.deepEqual(result.monsterActors,f.full.monsterActors);
  assert.equal(Object.keys(result.monsterActors.templateIndexByDefinition).length,42);
  assert.deepEqual(Object.keys(result.monsterActors.tiers),['AbyssMonsterActor41','AbyssMonsterActor96','AbyssMonsterActor115']);
  assert.deepEqual(result.nativeMonsterArt.inputs,
    [{...fileRecord(join(f.root,refinedReleaseMonsterRegistry),f.root),path:refinedReleaseMonsterRegistry}]);
  assert.deepEqual(result.sourceReceipt,fileRecord(f.full.receiptPath));
  assert.deepEqual(result.uiProfile, uiProfileReceipt(true));
  assert.deepEqual(result.release, {version:'v0.1.1',workKey:'release-test',notesSha256:'b'.repeat(64)});
  assert.equal(result.sourceDirty, false);
  assert.equal(result.candidate.sha256, fileRecord(result.mapPath).sha256);
});
test('refined receipt validates exact registry bytes and fails closed before deferred snapshot reads',async t=>{
  const f=fixture(t,undefined,{refined:true});
  const {options}=nativeAudioBuildArgs(['base.gil','--release-candidate']);
  const receipt=await f.run(options);
  assert.equal(artBuildOptionsFromReceipt(receipt).refinedReleaseMonsterArt,true);
  for(const patch of [
    {capacity:600},{assetCount:41},{bindingCount:41},
    {inputs:[{...receipt.nativeMonsterArt.inputs[0],path:'data/presentation/native-monster-art.json'}]},
  ]){
    const altered={...receipt,nativeMonsterArt:{...receipt.nativeMonsterArt,...patch}};
    assert.throws(()=>artBuildOptionsFromReceipt(altered,{deferExperimentalInventory:true}),/invalid inventory/);
  }
  for(const patch of [{bytes:receipt.nativeMonsterArt.inputs[0].bytes+1},{sha256:'0'.repeat(64)}]){
    const altered={...receipt,nativeMonsterArt:{...receipt.nativeMonsterArt,inputs:[{...receipt.nativeMonsterArt.inputs[0],...patch}]}};
    assert.equal(artBuildOptionsFromReceipt(altered,{deferExperimentalInventory:true}).refinedReleaseMonsterArt,true);
    assert.throws(()=>artBuildOptionsFromReceipt(altered),/input differs from receipt/);
  }
  const wrongPeak={...receipt,nativeMonsterArt:{...receipt.nativeMonsterArt,capacity:114}};
  assert.throws(()=>artBuildOptionsFromReceipt(wrongPeak),/inventory differs from receipt/);
});
test('audio packaging cannot publish refined provenance if its exact child inventory changed',async t=>{
  const f=fixture(t,({audio})=>{audio.nativeMonsterArt={...audio.nativeMonsterArt,capacity:114};},{refined:true});
  const {options}=nativeAudioBuildArgs(['base.gil','--release-candidate']);
  await assert.rejects(f.run(options),/Audio refined monster artwork differs/);
});

for (const [name, mutate] of [
  ['wrong full artifact', ({ audio }) => { audio.baseSha256 = '0'.repeat(64); }],
  ['changed full artifact', ({ audio }) => { audio.baseAfter = '0'.repeat(64); }],
  ['wrong final hash', ({ audio }) => { audio.sha256 = '0'.repeat(64); }],
  ['pre-audio acceptance hash', ({ audio, full }) => { audio.candidate = full.candidate; }],
  ['missing startup build marker', ({ audio }) => { delete audio.buildId; }],
  ['changed art feature config', ({audio})=>{audio.artFeatures={...audio.artFeatures,configSha256:'0'.repeat(64)};}],
  ['changed source input', ({ root }) => { writeFileSync(join(root, 'data/input.json'), '{"changed":true}'); }],
  ['new untracked source identity', ({ root }) => { writeFileSync(join(root, 'untracked.txt'), 'dirty'); }],
]) test(`audio candidate cannot inherit trusted release provenance with ${name}`, async t => {
  const f = fixture(t, mutate);
  await assert.rejects(f.run({ output: 'build/native-audio-game', releaseCandidate: true }), /artifact|Source changed|provenance changed|art feature configuration/);
  const receipt = JSON.parse(readFileSync(join(f.root, 'build/native-audio-game/audio/candidate.json')));
  assert.equal('sourceReceipt' in receipt, false, 'failed packaging must not claim full-source provenance');
});

test('formal card quality enables by default (with explicit opt-out) and survives the audio receipt', async t => {
  const args=['base.gil','--refined-release-monsters'];
  for(const parse of [nativeAudioBuildArgs,nativeCandidateBuildArgs]){
    assert.equal(parse(args).options.qualityMaterials,true);
    assert.equal(parse([...args,'--no-quality-materials']).options.qualityMaterials,undefined);
    assert.equal(parse([...args,'--quality-materials']).options.qualityMaterials,true);
    const releaseParsed=parse([...args,'--quality-materials','--release-candidate']);
    assert.equal(releaseParsed.options.qualityMaterials,true);
    assert.equal(releaseParsed.options.releaseCandidate,true);
    assert.throws(()=>parse([...args,'--quality-materials','--release-candidate','--feature=native-page-lifecycle=false']),
      /require official assets, native page lifecycle and refined release monster art/);
  }
  const baseline=fixture(t,undefined,{refined:true});
  const ordinary=await baseline.run(nativeAudioBuildArgs([...args,'--no-quality-materials']).options);
  assert.equal(baseline.observed.qualityMaterials,undefined);
  assert.equal(ordinary.cardQuality,undefined);
  assert.equal(baseline.audioCalls, 1);

  const enabled=fixture(t,undefined,{refined:true});
  const result=await enabled.run(nativeAudioBuildArgs(args).options);
  assert.equal(enabled.observed.qualityMaterials,true);
  assert.equal(enabled.audioCalls, 1);
  assert.deepEqual(JSON.parse(readFileSync(result.receiptPath)).cardQuality,enabled.full.cardQuality);
  assert.deepEqual(result.sourceReceipt,fileRecord(enabled.full.receiptPath));
  assert.equal(result.candidate.sha256,fileRecord(result.mapPath).sha256);
  assert.notEqual(result.candidate.sha256,enabled.full.candidate.sha256);
});

for (const [name, mutateFull] of [
  ['missing receipt', full => { delete full.cardQuality; }],
  ['missing indices', full => { delete full.cardQuality.templateIndices; }],
  ['negative index', full => { full.cardQuality.templateIndices.AbyssCardQualityAChrome = -1; }],
  ['fractional index', full => { full.cardQuality.templateIndices.AbyssCardQualityBRim = 1.5; }],
  ['duplicate indices', full => {
    const indices = full.cardQuality.templateIndices;
    indices.AbyssCardQualityBBack = indices.AbyssCardQualityABack;
  }],
  ['missing tier C material', full => { delete full.cardQuality.templateIndices.AbyssCardQualityCChrome; }],
  ['saved receipt differs', full => ({...full, cardQuality: {templateIndices: {}}})],
]) {
  test(`malformed card quality stops audio before packaging: ${name}`, async t => {
    const f = fixture(t, undefined, {refined:true, mutateFull});
    const {options} = nativeAudioBuildArgs(['base.gil', '--refined-release-monsters', '--quality-materials']);
    await assert.rejects(f.run(options), /card quality/);
    assert.equal(f.audioCalls, 0);
  });
}

test('direct full candidate APIs require quality dependencies and admit release builds when complete', async t => {
  const {root} = fixture(t);
  const input = {root, baseMap: 'missing.gil'};
  for (const build of [buildNativeCandidate, buildNativeCandidateFromToolchain]) {
    await assert.rejects(build({...input, releaseCandidate: true, qualityMaterials: true}),
      /require official assets, native page lifecycle and refined release monster art/);
  }
  const {options} = nativeCandidateBuildArgs(['base.gil', '--refined-release-monsters', '--quality-materials']);
  await assert.rejects(buildNativeCandidate({...input, ...options}), {code: 'ENOENT'});
  const releaseQuality = nativeCandidateBuildArgs(['base.gil', '--refined-release-monsters', '--quality-materials', '--release-candidate']).options;
  await assert.rejects(buildNativeCandidate({...input, ...releaseQuality}), {code: 'ENOENT'});
  await assert.rejects(buildNativeCandidate({...input, releaseCandidate: true}), {code: 'ENOENT'});
});

test('audio CLI preserves an explicit lifecycle off and rejects quality with that profile', () => {
  const args = ['base.gil', '--refined-release-monsters', '--feature=native-page-lifecycle=false'];
  for (const parse of [nativeCandidateBuildArgs, nativeAudioBuildArgs]) {
    assert.equal(parse(args).options.nativePageLifecycle, false);
    assert.throws(() => parse([...args, '--quality-materials']), /require official assets, native page lifecycle/);
  }
});

test('direct quality APIs enforce profile dependencies before build work and package page material modules when enabled', async t => {
  const {root} = fixture(t);
  const output = join(root, 'no-output');
  const quality = {qualityMaterials:true, officialAssets:true, nativePageLifecycle:true, refinedReleaseMonsterArt:true};
  assert.throws(() => buildUI(output, undefined, {...quality, nativePageLifecycle:false}), /require official assets, native page lifecycle/);
  assert.throws(() => buildUI(output, undefined, {...quality, releaseCandidate:true, refinedReleaseMonsterArt:false}),
    /require official assets, native page lifecycle/);
  for (const build of [buildNativeCandidate, buildNativeCandidateFromToolchain, buildNativeAudioGame]) {
    const input = {...quality, root, baseMap:'missing.gil', output};
    await assert.rejects(build({...input, nativePageLifecycle:false}), /require official assets, native page lifecycle/);
    await assert.rejects(build({...input, qualityMaterials:'false'}), /explicit boolean/);
  }
  assert.equal(existsSync(output), false);

  const {candidateScriptFiles, qualityPageMaterialModules, stagedPageMaterialModules} = await import('../scripts/native-candidate-scripts.mjs');
  const {checkArchitecture} = await import('../scripts/check-architecture.mjs');
  const architecture = checkArchitecture();
  const reachable = new Set();
  const visit = name => {
    if (reachable.has(name)) return;
    reachable.add(name);
    for (const edge of architecture.edges) if (edge.from === name) visit(edge.to);
  };
  visit('abyss_ui');
  const offNames = new Set(candidateScriptFiles('src/lua', 'build/lua', [], {releaseCandidate:true, qualityMaterials:false}).map(r => r.name));
  for (const mod of stagedPageMaterialModules) assert.equal(offNames.has(mod), false, 'quality off excludes ' + mod);
  const onNames = new Set(candidateScriptFiles('src/lua', 'build/lua', [], {releaseCandidate:true, qualityMaterials:true}).map(r => r.name));
  for (const mod of qualityPageMaterialModules) assert.equal(onNames.has(mod), true, 'quality on includes wired ' + mod);
  assert.equal(onNames.has('abyss_save_store'), false, 'releaseCandidate still excludes development save modules');
  for (const [label, set] of [['qualityMaterials=false', offNames], ['qualityMaterials=true', onNames]]) {
    const unreferenced = [...set].filter(name => !reachable.has(name));
    assert.deepEqual(unreferenced, [], `${label} must have zero unreferenced modules`);
  }
});

test('ordinary audio rejects extra card quality before invoking BGM', async t => {
  const cardQuality = {templateIndices:qualityTemplateIndices};
  for (const mutateFull of [
    full => { full.cardQuality = cardQuality; },
    full => ({...full, cardQuality}),
  ]) {
    const f = fixture(t, undefined, {mutateFull});
    await assert.rejects(f.run(), /unrequested card quality materials/);
    assert.equal(f.audioCalls, 0);
  }
});

test('ordinary audio retains actor bindings even when monster artwork is disabled', async t => {
  const f=fixture(t,({audio})=>{audio.monsterActors={templateIndex:1,containerTemplateIndex:2,powerTemplateIndex:3};});
  const result=await f.run();
  assert.equal(result.artFeatures.flags.monsters,false);
  assert.deepEqual(result.monsterActors,f.full.monsterActors,'full candidate, not an audio-stage claim, owns template indices');
  assert.deepEqual(result.sourceReceipt,fileRecord(f.full.receiptPath));
  assert.notEqual(result.candidate.sha256,f.full.candidate.sha256,'receipt remains bound to final audio bytes');
});

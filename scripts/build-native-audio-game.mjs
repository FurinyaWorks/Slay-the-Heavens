import {candidateAssetsArgs,matchesOfficialAssetFlags,officialAssetFlagsFor,validateOfficialAssets,officialAssetsFromReceipt,refinedReleaseMonsterArtFromReceipt} from './official-assets-profile.mjs';
import {uiProfileArgs,uiProfileFlagsFromReceipt,validateUiProfileOptions} from './ui-profile.mjs';
import {resolveArtFeatures,artFeatureArgs,withCandidateArtDefaults,verifyArtFeatureReceipt,artBuildOptionsFromReceipt} from './art-features.mjs';
// Production audio entrypoint: build every module before enabling native BGM.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { qualityNames, validateQualityMaterials } from './card-quality-templates.mjs';
import { buildNativeCandidateFromToolchain, sourceInputs, payloadDigest, qualityMaterialsArgs } from './build-native-candidate.mjs';
import { fileRecord, prepareOutputDirectory } from './evidence-files.mjs';
import { releaseBuildArgs, gitSourceIdentity } from './release-notes.mjs';
import { nativeCardArtArgs, verifyNativeCardArtReceipt } from './card-art-samples.mjs';
import { assertCandidateArtPolicy } from './candidate-art-policy.mjs';

// PR356's frozen two-card candidate remains an explicit legacy opt-in. Normal
// builds leave every drawing category disabled unless explicitly opted in.
export const legacyNativeCardArt = Object.freeze({
  registry: 'art/cards/traveler-geo/native-runtime-registry.json', count: 1,
});
// Preserve the old exported preset name for explicit callers, never as default.
export const defaultNativeCardArt = legacyNativeCardArt;

export function nativeAudioBuildArgs(argv) {
  const explicit = argv.some(arg => arg.startsWith('--native-card-art-'));
  const official=candidateAssetsArgs(argv);
  const profile=uiProfileArgs(official.args);
  const features=artFeatureArgs(profile.args);
  const art = nativeCardArtArgs(features.args);
  const quality = qualityMaterialsArgs(art.args);
  const parsed = releaseBuildArgs(quality.args);
  const explicitLifecycle=official.args.some(arg=>arg==='--native-page-lifecycle'||arg.startsWith('--feature=native-page-lifecycle='));
  const custom=!matchesOfficialAssetFlags(features.artFeatures,official)||art.nativeCardArt!==undefined||explicitLifecycle;
  const officialAssets=official.officialAssets||!official.legacy&&!custom;
  const refinedReleaseMonsterArt=official.refinedReleaseMonsterArt===true||officialAssets&&!official.officialAssets&&features.artFeatures.monsters!==false;
  const nativePageLifecycle=explicitLifecycle?profile.nativePageLifecycle:officialAssets;
  const ineffaCharacter=profile.ineffaCharacter;
  const refinedOptions=refinedReleaseMonsterArt?{refinedReleaseMonsterArt:true}:{};
  if(ineffaCharacter)validateUiProfileOptions({...parsed.options,officialAssets,...refinedOptions,nativePageLifecycle,ineffaCharacter});
  const formalDefault=officialAssets&&refinedReleaseMonsterArt&&nativePageLifecycle;
  const qualityMaterials=quality.explicit!==undefined?quality.explicit:formalDefault;
  const qualityOption=qualityMaterials?{qualityMaterials:true}:{};
  validateQualityMaterials({...qualityOption, ...parsed.options, officialAssets, nativePageLifecycle, refinedReleaseMonsterArt});
  if(officialAssets)validateOfficialAssets({...parsed.options,officialAssets,...refinedOptions,artFeatures:features.artFeatures,nativeCardArt:art.nativeCardArt,readyCardArt:art.readyCardArt});
  const cardsDecided=Object.hasOwn(features.artFeatures,'cards')||art.nativeCardArt!==undefined||art.readyCardArt!==undefined;
  const formalCards=officialAssets&&refinedReleaseMonsterArt&&!cardsDecided;
  const cards=formalCards?true:features.artFeatures.cards===true;
  return { ...parsed, options: { ...parsed.options, ...qualityOption,
    ...(officialAssets?{officialAssets:true}:{}),...refinedOptions,
    ...(nativePageLifecycle||(explicitLifecycle&&officialAssets)?{nativePageLifecycle}:{}),
    ...(ineffaCharacter?{ineffaCharacter:true}:{}),
    artFeatures:resolveArtFeatures({artFeatures:officialAssets?officialAssetFlagsFor({...refinedOptions,cards}):withCandidateArtDefaults(features.artFeatures,{cardsDecided}),nativeCardArt:art.nativeCardArt,readyCardArt:art.readyCardArt}),
    ...(explicit&&!officialAssets ? {nativeCardArt:art.nativeCardArt ?? {count:0}} : {}),
    ...(art.readyCardArt===false ? {readyCardArt:false} : {}) } };
}

function runScript(script, args, root) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${script} failed (${result.status})`);
}

export async function buildNativeAudioGame({ baseMap, output, root = process.cwd(),
  releaseCandidate = false, workKey = 'alpha-test', nativeCardArt, readyCardArt, artFeatures, officialAssets=false, refinedReleaseMonsterArt=false, nativePageLifecycle=false, ineffaCharacter=false, qualityMaterials=false, buildFull = buildNativeCandidateFromToolchain, run = runScript } = {}) {
  validateQualityMaterials({qualityMaterials, releaseCandidate, officialAssets, nativePageLifecycle, refinedReleaseMonsterArt});
  if (!baseMap) throw new Error('A base .gil is required');
  validateOfficialAssets({officialAssets,refinedReleaseMonsterArt,releaseCandidate,artFeatures,readyCardArt,nativeCardArt});
  const refinedOptions=refinedReleaseMonsterArt?{refinedReleaseMonsterArt:true}:{};
  validateUiProfileOptions({officialAssets,nativePageLifecycle,ineffaCharacter,releaseCandidate});
  const flags=resolveArtFeatures({artFeatures:officialAssets?officialAssetFlagsFor({...refinedOptions,cards:artFeatures?.cards===true}):artFeatures,readyCardArt,nativeCardArt});
  if(buildFull===buildNativeCandidateFromToolchain)assertCandidateArtPolicy(flags,{root});
  const outputRoot = prepareOutputDirectory(root, output ?? 'build/native-audio-game');
  const directory = output === undefined ? mkdtempSync(join(outputRoot, 'candidate-')) : outputRoot;
  const audioDirectory = join(directory, 'audio');
  try {
    mkdirSync(audioDirectory);
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`Audio output already exists: ${audioDirectory}. Choose a new output directory.`, {cause:error});
    throw error;
  }
  let full;
  try {
    // Consume the exact returned full candidate receipt from its UUID workspace.
    full = await buildFull({ baseMap: resolve(root, baseMap), output: join(directory, 'full'), root, releaseCandidate, workKey, officialAssets, ...refinedOptions, nativePageLifecycle, ...(ineffaCharacter?{ineffaCharacter:true}:{}), artFeatures:flags, ...(qualityMaterials?{qualityMaterials}:{}), ...(readyCardArt===false?{readyCardArt:false}:{}), ...(nativeCardArt ? {nativeCardArt} : {}) });
    const fullFlags=verifyArtFeatureReceipt(full.artFeatures);
    artBuildOptionsFromReceipt(full);
    const fullUiProfile=uiProfileFlagsFromReceipt(full);
    if(officialAssetsFromReceipt(full)!==officialAssets||refinedReleaseMonsterArtFromReceipt(full)!==refinedReleaseMonsterArt||fullUiProfile.nativePageLifecycle!==nativePageLifecycle||fullUiProfile.ineffaCharacter!==ineffaCharacter)throw Error('Full candidate UI profile differs from request');
    if(JSON.stringify(fullFlags)!==JSON.stringify(flags))throw Error('Full candidate art feature configuration differs from request');
    if (fileRecord(full.mapPath).sha256 !== full.candidate.sha256) throw new Error('Full candidate changed before audio packaging');
    const storedFull = JSON.parse(readFileSync(full.receiptPath, 'utf8'));
    if (!qualityMaterials && (Object.hasOwn(full, 'cardQuality') || Object.hasOwn(storedFull, 'cardQuality'))) {
      throw new Error('Full candidate packaged unrequested card quality materials');
    }
    if (qualityMaterials) {
      const indices = full.cardQuality?.templateIndices;
      if (!indices || typeof indices !== 'object' || Array.isArray(indices)
        || qualityNames.some(name => !Object.hasOwn(indices, name))) {
        throw new Error('Full candidate is missing card quality template indices');
      }
      const values = Object.values(indices);
      if (values.some(index => !Number.isSafeInteger(index) || index <= 0) || new Set(values).size !== values.length) {
        throw new Error('Full candidate has invalid or aliased card quality template indices');
      }
      if (!isDeepStrictEqual(storedFull.cardQuality, full.cardQuality)) {
        throw new Error('Saved full candidate card quality differs from the build receipt');
      }
    }
    verifyNativeCardArtReceipt(full.nativeCardArt,{root});
    run('scripts/build-native-bgm-candidate.mjs', [full.mapPath, audioDirectory, full.receiptPath], root);
  } catch (error) {
    // Release an unused reservation while preserving any partial audio evidence.
    try { rmdirSync(audioDirectory); } catch {}
    throw error;
  }
  const receiptPath = join(audioDirectory, 'candidate.json');
  const audio = JSON.parse(readFileSync(receiptPath, 'utf8'));
  if (audio.baseSha256 !== full.candidate.sha256 || audio.baseAfter !== full.candidate.sha256
    || fileRecord(audio.mapPath).sha256 !== audio.sha256 || audio.candidate?.sha256 !== audio.sha256
    || !full.buildId || audio.buildId !== full.buildId) throw new Error('Final audio artifact/build marker is not bound to the full candidate');
  verifyNativeCardArtReceipt(full.nativeCardArt,{root});
  if (payloadDigest(sourceInputs(root,{artFeatures:flags,nativeCardArt,readyCardArt,officialAssets,...refinedOptions,ineffaCharacter,toolchainIdentity:full.toolchainIdentity})) !== full.payloadDigest) throw new Error('Source changed during audio packaging');
  if (releaseCandidate) {
    const identity = gitSourceIdentity(root);
    if (identity.sourceCommit !== full.sourceCommit || identity.sourceDirty || full.sourceDirty !== false
      || !full.release?.notesSha256) throw new Error('Release candidate provenance changed during audio packaging');
  }
  if(JSON.stringify(audio.officialAssetsProfile)!==JSON.stringify(full.officialAssetsProfile)||JSON.stringify(audio.uiProfile)!==JSON.stringify(full.uiProfile))throw Error('Audio UI profile differs from full candidate');
  if(refinedReleaseMonsterArtFromReceipt(audio)!==refinedReleaseMonsterArt
   ||refinedReleaseMonsterArt&&JSON.stringify(audio.nativeMonsterArt)!==JSON.stringify(full.nativeMonsterArt))throw Error('Audio refined monster artwork differs from full candidate');
  if(JSON.stringify(audio.artFeatures)!==JSON.stringify(full.artFeatures))throw Error('Audio art feature configuration differs from full candidate');
  if(JSON.stringify(audio.nativeScriptStorage)!==JSON.stringify(full.nativeScriptStorage))throw Error('Audio native script storage differs from full candidate');
  Object.assign(audio, { artFeatures:full.artFeatures, sourceCommit: full.sourceCommit, sourceDirty: full.sourceDirty, payloadDigest: full.payloadDigest,
    startedAt: full.startedAt, productionManifest: full.productionManifest,
    ...(qualityMaterials ? {cardQuality:full.cardQuality} : {}),
    monsterActors: full.monsterActors,
    deckBrowser: full.deckBrowser,
    ...(full.officialAssetsProfile ? {officialAssetsProfile:full.officialAssetsProfile} : {}), ...refinedOptions,
    ...(full.uiProfile ? {uiProfile:full.uiProfile} : {}),
    ...(full.toolchainIdentity ? {toolchainIdentity:full.toolchainIdentity} : {}),
    sourceReceipt: fileRecord(full.receiptPath), ...(full.release ? { release: full.release } : {}),
    ...(full.nativeMonsterArt ? {nativeMonsterArt:full.nativeMonsterArt} : {}),
    ...(full.nativeCardArt ? { nativeCardArt: full.nativeCardArt } : {}),
    ...(full.officialPortraits ? {officialPortraits:full.officialPortraits} : {}),
    ...(full.readyCardArt ? {readyCardArt:full.readyCardArt} : {}),
    ...(full.officialBackground ? { officialBackground: full.officialBackground } : {}) });
  writeFileSync(receiptPath, JSON.stringify(audio, null, 2) + '\n');
  return { ...audio, receiptPath };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { paths, options } = nativeAudioBuildArgs(process.argv.slice(2));
    if (!paths[0] || paths.length > 2) throw new Error('Usage: npm run build:native -- <base.gil> [new-output-directory] [--release-candidate] [--work-key=alpha-test] [--art-version=legacy | --official-assets] [--refined-release-monsters] [--quality-materials | --no-quality-materials] [--no-ready-card-art | --native-card-art-count=0 | --native-card-art-registry=<file> --native-card-art-count=1|5|10 | --native-card-art-host=<host>]');
    const receipt = await buildNativeAudioGame({ baseMap: paths[0], output: paths[1], ...options });
    console.log(`Complete game with native music: ${receipt.receiptPath}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

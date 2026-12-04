import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,existsSync,rmSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {assertCandidateArtPolicy,assertCandidateArtReceipt} from '../scripts/candidate-art-policy.mjs';
import {artFeatureReceipt,candidateArtDefaults} from '../scripts/art-features.mjs';
import {officialAssetFlags} from '../scripts/official-assets-profile.mjs';
import {sourceInputs,payloadDigest,nativeCandidateBuildArgs} from '../scripts/build-native-candidate.mjs';
import {buildNativeAudioGame,nativeAudioBuildArgs} from '../scripts/build-native-audio-game.mjs';
import {installNativeToolchainFixture} from './helpers/native-toolchain-fixture.mjs';

function candidateOutputFixture(t){
 const build=resolve('build');
 mkdirSync(build,{recursive:true});
 const dir=mkdtempSync(join(build,'candidate-policy-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return dir;
}

function stubToolchainFixture(t){
 const dir=candidateOutputFixture(t);
 const tool=join(dir,'tool');
 installNativeToolchainFixture(tool,'export class Client {}');
 writeFileSync(join(tool,'package.json'),'{"type":"module","version":"fixture"}');
 writeFileSync(join(tool,'src/debug-log.mjs'),'export function inspectDebugLog(){}');
 writeFileSync(join(tool,'node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js'),'export class StdioClientTransport {}');
 return {dir,tool};
}

function policyFixture(t,disabledFeatures={cards:'deferred'}){
 const dir=candidateOutputFixture(t);
 mkdirSync(join(dir,'data/release'),{recursive:true});
 writeFileSync(join(dir,'data/release/candidate-art-policy.json'),JSON.stringify({schemaVersion:1,disabledFeatures}));
 return dir;
}

for(const entry of ['build-native-candidate.mjs','build-native-audio-game.mjs'])
 for(const [name,args] of [
  ['explicit flag',['--art-cards=true']],
  ['legacy count',['--native-card-art-registry=missing.json','--native-card-art-count=1']],
  ['legacy host',['--native-card-art-registry=missing.json','--native-card-art-host=battlePanel/card1']],
  ['release flag',['--release-candidate','--art-cards=true']],
 ])test(`${entry} rejects disabled card art via ${name} before SDK or save writes`,t=>{
  const dir=policyFixture(t,{cards:'deferred'});
  const output=join(dir,'output');
  const result=spawnSync(process.execPath,[resolve('scripts',entry),'missing.gil',output,'--work-key=alpha-test',...args],{
   cwd:dir,encoding:'utf8',timeout:10000,env:{...process.env,MILIASTRA_MCP_ROOT:join(dir,'absent-sdk')},windowsHide:true,
  });
  assert.equal(result.error,undefined);
  assert.equal(result.status,1);
  assert.match(result.stderr,/CANDIDATE_ART_DISABLED: cards/);
  assert.equal(existsSync(output),false,'policy must reject before creating candidate output');
 });

test('policy allows disabled cards without disabling independent portrait features and rejects blocked receipts',t=>{
 const root=policyFixture(t,{cards:'deferred'});
 assert.doesNotThrow(()=>assertCandidateArtPolicy({cards:false,selectionAvatar:true,battlePortrait:true},{root}));
 assert.doesNotThrow(()=>assertCandidateArtReceipt({artFeatures:artFeatureReceipt({cards:false})},{root}));
 assert.throws(()=>assertCandidateArtReceipt({artFeatures:artFeatureReceipt({cards:true})},{root}),/CANDIDATE_ART_DISABLED: cards/);
 for(const extra of [{readyCardArt:{enabled:true}},{nativeCardArt:{registry:'stale'}}])
  assert.throws(()=>assertCandidateArtReceipt({artFeatures:artFeatureReceipt({cards:false}),...extra},{root}),/payload conflicts/);
});

test('live repository policy enables cards and quality materials on formal v3 default while v2 official-assets and explicit --art-cards=false keep cards off',t=>{
 const livePolicy=JSON.parse(readFileSync(resolve('data/release/candidate-art-policy.json'),'utf8'));
 assert.equal(livePolicy.schemaVersion,1);
 assert.equal(Object.hasOwn(livePolicy.disabledFeatures,'cards'),false);
 assert.equal(candidateArtDefaults.cards,false);
 assert.equal(officialAssetFlags.cards,false);
 const defaultCandidate=nativeCandidateBuildArgs(['missing.gil']).options;
 const defaultAudio=nativeAudioBuildArgs(['missing.gil']).options;
 assert.equal(defaultCandidate.officialAssets,true);
 assert.equal(defaultCandidate.artFeatures.cards,true);
 assert.equal(defaultCandidate.qualityMaterials,true);
 assert.equal(defaultAudio.officialAssets,true);
 assert.equal(defaultAudio.artFeatures.cards,true);
 assert.equal(defaultAudio.qualityMaterials,true);
 const v2Candidate=nativeCandidateBuildArgs(['missing.gil','--official-assets']).options;
 const v2Audio=nativeAudioBuildArgs(['missing.gil','--official-assets']).options;
 assert.equal(v2Candidate.artFeatures.cards,undefined);
 assert.equal(v2Audio.artFeatures.cards,false);
 const optOutCandidate=nativeCandidateBuildArgs(['missing.gil','--art-cards=false']).options;
 const optOutAudio=nativeAudioBuildArgs(['missing.gil','--art-cards=false']).options;
 assert.equal(optOutCandidate.artFeatures.cards,false);
 assert.equal(optOutAudio.artFeatures.cards,false);
 const optInCandidate=nativeCandidateBuildArgs(['missing.gil','--art-cards=true']).options;
 const optInAudio=nativeAudioBuildArgs(['missing.gil','--art-cards=true']).options;
 assert.equal(optInCandidate.officialAssets,true);
 assert.equal(optInCandidate.refinedReleaseMonsterArt,true);
 assert.equal(optInCandidate.artFeatures.cards,true);
 assert.equal(optInAudio.officialAssets,true);
 assert.equal(optInAudio.refinedReleaseMonsterArt,true);
 assert.equal(optInAudio.artFeatures.cards,true);
 assert.doesNotThrow(()=>assertCandidateArtPolicy({cards:true,selectionAvatar:true,battlePortrait:true}));
 assert.doesNotThrow(()=>assertCandidateArtReceipt({artFeatures:artFeatureReceipt({cards:true})}));
 assert.doesNotThrow(()=>assertCandidateArtReceipt({artFeatures:artFeatureReceipt({cards:false})}));
 const deferredRoot=policyFixture(t,{cards:'deferred'});
 assert.throws(()=>assertCandidateArtReceipt({artFeatures:artFeatureReceipt({cards:true})},{root:deferredRoot}),/CANDIDATE_ART_DISABLED: cards/);
 for(const extra of [{readyCardArt:{enabled:true}},{nativeCardArt:{registry:'stale'}}])
  assert.throws(()=>assertCandidateArtReceipt({artFeatures:artFeatureReceipt({cards:false}),...extra}),/payload conflicts/);
});

test('native audio API rejects deferred card art before reserving its output',async t=>{
 const root=policyFixture(t,{cards:'deferred'});
 const output=join(root,'output');
 await assert.rejects(buildNativeAudioGame({root,baseMap:'missing.gil',output,artFeatures:{cards:true}}),/CANDIDATE_ART_DISABLED: cards/);
 assert.equal(existsSync(output),false);
});

for(const entry of ['build-native-candidate.mjs','build-native-audio-game.mjs']){
 test(`${entry} enforces the official-assets profile boundary against incompatible art options`,t=>{
  const {dir,tool}=stubToolchainFixture(t);
  for(const [args,expected] of [
   [['--official-assets','--art-menu-background=true'],/Official assets preserve the existing Traveler portraits and disable custom scenery/],
   [['--release-candidate','--official-assets','--art-menu-background=true'],/Official assets preserve the existing Traveler portraits and disable custom scenery/],
   [['--official-assets','--native-card-art-registry=missing.json','--native-card-art-count=1'],/Official assets require a separate candidate/],
   [['--refined-release-monsters','--art-menu-background=true'],/Official refined release assets require the approved artwork flags/],
  ]){
   const output=join(dir,`official-${args.join('-').replace(/[^a-z0-9-]+/gi,'')}`);
   const result=spawnSync(process.execPath,[`scripts/${entry}`,'missing.gil',output,...args],{
    encoding:'utf8',timeout:10000,env:{...process.env,MILIASTRA_MCP_ROOT:tool},windowsHide:true,
   });
   assert.equal(result.error,undefined);
   assert.equal(result.status,1,result.stdout+result.stderr);
   assert.match(result.stderr,expected);
   assert.doesNotMatch(result.stderr,/CANDIDATE_ART_DISABLED|Cannot find module|ENOENT/);
   assert.equal(existsSync(output),false,'official-assets boundary must reject before creating output');
  }
 });

 test(`${entry} permits default-off, explicit-off, and official/opt-in --art-cards=true past live policy until missing input`,t=>{
  const {dir,tool}=stubToolchainFixture(t);
  for(const [label,args] of [
   ['default',[]],
   ['explicit-off',['--art-cards=false','--no-ready-card-art']],
   ['opt-in',['--art-cards=true']],
   ['official-cards',['--official-assets','--art-cards=true']],
   ['refined-cards',['--refined-release-monsters','--art-cards=true']],
  ]){
   const output=join(dir,`pass-${label}`);
   const result=spawnSync(process.execPath,[`scripts/${entry}`,'missing.gil',output,...args],{
    encoding:'utf8',timeout:10000,env:{...process.env,MILIASTRA_MCP_ROOT:tool},windowsHide:true,
   });
   assert.equal(result.error,undefined);
   assert.equal(result.status,1,result.stdout+result.stderr);
   assert.match(result.stderr,/ENOENT.*missing\.gil/);
   assert.doesNotMatch(result.stderr,/CANDIDATE_ART_DISABLED|Cannot find module/);
  }
 });
}

test('standalone BGM cannot repackage forbidden or untracked input before SDK startup',t=>{
 const dir=mkdtempSync(join(tmpdir(),'candidate-policy-bgm-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 mkdirSync(join(dir,'data/release'),{recursive:true});
 writeFileSync(join(dir,'data/release/candidate-art-policy.json'),JSON.stringify({schemaVersion:1,disabledFeatures:{cards:'deferred'}}));
 const base=join(dir,'base.gil'),receipt=join(dir,'candidate.json'),output=join(dir,'output');writeFileSync(base,'base');
 writeFileSync(receipt,JSON.stringify({artFeatures:artFeatureReceipt({cards:true})}));
 for(const [args,expected]of [[[receipt],/CANDIDATE_ART_DISABLED: cards/],[[],/requires a full source receipt/]]){
  const result=spawnSync(process.execPath,[resolve('scripts/build-native-bgm-candidate.mjs'),base,output,...args],{cwd:dir,encoding:'utf8',timeout:10000,windowsHide:true});
  assert.equal(result.status,1);assert.match(result.stderr,expected);assert.equal(existsSync(output),false);
 }
});

test('missing or malformed policy fails closed and policy changes alter candidate input digest',t=>{
 const root=mkdtempSync(join(tmpdir(),'candidate-policy-input-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 assert.throws(()=>assertCandidateArtPolicy({},{root}),/ENOENT/);
 mkdirSync(join(root,'data/release'),{recursive:true});
 const path=join(root,'data/release/candidate-art-policy.json');
 for(const value of [{schemaVersion:2,disabledFeatures:{}},{schemaVersion:1,disabledFeatures:{typo:'deferred'}},{schemaVersion:1,disabledFeatures:{cards:''}}]){
  writeFileSync(path,JSON.stringify(value));assert.throws(()=>assertCandidateArtPolicy({},{root}),/Invalid candidate artwork policy/);
 }
 writeFileSync(path,JSON.stringify({schemaVersion:1,disabledFeatures:{cards:'deferred'}}));
 const inputs=sourceInputs(root),before=payloadDigest(inputs);
 assert.ok(inputs.some(row=>row.path==='data/release/candidate-art-policy.json'));
 writeFileSync(path,JSON.stringify({schemaVersion:1,disabledFeatures:{}}));
 assert.notEqual(payloadDigest(sourceInputs(root)),before,'changing product policy must invalidate candidate provenance');
});

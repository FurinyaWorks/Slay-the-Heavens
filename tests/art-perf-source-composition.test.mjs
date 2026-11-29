import {after} from 'node:test';
import {createV212OriginalArtHelpers} from './helpers/v212-original-art-helpers.mjs';
const originalHelpers=createV212OriginalArtHelpers();
after(()=>originalHelpers.cleanup());
const original=name=>originalHelpers.module(name);
const {preHistoricalArtFeatureSource:preArtFeatureSource}=await original('art-feature-source-inverse');
const {preRound3CatalogSource}=await original('round3-catalog-source-inverse');
const {preNativeMonsterArtSource}=await original('native-monster-art-source-inverse');
import {historicalTest as test} from './helpers/historical-baseline-inputs.mjs';
import assert from 'node:assert/strict';
const {preRelicArtCompositionSource}=await original('relic-art-composition');
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
const {artPerfSourceComposition:proof,projectArtPerfSource:project}=await original('art-perf-source-composition');
const {readyArtSourceLayer}=await original('ready-art-source-inverse');
const {round2UiSourceLayer,round2UiAddedPaths,preRound2UiSource}=await original('round2-ui-source-inverse');
const {preBattleLifeOuterSource,prepareBattleLifeModuleRetirement}=await original('battle-life-source-inverse');
const originalRead=path=>readFileSync(path,'utf8');
const read=path=>preRelicArtCompositionSource(path,preRound3CatalogSource(path,preArtFeatureSource(path,preNativeMonsterArtSource(path,originalRead(path))),{readSource:originalRead}),'art').replaceAll('\r\n','\n');
const hash=source=>source===null?null:createHash('sha256').update(source).digest('hex');

test('two-way art/performance composition retains both original complete source identities',()=>{
  assert.deepEqual(proof.sourceHeads,{art:'06e66cd2b8ccc02f82cf47f39f0a699c6a4d7e56',perf:'158ec342d09c0d5219cd5f0827900651658e9ee6'});
  for(const [path,binding]of Object.entries(proof.files)){
    const current=read(path);
    assert.equal(hash(current),binding.currentSha256,path);
    for(const target of ['art','perf']){
      const previous=project(path,current,target);
      assert.equal(hash(previous),binding.targets[target].sha256,path+' '+target);
      assert.equal(project(path,current.replaceAll('\n','\r\n'),target),previous);
      assert.equal(project(path,previous,target),previous);
      for(const mutant of [current+'\n-- future\n',current.slice(1),current+current])
        assert.equal(project(path,mutant,target),mutant,'unknown source stays exposed: '+path);
      for(const hunk of binding.targets[target].hunks){
        const lines=current.split('\n');
        lines.splice(hunk.at,hunk.current.length,...hunk.target);
        const partial=lines.join('\n');
        if(hash(partial)!==binding.targets[target].sha256)
          assert.equal(project(path,partial,target),partial,'partial composition stays exposed: '+path);
      }
    }
    assert.equal(hash(project(path,current,'perf')),round2UiSourceLayer.files[path].afterSha256,'original perf witness is immutable');
    if(readyArtSourceLayer.files[path])assert.equal(hash(project(path,current,'art')),readyArtSourceLayer.files[path].afterSha256,'original art witness is immutable');
  }
  assert.equal(project('unknown.lua','return {}','art'),'return {}');
});

test('combined hosts still bind the actual moved painter and menu responsibilities',()=>{
  for(const path of Object.keys(proof.files)){
    const current=read(path);
    for(const changed of round2UiAddedPaths){
      assert.throws(()=>preRound2UiSource(path,current,{readSource:key=>key===changed?read(key)+'\n-- drift\n':project(key,read(key),'perf')}),/linked module drift/);
      assert.throws(()=>preRound2UiSource(path,current,{readSource:key=>{if(key===changed)throw Error('missing');return project(key,read(key),'perf');}}),/linked module missing/);
    }
    assert.notEqual(preBattleLifeOuterSource(path,current),current,'canonical historical entry recognizes union: '+path);
    assert.equal(preBattleLifeOuterSource(path,current+'\n-- future\n'),current+'\n-- future\n');
  }
});

test('combined art and extracted UI module cleanup validates every owner before any removal',()=>{
  const directory=mkdtempSync(join(tmpdir(),'abyss-art-perf-retirement-'));
  const art='src/lua/abyss_card_art_runtime.lua',paths=[art,...round2UiAddedPaths];
  const put=(path,source)=>{const target=join(directory,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,source);};
  try{
    for(const path of paths)put(path,read(path));
    for(const changed of [art,round2UiAddedPaths[0]]){
      put(changed,read(changed)+'\n-- future\n');
      assert.throws(()=>prepareBattleLifeModuleRetirement(directory),/unreviewed .* added module destination/);
      for(const path of paths)assert(existsSync(join(directory,path)),'no partial cleanup: '+path);
      put(changed,read(changed));
    }
    const retire=prepareBattleLifeModuleRetirement(directory);
    for(const path of paths)assert(existsSync(join(directory,path)),'preparation must not delete');
    retire();
    for(const path of paths){assert(!existsSync(join(directory,path)));assert(existsSync(path),'live module remains');}
  }finally{rmSync(directory,{recursive:true,force:true});}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {buildCardQualityLayers} from '../scripts/sts-card-reference-profile.mjs';
import {gameLayout} from '../scripts/game-ui-layout.mjs';
import {nativeTheme} from '../scripts/native-ui-theme.mjs';
import {officialAssetsTheme,applyOfficialAssets} from '../scripts/official-assets-layout.mjs';
import {buildUiTheme} from '../scripts/build-ui-theme.mjs';
import {toLua} from '../scripts/build-lua-data.mjs';
import {deckCardTemplate,battlePileCardTemplate,splitDeckBrowserCard} from '../scripts/deck-ui-layout.mjs';
import {buildUI, assertNativeUiCapacity} from '../scripts/build-ui.mjs';
const all=n=>[n,...(n.children??n.controls??[]).flatMap(all)];
const child=(n,name)=>n.children.find(c=>c.name===name);
const data={A:[234,82,44,37,22],B:[141,16,24,33,19],C:[93,11,9,18,6]};
const require=createRequire(import.meta.url);
for(const [tier,expected] of Object.entries(data))test('native '+tier+' material, browser chunks and pooled state',t=>{
  const dir=mkdtempSync(join(tmpdir(),'card-quality-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const theme=officialAssetsTheme(nativeTheme,{cardFaceTier:tier}),tree=gameLayout(),deck=deckCardTemplate(theme);
  const geometry=theme.officialAssets.stsCardReference.geometry;
  theme.officialAssets.stsCardReference.geometryByTier={[tier]:geometry};
  applyOfficialAssets([tree,deck],theme);
  const face=all(tree).find(n=>n.name==='card1'&&child(n,'nativePlayableRim')?.children.length);
  const layers=buildCardQualityLayers(theme);
  for(const [name,part]of Object.entries(layers))assert.deepEqual(child(face,name),part);
  const count=n=>all(n).length;
  const chrome=child(face,'stsReferenceChrome'),back=child(face,'stsReferenceBack'),rim=child(face,'nativePlayableRim');
  assert.deepEqual([count(face),count(child(chrome,'frame')),count(child(chrome,'banner')),count(back),count(rim)],expected);
  assert.equal(count(face)-expected.slice(1).reduce((a,b)=>a+b,0),49);
  assert.equal(all(back).filter(n=>n.kind==='image'&&n.name.startsWith('cornerBevel')).length,4);
  assert.deepEqual(child(face,'hit').size,[150,210]);assert.equal(child(face,'hit').kind,'cursorArea');
  assert.deepEqual(face.size,[150,210]);assert.equal(all(face).filter(n=>n.kind==='text').length,6);
  assert.equal(child(child(face,'stsReferenceCost'),'costMaterial').children.length,3);
  assertNativeUiCapacity(face);
  const pile=battlePileCardTemplate(tree,deck),parts=splitDeckBrowserCard(pile);
  assert.equal(parts.length,5);
  for(const root of [pile,...parts]){assert(count(root)<=72);assertNativeUiCapacity(root);}
  assert.equal(count(child(child(pile,'face'),'nativePlayableRim')),1);
  const themeFile=join(dir,'theme.json');writeFileSync(themeFile,JSON.stringify(theme));
  buildUiTheme(themeFile,'data',join(dir,'abyss_theme.lua'));
  writeFileSync(join(dir,'face.lua'),'return '+toLua(face));
  writeFileSync(join(dir,'chunks.lua'),'return '+toLua([pile,...parts]));
  const script=resolve('tests/helpers/card-quality-native.lua');
  const r=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',
    'package.path='+toLua(dir.replaceAll('\\','/')+'/?.lua;src/lua/?.lua;')+'..package.path;dofile('+toLua(script.replaceAll('\\','/'))+')'],
    {encoding:'utf8',timeout:30000});
  assert.equal(r.status,0,r.stdout+r.stderr+String(r.error??''));assert.match(r.stdout,/NATIVE_CARD_QUALITY_OK/);
});

test('default build emits a disabled binding and no tier geometry',t=>{
  const dir=mkdtempSync(join(tmpdir(),'card-quality-disabled-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  buildUI(dir,undefined,{officialAssets:true,nativePageLifecycle:true,refinedReleaseMonsterArt:true});
  const binding=readFileSync(join(dir,'abyss_card_quality_binding.lua'),'utf8');
  assert.match(binding,/\["tiers"\]=false/);
  assert.doesNotMatch(readFileSync(join(dir,'official-assets-theme.json'),'utf8'),/"geometryByTier"/);
});

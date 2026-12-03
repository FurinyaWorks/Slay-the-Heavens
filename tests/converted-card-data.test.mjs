import test from 'node:test';import assert from 'node:assert/strict';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {convertedArtInputs,convertedCardPath,loadConvertedCardPack,validateConvertedCardPack} from'../scripts/art/converted-card-data.mjs';
const fixture=()=>({schemaVersion:1,canvas:[144,64],encoding:'xywh-rgb24-hex14',cards:{strike:{rectangleCount:1,rectangles:'00009040010203',sourcePreviewPath:'art/cards/traveler-geo/strike/preview-contain-144x64.png',sourcePreviewSha256:'a'.repeat(64),std:3,mae:0,maxError:0}}});
test('compact data keeps exact full canvas coverage and card identity',()=>{
 assert.equal(validateConvertedCardPack(fixture(),['strike']).cards.strike.rectangleCount,1);
 for(const mutate of [p=>p.cards.strike.rectangleCount=0,p=>p.cards.strike.rectangles='00000040010203',p=>p.cards.strike.rectangles='00008f40010203',p=>p.cards.strike.rectangles='01009040010203',p=>p.cards.strike.sourcePreviewPath='../../outside.png',p=>p.cards.strike.std=11,p=>p.cards.strike.rectangles='x'.repeat(14),p=>p.cards.bad=p.cards.strike]){
  const p=fixture();mutate(p);assert.throws(()=>validateConvertedCardPack(p,['strike']));
 }
 const overlap=fixture();overlap.cards.strike.rectangleCount=2;overlap.cards.strike.rectangles='00009040010203'.repeat(2);assert.throws(()=>validateConvertedCardPack(overlap,['strike']),/overlap/);
});

test('a rectangle payload swap cannot keep the reviewed card-art provenance', t=>{
 const root=mkdtempSync(join(tmpdir(),'converted-card-art-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const inventoryPath='docs/legal/assets.json';
 const source=readFileSync(new URL('../'+convertedCardPath,import.meta.url),'utf8');
 const pack=JSON.parse(source);
 for(const path of ['data/cards.json',inventoryPath,convertedCardPath,...Object.values(pack.cards).map(row=>row.sourcePreviewPath)]){
  const target=join(root,path);
  mkdirSync(dirname(target),{recursive:true});
  copyFileSync(new URL('../'+path,import.meta.url),target);
 }
 assert.equal(Object.keys(loadConvertedCardPack(root).cards).length,72);
 const payload=row=>`"rectangleCount":${row.rectangleCount},"rectangles":"${row.rectangles}"`;
 const bash=payload(pack.cards.bash),strike=payload(pack.cards.strike);
 const swap=source.replace(bash,'SWAPPED_PAYLOAD').replace(strike,bash).replace('SWAPPED_PAYLOAD',strike);
 for(const key of ['rectangleCount','rectangles']){
  [pack.cards.bash[key],pack.cards.strike[key]]=[pack.cards.strike[key],pack.cards.bash[key]];
 }
 assert.deepEqual(JSON.parse(swap),pack);
 writeFileSync(join(root,convertedCardPath),swap);
 assert.throws(()=>loadConvertedCardPack(root),/Converted artwork pack hash mismatch/);
 writeFileSync(join(root,convertedCardPath),source);
 assert.ok(convertedArtInputs(root).includes(inventoryPath));
});

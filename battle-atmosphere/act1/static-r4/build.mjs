import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {cohort,toNative} from './art.mjs';
const [repoArg,inputArg,outArg]=process.argv.slice(2);
assert(repoArg&&inputArg&&outArg,'Usage: node build-variants.mjs SOURCE_REPO CAPTURE_LOG OUTPUT_DIR');
const repo=resolve(repoArg),out=resolve(outArg),sha=v=>createHash('sha256').update(v).digest('hex');
const head='32a15219aecd145c59cb1b2fcf477e5556766e5d', release='1f1349ca0d46531e4c7ce9dc06f1ca615282c6e4';
assert.equal(execFileSync('git',['-C',repo,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),head);
const builtin=async (file)=>{
 const fn=join(repo,file);
 assert.deepEqual(readFileSync(fn),execFileSync('git',['-C',repo,'show',head+':'+file]));
 return await import(pathToFileURL(fn));
};
const [{candidateBattleScene},{chapterBattleScenes},{nativeShape},{officialAssetsTheme},{nativeTheme}]=await Promise.all([
 builtin('scripts/v220-battle-scene-geometry.mjs'),
 builtin('scripts/v220-chapter-battle-scenes.mjs'),
 builtin('scripts/v25-battle-scene.mjs'),
 builtin('scripts/official-assets-layout.mjs'),
 builtin('scripts/native-ui-theme.mjs'),
]);
const theme=officialAssetsTheme(nativeTheme);
const raw=readFileSync(inputArg);
const items=raw.toString().split('\n').filter(l=>l.startsWith('SCENE ')).map(l=>JSON.parse(l.slice(6)));
assert.equal(items.length,1);
const A=items[0];
assert.equal(A.name,'monster-red_louse');assert.deepEqual([A.act,A.backgroundVariant,A.backgroundSlots,A.floor,!!A.touchScreen],[1,1,229,1,A.canvasWidth===1560]);
assert.deepEqual(A.enemies.map(x=>x.id),['red_louse']);assert([1280,1560].includes(A.canvasWidth)&&A.canvasHeight===720);
function one(n,name){if(n.name===name)return n;return Object.values(n.children??{}).map(c=>one(c,name)).find(Boolean);}
const flat=n=>n.kind==='image'?[n]:Object.values(n.children??{}).flatMap(flat);
const locate=doc=>one(doc.tree,'chapterBattleScene');
const design=candidateBattleScene(1,theme), slots=chapterBattleScenes(theme).rows[0];
const expected=flat(design);
const base=flat(locate(A));
const oldNames=expected.map(r=>r.name);
const visibleSlotNames=slots.map((s,i)=>s?'paintSlot'+(i+1):null).filter(Boolean);
assert.equal(slots.length,250); assert.equal(base.length,229);
assert.deepEqual(base.map(n=>n.name),visibleSlotNames);
const normalized=n=>{
 let colour=(n.colour??'#FFFFFF').toLowerCase();
 let opacity=n.opacity??(colour.length===9?parseInt(colour.slice(7),16)/255:1);
 colour=colour.slice(0,7);
 const angle=Array.isArray(n.rotation)?n.rotation[2]:n.rotation??0;
 const qty=v=>Math.round(v*1000)/1000;
 const approx=v=>v.slice(0,2).map(qty).map(v=>v===0?0:v);
 return {image:n.image,p:approx(n.position),s:approx(n.size),z:qty(angle)||0,c:colour,a:Math.round(opacity*255),
  scale:approx(n.scale??[1,1]),pivot:approx(n.pivot??[.5,.5]),fill:n.fill??null};
};
expected.forEach((r,i)=>assert.deepEqual(normalized(r),normalized(base[i]),r.name));
const B=structuredClone(A), actual=flat(locate(B));
const cohorts=cohort.map(([p,placements])=>[name=>p.test(name),placements]);
const changes=[];
const dataKeys=['position','size','image','rotation','scale','pivot','colour','opacity','fill'];
for(const [predicate,shapes] of cohorts){
 const indices=oldNames.flatMap((n,i)=>predicate(n)?[i]:[]);
 assert.equal(indices.length,shapes.length);
 for(const [j,s] of shapes.entries()){
  const i=indices[j], o=structuredClone(actual[i]), n=toNative(s,nativeShape,theme);
  assert(o.image<=100006 && n.image<=100006);
  assert(n.size.every(x=>x>0));
  for(const k of dataKeys){if(Object.hasOwn(n,k))actual[i][k]=n[k];else delete actual[i][k];}
  assert.notDeepEqual(normalized(actual[i]),normalized(o),'unmodified allocation '+s.name);
  changes.push({slot:actual[i].name,priorAuthored:oldNames[i],experiment:s.name,before:o,after:actual[i]});
 }
}
const unchanged=structuredClone(B), restored=flat(locate(unchanged));
for(const c of changes)Object.assign(restored[visibleSlotNames.indexOf(c.slot)],Object.fromEntries(dataKeys.map(k=>[k,c.before[k]])));
for(const c of changes)for(const k of dataKeys)if(!Object.hasOwn(c.before,k))delete restored[visibleSlotNames.indexOf(c.slot)][k];
assert.deepEqual(unchanged,A);
assert.equal(changes.length,75);
assert.equal(changes.filter(c=>c.priorAuthored.startsWith('Far')).length,20);
assert.deepEqual(actual.map(r=>r.name),visibleSlotNames);
assert.deepEqual(actual.filter(n=>n.image>100006),base.filter(n=>n.image>100006));
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'variants.ndjson'),[[A,'A'],[B,'B']].map(([e,name])=>'SCENE '+JSON.stringify({...e,name})).join('\n')+'\n');
const protections={sameFullNonSceneTree:true,existingAtlasUnchanged:true,controllerFamilyUnchanged:true,changedOnly:['20 former distant ridge slots','23 former wall faces/crack slots','24 former rock scratches/marks','4 repurposed duplicated shelf/eaves nodes','4 corner-only old floor scratch slots'],geometryUnchanged:['source silhouette and walls','the sealed obelisk/carving and original reflections','central paving, old buttress foundations and foreground fade','viewport, characters, cards, HUD']};
writeFileSync(join(out,'receipt.json'),JSON.stringify({release,sourceDonor:head,sourceCaptureSha256:sha(raw),size:[A.canvasWidth,A.canvasHeight],
 states:{A:{visibleRows:229,changed:0},B:{visibleRows:229,changed:75}},allocations:{total:256,added:0,removed:0},
 protections,changes},null,2)+'\n');
console.log('Exact Act I: 229 rows, 20 far ridges + 23 wall faces/cracks + 24 carved marks + 4 shelves + 4 edge seams, 0 additions or family changes');

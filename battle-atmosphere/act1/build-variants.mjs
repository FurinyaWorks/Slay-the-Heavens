import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';

const [repoArg,captureArg,outArg]=process.argv.slice(2);
assert(repoArg&&captureArg&&outArg,'Usage: node build-variants.mjs exact-repo captured-SCENE.ndjson output-directory');
const repo=resolve(repoArg),out=resolve(outArg),specPath=join(dirname(fileURLToPath(import.meta.url)),'variants.json');
const spec=JSON.parse(readFileSync(specPath));
const source=(p)=>execFileSync('git',['-C',repo,'show',spec.commit+':'+p]);
const sha=(bytes)=>createHash('sha256').update(bytes).digest('hex');
const importLocal=async (path)=>{
  const actual=readFileSync(join(repo,path));
  assert.deepEqual(actual,source(path),`Unpinned source ${path}`);
  return import(pathToFileURL(join(repo,path)));
};
const [{candidateBattleScene},{officialAssetsTheme},{nativeTheme},{nativeShape},{chapterBattleScenes}]=await Promise.all([
 importLocal('scripts/v220-battle-scene-geometry.mjs'),
 importLocal('scripts/official-assets-layout.mjs'),
 importLocal('scripts/native-ui-theme.mjs'),
 importLocal('scripts/v25-battle-scene.mjs'),
 importLocal('scripts/v220-chapter-battle-scenes.mjs'),
]);
const theme=officialAssetsTheme(nativeTheme);
const authored=candidateBattleScene(1,theme);
function leaves(node){return node.kind==='image'?[node]:(node.children??[]).flatMap(leaves)}
const authoredRows=leaves(authored);
const liveSpec=chapterBattleScenes(theme).scene;
const allNativeSlots=leaves(liveSpec);
assert.equal(allNativeSlots.length,250);
const slotNames=allNativeSlots.filter(n=>n.visible).map(n=>n.name);
assert.equal(authoredRows.length,229);
assert.equal(new Set(authoredRows.map(n=>n.name)).size,229);
const captured=readFileSync(captureArg,'utf8').split('\n').filter(l=>l.startsWith('SCENE ')).map(l=>JSON.parse(l.slice(6)));
assert.equal(captured.length,1,'Exactly one fixed battle fixture required');
const scene=captured[0];
assert.equal(scene.name,spec.fixture);
function getOne(n,pred){
 const found=[...(pred(n)?[n]:[]),...Object.values(n.children??{}).flatMap(c=>getMany(c,pred))];
 assert.equal(found.length,1,'Expected exactly one generated battle scene; neither a legacy scene nor faux rows is valid');
 return found[0];
}
function getMany(n,pred){return [...(pred(n)?[n]:[]),...Object.values(n.children??{}).flatMap(c=>getMany(c,pred))]}
const group=(tree)=>getOne(tree,n=>n.kind==='container'&&n.name===spec.sceneName);
const canonical=(n)=>({name:n.name,image:n.image,position:n.position,size:n.size,rotation:n.rotation??0,colour:n.colour,opacity:n.opacity??1,pivot:n.pivot??[.5,.5],scale:n.scale??[1,1],fill:n.fill??null});
const verifyRow=(oldRow,n)=>{
 const a=canonical(oldRow),b=canonical(n),tol=1e-3;
 for(const key of Object.keys(a)){
   if([a[key],b[key]].every(v=>typeof v==='number'))assert(Math.abs(a[key]-b[key])<tol,`${a.name}:${key}`);
   else if(['position','size','pivot','scale'].includes(key)){
     assert.equal(a[key].length,b[key].length);
     a[key].forEach((x,i)=>assert(Math.abs(x-b[key][i])<tol,`${a.name}:${key}:${i}`));
   }else if(key==='colour')assert.equal(a[key].toLowerCase(),b[key].toLowerCase(),a.name);
   else assert.deepEqual(a[key],b[key],`${a.name}:${key}`);
 }
};
const liveRows=leaves(group(scene.tree));
assert.equal(liveRows.length,229,'No missing atlas or decorative rows in A0');
authoredRows.forEach((row,i)=>verifyRow({...row,name:slotNames[i]},liveRows[i]));
const names=liveRows.map(x=>x.name);
assert.deepEqual(names,slotNames);
const actualByAuthored=Object.fromEntries(authoredRows.map((x,i)=>[x.name,names[i]]));
assert.equal(new Set(names).size,229);
for(const [name,id] of Object.entries(spec.requiredAtlas))assert.equal(liveRows.find(n=>n.name===actualByAuthored[name])?.image,id,name);
function changes(before,after){
 if(JSON.stringify(before)===JSON.stringify(after))return [];
 if(before===null||after===null||typeof before!=='object'||typeof after!=='object')return [''];
 return [...new Set([...Object.keys(before),...Object.keys(after)])].flatMap(k=>changes(before[k],after[k]).map(d=>d?k+'.'+d:k));
}
const compare={};
const scenes=Object.fromEntries(['A0','B1','B2'].map(variant=>{
 const next=structuredClone(scene);
 const items=leaves(group(next.tree));
 const cohort=variant==='A0'?[]:variant==='B1'?spec.B1:[...spec.B1,...spec.B2only];
 const delta=[];
 for(const change of cohort){
   const item=items[names.indexOf(actualByAuthored[change.name])], old=structuredClone(item);
   const generated=nativeShape(change.shape,theme)[0];
   assert.equal(generated.name,change.name); assert.equal(generated.image,item.image);
   for(const key of change.allowedKeys)item[key]=generated[key];
   assert.deepEqual(changes(old,item).map(x=>x.split('.')[0]).filter((s,i,a)=>a.indexOf(s)===i).sort(),[...change.allowedKeys].sort());
   delta.push({name:change.name,slot:item.name,changes:Object.fromEntries(change.allowedKeys.map(k=>[k,{A0:old[k],candidate:item[k]}]))});
 }
 const fullChanges=changes(scene.tree,next.tree);
 assert.deepEqual(items.map(n=>n.name),names);
 const unchanged=structuredClone(next.tree);
 const restore=leaves(group(unchanged));
 for(const {slot,changes:props} of delta)for(const [k,v] of Object.entries(props))restore[names.indexOf(slot)][k]=v.A0;
 assert.deepEqual(unchanged,scene.tree,variant+' must not change HUD, actors, tree, names or other rows');
 compare[variant]={added:0,removed:0,changedRows:delta,treeSha256:sha(JSON.stringify(next.tree)),changedLeafProperties:fullChanges.length};
 return [variant,{...next,name:variant}];
}));
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'variants.ndjson'),Object.values(scenes).map(n=>'SCENE '+JSON.stringify(n)).join('\n')+'\n');
writeFileSync(join(out,'row-diff.json'),JSON.stringify({commit:spec.commit,geometryBlobSha256:sha(source('scripts/v220-battle-scene-geometry.mjs')),
 captureSha256:sha(readFileSync(captureArg)),fixture:spec.fixture,environmentRows:229,nativeStructure:{imageSlots:250,containers:6,allocated:256,cap:261,added:0},requiredAtlas:Object.fromEntries(Object.entries(spec.requiredAtlas).map(([name,id])=>[name,{id,slot:actualByAuthored[name]}])),variants:compare},null,2)+'\n');
console.log('229 fixed Act I rows; A0/B1/B2 changed rows 0/2/3, isolated third row for warm light; fixed non-scene tree');

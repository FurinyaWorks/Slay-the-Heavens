import {loadConvertedCardPack,convertedArtInputs} from './converted-card-data.mjs';
import {toLua} from '../build-lua-data.mjs';
import {createHash} from 'node:crypto';
// Register empty holders, not thousands of static children per card/template.
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {buildReadyCardRegistry} from './ready-card-registry.mjs';
import {bindNativeArtPresentation} from '../card-art-samples.mjs';
import {loadPerformancePack,performanceInputs} from './performance-pack.mjs';
import {
 transparentCardIconsProfile,
 transparentCardIconSourceInputs,
 prepareTransparentCardIconAssets,
 transparentCardIconsRuntimeInventory,
} from './transparent-card-icons.mjs';
export const readyArtImageTemplate='AbyssReadyCardImage';
export const readyArtGroupTemplate='AbyssReadyCardGroup';
export function readyArtTemplates(){return [
 {name:readyArtImageTemplate,kind:'image',size:[1,1],image:100001,colour:'#FFFFFF',visible:false},
 {name:readyArtGroupTemplate,kind:'container',size:[144,64],visible:false,children:[]},
];}
function holder(children,size) {
 if(children.some(c=>c.name==='artSamples'))throw Error('Cannot combine static and dynamic card art pools');
 const plate=children.find(c=>c.name==='artPlate');
 if(JSON.stringify(plate.size)!=='[144,64]'||JSON.stringify(plate.position)!=='[0,40]')throw Error('Card aperture changed');
 const index=children.findLastIndex(c=>c.name==='art'||c.name.startsWith('art_'))+1;
 if(index===0)throw Error('Missing fallback card image');
 children.splice(index,0,{name:'artSamples',kind:'container',position:[0,40],size:[...size],visible:false,children:[]});
}
export function attachReadyCardHosts(tree,{size=[144,64]}={}) {
 if(!Array.isArray(size)||size.length!==2||size.some(v=>!Number.isFinite(v)||v<=0))throw Error('Invalid card artwork holder size');
 const hosts=[];
 function visit(node,path) {
  const current=[...path,node.name??''],children=node.children??node.controls??[];
  if(children.some(c=>c.name==='artPlate')){holder(children,size);hosts.push(current.join('/'));}
  for(const child of children)if(child.name!=='artSamples')visit(child,current);
 }
 visit(tree,[]);return hosts;
}
export function bindReadyCardPresentation(cards,{root=process.cwd()}={}) {
 const registry=buildReadyCardRegistry({root});
 bindNativeArtPresentation(cards,{registry,capacity:2657});
 for(const id of Object.keys(registry.assets))cards[id].nativeArt.runtime=true;
 return registry;
}
export const readyArtModule='abyss_ready_card_binding.lua';
export const readyArtInputs=['armaments','cleave','heavy_blade'].flatMap(id=>['asset.json','native-art.lua','native-art.json'].map(file=>`art/cards/traveler-geo/${id}/${file}`));
export function writeReadyArtBinding(directory,{imageTemplateIndex=0,containerTemplateIndex=0,halfImageTemplateIndex,enabled=false}={}) {
 for(const index of [imageTemplateIndex,containerTemplateIndex])if(!Number.isSafeInteger(index)||index<0)throw Error('Invalid card art template index');
 if(halfImageTemplateIndex!==undefined&&(!Number.isSafeInteger(halfImageTemplateIndex)||halfImageTemplateIndex<0))throw Error('Invalid card art half-triangle template index');
 const halfField=halfImageTemplateIndex!==undefined?`,halfImageTemplateIndex=${halfImageTemplateIndex}`:'';
 writeFileSync(join(directory,readyArtModule),`-- Candidate-local native template binding; zero is an offline unbound preview.\nreturn {imageTemplateIndex=${imageTemplateIndex},containerTemplateIndex=${containerTemplateIndex}${halfField},enabled=${enabled?'true':'false'}}\n`);
}
export function bindReadyArtTemplates(directory,{image,group,half},{enabled=true,requireHalf=false}={}) {
 for(const result of [image,group])if(!Number.isSafeInteger(result?.templateIndex)||result.templateIndex<=0)throw Error('Missing actual card art template index');
 if(image.templateIndex===group.templateIndex)throw Error('Card image and group template indices must differ');
 if(requireHalf||half!==undefined){
  if(!Number.isSafeInteger(half?.templateIndex)||half.templateIndex<=0)throw Error('Missing actual card art half-triangle template index');
  if(half.templateIndex===image.templateIndex||half.templateIndex===group.templateIndex)throw Error('Card half-triangle template index must differ from image and group');
 }
 writeReadyArtBinding(directory,{imageTemplateIndex:image.templateIndex,containerTemplateIndex:group.templateIndex,
  ...(half!==undefined?{halfImageTemplateIndex:half.templateIndex}:{}),enabled});
}
export function readyArtRuntimeInventory(directory){
 const assetPath=directory&&join(directory,readyArtAssetModule+'.lua');
 const source=assetPath&&existsSync(assetPath)?readFileSync(assetPath,'utf8'):'';
 if(directory&&!source.includes('["runtime"]=true'))return undefined;
 if(directory&&source.includes(`["renderProfile"]="${transparentCardIconsProfile}"`)){
  const assetCount=source.split(`["renderProfile"]="${transparentCardIconsProfile}"`).length-1;
  const counts=[...source.matchAll(/\["count"\]=(\d+)/g)].map(m=>Number(m[1]));
  const maxShapes=counts.length?Math.max(...counts):59;
  return transparentCardIconsRuntimeInventory({assetCount:assetCount||75,maxShapes});
 }
 if(directory&&existsSync(join(directory,'art-performance.json'))){
  const pack=JSON.parse(readFileSync(join(directory,'art-performance.json'),'utf8'));
  const rows=Object.values(pack.assets).filter(a=>typeof a.rectangles==='string');
  const max=Math.max(...rows.map(a=>a.count));
  return {renderProfile:'compact-v1',assetCount:75,preciseAssets:0,compactAssets:75,maxLivePools:10,maxShapesPerPool:max,
   maxGroupsPerPool:Math.ceil(max/60),peakDynamicControls:10*(max+Math.ceil(max/60)+1),maxCreatesPerUpdate:64,
   measurement:'offline-allocation-bound-not-official-load',officialImport:'not_run',devices:'not_run'};
 }
 return {
 assetCount:75,preciseAssets:3,compactAssets:72,maxLivePools:10,maxShapesPerPool:2657,maxGroupsPerPool:45,
 peakDynamicControls:27020,maxCreatesPerUpdate:64,measurement:'offline-allocation-bound-not-official-load',
 officialImport:'not_run',devices:'not_run',
};}

export const readyArtAssetModule='abyss_ready_card_assets';
export function readyArtSourceInputs(root=process.cwd(),{officialAssets=false,includeDefect=false}={}) {
 if(officialAssets)return transparentCardIconSourceInputs({root,includeDefect});
 return [...readyArtInputs,...convertedArtInputs(root),...performanceInputs(root)];
}
export function prepareReadyCardAssets({root=process.cwd(),compact=false,officialAssets=false,includeDefect=false,defectProvenance}={}) {
 if(officialAssets){
  if(compact)throw Error('Official transparent card icons cannot be combined with legacy compact 144x64 pack');
  return prepareTransparentCardIconAssets({root,includeDefect,defectProvenance});
 }
 const cards={armaments:{},cleave:{},heavy_blade:{}};
 bindReadyCardPresentation(cards,{root});
 const assets=Object.fromEntries(Object.entries(cards).map(([id,row])=>[id,row.nativeArt]));
 const pack=loadConvertedCardPack(root);
 for(const [id,row]of Object.entries(pack.cards))assets[id]={cardId:id,runtime:true,rectangles:row.rectangles,
  rectangleCount:row.rectangleCount,rectangleEncoding:pack.encoding,sourcePreviewSha256:row.sourcePreviewSha256,
  rectangleSha256:createHash('sha256').update(row.rectangles).digest('hex')};
 if(compact)for(const [id,a]of Object.entries(loadPerformancePack(root).assets))if(assets[id])assets[id]={cardId:id,runtime:true,renderProfile:'compact-v1',rectangles:a.rectangles,
  rectangleCount:a.count,rectangleEncoding:'xywh-rgb24-hex14',sourcePreviewSha256:a.sha256,
  rectangleSha256:createHash('sha256').update(a.rectangles).digest('hex')};
 return assets;
}
export function writeReadyCardAssets(directory,{root=process.cwd(),prepared,officialAssets=false,includeDefect=false,defectProvenance}={}) {
 const assets=prepared??prepareReadyCardAssets({root,officialAssets,includeDefect,defectProvenance});
 writeFileSync(join(directory,readyArtAssetModule+'.lua'),'-- Frozen reviewed artwork, loaded only after native template binding.\nreturn '+toLua(assets)+'\n');
 return assets;
}

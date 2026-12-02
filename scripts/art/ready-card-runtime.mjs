import {toLua} from '../build-lua-data.mjs';
import {createHash} from 'node:crypto';
// Register empty holders, not thousands of static children per card/template.
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {buildReadyCardRegistry} from './ready-card-registry.mjs';
import {bindNativeArtPresentation} from '../card-art-samples.mjs';
import {loadPerformancePack,performanceInputs} from './performance-pack.mjs';
import {loadTravelerGeoCardIcons,travelerGeoCardIconsPath} from './traveler-geo-card-icons.mjs';
export const readyArtImageTemplate='AbyssReadyCardImage';
export const readyArtGroupTemplate='AbyssReadyCardGroup';
export const readyArtHalfImageTemplate='AbyssReadyCardHalfImage';
export function readyArtTemplates(){return [
 {name:readyArtImageTemplate,kind:'image',size:[1,1],image:100001,colour:'#FFFFFF',visible:false},
 {name:readyArtGroupTemplate,kind:'container',size:[144,64],visible:false,children:[]},
];}
export function readyArtHalfTemplate(){return {
 name:readyArtHalfImageTemplate,kind:'image',size:[1,1],image:100003,colour:'#FFFFFF',visible:false,
 fill:{shape:'horizontal',from:'right',amount:.5},
};}
function holder(children) {
 if(children.some(c=>c.name==='artSamples'))throw Error('Cannot combine static and dynamic card art pools');
 const plate=children.find(c=>c.name==='artPlate');
 if(JSON.stringify(plate.size)!=='[144,64]'||JSON.stringify(plate.position)!=='[0,40]')throw Error('Card aperture changed');
 const index=children.findLastIndex(c=>c.name==='art'||c.name.startsWith('art_'))+1;
 if(index===0)throw Error('Missing fallback card image');
 children.splice(index,0,{name:'artSamples',kind:'container',position:[0,40],size:[144,64],visible:false,children:[]});
}
export function attachReadyCardHosts(tree) {
 const hosts=[];
 function visit(node,path) {
  const current=[...path,node.name??''],children=node.children??node.controls??[];
  if(children.some(c=>c.name==='artPlate')){holder(children);hosts.push(current.join('/'));}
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
export function writeReadyArtBinding(directory,{imageTemplateIndex=0,containerTemplateIndex=0,halfImageTemplateIndex=0,enabled=false}={}) {
 for(const index of [imageTemplateIndex,containerTemplateIndex,halfImageTemplateIndex])if(!Number.isSafeInteger(index)||index<0)throw Error('Invalid card art template index');
 writeFileSync(join(directory,readyArtModule),`-- Candidate-local native template binding; zero is an offline unbound preview.\nreturn {imageTemplateIndex=${imageTemplateIndex},containerTemplateIndex=${containerTemplateIndex},enabled=${enabled?'true':'false'},halfImageTemplateIndex=${halfImageTemplateIndex}}\n`);
}
export function bindReadyArtTemplates(directory,{image,group,half},{enabled=true}={}) {
 const required=half!==undefined?[image,group,half]:[image,group];
 for(const result of required)if(!Number.isSafeInteger(result?.templateIndex)||result.templateIndex<=0)throw Error('Missing actual card art template index');
 if(new Set(required.map(r=>r.templateIndex)).size!==required.length)throw Error('Card image, group and half-mask template indices must differ');
 writeReadyArtBinding(directory,{imageTemplateIndex:image.templateIndex,containerTemplateIndex:group.templateIndex,halfImageTemplateIndex:half?.templateIndex??0,enabled});
}
export function readyArtRuntimeInventory(directory){
 if(directory&&(!existsSync(join(directory,readyArtAssetModule+'.lua'))||!readFileSync(join(directory,readyArtAssetModule+'.lua'),'utf8').includes('["runtime"]=true')))return undefined;
 if(directory&&existsSync(join(directory,'art-performance.json'))){
  const pack=JSON.parse(readFileSync(join(directory,'art-performance.json'),'utf8'));
  const rows=Object.values(pack.assets).filter(a=>typeof a.rectangles==='string');
  const max=Math.max(...rows.map(a=>a.count));
  return {renderProfile:'compact-v1',assetCount:75,preciseAssets:0,compactAssets:75,maxLivePools:10,maxShapesPerPool:max,
   maxGroupsPerPool:Math.ceil(max/60),peakDynamicControls:10*(max+Math.ceil(max/60)+1),maxCreatesPerUpdate:64,
   measurement:'offline-allocation-bound-not-official-load',officialImport:'not_run',devices:'not_run'};
 }
 return {
  renderProfile:'geo-icon-v1',assetCount:75,maxLivePools:10,minShapesPerPool:22,medianShapesPerPool:39,maxShapesPerPool:59,
  maxGroupsPerPool:1,totalIconControls:2919,maskedControlsTotal:924,peakDynamicControls:600,maxCreatesPerUpdate:64,
  measurement:'offline-allocation-bound-not-official-load',officialImport:'not_run',devices:'not_run',
 };}

export const readyArtAssetModule='abyss_ready_card_assets';
export function readyArtSourceInputs(root=process.cwd(),{compact=false}={}){return [travelerGeoCardIconsPath,...(compact?performanceInputs(root):[])];}
export function prepareReadyCardAssets({root=process.cwd(),compact=false}={}) {
 const pack=loadTravelerGeoCardIcons(root),assets={};
 for(const [id,row]of Object.entries(pack.cards))assets[id]={cardId:id,runtime:true,renderProfile:pack.renderProfile,
  usesMask:row.usesMask,sourceAssetSha256:row.sourceAssetSha256,rows:row.rows};
 if(compact)for(const [id,a]of Object.entries(loadPerformancePack(root).assets))if(assets[id])assets[id]={cardId:id,runtime:true,renderProfile:'compact-v1',rectangles:a.rectangles,
  rectangleCount:a.count,rectangleEncoding:'xywh-rgb24-hex14',sourcePreviewSha256:a.sha256,
  rectangleSha256:createHash('sha256').update(a.rectangles).digest('hex')};
 return assets;
}
export function writeReadyCardAssets(directory,{root=process.cwd(),prepared}={}) {
 const assets=prepared??prepareReadyCardAssets({root});
 writeFileSync(join(directory,readyArtAssetModule+'.lua'),'-- Frozen reviewed artwork, loaded only after native template binding.\nreturn '+toLua(assets)+'\n');
 return assets;
}

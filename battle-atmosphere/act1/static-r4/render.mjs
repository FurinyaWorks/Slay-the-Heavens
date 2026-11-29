/** Render all variants with the pinned, unmodified BeyondSimulator Host PNG code.
 * No service, MCP connection, editor, runtime gameplay, or written game tree.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const [hostArg,atlasArg,inputArg,outArg]=process.argv.slice(2);
assert(hostArg&&atlasArg&&inputArg&&outArg,'Usage: node render-pinned-host.mjs pinned-source-dir source-atlas-dir variants.ndjson output-dir');
const host=resolve(hostArg),atlas=resolve(atlasArg),out=resolve(outArg);
const sha=b=>createHash('sha256').update(b).digest('hex');
const gitBlob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const pin=JSON.parse(fs.readFileSync(join(host,'source-blobs.json')));
assert.equal(pin.ref,'7fb3af67d6fd775f5662c1ca0d90748cc94d5627');
for(const [name,expect] of Object.entries(pin.map))assert.equal(gitBlob(fs.readFileSync(join(host,name))),expect,name);
const {renderScenePng,flattenScenePaint}=await import(pathToFileURL(join(host,'studio/host-png.js')));
const {canvasBox,computeRect,rectScenePose}=await import(pathToFileURL(join(host,'studio/ui/layout.js')));
const {imageAssetKey}=await import(pathToFileURL(join(host,'studio/assets/catalog.js')));
const {imagePrimitive}=await import(pathToFileURL(join(host,'studio/constants.js')));
const {normalizeImageMeta}=await import(pathToFileURL(join(host,'studio/assets/image-stretch.js')));
const req=createRequire(pathToFileURL(join(host,'studio/host-png.js')));
const {loadImage,createCanvas}=req('@napi-rs/canvas');
const definitions=JSON.parse(fs.readFileSync(join(atlas,'catalogue.json')));
const requireAtlas={106057:'dc2484a8c1dc677deb2f7f28ca33932a83abf7c88ed320d69da903d37c11b963',106095:'6def3884d9f9de3654c673136661ec994be3d63a6520356d9094c2ed4bf7eebb'};
const images=new Map(),imageMetadata=new Map(),assetBytes={};
const fmt='StaticReference',cap=s=>s?.[0]?.toUpperCase()+s?.slice(1);
const vec=(v,d)=>({x:v?.[0]??d[0],y:v?.[1]??d[1]});
const align={left:'Left',centre:'Middle',middle:'Middle',right:'Right',top:'Top',bottom:'Bottom'};
function argb(hex='#FFFFFF',opacity=1){
 const source=hex.replace('#','');
 assert([6,8].includes(source.length),hex);
 const alpha=source.length===8?parseInt(source.slice(6),16):255;
 return ((Math.round(alpha*opacity)<<24)|parseInt(source.slice(0,6),16))>>>0;
}
async function asset(id){
 if(id>=100001&&id<=100006)return;
 const key=imageAssetKey(id,fmt);
 if(images.has(key))return;
 assert.deepEqual(definitions.imageData[id],{id,img:'sprite/'+id+'.png',border:'border/'+id+'.json'},'Unlisted static sprite '+id);
 const png=fs.readFileSync(join(atlas,id+'.png')), border=fs.readFileSync(join(atlas,id+'.json'));
 if(requireAtlas[id])assert.equal(sha(png),requireAtlas[id]);
 const metaRaw=JSON.parse(border), meta=normalizeImageMeta(metaRaw), image=await loadImage(png);
 // PNG is the sprite crop from the CDN, not a generated or authored gradient.
 // Restore native transparent margins for trimmed entries before nine-slice.
 let raster=image;
 if(image.width!==meta.width||image.height!==meta.height){
  const rd=metaRaw.m_RD, crop=rd.textureRect, off=rd.textureRectOffset;
  assert.equal(rd.settingsRaw.packingRotation,'None',id+' packed rotation');
  assert.deepEqual([image.width,image.height],[Math.round(crop.width),Math.round(crop.height)],id+' crop');
  raster=createCanvas(meta.width,meta.height);
  raster.getContext('2d').drawImage(image,off.X,meta.height-off.Y-image.height);
 }
 images.set(key,raster); imageMetadata.set(key,meta);
 assetBytes[id]={pngSha256:sha(png),metadataSha256:sha(border),physical:[image.width,image.height],logical:[meta.width,meta.height],border:meta.border};
}
const buildSource=fs.readFileSync(inputArg);
const scenes=buildSource.toString('utf8').split('\n').filter(l=>l.startsWith('SCENE ')).map(l=>JSON.parse(l.slice(6)));
assert.equal(scenes.length,2);
fs.mkdirSync(out,{recursive:true});
const receipts={renderer:pin.ref,rendererFiles:pin.map,canvasNpmVersion:req('@napi-rs/canvas/package.json').version,atlasCatalogueSha256:sha(fs.readFileSync(join(atlas,'catalogue.json'))),variantsInput:sha(buildSource),frames:[]};
const idSpace=[1,0,0,0, 0,1,0,0, 0,0,1,0];
for(const scene of scenes){
 assert.equal(scene.tree.name,'canvas');
 assert([1280,1560].includes(scene.canvasWidth)&&scene.canvasHeight===720);
 const nodes=[],hierarchy=[];
 const canvas=canvasBox({width:scene.canvasWidth,height:scene.canvasHeight});
 function visit(spec,parent,parentBox,spatial,index){
   assert(['container','image','text'].includes(spec.kind),spec.kind);
   const [x,y,z]=Array.isArray(spec.rotation)?spec.rotation:[0,0,spec.rotation??0];
   const transform={offset:vec(spec.position,[0,0]),size:vec(spec.size,[0,0]),scale:{...vec(spec.scale,[1,1]),z:spec.scale?.[2]??1},
      anchorMin:vec(spec.anchor?.min,[.5,.5]),anchorMax:vec(spec.anchor?.max,[.5,.5]),
      pivot:vec(spec.pivot,[.5,.5]),rotation:{x,y,z}};
   const box=computeRect(parentBox,transform);
   const pose=rectScenePose(box,transform,parent?parentBox:null,spatial);
   const id='n'+nodes.length;
   const node={id,parent,z:index,name:spec.name,kind:spec.kind==='text'?'textbox':spec.kind,
     sourceWidth:box.width,sourceHeight:box.height,matrix:pose.matrix};
   if(spec.kind==='image'){
     const primitive=imagePrimitive(spec.image,fmt);
     assert.notEqual(primitive,'missing',spec.image);
     Object.assign(node,{primitive,imageId:spec.image,imageSource:fmt,imageType:cap(spec.imageType??'basic'),
      imageColor:argb(spec.colour,spec.opacity),fillAmount:spec.fill?.amount??1,fillType:cap(spec.fill?.shape??'horizontal'),
      fillClockwise:spec.fill?.clockwise!==false});
     if(spec.fill?.from)node[{horizontal:'fillHorizontalType',vertical:'fillVerticalType',radial90:'fillRadial90Type'}[spec.fill.shape]??'fillRadialType']=cap(spec.fill.from);
     if(spec.mask) Object.assign(node,{enableMask:true,reverseMaskArea:spec.invertMask===true});
     if(spec.feather?.pixels)Object.assign(node,{enableSoftEdge:true,softEdgeMode:'Pixel',softEdgeWidthX:spec.feather.pixels[0],softEdgeWidthY:spec.feather.pixels[1]});
   }
   if(spec.kind==='text'){
     const t=spec.text;
     Object.assign(node,{text:t.content,fontSize:t.fontSize,adaptiveFontSize:t.autoSize===true,minimumFontSize:t.minFontSize??t.fontSize,
       fontColor:argb(t.colour,t.opacity),bgColor:argb(t.background??'#000000',t.backgroundOpacity??0),
       enableOutline:t.outline===true,outlineColor:argb(t.outlineColour??'#000000',t.outlineOpacity??1),
       horizontalAlignment:align[t.align]??'Middle',verticalAlignment:align[t.valign]??'Middle'});
   }
   nodes.push(node); hierarchy.push({id,parent,name:spec.name});
   const children=Array.isArray(spec.children)?spec.children:[];
   children.forEach((child,i)=>visit(child,id,box,pose.spatial,children.length-1-i));
 }
 visit(scene.tree,null,canvas,idSpace,0);
 const allIds=[...new Set(nodes.filter(n=>n.kind==='image').map(n=>n.imageId))].sort((a,b)=>a-b);
 await Promise.all(allIds.map(asset));
 for(const node of nodes)if(node.primitive==='sprite')assert(images.has(imageAssetKey(node.imageId,fmt)),node.imageId);
 // No default renderer gradient; it is not an authored environment row.
 const style={images,imageMetadata,background:'transparent'};
 const {data}=renderScenePng({nodes},scene.canvasWidth,scene.canvasHeight,style);
 const sceneId=hierarchy.find(x=>x.name==='chapterBattleScene')?.id;
 const owned=(n)=> n.id===sceneId|| (n.parent&&owned(hierarchy[Number(n.parent.slice(1))]));
 const stageOnly=nodes.filter(n=>!owned(hierarchy[Number(n.id.slice(1))]));
 const foreground=renderScenePng({nodes:stageOnly},scene.canvasWidth,scene.canvasHeight,style).data;
 const name=scene.canvasWidth+'-'+scene.name+'.png';
 fs.writeFileSync(join(out,name),data);
 receipts.frames.push({name,sha256:sha(data),variant:scene.name,size:[scene.canvasWidth,scene.canvasHeight],
  paintItems:flattenScenePaint({nodes}).length,atlasIds:allIds,missingAtlas:0,
  invariantForegroundPngSha256:sha(foreground)});
}
assert.equal(new Set(receipts.frames.map(x=>x.invariantForegroundPngSha256)).size,1,'Actors/HUD changed at equal view size');
assert.equal(new Set(receipts.frames.map(x=>x.sha256)).size,2,'Unaffected paint, hidden reference row, or indistinguishable output');
receipts.atlas=assetBytes;
fs.writeFileSync(join(out,'receipt.json'),JSON.stringify(receipts,null,2)+'\n');
console.log(receipts.frames);

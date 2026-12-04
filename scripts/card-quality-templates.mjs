import {buildCardQualityLayers,cardTierGeometry} from './sts-card-reference-profile.mjs';
import {toLua} from './build-lua-data.mjs';

export const cardQualityBindingModule='abyss_card_quality_binding';
export const browserQualityManifest='card-quality-browser-parts.json';
export const qualityTiers=['history','A','B','C'];
const roles=['stsReferenceBack','stsReferenceChrome','nativePlayableRim'];
const suffixes=['Back','Chrome','Rim'];
export const qualityNames=qualityTiers.flatMap(tier=>suffixes.map(suffix=>'AbyssCardQuality'+tier+suffix));
export function validateQualityMaterials({qualityMaterials = false,
  officialAssets = false, nativePageLifecycle = false, refinedReleaseMonsterArt = false} = {}) {
  if (typeof qualityMaterials !== 'boolean') throw new Error('Quality materials must be an explicit boolean');
  if (!qualityMaterials) return false;
  if (officialAssets !== true || nativePageLifecycle !== true || refinedReleaseMonsterArt !== true) {
    throw new Error('Quality materials require official assets, native page lifecycle and refined release monster art');
  }
  return true;
}

const child=(node,name)=>(node.children??node.controls).find(c=>c.name===name);
const legacyHandDecorations=new Set([
  'shadow','plate','roundShadow','roundFrame','roundBody','skin','roleRing','roleMark',
  'typeEdge','typeTag','tagEdge','tagBody','nativeCardBody','nativeRibbon',
  'artWell','nativeBannerRight','nameBand',
]);
function emptyMounts(face,materialRoles){
  for(const role of materialRoles){
    const mount=child(face,role);
    if(!mount?.children?.length)throw Error('Missing authored card material '+face.name+'/'+role);
    mount.children=[];
  }
}

function liftCardMaterial(parent,name,prefix='') {
  const index=parent.children.findIndex(part=>part.name===name);
  const group=parent.children[index];
  if(!group)throw Error('Missing card material group '+parent.name+'/'+name);
  const {name:_,kind,position=[0,0],size,children,...extra}=group;
  // These sibling lists share a centred canvas. Retain all leaf transforms
  // and paint order, and reject any future group state this cannot preserve.
  if(kind!=='container'||position.length!==2||position.some(value=>value!==0)||size.length!==2||
      size.some((value,axis)=>value!==parent.size[axis])||Object.keys(extra).length||
      !children.length||children.some(part=>part.kind!=='image'))
    throw Error('Cannot lift card material group '+parent.name+'/'+name);
  const leaves=prefix?children.map(part=>({...part,name:prefix+part.name})):children;
  parent.children.splice(index,1,...leaves);
}

export function prepareCardQuality(layout,theme) {
  const stage=child(layout,'stage'),battle=child(stage,'battlePanel');
  const reference=theme.officialAssets.stsCardReference;
  reference.geometryByTier=Object.fromEntries(qualityTiers.slice(1).map(tier=>[tier,cardTierGeometry(tier)]));
  const templates=[];
  for(const tier of qualityTiers){
    const geometry=reference.geometryByTier[tier]??reference.geometry;
    const variant={...theme,officialAssets:{...theme.officialAssets,stsCardReference:{...reference,geometry}}};
    const layers=buildCardQualityLayers(variant);
    if(tier!=='history'){
      // Keep the frame that carries visibility and typography transforms.
      const frame=child(layers.stsReferenceChrome,'frame');
      frame.children=frame.children.filter(batch=>batch.children.length>0);
      if(frame.children.length===1)liftCardMaterial(frame,'batch0');
    }
    if(tier==='A'||tier==='B'){
      liftCardMaterial(layers.stsReferenceBack,'body');
      liftCardMaterial(child(layers.stsReferenceChrome,'banner'),'front','front_');
    }
    if(tier==='A'){
      // Quality glow animates the painted outer edge itself. The legacy
      // pulse placeholders have no artwork or quality-glow readers.
      const rim=layers.nativePlayableRim;
      rim.children=rim.children.filter(pulse=>pulse.children.length>0);
    }
    for(const role of roles){
      const material=layers[role];
      // The fixed host supplies the original transform. Only its children move.
      templates.push({name:qualityNames[templates.length],kind:'container',position:[0,0],
        size:[...material.size],children:material.children});
    }
  }
  for(let i=1;i<=10;i++){
    const face=child(battle,'card'+i);
    emptyMounts(face,roles);
    // Hand rendering acquires its reference material before publishing the face.
    // Retain the semantic controls and live handles used by the shared card writers.
    face.children=face.children.filter(control=>{
      if(!legacyHandDecorations.has(control.name))return true;
      if(control.visible!==false)throw Error('Cannot retire visible hand decoration '+face.name+'/'+control.name);
      return false;
    });
  }
  const focus=child(child(child(stage,'deckPanel'),'cardFocus'),'face');
  emptyMounts(focus,roles.slice(0,2));
  return templates;
}

const count=node=>1+(node.children??[]).reduce((sum,child)=>sum+count(child),0);
export function bindCardQuality(rows,occupied,templates) {
  const result={};
  for(const [tierIndex,tier] of qualityTiers.entries()){
    result[tier]=roles.map((role,i)=>{
      const name=qualityNames[3*tierIndex+i],templateIndex=rows[name];
      if(!Number.isSafeInteger(templateIndex)||templateIndex<=0||occupied.filter(id=>id===templateIndex).length!==1)
        throw Error('Missing or aliased card quality template '+name);
      const template=templates.find(tree=>tree.name===name);
      if(!template)throw Error('Missing card material inventory '+name);
      return {role,name,templateIndex,nodes:count(template)};
    });
  }
  return result;
}
export function bindBrowserQuality(partsByTier,indices,occupied,templates) {
  if(!partsByTier)return undefined;
  return Object.fromEntries(qualityTiers.slice(1).map(tier=>{
    const parts=partsByTier[tier];
    if(parts?.length!==5||new Set(parts.map(part=>part.role)).size!==5)throw Error('Incomplete browser material inventory '+tier);
    return [tier,parts.map(part=>{
      const template=templates.find(tree=>tree.name===part.name),templateIndex=indices[part.name];
      if(!template||!Number.isSafeInteger(templateIndex)||templateIndex<=0||occupied.filter(id=>id===templateIndex).length!==1)
        throw Error('Missing or aliased browser material template '+part.name);
      const nodes=count(template);
      if(nodes>72)throw Error('Native deck material creation exceeds its per-frame bound '+part.name);
      return {...part,templateIndex,nodes};
    })];
  }));
}
export const cardQualityBindingSource=(tiers,browser)=>'-- Candidate-local native card material handles.\nreturn '+toLua({
  tiers:tiers??false,...(browser&&{browser}),
})+'\n';

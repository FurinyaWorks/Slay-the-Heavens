import {nodeRoomSceneryNames} from './node-ui-layout.mjs';
import {toLua} from './build-lua-data.mjs';
import {bindOverlayPager,overlayPagerNames} from './deck-ui-layout.mjs';
import {mapRoomTemplate,mapRoomGroupSizes,prepareMapRooms} from './map-ui-layout.mjs';
import {choiceActionRoles,choiceActionStates,choiceActionTemplateName,prepareChoiceActionMaterials} from './character-ui-layout.mjs';
import {potionPopupTemplate} from './potion-popup-material.mjs';
import {bindRunMenuMaterials,isRunMenuMaterial,prepareRunMenuMaterials} from './run-menu-materials.mjs';
import {prepareBattleRewardFaces,rewardFaceTemplateNames} from './battle-reward-face-material.mjs';
import {bindMenuActionMaterials,isMenuActionMaterial,prepareMenuActionMaterials} from './menu-action-materials.mjs';
import {bindExitDialogMaterials,isExitDialogMaterial,prepareExitDialogMaterials} from './exit-dialog-materials.mjs';

export const pageMaterialBindingModule='abyss_page_material_binding';
const groups=[
  {prefix:'AbyssTitleBackground',path:['menuPanel','menuRuinsScene','menuRedBackground']},
  {prefix:'AbyssTitleLogo',path:['menuPanel','v25MainMenu','sts1TitleLogo']},
];
const count=node=>1+(node.children??[]).reduce((sum,child)=>sum+count(child),0);
const child=(node,name)=>(node.children??node.controls).find(item=>item.name===name);
function checkVisual(node){
  if(!['image','container'].includes(node.kind))throw Error('Title scenery must be passive: '+node.name);
  (node.children??[]).forEach(checkVisual);
}
export function prepareTitleMaterials(layout,templates){
  for(const {prefix,path} of groups){
    const mount=path.reduce(child,child(layout,'stage'));
    if(!mount?.children?.length)throw Error('Missing title scene batches: '+path.join('/'));
    for(const [i,batch] of mount.children.entries()){
      if(batch.name!=='batch'+i||batch.kind!=='container'||count(batch)>73)throw Error('Invalid title paint batch '+i);
      checkVisual(batch);
      templates.push({...batch,name:prefix+i});
    }
    mount.children=[];
  }
  prepareMenuActionMaterials(child(layout,'stage'),templates);
}
export function titleMaterialNames(templates){
  return templates.map(t=>t.name).filter(name=>groups.some(g=>name.startsWith(g.prefix)));
}
export function bindTitleMaterials(indices,occupied,templates){
  return groups.map(({prefix,path})=>{
    const batches=templates.filter(t=>t.name.startsWith(prefix)).sort((a,b)=>Number(a.name.slice(prefix.length))-Number(b.name.slice(prefix.length)));
    if(!batches.length)throw Error('Missing title batch set '+prefix);
    const parts=batches.map((template,i)=>{
      const name=template.name,templateIndex=indices[name],nodes=count(template);
      if(name!==prefix+i||nodes<=1||nodes>73||!Number.isSafeInteger(templateIndex)||templateIndex<=0||templateIndex>0xffffffff||
        occupied.filter(id=>id===templateIndex).length!==1)throw Error('Invalid title batch binding '+name);
      return {name,templateIndex,nodes};
    });
    return {path,parts};
  });
}
export const relicShapeTemplate='AbyssRelicArtShape';
export const powerTipTemplate='AbyssBattlePowerTip';
export const rewardBagTemplate='AbyssRewardGoldBag';
const mapEdgeTemplate='AbyssMapEdge';
const mapEdgeGroupSizes=[36,50,40];
const chapterScenePrefix='AbyssChapterSceneBatch';
const chapterScenePath=['battlePanel','chapterBattleScene'];
export const rewardStates=['normal','hover','pressed','disabled'];

export function prepareChapterMaterials(layout,templates){
  const mount=chapterScenePath.reduce(child,child(layout,'stage'));
  const batches=mount.children;
  if(batches.length!==5)throw Error('Unexpected chapter scene batch count');
  for(const [i,batch] of batches.entries()){
    if(batch.name!=='paintBatch'+(i+1)||batch.kind!=='container'||count(batch)>61)
      throw Error('Unexpected chapter scene paint batch '+(i+1));
    checkVisual(batch);
    templates.push({...batch,name:chapterScenePrefix+(i+1)});
  }
  mount.children=[];
  mount.visible=false;
}

export function prepareMapEdges(layout,templates){
  const map=child(child(layout,'stage'),'mapPanel');
  let edge,slot=0;
  const groups=mapEdgeGroupSizes.map((capacity,index)=>{
    const group=child(map,'mapGroup'+(index+1));
    const children=group.children;
    const first=children.findIndex(control=>/^edge\d+$/.test(control.name));
    const batch=children.slice(first,first+capacity);
    if(first<0||batch.length!==capacity||children.filter(control=>/^edge\d+$/.test(control.name)).length!==capacity)
      throw Error('Unexpected map edge layer capacity: '+group.name);
    for(const control of batch){
      if(control.name!=='edge'+(++slot))throw Error('Unexpected map edge order: '+control.name);
      const candidate={...control,name:mapEdgeTemplate};
      edge??=candidate;
      if(JSON.stringify(candidate)!==JSON.stringify(edge))throw Error('Map edge template differs at '+control.name);
    }
    return {group,first,capacity};
  });
  for(const {group,first,capacity} of groups){
    group.children.splice(first,capacity,{name:'edgePool',kind:'container',size:group.size,position:[0,0],children:[]});
  }
  templates.push(edge);
  prepareMapRooms(map,templates);
}
export function prepareRewardMaterials(layout,templates){
  const battle=child(child(layout,'stage'),'battlePanel');
  let material;
  for(const name of ['goldReward','stolenGold']){
    for(const state of rewardStates){
      const icon=child(child(child(battle,name),state),'rewardIcon');
      checkVisual(icon);
      const authored={name:rewardBagTemplate,kind:'container',size:icon.size,children:icon.children};
      if(!material)material=structuredClone(authored);
      if(!authored.children?.length||JSON.stringify(authored)!==JSON.stringify(material))throw Error('Gold bag states differ');
      icon.children=[];
    }
  }
  templates.push(material);
  prepareBattleRewardFaces(battle,templates);
  const layer=child(child(battle,'statusInfo'),'powerTips');
  const tips=layer.children.map((tip,i)=>{
    if(tip.name!=='tip'+(i+1))throw Error('Unexpected battle power tip order');
    return {...tip,name:powerTipTemplate};
  });
  if(tips.length!==48||tips.some(tip=>JSON.stringify(tip)!==JSON.stringify(tips[0])))throw Error('Nonuniform authored power tips');
  templates.push(tips[0]);
  layer.children=[];
  prepareChoiceActionMaterials(child(layout,'stage'),templates);
  prepareRunMenuMaterials(child(layout,'stage'),templates);
  prepareExitDialogMaterials(child(layout,'stage'),templates);
}
export function prepareRelicShapes(layout,templates){
  const stage=child(layout,'stage');
  let shape,pools=0;
  function extract(node){
    const rows=node.children??[];
    if(rows[0]?.name==='shape0'){
      if(rows.length!==16)throw Error('Relic slot capacity changed');
      for(const [i,row] of rows.entries()){
        const material={...row,name:relicShapeTemplate};
        shape??=material;
        if(row.name!=='shape'+i||row.kind!=='image'||row.children?.length||row.raycastTarget!==false||
          JSON.stringify(shape)!==JSON.stringify(material))throw Error('Nonuniform relic slot image');
      }
      node.children=[];pools++;
    }else rows.forEach(extract);
  }
  for(const name of ['relicBar','relicPanel'])extract(child(stage,name));
  const potions=child(child(stage,'battlePanel'),'potionHelp');
  for(const name of ['relicReward1','relicReward2'])extract(child(potions,name));
  if(pools!==38)throw Error('Missing native relic shape pools');
  templates.push(shape);
}
export function pageMaterialNames(templates){
  const choice=Object.keys(choiceActionRoles).flatMap(role=>choiceActionStates.map(state=>choiceActionTemplateName(role,state)));
  return [...titleMaterialNames(templates),...templates.filter(t=>t.name.startsWith(chapterScenePrefix)||isRunMenuMaterial(t.name)||isMenuActionMaterial(t.name)||isExitDialogMaterial(t.name)||
    [relicShapeTemplate,rewardBagTemplate,powerTipTemplate,mapEdgeTemplate,mapRoomTemplate,potionPopupTemplate,
      ...Object.values(rewardFaceTemplateNames),...nodeRoomSceneryNames,...choice,...overlayPagerNames].includes(t.name)).map(t=>t.name)];
}
export function bindPageMaterials(indices,occupied,templates){
  function part(name){
    const template=templates.find(t=>t.name===name),templateIndex=indices[name];
    if(!template||!Number.isSafeInteger(templateIndex)||templateIndex<=0||templateIndex>0xffffffff||
      occupied.filter(id=>id===templateIndex).length!==1)throw Error('Invalid native page material binding '+name);
    return {name,templateIndex,nodes:count(template)};
  }
  const chapter=templates.filter(t=>t.name.startsWith(chapterScenePrefix));
  const pager=templates.filter(t=>overlayPagerNames.includes(t.name)).map(t=>t.name);
  return {groups:bindTitleMaterials(indices,occupied,templates),rewardBag:part(rewardBagTemplate),powerTip:part(powerTipTemplate),relicShape:part(relicShapeTemplate),
    ...(templates.some(t=>t.name===rewardFaceTemplateNames.normal)?{rewardFaces:Object.fromEntries(
      Object.entries(rewardFaceTemplateNames).map(([state,name])=>[state,part(name)]))}:{}),
    ...(pager.length?{overlayPager:bindOverlayPager(part,pager)}:{}),
    ...(chapter.length?{chapterScene:{path:chapterScenePath,parts:Array.from({length:5},(_,i)=>part(chapterScenePrefix+(i+1)))}}:{}),
    choice:Object.entries(choiceActionRoles).map(([role,buttons])=>({role,
      groups:buttons.flatMap(button=>choiceActionStates.map(state=>({
        path:['choicePanel',button,'hit',state,'roundedButtonMount'],parts:[part(choiceActionTemplateName(role,state))],
      }))),
    })),
    ...(templates.some(t=>t.name===potionPopupTemplate)?{potionPopup:part(potionPopupTemplate)}:{}),
    ...(templates.some(t=>isRunMenuMaterial(t.name))?{runMenu:bindRunMenuMaterials(part)}:{}),
    ...(templates.some(t=>isMenuActionMaterial(t.name))?{menuActions:bindMenuActionMaterials(part)}:{}),
    ...(templates.some(t=>isExitDialogMaterial(t.name))?{exitDialog:bindExitDialogMaterials(part)}:{}),
    ...(templates.some(t=>t.name===mapEdgeTemplate)?{mapEdge:{...part(mapEdgeTemplate),groupSizes:mapEdgeGroupSizes,
      ...(templates.some(t=>t.name===mapRoomTemplate)?{room:{...part(mapRoomTemplate),groupSizes:mapRoomGroupSizes,firstGroup:3,hostName:'roomPool'}}:{}),
    }}:{}),
    roomScenery:Object.fromEntries(nodeRoomSceneryNames.map(name=>[name,part(name)]))};
}
export const pageMaterialBindingSource=materials=>'-- Candidate-local passive page materials.\nreturn '+toLua({enabled:!!materials,...(materials??{groups:false})})+'\n';

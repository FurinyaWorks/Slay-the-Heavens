import test from 'node:test';
import assert from 'node:assert/strict';
import {gameLayout} from '../scripts/game-ui-layout.mjs';
import {nativeTheme} from '../scripts/native-ui-theme.mjs';
import {applyOfficialAssets,officialAssetsTheme} from '../scripts/official-assets-layout.mjs';

const child=(node,name)=>(node?.children??node?.controls??[]).find(n=>n.name===name);
function layout(qualityMaterials=false){
 const tree=gameLayout(),theme=officialAssetsTheme(nativeTheme);
 if(qualityMaterials)theme.qualityMaterials=true;
 applyOfficialAssets([tree],theme);return tree;
}
const material=node=>{
 const copy=structuredClone(node);delete copy.name;
 if(copy.text)delete copy.text.content;
 return copy;
};

test('quality HUD keeps the official paint, hit and counter owners without their obsolete backing controls',()=>{
 const old=layout(),current=layout(true);
 const states=entry=>child(child(entry,'open'),'hit').children;
 const count=node=>1+(node.children??[]).reduce((sum,part)=>sum+count(part),0);
 for(const [entry,keep,saved]of [['deckEntry',['count','label','officialBattleHud'],52],['exitEntry',['label','officialBattleHud'],20]]){
  const prior=child(old,entry),after=child(current,entry);
  assert.equal(count(prior)-count(after),saved);
  for(const [i,state] of states(after).entries()){
   const original=states(prior)[i];
   assert.deepEqual(state,{...original,children:original.children.filter(part=>keep.includes(part.name))});
  }
 }
 const original=child(old,'relicBar'),bar=child(current,'relicBar');
 assert.equal(count(original)-count(bar),84);
 assert.deepEqual(bar,{...original,children:original.children.filter(part=>part.name!=='tray').map(part=>
  /^slot\d+$/.test(part.name)?{...part,children:part.children.filter(art=>!['rim','face','more'].includes(art.name))}:part)});
});

test('every run page mounts the complete battle resource component, preserving writer handles',()=>{
 const tree=layout(),battle=child(tree,'battlePanel');
 for(const pageName of ['mapPanel','nodePanel']){
  const page=child(tree,pageName),resources=child(page,'resources')??page;
  for(const [name,source]of [['hpIcon','hpIcon'],['hp','player'],['goldIcon','goldIcon'],['gold','piles']]){
   assert.deepEqual(material(child(resources,name)),material(child(battle,source)),pageName+'/'+name);
  }
 }
});

test('selection, run balance, battle rewards and treasure share the money bag',()=>{
 const tree=layout(),battle=child(tree,'battlePanel');
 const selection=child(child(child(tree,'characterPanel'),'details'),'v25GoldIcon');
 const hud=child(battle,'goldIcon'),bag=child(hud,'bag');
 assert.equal(hud.kind,'container');
 assert.equal(hud.image,undefined);
 assert.deepEqual(child(bag,'mark'),child(selection,'mark'));
 assert.deepEqual(child(bag,'tie'),child(selection,'tie'));
 const compactMaterial=icon=>{
  const copy=material(icon);
  delete copy.position;delete copy.scale;delete copy.visible;
  return copy;
 };
 for(const name of ['goldReward','stolenGold'])for(const state of child(battle,name).children){
  assert.deepEqual(compactMaterial(child(state,'rewardIcon')),compactMaterial(bag),name+'/'+state.name);
 }
 const treasure=child(child(tree,'nodePanel'),'treasureView');
 const rows=treasure.children.filter(node=>/^reward(?:Item\d+)?$/.test(node.name));
 assert(rows.length>1);
 for(const row of rows){
  const icon=child(row,'goldBag');
  assert.equal(icon.visible,false);
  assert.deepEqual(compactMaterial(icon),compactMaterial(bag),row.name);
 }
});

test('blessing, map and reward potion slots mount the same final battle faces in all states',()=>{
 const tree=layout(),battle=child(tree,'battlePanel');
 const management=child(child(child(tree,'potionEntry'),'open'),'hit');
 for(const state of ['normal','hover','pressed','disabled']){
  const host=child(management,state);
  assert.deepEqual(host.scale,[1,1],'management state cannot scale slots a second time');
  for(let i=1;i<=5;i++){
   const button=child(battle,'potion'+i)??child(child(battle,'potionHelp'),'potion'+i);
   const reference=child(button,state),slot=child(host,'slot'+i);
   assert.deepEqual(slot.scale,reference.scale,state+'/'+i+' final scale');
   for(const name of ['emptyShell','filledShell','fireShell','selectedShell','bottle']){
    assert.deepEqual(child(slot,name),child(reference,name),state+'/'+i+'/'+name);
   }
  }
 }
});

test('production potion inventory preserves bottle rendering and drops dormant battle artwork',()=>{
 const tree=layout(true),battle=child(tree,'battlePanel'),entry=child(tree,'potionEntry');
 const management=child(child(entry,'open'),'hit');
 const count=node=>1+(node.children??[]).reduce((sum,part)=>sum+count(part),0);
 for(const state of ['normal','hover','pressed','disabled']){
  const host=child(management,state);
  for(let i=1;i<=5;i++){
   const button=child(battle,'potion'+i)??child(child(battle,'potionHelp'),'potion'+i);
   const reference=child(button,state),slot=child(host,'slot'+i);
   assert.deepEqual(slot.scale,reference.scale);
   assert.deepEqual(slot.size,reference.size);
   assert.deepEqual(child(slot,'bottle'),child(reference,'bottle'));
   const empty=child(reference,'emptyShell');
   assert.deepEqual(child(slot,'emptyShell'),{...empty,children:[child(empty,'dashes')]});
   for(const name of ['selectedShell','filledShell','fireShell']){
    const shell=child(reference,name);
    assert.deepEqual(child(slot,name),{...shell,children:[]});
   }
   assert.equal(count(reference)-count(slot),6);
   assert.equal(child(child(entry,'slot'+i),'hit').kind,'cursorArea');
  }
 }
});

test('formal battle potion and reward roots keep their painted parts and state/input handles',()=>{
 const battle=child(layout(true),'battlePanel'),potions=child(battle,'potionHelp');
 for(let slot=1;slot<=5;slot++){
  const help=child(potions,'potionHelp'+slot);
  const button=child(battle,'potion'+slot)??child(potions,'potion'+slot);
  assert.equal(help.visible,false);
  assert.equal(help.kind,'presetButton');assert.equal(button.kind,'presetButton');
  for(const name of ['normal','hover','pressed','disabled']){
   const state=child(button,name),helpState=child(help,name);
   assert.deepEqual(helpState.children.map(part=>part.name),['plate','label']);
   assert.equal(child(state,'border'),undefined);
   assert.ok(child(state,'plate')&&child(state,'label')&&child(state,'bottle'));
   assert.deepEqual(child(state,'emptyShell').children.map(part=>part.name),['dashes']);
   assert.ok(child(child(child(state,'emptyShell'),'dashes'),'bottleShadow'));
  }
 }
 for(const name of ['goldReward','stolenGold','claimPotion','cardReward','relicReward1','relicReward2','emeraldKeyReward','continue','skip']){
  const button=child(battle,name)??child(potions,name);
  assert.equal(button.kind,'presetButton');
  for(const state of button.children){
   const material=name==='continue'?'v25Flag':name==='skip'?'roundedButton':'stsRewardFace';
   assert.ok(child(state,material)&&child(state,'label'));
   for(const retired of ['border','plate','v25StateChrome'])assert.equal(child(state,retired),undefined);
  }
 }
});

test('battle and noncombat potion popups share compact panel and action tokens',()=>{
 const tree=layout(),battle=child(tree,'battlePanel'),theme=officialAssetsTheme(nativeTheme);
 const popup=child(child(battle,'potionHelp'),'potionPopup');
 assert.deepEqual(child(tree,'potionPanel'),{...popup,name:'potionPanel'});
 assert.equal(popup.isolateNavigation,undefined);
 assert.equal(child(popup,'plate').image,theme.image.rect);
 assert.equal(child(popup,'plate').colour,theme.color.panel);
 assert.equal(child(popup,'border').colour,theme.color.goldDim);
 const use=child(popup,'use'),discard=child(popup,'discard');
 assert.deepEqual(use.size,discard.size);
 assert.ok(discard.position[0]-use.position[0]>use.size[0]);
 const colours=(button,state)=>child(child(button,state),'roundedButton').children.map(layer=>child(layer,'horizontal').colour);
 const palette=theme.officialAssets.actionButton;
 for(const state of ['normal','hover','pressed'])assert.deepEqual(colours(use,state),palette.primary[state]);
 assert.deepEqual(colours(use,'disabled'),palette.disabled);
 const destructive=child(child(child(tree,'exitPanel'),'confirm'),'hit');
 for(const state of ['normal','hover','pressed','disabled'])assert.deepEqual(colours(discard,state),colours(destructive,state));
});

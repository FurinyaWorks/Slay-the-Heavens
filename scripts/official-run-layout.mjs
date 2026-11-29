// The official profile has one composition boundary. Pages own data and layout,
// never a second skin selected by phase. This module only uses pure layouts.
import {applyOfficialNoncombatLayout} from './noncombat-v25-layout.mjs';
import {applyOfficialNeowLayout} from './noncombat-neow-layout.mjs';
import {applyV25MapLayout} from './v25-map-layout.mjs';
import {applyOfficialMapReturnControls} from './official-map-return-controls.mjs';
import {applyV25RewardLayout,styleMerchant,styleEvent} from './v25-node-layout.mjs';
import {officialRunChrome} from './official-battle-hud.mjs';
import {roundedButtonMaterial,roundedButtonState,roundedFramedButton,roundedPresetButton} from './native-rounded-button.mjs';
import {monsterActorTierNames,monsterActorTemplateName} from './monster-art.mjs';
import {applyStsRewardRows} from './sts-reward-row-layout.mjs';

const parts=node=>node?.children??node?.controls??[];
const child=(node,name)=>parts(node).find(part=>part.name===name);
const stage=tree=>child(tree,'stage')??tree;
const walk=(node,visit)=>{visit(node);for(const part of parts(node))walk(part,visit);};
const templates=new Set(['AbyssDeckCard','AbyssBattlePileCard','AbyssReadyCardGroup',
 'AbyssReadyCardImage',monsterActorTemplateName,'AbyssMonsterPower','AbyssSelectionHalfTriangle','AbyssForgeCard',
 ...monsterActorTierNames]);
const composed=new WeakSet();
const retiredPanelImage=107311;
// Existing faces registered by exact owner. Track B removes the remaining legacy
// artwork by owner; new candidates must select a material explicitly.
const existingButtons=[
 /^(?:battlePanel|AbyssBattle\/stage)\/(?:cardReward|claimPotion|continue|goldReward|skip|start|stolenGold|potionHelp\/(?:emeraldKeyReward|potionPopup\/(?:discard|use)|relicReward[12]))$/,
 /^(?:characterPanel\/(?:cancel|confirm|deckView\/close|details\/deckOpen|elements\/element[1-4])|choicePanel\/(?:after|before|confirm|option[12])|(?:deckEntry|potionEntry)\/open|deckPanel\/(?:close|next|previous|sort(?:cost|original|type)|upgradePreview)|exitPanel\/(?:cancel|confirm)|potionPanel\/(?:cancel|discard|use)|relicPanel\/(?:close|next|previous)|runMenu\/(?:abandon|map))\/hit$/,
 /^(?:combatRewards|deckPanel\/deckSort\/(?:cost|original|type)|mapPanel\/previewBack|menuPanel\/(?:continueRun|result\/viewEasterEgg|settle|start|titleQuit)|nodePanel\/(?:back|confirm|pickerView\/matchRetry|treasureView\/take)|pageReveal\/cancel|victoryEasterEgg\/close)$/,
];
const settingsActions={resume:'primary',mainMenu:'secondary',quit:'quiet'};
export function officialButtonRegistration(path){
 const role=path.replace(/^SlayTheAbyss\/(?:stage\/)?/,'');
 const settings=role.match(/^runMenu\/([^/]+)\/hit$/);
 if(settings&&Object.hasOwn(settingsActions,settings[1]))return 'settings';
 if(/^runMenu\/qualityPreference\/(?:balanced|performance)$/.test(role))return 'settings';
 if(existingButtons.some(pattern=>pattern.test(role)))return 'existing';
}
function composeSettings(host,theme){
 const menu=required(host,'runMenu'),c=theme.color;
 const quality=required(menu,'qualityPreference');
 for(const name of ['balanced','performance']){
  const option=required(quality,name),art=required(option,'art');
  const label=required(art,'label'),selected=required(art,'selected');
  const highlight=roundedButtonMaterial('highlight',option.size,[c.goldBright,c.buttonPressedFill]);
  highlight.visible=selected.visible;
  art.children=[roundedButtonMaterial('roundedButton',option.size,[c.line,c.panelRaised]),highlight,label,selected];
 }
 for(const [name,style] of Object.entries(settingsActions)){
  const button=required(menu,name),hit=required(button,'hit');
  for(const state of parts(hit)){
   state.children=state.children.filter(part=>part.name!=='v25Flag');
   const label=required(state,'label');
   label.text.colour=state.name==='disabled'?c.textMuted:style==='quiet'?c.textDim:c.goldBright;
  }
  const normal=style==='primary'?[c.gold,c.panel]:style==='quiet'?[c.panel,c.panel]:[c.line,c.panelRaised];
  roundedPresetButton(hit,theme,{normal});
 }
}

function assertSettings(host){
 const menu=required(host,'runMenu'),quality=required(menu,'qualityPreference');
 for(const name of ['balanced','performance']){
  const option=required(quality,name),art=required(option,'art');
  if(!child(art,'roundedButton')||child(art,'plate'))
   throw Error(`Unregistered official button material: runMenu/qualityPreference/${name}`);
 }
 for(const name of Object.keys(settingsActions)){
  const hit=required(required(menu,name),'hit');
  for(const state of parts(hit))if(!child(state,'roundedButton'))
   throw Error(`Unregistered official button material: runMenu/${name}/${state.name}`);
 }
}

const runRoles=['menuPanel','characterPanel','mapPanel','nodePanel','battlePanel',
 'deckPanel','potionEntry','relicBar','relicPanel'];
function required(node,name){
 const found=child(node,name);
 if(!found)throw Error(`Official run root ${node?.name} missing ${name}`);
 return found;
}
function rootKind(tree){
 if(tree?.name==='SlayTheAbyss')return 'run';
 if(tree?.name==='AbyssBattle')return 'battle';
 if(templates.has(tree?.name))return 'template';
 throw Error('Unregistered official root '+tree?.name);
}
function preflightCard(face){
 for(const role of ['roundFrame','roundShadow','roundBody','skin','costCore','costDisc',
  'roleRing','roleMark','nameBand','nameRule','name','cost','tagEdge','tagBody'])required(face,role);
 for(const role of ['attack','skill','power'])required(required(face,'skin'),role);
}
export function preflightOfficialRoots(trees){
 // Validate the entire batch before any host is changed.
 const roots=new Set();
 for(const tree of trees){
  if(roots.has(tree))throw Error('Duplicate official root '+tree.name);
  roots.add(tree);
  const kind=rootKind(tree),host=stage(tree);
  if(composed.has(tree))throw Error('Official composition already applied: '+tree.name);
  if(['AbyssDeckCard','AbyssBattlePileCard'].includes(tree.name))preflightCard(required(tree,'face'));
  if(kind==='run')for(const role of runRoles)required(host,role);
  if(kind!=='template'){
   const battle=kind==='run'?child(host,'battlePanel'):host;
   for(const role of ['topBar','card1','rewardStage','rewardList','endTurn'])required(battle,role);
   preflightCard(child(battle,'card1'));
  }
  walk(tree,node=>{
   if(['nativeCardBody','officialRunBar','v25MapPaper'].includes(node.name))
    throw Error('Official composition already applied: '+tree.name+'/'+node.name);
   if(child(node,'roundFrame')||child(node,'skin')||child(node,'costDisc'))preflightCard(node);
  });
 }
}
export function finishOfficialComposition(trees){
 assertOfficialRunContracts(trees);
 for(const tree of trees)composed.add(tree);
}
function roundRunActions(host,theme){
 const c=theme.color,secondary={normal:[c.goldDim,c.panelRaised]},primary={normal:[c.gold,c.panel]};
 const cancel={tone:'cancel'};
 const panels={
  deckPanel:{close:secondary,upgradePreview:secondary,previous:secondary,next:secondary},
  potionPanel:{cancel:secondary,use:primary,discard:secondary},
  choicePanel:{confirm:primary,before:secondary,after:secondary,option1:secondary,option2:secondary},
  relicPanel:{close:secondary,previous:secondary,next:secondary},
  runMenu:{map:secondary,abandon:cancel},
  exitPanel:{cancel:secondary,confirm:cancel},
 };
 const deck=required(host,'deckPanel');
 for(const [name,frame] of Object.entries(theme.layout.deckView.browser.footer)){
  const control=required(deck,name);
  control.position=frame.slice(0,2);control.size=frame.slice(2);
 }
 for(const [panel,actions] of Object.entries(panels))for(const [name,style] of Object.entries(actions)){
  roundedPresetButton(required(required(required(host,panel),name),'hit'),theme,style);
 }
 const grid=required(deck,'pileGrid'),viewport=theme.layout.deckView.pileViewport;
 grid.position=viewport.slice(0,2);grid.size=viewport.slice(2);
 const node=required(host,'nodePanel');
 for(const button of [required(node,'back'),required(node,'confirm'),required(required(node,'treasureView'),'take')]){
  roundedFramedButton(button,theme);
 }
}
function roundPotionActions(battle,theme){
 const popup=required(required(battle,'potionHelp'),'potionPopup'),c=theme.color;
 const use=required(popup,'use'),discard=required(popup,'discard');
 roundedPresetButton(use,theme);
 roundedButtonState(required(use,'disabled'),use.size,[c.line,c.panel]);
 roundedPresetButton(discard,theme,{tone:'cancel'});
}

export function composeOfficialRun(tree,theme){
 const kind=rootKind(tree);
 if(kind==='run'){
  applyOfficialNoncombatLayout(tree,theme);
  styleEvent(required(child(stage(tree),'nodePanel'),'eventView'),theme);
  applyOfficialNeowLayout(tree,theme);
  const node=child(stage(tree),'nodePanel'),shop=child(node,'shopView');
  const merchant=required(node,'merchant');
  styleMerchant(merchant,theme);
  theme.layout.nativeNode.shop.columns.forEach((x,i)=>{
   required(shop,'card'+(i+1)).position[0]=x;
   required(shop,'price'+(i+1)).position[0]=x;
  });
  applyV25MapLayout(tree,theme);
  applyOfficialMapReturnControls(child(stage(tree),'mapPanel'),child(stage(tree),'characterPanel'),theme);
  roundRunActions(stage(tree),theme);
  composeSettings(stage(tree),theme);
 }
 if(kind!=='template'){
  applyV25RewardLayout(tree,theme);
  applyStsRewardRows(tree,theme);
  roundPotionActions(kind==='run'?required(stage(tree),'battlePanel'):stage(tree),theme);
 }
 if(kind==='run')officialRunChrome(tree,theme);
}

const cardRoles=['nativeCardBody','nativeRibbon','nativeCostOrb','tagEdge','tagBody','stsReferenceBack','stsReferenceChrome','stsReferenceCost'];
function cardMaterial(face){
 return JSON.stringify(cardRoles.map(role=>required(face,role)));
}
export function assertOfficialRunContracts(trees){
 let cardReference;
 for(const tree of trees){
  const kind=rootKind(tree),host=stage(tree);
  if(['AbyssDeckCard','AbyssBattlePileCard'].includes(tree.name))required(required(tree,'face'),'nativeCardBody');
  walk(tree,node=>{
   if(node.kind==='image'&&node.image===retiredPanelImage)
    throw Error(`Retired ornate panel in ${tree.name}/${node.name}`);
   if(!child(node,'roundFrame')&&!child(node,'nativeCardBody'))return;
   required(node,'costDisc');
   const material=cardMaterial(node);
   if(cardReference===undefined)cardReference=material;
   else if(material!==cardReference){const a=JSON.parse(material),b=JSON.parse(cardReference);throw Error('Shared card material drift: '+tree.name+'/'+node.name+' '+cardRoles.filter((_,i)=>JSON.stringify(a[i])!==JSON.stringify(b[i])).join(','));}
  });
  if(kind!=='run')continue;
  assertSettings(host);
  for(const role of runRoles)required(host,role);
  const battle=child(host,'battlePanel'),bar=required(battle,'topBar');
  const source=structuredClone(bar);source.name='officialRunBar';
  source.children=parts(source).filter(part=>!['battleRoute','floorIcon'].includes(part.name));
  walk(source,node=>{
   if(['cursorArea','presetButton'].includes(node.kind))throw Error('Shared run bar duplicates input ownership');
  });
  for(const role of ['mapPanel','nodePanel']){
   const page=child(host,role),bars=parts(page).filter(part=>part.name==='officialRunBar');
   if(bars.length!==1||JSON.stringify(bars[0])!==JSON.stringify(source))
    throw Error('Shared run bar drift: '+role);
   const index=parts(page).indexOf(bars[0]);
   const backdrop=role==='mapPanel'?'v25MapPaper':'backdrop';
   if(index<=parts(page).findIndex(part=>part.name===backdrop))
    throw Error('Shared run bar covered by background: '+role);
   const after=role==='mapPanel'?['resources',...parts(page).filter(n=>/^mapGroup/.test(n.name)).map(n=>n.name)]
    :['title','hpIcon','hp','goldIcon','gold'];
   for(const name of after)if(parts(page).findIndex(n=>n.name===name)<=index)
    throw Error('Shared run resource covered by bar: '+role+'/'+name);
   if(role==='nodePanel')for(const name of ['eventView','pickerView','shopView','campView','treasureView','roomEffect'])
    if(parts(page).findIndex(n=>n.name===name)>=index)throw Error('Shared run bar covered by room: '+name);

  }
 }
}

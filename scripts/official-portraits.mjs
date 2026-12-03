import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {toLua} from './build-lua-data.mjs';
import {createRequire} from 'node:module';
import {isLightweightProfile,lightweightInventory,boundedPortraitSource} from './lightweight-2d-profile.mjs';
import {v25Theme} from './v25-layout.mjs';
import {v25PortraitRuntimeProfile} from './v25-portrait-profile.mjs';
import {lightweightAssets} from './art/lightweight-2d-assets.mjs';
import {lumineSelectionBackground,lumineSelectionPath} from './lumine-selection-background.mjs';

export const portraitModule='abyss_traveler_portrait_assets';
export const approvedBattleIdlePath='art/characters/traveler-geo/idle-approved-v1/native-idle-210.json';
const approvedIdleSource='art/characters/traveler-geo/idle-approved-v1/lumine_static_approved.png';
const approvedIdleGif='art/characters/traveler-geo/idle-approved-v1/lumine_idle_approved.gif';
export function approvedBattleIdle(root=process.cwd()){
 const bytes=readFileSync(join(root,approvedBattleIdlePath),'utf8').replaceAll('\r\n','\n');
 if(createHash('sha256').update(bytes).digest('hex')!=='caa7505c9485ae46555c130088c7d486542865c4ae694090935843d5e0b41af5')throw Error('Approved Lumine idle data changed');
 const data=JSON.parse(bytes);
 if(data.sourceSha256!=='32830a9ab3f0b181202205bba59447efe660ce3225ab26f32943c54753a105de'
  ||data.renderProfile!=='approved-idle-v1'||data.width!==210||data.height!==192||data.count!==7303||data.rows.length!==7303
  ||data.bandByRow.length!==7303||data.bands.length!==18||data.period!==2.2)throw Error('Invalid approved Lumine idle identity');
 // Match the approved GIF's twenty 110ms source poses on the same 2.2s loop.
 // The existing renderer already supports this cadence; static rows stay exact.
 return {...data,samplesPerCycle:20};
}
export const approvedBattleNativePath='art/characters/traveler-geo/portraits/battle133/lumine-native-v1.json';
const approvedBattleNativeSha='a0c792109a74f71be0a52d9a59f39828e1d4818ce8d1bba915606b984d89f831';
export function approvedBattleNative(root=process.cwd()){
 const bytes=readFileSync(join(root,approvedBattleNativePath),'utf8').replaceAll('\r\n','\n');
 if(hash(bytes)!==approvedBattleNativeSha)throw Error('Approved Lumine battle drawing changed');
 const data=JSON.parse(bytes);
 if(data.renderProfile!=='lowpoly-v1'||data.width!==133||data.height!==133||data.count!==464||data.rows.length!==464
  ||data.rows.some(r=>r.length!==20||r.some(n=>!Number.isFinite(n))||![100001,100002,100003].includes(r[0])))
  throw Error('Invalid approved Lumine battle drawing');
 return {...data,jsonSha256:approvedBattleNativeSha};
}
function approvedNativeInventory(){
 const data=approvedBattleNative();
 return {asset:'traveler-geo/portraits/lumine-native-v1',images:data.count,groups:8,pages:1,
  sourceSha256:data.sourceSha256,jsonSha256:data.jsonSha256,motion:'shared-actor-root-only',
  officialCapacity:'not_measured',devicePerformance:'not_run'};
}
const base='art/characters/traveler-geo/portraits';
const assets=[
 {kind:'avatar96',count:4822,width:96,display:32,runtime:'c30551e1fed1cd7f18c61b67fe0ad0cd6e52c61bfa6ae937ccd9e4c90e7f72bb',json:'93bcf4303d370f7faac2b8289146acfe655bae6dced0abf5257e407d69f748ef'},
 {kind:'battle133',count:4315,width:133,display:400/3,runtime:'ae2161957033d688b1bed1c7ab2ad2891d5f7bf5e34b291f9ecaef7cfa11f880',json:'f8a7af7b079aa5bbb7e16b502b222f1fd7dbfaa2c30f6eef1bf0d76af0a0a248'},
];
const licensePath=`${base}/avatar96/LICENSE-runtime-MIT.txt`;
const selectionBudgetPath='art/performance/selection-budget-v1.json';
export const ineffaSelectionPath='art/characters/defect-ineffa/selection/ineffa-selection-fg.json';
const ineffaSelectionSha='23c8f9a93821661963821be1f2c32a5b32ba4238df252d5f031267178196b280';
const ineffaSelectionSourceSha='e88faca14b445cad7366f3ae5b9fad8e4ffd9b793c3dfccddb43b496f38cce27';
export function ineffaSelectionForeground(root=process.cwd()){
 const bytes=readFileSync(join(root,ineffaSelectionPath),'utf8').replaceAll('\r\n','\n');
 if(hash(bytes)!==ineffaSelectionSha)throw Error('Approved Ineffa selection foreground changed');
 const data=JSON.parse(bytes);
 if(data.renderProfile!=='lowpoly-v1'||data.width!==1280||data.height!==720||data.count!==1121||data.rows.length!==1121
  ||data.cache!==true||data.runtimeV2!==true||data.transparent!==true||data.sourceSha256!==ineffaSelectionSourceSha
  ||data.rows.some(r=>r.length!==21||r.some(n=>!Number.isFinite(n))||![100001,100002,100003].includes(r[0])||(r[20]!==0&&r[20]!==1)))
  throw Error('Invalid approved Ineffa selection foreground');
 return {width:data.width,height:data.height,count:data.count,rows:data.rows,revealWithNext:data.revealWithNext,
  root:data.root,renderProfile:data.renderProfile,cache:true,runtimeV2:true,transparent:true,
  sourceSha256:data.sourceSha256,jsonSha256:ineffaSelectionSha};
}
export const ineffaBattleNativePath='art/characters/defect-ineffa/battle133/ineffa-battle-native-v1.json';
const ineffaBattleNativeSha='ec881b0e20a898465c136ec36ae0ac919247678da7de1002bee610741ad809fd';
const ineffaBattleSourceSha='2ec523a081ccfdc3b6840701ccff4dc13ffe86d7aae5b202c1fba7db04444ccd';
export function ineffaBattleNative(root=process.cwd()){
 const bytes=readFileSync(join(root,ineffaBattleNativePath),'utf8').replaceAll('\r\n','\n');
 if(hash(bytes)!==ineffaBattleNativeSha)throw Error('Approved Ineffa battle drawing changed');
 const data=JSON.parse(bytes);
 if(data.renderProfile!=='lowpoly-v1'||data.width!==133||data.height!==133||data.count!==499||data.rows.length!==499
  ||data.cache!==true||data.runtimeV2!==true||data.transparent!==true||data.sourceSha256!==ineffaBattleSourceSha
  ||data.rows.some(r=>r.length!==21||r.some(n=>!Number.isFinite(n))||![100001,100002,100003].includes(r[0])||(r[20]!==0&&r[20]!==1)))
  throw Error('Invalid approved Ineffa battle drawing');
 return {width:data.width,height:data.height,count:data.count,rows:data.rows,revealWithNext:data.revealWithNext,
  root:data.root,renderProfile:data.renderProfile,cache:true,runtimeV2:true,transparent:true,
  sourceSha256:data.sourceSha256,jsonSha256:ineffaBattleNativeSha};
}
export const ineffaSlotIconPath='art/characters/defect-ineffa/slot/ineffa-slot-icon.json';
export const portraitInputs=[...assets.flatMap(a=>['runtime-no-snapshot.lua','native-art.json'].map(f=>`${base}/${a.kind}/${f}`)),licensePath,selectionBudgetPath,
 `${base}/avatar96/preview-native-1x.png`,`${base}/battle133/preview-native-1x.png`,'art/lowpoly-select/select-lowpoly.json',
 approvedBattleNativePath,approvedBattleIdlePath,approvedIdleSource,approvedIdleGif,
 ineffaSelectionPath,ineffaBattleNativePath,ineffaSlotIconPath];
const hash=b=>createHash('sha256').update(b).digest('hex');
export function selectionBudget(root=process.cwd()) {
 const bytes=readFileSync(join(root,selectionBudgetPath));
 if(hash(bytes)!=='df3b34983dafd051842c820e6c7bf0931926fccba00fce0cc8873cab0f803b82')throw Error('Selection budget data changed');
 const pack=JSON.parse(bytes);
 for(const [id,width,count]of [['avatar96',96,457],['selection133',133,1940]]) {
  const a=pack.assets[id];
  if(a.width!==width||a.count!==count||a.rows.length!==count||hash(readFileSync(join(root,a.source)))!==a.sourceSha256
   ||a.rows.some(r=>r.length!==18||r.some(n=>!Number.isFinite(n))||r[0]!==100001||r[3]<=0||r[4]<=0||r[13]!==0
    ||r.slice(14).some(n=>n<0||n>255)||Math.abs(r[1])+r[3]/2>width/2||Math.abs(r[2])+r[4]/2>width/2))throw Error('Invalid selection budget '+id);
 }
 return pack;
}
function license(root) {
 const bytes=readFileSync(join(root,licensePath));
 if(hash(bytes)!=='b5f34362abd2e8c31b7a7bc62c2977f158faa4cd78b17ef7c197fb464e56a6ef')throw Error('Frozen portrait runtime license changed');
 return bytes.toString('utf8');
}
const selectedAssets=({selectionAvatar=true,battlePortrait=true}={})=>assets.filter(a=>a.kind==='avatar96'?selectionAvatar:battlePortrait);
export function portraitSourceInputs(options={}) {
 const selected=selectedAssets(options);if(!selected.length)return [];
 const ineffa=options.ineffaCharacter===true;
 return [...selected.flatMap(a=>['runtime-no-snapshot.lua','native-art.json'].map(f=>`${base}/${a.kind}/${f}`)),licensePath,
  ...(selected.some(a=>a.kind==='battle133')?[approvedBattleNativePath,...(ineffa?[ineffaBattleNativePath]:[])]:[]),
  ...(selected.some(a=>a.kind==='avatar96')?[selectionBudgetPath,`${base}/avatar96/preview-native-1x.png`,`${base}/battle133/preview-native-1x.png`,lumineSelectionPath,...(ineffa?[ineffaSelectionPath,ineffaSlotIconPath]:[])]:[])];
}
export function portraitSources(root=process.cwd(),options) {
 const selected=selectedAssets(options);if(selected.length)license(root);
 return selected.map(a=>{
  const path=`${base}/${a.kind}/runtime-no-snapshot.lua`,bytes=readFileSync(join(root,path));
  if(hash(bytes)!==a.runtime||hash(readFileSync(join(root,`${base}/${a.kind}/native-art.json`)))!==a.json)
   throw Error(`Frozen portrait input changed: ${a.kind}`);
  const source=bytes.toString('utf8'),start=source.indexOf('local ROOT = '),end=source.indexOf('\nlocal created = {}');
  if(start<0||end<=start)throw Error(`Missing frozen portrait literal block: ${a.kind}`);
  const literals=source.slice(start,end);
  return {...a,literals};
 });
}
// menuBackground: bottom-most low-poly scene slot (select + combat). First drawn = behind every
// hand/monster/HUD control; no existing stacking order changes. Absent when the flag is off.
export const lowpolySceneHost='lowpolyScene';
export function attachLowpolyScenes(layout,{menuBackground=false}={}) {
 if(!menuBackground)return;
 const stage=layout.controls.find(c=>c.name==='stage');
 const panel=n=>{const c=stage?.children?.find(c=>c.name===n);if(!c)throw Error(`Missing scene parent ${n}`);return c;};
 const host=()=>({name:lowpolySceneHost,kind:'container',position:[0,0],size:[1280,720],visible:false,children:[]});
 const select=panel('characterPanel'),battle=panel('battlePanel'),menu=stage?.children?.find(c=>c.name==='menuPanel');
 // Pan 2026-10-31：首页铺我们自己的低多边形几何地景（同一份 lowpolyLand），盖在纯色底之上、标题之下。
 if(menu&&!menu.children.some(c=>c.name===lowpolySceneHost)){
  const at=menu.children.findIndex(c=>c.name==='lowpolyVeil');
  // Low-poly triangles can project a few units past the menu veil. Trim only
  // the exterior: opaque background-colour strips hide those unshaded slivers
  // without changing the landscape, content scale, or shared full-screen bleed.
  const backdrop=menu.children.find(c=>c.name==='backdrop');
  const [w,h]=menu.size,bleed=400;
  const edges=[-1,1].map((side,i)=>({name:i?'sceneEdgeRight':'sceneEdgeLeft',kind:'image',
   position:[side*(w/2+bleed/2),0],size:[bleed,h],image:backdrop.image,colour:backdrop.colour}));
  menu.children.splice(at<0?1:at,0,host(),...edges);
 }
 if([select,battle].some(p=>p.children.some(c=>c.name===lowpolySceneHost)))throw Error('Scene hosts already attached');
 select.children.splice(select.children.findIndex(c=>c.name==='border'),0,host());
 battle.children.unshift(host());
}
export function attachOfficialPortraits(layout,{selectionAvatar=true,battlePortrait=true}={}) {
 if(!selectionAvatar&&!battlePortrait)return;
 const stage=layout.controls.find(c=>c.name==='stage');
 const child=(p,n)=>{const c=p?.children?.find(c=>c.name===n);if(!c)throw Error(`Missing portrait parent ${n}`);return c;};
 if(selectionAvatar){
  const selection=child(stage,'characterPanel'),traveler=child(selection,'traveler');
  if(traveler.children.some(c=>c.name==='officialAvatar'))throw Error('Portrait hosts already attached');
  const bust=child(child(child(traveler,'hit'),'normal'),'bust');
  traveler.children.push({name:'officialAvatar',kind:'container',position:[...bust.position],size:[96,96],scale:[bust.size[0]/96,bust.size[0]/96],visible:false,children:[]});
  const details=child(selection,'details'),frame=child(details,'portraitFrame');
  const position=[frame.position[0],frame.position[1]-(frame.size[1]-frame.size[0])/2];
  details.children.splice(details.children.findIndex(c=>c.name==='portraits')+1,0,
   {name:'officialSelectionFigure',kind:'container',position,size:[133,133],scale:[frame.size[0]/133,frame.size[0]/133],visible:false,children:[]});
 }
 if(battlePortrait){
  const hero=child(child(stage,'battlePanel'),'hero');
  if(hero.children.some(c=>c.name==='officialFigure'))throw Error('Portrait hosts already attached');
  const index=hero.children.findIndex(c=>c.name==='portrait');
  hero.children.splice(index+1,0,{name:'officialFigure',kind:'container',position:[0,0],size:[133,133],scale:[(400/3)/133,(400/3)/133],visible:false,children:[]});
 }
}
function validIndex(index,allowUnbound=false) {
 return Number.isSafeInteger(index)&&index>=(allowUnbound?0:1)&&index!==100001;
}
// Breakthrough low-poly select look (art/lowpoly-select). Emitted only for the flag that owns it:
// selectionAvatar -> lowpolyHero, cards -> lowpolyCardFan (premium frames + illustrations).
export const lowpolySelectPath='art/lowpoly-select/select-lowpoly.json';
export function portraitRuntimeInputs(flags={}) {
 return [...portraitSourceInputs(flags),...(flags.selectionAvatar||flags.cards||flags.menuBackground?[lowpolySelectPath]:[])];
}
function lowpolyInventory(source,{officialSelectionSource}={}) {
 if(!/\blowpoly(?:Hero|CardFan|Land|Lumine)=/.test(source))return [];
 const luaparse=createRequire(import.meta.url)('luaparse');
 const table=luaparse.parse(source,{ranges:true}).body.find(n=>n.type==='ReturnStatement')?.arguments[0];
 if(officialSelectionSource!==undefined){
  const selected=table?.fields?.filter(field=>field.key?.name==='lowpolyLumine')??[];
  if(table?.fields?.some(field=>field.type!=='TableKeyString')
   ||selected.length!==1||source.slice(...selected[0].range)!==officialSelectionSource)
   throw Error('Unsupported official selection schema; read historical candidates with their pinned producer');
 }
 const rows=[];
 for(const field of table?.fields??[]) {
  const name=field.key?.name;
  if(!['lowpolyHero','lowpolyCardFan','lowpolyLand','lowpolyLumine'].includes(name))continue;
  const fields=field.value.fields;
  const value=key=>fields.find(f=>f.key?.name===key||f.key?.raw===`"${key}"`)?.value;
  const count=value('count')?.value,images=value('rows')?.fields;
  if(!Number.isSafeInteger(count)||count<1||images?.length!==count||images.some(f=>f.type!=='TableValue'))throw Error('Invalid low-poly inventory count: '+name);
  rows.push({asset:name,images:count,groups:Math.ceil(count/60),pages:Math.ceil(count/3600),instances:name==='lowpolyLand'?(source.includes('v25SceneOwnerCount=1')?1:3):1,hosts:name==='lowpolyCardFan'?1:0});
 }
 return rows;
}
function combineInventory(inventory,lowpoly) {
 if(!lowpoly.length)return inventory;
 const assets=[...(inventory?.assets??[]).filter(a=>a.asset!=='traveler-geo/portraits/selection133'&&!lowpoly.some(b=>b.asset===a.asset)),...lowpoly];
 return {...inventory,renderProfile:'lowpoly-mixed-v1',assets,instances:assets.reduce((n,a)=>n+(a.instances??1),0),batchSize:64,
  ...(lowpoly.some(a=>a.asset==='lowpolyHero')?{selectionUses:'lowpolyHero'}:{}),
  peakDynamicControls:assets.reduce((n,a)=>n+(a.images+a.groups+a.pages)*(a.instances??1)+(a.hosts??0),0),
  maxDirectDynamicChildren:60,officialCapacity:'not_measured',measurement:'offline-runtime-control-contract-not-official-capacity',devicePerformance:'not_run'};
}
export function lowpolySelectLiterals(root=process.cwd(),{selectionAvatar=false,cards=false,menuBackground=false}={}) {
 if(!selectionAvatar&&!cards&&!menuBackground)return [];
 const bytes=readFileSync(join(root,lowpolySelectPath)),data=JSON.parse(bytes),sha=createHash('sha256').update(bytes).digest('hex');
 const asset=(name,a)=>`${name}=${toLua({rows:a.rows.map(r=>[r[0],r[1],r[2],r[3],r[4],.5,.5,.5,.5,.5,.5,1,1,r[7],r[8],r[9],r[10],r[11],r[5],r[6]]),
  width:a.width,height:a.height,count:a.rows.length,renderProfile:'lowpoly-v1',cache:true,jsonSha256:sha,sourceSha256:data.sourceSha256,
  root:[0,0,a.width,a.width,.5,.5,.5,.5,.5,.5,1,1,0]})}`;
 return [...(selectionAvatar?[asset('lowpolyHero',data.hero)]:[]),...(cards?[asset('lowpolyCardFan',data.cardFan)]:[]),
  ...(menuBackground?[asset('lowpolyLand',data.land)]:[])];
}
export function writePortraitModule(directory,{root=process.cwd(),imageTemplateIndex=0,containerTemplateIndex=0,selectionHalfImageTemplateIndex=0,selectionAvatar=true,battlePortrait=true,cards=false,menuBackground=false,v25BattleChrome=false,officialAssets=false,ineffaCharacter=false}={}) {
 if(typeof v25BattleChrome!=='boolean'||v25BattleChrome&&selectionAvatar!==battlePortrait)throw Error('V25 portraits require paired selection and battle source assets');
 if(!validIndex(imageTemplateIndex,true)||!validIndex(containerTemplateIndex,true))throw Error('Invalid portrait templateIndex');
 if(officialAssets&&selectionAvatar&&imageTemplateIndex!==0&&(!validIndex(selectionHalfImageTemplateIndex)||selectionHalfImageTemplateIndex===imageTemplateIndex))throw Error('Official selection requires a distinct half-triangle templateIndex');
 if(isLightweightProfile(directory)){
  if(!selectionAvatar||!battlePortrait||!menuBackground||cards)throw Error('Bounded 2D requires fixed experiment art flags');
  const source=boundedPortraitSource(imageTemplateIndex,containerTemplateIndex);
  writeFileSync(join(directory,`${portraitModule}.lua`),source);return source;
 }
 const lowpoly=lowpolySelectLiterals(root,{selectionAvatar:selectionAvatar&&!v25BattleChrome&&!officialAssets,cards:cards&&!officialAssets,menuBackground});
 if(v25BattleChrome&&menuBackground)lowpoly.push('v25SceneOwnerCount=1');
 if(!selectionAvatar&&!battlePortrait){const source=lowpoly.length?`-- Disabled portraits; low-poly select fan / scene backgrounds only.\nreturn {imagePrefabId=${imageTemplateIndex},containerPrefabId=${containerTemplateIndex},\n${lowpoly.join(',\n')}\n}\n`:'-- Disabled optional drawings.\nreturn {imagePrefabId=0,containerPrefabId=0}\n';writeFileSync(join(directory,`${portraitModule}.lua`),source);return source;}
 const compactPath=join(directory,'art-performance.json');
 const compact=existsSync(compactPath)?JSON.parse(readFileSync(compactPath,'utf8')):null;
 const runtimeV2=existsSync(join(directory,'art-render-v2.json'));
 const budget=selectionAvatar&&(runtimeV2||!battlePortrait)&&!compact?selectionBudget(root):null;
 const budgetLiteral=(a,asset)=>toLua({root:[0,0,a.width,a.width,.5,.5,.5,.5,.5,.5,1,1,0],rows:asset.rows,width:a.width,count:asset.count,
  display:a.display,sourceSha256:a.runtime,jsonSha256:a.json,renderProfile:'selection-budget-v1',runtimeV2:true,cache:true,rectanglesOnly:true});
 const data=portraitSources(root,{selectionAvatar,battlePortrait:battlePortrait&&!officialAssets}).map(a=>{
  if(budget&&a.kind==='avatar96')return `${a.kind}=${budgetLiteral(a,budget.assets.avatar96)}`;
  if(compact){const asset=compact.assets[a.kind];return `${a.kind}=${toLua({root:[0,0,a.width,a.width,.5,.5,.5,.5,.5,.5,1,1,0],rows:asset.rows,width:a.width,count:asset.count,display:a.display,sourceSha256:a.runtime,jsonSha256:a.json,renderProfile:'compact-v1',sourcePreviewSha256:asset.sha256})}`;}
  return `${a.kind}=(function()\n${a.literals}\nreturn {root=ROOT,rows=ELEMENTS,width=${a.width},count=${a.count},display=${a.display},sourceSha256='${a.runtime}',jsonSha256='${a.json}'${runtimeV2?',runtimeV2=true,cache=true,rectanglesOnly=true':''}}\nend)()`;
 });
 if(budget&&!v25BattleChrome&&!officialAssets)data.push(`selection133=${budgetLiteral(assets[1],budget.assets.selection133)}`);
 data.push(...lowpoly);
 // Selection keeps its bounded temporary actor. Full-body literals remain
 // available to other profiles; official combat uses the approved native drawing below.
 if(officialAssets&&(selectionAvatar||battlePortrait))data.push(`battlePixel=${toLua(lightweightAssets().battle133)}`);
 if(officialAssets&&selectionAvatar){
  data.push("selectionUses='lowpolyLumine'",`selectionHalfImagePrefabId=${selectionHalfImageTemplateIndex}`,`lowpolyLumine=${toLua(lumineSelectionBackground(root))}`);
  if(ineffaCharacter===true)data.push(`selectionVariants=${toLua([{id:'defect',host:'ineffaSelectionForeground',opaqueBackdrop:false,drawing:ineffaSelectionForeground(root)}])}`);
 }
 // One approved combat figure per playable character. The temporary pixel remains selection-only;
 // missing or changed approved geometry is a build error, never a fallback.
 if(officialAssets&&battlePortrait){
  if(!selectionAvatar)data.push(`selectionHalfImagePrefabId=${selectionHalfImageTemplateIndex}`);
  data.push('battlePortraitEnabled=true',`battleApprovedNative=${toLua(approvedBattleNative(root))}`);
  if(ineffaCharacter===true)data.push(`battleVariants=${toLua([{id:'defect',drawing:ineffaBattleNative(root)}])}`);
 }
 if(v25BattleChrome){
  const theme=v25Theme(JSON.parse(readFileSync(join(root,'data/presentation/ui_theme.json'),'utf8')));
  data.push(`v25PortraitProfile=${toLua(v25PortraitRuntimeProfile(theme))}`);
 }
 const source=`--[=[
${license(root)}]=]
-- Frozen portrait literal bytes; no original synchronous OnStart/exporter included.\n-- Native property sequence is derived from Primitive's MIT runtime (2026 LiuL).\nreturn {imagePrefabId=${imageTemplateIndex},containerPrefabId=${containerTemplateIndex},\n${data.join(',\n')}\n}\n`;
 writeFileSync(join(directory,`${portraitModule}.lua`),source,'utf8');return source;
}
export function bindPortraitTemplates(directory,result,options={}) {
 const imageTemplateIndex=result?.image?.templateIndex,containerTemplateIndex=result?.container?.templateIndex;
 if(!validIndex(imageTemplateIndex)||!validIndex(containerTemplateIndex))throw Error('MCP did not return valid portrait image/container templateIndex');
 return writePortraitModule(directory,{...options,imageTemplateIndex,containerTemplateIndex,selectionHalfImageTemplateIndex:result.half?.templateIndex??0});
}
function inventoryRows(selectionAvatar,battlePortrait,budget,v25) {
 const rows=[];
 if(selectionAvatar)rows.push({asset:'traveler-geo/portraits/avatar96',images:budget?457:4822,sourceSha256:assets[0].runtime});
 if(selectionAvatar&&v25)rows.push({asset:'traveler-geo/portraits/battle133-selection',images:4315,sourceSha256:assets[1].runtime});
 else if(selectionAvatar&&budget)rows.push({asset:'traveler-geo/portraits/selection133',images:1940,sourceSha256:assets[1].runtime});
 if(battlePortrait)rows.push({asset:'traveler-geo/portraits/battle133',images:4315,sourceSha256:assets[1].runtime});
 if(battlePortrait&&v25)rows.push({asset:'traveler-geo/portraits/battle133-result',images:4315,sourceSha256:assets[1].runtime});
 return rows.map(row=>({...row,groups:Math.ceil(row.images/60),pages:Math.ceil(row.images/3600)}));
}
export function portraitInventory({selectionAvatar=true,battlePortrait=true,cards=false,menuBackground=false}={}, {budget=true,lowpoly=true,v25=false,officialAssets=false}={}) {
 const rows=inventoryRows(selectionAvatar,battlePortrait,budget,v25);
 if(officialAssets&&battlePortrait){
  const row=rows.find(a=>a.asset==='traveler-geo/portraits/battle133');
  Object.assign(row,approvedNativeInventory());
 }
 if(officialAssets&&selectionAvatar){
  const selected=rows.find(a=>a.asset==='traveler-geo/portraits/selection133'||a.asset==='traveler-geo/portraits/battle133-selection');
  const drawing=lumineSelectionBackground();
  const row={asset:'lowpolyLumine',images:drawing.count,groups:Math.ceil(drawing.count/60),pages:1,sourceSha256:drawing.sourceSha256};
  if(selected)Object.assign(selected,row);else rows.push(row);
 }
 const legacy=rows.length?{...(budget?{renderProfile:'selection-budget-v1',hiddenBuild:true,cache:true,revealGroupsPerFrame:4}:{}),
  ...(selectionAvatar&&(budget||officialAssets)?{selectionUses:officialAssets?'lowpolyLumine':v25?'battle133':'selection133'}:{}),assets:rows,instances:rows.length,batchSize:64,
  peakDynamicControls:rows.reduce((sum,a)=>sum+a.images+a.groups+a.pages,0),maxDirectDynamicChildren:60,officialCapacity:'not_measured',
  measurement:'offline-runtime-control-contract-not-official-capacity',devicePerformance:'not_run'}:undefined;
 const landscape=lowpolySelectLiterals(process.cwd(),{selectionAvatar:selectionAvatar&&!v25&&!officialAssets,cards:cards&&!officialAssets,menuBackground});
 if(v25&&menuBackground)landscape.push('v25SceneOwnerCount=1');
 return combineInventory(legacy,lowpoly?lowpolyInventory('return {'+landscape.join(',')+'}'):[]);
}
export function portraitRuntimeInventory(directory,{ineffaCharacter}={}) {
 if(isLightweightProfile(directory))return lightweightInventory();
 if(!existsSync(join(directory,`${portraitModule}.lua`)))return undefined;
 const source=readFileSync(join(directory,`${portraitModule}.lua`),'utf8');
 const flags={selectionAvatar:/\bavatar96=/.test(source),battlePortrait:/\b(?:battle133|battleApprovedNative)=|^battlePortraitEnabled=true,?$/m.test(source)};
 const officialAssets=source.includes('battlePixel=');
 if(officialAssets&&flags.battlePortrait){
  const expected=`battleApprovedNative=${toLua(approvedBattleNative())}`;
  const parse=createRequire(import.meta.url)('luaparse').parse;
  const fields=parse(source,{ranges:true}).body.at(-1)?.arguments?.[0]?.fields??[];
  const matched=fields.filter(field=>field.key?.name==='battleApprovedNative');
  if(fields.some(field=>field.type!=='TableKeyString')||matched.length!==1||source.slice(...matched[0].range)!==expected)
   throw Error('Official battle drawing differs from the pinned producer');
  const battleVariants=fields.filter(field=>field.key?.name==='battleVariants');
  if(ineffaCharacter===false&&battleVariants.length)
   throw Error('Disabled Ineffa battle variant must not be packaged');
  if(ineffaCharacter===true&&battleVariants.length!==1)
   throw Error('Enabled Ineffa battle variant is missing');
  if(battleVariants.length){
   const expectedVariants=`battleVariants=${toLua([{id:'defect',drawing:ineffaBattleNative()}])}`;
   if(battleVariants.length!==1||source.slice(...battleVariants[0].range)!==expectedVariants)
    throw Error('Official battle drawing differs from the pinned producer');
  }
 }
 const selectionMarkers=source.split(/\r?\n/).filter(line=>line.startsWith('selectionUses='));
 if(flags.selectionAvatar&&(officialAssets||selectionMarkers.length)){
  if(!officialAssets||selectionMarkers.length!==1||!/^selectionUses='lowpolyLumine',?$/.test(selectionMarkers[0])
    ||!source.includes(`lowpolyLumine=${toLua(lumineSelectionBackground())}`))
   throw Error('Unsupported official selection schema; read historical candidates with their pinned producer');
  const parse=createRequire(import.meta.url)('luaparse').parse;
  const fields=parse(source,{ranges:true}).body.at(-1)?.arguments?.[0]?.fields??[];
  const selVariants=fields.filter(field=>field.key?.name==='selectionVariants');
  if(ineffaCharacter===false&&selVariants.length)
   throw Error('Disabled Ineffa selection variant must not be packaged');
  if(ineffaCharacter===true&&selVariants.length!==1)
   throw Error('Enabled Ineffa selection variant is missing');
  if(selVariants.length){
   const expectedVariants=`selectionVariants=${toLua([{id:'defect',host:'ineffaSelectionForeground',opaqueBackdrop:false,drawing:ineffaSelectionForeground()}])}`;
   if(selVariants.length!==1||source.slice(...selVariants[0].range)!==expectedVariants)
    throw Error('Unsupported official selection schema; read historical candidates with their pinned producer');
  }
 }
 if(existsSync(join(directory,'art-performance.json'))){
  const pack=JSON.parse(readFileSync(join(directory,'art-performance.json'),'utf8'));
  const rows=selectedAssets(flags).map(a=>{const row=pack.assets[a.kind];return {asset:`traveler-geo/portraits/${a.kind}`,images:row.count,
   groups:Math.ceil(row.count/60),pages:Math.ceil(row.count/3600),sourcePreviewSha256:row.sha256,grid:row.grid};});
  return combineInventory(rows.length?{renderProfile:'compact-v1',assets:rows,instances:rows.length,batchSize:64,peakDynamicControls:rows.reduce((n,a)=>n+a.images+a.groups+a.pages,0),maxDirectDynamicChildren:60,officialCapacity:'not_measured',devicePerformance:'not_run'}:undefined,lowpolyInventory(source));
 }
 const landscape=lowpolyInventory(source,officialAssets&&flags.selectionAvatar?
  {officialSelectionSource:`lowpolyLumine=${toLua(lumineSelectionBackground())}`}:{})
  .filter(row=>!officialAssets||row.asset!=='lowpolyLumine');
 return combineInventory(portraitInventory(flags,{budget:existsSync(join(directory,'art-render-v2.json'))||source.includes('selection133='),lowpoly:false,v25:source.includes('v25PortraitProfile=')||source.includes('v25SceneOwnerCount='),officialAssets}),landscape);
}

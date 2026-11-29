import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {closeSync,mkdtempSync,openSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {buildUI} from '../scripts/build-ui.mjs';
import {buildLuaData,luaString,toLua} from '../scripts/build-lua-data.mjs';
import {officialAssetFlags} from '../scripts/official-assets-profile.mjs';
import {readArtFeatures} from '../scripts/art-features.mjs';
import {lumineSelectionBackground} from '../scripts/lumine-selection-background.mjs';
import {gameLayout} from '../scripts/game-ui-layout.mjs';
import {withViewport} from '../scripts/viewport-layout.mjs';
import {nativeTheme} from '../scripts/native-ui-theme.mjs';
import {officialAssetsTheme} from '../scripts/official-assets-layout.mjs';
import {attachOfficialPortraits} from '../scripts/official-portraits.mjs';
import {applyOfficialNoncombatLayout} from '../scripts/noncombat-v25-layout.mjs';
import {loadUiReferences} from '../scripts/check-ui-references.mjs';
import {capacityProblems} from './helpers/ui-readability.mjs';
const parts=n=>n?.controls??n?.children??[],child=(n,name)=>parts(n).find(c=>c.name===name);
const all=n=>[n,...parts(n).flatMap(all)];
test('official menu and selection reuse live inputs with bounded native decoration',()=>{
 const theme=officialAssetsTheme(nativeTheme),layout=withViewport(gameLayout(),theme);
 attachOfficialPortraits(layout,{selectionAvatar:true,battlePortrait:true});
 const stage=child(layout,'stage')??layout,menu=child(stage,'menuPanel'),panel=child(stage,'characterPanel');
 const start=child(child(menu,'start'),'hit'),confirm=child(child(panel,'confirm'),'hit');
 const resultLabel=structuredClone(child(child(menu,'start'),'label'));
 const oldBattle=JSON.stringify(child(stage,'battlePanel'));
 applyOfficialNoncombatLayout(layout,theme);
 assert.equal(child(child(menu,'start'),'hit'),start);
 assert.equal(child(child(panel,'confirm'),'hit'),confirm);
 assert.equal(child(panel,'deckView'),undefined,'retire the duplicated selection deck; reuse the shared browser');
 assert.equal(JSON.stringify(child(stage,'battlePanel')),oldBattle);
 assert.equal(child(menu,'vista').visible,false);
 assert.equal(child(menu,'emblem').visible,false);
 assert(child(child(menu,'v25MainMenu'),'sts1TitleLogo'),'retain the released #797 logo');
 for(const name of ['exitPanel','runMenu'])for(const key of ['guide','help'])
  assert.equal(child(child(stage,name),key),undefined,'retain the released #784 removal in '+name);
 // Pin the approved menu geometry independently of the layout theme.
 assert.deepEqual(child(menu,'start').position,[-464,-114]);
 assert.deepEqual(child(menu,'start').size,[208,48]);
 assert.deepEqual(start.size,child(menu,'start').size,'paint and hit areas share the approved bounds');
 assert.deepEqual(child(child(menu,'start'),'officialResultLabel'),{...resultLabel,name:'officialResultLabel',visible:false});
 for(const key of ['confirm','cancel'])for(const state of parts(child(child(panel,key),'hit'))){
  assert.equal(child(state,'label').text.content,key==='confirm'?'开始挑战':'返回');
  const flag=child(state,'v25Flag'),cloth=child(flag,'cloth'),rim=child(flag,'rim');
  assert(rim&&cloth,'smooth buttons retain separate rim and cloth');
  for(const [surface,radius] of [[rim,10],[cloth,8]]){
   const [width,height]=surface.size;
   assert.deepEqual(parts(surface).map(n=>n.image),[theme.image.rect,theme.image.rect,...Array(4).fill(theme.image.disc)]);
   assert.deepEqual(parts(surface).map(n=>n.size),[[width-2*radius,height],[width,height-2*radius],...Array(4).fill([2*radius,2*radius])]);
  }
  assert.equal(child(state,'label').text.colour,state.name==='disabled'?theme.color.textMuted:theme.officialAssets.buttonInk,'shared official button ink preserves disabled distinction');
  assert.equal(child(state,'plate').visible,false);assert.equal(child(state,'border').visible,false);
  assert.equal(all(flag).some(n=>n.image===theme.officialAssets.images.button),false,'official rectangle must not replace original flag');
 }
 assert.equal(child(panel,'v25Background').visible,true);
 assert.equal(child(child(panel,'v25Background'),'veil'),undefined,'preserve #785 removal of persistent full-screen selection shade');
 assert.equal(all(panel).filter(n=>n.name==='officialGeoBadge').length,0,'the selected character must not become an unrelated geo icon');
 const constellation=child(child(child(panel,'v25Roster'),'selected'),'v25Constellation');
 assert.equal(constellation.visible,true);assert.equal(all(constellation).filter(n=>n.kind==='image').length,93);
 const initial=child(selectedSlot(panel),'selectedInitial');
 assert.equal(initial,undefined,'initial must not cover the exact-alpha constellation');
 assert.equal(child(selectedSlot(panel),'selectedPixelAvatar'),undefined);
 const details=child(panel,'details'),bag=child(details,'v25GoldIcon');
 assert.equal(bag.kind,'container');assert.equal(all(bag).some(n=>n.image===theme.icon.gold),false,'approved grey money bag must not become a round coin');
 assert(all(bag).filter(n=>n.kind==='image').every(n=>n.image===theme.image.rect));
 assert.equal(child(bag,'bag').children[0].colour,'#D1D0BD');
 assert.equal(child(selectedSlot(panel),'selection').children[0].colour,'#E5C846');
 assert.equal(child(selectedSlot(panel),'selection').visible,false,'gold frame is selected only at runtime');
 assert.deepEqual(child(child(panel,'details'),'officialSelectionFigure').scale,[1,1]);
});
function selectedSlot(panel){return child(child(panel,'v25Roster'),'selected');}

test('integrated selection has a native starter relic and no pre-run deck hit area',()=>{
 const theme=officialAssetsTheme(nativeTheme),layout=withViewport(gameLayout(),theme);
 const panel=child(child(layout,'stage')??layout,'characterPanel'),details=child(panel,'details');
 applyOfficialNoncombatLayout(layout,theme);
 assert.equal(child(details,'deckOpen'),undefined);
 const relic=child(details,'v25RelicIcon');
 assert.equal(relic.visible,true);
 assert.deepEqual(relic.size,[36,44]);
 assert(parts(relic).length>=3 && parts(relic).every(n=>n.kind==='image'&&n.image===100003));
 assert(parts(relic).every(n=>n.raycastTarget===false),'the relic ornament must not claim input');
});

test('production background preserves the exact approved experiment rows, including colour and half masks',()=>{
 const background=lumineSelectionBackground();
 const rows=background.rows.map(r=>[...r.slice(0,7),...r.slice(11,13),r[18],r[19],r[13],...r.slice(14,17),r[20]]
  .map(v=>Number.isInteger(v)?v:Math.round(v*1000)/1000));
 // Independently frozen from lumine-native-v11/rows-1600.json, not this adapter.
 assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'),'8feed38c818cfa0abda50d1955cfaa99f360ec60bf501544a7245aa4c779eee5');
 assert.equal(rows.length,1600);assert.equal(rows.filter(r=>r[15]===1).length,224);
 assert.deepEqual(background.revealWithNext.flatMap((together,index)=>together?[index+1]:[]),[17]);
});

test('selection uses static exact-alpha geometry and reuses the selected frame without a glyph overlay',()=>{
 const theme=officialAssetsTheme(nativeTheme),layout=withViewport(gameLayout(),theme);applyOfficialNoncombatLayout(layout,theme);
 const panel=child(child(layout,'stage')??layout,'characterPanel'),slot=selectedSlot(panel),initial=child(slot,'selectedInitial');
 assert.deepEqual(slot.size,[100,100]);assert(child(slot,'stone'));
 assert.deepEqual(slot.position,[-226,-226.5]);
 assert.equal(initial,undefined);
 const symbol=child(slot,'v25Constellation');assert.deepEqual(symbol.size,[118,118]);
 assert.deepEqual(symbol.position,[0,0]);assert(symbol.visible);
 assert(all(symbol).filter(n=>n.kind==='image').every(n=>[theme.image.rect,100006].includes(n.image)&&n.colour==='#202A29'));
 assert.equal(all(symbol).filter(n=>n.kind==='image'&&n.image===100006).length,49);
 for(const arc of all(symbol).filter(n=>n.kind==='image'&&n.image===100006)){
  assert.equal(arc.fill.shape,'horizontal');assert.equal(arc.fill.from,'right');
  assert(arc.fill.amount>0&&arc.fill.amount<1);
 }
 assert.equal(all(symbol).some(n=>['text','presetButton','cursorArea'].includes(n.kind)),false);
 applyOfficialNoncombatLayout(layout,theme);
 assert.equal(parts(selectedSlot(panel)).filter(n=>n.name==='v25Constellation').length,1);
 assert.equal(parts(panel).filter(n=>n.name==='lumineSelectionBackground').length,1);
});

function restorePriorMenuNavigation(panel,focusPaths) {
 const prior=structuredClone(panel);
 // Preserve the #901 oracle while recognizing the later approved #935 spacing
 // and 8cff1cb8 explicit native outline default. Any other layout drift remains
 // part of the complete historical hash below.
 if(panel.name==='menuPanel'){
  const quit=child(prior,'titleQuit');
  assert.deepEqual(quit.position,[-464,-170],'approved compact menu spacing');
  quit.position[1]=-282;
  for(const name of ['start','titleQuit','continueRun']){
   const style=child(child(prior,name),'label').text;
   assert.equal(style.outlineOpacity,1,'approved explicit native outline: '+name);
   delete style.outlineOpacity;
  }
 }
 function addAt(node,key,index) {
  const entries=Object.entries(node);
  entries.splice(index,0,[key,true]);
  for (const name of Object.keys(node)) delete node[name];
  Object.assign(node,Object.fromEntries(entries));
 }
 if (panel.name!=='menuPanel') addAt(prior,'isolateNavigation',5);
 for (const path of focusPaths) addAt(path.reduce(child,prior),'focusable',3);
 return prior;
}

test('official host uses direct inventory actions, read-only relic details and explicit run discard',async t=>{
 const {mkdtempSync,mkdirSync,readFileSync,rmSync}=await import('node:fs');
 const {join,resolve}=await import('node:path');
 const {spawnSync}=await import('node:child_process');
 const {createRequire}=await import('node:module');
 const {buildUI}=await import('../scripts/build-ui.mjs');
 const {buildLuaData,luaString}=await import('../scripts/build-lua-data.mjs');
 mkdirSync('build/test-tmp',{recursive:true});
 const directory=mkdtempSync(resolve('build/test-tmp/sts-ui-'));
 t.after(()=>rmSync(directory,{recursive:true,force:true}));
 buildLuaData('data',join(directory,'abyss_data.lua'));
 buildUI(directory,undefined,{officialAssets:true,nativePageLifecycle:true});
 const stage=child(JSON.parse(readFileSync(join(directory,'game-ui.json'),'utf8')),'stage');
 // Authored menu layouts from the Release parent (38a2cd87).
 for(const [name,sha,focusPaths] of [
  ['menuPanel','394af345ebc9bf0067ae6d6486aaf288a63f7cabd37814e81e76d8d8d41752d3',
   [['result','viewEasterEgg','hit'],...['start','continueRun','titleQuit','settle'].map(name=>[name,'hit'])]],
  ['exitPanel','ba602709b57749187026334c3fa23cd958991ea3398b0533b852b6074c3ed79f',
   ['cancel','confirm'].map(name=>[name,'hit'])],
  ['runMenu','0e7ac3c3d114fc0f66ea0e1dd0717dfb08824d1abbbf577cecbda500413cafb0',
   ['resume','map','mainMenu','abandon','quit'].map(name=>[name,'hit'])],
 ]){
  const panel=child(stage,name);
  assert(all(panel).every(node=>node.focusable!==true&&node.isolateNavigation!==true),'retire authored navigation: '+name);
  const prior=restorePriorMenuNavigation(panel,focusPaths);
  assert.equal(createHash('sha256').update(JSON.stringify(prior)).digest('hex'),sha,
   'preserve the complete integrated menu layout and remove only its navigation fields: '+name);
 }
 const script=`package.path=${luaString(directory.replaceAll('\\','/')+'/?.lua;src/lua/?.lua')}
dofile('tests/lua/support/sts_ui_closeout.lua')`;
 const require=createRequire(import.meta.url);
 const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',script],{encoding:'utf8',timeout:60000});
 assert.equal(result.status,0,result.error?.message??result.stderr+result.stdout);
 assert.match(result.stdout,/STS_UI_CLOSEOUT_PASS/);
});

const require=createRequire(import.meta.url),directory=mkdtempSync(join(tmpdir(),'selection-overlay-'));
after(()=>rmSync(directory,{recursive:true,force:true}));
buildLuaData('data',join(directory,'abyss_data.lua'));
buildUI(directory,undefined,{officialAssets:true,nativePageLifecycle:true});
const layout=JSON.parse(readFileSync(join(directory,'game-ui.json'),'utf8'));
const panel=child(child(layout,'stage'),'characterPanel');

test('generated official character selection follows the approved details revision',()=>{
 const revisions=loadUiReferences().filter(row=>row.targetVersion==='v2.0.0'&&
  row.codePath==='scripts/character-selection-composition.mjs'&&row.state==='details');
 assert.deepEqual(revisions.filter(row=>['APPROVED','CURRENT_IMPLEMENTATION'].includes(row.status))
  .map(row=>[row.revision,row.status]),[['release-sts1-20261122','APPROVED']]);
 assert.equal(revisions.find(row=>row.revision==='sts1-open-copy-20261119')?.status,'SUPERSEDED');
 const output=join(directory,'refined-release');
 buildUI(output,undefined,{officialAssets:true,refinedReleaseMonsterArt:true,nativePageLifecycle:true});
 const tree=JSON.parse(readFileSync(join(output,'game-ui.json'),'utf8'));
 const selection=child(child(tree,'stage'),'characterPanel');
 const details=child(selection,'details');
 for(const name of ['name','stats','gold','v25Story','relic','relicText']){
  assert.equal(child(details,name)?.kind,'text',name);
 }
 const retired=new Set(['deckTitle','deckSummary','deckRule','deckOpen','deckView']);
 const found=all(selection).filter(node=>retired.has(node.name)||/初始牌组|查看牌组/.test(node.text?.content??''));
 assert.deepEqual(found.map(node=>node.name),[],'obsolete starter deck controls in the official selection tree');
 const story=child(details,'v25Story'),{content,fontSize,minFontSize}=story.text;
 const problems=capacityProblems([{path:'characterPanel/details/v25Story',kind:story.kind,visible:true,
  text:content,size:story.size,font:fontSize,minimum:minFontSize}],nativeTheme.layout.nativeText.lineHeight);
 assert.deepEqual(problems,[],'reserve both native lines for the mobile synopsis');
 assert.equal(content.split('\n').length,2);
 assert.equal(content.replaceAll('\n',''),nativeTheme.v25Character.story.replaceAll('\n',''));
 assert.equal(minFontSize,fontSize,'retain the authored text size');
 const stats=child(details,'stats'),relic=child(details,'relic');
 assert(story.position[1]+story.size[1]/2<stats.position[1]-stats.size[1]/2,'story clears health');
 assert(story.position[1]-story.size[1]/2>relic.position[1]+relic.size[1]/2,'story clears the relic title');
});

test('official generated selection retires the legacy full-screen shade above its approved artwork',()=>{
 const background=child(panel,'lumineSelectionBackground'),shade=child(panel,'officialBackdropVeil');
 assert(parts(panel).indexOf(shade)>parts(panel).indexOf(background),'exercise the inherited foreground shade');
 assert.deepEqual(shade.size,[1280,720]);
 assert.equal(shade.visible,false,'ready artwork must not inherit the old full-screen backdrop shade');
 assert.equal(child(panel,'blocker').kind,'cursorArea','retire paint only; retain the selection input barrier');
 const fallback=child(panel,'v25Background');
 assert.equal(child(child(child(panel,'details'),'portraits'),'traveler_ironclad'),undefined,
  'the published Geo slot must not contain a catalog placeholder');
 assert.equal(fallback.visible,true,'the controller still owns its loading fallback');
 assert.deepEqual(parts(fallback),[{
  name:'fill',kind:'image',position:[0,0],size:[1280,720],image:100001,colour:'#0F1117',raycastTarget:false,
 }],'loading and failure have one opaque dark fill with no picture or hit surface');
 assert(!all(layout).some(node=>node.image===107271),'the purple catalog picture must not be shipped in this layout');
 assert.deepEqual(readArtFeatures(directory),officialAssetFlags);
});

test('official selection publishes complete art, hides stale art and reuses the native cache',t=>{
 const modules=readdirSync(directory).filter(n=>n.endsWith('.lua')).map(n=>n.slice(0,-4));
 const script=`
local generated=${luaString(directory.replaceAll('\\','/'))}
package.path=generated..'/?.lua;src/lua/?.lua'
for _,name in ipairs(${toLua(modules)})do package.preload[name]=assert(loadfile(generated..'/'..name..'.lua'))end
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
local panel=root:GetChild('characterPanel');panel:SetVisible(true)
local art=panel:GetChild('lumineSelectionBackground')
local details=panel:GetChild('details')
local dots,fade=details:GetChild('portraitLoading'),details:GetChild('portraitFade')
local legacy=panel:GetChild('officialBackdropVeil')
local fallback=panel:GetChild('v25Background')
local fill=fallback:GetChild('fill')
local Asset=require('abyss_traveler_portrait_assets')
Asset.imagePrefabId,Asset.containerPrefabId,Asset.selectionHalfImagePrefabId=41,73,99
Enum={ImageSource={StaticReference='static'},ImageType={Stretch=23},ImageFillHorizontalType={Right=1}}
Color={FromRGBA=function(...)return {...}end}
local methods={}
function methods:SetVisible(value)self.visible=value end
function methods:SetActive(value)self.active=value end
function methods:SetImage(source,id)self.imageId=id end
for _,name in ipairs({'SetAnchorMin','SetAnchorMax','SetPivot','SetSizeDelta','SetLocalScale','SetLocalRotation','SetAnchoredPosition','SetAsLastSibling','SetFillHorizontal','SetFillUnused'})do methods[name]=function()end end
local function install(control)
 control.SetActive=methods.SetActive;control.active=true
 for _,c in pairs(control.children)do install(c)end
end
install(root)
local created,destroyed,rejectCreation=0,0,false
local drawing={}
local function trace(control,method,...)
 if control.trace then
  local values={...}
  for i,value in ipairs(values)do values[i]=tostring(value)end
  control.trace[#control.trace+1]=method..'='..table.concat(values,',')
 end
end
for _,name in ipairs({'SetImage','SetAnchorMin','SetAnchorMax','SetPivot','SetSizeDelta','SetLocalScale','SetLocalRotation','SetAnchoredPosition','SetAsLastSibling','SetFillHorizontal','SetFillUnused'})do
 local original=methods[name]
 methods[name]=function(self,...)trace(self,name,...);return original(self,...)end
end
local unsupportedReads=0
local templateMethods={__index=function(_,field)
 if field=='enableFill' then unsupportedReads=unsupportedReads+1;error('no fill getter')end
 return methods[field]
end}
game={InstantiateClientUIControl=function(index,parent)
 assert(index==41 or index==73 or index==99)
 if rejectCreation then return nil end
 created=created+1
 local c=setmetatable({parent=parent,alive=true,active=true,visible=false,enableMask=index==99,trace={'template='..index}},templateMethods)
 drawing[#drawing+1]=c
 return c
end,DestroyClientUIControl=function()destroyed=destroyed+1 end}
local portraits=require('abyss_traveler_portraits').new(root,nil,{selectionAvatar=true,battlePortrait=true})
local covered={}
local function scope(label)
 print('SELECTION_SCOPE '..label..' legacy='..tostring(legacy.visible)..' fallback='..tostring(fallback.visible)..' art='..tostring(art.visible)..' phase='..portraits:status().selection.phase)
 assert(fill.visible)
 if legacy.visible then covered[#covered+1]=label end
end
local realClock=os.clock
local clock=0
os.clock=function()clock=clock+.005;return clock end
local frame,partialFrames,maxCreates,firstVisible,readyFrame,loadingFrames,textChanges=0,0,0,0,0,0,0
local previousText=dots.text
local coveredPage=true
local lifecycle=require('abyss_game_ui_lifecycle')
local screen={characterOpen=true,deckUI={visible=false},pageReveal={covered=function()return coveredPage end},
 paintArtLoading=function()end,animate=function()end}
local update=lifecycle.update(screen,{portraits=portraits},function()return true end)
local function tick(dt)
 local before=created;frame=frame+1
 assert(update(screen,dt))
 local state=portraits:status().selection
 maxCreates=math.max(maxCreates,created-before)
 if art.visible then
  if firstVisible==0 then firstVisible=frame end
  if state.phase~='ready' then partialFrames=partialFrames+1 end
 end
 if state.phase=='ready' and readyFrame==0 then readyFrame=frame end
 if dots.visible then loadingFrames=loadingFrames+1 end
 if dots.text~=previousText then textChanges=textChanges+1;previousText=dots.text end
end
portraits:sync('menu',true,false,'ironclad');scope('building')
tick(1/60);assert(created==0 and not art.visible,'covered entry advanced foreground work')
coveredPage=false
for _=1,34 do tick(1/60)end
local first=portraits:status().selection
assert(first.phase=='building' and first.nextIndex>=121 and first.revealIndex>=3,
 'the test did not advance beyond the old progressive-publish boundary')
scope('after-first-groups')
os.clock=function()return 0 end
for _=1,50 do tick(1/60)end
assert(portraits:readyForPage('menu',true,'ironclad','characterPanel'))
assert(portraits:status().selection.phase=='ready' and art.visible and not fallback.visible)
assert(unsupportedReads==1,'unsupported fill readback did not fall back to explicit writes')
assert(not dots.visible and not fade.visible,'cold completion replayed a matte fade')
scope('ready')
print('HF03_FRAMES '..table.concat({partialFrames,maxCreates,firstVisible,readyFrame,loadingFrames,textChanges,created},','))
local ids={}
for i,c in ipairs(drawing)do
 local parent=c.parent
 local colour=c.imageColor or {}
 ids[c]=i
 print('HF03_ART '..table.concat({ids[parent] or 0,table.concat(c.trace,';'),
    table.concat(colour,','),tostring(c.enableMask),tostring(c.active),tostring(c.visible)},'|'))
end
local total=created
portraits:sync('menu',false,false,'ironclad')
assert(not art.visible and not art.active and fallback.visible);scope('paused')
portraits:sync('menu',true,false,nil)
assert(not art.visible and fallback.visible and created==total);scope('blank')
portraits:sync('menu',true,false,'ironclad')
assert(art.visible and not fallback.visible and fade.visible and created==total and destroyed==0);scope('reentry')
portraits:tick(.17);assert(not fade.visible)
assert(panel:GetChild('blocker').visible,'input barrier was removed with legacy paint')
assert(portraits:release());rejectCreation=true
portraits:sync('menu',true,false,'ironclad');portraits:tick()
assert(portraits:status().selection.phase=='failed' and not art.visible and fallback.visible)
scope('failed')
rejectCreation=false
portraits:sync('menu',false,false,'ironclad')
portraits:sync('menu',true,false,'ironclad')
local setVisible=art.SetVisible;local reentered=false
art.SetVisible=function(self,value)
 setVisible(self,value)
 if value and not reentered then
  reentered=true;portraits:sync('menu',true,false,'hutao')
 end
end
for _=1,50 do portraits:tick(1/60);if reentered then break end end
assert(reentered and not art.visible and fallback.visible and not fade.visible and not dots.visible,
 'late Geo art became visible after the next role was chosen')
local prior=portraits:status().selection
assert(prior.phase=='ready' and prior.owned==total)
for _=1,10 do portraits:tick(1/60)end
assert(portraits:status().selection.nextIndex==prior.nextIndex)
portraits:sync('menu',true,false,'ironclad')
assert(art.visible and not fallback.visible and portraits:status().selection.owned==prior.owned,
 'the complete drawing was rebuilt on reentry')
for _=1,50 do portraits:tick(1/60)end
assert(portraits:status().selection.phase=='ready')
os.clock=realClock
portraits:onEngineDestroy();portraits:tick();scope('destroyed')
assert(#covered==0,'inherited full-screen shade covers the approved selection art: '..table.concat(covered,','))
print('SELECTION_OVERLAY_SCOPE_PASS created='..created)
`;
 const traceFile=join(directory,'selection-trace.txt');
 const fd=openSync(traceFile,'w');
 let result;
 try {
  result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',script],{
   encoding:'utf8',timeout:60000,stdio:['ignore',fd,'pipe'],env:{...process.env,LUA_INIT:'',LUA_INIT_5_3:''}});
 } finally {closeSync(fd);}
 const lines=readFileSync(traceFile,'utf8').split('\n');
 const art=lines.filter(line=>line.startsWith('HF03_ART '));
 const output=lines.filter(line=>!line.startsWith('HF03_ART ')).join('\n');
 const metrics=/HF03_FRAMES ([\d,]+)/.exec(output)?.[1]?.split(',').map(Number);
 const artSha256=createHash('sha256').update(art.join('\n')).digest('hex');
 t.diagnostic(output);
 t.diagnostic('Final native art ' + art.length + ' controls, SHA-256 ' + artSha256);
 assert.ok(metrics,'fixture did not record the cold drawing');
 const [partialFrames,maxCreates,firstVisible,readyFrame,loadingFrames,textChanges,created]=metrics;
 assert.equal(partialFrames,0,'partial art was visible before the full drawing');
 assert.equal(firstVisible,readyFrame,'the first visible frame did not contain the complete drawing');
 assert.equal(maxCreates,64,'retains the split-frame creation cap');
 assert.equal(created,1628,'preserves the full native drawing inventory');
 assert.equal(art.length,created);
 // Full native control trace from deployed v2.1.1 using this same fixture.
 assert.equal(artSha256,'fe7a8dbb7dc975122e3727171702fb9b1491ad39fd86ad5926afc9ec6f2aa5c8');
 assert.ok(loadingFrames>0,'no visible wait feedback during a cold build');
 assert.equal(textChanges,1,'wait feedback text was rewritten while pending');
 assert.equal(result.status,0,output+result.stderr+String(result.error??''));
 assert.match(output,/SELECTION_OVERLAY_SCOPE_PASS/);
});

test('default opt-out retains its existing backdrop shade and no approved native selection host',()=>{
 const output=join(directory,'default');buildUI(output);
 const tree=JSON.parse(readFileSync(join(output,'game-ui.json'),'utf8'));
 const selection=child(child(tree,'stage'),'characterPanel');
 assert.notEqual(child(selection,'officialBackdropVeil').visible,false);
 assert.equal(child(selection,'lumineSelectionBackground'),undefined);
 assert.equal(child(selection,'veil').opacity,1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {buildLuaData,luaString} from '../scripts/build-lua-data.mjs';
import {buildUI} from '../scripts/build-ui.mjs';
import {buildUiTheme} from '../scripts/build-ui-theme.mjs';
import {lowpolySelectLiterals} from '../scripts/official-portraits.mjs';
const require=createRequire(import.meta.url);

function temporary(t){
 const base=resolve('.artifacts/test-tmp');mkdirSync(base,{recursive:true});
 const out=mkdtempSync(join(base,'sts-character-browser-'));t.after(()=>rmSync(out,{recursive:true,force:true}));return out;
}
function lua(out,body){
 const path=join(out,'contract.lua');writeFileSync(path,body);
 const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),path],
  {encoding:'utf8',timeout:60000,maxBuffer:2*1024*1024,env:{...process.env,LUA_INIT:'',LUA_INIT_5_3:''}});
 assert.equal(result.status,0,result.stdout+result.stderr+String(result.error??''));
 assert.match(result.stdout,/CHARACTER_BROWSER_PASS/,result.stdout+result.stderr);
}

test('starter projection owns copied definitions/display and local deterministic IDs without creating a Run or RNG',t=>{
 const out=temporary(t),theme=join(out,'abyss_theme.lua');
 buildUiTheme(undefined,undefined,theme);
 lua(out,`package.path='src/lua/?.lua;'..package.path
package.preload.abyss_theme=assert(loadfile(${luaString(theme.replaceAll('\\','/'))}))
local Deck=require('abyss_deck_ui');local C=require('abyss_combat')
package.loaded.abyss_run={new=function()error('preview created Run')end}
package.loaded.abyss_rng={new=function()error('preview created RNG')end}
local info={id='geo',deck={{id='strike',count=17,definition={id='strike',type='attack',effects={{op='damage',value=6}}},display={name='打击',cost='1'}},
 {id='defend',count=19,definition={id='defend',type='skill',effects={{op='block',value=5}}},display={name='防御',cost='1'}}}}
local before=C.copy(info);local a,p=assert(Deck.previewContext(info));local b=assert(Deck.previewContext(info))
assert(#a.deck==36 and #a.data.cards.cards==2 and a.readOnlyPreview and not a.combat and not a.phase and not a.rng)
local ids={};for i,card in ipairs(a.deck)do assert(card.uid==b.deck[i].uid and not ids[card.uid]);ids[card.uid]=true end
a.deck[1].cardId='changed';a.data.cards.cards[1].effects[1].value=99;p.strike.name='changed'
assert(info.deck[1].definition.effects[1].value==6 and info.deck[1].display.name=='打击' and info.deck[1].id==before.deck[1].id)
assert(b.data.cards.cards[1].effects[1].value==6 and b.deck[1].cardId=='strike')
for _,bad in ipairs({0,-1,1.5,math.huge,0/0})do info.deck[1].count=bad;assert(not Deck.previewContext(info))end
info.deck[1].count=17;info.deck[1].definition.id='mismatch';assert(not Deck.previewContext(info))
info.deck[1]=false;assert(not Deck.previewContext(info))
assert(not Deck.previewContext({}));print('CHARACTER_BROWSER_PASS')`);
});

test('shared five-column browser retains deck owner, pointer return, stale closure and restored presentation',t=>{
 const out=temporary(t);buildLuaData('data',join(out,'abyss_data.lua'));buildUI(out,undefined,{officialAssets:true});
 const preloads=readdirSync(out).filter(n=>n.endsWith('.lua')).map(n=>
  `package.preload[${luaString(n.slice(0,-4))}]=assert(loadfile(${luaString(join(out,n).replaceAll('\\','/'))}))`).join('\n');
 lua(out,`package.path='src/lua/?.lua;tests/lua/?.lua;'..package.path
${preloads}
local G=require('abyss_game_ui');local make=G.new;local sourcePage;local prepared=true;local useGate=true
G.new=function(root,data,presentation,event,p)
 if useGate then p.presentationReady=function()return prepared end end
 p.presentationPage=function(page)sourcePage=page;require('abyss_card_art_runtime').setPresentationPage(page)end
 return make(root,data,presentation,event,p)
end
local F=dofile('tests/lua/support/game_ui_fixture.lua');local host,root=F.fixture(nil,function()return true end,nil,nil,nil,nil,nil,nil,F.deckBrowser())
local Gate=require('abyss_page_reveal');local Run=require('abyss_run');local created=0;local new=Run.new
Run.new=function(...)created=created+1;return new(...)end
local function settle()
 for i=1,40 do host:update(1/60);host.pageReveal:step(Gate.intent(host));host:refresh()end
end
settle();assert(host:start());settle();assert(host:selectCharacter('traveler'));assert(host:selectElement('ironclad'));settle()
local info=host.characterSelection.info;local original=F.Combat.copy(info)
local previewId=info.deck[1].id;info.deck[1].display.name='只读投影专用名'
local panel=root:GetChild('characterPanel')
assert(not panel:GetChild('details'):GetChild('deckOpen'),'official selection must have no starter deck hit area')
assert(panel.visible and not host.run and created==0)
local Display=require('abyss_card_display');local write=Display.writeArt;local painted=0
Display.writeArt=function(...)
 assert(sourcePage=='deckPanel','starter card wrote before its deck presentation owner');painted=painted+1;return write(...)
end
prepared=false;assert(host:openStarterDeck());assert(host.pageReveal:covered() and Gate.intent(host).page=='deckPanel')
assert(not host.run and created==0 and host.characterSelection.deckOpen and host.deckUI.previewInfo==info)
local deck=host.deckUI;local deckPanel=root:GetChild('deckPanel')
assert(deck.browserShell and not deck.pileView and not deck.pileKind and not deck.choiceToken and not deck.battle)
assert(deck.run.readOnlyPreview and deck.paged and #deck.cards==info.deckSize,'starter browser lost its paged read-only source')
assert(not panel.visible and not panel:GetChild('deckView'),'retired selection shell was restored')
assert(host.pageReveal.localFrame and not host.pointerBlocked(),'preview preparation must cover only the owned card area')
local pendingGrid=deckPanel:GetChild('pileGrid')
assert(not pendingGrid.visible,'unprepared cards must remain hidden under the local cover')
for _,cell in ipairs(pendingGrid:GetChildren())do
 assert(not cell:GetChild('hit').raycastTarget,'preparation enabled an unready card')
end
assert(not host:openStarterDeck(),'covered/reentrant opening must fail')
for i=1,4 do host:update(1/60);host:refresh()end
assert(deck.visible and host.pageReveal:covered(),'menu stale-deck rule closed read-only preview')
prepared=true;settle();assert(not host.pointerBlocked() and not host.pageReveal:covered() and painted>0)
local cards=deckPanel:GetChild('pileGrid')
local visible=0
for _,cell in ipairs(cards:GetChildren())do
 if cell.visible then
  visible=visible+1
  local face=cell:GetChild('face')
  assert(face:GetChild('name').text~='' and face:GetChild('cost').text~='' and face:GetChild('label').text~='','starter card lost actual name/cost/rules')
 end
end
assert(cards.visible and visible==math.min(10,info.deckSize),'starter browser omitted current-page cards')
assert(painted>0,'visible starter cards did not paint')
assert(deckPanel:GetChild('pileReturn').visible)
assert(deck:setSort('cost'));settle()
local previewCard;for _,card in ipairs(deck.cards)do if card.cardId==previewId then previewCard=card;break end end
local face=deck.root:GetChild('cardFocus'):GetChild('face')
assert(deck:showCardDetails(previewCard));assert(deck.cardDetail and face:GetChild('name').text:find('只读投影专用名',1,true))
assert(deck:back() and not deck.cardDetail and deck.visible)
local back=deckPanel:GetChild('pileReturn'):GetChild('hit')
assert(back.click(),'pointer cannot reach shared browser return')
settle();assert(not deck.visible and not host.characterSelection.deckOpen and panel.visible)
assert(host.characterSelection.info==info and info.deck[1].count==original.deck[1].count and created==0 and not host.run)
-- Closing preview restores the exact caller display source, not a preview copy.
Display.writeArt=write
assert(F.confirmStart(host));settle();assert(created==1 and #host.run.deck==10)
assert(host:openDeck());settle();assert(not deck.previewInfo and deck.browserShell and not deck.run.readOnlyPreview)
assert(deck.listTitle:find('卡组',1,true) and deck.catalog.cards[deck.cards[1].cardId])
local restored;for _,card in ipairs(deck.cards)do if card.cardId==previewId then restored=card;break end end
assert(deck:showCardDetails(restored));assert(face:GetChild('name').text:find(F.Presentation[previewId].name,1,true) and not face:GetChild('name').text:find('只读投影专用名',1,true),'preview presentation leaked into the real deck')
assert(host:closeDeck());settle()
-- A replaced loadout projection invalidates only the old preview and resets its flag.
host.run=nil;host.map=nil;host.mode='menu';assert(host:start());settle();assert(host:selectCharacter('traveler'));assert(host:selectElement('ironclad'));settle()
assert(host:openStarterDeck());settle();host.characterSelection.info=F.Combat.copy(host.characterSelection.info);host:refresh()
assert(not deck.visible and not host.characterSelection.deckOpen)
-- Legacy/no-reveal hosts retain the preexisting selection generation boundary.
useGate=false
local cursor={CursorDown='down',CursorUp='up',CursorExit='exit',CursorEndDrag='enddrag'}
local legacy,legacyRoot=F.fixture(nil,function()return true end,nil,cursor)
assert(legacy:start() and not legacy.pageReveal)
assert(legacy:selectCharacter('traveler'));assert(legacy:selectElement('ironclad'))
local confirm=legacyRoot:GetChild('characterPanel'):GetChild('confirm'):GetChild('hit')
for i,close in ipairs({function()return legacy:closeCharacters()end,function()return legacy:closeDeck()end})do
 confirm.listeners.down({touchId=50+i});assert(legacy:openStarterDeck());assert(not legacy:confirmCharacter())
 assert(close() and not legacy.characterSelection.deckOpen and legacy.characterOpen)
 confirm.listeners.up({touchId=50+i});assert(not confirm.click({touchId=50+i}) and not legacy.run,'stale confirm crossed preview')
end
print('CHARACTER_BROWSER_PASS')`);
});

test('actual OnStart warms after title admission and pauses selection workers beneath deck preview',t=>{
 const out=temporary(t);buildLuaData('data',join(out,'abyss_data.lua'));buildUI(out,undefined,{officialAssets:true,nativePageLifecycle:true,experimentalCharacters:false});
 const preloads=readdirSync(out).filter(n=>n.endsWith('.lua')).map(n=>
  `package.preload[${luaString(n.slice(0,-4))}]=assert(loadfile(${luaString(join(out,n).replaceAll('\\','/'))}))`).join('\n');
 const land=lowpolySelectLiterals(process.cwd(),{menuBackground:true})[0];
 lua(out,`package.path='src/lua/?.lua;tests/lua/?.lua;'..package.path
${preloads}
local F=dofile('tests/lua/support/game_ui_fixture.lua');local G=require('abyss_game_ui');local make=G.new
local host,platform,portrait;local noPortraitDuringBuild=false;local P=require('abyss_traveler_portraits');local create=P.new
P.new=function(...)portrait=create(...);return portrait end
G.new=function(root,data,presentation,event,p)
 local panel=root:GetChild('characterPanel');local details=panel:GetChild('details')
 local retired={deckTitle=true,deckSummary=true,deckRule=true,deckOpen=true,deckView=true}
 for _,control in ipairs({panel,details})do
  local getChild=control.GetChild
  control.GetChild=function(self,name)
   assert(not retired[name],'official selection accessed retired control '..name)
   return getChild(self,name)
  end
 end
 platform=p;host=make(root,data,presentation,event,p);return host
end
package.loaded.abyss_art_features={schemaVersion=2,flags={cards=false,menuBackground=true,selectionAvatar=true,battlePortrait=false,monsters=false}}
local Asset=require('abyss_traveler_portrait_assets');Asset.imagePrefabId=801;Asset.containerPrefabId=802;Asset.selectionHalfImagePrefabId=803
Asset.${land}
local actors=F.monsterActors()
package.loaded.abyss_monster_actor_binding={enabled=true,templateIndex=actors.templateIndex,containerTemplateIndex=actors.containerTemplateIndex,powerTemplateIndex=actors.powerTemplateIndex}
local function native(c)
 c.active=true;c.SetActive=function(self,value)self.active=value;F.setEngineActive(self,value)end
 for _,method in ipairs({'SetAnchorMin','SetAnchorMax','SetPivot','SetLocalRotation','SetFillHorizontal','SetFillUnused'})do c[method]=function()end end
 for _,child in ipairs(c:GetChildren())do native(child)end;return c
end
local canvas=native(F.control({children=F.Layout}));local serial=0;local enabled=false
local stage=canvas:GetChild('stage')
for _,name in ipairs({'characterPanel','battlePanel','menuPanel'})do
 local panel=stage:GetChild(name)
 if not panel:GetChild('lowpolyScene')then panel.children.lowpolyScene=native(F.control({name='lowpolyScene',kind='container'},panel))end
end
Color=setmetatable({FromRGBA=function(r,g,b,a)return{r=r,g=g,b=b,a=a}end},{__call=function(_,r,g,b,a)return{r=r,g=g,b=b,a=a}end})
Enum={ImageSource={StaticReference='static'},ImageType={Basic='basic',Stretch='stretch'},CursorEventType={CursorClick='click'},
 ImageFillHorizontalType={Right='right'},Device={Controller='controller',MobileController='mobileController',Mobile='mobile'}}
game={GetUICanvasSize=function()return 1280,720 end,IsTestPlay=function()return true end,GetDevice=function()return'desktop'end,
 GetCursorUIPos=function()return 0,0 end,InstantiateClientUIControl=function(index,parent)
  if index==1 or index==2 or index==3 then return actors.instantiate(index,parent)end
  if portrait then
   for _,page in ipairs({'deckPanel','mapPanel','nodePanel','potionPanel','choicePanel'})do
    assert(portrait:readyForPage('menu',true,'ironclad',page),'unrelated page waited for busy portrait owner')
   end
   noPortraitDuringBuild=true
  end
  assert(index==801 or index==802 or index==803,'unexpected source template');serial=serial+1
  local c=native(F.control({name='portrait'..serial,kind=index==802 and'container'or'image'},parent));parent.children[c.name]=c;return c
 end,DestroyClientUIControl=function(c)c:SetActive(false)end}
script={object=canvas,GetParam=function()return false end,EnableUpdate=function(_,value)enabled=value end}
dofile('src/lua/abyss_ui.lua');OnStart();assert(enabled and host and portrait,'real OnStart did not create the production owners')
local before=portrait:status().selection
assert(before.owned==0,'starting the title allocated a selection portrait')
os.clock=function()return 0 end
for i=1,60 do OnUpdate(1/60);if not host.pageReveal:covered()then break end end
assert(noPortraitDuringBuild and not host.pageReveal:covered())
assert(host:start() and not host.characterSelection.info,'selection starts with no character chosen')
for _=1,4 do
 if not host.pageReveal:covered()then break end
 OnUpdate(1/60)
end
assert(not host.pageReveal:covered(),'selection fallback did not publish the roster')
assert(host:selectCharacter('traveler') and host.characterSelection.info,'choose the Geo traveler before checking its portrait')
local Gate=require('abyss_page_reveal');local state=portrait:status().selection
assert(state.phase=='building' and platform.presentationReady(Gate.intent(host)),'decorative selection blocked real page readiness')
local cover=host.root:GetChild('pageReveal')
local veil=cover:GetChild('veil')
assert(not cover.visible or veil.imageColor.a==0,'selection put up an opaque page cover')
assert(not host.pageReveal:covered() or host.pageReveal:allowsCharacterEdit(),'transparent selection preparation blocked role edits')
for _=1,4 do
 if not host.pageReveal:covered()then break end
 OnUpdate(1/60)
end
state=portrait:status().selection
assert(not host.pageReveal:covered() and not cover.visible and state.phase=='building',
 'selection fallback did not admit the page before the portrait was ready')
local details=host.root:GetChild('characterPanel'):GetChild('details')
local info=host.characterSelection.info
local published=details
local motion=details:GetChild('infoMotion')
if motion then
 published=nil
 for _,box in ipairs(motion:GetChildren())do
  local name=box:GetChild('name')
  if box.visible and name and name.text==info.name then published=box;break end
 end
end
assert(published and details.visible and published:GetChild('name').text==info.name and info.deckSize==10,'click lost the real loadout')
for _,name in ipairs({'stats','gold','v25Story','relic','relicText'})do
 assert(published:GetChild(name).text~='',name)
end
assert(not portrait:readyForPage('menu',false,'ironclad'),'negative control requires a real paused menu-scene dependency')
local progress=portrait:status().selection
assert(host:openStarterDeck(),'decorative selection work blocked the public browser entry')
assert(Gate.intent(host).page=='deckPanel')
for i=1,60 do
 OnUpdate(1/60)
 if not host.pageReveal:covered()then break end
end
state=portrait:status().selection
assert(state.phase=='building' and state.nextIndex==progress.nextIndex,'covered selection kept constructing portrait controls')
assert(host.deckUI.visible and not host.deckUI.pending and not host.deckUI.calibrating)
assert(platform.presentationReady(Gate.intent(host)) and not host.pageReveal:covered(),'hidden selection portrait blocked the actual preview entry readiness')
assert(not host.root:GetChild('characterPanel').visible and host.root:GetChild('deckPanel').visible)
print('CHARACTER_BROWSER_PASS')`);
});

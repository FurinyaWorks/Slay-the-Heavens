import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildUI} from '../scripts/build-ui.mjs';
import {buildLuaData,luaString,toLua} from '../scripts/build-lua-data.mjs';
import {nativeAudioBuildArgs} from '../scripts/build-native-audio-game.mjs';
import {bindOverlayPager,overlayPagerNames} from '../scripts/deck-ui-layout.mjs';
import {bindCardQuality} from '../scripts/card-quality-templates.mjs';
import {bindPageMaterials} from '../scripts/page-material-templates.mjs';
import {runLua} from '../scripts/test-lua.mjs';

const child=(node,name)=>(node.children??node.controls).find(control=>control.name===name);
const count=node=>1+(node.children??[]).reduce((total,control)=>total+count(control),0);

test('deck and relic pagers lease only passive native artwork on unchanged native receivers',t=>{
  const generated=mkdtempSync(join(tmpdir(),'overlay-pager-art-'));
  t.after(()=>rmSync(generated,{recursive:true,force:true}));
  const {options}=nativeAudioBuildArgs(['base.gil','--work-key=offline-candidate']);
  buildUI(generated,undefined,{...options,experimentalCharacters:false});
  buildLuaData('data',join(generated,'abyss_data.lua'));
  const layout=JSON.parse(readFileSync(join(generated,'game-ui.json'),'utf8'));
  const templates=JSON.parse(readFileSync(join(generated,'game-ui-templates.json'),'utf8'));
  const indices=Object.fromEntries(templates.map(({name},index)=>[name,index+1]));
  const quality={tiers:bindCardQuality(indices,Object.values(indices),templates)};
  function pageBinding(definitions) {
    const ids=Object.fromEntries(definitions.map(({name},index)=>[name,index+1]));
    return bindPageMaterials(ids,Object.values(ids),definitions).overlayPager;
  }
  const older=templates.filter(({name})=>!name.startsWith('AbyssOverlayRelicClose'));
  assert.equal(pageBinding(older).relicPanel.length,8);
  assert.throws(()=>pageBinding(templates.filter(({name})=>name!=='AbyssOverlayRelicCloseHover')),
    /Invalid native page material binding AbyssOverlayRelicCloseHover/);
  const registered=pageBinding(templates);
  const binding=bindOverlayPager(name=>{
    const index=templates.findIndex(t=>t.name===name);
    assert(overlayPagerNames.includes(name)&&index>=0);
    assert.equal(count(templates[index]),15);
    return {name,templateIndex:index+1,nodes:15};
  });
  assert.deepEqual(registered,binding);
  for(const name of ['deckPanel','relicPanel']){
    assert.equal(binding[name].length,name==='relicPanel'?12:8);
    for(const {path} of binding[name]){
      const stage=child(layout,'stage');
      const receiver=path.slice(0,3).reduce(child,stage);
      const shell=path.reduce(child,stage);
      assert.equal(receiver.kind,'presetButton');
      assert.equal(receiver.states[path[3]],path[3]);
      assert.deepEqual(shell.children,[]);
    }
  }
  const entry=join(generated,'overlay-pager-art.lua');
  writeFileSync(entry,`
package.path=${luaString(generated+'/?.lua;')}..package.path
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Grid=require('abyss_deck_grid')
local Deck=require('abyss_deck_ui')
local Relics=require('abyss_relic_view_ui')
local stage=F.control({children=F.Layout}):GetChild('stage')
local deckPanel,relicPanel=stage:GetChild('deckPanel'),stage:GetChild('relicPanel')
local binding=${toLua(binding)}
local live,created,peak=0,0,0
local hold,fail,teardown,retired,delay,finish
local function create(_,mount,name)
    assert(#mount:GetChildren()==0,'duplicate active paint')
    if fail then return end
    local control=F.control(assert(F.Templates[name]),mount)
    if delay then
        delay=false
        local children=control.children
        control.children={}
        finish=function()
            if control.alive then
                control.children=children
                mount.children[name]=control
            end
        end
    else
        mount.children[name]=control
    end
    live,created=live+1,created+1;peak=math.max(peak,live)
    if teardown then teardown() end
    return control
end
local function destroy(control)
    if retired then error('native destroy after engine retirement') end
    if hold then return false end
    control.parent.children[control.name]=nil
    if control.alive then F.destroyControl(control);live=live-1 end
    return true
end
local pager=Grid.newOverlayPager(stage,binding,create,destroy)
local browser=F.deckBrowser()
local Quality=require('abyss_card_quality_factory')
local function nativeImageFill(control)
    if control.kind=='image' then
        function control:SetFillUnused()self.fill=nil end
        function control:SetFillHorizontal(side,amount)
            assert(side=='right' and amount==.5)
            self.fill={side,amount}
        end
    end
    for _,child in ipairs(control:GetChildren())do nativeImageFill(child) end
end
local quality=Quality.new(stage,function(_,parent,name)
    local control=browser.create(parent,{name=name})
    nativeImageFill(control)
    return control
end,browser.destroy,${toLua(quality)})
assert(quality.currentTier()=='A')
local platform={overlayPager=pager,deckBrowser=browser,imageSource='static',imageFillRight='right',
    color=function(r,g,b,a)return{r=r,g=g,b=b,a=a}end,
    mobileRunHud={relicBar=F.Theme.officialAssets.battleRelicBar,hit=44},
    keyEvents={KeyboardCraftspersonKey38Down='left',KeyboardCraftspersonKey39Down='right'},
    cursorEvents={CursorDown='down',CursorUp='up'}}
local deck=Deck.new(deckPanel,F.Presentation,'click',platform,function()return false end)
local relics
relics=Relics.new(relicPanel,stage:GetChild('relicBar'),'click',platform,function()return''end,
    function()return relics:close()end,function()end)
local run=require('abyss_run').new(F.Data,42)
while #run.deck<11 do
    local item=F.Combat.copy(run.deck[1]);item.uid=100+#run.deck
    run.deck[#run.deck+1]=item
end
run.relics={'burning_blood','frozen_eye'}
local function settle()
    for _=1,90 do deck:update(.016);if not deck.pendingGrid then break end end
    assert(not deck.pendingGrid and not deck.prepareError,deck.prepareError)
end
local function look(panel,visible)
    for _,group in ipairs(binding[panel])do
        local mount=stage
        for _,name in ipairs(group.path)do mount=assert(mount:GetChild(name))end
        local children=mount:GetChildren()
        assert(#children==(visible and 1 or 0),mount.name)
        if visible then assert(children[1].name==group.parts[1].name)end
    end
end
assert(live==0 and created==0)
fail=true;assert(not deck:open(run) and live==0 and not deck.visible)
fail=false;assert(deck:open(run) and live==8)
settle();look('deckPanel',true);look('relicPanel',false)
local deckButton=deckPanel:GetChild('next'):GetChild('hit')
assert(deckButton.sizeDeltaX==200 and deckButton.sizeDeltaY==48)
assert(deckPanel.keyListeners.right() and deck.pageIndex==2);settle()
assert(deckPanel.keyListeners.left() and deck.pageIndex==1);settle()
assert(not relics:open(run,1) and live==8 and created==8)
hold=true;assert(deck:close() and live==8 and not deckButton.click())
assert(not relics:open(run,1) and live==8 and created==8)
hold=false;pager:service(.25);assert(live==0)
assert(relics:open(run,1) and live==12 and created==20)
look('deckPanel',false);look('relicPanel',true)
local relicButton=relicPanel:GetChild('next'):GetChild('hit')
assert(relicButton.sizeDeltaX==180 and relicButton.sizeDeltaY==84)
assert(relicButton:GetChild('pressed'):GetChild('label').text=='下一页')
local press={touchId=8}
relicButton.listeners.down(press);relicButton.listeners.up(press)
assert(relicButton.click(press) and relics.selectedIndex==2)
local closeButton=relicPanel:GetChild('close'):GetChild('hit')
assert(closeButton.sizeDeltaX==96 and closeButton.sizeDeltaY==84)
assert(closeButton:GetChild('normal'):GetChild('label').text=='关闭')
local setRelicVisible,rejectHide=relicPanel.SetVisible,true
function relicPanel:SetVisible(value)
    if not value and rejectHide then return false end
    return setRelicVisible(self,value)
end
local closeTouch={touchId=9}
closeButton.listeners.down(closeTouch);closeButton.listeners.up(closeTouch)
assert(closeButton.click(closeTouch) and relicPanel.visible and live==12)
assert(not relicButton.click(press) and not closeButton.click(closeTouch))
pager:service(.25)
assert(relicPanel.visible and live==12 and not deck:open(run),'rejected hide removed current art or admitted another lease')
rejectHide=false;pager:service(.25)
assert(not relicPanel.visible and live==0 and not closeButton.click(closeTouch))
assert(deck:open(run) and live==8 and deckPanel:GetChild('next'):GetChild('hit')==deckButton)
assert(deck:close() and live==0 and peak==12)

-- The same physical deck shell is also the card/power reader and mandatory
-- card choice. A declined older close may no longer hide those new owners.
local setDeckVisible,rejectDeck,duringHide=deckPanel.SetVisible,false
function deckPanel:SetVisible(value)
    if not value and rejectDeck then
        if duringHide then duringHide() end
        return false
    end
    return setDeckVisible(self,value)
end
local function rejectClose()
    assert(deck:open(run))
    rejectDeck=true
    assert(deck:close() and deckPanel.visible and live==8)
end
local function closeDirect()
    rejectDeck=false
    assert(deck:close() and not deckPanel.visible and live==0)
end
rejectClose()
assert(deck:inspectText(run,'能力','这条规则属于新的只读面板。'))
pager:service(.25)
assert(deck.visible and deckPanel.visible and live==8)
closeDirect()
run.combat=F.Combat.new(F.Data,{enemies={'red_louse'},deck={'defend'},seed=42})
local read={battle=run.combat,slot=1}
rejectClose()
assert(deck:openCardFocus(run,read,function()return true end))
pager:service(.25)
assert(deck.focusRead==read and deckPanel.visible and live==8)
closeDirect()
local choice={token=77,op='exhaust',cards={F.Combat.copy(run.deck[1])}}
local function mandatory()return deck:open(run,choice,function()end) end
rejectClose()
assert(mandatory())
pager:service(.25)
assert(deck.choiceToken==77 and deckPanel.visible and live==8)
closeDirect()
rejectClose()
duringHide=function()assert(not mandatory(),'reentrant old native setter admitted a competing root')end
assert(pager:service(.25),'required choice needs a refresh after reentrant native setter')
duringHide=nil
assert(mandatory())
pager:service(.25)
assert(deck.choiceToken==77 and deckPanel.visible and live==8)
closeDirect()
assert(deck:open(run))
rejectDeck=true
local calls=0
duringHide=function()
    calls=calls+1
    assert(not mandatory(),'first native hide admitted a new mandatory owner')
end
assert(deck:close() and calls==1 and deckPanel.visible and live==8)
duringHide=nil
assert(pager:service(0),'first native hide must schedule mandatory recovery')
assert(mandatory())
pager:service(.25)
assert(deck.choiceToken==77 and deckPanel.visible and live==8)
closeDirect()
run.combat=nil

-- The native root is accepted before its child enumeration and parent
-- attachment read back. Only the original action can publish it next update.
local Overlays=require('abyss_game_ui_overlays')
local refreshed=0
local host={run=run,deckUI=deck,relicUI=relics,mode='map',potionUI={},
    battleUI={},characterSelection={},refresh=function()refreshed=refreshed+1 end}
host.openDeck=Overlays.openDeck(function()return false end,host)
host.openRelics=Overlays.openRelics(host,function()return false end,platform)
host.mode='menu'
local prior=created
assert(not host:openRelics(1) and created==prior,'title opened an out-of-run relic lease')
host.mode='map'
delay=true
assert(host:openDeck() and not deck.visible and not deckPanel.visible and created==prior+1)
assert(not host:openRelics(1) and not host:openDeck(),'a second action replaced the pending owner')
pager:service(.016);assert(not deck.visible and created==prior+1)
finish();pager:service(.016)
assert(deck.visible and deckPanel.visible and refreshed==1 and created==prior+8)
assert(deck:close())
delay=true;assert(host:openRelics(1) and not relicPanel.visible)
run.roomGeneration=(run.roomGeneration or 0)+1
pager:service(.016)
finish();pager:service(.016)
assert(not relics.visible and not deck.visible and live==0 and refreshed==1,'stale room revived a pending overlay')
prior=created
assert(not host:openRelics(3) and not host:openDeck('draw') and created==prior,'invalid input created a lease')
delay=true;assert(host:openDeck() and not deckPanel.visible)
host.mode='battle'
pager:service(.016)
finish();pager:service(.016)
assert(not deck.visible and live==0 and refreshed==1,'new battle intent inherited old deck request')
host.mode='map'
delay=true;assert(host:openRelics(2) and not relics.visible)
run.relics[2]='vajra'
finish();pager:service(.016)
assert(not relics.visible and live==0 and refreshed==1,'deferred click changed its relic identity')
delay=true;assert(host:openRelics(2) and not relics.visible)
finish();pager:service(.016)
assert(relics.visible and relics.selectedIndex==2 and refreshed==2 and live==12 and peak==12)
assert(deck:close() and live==0)

local callbackPager=Grid.newOverlayPager(stage,binding,create,destroy)
delay=true
assert(callbackPager:prepare('deckPanel',function()return true end,function()
    callbackPager:abandon()
    error('refresh aborted by native teardown')
end))
finish();callbackPager:service(.016)
assert(callbackPager.dead and callbackPager:release())
-- The test engine owns and destroys the abandoned callback's native controls.
for _,group in ipairs(binding.deckPanel)do
    local mount=stage
    for _,name in ipairs(group.path)do mount=mount:GetChild(name) end
    for _,control in ipairs(mount:GetChildren())do destroy(control) end
end
assert(live==0)
teardown=function()retired=true;pager:abandon();F.destroyControl(stage)end
assert(not deck:open(run))
pager:service(.25)
assert(retired and pager:release())
print('OVERLAY_PAGER_ART_PASS')
`);
  const result=runLua(entry);
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/OVERLAY_PAGER_ART_PASS/);
});

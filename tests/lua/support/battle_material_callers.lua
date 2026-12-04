local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local GameUI=require('abyss_game_ui')
local binding=require('abyss_page_material_binding')
local canvas=F.control({children=F.Layout})
local actors=F.monsterActors()
package.loaded.abyss_art_features={schemaVersion=2,flags={
    cards=false,menuBackground=false,selectionAvatar=false,battlePortrait=false,monsters=false}}
local templates={}
for _,group in ipairs(binding.groups) do
    for _,part in ipairs(group.parts) do templates[part.templateIndex]=part.name end
end
for _,part in ipairs({binding.powerTip,binding.rewardBag,binding.relicShape}) do
    templates[part.templateIndex]=part.name
end
for _,part in pairs(binding.roomScenery) do templates[part.templateIndex]=part.name end
local host,serial,engineRetired,onRetire=nil,0,false,nil
local originalNew=GameUI.new
GameUI.new=function(...) host=originalNew(...);return host end
script={object=canvas,GetParam=function()return false end,EnableUpdate=function(self,v)self.updating=v end}
Enum={CursorEventType={CursorClick='click'},ImageSource={StaticReference='static'},
    Device={Mobile='mobile',Controller='controller',MobileController='mobile-controller'}}
Color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end
package.loaded.abyss_monster_actor_binding={enabled=true,templateIndex=actors.templateIndex,
    containerTemplateIndex=actors.containerTemplateIndex,powerTemplateIndex=actors.powerTemplateIndex}
local function instantiate(index,parent)
    assert(not engineRetired)
    local name=templates[index]
    if not name then return actors.instantiate(index,parent) end
    local node=F.control(assert(F.Templates[name]),parent)
    serial=serial+1;parent.children['material'..serial]=node
    return node
end
game={IsTestPlay=function()return false end,GetUICanvasSize=function()return 1280,720 end,
    InstantiateClientUIControl=instantiate,DestroyClientUIControl=function(node)
        assert(not engineRetired)
        local retired=actors.destroy(node)
        if onRetire and node.name==binding.powerTip.name then
            local callback=onRetire;onRetire=nil
            callback()
        end
        return retired
    end,GetDevice=function()return 'mobile' end,GetCursorUIPos=function()return 0,0 end,
    ServerSignal=function()return {SendSignal=function()end}end}

dofile('src/lua/abyss_ui.lua');OnStart();GameUI.new=originalNew
assert(host and script.updating,'opt-in mobile UI should start with pruned HUD controls')
local root=canvas:GetChild('stage');root.ui=host
local function finishReveal()
    for _=1,150 do
        if not host.pageReveal:covered() and not (host.prologue and host.prologue:covering()) then return end
        OnUpdate(.05)
    end
    error('page publication never completed')
end
finishReveal()
local title=root:GetChild('menuPanel'):GetChild('menuRuinsScene'):GetChild('menuRedBackground')
assert(#title:GetChildren()==18,'title batches were never mounted')
assert(host:start());finishReveal()
assert(host:selectCharacter('traveler'));finishReveal()
assert(host:selectElement('ironclad'));finishReveal()
assert(host:confirmCharacter());finishReveal()
assert(#title:GetChildren()==0,'departed title retained material')
local nodePanel=root:GetChild('nodePanel')
local neow=nodePanel:GetChild('eventView'):GetChild('neowFigure'):GetChild('roomMaterial')
local figure=assert(neow:GetChildren()[1],'production entry did not mount Neow scenery')
assert(figure.name=='AbyssNodeNeowFigure')
host.nodeUI:retireRun()
assert(not figure.alive and #neow:GetChildren()==0,'retired room retained Neow scenery')

host.run.phase,host.run.floor='map',1
assert(Run.startCombat(host.run,'raven_adept_solo'))
host:refresh();finishReveal()
local panel=root:GetChild('battlePanel')
local tips=panel:GetChild('statusInfo'):GetChild('powerTips')
local battle=host.run.combat
F.Combat.addStatus(battle.enemies[1],'strength',2)
assert(host.battleUI:openHelp({index=1,powerTips=true},panel,true))
assert(#tips:GetChildren()>0,'battle info did not allocate native tooltip boxes')
local replacement={}
onRetire=function() assert(host.battleUI:openHelp({index=1,powerTips=true},replacement,true)) end
assert(not host.battleUI:dismissEnemyHelp(panel),'stale close reported ownership after reentry')
assert(host.battleUI.info.source==replacement and #tips:GetChildren()>0,'retirement lost the replacement tooltip')
assert(host.battleUI:dismissEnemyHelp(replacement))
assert(#tips:GetChildren()==0,'closed detail retained native boxes')

assert(host.battleUI:openHelp({index=1,powerTips=true},panel,true))
battle.enemies[1].hp=1
F.win(host,root)
finishReveal()
assert(host.run.combat==battle and #tips:GetChildren()==0)
local gold=panel:GetChild('goldReward')
for _,state in ipairs({'normal','hover','pressed','disabled'}) do
    assert(#gold:GetChild(state):GetChild('rewardIcon'):GetChildren()==1,'reward face never mounted')
end
F.click(root,'battlePanel','goldReward')
assert(host.run.rewards.goldClaimed,'gold click did not claim the reward')
for _,state in ipairs({'normal','hover','pressed','disabled'}) do
    assert(#gold:GetChild(state):GetChild('rewardIcon'):GetChildren()==0,'claimed reward retained its icon')
end
host.run.rewards.stolenGold={amount=7,claimed=false}
host:refresh()
local stolen=panel:GetChild('stolenGold'):GetChild('normal'):GetChild('rewardIcon')
assert(#stolen:GetChildren()==1,'stolen gold face never mounted')
assert(host:disable())
assert(#stolen:GetChildren()==0,'disable retained a live reward material')
engineRetired=true
OnDestroy()

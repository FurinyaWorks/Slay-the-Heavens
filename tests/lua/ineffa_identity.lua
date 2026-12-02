local Select=require('abyss_character_select')
local Data,Presentation=require('abyss_data'),require('abyss_presentation')
local Run=require('abyss_run')
local Admission=require('abyss_run_admission')

local options=Select.options('defect')
assert(options.character=='defect' and options.experimental)
assert(Admission.accepts(Data,options))
assert(not Admission.accepts(Data,{character='defect',campaignProfile='competition-two-act'}))
local run=Run.new(Data,'42',options)
assert(run.character=='defect' and run.characterProfile.id=='defect')
assert(run.data.experimentalCharacter=='defect' and run.data.runCardCharacter=='defect')
assert(run.maxHp==75 and #run.deck==10 and run.relics[1]=='cracked_core')
assert(Run.startRoomCombat(run,'normal'))
assert(run.combat.player.maxHp==75 and run.combat.orbs.slots==3)
assert(#run.combat.orbs.balls==1 and run.combat.orbs.balls[1].kind=='lightning')

local info=Select.preview(Data,Presentation,'defect')
assert(info.id=='defect' and info.name=='伊涅芙',info.name)
assert(info.maxHp==75 and info.deckSize==10 and info.profile.startingOrbSlots==3)
assert(info.relics[1].id=='cracked_core' and info.relics[1].name=='破损核心')

local F=dofile('tests/lua/support/game_ui_fixture.lua')
local ui,root=F.fixture()
assert(ui:start() and ui:selectCharacter('traveler') and ui:selectElement('defect'))
local panel=root:GetChild('characterPanel')
local details=panel:GetChild('details')
local function shown(text,expected)
    assert(type(text)=='string' and text:find(expected,1,true),tostring(text))
    for _,old in ipairs({'旅行者','雷元素荧','Electro Traveler'}) do
        assert(not text:find(old,1,true),text)
    end
end
shown(panel:GetChild('elements'):GetChild('element3'):GetChild('hit'):GetChild('normal'):GetChild('label').text,'伊涅芙')
local infoPanel=details
local motion=details:GetChild('infoMotion')
if motion then
    for _,row in ipairs(motion:GetChildren()) do
        if row.visible and row:GetChild('name').text=='伊涅芙' then infoPanel=row;break end
    end
end
shown(infoPanel:GetChild('name').text,'伊涅芙')
local bio=infoPanel:GetChild('v25Story') or panel:GetChild('hint')
assert(bio.visible)
shown(bio.text,'挪德卡莱机关人偶 · 3 充能球槽')
shown(infoPanel:GetChild('relic').text,'破损核心')
assert(ui:confirmCharacter() and ui.run.character=='defect')
assert(Run.startRoomCombat(ui.run,'normal'))
ui:refresh()
local battlePanel=root:GetChild('battlePanel')
local name=battlePanel:GetChild('hero'):GetChild('name')
assert(name.visible)
shown(name.text,'伊涅芙')
assert(ui.battleUI:openHelp({index=0}))
shown(battlePanel:GetChild('statusInfo'):GetChild('title').text,'伊涅芙')
for _,phase in ipairs({'victory','defeat'}) do
    ui.run.phase=phase
    ui:refresh()
    local result=root:GetChild('menuPanel'):GetChild('result')
    shown(result:GetChild('subtitle').text,'伊涅芙')
    local chrome=result:GetChild('v25ResultChrome')
    if chrome then shown(chrome:GetChild('hud'):GetChild('name').text,'伊涅芙') end
end
print('INEFFA_IDENTITY_PASS')

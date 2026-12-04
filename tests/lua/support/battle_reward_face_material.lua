local binding=...
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Materials=require('abyss_reward_material')
local Layout=require('abyss_battle_reward_layout')
local Queue=require('abyss_encounter_queue')
local Formation=require('abyss_encounter_formation')
local resolvers={require('abyss_room_encounters'),require('abyss_act2_enemies'),require('abyss_act3_enemies'),(require('abyss_act4_enemies'))}
local Catalog=require('abyss_combat_catalog')
local _,catalog=Catalog.prepare(F.Data)
catalog.enemies=Catalog.enemies(F.Data)
require('abyss_combat_enemy_setup').register(catalog)
local function noThieves(id)
    local enemy=assert(catalog.enemies[id],id)
    assert(not enemy.ai or enemy.ai.kind~='looter',id)
    return {id=id}
end
local eliteCount=0
for act,resolver in ipairs(resolvers)do
    local rules=Queue.rules(act)
    local sources={}
    for _,record in ipairs(rules.elite)do sources[record[1]]=true end
    for _,source in ipairs(rules.fixedElite or {})do sources[source]=true end
    for source in pairs(sources)do
        eliteCount=eliteCount+1
        local encounter=assert(resolver.resolve(source,'elite'))
        if encounter.sourceEncounter then
            for selected=0,7 do
                Formation.assemble(encounter.sourceEncounter,{construct=noThieves,misc={
                    integer=function(_,maximum)return math.min(selected,maximum) end,
                }})
            end
        else
            for _,id in ipairs(encounter.enemies)do noThieves(id) end
        end
    end
end
assert(eliteCount==10)
assert(resolvers[1].resolve('Looter','normal').enemies[1]=='looter' and not resolvers[1].resolve('Looter','elite'))
assert(resolvers[2].resolve('2 Thieves','normal').enemies[2]=='mugger' and not resolvers[2].resolve('2 Thieves','elite'))

local Emerald=dofile('tests/lua/support/emerald_run_fixture.lua')
for _,blackStar in ipairs({false,true})do
    local run,map,id=Emerald.fixture(blackStar)
    run.potionChanceModifier=60
    assert(Emerald.Nodes.enter(run,map,id))
    local rewards=Emerald.victory(run)
    assert(rewards.emeraldKey and not rewards.goldClaimed and not rewards.cardResolved and not rewards.stolenGold)
    assert(#rewards.relics==(blackStar and 2 or 1))
    assert((rewards.potion~=nil)==(not blackStar))
end

local stage=F.control({children=F.Layout}):GetChild('stage')
local battle=stage:GetChild('battlePanel')
local held,created,live=false,0,0
local faceLive,facePeak=0,0
local teardown
local function control(name)return battle:GetChild(name) or battle:GetChild('potionHelp'):GetChild(name)end
local button=control('claimPotion')
local function create(_,mount,name)
    assert(#mount:GetChildren()==0)
    local root=F.control(assert(F.Templates[name]),mount)
    mount.children[name]=root
    created,live=created+1,live+1
    if name:match('^AbyssRewardFace') then faceLive=faceLive+1;facePeak=math.max(facePeak,faceLive) end
    if teardown and teardown.port=='create' then teardown.call() end
    return root
end
local function destroy(root)
    if teardown and teardown.port=='destroy' then teardown.call();return false end
    root.parent.children[root.name]=nil
    if held then return false end
    assert(root.alive)
    F.destroyControl(root);live=live-1
    if root.name:match('^AbyssRewardFace') then faceLive=faceLive-1 end
    return true
end
local material=Materials.new(stage,binding.rewardBag,create,destroy,nil,binding.rewardFaces)
local owner={active=true,rewardRender=0}
Layout.bindMaterial(battle,owner,material)
local run={rewards={goldClaimed=true,cardResolved=true,relics={}}}
local function render(listing,stolen,potion,mobile)
    owner.rewardRender=owner.rewardRender+1
    return Layout.render({listing=listing,run=run,stolen=stolen,pendingPotion=listing and potion~=false},control,nil,mobile)
end
local clicks=0
button:AddCursorEventListener('click',function()clicks=clicks+1 end)
assert(material:ready() and live==0)
render(true)
assert(button.visible and live==4 and created==4 and material:ready())
for state,part in pairs(binding.rewardFaces)do
    local shell=button:GetChild(state):GetChild('stsRewardFace')
    assert(shell.visible and #shell:GetChild(part.name):GetChildren()==6)
end
button.click();assert(clicks==1)
held=true
render(false)
assert(not button.visible and live==4)
render(true)
local ready,why=material:ready()
assert(not ready and why==nil and not button.visible and live==4 and created==4)
held=false
assert(material:service(.25) and material:ready() and created==8 and live==4)
render(true)
assert(button.visible and created==8)
button.click();assert(clicks==2)
assert(material:release() and live==0 and material:ready())

local unclaimed={claimed=false}
local function retireAndRecover(old,new,setup)
    assert(control(old).visible)
    held=true;render(false)
    setup()
    assert(not control(old).visible and not control(new).visible and facePeak<=24)
    local ready,why=material:ready()
    assert(not ready and why==nil and not material:service(.25))
    held=false
    for _=1,2 do if material:service(.25) then break end end
    assert(material:ready())
end

render(false);render(true,unclaimed,false)
retireAndRecover('stolenGold','emeraldKeyReward',function()
    -- The existing six-row presentation matrix includes a controlled potion.
    run.rewards={goldClaimed=false,cardResolved=false,relics={unclaimed,unclaimed},emeraldKey=unclaimed}
    render(true)
    assert(faceLive==24) -- Five new rows plus the detached thief row.
end)
render(true)
local previous
for _,name in ipairs({'goldReward','relicReward1','relicReward2','emeraldKeyReward','claimPotion','cardReward'})do
    local row=control(name)
    assert(row.visible and (not previous or row.y<previous))
    previous=row.y
end
assert(faceLive==24 and facePeak==24)
local mobile=F.Theme.officialAssets.mobileRunHud
local mobileRows=Layout.mobileLayouts(setmetatable({contentTop=mobile.relicBar.origin[2]-mobile.hit/2},{__index=mobile}))
render(true,nil,true,mobileRows)
assert(control('goldReward').y==mobileRows[2].rowOrigin[2])
assert(control('cardReward').y==control('goldReward').y-5*mobileRows[2].rowStep and faceLive==24)
render(false)
run.rewards={goldClaimed=true,cardResolved=true,relics={},emeraldKey=unclaimed}
render(true,nil,false)
retireAndRecover('emeraldKeyReward','stolenGold',function()
    run.rewards={goldClaimed=true,cardResolved=true,relics={}}
    render(true,unclaimed,false)
    assert(faceLive==4)
end)
render(true,unclaimed,false)
assert(control('stolenGold').visible and faceLive==4)
render(false)
assert(live==0)

render(false);render(true)
assert(button.visible and live==4)
held=true;render(false);held=false
local function engineDestroyed()
    teardown=nil;material:abandon();F.destroyControl(stage)
end
teardown={port='destroy',call=engineDestroyed}
assert(not material:service(.25) and material.abandoned() and material:release() and live==4)

stage=F.control({children=F.Layout}):GetChild('stage')
battle=stage:GetChild('battlePanel')
material=Materials.new(stage,binding.rewardBag,create,destroy,nil,binding.rewardFaces)
Layout.bindMaterial(battle,owner,material)
teardown={port='create',call=engineDestroyed}
assert(render(true)==false and material.abandoned())
print('BATTLE_REWARD_FACE_MATERIAL_PASS')

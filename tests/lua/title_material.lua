package.path='./src/lua/?.lua;'..package.path
local function control()
    return {alive=true,visible=true,children={},GetChildren=function(self)return self.children end,
        GetChild=function(self,key)return self[key]end,SetVisible=function(self,v)self.visible=v end}
end
local stage=control()
stage.bg=control();stage.logo=control()
local binding={groups={{path={'bg'},parts={{templateIndex=1,nodes=2},{templateIndex=2,nodes=2}}},
    {path={'logo'},parts={{templateIndex=3,nodes=2}}}}}
local fail,skipDestroy,reenter,owner,created=0,false,false,nil,0
local function create(index,mount)
    local root=control();root.parent=mount;root.children={control()};created=created+1
    table.insert(mount.children,root)
    if reenter then reenter=false;owner:request(false)end
    if fail>0 then fail=fail-1;error('attached then threw')end
    return root
end
local function destroy(root)
    if skipDestroy then return true end
    local siblings=root.parent.children
    local keep={}
    for _,other in ipairs(siblings)do if other~=root then keep[#keep+1]=other end end
    root.parent.children=keep;root.alive=false
end
owner=require('abyss_title_material').new(stage,binding,create,destroy)
assert(owner:ready())
owner:request(true);owner:step()
assert(created==2 and not owner:ready() and not stage.bg.visible and not stage.logo.visible)
owner:step()
assert(owner:ready() and created==3 and stage.bg.visible and stage.logo.visible)
owner:step();assert(created==3)
skipDestroy=true
owner:request(false)
assert(not owner:ready() and not stage.bg.visible and #stage.bg:GetChildren()==2)
skipDestroy=false;assert(owner:release() and owner:ready() and #stage.bg:GetChildren()==0 and #stage.logo:GetChildren()==0)
owner:request(true);fail=1;owner:step()
assert(not owner:ready() and #stage.bg:GetChildren()==0)
owner:step();owner:step();assert(owner:ready())
owner:request(false);owner:request(true)
reenter=true;owner:step()
assert(owner:ready() and not owner.wanted and #stage.bg:GetChildren()==0)
owner:request(true);fail=2;owner:step();owner:step()
local ready,why=owner:ready()
assert(not ready and why and #stage.bg:GetChildren()==0 and not stage.logo.visible)
owner:request(false);owner:request(true);owner:step();owner:step()
assert(owner:ready() and created==13)
print('TITLE_MATERIAL_PASS')
local rewardStage=control()
local battle=control();rewardStage.battlePanel=battle
for _,name in ipairs({'goldReward','stolenGold'})do
    local button=control();battle[name]=button
    for _,state in ipairs({'normal','hover','pressed','disabled'})do
        button[state]=control();button[state].rewardIcon=control()
    end
end
local bags=require('abyss_reward_material').new(rewardStage,{templateIndex=7,nodes=2},create,destroy)
local before=created
bags:setRow('goldReward',true);assert(created==before)
bags:setPage(true);bags:setRow('goldReward',true)
assert(created==before+4 and bags:ready())
local first=battle.goldReward.normal.rewardIcon:GetChildren()[1]
bags:setRow('goldReward',true);assert(created==before+4)
bags:setRow('stolenGold',true);assert(created==before+8)
bags:setRow('goldReward',false)
assert(not first.alive and #battle.goldReward.pressed.rewardIcon:GetChildren()==0)
assert(#battle.stolenGold.normal.rewardIcon:GetChildren()==1)
bags:setPage(false);assert(bags:ready() and #battle.stolenGold.normal.rewardIcon:GetChildren()==0)
print('REWARD_BAG_PASS')
local stageTips=control()
stageTips.battlePanel=control();stageTips.battlePanel.statusInfo=control()
local layer=control();stageTips.battlePanel.statusInfo.powerTips=layer
local function tipCreate(_,parent)
    local tip=control();tip.parent=parent
    for _,key in ipairs({'edge','face','copy'})do tip[key]=control();table.insert(tip.children,tip[key])end
    table.insert(parent.children,tip)
    return tip
end
local tips=require('abyss_power_tip_material').new(stageTips,{templateIndex=8,nodes=4},tipCreate,destroy)
tips:setPage(true)
local one=tips:box(1);local two=tips:box(2)
assert(tips:trim(2) and tips:box(1)==one)
assert(tips:trim(1) and not two.alive and one.alive)
assert(tips:setPage(false) and not one.alive and #layer:GetChildren()==0)
print('POWER_TIP_PASS')
local relicPool=control()
local function relicImage(_,parent)
    local shape=control();shape.parent=parent
    table.insert(parent.children,shape)
    return shape
end
local shapes=require('abyss_relic_shapes').new({templateIndex=9,nodes=1},relicImage,destroy)
shapes:setRegion('bar',true)
local images=shapes:prepare(relicPool,'bar',5);assert(#images==5 and #relicPool:GetChildren()==5)
local old=images[1];local current=shapes:prepare(relicPool,'bar',3)
assert(not old.alive and #current==3)
skipDestroy=true;assert(not shapes:setRegion('bar',false) and not shapes:allowed('bar') and #relicPool:GetChildren()==3)
skipDestroy=false;assert(shapes:setRegion('bar',false) and #relicPool:GetChildren()==0 and not current[1].alive)
print('RELIC_SHAPES_PASS')

local title=require('abyss_title_material')
local power=require('abyss_power_tip_material')
local relic=require('abyss_relic_shapes')
local reward=require('abyss_reward_material')
local scenery=require('abyss_node_ui_scenery')
local cards=require('abyss_node_ui_materials')
local cases={}
local function add(parent,name)
    local node={name=name,children={},alive=true,visible=true,parent=parent}
    function node:GetChildren() return self.children end
    function node:GetChild(key)
        for _,child in ipairs(self.children) do if child.name==key then return child end end
    end
    function node:SetVisible(value) self.visible=value end
    if parent then parent.children[#parent.children+1]=node end
    return node
end
local function destroy(root)
    local children=root.parent.children
    for i,child in ipairs(children) do
        if child==root then table.remove(children,i); root.alive=false; return true end
    end
    root.alive=false
end
local function create(_,mount,name) return add(mount,name) end
local part={templateIndex=1,nodes=1,name='art'}

function cases.title()
    local stage=add(nil,'stage')
    local mount=add(stage,'paint')
    local owner=title.new(stage,{groups={{path={'paint'},parts={part,part,part}}}},create,destroy)
    owner:request(true)
    owner:step()
    assert(#mount.children==2 and not owner:ready() and not mount.visible)
    owner:request(false)
    assert(#mount.children==0 and owner:ready())
    owner:request(true)
    owner:step()
    owner:step()
    assert(#mount.children==3 and owner:ready() and mount.visible)
    -- Exercise the real game teardown dispatcher with a material-owning child.
    local view={mapUI={onEngineDestroy=function() end},nodeUI={onEngineDestroy=function() assert(owner:release()) end},
        deckUI={onEngineDestroy=function() end},battleUI={onEngineDestroy=function() end}}
    local onEngineDestroy=require('abyss_game_ui_lifecycle').onEngineDestroy(view)
    onEngineDestroy()
    assert(view.disabled and #mount.children==0 and not mount.visible)
end

function cases.scenery()
    local root=add(nil,'nodePanel')
    local specs={
        AbyssNodeShopRoom={'shopRoom'},AbyssNodeShopCloth={'shopView','v25ShopCloth'},
        AbyssNodeNeowFigure={'eventView','neowFigure'},AbyssNodeTreasureField={'treasureView','v25TreasureField'},
        AbyssNodeTreasureClosed={'treasureView','closed'},AbyssNodeTreasureOpen={'treasureView','open'},
        AbyssNodeTreasurePaper={'treasureView','v25RewardPaper'},
    }
    local templates={}
    for name,path in pairs(specs) do
        local page=root:GetChild(path[1]) or add(root,path[1])
        page.visible=false
        add(path[2] and add(page,path[2]) or page,'roomMaterial')
        templates[name]=part
    end
    local shop,event=root:GetChild('shopRoom'),root:GetChild('eventView')
    local shopMount,eventMount=shop:GetChild('roomMaterial'),event:GetChild('neowFigure'):GetChild('roomMaterial')
    local owner=scenery.new(root,{templates=templates,instantiate=create,destroy=destroy})
    shop.visible=true
    owner:sync()
    assert(#shopMount.children==1)
    shop.visible,event.visible=false,true
    owner:sync()
    assert(#shopMount.children==0 and #eventMount.children==1)
    owner:clear()
    assert(#eventMount.children==0)
end

function cases.cards()
    local function face()
        local box=add(nil,'card')
        add(box,'frame')
        add(box,'background')
        return box
    end
    local tier,released=1,0
    local owner=cards.new({
        readOnlyParts=function() return tier,{{role='frame'},{role='background'}} end,
        createReadOnlyPart=function(mount,spec) return add(mount,spec.role..'Art') end,
        destroy=destroy,
    },function() released=released+1 end)
    local fixed,grid=face(),face()
    owner:switch('shop')
    local _,roots=owner:ensure(fixed,false)
    local old=roots.frame
    local _,same=owner:ensure(fixed,false)
    assert(same.frame==old)
    tier=2
    local _,updated=owner:ensure(fixed,false)
    assert(updated.frame.alive and not old.alive and released==1)
    owner:beginRender()
    owner:ensure(grid,true)
    owner:finishRender()
    assert(#fixed:GetChild('frame').children==0)
    owner:ensure(fixed,false)
    owner:switch('event')
    assert(#fixed:GetChild('frame').children==0 and #grid:GetChild('frame').children==1)
    owner:clear()
    assert(#grid:GetChild('frame').children==0 and released==4)
end

function cases.power()
    local layer=add(add(add(add(nil,'stage'),'battlePanel'),'statusInfo'),'powerTips')
    local reject=false
    local owner=power.new(layer.parent.parent.parent,{templateIndex=1,nodes=4,name='tip'},function(_,parent,name)
        local root=add(parent,name)
        if reject then error('native attach failed') end
        for _,key in ipairs({'edge','face','copy'}) do add(root,key) end
        return root
    end,destroy)
    owner:setPage(true)
    local first,second=owner:box(1),owner:box(2)
    assert(owner:trim(1) and owner:box(1)==first and not second.alive)
    reject=true
    assert(not pcall(owner.box,owner,2) and #layer.children==2)
    assert(owner:setPage(false) and #layer.children==0)
end

function cases.rewards()
    local stage=add(nil,'stage')
    local panel=add(stage,'battlePanel')
    local icons={}
    for _,name in ipairs({'goldReward','stolenGold'}) do
        local row=add(panel,name)
        for _,state in ipairs({'normal','hover','pressed','disabled'}) do
            icons[#icons+1]=add(add(row,state),'rewardIcon')
        end
    end
    local shapes=relic.new(part,create,destroy)
    local owner=reward.new(stage,part,create,destroy,shapes)
    owner:setPage(true)
    owner:setRow('goldReward',true)
    assert(owner:ready())
    for i=1,4 do assert(#icons[i].children==1 and icons[i].visible) end
    owner:setRow('relicReward1',true)
    local pool=add(nil,'shapePool')
    local initial=shapes:prepare(pool,'relicReward1',3)[3]
    assert(#shapes:prepare(pool,'relicReward1',2)==2 and not initial.alive)
    owner:setPage(false)
    assert(#pool.children==0 and not shapes:allowed('relicReward1'))
    assert(shapes:revision('relicReward1')==2 and owner:release() and shapes:release())
    for _,icon in ipairs(icons) do assert(#icon.children==0 and not icon.visible) end
end

function cases.disabled()
    local binding=require('abyss_page_material_binding')
    assert(binding.enabled==false and binding.groups==false)
    local stage=add(nil,'authored')
    local child=add(stage,'authoredArt')
    assert(title.new(stage,binding)==nil and title.new(stage,{enabled=false,groups={{}}})==nil)
    assert(power.new(stage,binding.powerTip)==nil and relic.new(binding.relicShape)==nil)
    assert(reward.new(stage,binding.rewardBag)==nil and stage:GetChild('authoredArt')==child)
end

if ABYSS_MUTATION_CASE then
    assert(cases[ABYSS_MUTATION_CASE])()
else
    for _,run in pairs(cases) do run() end
end

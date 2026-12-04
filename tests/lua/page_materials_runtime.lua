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

function cases.delayedParent()
    local names={'vertical','horizontal','corner-1_-1','corner-1_1','corner1_-1','corner1_1'}
    local function setup()
        local stage=add(nil,'stage')
        local mount=add(stage,'paint')
        local art,owner,reads,creates,releases=nil,nil,0,0,0
        local beforeScan
        local function watched(node)
            function node:GetChildren()
                reads=reads+1
                if self==art and beforeScan then beforeScan() end
                return self.children
            end
            return node
        end
        local function allocate(_,parent,name)
            creates=creates+1
            art=watched(add(nil,name))
            art.parent=parent
            for _,layer in ipairs({'rim','cloth'})do
                local group=watched(add(art,layer))
                for _,piece in ipairs(names)do watched(add(group,piece))end
            end
            return art
        end
        local function release(node)
            releases=releases+1
            return destroy(node)
        end
        owner=title.new(stage,{groups={{path={'paint'},waitForChildren=true,
            parts={{templateIndex=1,nodes=15,name='roundedButton'}}}}},allocate,release)
        owner:request(true)
        owner:step()
        local ready,_,_,pending=owner:ready()
        assert(not ready and pending and reads==15 and not mount.visible)
        return owner,mount,art,function()return reads,creates,releases end,
            function(action)beforeScan=action end
    end

    local owner,mount,art,counters=setup()
    for _=1,3 do owner:step()end
    local reads,creates,releases=counters()
    assert(reads==15 and creates==1 and releases==0 and not mount.visible)
    mount.children[1]=art
    owner:step()
    assert(owner:ready() and mount.visible and counters()==30)
    assert(owner:release() and not art.alive)

    owner,mount,art,counters=setup()
    add(art.children[1].children[1],'unexpected nested control')
    mount.children[1]=art
    owner:step()
    reads,creates,releases=counters()
    assert(not owner:ready() and not mount.visible and not art.alive and releases==1)

    local intercept
    owner,mount,art,counters,intercept=setup()
    mount.children[1]=art
    intercept(function() mount.children[1]=nil end)
    owner:step()
    assert(not owner:ready() and not mount.visible and art.alive and counters()==30)
    assert(owner:release() and not art.alive)

    owner,mount,art,counters=setup()
    function mount:GetChildren() owner:abandon();return self.children end
    owner:step()
    reads,creates,releases=counters()
    assert(reads==15 and releases==0 and art.alive)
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

function cases.nodeTeardown()
    local lifecycle=require('abyss_node_ui_lifecycle')
    local function noop()end
    local function exercise(label,rejectLayer,dead,strict,extraScenery)
        local panel=add(nil,'nodePanel')
        local roots,attempts,released={},0,0
        local retireCalls=0
        local failed
        local function mountRoot(mount,name,layer)
            local root=add(mount,name)
            root.layer,root.attempts=layer,0
            function root:Remove()
                attempts=attempts+1
                self.attempts=self.attempts+1
                assert(self.alive and panel.alive,'Remove called on an already-dead tree')
                -- The scenery owner already retries within one release. Reject
                -- both attempts on that root to exercise the next scenery slot.
                if rejectLayer==layer and (not failed or layer=='scenery' and failed==self) then
                    failed=self
                    return false
                end
                return destroy(self)
            end
            roots[#roots+1]=root
            return root
        end
        local function remove(root)return root:Remove()end
        local materials=cards.new({
            readOnlyParts=function()return 'history',{{role='chrome'},{role='background'}}end,
            createReadOnlyPart=function(mount,spec)return mountRoot(mount,spec.role,'card')end,
            destroy=remove,
        },function()released=released+1 end)
        for _,name in ipairs({'slotA','slotB'})do
            local slot=add(panel,name)
            add(slot,'chrome')
            add(slot,'background')
            materials:ensure(slot,false)
        end
        add(add(panel,'shopRoom'),'roomMaterial')
        local templates={AbyssNodeShopRoom=part}
        if extraScenery then
            add(add(add(panel,'shopView'),'v25ShopCloth'),'roomMaterial')
            templates.AbyssNodeShopCloth=part
        end
        local room=scenery.new(panel,{
            templates=templates,instantiate=function(_,mount,name)return mountRoot(mount,name,'scenery')end,
            destroy=remove,
        })
        room:sync()
        assert(#roots==(extraScenery and 6 or 5) and attempts==0)
        for _,root in ipairs(roots)do
            assert(root.alive and root.parent.children[1]==root)
            if dead then root.alive=false;root.parent.children={} end
        end
        if dead then
            panel.alive=false
            panel:GetChild('slotA').alive=false
            panel:GetChild('slotB').alive=false
        end
        local ctx={self={visible=true},root=panel,materials=materials,scenery=room,roomMotion={},
            retireActions=function()retireCalls=retireCalls+1 end,
            retireFeedback=noop,retireMatch=noop,retireShop=noop,
            campUI={onEngineDestroy=noop,hide=noop},resetButtons=function()return true end,
            shopSelection={clear=noop},cancelShop=noop,invalidateShopVisuals=noop,artFaces={},
            nativeAlive=function()return true end}
        ctx.roomMotion.cancel=noop
        lifecycle.install(ctx)
        if strict then
            local ok,reason=pcall(ctx.self.setVisible,ctx.self,false)
            local expected=rejectLayer=='card' and 'native room card material retirement incomplete'
                or 'room scenery retirement failed'
            assert(not ok and tostring(reason):find(expected,1,true),tostring(reason))
        else
            ctx.self:onEngineDestroy()
            assert(ctx.self.destroyed and not ctx.self.visible)
            assert(ctx.materials==nil and ctx.scenery==nil)
            local before=attempts
            ctx.self:onEngineDestroy()
            assert(retireCalls==1 and attempts==before,'repeated teardown performed cleanup again')
        end

        local retired,incorrect=0,0
        for _,root in ipairs(roots)do
            print(label,root.parent.parent.name..'/'..root.parent.name,root.layer,
                'attempts='..root.attempts,'alive='..tostring(root.alive),
                'attached='..tostring(root.parent.children[1]==root))
            if not root.alive then retired=retired+1 end
            local skipped=strict==true and root.attempts==0
            local remains=root==failed or skipped
            if root.alive~=remains or (root.parent.children[1]==root)~=remains then
                incorrect=incorrect+1
            end
        end
        print(label,'dead roots='..retired..'/'..#roots,'Remove calls='..attempts,'released card slots='..released)
        assert(incorrect==0,label..': incorrect layer retirement')
        local expectedAttempts=#roots
        if dead then expectedAttempts=0
        elseif strict then expectedAttempts=rejectLayer=='card' and 2 or 6
        elseif rejectLayer=='scenery' then expectedAttempts=expectedAttempts+1 end
        local expectedReleased=rejectLayer=='card' and (strict and 0 or 1) or 2
        assert(attempts==expectedAttempts and released==expectedReleased,label..': incomplete retirement')
        assert((failed~=nil)==(rejectLayer~=nil))
    end
    exercise('baseline')
    exercise('first-card-rejected','card')
    exercise('already-dead',nil,true)
    exercise('first-scenery-rejected','scenery',false,false,true)
    exercise('strict-card-rejected','card',false,true)
    exercise('strict-scenery-rejected','scenery',false,true,true)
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

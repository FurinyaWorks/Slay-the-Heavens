local Materials=require('abyss_title_material')
local M={}
local specs={
    {'AbyssNodeShopRoom','shopRoom'},{'AbyssNodeShopCloth','shopView','v25ShopCloth'},
    {'AbyssNodeCampScene','campView','v25CampScene'},
    {'AbyssNodeNeowFigure','eventView','neowFigure'},{'AbyssNodeTreasureField','treasureView','v25TreasureField'},
    {'AbyssNodeTreasureClosed','treasureView','closed'},{'AbyssNodeTreasureOpen','treasureView','open'},
    {'AbyssNodeTreasurePaper','treasureView','v25RewardPaper'},
}
local treasureName='AbyssTreasureRoomContent'
local treasureRoles={'v25TreasureField','glow','closed','open','chest','hint','reward','take','previous','next',
    'v25RewardPaper','page','bossDescription','rewardItem1','rewardItem2','rewardItem3','rewardItem4','burst'}
local geometry={'anchoredPositionX','anchoredPositionY','sizeDeltaX','sizeDeltaY','anchorMinX','anchorMinY',
    'anchorMaxX','anchorMaxY','pivotX','pivotY','localScaleX','localScaleY','localScaleZ',
    'localRotationX','localRotationY','localRotationZ'}
local function alive(root) return root.alive end
local function dead(root)
    local ok,value=pcall(alive,root)
    return ok and value==false
end
local function same(a,b) return a and b and (a==b or a.id~=nil and a.id==b.id) end

local function treasureRoom(shell,port,binding)
    local owner={}
    local roots,scenes={},{}
    local prepared,retiring,busy,abandoned,elapsed=false,false,false,false,0
    local function building()
        assert(not abandoned and not retiring,'treasure room is retiring')
    end
    local function track(ledger,root)
        if not dead(root) then
            local ok,id=pcall(function()return root.id end)
            local key=ok and id or root
            ledger[key]=ledger[key] or root
        end
    end
    local function capture(host,ledger,skipFixed)
        local ok,children=pcall(function()return host:GetChildren()end)
        if ok then
            for _,root in ipairs(children)do
                if not skipFixed or root.name~='details' then track(ledger,root) end
            end
        end
        return ok
    end
    local function drop(ledger)
        for key,root in pairs(ledger)do
            if abandoned then return false end
            if not dead(root) then pcall(port.destroy,root) end
            if abandoned then return false end
            if dead(root) then ledger[key]=nil end
        end
        return not abandoned and next(ledger)==nil
    end
    local function retireScene(scene)
        if not scene.dirty then return true end
        if not dead(scene.host) and scene.host.visible then scene.host:SetVisible(false) end
        if abandoned then return false end
        local captured=dead(scene.host) or capture(scene.host,scene.roots)
        local removed=drop(scene.roots)
        scene.root,scene.dirty=nil,not(captured and removed)
        return not scene.dirty
    end
    function owner:release()
        if abandoned then return false end
        if not prepared and not retiring and not busy then return true end
        prepared,retiring=false,true
        if busy then return false end
        busy=true
        local ok,clean=pcall(function()
            if shell.visible then shell:SetVisible(false) end
            local cleared=true
            for _,scene in ipairs(scenes)do
                if abandoned then return false end
                cleared=retireScene(scene) and cleared
            end
            if not cleared or abandoned then return false end
            local captured=capture(shell,roots,true)
            return drop(roots) and captured
        end)
        busy=false
        retiring=not(ok and clean)
        if not retiring then roots,scenes={},{} end
        return not retiring
    end
    function owner:service(dt)
        if not retiring or busy or abandoned then return end
        elapsed=elapsed+(dt or 0)
        if elapsed>=.25 then elapsed=0;self:release() end
    end
    function owner:abandon()
        abandoned=true
        roots,scenes={},{}
    end
    local function promote(control,index)
        assert(control and control.name==treasureRoles[index] and control:GetSiblingIndex()==0,
            'unexpected treasure room role')
        local position={}
        for i,property in ipairs(geometry)do
            position[i]=control[property]
            assert(type(position[i])=='number','missing treasure transform '..property)
        end
        track(roots,control)
        control.parent=shell
        building()
        assert(same(control.parent,shell) and same(shell:GetChild(control.name),control),
            'treasure room reparent rejected')
        for i,property in ipairs(geometry)do
            local value=position[i]
            if math.abs(control[property]-value)>.001 then control[property]=value;building() end
            assert(math.abs(control[property]-value)<=.001,'treasure transform rejected '..property)
        end
        local moved=control:SetSiblingIndex(index-1)
        building()
        assert(moved and control:GetSiblingIndex()==index-1,'treasure room order rejected')
    end
    local function build()
        shell:SetVisible(false)
        building()
        local holder=port.instantiate(binding.templateIndex,shell,binding.name)
        assert(not abandoned and holder,'treasure room instantiate rejected')
        track(roots,holder)
        building()
        assert(holder.alive==true and same(holder.parent,shell),'treasure room attach rejected')
        local children=holder:GetChildren()
        assert(#children==#treasureRoles,'treasure room role count mismatch')
        table.sort(children,function(a,b)return a:GetSiblingIndex()<b:GetSiblingIndex()end)
        for i,control in ipairs(children)do
            -- The first promotion changes subsequent holder indices.
            promote(control,i)
        end
        assert(#holder:GetChildren()==0,'treasure room still owned by template holder')
        local holderId=holder.id
        pcall(port.destroy,holder)
        building()
        assert(dead(holder),'treasure room holder retirement pending')
        roots[holderId]=nil
        for i=5,#specs do
            local spec=specs[i]
            local part=assert(port.templates[spec[1]],spec[1])
            local role=assert(shell:GetChild(spec[3]),spec[3])
            scenes[#scenes+1]={role=role,host=assert(role:GetChild('roomMaterial')),part=part,roots={}}
        end
    end
    function owner:prepare()
        if abandoned or busy or retiring then return false end
        if prepared then return true end
        busy=true
        local ok,reason=pcall(build)
        busy=false
        if abandoned then return false end
        if not ok or retiring then retiring=true;self:release();return false,reason end
        prepared=true
        return true
    end
    function owner:sync()
        if not prepared then return not retiring end
        if busy then return false end
        busy=true
        local ok,clean=pcall(function()
            for _,scene in ipairs(scenes)do
                if not scene.role.visible or not scene.root then
                    if not retireScene(scene) or retiring then return false end
                end
            end
            for _,scene in ipairs(scenes)do
                if scene.role.visible and not scene.root then
                    scene.dirty=true
                    local root=port.instantiate(scene.part.templateIndex,scene.host,scene.part.name)
                    assert(not abandoned and root,'treasure scenery instantiate rejected')
                    track(scene.roots,root)
                    if retiring then return false end
                    assert(root.alive==true and same(root.parent,scene.host),'treasure scenery attach rejected')
                    scene.root=root
                    scene.host:SetVisible(true)
                    if abandoned or retiring then return false end
                end
            end
            return true
        end)
        busy=false
        return not abandoned and not retiring and ok and clean,not ok and clean or nil
    end
    return owner
end
function M.new(root,port)
    if not port or not port.templates then return {sync=function()end,clear=function()end} end
    local scenery,slots={},{}
    local treasure=port.templates[treasureName]
    if treasure then
        local room=assert(root:GetChild('treasureView'))
        assert(not room:GetChild('chest'),'treasure roles already present before mount')
        scenery.treasure=treasureRoom(room,port,treasure)
    end
    for i,spec in ipairs(specs)do
        local tpl=(not treasure or i<5) and port.templates[spec[1]]
        if tpl then
            local page=assert(root:GetChild(spec[2]));local host=spec[3] and assert(page:GetChild(spec[3])) or page
            slots[#slots+1]={page=page,host=host,owner=Materials.new(host,{groups={{path={'roomMaterial'},parts={tpl}}}},port.instantiate,port.destroy)}
        end
    end
    function scenery.sync(_)
        for _,slot in ipairs(slots)do
            slot.wanted=slot.page.visible and slot.host.visible
            if not slot.wanted then assert(slot.owner:release(),'room scenery retirement failed') end
        end
        for _,slot in ipairs(slots)do
            if slot.wanted and not slot.owner.published then
                slot.owner:request(true);for _=1,2 do slot.owner:step() end;assert(slot.owner:ready())
            end
        end
    end
    function scenery.clear(_,bestEffort)
        for _,slot in ipairs(slots)do
            if bestEffort then pcall(slot.owner.release,slot.owner)
            else assert(slot.owner:release(),'room scenery retirement failed') end
        end
    end
    return scenery
end
return M

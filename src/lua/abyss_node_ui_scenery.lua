local Materials=require('abyss_title_material')
local Mount=require('abyss_material_mount')
local Art=require('abyss_lowcost_art')
local M={}
local specs={
    {'AbyssNodeShopRoom','shopRoom'},{'AbyssNodeShopCloth','shopView','v25ShopCloth'},
    {'AbyssNodeCampScene','campView','v25CampScene'},
    {'AbyssNodeNeowFigure','eventView','neowFigure'},{'AbyssNodeTreasureField','treasureView','v25TreasureField'},
    {'AbyssNodeTreasureClosed','treasureView','closed'},{'AbyssNodeTreasureOpen','treasureView','open'},
    {'AbyssNodeTreasurePaper','treasureView','v25RewardPaper'},
}
local treasureName='AbyssTreasureRoomContent'
local matchName='AbyssNodeMatchBoardContent'
local shopName='AbyssNodeShopShelfContent'
local pickerName='AbyssNodePickerContent'
local eventArtName='AbyssNodeEventArtContent'
local pickerRoles={'previous','next','card1','card2','card3','card4','card5','card6','before','after','target','arrow','empty'}
local pickerOrder={4,5,7,8,9,10,11,12,13,14,15,16,19}
local pickerFixed={forgeShade=true,forgeFit=true,forgeScroll=true,forgePrompt=true,page=true,
    label=true,hint=true,forgeGrid=true,matchRetry=true}
local matchRoles={}
for i=1,12 do matchRoles[i]='card'..i end
local shopRoles={'previous','next','page'}
for i=1,7 do
    shopRoles[#shopRoles+1]='card'..i
    shopRoles[#shopRoles+1]='price'..i
end
shopRoles[#shopRoles+1]='goods'
shopRoles[#shopRoles+1]='detail'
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

local function roomContent(shell,port,binding,roles,fixedRole,artSpecs,offset)
    local fixed=type(fixedRole)=='string' and {[fixedRole]=true} or fixedRole
    local owner={}
    local roots,scenes={},{}
    local awaitingHolder
    local prepared,retiring,busy,abandoned,elapsed=false,false,false,false,0
    local function building()
        assert(not abandoned and not retiring,'room content is retiring')
    end
    local function track(ledger,root)
        if not dead(root) then
            local ok,id=pcall(function()return root.id end)
            local key=ok and id or root
            ledger[key]=ledger[key] or root
        end
    end
    local function capture(host,ledger,preserve)
        local ok,children=pcall(function()return host:GetChildren()end)
        if ok then
            for _,root in ipairs(children)do
                if not preserve or not preserve[root.name] then track(ledger,root) end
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
    local function retireHolder()
        local pending=awaitingHolder
        if not dead(pending.control) then pcall(port.destroy,pending.control) end
        if abandoned or not dead(pending.control) then return false end
        roots[pending.key],awaitingHolder=nil,nil
        return true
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
        if not prepared and not retiring and not busy and not awaitingHolder then return true end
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
            local captured=capture(shell,roots,fixed)
            return drop(roots) and captured
        end)
        busy=false
        retiring=not(ok and clean)
        if not retiring then roots,scenes,awaitingHolder={},{},nil end
        return not retiring
    end
    function owner:service(dt)
        if busy or abandoned or not (retiring or awaitingHolder) then return end
        elapsed=elapsed+(dt or 0)
        if elapsed<.25 then return end
        elapsed=0
        if retiring then self:release();return end
        busy=true
        local ready=retireHolder()
        busy=false
        if abandoned then return end
        if retiring then self:release();return end
        prepared=ready
    end
    function owner:abandon()
        abandoned=true
        roots,scenes,awaitingHolder={},{},nil
    end
    local function promote(control,index)
        assert(control and control.name==roles[index] and control:GetSiblingIndex()==0,
            'unexpected room room role')
        local position={}
        for i,property in ipairs(geometry)do
            position[i]=control[property]
            assert(type(position[i])=='number','missing room transform '..property)
        end
        track(roots,control)
        control.parent=shell
        building()
        assert(same(control.parent,shell) and same(shell:GetChild(control.name),control),
            'room content reparent rejected')
        for i,property in ipairs(geometry)do
            local value=position[i]
            if math.abs(control[property]-value)>.001 then control[property]=value;building() end
            assert(math.abs(control[property]-value)<=.001,'room transform rejected '..property)
        end
        local order=type(offset)=='table' and offset[index] or index-1+(offset or 0)
        local moved=control:SetSiblingIndex(order)
        building()
        assert(moved and control:GetSiblingIndex()==order,'room content order rejected')
    end
    local function build()
        shell:SetVisible(false)
        building()
        local holder=port.instantiate(binding.templateIndex,shell,binding.name)
        assert(not abandoned and holder,'room content instantiate rejected')
        track(roots,holder)
        building()
        assert(holder.alive==true and same(holder.parent,shell),'room content attach rejected')
        local children=holder:GetChildren()
        assert(#children==#roles,'room content role count mismatch')
        table.sort(children,function(a,b)return a:GetSiblingIndex()<b:GetSiblingIndex()end)
        for i,control in ipairs(children)do
            -- The first promotion changes subsequent holder indices.
            promote(control,i)
        end
        assert(#holder:GetChildren()==0,'room content still owned by template holder')
        for _,spec in ipairs(artSpecs or {}) do
            local part=assert(port.templates[spec[1]],spec[1])
            local role=assert(shell:GetChild(spec[3]),spec[3])
            scenes[#scenes+1]={role=role,host=assert(role:GetChild('roomMaterial')),part=part,roots={}}
        end
        -- The fully moved roles stay hidden behind publication while the
        -- empty holder is retiring. Do not allocate a replacement to retry it.
        awaitingHolder={control=holder,key=holder.id}
        local ready=retireHolder()
        building()
        return ready
    end
    function owner:pending() return not abandoned and (busy or retiring or awaitingHolder~=nil) end
    function owner:prepare()
        if abandoned then return false end
        if self:pending() then return false,nil,true end
        if prepared then return true end
        busy=true
        local ok,ready=pcall(build)
        busy=false
        if abandoned then return false end
        if not ok or retiring then
            retiring=true
            self:release()
            return false,ready
        end
        if not ready then return false,nil,true end
        prepared=true
        return true
    end
    function owner:sync()
        if not prepared then return true end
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
local function passiveEventArt(root,port,part)
    local icon=assert(root:GetChild('art'))
    local host=assert(root:GetChild('artArt'))
    local owner,roots={},{}
    local attempted,prepared,retiring,busy,abandoned,elapsed=false,false,false,false,false,0
    local failure
    local function check()
        assert(not abandoned,'event art owner abandoned')
    end
    local function checkPreparation()
        check()
        assert(not retiring,'event art preparation was retired')
    end
    local function inspect()
        checkPreparation()
        local attached=host:GetChildren()
        checkPreparation()
        local canvas=roots[1]
        local live=canvas.alive
        checkPreparation()
        assert(live~=false,'event art native root disappeared during preparation')
        if live~=true or #attached==0 then return false end
        assert(#attached==1 and Mount.contains(attached,canvas,checkPreparation),'event art host identity changed')
        local children=canvas:GetChildren()
        checkPreparation()
        -- Creation can succeed before the engine makes every child readable.
        if #children<part.nodes-1 then return false end
        assert(#children==part.nodes-1,'invalid event art node count')
        local seen={}
        for _,child in ipairs(children)do
            local name=child.name
            checkPreparation()
            local live=child.alive
            local index=type(name)=='string' and tonumber(name:match('^shape(%d+)$'))
            checkPreparation()
            assert(index and index<part.nodes-1 and not seen[index],'invalid event shape role')
            if live~=true then return false end
            seen[index]=true
        end
        return true
    end
    function owner:pending() return not abandoned and (busy or retiring or attempted and not prepared) end
    function owner:release()
        if abandoned or not attempted and not busy then return true end
        prepared,retiring=false,true
        if busy then return false end
        busy=true
        local ok,clean=pcall(function()
            Art.hide(icon,false)
            check()
            -- Keep detached handles until native liveness explicitly confirms deletion.
            local released=Mount.retire(roots,{host},port.destroy,nil,check)
            if not released then return false end
            local children=host:GetChildren()
            check()
            return #children==0
        end)
        busy=false
        if abandoned then return true end
        retiring=not(ok and clean)
        attempted=retiring
        return not retiring
    end
    function owner:prepare()
        if abandoned then return false end
        if failure then
            local reason=failure
            failure=nil
            return false,reason
        end
        if retiring or busy then return false,nil,true end
        if prepared then return true end
        busy=true
        local ok,ready=pcall(function()
            if not attempted then
                attempted=true
                local canvas=port.instantiate(part.templateIndex,host,part.name)
                check()
                roots[1]=assert(canvas,'event art create refused')
            end
            return inspect()
        end)
        busy=false
        if abandoned then return false end
        if retiring then self:release();return false,nil,true end
        if not ok then self:release();return false,ready end
        prepared=ready
        return ready,nil,not ready
    end
    function owner:service(dt)
        if abandoned or busy then return end
        if retiring then
            elapsed=elapsed+(dt or 0)
            if elapsed>=.25 then elapsed=0;self:release() end
        elseif attempted and not prepared then
            local _,reason=self:prepare()
            -- Let the next projection report a failed native contract.
            failure=reason
        end
    end
    function owner:abandon()
        abandoned,roots=true,{}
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
        scenery.treasure=roomContent(room,port,treasure,treasureRoles,'details',{table.unpack(specs,5)})
    end
    local match=port.templates[matchName]
    if match then
        local room=assert(root:GetChild('pickerView'):GetChild('forgeGrid'))
        assert(not room:GetChild('card1'),'Match roles already present before mount')
        scenery.match=roomContent(room,port,match,matchRoles)
    end
    local shop=port.templates[shopName]
    if shop then
        local room=assert(root:GetChild('shopView'))
        assert(not room:GetChild('card1'),'shop shelf already present before mount')
        scenery.shop=roomContent(room,port,shop,shopRoles,'v25ShopCloth',nil,1)
    end
    local picker=port.templates[pickerName]
    if picker then
        local room=assert(root:GetChild('pickerView'))
        assert(not room:GetChild('card1'),'picker roles already present before mount')
        scenery.picker=roomContent(room,port,picker,pickerRoles,pickerFixed,nil,pickerOrder)
    end
    local eventArt=port.templates[eventArtName]
    if eventArt then scenery.eventArt=passiveEventArt(assert(root:GetChild('eventView')),port,eventArt) end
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

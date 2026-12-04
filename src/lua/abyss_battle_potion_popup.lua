-- Main's small effect/use/discard card. Inventory and effects remain in Run.
local Theme=require('abyss_theme')
local Pointer = require('abyss_pointer_input')
local M={}
local P,L=Theme.layout.potionPopup,Theme.layout
local function wrap(text,width)
    local out,line,used={},'',0
    for _,code in utf8.codes(text)do
        local glyph=utf8.char(code)
        local weight=code<128 and .55 or 1
        if code==10 or used+weight>width then
            out[#out+1]=line;line,used='',0
        end
        if code~=10 then line=line..glyph;used=used+weight end
    end
    out[#out+1]=line
    return table.concat(out,'\n'),#out
end
local function sameSlot(run,token)
    return token and run==token.run and run.potions==token.inventory and run.potions[token.slot]==token.id
end
local function anchor(slot,mobile)
    local hud=Theme.presentationProfile=='official-assets-first' and Theme.officialAssets.battleHud
    if hud then
        hud=mobile or hud
        local relicBar=Theme.officialAssets.battleRelicBar
        local bottom=mobile and mobile.potionPopupBottom or relicBar.origin[2]-relicBar.hit/2
        return hud.potionX+(slot-1)*hud.potionStep,bottom-Theme.space.s
    end
    return L.battlePotions.origin[1]+(slot-1)*L.battlePotions.step[1],P.top
end
function M.new(host,owner,platform,clickEvent,actions)
    local popup={generation=0,visible=false,localPanel=actions.allowed~=nil}
    local material=platform.potionPopupMaterial
    local role=popup.localPanel and 'run' or 'battle'
    local root,bindControls,changing,queuedClose
    if not material then root=host end
    local pointers,pointerSeen={},false
    local anonymous={}
    local function pointerKey(touch)return touch==nil and anonymous or touch end
    local function resetPointers(newMenu)
        pointers={}
        if newMenu then pointerSeen=false end
    end
    local function child(name)return assert(root:GetChild(name),'missing potion popup '..name)end
    local function valid(token)
        local run=owner.run
        if not sameSlot(run,token)then return false end
        if actions.allowed then return actions.allowed(run) and run.phase==token.phase end
        return owner.active and not owner.busy and not owner.gesture
            and run.phase=='combat' and run.combat==token.battle
            and run.combat.phase=='player' and run.combat.turn==token.turn
    end
    function popup.close(_)
        if not owner.potionMenu then return false end
        if changing then queuedClose=true;return false end
        owner.potionMenu=nil;popup.generation=popup.generation+1
        popup.visible,popup.run=false,nil
        if popup.localPanel then owner.run=nil end
        resetPointers(true)
        if not material then host:SetVisible(false);return true end
        changing=true
        root=nil
        material.release(role)
        changing=nil
        return true
    end
    local function size(name,x,y,w,h)
        local part=child(name);part:SetAnchoredPosition(x,y);part:SetSizeDelta(w,h)
    end
    local function enabled(name,value)
        local part=child(name);part.interactable=value==true;part.raycastTarget=value==true
    end
    local function currentPaint(body,token)
        return not material or not queuedClose and owner.potionMenu==token and material.active(role,body)
    end
    local function placePopup(body,token,x,y,h)
        host:SetAnchoredPosition(x,y)
        if not currentPaint(body,token) then return false end
        host:SetSizeDelta(P.width,h)
        if not currentPaint(body,token) then return false end
        if material then assert(body:SetSizeDelta(P.width,h)~=false,'potion popup content size refused') end
        return currentPaint(body,token)
    end
    local function showPaint(body,token)
        if material and (not currentPaint(body,token) or not valid(token)) then return end
        local shown=host:SetVisible(true)
        if material then assert(shown~=false and host.visible==true,'potion popup visibility refused') end
        host:SetAsLastSibling()
    end
    local function paint(token,item)
        local body=root
        local effect,lines=wrap(actions.text(item,token.battle),math.floor((P.width-P.padding*2)/P.font))
        -- Native title/action labels retain a full text line even on the compact
        -- source buttons. Reserve their actual frames, plus body descent room.
        local header=math.max(P.header,L.nativeText.lineHeight)
        local actionHeight=math.max(P.actionHeight,L.nativeText.lineHeight)
        local effectHeight=lines==1 and L.nativeText.lineHeight or (lines+1)*P.line
        local h=math.max(P.minimumHeight,P.padding*2+header+effectHeight+P.gap+actionHeight)
        local x,anchorY=anchor(token.slot,platform.mobileRunHud)
        local y=anchorY-h/2
        if not placePopup(body,token,x,y,h) then return end
        size('dismiss',-x,-y,Theme.canvas.base[1],Theme.canvas.base[2])
        for _,name in ipairs({'border','plate','hit'})do
            local inset=name=='plate' and 2 or 0
            size(name,0,0,P.width-inset,h-inset)
        end
        local top=h/2-P.padding
        size('title',-P.targetWidth/2,top-header/2,P.width-P.padding*2-P.targetWidth,L.nativeText.lineHeight)
        size('target',(P.width-P.padding*2-P.targetWidth)/2,top-header/2,P.targetWidth,L.nativeText.lineHeight)
        size('effect',0,top-header-effectHeight/2,P.width-P.padding*2,effectHeight)
        child('title').text=item.name
        child('target').text=item.targetPolicy=='enemy_one' and '对一个敌人' or item.targetPolicy=='enemy_all' and '对所有敌人' or '对自己'
        child('effect').text=effect
        local actionY=-h/2+P.padding+actionHeight/2
        local actionWidth=(P.width-P.padding*2-P.buttonGap)/2
        local actionOffset=(actionWidth+P.buttonGap)/2
        size('use',-actionOffset,actionY,actionWidth,actionHeight)
        size('discard',actionOffset,actionY,actionWidth,actionHeight)
        enabled('use',item.canUse);enabled('discard',item.canDiscard~=false)
        showPaint(body,token)
    end
    function popup.render(_)
        if changing then return end
        local token=owner.potionMenu
        if not valid(token)then
            popup:close()
            if not material then host:SetVisible(false) end
            return
        end
        local item=actions.item(token.slot)
        if not item then popup:close();return end
        if not material then paint(token,item);return end
        local body=root
        changing=true
        local ok,why=pcall(paint,token,item)
        local current=currentPaint(body,token)
        changing=nil
        queuedClose=nil
        if not current or not ok or not valid(token) then popup:close() end
        if not ok then print('potion_popup_paint_failed '..tostring(why)) end
    end
    local function prepare()
        if root then return true end
        changing=true
        root=material.acquire(host,role)
        local bound=true
        if root then
            local ok,why=pcall(bindControls)
            bound=ok
            if not ok then
                root=nil;material.release(role)
                print('potion_popup_bind_failed '..tostring(why))
            end
        end
        changing=nil
        return bound and root~=nil
    end
    function popup.open(_,slot)
        if changing then return false end
        local run=owner.run
        local token=run and {run=run,phase=run.phase,battle=run.combat,turn=run.combat and run.combat.turn,
            inventory=run.potions,slot=slot,id=run.potions[slot]}
        if not token or not token.id or not valid(token)then return false end
        if owner.potionMenu and owner.potionMenu.slot==slot then return popup:close() end
        if not prepare() then return false end
        if not valid(token) then
            if material and not owner.potionMenu then root=nil;material.release(role) end
            return false
        end
        popup.visible,popup.run=true,run
        popup.generation=popup.generation+1;owner.potionMenu=token;resetPointers(true);popup:render()
        return not material or popup.visible
    end
    local function act(name)
        local token=owner.potionMenu
        if not valid(token)then popup:close();return false end
        local item=actions.item(token.slot)
        if name=='use' and not item.canUse or name=='discard' and item.canDiscard==false then return false end
        popup:close()
        if name=='dismiss'then actions.changed();return true end
        return actions[name](token.slot,token.run)
    end
    local function forget(pointer)
        if pointer and pointers[pointerKey(pointer.touch)]==pointer then pointers[pointerKey(pointer.touch)]=nil end
    end
    local function uniquePointer(control)
        local only
        for _,pointer in pairs(pointers)do if only then return end;only=pointer end
        return only and only.control==control and only or nil
    end
    local function currentPointer(control,event)
        local touch=event and event.touchId
        local pointer
        if touch~=nil then pointer=pointers[pointerKey(touch)]else pointer=uniquePointer(control)end
        return pointer and pointer.control==control and pointer or nil
    end
    local function beginPointer(control,event)
        if not valid(owner.potionMenu) or root.activeInHierarchy==false then return end
        pointerSeen=true
        if actions.pointerDown then actions.pointerDown(event)end
        local touch=event and event.touchId
        pointers[pointerKey(touch)]=nil
        -- A fresh same-ID Down reclaims itself. Competition permanently revokes
        -- each overlapping press's anonymous capability, even after cleanup.
        local competing=false
        for _,other in pairs(pointers)do other.anonymousBlocked=true;competing=true end
        local pointer={selection=owner.potionMenu,generation=popup.generation,control=control,
            touch=touch,active=true,anonymousBlocked=competing}
        pointers[pointerKey(pointer.touch)]=pointer
        return pointer
    end
    local function releasePointer(control,event)
        local pointer=currentPointer(control,event)
        if not pointer then return end
        -- Missing Up identity can cancel a unique named origin, never complete it.
        if pointer.touch~=(event and event.touchId) or not valid(owner.potionMenu)then forget(pointer);return end
        pointer.active,pointer.released=false,true
        -- A rejected foreign press is still a physical competitor. Keep only
        -- its latest unconsumed release per control, not a touch history.
        if not pointer.action then for _,old in pairs(pointers)do
            if old~=pointer and old.control==control and not old.active and not old.action then forget(old)end
        end end
        return pointer
    end
    local function cancelPointer(control,event)
        local pointer=currentPointer(control,event);forget(pointer);return pointer
    end
    local function clickMatches(control,token,event)
        if not token or not token.released then return false end
        local touch=event and event.touchId
        if touch~=nil then return token.touch==touch end
        return not token.anonymousBlocked and uniquePointer(control)==token
    end
    local function forgetReleased(control,event)
        local touch=event and event.touchId
        if touch==nil then return end
        local pointer=currentPointer(control,event)
        if pointer and pointer.released then forget(pointer)end
    end
    local function listen(control,event,callback)
        local body=root
        control:AddCursorEventListener(event,function(value)
            if body~=root or changing then return false end
            if material and not material.active(role,body) then return false end
            return callback(value)
        end)
    end
    local function bind(name)
        local control=child(name)
        local held,released,observed
        local function ready(token)
            return root.activeInHierarchy~=false and valid(owner.potionMenu) and (name=='dismiss' or control.interactable)
                and (not token or token.selection==owner.potionMenu and token.generation==popup.generation
                    and pointers[pointerKey(token.touch)]==token)
        end
        local cursor=platform.cursorEvents or {}
        if cursor.CursorDown and cursor.CursorUp then
            listen(control,cursor.CursorDown,function(event)
                observed=true
                local pointer=beginPointer(control,event)
                local touch=event and event.touchId
                if held and held.touch~=touch and ready(held) or released and released.touch~=touch and ready(released) then return end
                held,released=nil,nil
                if pointer and ready()then held=pointer;pointer.action=true end
            end)
            listen(control,cursor.CursorUp,function(event)
                local pointer=releasePointer(control,event)
                if held and (held==pointer or pointers[pointerKey(held.touch)]~=held)then
                    released=held==pointer and ready(held) and held or nil
                    if not released then forget(held)end
                    held=nil
                end
            end)
            if cursor.CursorDrag then listen(control,cursor.CursorDrag,function(event)
                local pointer=currentPointer(control,event)
                if not pointer then return end
                -- Drag revokes the action but remains a physical competitor
                -- until its own terminal event; anonymous Click cannot guess it.
                pointer.action=false
                if held==pointer then held=nil end
                if released==pointer then released=nil end
            end)end
            for _,kind in pairs({cursor.CursorEndDrag,cursor.CursorExit})do
                listen(control,kind,function(event)
                    local retired=cancelPointer(control,event)
                    if held==retired then held=nil end
                    if released==retired then released=nil end
                end)
            end
        end
        listen(control,clickEvent,function(event)
            if Pointer.blocked(platform)then resetPointers(false);held,released=nil,nil;return false end
            local token
            if observed or pointerSeen then
                token=released
                if not clickMatches(control,token,event)then forgetReleased(control,event);return false end
                released=nil
                if not ready(token)then forget(token);return false end
            elseif not ready()then return false end
            if actions.pointerClick and not actions.pointerClick(event,token)then forget(token);return false end
            local menu=owner.potionMenu
            local accepted,reason=act(name)
            if owner.potionMenu==menu then
                -- Eligibility may have changed since Down. Retire this press;
                -- the open popup still protects the controls underneath it.
                forget(token)
            elseif actions.pointerConsumed then actions.pointerConsumed(event,token)end
            return accepted,reason
        end)
    end
    function bindControls()
        if material then
            for _,name in ipairs({'border','plate','title','target','effect'})do child(name) end
        end
        for _,name in ipairs({'use','discard','dismiss'})do bind(name)end
        local plate=child('hit')
        local cursor=platform.cursorEvents or {}
        if cursor.CursorDown and cursor.CursorUp then
            listen(plate,cursor.CursorDown,function(event)beginPointer(plate,event)end)
            listen(plate,cursor.CursorUp,function(event)releasePointer(plate,event)end)
            for _,kind in pairs({cursor.CursorEndDrag,cursor.CursorExit})do listen(plate,kind,function(event)cancelPointer(plate,event)end)end
        end
        listen(plate,clickEvent,function(event)
            -- Neutral Click consumes no action. Retire only its matched release;
            -- a missing ID must not choose among competing pointers.
            local pointer=currentPointer(plate,event)
            if pointer and pointer.released then forget(pointer)end
            return true
        end)
    end
    if not material then bindControls() end
    host.disableCursorEventPassthrough=true
    host:SetVisible(false)
    return popup
end
return M

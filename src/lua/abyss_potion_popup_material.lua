local Mount=require('abyss_material_mount')
local M={}

function M.new(binding,instantiate,destroy)
    local slots={}
    local elapsed=0
    local function hide(control)
        if control.visible~=false then control:SetVisible(false) end
        return control.visible==false
    end
    local function retire(slot)
        if slot.busy then return false end
        local root=slot.root
        slot.root=nil;slot.busy=true
        local hidden,hostHidden=pcall(hide,slot.host)
        if root then pcall(hide,root) end
        local ok,clean=pcall(Mount.retire,slot.roots,{slot.host},destroy)
        slot.busy=false
        return hidden and hostHidden and ok and clean
    end
    local function create(slot)
        local root=assert(instantiate(binding.templateIndex,slot.host,binding.name),'potion content creation refused')
        slot.roots[1]=root
        local children=slot.host:GetChildren()
        assert(root.alive~=false and #children==1 and Mount.contains(children,root),'potion content parent changed')
        return root
    end
    local owner={}
    function owner.acquire(host,role)
        if role~='battle' and role~='run' then return end
        local slot=slots[role]
        if slot then return slot.host==host and slot.root or nil end
        slot={host=host,roots={},busy=true};slots[role]=slot
        local ok,root=pcall(create,slot)
        slot.busy=false
        if ok and not slot.cancelled then slot.root=root;return root end
        owner.release(role)
    end
    function owner.active(role,root)
        local slot=slots[role]
        return slot~=nil and not slot.cancelled and slot.root==root
    end
    function owner.release(role)
        local slot=slots[role]
        if not slot then return true end
        slot.cancelled=true
        if not retire(slot) then return false end
        slots[role]=nil
        return true
    end
    function owner.releaseAll()
        local clean=true
        for role in pairs(slots)do clean=owner.release(role) and clean end
        return clean
    end
    function owner.bindDisable(view)
        local disable=view.disable
        function view.disable(self)
            local accepted=disable(self)
            assert(owner.releaseAll(),'potion popup cleanup rejected')
            return accepted
        end
    end
    function owner.service(dt)
        elapsed=elapsed+(tonumber(dt) or 0)
        if elapsed<.25 then return end
        elapsed=0
        for role,slot in pairs(slots)do if slot.cancelled then owner.release(role) end end
    end
    function owner.abandon()
        slots={}
    end
    return owner
end

return M

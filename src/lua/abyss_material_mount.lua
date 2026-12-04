local M={}
local function nativeId(control)return control.id end
local function nativeAlive(control)return control.alive end
local function isDead(control)
    local ok,alive=pcall(nativeAlive,control)
    return ok and alive==false
end
function M.key(control)
    local ok,id=pcall(nativeId,control)
    return ok and id or control
end
function M.contains(children,root)
    for _,child in ipairs(children)do if child==root or M.key(child)==M.key(root) then return true end end
    return false
end
-- Include roots that attached before a failed allocation and detached roots still alive.
local function kept(role,root,keep)return keep and role<=keep and not isDead(root) end
function M.retire(roots,mounts,destroy,keep)
    local live,protected={},{}
    for role,root in pairs(roots)do
        if kept(role,root,keep) then protected[M.key(root)]=true
        elseif not isDead(root) then live[M.key(root)]=root end
    end
    for _,mount in ipairs(mounts)do
        for _,root in ipairs(mount:GetChildren())do
            local key=M.key(root)
            if not protected[key] then live[key]=root end
        end
    end
    for role,root in pairs(roots)do if not kept(role,root,keep) then roots[role]=nil end end
    local clean=true
    for _,root in pairs(live)do
        local ok,result=pcall(destroy,root)
        local dead=isDead(root)
        if not dead then roots[#roots+1]=root end
        clean=clean and ok and result~=false and dead
    end
    return clean
end
return M

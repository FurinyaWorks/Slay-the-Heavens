local M={}
local function nativeId(control)return control.id end
local function nativeAlive(control)return control.alive end
local function read(getter,control,check)
    local ok,value=pcall(getter,control)
    if check then check() end
    return ok,value
end
local function isDead(control,check)
    local ok,alive=read(nativeAlive,control,check)
    return ok and alive==false
end
function M.key(control,check)
    local ok,id=read(nativeId,control,check)
    return ok and id or control
end
function M.contains(children,root,check)
    for _,child in ipairs(children)do if child==root or M.key(child,check)==M.key(root,check) then return true end end
    return false
end
-- Include roots that attached before a failed allocation and detached roots still alive.
local function kept(role,root,keep,check)return keep and role<=keep and not isDead(root,check) end
local function unchecked()end
function M.retire(roots,mounts,destroy,keep,check)
    check=check or unchecked
    local live,protected={},{}
    for role,root in pairs(roots)do
        if kept(role,root,keep,check) then protected[M.key(root,check)]=true
        elseif not isDead(root,check) then live[M.key(root,check)]=root end
    end
    for _,mount in ipairs(mounts)do
        local children=mount:GetChildren()
        check()
        for _,root in ipairs(children)do
            local key=M.key(root,check)
            if not protected[key] then live[key]=root end
        end
    end
    for role,root in pairs(roots)do if not kept(role,root,keep,check) then roots[role]=nil end end
    local clean=true
    for _,root in pairs(live)do
        local ok,result=pcall(destroy,root)
        check()
        local dead=isDead(root,check)
        if not dead then roots[#roots+1]=root end
        clean=clean and ok and result~=false and dead
    end
    return clean
end
return M

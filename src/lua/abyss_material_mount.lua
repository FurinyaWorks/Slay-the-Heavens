local M={}
function M.key(control)return control.id or control end
function M.contains(children,root)
    for _,child in ipairs(children)do if child==root or M.key(child)==M.key(root) then return true end end
    return false
end
-- Include roots that attached before a failed allocation and detached roots still alive.
local function kept(role,root,keep)return keep and role<=keep and root.alive~=false end
function M.retire(roots,mounts,destroy,keep)
    local live,protected={},{}
    for role,root in pairs(roots)do
        if kept(role,root,keep) then protected[M.key(root)]=true
        elseif root.alive~=false then live[M.key(root)]=root end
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
        if root.alive~=false then roots[#roots+1]=root end
        clean=clean and ok and result~=false and root.alive==false
    end
    return clean
end
return M

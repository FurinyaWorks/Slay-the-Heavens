local Mount=require('abyss_material_mount')
local M={}
function M.new(stage,part,create,destroy)
    if not part then return end
    local layer=stage:GetChild('battlePanel'):GetChild('statusInfo'):GetChild('powerTips')
    assert(#layer:GetChildren()==0 and part.nodes==4,'invalid power tip material')
    local owner={page=false}
    local roots={}
    function owner:trim(amount)
        local clean=Mount.retire(roots,{layer},destroy,amount)
        clean=clean and #roots==amount and #layer:GetChildren()==amount
        self.failed=not clean or nil
        return clean
    end
    local function getBox(self,index)
        assert(self.page and not self.failed and index>=1 and index<=48,'power tip page unavailable')
        if roots[index]then assert(roots[index].alive~=false,'stale power tip');return roots[index]end
        assert(index==#roots+1,'power tip order changed')
        local root=assert(create(part.templateIndex,layer,part.name),'power tip allocation rejected')
        roots[index]=root
        local children=layer:GetChildren()
        assert(#children==index and Mount.contains(children,root) and root.alive~=false
            and #root:GetChildren()==3 and root:GetChild('edge')
            and root:GetChild('face') and root:GetChild('copy'),'power tip material readback mismatch')
        return root
    end
    function owner:box(index)
        local ok,result=pcall(getBox,self,index)
        if not ok then self.failed=true;error(result,0)end
        return result
    end
    function owner:setPage(value)
        self.page=value
        return value or self:trim(0)
    end
    return owner
end
return M

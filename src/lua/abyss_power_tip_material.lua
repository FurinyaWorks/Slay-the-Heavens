-- An exclusive native mount replaces the 48 identical authored tooltip boxes.
-- Keep only the displayed prefix, and keep failed destruction in the ledger.
local M={}
local function same(a,b)return a==b or a.id~=nil and a.id==b.id end
local function destroyTips(retire,retained,destroy)
    local clean=true
    for _,root in pairs(retire)do
        local ok,value=pcall(destroy,root)
        if root.alive~=false then retained[#retained+1]=root end
        clean=ok and value~=false and clean
    end
    return clean
end
function M.new(stage,part,create,destroy)
    if not part then return end
    local layer=stage:GetChild('battlePanel'):GetChild('statusInfo'):GetChild('powerTips')
    assert(#layer:GetChildren()==0 and part.nodes==4,'invalid power tip material')
    local owner={page=false}
    local roots,dirty={},false
    function owner:trim(amount)
        if not dirty then return amount==0 end
        local keep,retire={},{}
        for i,root in ipairs(roots)do
            if i<=amount then keep[root.id or root]=true
            elseif root.alive~=false then retire[root.id or root]=root end
        end
        for _,root in ipairs(layer:GetChildren())do
            local key=root.id or root
            if not keep[key]then retire[key]=root end
        end
        local retained={}
        for i=1,amount do retained[i]=roots[i]end
        local clean=destroyTips(retire,retained,destroy)
        roots=retained
        clean=clean and #roots==amount and #layer:GetChildren()==amount
        dirty=not clean or amount>0
        self.failed=not clean or nil
        return clean
    end
    local function getBox(self,index)
        assert(self.page and not self.failed and index>=1 and index<=48,'power tip page unavailable')
        if roots[index]then assert(roots[index].alive~=false,'stale power tip');return roots[index]end
        assert(index==#roots+1,'power tip order changed')
        dirty=true
        local root=assert(create(part.templateIndex,layer,part.name),'power tip allocation rejected')
        roots[index]=root
        local children=layer:GetChildren()
        assert(#children==index and root.alive~=false and #root:GetChildren()==3 and root:GetChild('edge')
            and root:GetChild('face') and root:GetChild('copy'),'power tip material readback mismatch')
        for _,child in ipairs(children)do if same(child,root)then return root end end
        error('power tip parent mismatch')
    end
    function owner:box(index)
        local ok,result=pcall(getBox,self,index)
        if not ok then self.failed=true;error(result,0)end
        return result
    end
    function owner:setPage(value)
        self.page=value
        if not value and dirty then return self:trim(0)end
        return true
    end
    return owner
end
return M

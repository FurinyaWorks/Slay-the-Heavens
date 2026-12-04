-- Confirm is shared by all choices. Only the stance choice shows the option buttons.
local Batches=require('abyss_title_material')
local M={}
local function choiceRole(kind,role)return role=='confirm' or kind=='potion' end

function M.new(stage,binding,instantiate,destroy,includes,releaseFirst)
    if not binding then return end
    includes=includes or choiceRole
    local scopes={}
    for _,scope in ipairs(binding)do scopes[#scopes+1]={binding=scope} end
    local owner={generation=0}
    local function abandoned()return owner.dead end
    local function wanted(scope)
        return owner.kind~=nil and includes(owner.kind,scope.binding.role)
    end
    local function stepScope(scope,ticket)
        if not wanted(scope) then return not scope.material or scope.material:release() end
        if not scope.material then
            local material=Batches.new(stage,scope.binding,instantiate,destroy,abandoned)
            if owner.dead then material:abandon();return true end
            scope.material=material
        end
        if owner.generation~=ticket then return true end
        scope.material:request(true)
        if owner.generation==ticket then scope.material:step() end
        return true
    end
    function owner:request(kind)
        if self.dead or self.kind==kind then return end
        self.kind,self.generation,self.failure=kind,self.generation+1,nil
        self.cleanup=kind==nil or self.cleanup
    end
    local function releaseUnused(ticket)
        local clean=true
        for _,scope in ipairs(scopes)do
            if owner.generation~=ticket then return false end
            if scope.material and not wanted(scope) then
                clean=scope.material:release() and clean
            end
        end
        return clean
    end
    local function drive(ticket)
        if releaseFirst and not releaseUnused(ticket) then
            if owner.generation==ticket then owner.cleanup=true end
            return
        end
        local clean=true
        for _,scope in ipairs(scopes)do
            if owner.generation~=ticket then return end
            clean=stepScope(scope,ticket) and clean
        end
        if owner.generation==ticket then owner.cleanup=not clean end
    end
    function owner:step()
        if self.dead or self.busy or self.failure or not self.kind and not self.cleanup then return end
        local ticket=self.generation
        self.busy=true
        local ok,reason=pcall(drive,ticket)
        self.busy=false
        if not ok and self.generation==ticket then self.failure=tostring(reason) end
    end
    function owner:ready()
        if self.failure then return false,self.failure,0 end
        if self.busy or self.cleanup then return false,nil,0 end
        for _,scope in ipairs(scopes)do
            if wanted(scope) then
                if not scope.material then return false,nil,0 end
                local ready,reason,cursor=scope.material:ready()
                if not ready then return false,reason,cursor end
            end
        end
        return true
    end
    function owner:release()
        if self.dead then return true end
        self:request(nil)
        self:step()
        return not self.busy and not self.cleanup
    end
    function owner:service(dt)
        if self.kind or not self.cleanup then return end
        self.elapsed=(self.elapsed or 0)+(tonumber(dt) or 0)
        if self.elapsed>=.25 then self.elapsed=0;self:release() end
    end
    function owner:abandon()
        self.dead,self.generation=true,self.generation+1
        for _,scope in ipairs(scopes)do
            if scope.material then scope.material:abandon() end
        end
        scopes={}
    end
    return owner
end
return M

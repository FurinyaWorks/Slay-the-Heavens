return function()
    local nextId,parents,orders=0,{},{}
    local function registerOrder(box,names)
        if orders[box] then return end
        local children={}
        for _,name in ipairs(names)do children[#children+1]=assert(box:GetChild(name)) end
        orders[box]=children
    end
    local function remove(parent,child)
        if not parent then return end
        for key,value in pairs(parent.children)do
            if value==child then parent.children[key]=nil;break end
        end
        for i,value in ipairs(orders[parent] or {})do
            if value==child then table.remove(orders[parent],i);break end
        end
    end
    local function instrument(box,index,roomOrder)
        if box.id then return end
        nextId=nextId+1
        box.id=nextId
        parents[box]=box.parent
        rawset(box,'parent',nil)
        local previous=getmetatable(box)
        local mt={__index=function(self,key)
            if key=='parent' then return parents[self] end
            return previous.__index(self,key)
        end,__newindex=function(self,key,value)
            if key=='parent' then
                remove(parents[self],self)
                parents[self]=value
                if value then
                    value.children[self.name]=self
                    table.insert(assert(orders[value]),self)
                    -- Model a native reparent operation that preserves world
                    -- coordinates. Production restores the authored local pose.
                    self.anchoredPositionY=self.anchoredPositionY+8
                end
            else previous.__newindex(self,key,value) end
        end}
        setmetatable(box,mt)
        function box:GetSiblingIndex()
            local parent=self.parent
            for i,entry in ipairs(orders[parent])do if entry==self then return i-1 end end
            return index
        end
        function box:SetSiblingIndex(i)
            local children=orders[self.parent]
            table.remove(children,self:GetSiblingIndex()+1)
            table.insert(children,i+1,self)
            if roomOrder then roomOrder() end
            return true
        end
    end
    local function instantiate(holder,spec,roomOrder)
        local shell=holder.parent
        instrument(shell)
        local details=shell:GetChild('details')
        if details then instrument(details) end
        instrument(holder)
        table.insert(orders[shell],holder)
        orders[holder]={}
        for i,child in ipairs(spec.children)do
            local box=assert(holder:GetChild(child.name))
            instrument(box,i-1,roomOrder)
            orders[holder][i]=box
            box.sizeDeltaX,box.sizeDeltaY=table.unpack(child.size or {0,0})
            box.anchorMinY,box.anchorMaxY=.5,.5
            box.pivotX,box.pivotY=.5,.5
            local scale=child.scale or {}
            box.localScaleX,box.localScaleY,box.localScaleZ=scale[1] or 1,scale[2] or 1,scale[3] or 1
            box.localRotationX,box.localRotationY,box.localRotationZ=0,0,child.rotation or 0
            -- Assign IDs to passive hosts and roots just as the native SDK does.
            for _,host in ipairs(box:GetChildren())do
                if host.name=='roomMaterial' then instrument(host);orders[host]={} end
            end
        end
    end
    return instantiate,registerOrder,remove
end

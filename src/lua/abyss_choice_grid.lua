-- Recycle the existing deck-card template. A cell binding owns one index in
-- one pending choice, even when the native grid keeps the same physical cell.
local CardDisplay=require('abyss_card_display')
local M={}

function M.new(grid,columns,bind,paint,paintSelection)
    local list={bindings={},cells={},epoch=0}
    local function retireBinding(entry)
        entry.cancel()
        entry.binding=nil
    end
    local function owns(epoch)
        return list.epoch==epoch and grid.alive~=false
    end
    local function retire(clear,epoch)
        for control,entry in pairs(list.bindings)do
            if not owns(epoch) then return end
            if control.alive==false then
                retireBinding(entry)
                list.bindings[control]=nil
                if list.cells[entry.index]==control then list.cells[entry.index]=nil end
            elseif clear and entry.binding then
                retireBinding(entry)
                CardDisplay.clearNativeArt(entry.face,nil,function()
                    return owns(epoch) and control.alive~=false
                        and list.bindings[control]==entry and entry.binding==nil
                end)
            end
        end
    end
    local function invalidate()
        list.epoch=list.epoch+1
        list.context,list.cards,list.load,list.cells=nil,nil,nil,{}
    end
    function list:onEngineDestroy()
        invalidate()
        for _,entry in pairs(self.bindings) do retireBinding(entry) end
        self.bindings={}
    end
    function list:close()
        if grid.alive==false then self:onEngineDestroy();return end
        invalidate()
        local epoch=self.epoch
        retire(true,epoch)
        if not owns(epoch) or grid.visible==false then return end
        grid:SetVisible(false)
        if not owns(epoch) then return end
        grid:RefreshItems(0,function()end)
        retire(false,epoch)
    end
    function list:open(context,cards)
        self.epoch=self.epoch+1
        local epoch=self.epoch
        if self.context then retire(true,epoch) end
        if not owns(epoch) then return end
        self.context,self.cards,self.cells,self.load,self.error,self.initialReady=context,cards,{},'start',nil,false
        grid:SetVisible(true)
    end
    local function paintBinding(entry,binding,current)
        if entry.hit.alive==false or entry.face.alive==false or entry.label.alive==false then return false end
        if not paint(entry) then return false end
        if not current() or entry.binding~=binding then return false end
        paintSelection(entry)
        if not current() or entry.binding~=binding or entry.hit.alive==false then return false end
        entry.hit:SetVisible(true)
        return current() and entry.binding==binding
    end
    local function receive(control,index,epoch)
        local function current()
            return owns(epoch) and control.alive~=false
        end
        local entry=list.bindings[control]
        if not entry then
            local hit=control:GetChild('hit')
            if not current() then return end
            local face=control:GetChild('face')
            if not current() then return end
            local label=control:GetChild('uid')
            if not current() or list.bindings[control] then return end
            entry={hit=hit,face=face,label=label}
            local function liveCell()
                return grid.alive~=false and control.alive~=false and hit.alive~=false and list.bindings[control]==entry
            end
            -- Native registration may reenter retirement before its first callback returns.
            local install
            entry.cancel,install=bind(hit,function()return entry.binding end,liveCell)
            list.bindings[control]=entry
            install()
            if not current() or entry.index then return end
        elseif list.cells[entry.index]==control then
            list.cells[entry.index]=nil
        end
        retireBinding(entry)
        entry.index=index
        local instance=list.cards[index]
        control:SetVisible(instance~=nil)
        if not current() or entry.index~=index or entry.binding then return end
        if not instance then
            CardDisplay.clearNativeArt(entry.face,nil,function()
                return current() and entry.index==index and entry.binding==nil
            end)
            return
        end
        local binding={context=list.context,index=index,instance=instance}
        entry.binding=binding
        if paintBinding(entry,binding,current) then list.cells[index]=control end
    end
    function list:update()
        if not self.context then return end
        if grid.alive==false then self:onEngineDestroy();return end
        local epoch=self.epoch
        retire(false,epoch)
        if self.load=='start' then
            grid.scrollProgress=0
            if not owns(epoch) then return end
            if self.indexBase==nil then
                self.load='probe'
                grid:RefreshItems(1,function(control,index)
                    if not owns(epoch) or self.load~='probe' or control.alive==false then return end
                    if index~=0 and index~=1 then self.error='invalid_choice_grid_index';return end
                    self.indexBase,self.load=index,'fill'
                    control:SetVisible(false)
                end)
            else self.load='fill' end
        end
        if self.load~='fill' or not owns(epoch) then return end
        self.load=nil
        grid:RefreshItems(#self.cards,function(control,index)
            if owns(epoch) and control.alive~=false then receive(control,index-self.indexBase+1,epoch)end
        end)
    end
    function list:ready(rows)
        if not self.context or self.initialReady then return true end
        local needed=math.min(#self.cards,columns*rows)
        local count=0
        for index=1,needed do
            local control=self.cells[index]
            if control and control.alive~=false then count=count+1 end
        end
        self.initialReady=count==needed
        return self.initialReady,self.error,count
    end
    function list:repaint(full)
        if grid.alive==false then self:onEngineDestroy();return end
        local epoch=self.epoch
        for control,entry in pairs(self.bindings)do
            if not owns(epoch) then return end
            local binding=entry.binding
            if control.alive~=false and binding and binding.context==self.context then
                local painted=not full or paint(entry)
                if not owns(epoch) then return end
                if painted and control.alive~=false and entry.binding==binding then paintSelection(entry) end
            end
        end
    end
    function list.progress(_)if grid.alive~=false then return grid.scrollProgress or 0 end end
    return list
end
return M

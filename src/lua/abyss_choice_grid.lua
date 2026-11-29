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
    local function retire(clear)
        for control,entry in pairs(list.bindings)do
            if control.alive==false then
                retireBinding(entry)
                list.bindings[control]=nil
                if list.cells[entry.index]==control then list.cells[entry.index]=nil end
            elseif clear and entry.binding then
                retireBinding(entry)
                CardDisplay.clearNativeArt(entry.face)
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
        retire(true)
        if grid.visible==false then return end
        grid:SetVisible(false)
        grid:RefreshItems(0,function()end)
        retire(false)
    end
    function list:open(context,cards)
        self.epoch=self.epoch+1
        if self.context then retire(true) end
        self.context,self.cards,self.cells,self.load,self.error,self.initialReady=context,cards,{},'start',nil,false
        grid:SetVisible(true)
    end
    local function receive(control,index)
        local entry=list.bindings[control]
        if not entry then
            entry={hit=control:GetChild('hit'),face=control:GetChild('face'),label=control:GetChild('uid')}
            list.bindings[control]=entry
            entry.cancel=bind(entry.hit,function()return entry.binding end)
        elseif list.cells[entry.index]==control then
            list.cells[entry.index]=nil
        end
        retireBinding(entry)
        entry.index=index
        local instance=list.cards[index]
        control:SetVisible(instance~=nil)
        if not instance then CardDisplay.clearNativeArt(entry.face);return end
        entry.binding={context=list.context,index=index,instance=instance}
        paint(entry)
        paintSelection(entry)
        entry.hit:SetVisible(true)
        list.cells[index]=control
    end
    function list:update()
        if not self.context then return end
        if grid.alive==false then self:onEngineDestroy();return end
        retire(false)
        local epoch=self.epoch
        if self.load=='start' then
            grid.scrollProgress=0
            if self.indexBase==nil then
                self.load='probe'
                grid:RefreshItems(1,function(control,index)
                    if self.epoch~=epoch or self.load~='probe' or control.alive==false then return end
                    if index~=0 and index~=1 then self.error='invalid_choice_grid_index';return end
                    self.indexBase,self.load=index,'fill'
                    control:SetVisible(false)
                end)
            else self.load='fill' end
        end
        if self.load~='fill' or epoch~=self.epoch then return end
        self.load=nil
        grid:RefreshItems(#self.cards,function(control,index)
            if self.epoch==epoch and control.alive~=false then receive(control,index-self.indexBase+1)end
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
        for control,entry in pairs(self.bindings)do
            if control.alive~=false and entry.binding and entry.binding.context==self.context then
                if full then paint(entry)end
                paintSelection(entry)
            end
        end
    end
    function list.progress(_)if grid.alive~=false then return grid.scrollProgress or 0 end end
    return list
end
return M

-- TASK-4.7 owned-relic art slots: a top-bar disc row plus a read-only detail
-- overlay. Each entry is icon disc + Chinese name + status chip + effect text.
local Theme=require('abyss_theme')
local integer=require('abyss_numbers').integer
local Pointer = require('abyss_pointer_input')
local Hooks=require('abyss_relic_hooks')
local Rewards=require('abyss_relic_rewards')
local M={}
local Art=require('abyss_lowcost_art')
local rarityNames={starter='初始遗物',common='普通遗物',uncommon='罕见遗物',rare='稀有遗物',
    boss='首领遗物',shop='商店遗物',special='特殊遗物'}
local function setActive(control,active)
    if control and control.alive~=false and type(control.SetActive)=='function' and control.active~=active then
        control:SetActive(active)
    end
end
local function iconId(value)if type(value)=='table'then value=value.id end return type(value)=='number' and value or nil end
local function iconKey(id,run)
    local key=Hooks.localId(id)
    if key and not Theme.icon.relic[key] and run and run.data and run.data.relics then
        local definition=Rewards.definition(run,id)
        if definition then return definition.id end
    end
    return key
end
local function atlasIcon(id,key,battle)
    if battle and Theme.presentationProfile=='official-assets-first' then
        local icons=Theme.officialAssets.battleRelicIcons
        local override=icons and (iconId(icons[key]) or iconId(icons[id]))
        if override then return override end
    end
    return iconId(Theme.icon.relic[key]) or iconId(Theme.icon.relic[id]) or iconId(Theme.icon.node.treasure)
end
function M.icon(id,battle)
    return atlasIcon(id,iconKey(id),battle)
end

local materialArt=setmetatable({},{__mode='k'})
local function setShapeRegion(owner,region,shown)
    if not owner then return end
    owner:setRegion(region,shown)
    if shown then return end
    for icon,state in pairs(materialArt)do
        if state.owner==owner and state.region==region then materialArt[icon]=nil end
    end
end
local function releaseArt(icon)
    local state=materialArt[icon]
    materialArt[icon]=nil
    if state then state.owner:releasePool(state.pool) end
    Art.hide(icon)
end
local function drawMaterial(icon,platform,state,asset,region)
    local function current()
        assert(materialArt[icon]==state and state.owner:revision(region)==state.revision)
    end
    local function write(control,method,...)
        current()
        assert(control[method](control,...)~=false)
        current()
    end
    local pool=state.pool
    state.roots=state.owner:prepare(pool,region,#asset.shapes)
    write(pool,'SetLocalScale',state.scale,state.scale,1)
    for i,shape in ipairs(asset.shapes)do
        local root=state.roots[i]
        write(root,'SetImage',platform.imageSource,shape.image)
        write(root,'SetAnchoredPosition',shape.x,shape.y)
        write(root,'SetSizeDelta',shape.w,shape.h)
        write(root,'SetLocalRotation',0,0,shape.rotation or 0)
        local c=shape.colour
        local color=platform.color(c.r,c.g,c.b,c.a or 255)
        current()
        root.imageColor=color
        write(root,'SetVisible',true)
    end
    write(pool,'SetVisible',true)
    write(icon,'SetVisible',false)
end
local function sameMaterial(old,owner,revision,key,size)
    return old and old.owner==owner and old.revision==revision and old.key==key and old.size==size
        and old.roots and old.roots[1].alive~=false
end
local function paintMaterial(icon,key,size,platform,owner,region)
    local pool=icon.parent:GetChild(icon.name..'Art')
    local registry=Theme.lowCostArt and Theme.lowCostArt.relic
    local asset=registry and registry.assets[key]
    if not pool or not asset or not platform.imageSource or not platform.color then return false end
    local revision=owner:revision(region)
    local old=materialArt[icon]
    if sameMaterial(old,owner,revision,key,size) then
        icon:SetVisible(false)
        return true
    end
    if #pool:GetChildren()>0 and not old then return false end
    local state={owner=owner,pool=pool,revision=revision,region=region,key=key,size=size,scale=size/registry.canvas}
    materialArt[icon]=state
    if pcall(drawMaterial,icon,platform,state,asset,region) then return true end
    if materialArt[icon]~=state then return true end
    releaseArt(icon)
    return false
end

-- The same stable ID selects both the native artwork and its atlas fallback.
function M.paint(control,id,size,platform,run,fallback,region)
    local key=iconKey(id,run)
    local image=key and atlasIcon(id,key,true) or iconId(fallback)
    if platform.imageSource and image then control:SetImage(platform.imageSource,image) end
    local owner=region and platform.relicShapes
    if owner and owner:allowed(region) and paintMaterial(control,key,size,platform,owner,region) then return end
    if materialArt[control] then releaseArt(control) end
    if key then Art.paint(control,'relic',key,size,platform)
    else Art.hide(control) end
end

local function scaleArt(icon,scale)
    local state=materialArt[icon]
    if state and state.roots and state.roots[1].alive~=false then
        local value=state.scale*scale
        state.pool:SetLocalScale(value,value,1)
    else Art.scale(icon,scale) end
end

local function tintArt(icon,ink,platform)
    local state=materialArt[icon]
    if not state or not state.roots or state.roots[1].alive==false then Art.tint(icon,ink);return end
    if state.ink==ink then return end
    for i,shape in ipairs(Theme.lowCostArt.relic.assets[state.key].shapes)do
        local c=shape.colour
        state.roots[i].imageColor=platform.color(math.floor(c.r*ink/255),math.floor(c.g*ink/255),math.floor(c.b*ink/255),c.a or 255)
    end
    state.ink=ink
end
local function counterValue(run,id,displayCounters)
    local local_=Hooks.localId(id)
    local function read(counters)return counters and (counters[local_]~=nil and counters[local_] or counters[id])end
    if displayCounters~=nil then return local_,read(displayCounters)end
    local v=run.phase=='combat' and run.combat and read(run.combat.relicCounters) or nil
    if v==nil then v=read(run.relicCounters)end
    return local_,v
end
local function spentCounter(id,value)
    if id=='ancient_tea_set' then return false end
    if value==-2 then return true end
    if type(value)~='number' or value>0 then return false end
    return id=='omamori' or id=='matryoshka' or id=='winged_greaves' or id=='nloths_mask'
end
-- Counter meanings differ per relic, so only well-understood ones get wording.
function M.status(run,id,displayCounters)
    local local_,v=counterValue(run,id,displayCounters)
    if type(v)~='number' then return nil end
    if local_=='neows_lament' then return v==-2 and '已耗尽' or ('剩余 '..v..' 场') end
    if local_=='maw_bank' then return v==-2 and '已失效' or nil end
    if local_=='ancient_tea_set' then return v==-2 and '已蓄能' or nil end
    if local_=='lizard_tail' then return v==-2 and '已耗尽' or v==-1 and '剩余 1 次' or nil end
    if local_=='omamori' or local_=='matryoshka' or local_=='winged_greaves' or local_=='nloths_mask' then
        return v<=0 and '已耗尽' or ('剩余 '..v..' 次')
    end
    if v==-2 then return '已耗尽' end
    if v>=0 then return '计数 '..integer(v) end
    return nil
end
-- Each visible cell identifies one relic on the selected page.
function M.barCells(total,count,page)
    local cells={}
    for i=1,count do
        local index=((page or 1)-1)*count+i
        cells[i]=index<=total and index or false
    end
    return cells
end
local function perPage()return #Theme.layout.relicView.rows*#Theme.layout.relicView.columns end
function M.new(root,bar,clickEvent,platform,describe,onClose,onSlot)
    local self={root=root,bar=bar,visible=false,page=1,barPage=1,detailGeneration=0}
    local pager=platform.overlayPager
    local official=Theme.presentationProfile=='official-assets-first'
    self.localPanel=official
    local baseBar=Theme.layout.relicView.bar
    local battleBar=official and assert(Theme.officialAssets.battleRelicBar,'missing official battle relic layout')
    local style=platform.mobileRunHud and platform.mobileRunHud.relicBar or battleBar or baseBar
    local boundCount=official and battleBar.count or baseBar.count
    local hitSize=platform.mobileRunHud and platform.mobileRunHud.hit or style.hit or style.step
    local capacity=style.count
    self.barCapacity=capacity
    local barCells,barPages={},1
    local function context()return platform.hudInputContext and platform.hudInputContext() or {}end
    local function same(a,b)
        for k,v in pairs(a)do if b[k]~=v then return false end end
        for k,v in pairs(b)do if a[k]~=v then return false end end
        return true
    end
    local tooltip=bar:GetChild('tooltip')
    setActive(tooltip,false)
    local function child(name)return assert(root:GetChild(name),'missing relic control '..name)end
    function self.resetBarHover(_)
        if self.hoverIndex then local icon=bar:GetChild('slot'..self.hoverIndex):GetChild('icon');icon:SetLocalScale(1,1,1);scaleArt(icon,1)end
        self.hoverIndex=nil
        if tooltip then
            if tooltip.visible then tooltip:SetVisible(false) end
            setActive(tooltip,false)
        end
    end
    local function counterWidth(value)
        if type(value)~='number' or value<0 then return 40 end
        return math.max(40,math.ceil(#integer(value)*Theme.font.small*.6+8))
    end
    -- Let a long counter use adjacent empty cells on the same strip. Normal
    -- counters retain the original one-cell position and hit target.
    local function counterPages(run,relics,displayCounters)
        local pages={{}}
        local page,column=pages[1],1
        for index,id in ipairs(relics)do
            local _,value=counterValue(run,id,displayCounters)
            local width=counterWidth(value)
            local span=math.ceil((width-20+hitSize/2+2)/style.step)
            if column+span-1>capacity then
                page,column={},1
                pages[#pages+1]=page
            end
            page[column]={index=index,width=width}
            column=column+span
        end
        return pages
    end
    local function paintCounter(slot,run,id,battle,width,displayCounters)
        local key,value
        if id then key,value=counterValue(run,id,displayCounters)end
        local numeric=battle and type(value)=='number' and value>=0
        local counter=slot:GetChild('counter')
        counter:SetVisible(not not numeric);counter.text=numeric and integer(value) or ''
        if battle then
            counter:SetSizeDelta(width,36)
            counter:SetAnchoredPosition((width-40)/2,-10)
        end
        if official and platform.color then
            local ink=battle and spentCounter(key,value) and 110 or 255
            slot:GetChild('icon').imageColor=platform.color(ink,ink,ink,255)
            tintArt(slot:GetChild('icon'),ink,platform)
        end
    end
    function self.entry(_,run,i,displayCounters)
        local id=run.relics[i]
        local definition=Rewards.definition(run,id)
        local description=definition and describe(run,definition.id) or ''
        return {id=id,name=definition and definition.name or '未识别遗物',icon=M.icon(definition and definition.id or id,official),
            rarity=definition and rarityNames[definition.rarity] or '遗物',
            status=M.status(run,id,displayCounters),description=description~='' and description or '效果说明待补充。'}
    end
    function self.pages()return math.max(1,math.ceil(#(self.run and self.run.relics or {})/perPage()))end
    local function paintFrame(single)
        if Theme.presentationProfile=='official-assets-first' and platform.color then
            local p,f=Theme.color.panelSunken,Theme.color.goldDim
            child('plate').imageColor=single and platform.color(18,30,40,255) or platform.color(p.r,p.g,p.b,p.a or 255)
            child('frame').imageColor=single and platform.color(155,122,78,255) or platform.color(f.r,f.g,f.b,f.a or 255)
        end
    end
    local function renderFrame(run,single,layout)
        child('single'):SetVisible(single)
        local panel=Theme.layout.relicView.panel
        local width,height=panel[3],panel[4]
        if single then width,height=layout.size[1],layout.size[2]end
        child('frame'):SetSizeDelta(width,height)
        child('plate'):SetSizeDelta(width-Theme.space.border*2,height-Theme.space.border*2)
        child('contentBlocker'):SetSizeDelta(width,height)
        paintFrame(single)
        child('close'):SetAnchoredPosition(layout.close[1],layout.close[2])
        child('title'):SetVisible(not single)
        child('title').text='持有遗物 · '..#run.relics..' 件'
    end
    local function detailCounters(run)
        return run==self.barRun and self.barCounters or nil
    end
    local function renderSingle(run,layout)
        local e=self:entry(run,self.selectedIndex,detailCounters(run));self.selected=e
        local view=child('single')
        M.paint(view:GetChild('icon'),e.id,layout.icon[3],platform,run,e.icon,'single')
        for _,name in ipairs({'name','rarity','description'})do view:GetChild(name).text=e[name]end
        view:GetChild('status').text=e.status or ''
    end
    local function renderRows(run,single,n)
        self.rows={}
        local counters=detailCounters(run)
        for slot=1,n do
            local row=child('row'..slot)
            local i=(self.page-1)*n+slot
            if not single and i<=#run.relics then
                local e=self:entry(run,i,counters);self.rows[slot]=e
                M.paint(row:GetChild('slot'):GetChild('icon'),e.id,Theme.layout.relicView.icon,platform,run,nil,'rows')
                row:GetChild('name').text=e.name
                row:GetChild('description').text=e.description
                row:GetChild('chip'):SetVisible(e.status~=nil)
                row:GetChild('chip'):GetChild('label').text=e.status or ''
                row:SetVisible(true)
            else
                if platform.relicShapes then releaseArt(row:GetChild('slot'):GetChild('icon')) end
                row:SetVisible(false)
            end
        end
    end
    local function renderPageControls(run,single,layout)
        local many=self:pages()>1
        if single then
            child('previous'):SetVisible(self.selectedIndex>1)
            child('next'):SetVisible(self.selectedIndex<#run.relics)
        else
            child('previous'):SetVisible(many)
            child('next'):SetVisible(many)
        end
        for _,name in ipairs({'previous','next'})do
            local frame=layout[name]
            child(name):SetAnchoredPosition(frame[1],frame[2])
        end
        child('pageHint'):SetVisible(not single and many)
        child('pageHint').text=not single and many and ('第 '..self.page..'/'..self:pages()..' 页') or ''
        child('placeholder'):SetVisible(#run.relics==0)
        if platform.mobileRunHud then
            for _,name in ipairs({'previous','next','close'})do
                child(name):GetChild('hit'):SetSizeDelta(name=='close' and 96 or 180,84)
            end
        end
    end
    function self.render(_)
        local run=self.run
        local single=self.selectedIndex~=nil
        setShapeRegion(platform.relicShapes,'rows',not single)
        setShapeRegion(platform.relicShapes,'single',single)
        local layout=single and Theme.layout.relicView.detail or Theme.layout.relicView
        renderFrame(run,single,layout)
        if single then renderSingle(run,layout)end
        renderRows(run,single,perPage())
        renderPageControls(run,single,layout)
    end
    function self.open(_,run,index)
        if self.visible or not run or #run.relics==0 then return false end
        if index~=nil and (type(index)~='number' or not run.relics[index]) then return false end
        if pager and not pager:open('relicPanel') then return false end
        self:resetBarHover()
        self.detailGeneration=self.detailGeneration+1
        self.visible,self.run=true,run
        self.selectedIndex=index or 1
        self.page=1
        root:SetVisible(true);root:SetAsLastSibling()
        self:render();return true
    end
    local function close()
        if not self.visible then return false end
        self:resetBarHover()
        self.detailGeneration=self.detailGeneration+1
        self.visible,self.run,self.rows,self.selectedIndex,self.selected=false,nil,nil,nil,nil
        setShapeRegion(platform.relicShapes,'single',false)
        setShapeRegion(platform.relicShapes,'rows',false)
        if pager then pager:close('relicPanel',root) else root:SetVisible(false) end
        return true
    end
    self.close=pager and pager:guardClose('relicPanel',close) or close
    function self.turn(_,step)
        if self.visible and self.selectedIndex then
            local target=self.selectedIndex+step
            if target<1 or target>#self.run.relics then return false end
            self.detailGeneration=self.detailGeneration+1
            self.selectedIndex=target;self:render();return true
        end
        if not self.visible or self:pages()<2 then return false end
        self.page=(self.page-1+step)%self:pages()+1;self:render();return true
    end
    local function showOptionalPart(parent,name,visible)
        local part=parent:GetChild(name)
        if part then part:SetVisible(visible) end
    end
    local function paintBarCell(i,index,relics,run,width,displayCounters)
        local slot=bar:GetChild('slot'..i)
        slot:SetVisible(index~=false)
        slot:SetAnchoredPosition(style.origin[1]+style.step*(i-1),style.origin[2])
        local icon,hit=slot:GetChild('icon'),slot:GetChild('hit')
        icon:SetSizeDelta(style.icon,style.icon)
        hit:SetSizeDelta(hitSize,platform.mobileRunHud and hitSize or 44)
        slot:SetSizeDelta(hitSize,hitSize)
        hit:SetAnchoredPosition(0,0)
        for _,name in ipairs({'rim','face'})do showOptionalPart(slot,name,not official) end
        showOptionalPart(slot,'more',false)
        icon:SetVisible(index~=false)
        if index then M.paint(icon,relics[index],style.icon,platform,run,nil,'bar')else releaseArt(icon)end
        paintCounter(slot,run,index and relics[index] or nil,official,width,displayCounters)
    end
    local function hoveredRelicChanged(relics)
        return self.hoverIndex and relics[barCells[self.hoverIndex]]~=self.hoverId
    end
    local function renderBarCells(run,relics,displayCounters)
        local pages=official and counterPages(run,relics,displayCounters)
        barPages=pages and #pages or math.max(1,math.ceil(#relics/capacity))
        self.barPage=math.max(1,math.min(self.barPage,barPages))
        local page=pages and pages[self.barPage]
        local cells=M.barCells(official and 0 or #relics,capacity,self.barPage)
        for i=1,boundCount do
            local cell=page and page[i]
            cells[i]=cell and cell.index or cells[i] or false
            paintBarCell(i,cells[i],relics,run,cell and cell.width or 40,displayCounters)
        end
        barCells=cells
        if hoveredRelicChanged(relics) then self:resetBarHover()end
    end
    local function barArrowPositions()
        local right=style.origin[1]+style.step*capacity
        local gap=official and not platform.mobileRunHud and 4 or 0
        -- Official paging reserves two cells after the fixed slot pool so
        -- showing the previous arrow never pushes the first relic inward.
        local left=official and right+gap or style.origin[1]-style.step
        if official then right=left+style.step+gap end
        return left,right
    end
    local function renderBarArrow(name,x,active)
        local control=bar:GetChild(name)
        if not control then return end
        control:SetAnchoredPosition(x,style.origin[2])
        control:GetChild('hit'):SetSizeDelta(hitSize,platform.mobileRunHud and hitSize or 44)
        control:SetVisible(barPages>1 and active)
    end
    local function renderBar(run,displayCounters)
        renderBarCells(run,run and run.relics or {},displayCounters)
        local left,right=barArrowPositions()
        renderBarArrow('previous',left,self.barPage>1)
        renderBarArrow('next',right,self.barPage<barPages)
    end
    function self.turnBar(_,step)
        if not self.barInteractive or step~=1 and step~=-1 then return false end
        local target=self.barPage+step
        if target<1 or target>barPages then return false end
        self:resetBarHover();self.barPage=target;renderBar(self.barRun,self.barCounters);return true
    end
    local function refreshSelectedRelic(run)
        if self.visible and self.selectedIndex and run==self.run and #run.relics>0 then
            self.selectedIndex=math.min(self.selectedIndex,#run.relics);self:render()
        end
    end
    function self.refreshBar(_,run,visible,inputBlocked,deferHiddenPaint,displayCounters)
        local changedRun=self.barRun~=run
        if changedRun then self.barPage=1 end
        self.barInteractive=not not (visible and run and not inputBlocked and not self.visible)
        if not self.barInteractive or changedRun or hoveredRelicChanged(run.relics) then self:resetBarHover()end
        self.barRun,self.barCounters=run,displayCounters
        refreshSelectedRelic(run)
        bar:SetVisible(visible and run~=nil)
        if platform.relicShapes then
            setShapeRegion(platform.relicShapes,'bar',visible and run~=nil)
            if not visible or not run then return end
        end
        if deferHiddenPaint and not visible then return end
        showOptionalPart(bar,'tray',false)
        renderBar(run,displayCounters)
    end
    -- A pooled slot can represent a different relic after a page/room change.
    -- Down/Up/Click must agree on identity, not just on its old coordinates.
    local function bindBar(control,identity,action)
        local hit=control:GetChild('hit')
        local held,released,observed
        local cursor=platform.cursorEvents or {}
        local pointers=cursor.CursorDown and cursor.CursorUp
        local function token()return {run=self.barRun,page=self.barPage,id=identity(),context=context()}end
        local function valid(t)
            return self.barInteractive and control.visible and (not platform.hudAlive or platform.hudAlive()) and not Pointer.blocked(platform)
                and (not t or t.run==self.barRun and t.page==self.barPage and t.id==identity() and same(t.context,context()))
        end
        if pointers then
            hit:AddCursorEventListener(cursor.CursorDown,function(e)observed=true;held,released=nil,nil;if valid()then held=token();held.touch=e and e.touchId end end)
            hit:AddCursorEventListener(cursor.CursorUp,function(e)released=held and held.touch==(e and e.touchId) and valid(held) and held or nil;held=nil end)
            if cursor.CursorEndDrag then hit:AddCursorEventListener(cursor.CursorEndDrag,function()held,released=nil,nil end)end
        end
        hit:AddCursorEventListener(clickEvent,function(e)
            local t=released;released=nil
            if Pointer.dragged(e,8) or not valid(t) or (observed or pointers and e and e.touchId~=nil) and (not t or t.touch~=(e and e.touchId))then return false end
            return action()
        end)
    end
    local function bindBarArrows()
        for _,name in ipairs({'previous','next'})do
            local control=bar:GetChild(name)
            if control then bindBar(control,function()return name end,function()return self:turnBar(name=='previous' and -1 or 1)end)end
        end
    end
    local function bindDetailControls()
        root.disableCursorEventPassthrough=true
        child('contentBlocker'):AddCursorEventListener(clickEvent,function()return self.visible end)
        local actions={blocker=function()
            if self.selectedIndex then onClose() end
            return true
        end,close=onClose,previous=function()return self:turn(-1)end,next=function()return self:turn(1)end}
        for name,action in pairs(actions)do
            local control=child(name)
            local outside=name=='blocker'
            local hit=outside and control or control:GetChild('hit')
            local cursor=platform.cursorEvents or {}
            local held,released,observed
            local function valid(token)
                return self.visible and control.visible and (not platform.hudAlive or platform.hudAlive())
                    and not Pointer.blocked(platform)
                    and (not token or token.generation==self.detailGeneration and same(token.context,context()))
            end
            local function touch(event)return event and event.touchId end
            if cursor.CursorDown and cursor.CursorUp then
                hit:AddCursorEventListener(cursor.CursorDown,function(event)
                    if held and valid(held) and held.touch~=touch(event) then return end
                    observed=true;held,released=nil,nil
                    if valid()then held={generation=self.detailGeneration,context=context(),touch=touch(event)}end
                end)
                hit:AddCursorEventListener(cursor.CursorUp,function(event)
                    if held and held.touch==touch(event) then
                        released=valid(held) and not Pointer.dragged(event,8) and held or nil
                        held=nil
                    end
                end)
            end
            hit:AddCursorEventListener(clickEvent,function(event)
                local token=released
                if token and token.touch~=touch(event) then return outside and self.visible end
                released=nil
                if Pointer.dragged(event,8) or not valid(token) or observed and not token then
                    return outside and self.visible
                end
                return action()
            end)
        end
    end
    local function bindBarSlot(i)
        local hit=bar:GetChild('slot'..i):GetChild('hit')
        local cursor=platform.cursorEvents
        if official and cursor and cursor.CursorEnter and cursor.CursorExit then
            hit:AddCursorEventListener(cursor.CursorEnter,function()
                if not self.barInteractive or self.visible or Pointer.blocked(platform)then return false end
                local slot=bar:GetChild('slot'..i)
                if slot.visible==false or not barCells[i] then return false end
                self:resetBarHover();self.hoverIndex=i
                slot:GetChild('icon'):SetLocalScale(1.25,1.25,1)
                scaleArt(slot:GetChild('icon'),1.25)
                if tooltip and self.barRun and self.barRun.relics[barCells[i]] then
                    local entry=self:entry(self.barRun,barCells[i],self.barCounters)
                    self.hoverId=entry.id
                    setActive(tooltip,true)
                    tooltip:GetChild('name').text=entry.name
                    tooltip:GetChild('effect').text=entry.description..(entry.status and '\n'..entry.status or '')
                    local x=style.origin[1]+style.step*(i-1)
                    tooltip:SetAnchoredPosition(math.max(-450,math.min(450,x+148)),style.origin[2]-108)
                    tooltip:SetVisible(true);tooltip:SetAsLastSibling()
                end
                return true
            end)
            hit:AddCursorEventListener(cursor.CursorExit,function()
                if self.hoverIndex==i then self:resetBarHover()end
                return true
            end)
        end
        bindBar(bar:GetChild('slot'..i),function()
            local index=barCells[i];return index and self.barRun and self.barRun.relics[index]
        end,function()return onSlot(barCells[i])end)
    end
    bindBarArrows()
    bindDetailControls()
    for i=1,boundCount do bindBarSlot(i) end
    return self
end
return M

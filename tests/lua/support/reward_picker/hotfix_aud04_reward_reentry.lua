local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
local host,ui,panel,_,tap=H.setup()
for _,enemy in ipairs(host.run.combat.enemies) do enemy.hp=0 end
assert(H.Run.finishCombat(host.run));host:refresh();tap('cardReward',1)
assert(ui.rewardScreen=='cards')

local case=ABYSS_MUTATION_CASE or 'lookup'
local retired=host.run
local card=panel:GetChild('card1')
local replaced,staleRenders,staleScales=false,0,0
local render,scale=ui.render,card.SetLocalScale
function ui:render(...)
    if replaced then staleRenders=staleRenders+1 end
    return render(self,...)
end
function card:SetLocalScale(...)
    if replaced then staleScales=staleScales+1 end
    return scale(self,...)
end
local function replaceRun()
    for _=1,40 do
        if not host.pageReveal or not host.pageReveal:covered() then break end
        assert(host:update(.1))
    end
    assert(host:openMenu() and host:requestNavigation('abandon') and host:confirmNavigation())
    assert(H.F.start(host))
    assert(host.run~=retired and ui.run==host.run and not ui.active and host.mode=='node')
    replaced=true
end
if case=='lookup' then
    local get=panel.GetChild
    function panel:GetChild(name)
        local child=get(self,name)
        if name=='card1' then self.GetChild=get;replaceRun() end
        return child
    end
elseif case=='move' then
    local set=card.SetAnchoredPosition
    function card:SetAnchoredPosition(...)
        self.SetAnchoredPosition=set
        local result=set(self,...)
        replaceRun()
        return result
    end
else
    assert(case=='focus')
    local get,fired=card.GetChild,false
    function card:GetChild(name)
        assert(not replaced,'retired reward focus read a replacement card control')
        local child=get(self,name)
        if name=='border' and not fired then
            fired=true
            replaceRun()
        end
        return child
    end
end
if case=='focus' then ui:setHover(1) else ui:update(1/60) end
assert(replaced,'native reward operation did not replace the run')
assert(staleScales==0,'retired reward animation scaled the replacement card')
assert(staleRenders==0,'retired reward animation repainted the replacement page')
print('HOTFIX_AUD04_REENTRY_PASS '..case)

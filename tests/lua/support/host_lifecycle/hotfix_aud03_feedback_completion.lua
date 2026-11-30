local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
local clean=true
local executed=0
local function selected(name)
    if ABYSS_MUTATION_CASE and ABYSS_MUTATION_CASE~=name then return false end
    executed=executed+1
    return true
end
local function setup()
    return H.setup({'strike','defend','strike','defend','defend'})
end
local function finish(ui)
    for _=1,300 do
        if not ui.busy then return end
        ui:update(.05)
    end
    error('feedback did not finish')
end
local function playAttack(ui,battle)
    for slot,card in ipairs(battle.hand) do
        if card.cardId=='strike' then ui:playSlot(slot);ui:playSelected(1);return end
    end
    error('attack missing')
end
local function onCompletionNotice(panel,ui,action)
    local get=panel.GetChild
    function panel:GetChild(name)
        local child=get(self,name)
        if name=='notice' and not ui.busy then
            self.GetChild=get
            action()
        end
        return child
    end
end
local function verifyAction(action)
    local host,ui,panel=setup()
    local battle=host.run.combat
    if action=='lethal' then battle.enemies[1].hp=1;ui:render() end
    if action=='turn' then ui:endTurn() else playAttack(ui,battle) end
    assert(ui.busy and #battle.events>0)
    local frames,terminal,render=0,0,ui.render
    function ui:render(...)
        if self.busy then frames=frames+1 else terminal=terminal+1 end
        return render(self,...)
    end
    finish(ui)
    assert(not ui.feedback.busy and not ui.displayBattle and #battle.events==0)
    if action=='lethal' then
        assert(host.run.phase=='reward' and ui.rewardScreen=='list' and panel:GetChild('rewardList').visible)
    elseif action=='turn' then
        assert(battle.turn==2 and panel:GetChild('endTurn').interactable)
    else
        assert(battle.energy==2 and #battle.hand==4 and panel:GetChild('endTurn').interactable)
    end
    print(('AUD03 action=%s playback_renders=%d terminal=%d'):format(action,frames,terminal))
    clean=clean and terminal==1
end
for _,action in ipairs({'attack','turn','lethal'}) do
    if selected(action) then verifyAction(action) end
end

-- If Host fails before it reaches the battle page, the committed state must
-- still become usable. If it already painted, keep its completed projection.
local function verifyHostFailure(when)
    local host,ui,panel=setup()
    local battle=host.run.combat
    playAttack(ui,battle)
    local original,render=host.refresh,ui.render
    local injected,terminal=false,0
    function ui:render(...)
        if not self.busy then terminal=terminal+1 end
        return render(self,...)
    end
    function host:refresh(...)
        if not ui.busy and not injected then
            injected=true
            if when=='after' then original(self,...) end
            error('injected host '..when..' page')
        end
        return original(self,...)
    end
    finish(ui)
    assert(injected and not ui.busy and #battle.events==0 and battle.energy==2)
    assert(panel:GetChild('endTurn').interactable and not panel:GetChild('card5').visible)
    print(('AUD03 host_failure=%s terminal=%d'):format(when,terminal))
    clean=clean and terminal==1
end
for _,when in ipairs({'before','after'}) do
    if selected(when) then verifyHostFailure(when) end
end
-- A native completion callback can start another turn. An exception from
-- the older Host refresh must never tear down that newer playback queue.
if selected('reentry') then
    local host,ui=setup()
    local battle=host.run.combat
    playAttack(ui,battle)
    local original,started=host.refresh,false
    function host:refresh(...)
        original(self,...)
        if started or ui.busy then return end
        started=true
        ui:endTurn()
        assert(ui.busy)
        error('injected after starting the next batch')
    end
    for _=1,300 do
        ui:update(.05)
        if started then break end
    end
    print('AUD03 reentrant_started='..tostring(started)..' newer_busy='..tostring(ui.busy))
    assert(started and ui.busy and ui.feedback.busy, 'prior failure cancelled newer playback')
    finish(ui)
    assert(battle.turn==2 and #battle.events==0 and not ui.busy)
end
if selected('notice-retire') then
    local host,ui,panel=setup()
    for _=1,40 do
        if not host.pageReveal or not host.pageReveal:covered() then break end
        assert(host:update(.1))
    end
    playAttack(ui,host.run.combat)
    assert(ui.busy)
    local retired=false
    onCompletionNotice(panel,ui,function()
        assert(host:openMenu())
        assert(host:requestNavigation('abandon'))
        assert(host:confirmNavigation())
        retired=true
    end)
    local log,staleError=print,false
    print=function(message,...)
        if tostring(message):find('attempt to index',1,true) then staleError=true end
        log(message,...)
    end
    finish(ui)
    print=log
    assert(retired and not host.run and not ui.run,'native notice did not retire the battle')
    assert(not staleError,'feedback completion tried to publish the retired battle')
end
if selected('notice-reentry') then
    local host,ui,panel=setup()
    local battle=host.run.combat
    playAttack(ui,battle)
    local started,publications=false,0
    local refresh=host.refresh
    function host:refresh(...)
        publications=publications+1
        return refresh(self,...)
    end
    onCompletionNotice(panel,ui,function()
        ui:endTurn()
        assert(ui.feedback.busy)
        started=true
        publications=0
    end)
    for _=1,300 do
        ui:update(.05)
        if started then break end
    end
    assert(started and ui.busy and ui.feedback.busy,'native notice lost the replacement playback')
    assert(publications==0,'retired completion published the replacement playback')
    finish(ui)
    assert(battle.turn==2 and #battle.events==0 and not ui.busy)
end
assert(executed>0,'unknown feedback completion fixture case')
assert(clean,'feedback completed with duplicate full terminal projections')
print('HOTFIX_AUD03_PASS')

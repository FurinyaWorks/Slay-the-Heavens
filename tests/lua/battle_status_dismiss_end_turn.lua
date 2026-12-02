package.path = 'src/lua/?.lua;build/lua/?.lua;' .. package.path
local F = dofile('tests/lua/support/game_ui_fixture.lua')
local Run = require('abyss_run')
local cursor = {CursorDown='down', CursorUp='up', CursorDrag='drag',
    CursorEndDrag='endDrag', CursorEnter='enter', CursorExit='exit'}

local function ready(control)
    assert(control.activeInHierarchy and control.raycastTarget ~= false)
    assert(control.kind ~= 'presetButton' or control.interactable)
    while control do
        assert(control.visible, 'probe tried to dispatch to a hidden control')
        control = control.parent
    end
end

local function emit(control, kind, touch)
    ready(control)
    return assert(control.listeners[kind], kind)({touchId=touch})
end

local function tap(control, touch)
    emit(control, 'down', touch)
    emit(control, 'up', touch)
    return emit(control, 'click', touch)
end

local function exercise(mobile, release)
    local host, root = F.fixture(nil, nil, nil, cursor, nil, nil,
        {touchScreen=function() return mobile end})
    assert(F.start(host, 'silent'))
    assert(host.run.character == 'silent')
    assert(Run.startCombat(host.run, 'raven_adept_solo'))
    host:resize(1280, 720)
    host:refresh()
    local ui, battle = host.battleUI, host.run.combat
    local panel = root:GetChild('battlePanel')
    local endTurn, dismiss = panel:GetChild('endTurn'), panel:GetChild('statusDismiss')
    local hero = panel:GetChild('hero'):GetChild('hit')
    local info = panel:GetChild('statusInfo')
    local originalTurn, originalPhase = battle.turn, battle.phase
    local turnTouch, heroTouch, dismissTouch
    if mobile then turnTouch, heroTouch, dismissTouch = 7, 8, 9 end

    assert(not dismiss.visible)
    emit(endTurn, 'down', turnTouch)
    if release ~= 'held' then emit(endTurn, release, turnTouch) end
    assert(battle.turn == originalTurn and not ui.info)

    tap(hero, heroTouch)
    assert(ui.info and ui.info.index == 0 and not ui.info.kind and not ui.info.powerTips)
    assert(info.visible and dismiss.visible)
    assert(emit(dismiss, 'click', dismissTouch) == true)
    assert(not ui.info and not info.visible and not dismiss.visible)
    assert(host.run.combat == battle and battle.turn == originalTurn and battle.phase == originalPhase)

    if release == 'held' then emit(endTurn, 'up', turnTouch) end
    if mobile then
        emit(endTurn, 'click', dismissTouch)
        assert(battle.turn == originalTurn, 'foreign touch borrowed the token')
    end
    emit(endTurn, 'click', turnTouch)
    local lateTurn = battle.turn
    assert(lateTurn == originalTurn, 'stale endTurn token advanced the turn')
    assert(battle.phase == originalPhase and not ui.busy)
    emit(endTurn, 'click', turnTouch)
    assert(battle.turn == lateTurn, 'duplicate or tokenless Click advanced the turn')
    emit(endTurn, 'down', turnTouch)
    emit(endTurn, 'up', turnTouch)
    if mobile then
        emit(endTurn, 'click', dismissTouch)
        assert(battle.turn == lateTurn, 'foreign touch borrowed the fresh token')
    end
    emit(endTurn, 'click', turnTouch)
    assert(battle.turn == lateTurn + 1, 'fresh Down/Up/Click did not advance once')
    print(('[STATUS_DISMISS] %s %s: before=%d after-dismiss=%d after-late=%d after-fresh=%d')
        :format(mobile and 'touch' or 'mouse', release, originalTurn, originalTurn, lateTurn, battle.turn))
end

for _, mobile in ipairs({false, true}) do
    exercise(mobile, 'up')
    exercise(mobile, 'endDrag')
    exercise(mobile, 'held')
end

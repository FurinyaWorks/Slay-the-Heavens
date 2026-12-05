package.path = 'src/lua/?.lua;build/lua/?.lua;' .. package.path
local Flow = require('abyss_card_flow')
local Feedback = require('abyss_feedback')
local Viewport = require('abyss_viewport')
local CardLayout = require('abyss_battle_card_layout')
local AimArrow = require('abyss_battle_aim_arrow')
local Combat = require('abyss_combat')
local Events = require('abyss_events')
local Data = require('abyss_data')
local Theme = require('abyss_theme')
local Presentation = require('abyss_presentation')
local F = dofile('tests/lua/support/game_ui_fixture.lua')
local H = dofile('tests/lua/support/battle_gesture_fixture.lua')

local passed, failed = 0, 0
local function test(name, fn)
    local ok, err = pcall(fn)
    if ok then
        passed = passed + 1
        print('ok p01_breakthrough ' .. passed .. ' - ' .. name)
    else
        failed = failed + 1
        print('not ok p01_breakthrough - ' .. name .. ': ' .. tostring(err))
    end
end

local function makeControl(name, active)
    local c = {
        name = name or 'node',
        active = active ~= false,
        visible = false,
        x = 0, y = 0, sx = 1, sy = 1, w = 100, h = 100,
        localRotationZ = 0, text = '', imageId = nil, imageColor = nil,
        children = {},
    }
    function c:GetChild(key)
        return assert(self.children[key], self.name .. '/' .. key)
    end
    function c:SetActive(v) self.active = v end
    function c:SetVisible(v) self.visible = v end
    function c:SetAnchoredPosition(x, y) self.x, self.y = x, y end
    function c:SetLocalScale(x, y) self.sx, self.sy = x, y end
    function c:SetSizeDelta(w, h) self.w, self.h = w, h end
    function c:SetImage(_, id) self.imageId = id end
    function c:SetAsLastSibling() end
    return c
end

local function addChild(parent, child)
    parent.children[child.name] = child
    return child
end

local function makeFramedMiniCard(name)
    local card = makeControl(name, false)
    for _, part in ipairs({'shadow', 'border', 'plate', 'stripe', 'artWell', 'art', 'badge', 'name'}) do
        addChild(card, makeControl(part, true))
    end
    return card
end

local function makeRichStage()
    local stage = makeControl('battlePanel', true)
    for _, pile in ipairs({'drawIcon', 'drawBadgeRing', 'drawBadge', 'draw',
        'discardIcon', 'discardBadgeRing', 'discardBadge', 'discard', 'exhaustIcon', 'exhaust'}) do
        addChild(stage, makeControl(pile, true))
    end
    local fb = addChild(stage, makeControl('feedback', true))
    addChild(fb, makeFramedMiniCard('playedCard'))
    for i = 1, 10 do addChild(fb, makeFramedMiniCard('cardTrail' .. i)) end
    local ex = addChild(fb, makeControl('exhaustVfx', false))
    for k = 1, 2 do
        local b = addChild(ex, makeControl('burst' .. k, false))
        for _, part in ipairs({'scorchGlow', 'ash1', 'ash2', 'scorchDust', 'flameOuter', 'flameCore',
            'ember1', 'ember2', 'ember3', 'ember4'}) do
            addChild(b, makeControl(part, true))
        end
    end
    return stage
end

local function makePlatform(sounds, reduced)
    return {
        imageSource = 'static',
        reducedMotion = reduced == true,
        color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end,
        sound = function(cue) sounds[#sounds + 1] = cue end,
    }
end

local catalog = {
    cards = {
        strike = {type = 'attack', rarity = 'basic', cost = 1, name = '打击'},
        defend = {type = 'skill', rarity = 'basic', cost = 1, name = '防御'},
        impervious = {type = 'skill', rarity = 'rare', cost = 2, name = '壁垒'},
        dazed = {type = 'status', rarity = 'common', cost = -2, ethereal = true, name = '晕眩'},
        inflame = {type = 'power', rarity = 'uncommon', cost = 1, name = '燃烧'},
        zap = {type = 'skill', rarity = 'basic', cost = 1, color = 'blue', name = '电击'},
        curse_regret = {type = 'curse', rarity = 'curse', cost = -2, name = '悔恨'},
    },
}

local function frame(hand, draw, discard, exhaust)
    return {hand = hand or {}, draw = draw or {}, discard = discard or {}, exhaust = exhaust or {}, catalog = catalog}
end

test('framed mini-card paints class-aware body, type stripe, rarity border, and hides unplayable cost badge', function()
    local sounds = {}
    local platform = makePlatform(sounds)
    local card = makeFramedMiniCard('cardTrail1')
    assert(Flow.paintMiniCard(card, catalog.cards.zap, nil, platform) == true)
    assert(card.children.plate.imageColor.b > card.children.plate.imageColor.r, 'Ineffa blue card gets slate-navy body')
    assert(card.children.badge.visible == true, 'playable cost card shows mini cost badge')
    assert(Flow.paintMiniCard(card, catalog.cards.dazed, nil, platform) == true)
    assert(card.children.badge.visible == false, 'cost=-2 status hides cost badge')
    assert(Flow.paintMiniCard(card, catalog.cards.curse_regret, nil, platform) == true)
    assert(card.children.badge.visible == false, 'curse hides cost badge')
end)

test('4-stage exhaust burn distinguishes played vs direct hand exhaust, activates flame/embers/ash, fires pyro SFX, bumps exhaust pile, and cleans up', function()
    local stage = makeRichStage()
    local sounds = {}
    local flow = Flow.new(stage, makePlatform(sounds))
    local fb = stage:GetChild('feedback')
    local trail = fb:GetChild('cardTrail1')
    local exVfx = fb:GetChild('exhaustVfx')
    local burst1 = exVfx:GetChild('burst1')
    local B = Flow.burn
    assert(B.hold + B.burn + B.fly >= 0.58 and B.hold + B.burn + B.fly <= 0.70, 'total burn duration in 0.60-0.68s range')

    -- Played exhaust starts from playedCard contact point
    local imp = {uid = 10, cardId = 'impervious'}
    flow:playing(imp, {tx = -210, ty = 60, stop = 0})
    flow:sync(frame(), frame(nil, nil, nil, {imp}), 'exhaust', false, {uid = 10, cardId = 'impervious', origin = 'using'})
    assert(flow.waiting[1].exhaustOrigin == 'using' and flow.waiting[1].start[1] == -210 and flow.waiting[1].start[2] == 60)

    -- Stage 1: scorch flash & ignition + pyro SFX
    flow:update(0.06, catalog, {})
    assert(trail.active and trail.visible and exVfx.active and exVfx.visible and burst1.active and burst1.visible)
    assert(sounds[1] == 'card_exhaust_burn', 'pyro ignite SFX must fire at burn onset')
    assert(burst1:GetChild('flameOuter').visible and burst1:GetChild('flameCore').visible, 'layered flames visible')

    -- Stage 2: charring & roaring flames + scorch dust
    flow:update(B.hold + B.burn * 0.35 - 0.06, catalog, {})
    assert(trail:GetChild('name').text == '', 'title cleared during burn')
    assert(burst1:GetChild('scorchDust').visible, 'ash dissolve overlay visible during char')
    assert(burst1:GetChild('ember1').visible and burst1:GetChild('ember4').visible, 'all 4 embers active')

    -- Stage 3: charring dark core + rising ash puffs
    flow:update(B.burn * 0.45, catalog, {})
    assert(burst1:GetChild('ash1').visible and burst1:GetChild('ash2').visible, 'ash smoke puffs rising')
    assert(trail:GetChild('plate').imageColor.a < 200, 'card body chars and dissolves')

    -- Stage 4: ember streak arrives at exhaust icon + triggers exhaust pile bump
    flow:update(B.burn * 0.20 + B.fly + 0.01, catalog, {})
    assert(stage:GetChild('exhaustIcon').sx > 1.0, 'exhaust pile must bump on arrival')
    flow:update(0.02, catalog, {})
    assert(not trail.visible and not trail.active, 'trail deactivates after arrival')
    assert(not exVfx.visible and not exVfx.active and not burst1.active, 'exhaustVfx deactivates cleanly')
    -- Pile bump finishes cleanly to 1.0
    flow:update(0.25, catalog, {})
    assert(stage:GetChild('exhaustIcon').sx == 1, 'exhaust pile scale restores to 1.0')

    -- Direct hand exhaust (ethereal) starts from exact hand slot & fires ethereal SFX
    local d1 = {uid = 20, cardId = 'dazed'}
    local sx, sy = Viewport.handSlot(1, 0, 0)
    flow:sync(frame({d1}), frame(nil, nil, nil, {d1}), 'exhaust', false, {uid = 20, cardId = 'dazed', origin = 'hand'})
    assert(flow.waiting[1].exhaustOrigin == 'hand' and flow.waiting[1].ethereal == true)
    assert(math.abs(flow.waiting[1].start[1] - sx) < 1e-6 and math.abs(flow.waiting[1].start[2] - sy) < 1e-6)
    flow:update(0.02, catalog, {})
    assert(sounds[#sounds] == 'card_exhaust_ethereal', 'ethereal hand exhaust plays ethereal vanish SFX')
    flow:reset()
    assert(not exVfx.active and not burst1.active and not flow:busy())
end)

test('multi-card hand exhaust batch staggers cleanly, recycles 2-slot burst pool, and debounces audio', function()
    local stage = makeRichStage()
    local sounds = {}
    local flow = Flow.new(stage, makePlatform(sounds))
    local hand = {{uid = 1, cardId = 'strike'}, {uid = 2, cardId = 'defend'}, {uid = 3, cardId = 'strike'}}
    flow:sync(frame(hand), frame(nil, nil, nil, hand), 'exhaust')
    assert(flow.waiting[1].order == 0 and flow.waiting[2].order == 1 and flow.waiting[3].order == 2)
    flow:update(0.01, catalog, {})
    assert(flow.active[1].age > 0 and flow.active[2].age < 0 and flow.active[3].age < 0, 'cards 2 & 3 staggered')
    assert(#sounds == 1, 'debounced audio prevents 3 stacked voices')
    for _ = 1, 90 do flow:update(0.02, catalog, {}) end
    assert(not flow:busy() and not stage:GetChild('feedback'):GetChild('exhaustVfx').active)
end)

test('reducedMotion caps embers to 2, hides ash puffs, and softens pile bump', function()
    local stage = makeRichStage()
    local sounds = {}
    local flow = Flow.new(stage, makePlatform(sounds, true))
    local c = {uid = 31, cardId = 'impervious'}
    flow:sync(frame({c}), frame(nil, nil, nil, {c}), 'exhaust')
    flow:update(Flow.burn.hold + Flow.burn.burn * 0.5, catalog, {}, false, true)
    local burst1 = stage:GetChild('feedback'):GetChild('exhaustVfx'):GetChild('burst1')
    assert(burst1:GetChild('ember1').visible and burst1:GetChild('ember2').visible)
    assert(not burst1:GetChild('ember3').visible and not burst1:GetChild('ember4').visible, 'reducedMotion caps embers to 2')
    assert(not burst1:GetChild('ash1').visible and not burst1:GetChild('ash2').visible, 'reducedMotion hides ash puffs')
    flow:bumpPile('draw')
    flow:update(Flow.pileBump.duration * 0.35, catalog, {}, false, true)
    assert(stage:GetChild('drawIcon').sx <= 1.07, 'reducedMotion uses subtle 6% pile bump')
    flow:reset()
    assert(stage:GetChild('drawIcon').sx == 1, 'reset restores pile scale')
end)

test('reshuffle ribbon stagger, turn-end batch discard flutter, generated card, power, and retain flows', function()
    local stage = makeRichStage()
    local sounds = {}
    local flow = Flow.new(stage, makePlatform(sounds))
    -- Turn-end 3-card batch discard
    local hand = {{uid = 1, cardId = 'strike'}, {uid = 2, cardId = 'defend'}, {uid = 3, cardId = 'strike'}}
    flow:sync(frame(hand), frame(nil, nil, hand), 'enemy_turn')
    flow:update(0.02, catalog, {})
    assert(sounds[#sounds] == 'card_flutter', 'turn-end batch >= 2 emits card_flutter')
    for _ = 1, 60 do flow:update(0.02, catalog, {}) end
    assert(not flow:busy())

    -- Reshuffle 3-card ribbon
    flow:sync(frame(nil, nil, hand), frame(nil, hand), 'reshuffle')
    assert(flow.waiting[1].order == 0 and flow.waiting[2].order == 1 and flow.waiting[3].order == 2)
    flow:update(0.02, catalog, {})
    assert(sounds[#sounds] == 'card_shuffle', 'reshuffle emits card_shuffle once')
    assert(flow.active[2].age < 0 and flow.active[3].age < 0, 'reshuffle ribbon staggers cards 2..N')
    for _ = 1, 60 do flow:update(0.02, catalog, {}) end
    assert(not flow:busy())

    -- Generated card into discard
    local gen = {uid = 99, cardId = 'strike'}
    flow:sync(frame({hand[1]}), frame({hand[1]}, nil, {gen}), 'cards_created')
    assert(flow.waiting[1].generated == true and flow.waiting[1].to == 'discard')
    flow:update(0.02, catalog, {})
    assert(sounds[#sounds] == 'card_draw_tick', 'generated card emits tick SFX')
    for _ = 1, 40 do flow:update(0.02, catalog, {}) end
    assert(not flow:busy())

    -- Power rise & Retain glint
    local p = {uid = 50, cardId = 'inflame'}
    flow:playing(p, {tx = -260, ty = 80, stop = 0})
    flow:sync(frame(), frame(), nil, true)
    assert(flow.waiting[1].to == 'power')
    flow:update(0.20, catalog, {})
    assert(stage:GetChild('feedback'):GetChild('cardTrail1').y > 80, 'power card floats upward')
    flow:reset()

    local r = {uid = 51, cardId = 'defend'}
    flow:sync(frame({r}), frame({r}), 'enemy_turn')
    assert(flow.waiting[1].to == 'retain')
    flow:update(0.18, catalog, {})
    assert(stage:GetChild('feedback'):GetChild('cardTrail1').sx > 0.5, 'retain card pulses gently in place')
    flow:reset()
end)

test('neighbor spread pushes adjacent hand cards outward within safe area and returns on unhover', function()
    local layout = CardLayout.install({handWidthExtra = 0})
    local function dummyBox()
        local b = {localRotationZ = 0, children = {}}
        function b:GetChild(k) b.children[k] = b.children[k] or dummyBox(); return b.children[k] end
        function b:SetAnchoredPosition(x, y) b.x, b.y = x, y end
        function b:SetLocalScale(x, y) b.sx, b.sy = x, y end
        function b:SetSizeDelta(w, h) b.w, b.h = w, h end
        function b:SetVisible(v) b.visible = v end
        function b:SetAsLastSibling() end
        return b
    end
    assert(Viewport.handSpread(5, 2, 2, 140) == 0, 'focused card gets 0 spread')
    assert(Viewport.handSpread(5, 1, 2, 140) < 0 and Viewport.handSpread(5, 3, 2, 140) > 0, 'neighbors part symmetrically')
    assert(math.abs(Viewport.handSpread(10, 4, 5, 74)) > math.abs(Viewport.handSpread(10, 2, 5, 74)), 'closer neighbor spreads further')
    local pRest = layout.placeCard(dummyBox(), 5, 1, false, true, nil, nil)
    local pSpread = layout.placeCard(dummyBox(), 5, 1, false, true, nil, 2)
    assert(pSpread[1] < pRest[1] - 15, 'left neighbor shifts outward on focus')

    -- Real BattleUI hover spread + spring-back + draw stagger integration
    local host, ui, panel, event = H.setup({'strike', 'defend', 'bash', 'cleave', 'defend'}, {'jaw_worm'})
    host:update(10)
    local c2, c3, c4 = panel:GetChild('card2'), panel:GetChild('card3'), panel:GetChild('card4')
    local rest2, rest4 = c2.x, c4.x
    event('card3', 'enter', 7)
    host:update(0.35)
    assert(c2.x < rest2 - 12 and c4.x > rest4 + 12, 'live hover spreads neighbors left and right')
    assert(c3.localScaleX > 1.1, 'hovered card pops up')
    event('card3', 'exit', 7)
    host:update(0.50)
    assert(math.abs(c2.x - rest2) < 1 and math.abs(c4.x - rest4) < 1, 'neighbors spring smoothly back on unhover')
    host:disable()
end)

test('tangent-aligned aim arrow rotates dots along Bézier curve without error', function()
    local origProfile = Theme.presentationProfile
    local origOfficial = Theme.officialAssets
    Theme.presentationProfile = 'official-assets-first'
    Theme.officialAssets = Theme.officialAssets or {battleAim = {idle = Theme.color.goldBright, locked = Theme.color.danger, lockScale = 1.2, headSize = 42}}
    local layer = makeControl('dragLayer', true)
    local n = Theme.layout.cardDrag.aimDots
    for i = 1, n - 1 do addChild(layer, makeControl('aim' .. i, true)) end
    local head = addChild(layer, makeControl('aim' .. n, true))
    addChild(head, makeControl('tip', true))
    addChild(head, makeControl('stem', true))
    AimArrow.render(layer, true, 0, -240, 320, 60, {id = 'e1'}, function(c, col) c.imageColor = col end, 0.25, 0.1)
    assert(layer:GetChild('aim5').localRotationZ ~= 0, 'curved Bézier dots align to curve tangent')
    assert(layer:GetChild('aim1').visible and head.visible)
    Theme.presentationProfile, Theme.officialAssets = origProfile, origOfficial
end)

test('real combat exhaust-triggered chain draw + rapid play preserves authoritative RNG and rules deterministically', function()
    local function runMode(fast, reduced)
        local host, ui, panel, _, tap, drain = H.setup({'burning_pact', 'strike', 'defend', 'impervious', 'strike', 'defend'}, {'jaw_worm'})
        ui.fastMode = fast
        ui.feedback:setFastMode(fast)
        ui.feedback.reducedMotion = reduced
        host:update(10)
        local battle = host.run.combat
        battle.energy = 6
        -- Play Burning Pact (exhausts card from hand + draws 2)
        tap('card1', 7); tap('playArea', 7)
        -- If choice modal opens, pick slot 1
        if battle.choice then
            assert(require('abyss_combat').choose(battle, 1))
            host:refresh()
        end
        -- Step partway (non-blocking), then drain
        for _ = 1, 10 do host:update(0.02) end
        drain()
        local snapshot = {
            hp = battle.player.hp,
            block = battle.player.block,
            energy = battle.energy,
            hand = #battle.hand,
            exhaust = #battle.exhaust,
            rng = battle.rng and battle.rng.state or 0,
            events = #battle.events,
        }
        host:disable()
        return snapshot
    end
    local normal = runMode(false, false)
    local fast = runMode(true, false)
    local reduced = runMode(false, true)
    for k, v in pairs(normal) do
        assert(fast[k] == v, 'fastMode diverged on ' .. k .. ': ' .. tostring(fast[k]) .. ' vs ' .. tostring(v))
        assert(reduced[k] == v, 'reducedMotion diverged on ' .. k .. ': ' .. tostring(reduced[k]) .. ' vs ' .. tostring(v))
    end
end)

assert(failed == 0, failed .. ' p01 breakthrough tests failed')
print('P01_CARD_FLOW_BREAKTHROUGH_PASS ' .. passed)

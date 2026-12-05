-- Read-only card destinations, driven by committed UID membership snapshots.
-- Ten reusable native mini-cards match the hand limit; overflow waits in Lua.
-- Exhaust burn uses a 2-slot dormant burst pool under feedback/exhaustVfx.
local Theme = require('abyss_theme')
local Viewport = require('abyss_viewport')
local M = {}

-- Exhaust burn timing (seconds / px); total = 0.64s (0.32s fast).
M.burn = {lift = 34, scale = 1.14, hold = 0.12, burn = 0.34, fly = 0.18, stagger = 0.05}
M.discard = {stagger = 0.05, spin = -120, scale = 0.06, arcLift = 46}
M.reshuffle = {stagger = 0.035, spin = 160, arcLift = 64}
M.power = {duration = 0.42, lift = 46}
M.retain = {duration = 0.36, lift = 18}
M.generated = {hold = 0.12, fly = 0.32}
M.pileBump = {duration = 0.18, amp = 0.24, ampReduced = 0.06}

local L, C, T = Theme.layout, Theme.color, Theme.motion
local piles = {'hand', 'draw', 'discard', 'exhaust'}

-- File-scope color tables (zero per-frame table allocation).
local BODY_ATTACK = {r = 88, g = 54, b = 45, a = 255}
local BODY_SKILL = {r = 54, g = 69, b = 82, a = 255}
local BODY_POWER = {r = 86, g = 69, b = 38, a = 255}
local BODY_INEFFA = {r = 43, g = 65, b = 87, a = 255}
local BODY_NEUTRAL = {r = 62, g = 64, b = 70, a = 255}
local BODY_CURSE = {r = 42, g = 24, b = 54, a = 255}
local BODY_STATUS = {r = 64, g = 62, b = 68, a = 255}
local WELL_LUMINE = {r = 43, g = 34, b = 29, a = 255}
local WELL_INEFFA = {r = 26, g = 42, b = 60, a = 255}
local WELL_NEUTRAL = {r = 38, g = 40, b = 46, a = 255}
local BADGE_LUMINE = {r = 244, g = 188, b = 84, a = 255}
local BADGE_INEFFA = {r = 72, g = 196, b = 228, a = 255}
local BADGE_NEUTRAL = {r = 152, g = 156, b = 166, a = 255}
local BORDER_COMMON = {r = 198, g = 188, b = 176, a = 255}
local BORDER_UNCOMMON = {r = 108, g = 200, b = 245, a = 255}
local BORDER_RARE = {r = 236, g = 206, b = 126, a = 255}
local SHADOW_DARK = {r = 8, g = 10, b = 15, a = 255}

local BURN_FLASH = {r = 255, g = 246, b = 196, a = 255}
local BURN_AMBER = {r = 255, g = 182, b = 78, a = 255}
local BURN_FIRE = {r = 255, g = 86, b = 28, a = 255}
local BURN_CRIMSON = {r = 222, g = 42, b = 18, a = 255}
local BURN_CHAR = {r = 56, g = 24, b = 16, a = 255}
local BURN_SOOT = {r = 26, g = 20, b = 24, a = 255}
local BURN_ASH = {r = 94, g = 77, b = 82, a = 255}
local BURN_EMBER = {r = 255, g = 245, b = 184, a = 255}
local ETHEREAL_CORE = {r = 238, g = 220, b = 255, a = 255}
local ETHEREAL_RIM = {r = 192, g = 116, b = 255, a = 255}

local EMBER_VX = {-66, -24, 26, 68}
local EMBER_VY = {96, 136, 152, 112}
local EMBER_X0 = {-32, -12, 14, 34}
local FLAME_OUTER_CFG = {y0 = 10, dy = 26, sc0 = 0.62, scGrow = 0.62, scMid = 0.22, fadeAt = 0.54, fadeSpan = 0.40, flickFreq = 52, flickAmp = 0.12, rotFreq = 28, rotAmp = 5, sx = 0.90, sy = 1.18}
local FLAME_CORE_CFG = {y0 = 4, dy = 22, sc0 = 0.52, scGrow = 0.56, scMid = 0.18, fadeAt = 0.46, fadeSpan = 0.44, flickFreq = 61, flickAmp = 0.14, rotFreq = 33, rotAmp = -6, sx = 0.88, sy = 1.12}
local PILE_PARTS = {
    draw = {'drawIcon', 'drawBadgeRing', 'drawBadge', 'draw'},
    discard = {'discardIcon', 'discardBadgeRing', 'discardBadge', 'discard'},
    exhaust = {'exhaustIcon', 'exhaust'},
}

local function clamp(x) return x < 0 and 0 or x > 1 and 1 or x end
local function easeOut(x) x = clamp(x); return 1 - (1 - x) * (1 - x) end
local function easeIn(x) x = clamp(x); return x * x end
local function smoothstep(x) x = clamp(x); return x * x * (3 - 2 * x) end
local function bezier(a, c, b, t)
    local u = 1 - t
    return u * u * a + 2 * u * t * c + t * t * b
end

local function setActive(control, active)
    if control and control.alive ~= false and type(control.SetActive) == 'function' and control.active ~= active then
        control:SetActive(active)
    end
end

local function makeColor(platform, c, alpha)
    return platform.color(c.r, c.g, c.b, math.floor((c.a or 255) * clamp(alpha or 1)))
end

local function mixColor(platform, a, b, t, alpha)
    t = clamp(t)
    local r = math.floor(a.r + (b.r - a.r) * t)
    local g = math.floor(a.g + (b.g - a.g) * t)
    local bl = math.floor(a.b + (b.b - a.b) * t)
    return platform.color(r, g, bl, math.floor(255 * clamp(alpha or 1)))
end

local function childLookup()
    local cache = setmetatable({}, {__mode = 'k'})
    return function(parent, name)
        if not parent or parent.alive == false then return nil end
        local row = cache[parent]
        if not row then row = {}; cache[parent] = row end
        local hit = row[name]
        if hit ~= nil then return hit ~= false and hit or nil end
        local ok, found = pcall(parent.GetChild, parent, name)
        row[name] = (ok and found) and found or false
        return ok and found or nil
    end
end

local function surfacePalette(def)
    if def.type == 'curse' then return BODY_CURSE, WELL_NEUTRAL, BADGE_NEUTRAL end
    if def.type == 'status' then return BODY_STATUS, WELL_NEUTRAL, BADGE_NEUTRAL end
    if def.color == 'blue' or def.character == 'ineffa' then return BODY_INEFFA, WELL_INEFFA, BADGE_INEFFA end
    if def.color == 'colorless' then return BODY_NEUTRAL, WELL_NEUTRAL, BADGE_NEUTRAL end
    local body = def.type == 'attack' and BODY_ATTACK or def.type == 'power' and BODY_POWER or BODY_SKILL
    return body, WELL_LUMINE, BADGE_LUMINE
end

local function rarityBorder(rarity)
    if rarity == 'rare' then return BORDER_RARE end
    if rarity == 'uncommon' then return BORDER_UNCOMMON end
    return BORDER_COMMON
end

local function paintFrameParts(card, def, platform, maybe)
    local body, well, badgeCol = surfacePalette(def)
    card:GetChild('plate').imageColor = makeColor(platform, body, 1)
    local stripe = maybe(card, 'stripe')
    stripe:SetVisible(true)
    stripe.imageColor = makeColor(platform, C.cardType[def.type] or C.panelRaised, 1)
    local border = maybe(card, 'border')
    if border then border:SetVisible(true); border.imageColor = makeColor(platform, rarityBorder(def.rarity), 1) end
    local shadow = maybe(card, 'shadow')
    if shadow then shadow:SetVisible(true); shadow.imageColor = makeColor(platform, SHADOW_DARK, 0.52) end
    local artWell = maybe(card, 'artWell')
    if artWell then artWell:SetVisible(true); artWell.imageColor = makeColor(platform, well, 1) end
    local badge = maybe(card, 'badge')
    if badge then
        local showCost = def.cost ~= -2
        badge:SetVisible(showCost)
        if showCost then badge.imageColor = makeColor(platform, badgeCol, 1) end
    end
end

function M.paintMiniCard(card, definition, display, platform, maybe)
    maybe = maybe or childLookup()
    local stripe = maybe(card, 'stripe')
    local art = card:GetChild('art')
    art:SetImage(platform.imageSource, Theme.icon.cardArt[definition.type] or Theme.icon.cardArt.status)
    art.imageColor = makeColor(platform, C.goldBright, 1)
    art:SetAnchoredPosition(0, stripe and 22 or Theme.space.xl)
    card:GetChild('name').text = display and display.name or definition.name
    if not stripe then
        card:GetChild('plate').imageColor = makeColor(platform, C.cardType[definition.type] or C.panelRaised, 1)
        return false
    end
    paintFrameParts(card, definition, platform, maybe)
    return true
end

function M.fadeMiniCard(card, platform, alpha, maybe)
    maybe = maybe or childLookup()
    local a = clamp(alpha)
    for _, key in ipairs({'plate', 'border', 'stripe', 'artWell', 'art', 'badge', 'shadow'}) do
        local part = maybe(card, key)
        if part and part.visible ~= false and part.imageColor then
            local c = part.imageColor
            local scale = key == 'shadow' and 0.52 or 1
            part.imageColor = platform.color(c.r, c.g, c.b, math.floor(255 * scale * a))
        end
    end
end

local function locations(frame)
    local found = {}
    for _, pile in ipairs(piles) do
        for index, card in ipairs(frame[pile] or {}) do
            found[card.uid] = {pile = pile, index = index, card = card, count = #frame[pile]}
        end
    end
    return found
end

local function hasCards(frame)
    if not frame then return false end
    for _, pile in ipairs(piles) do
        if frame[pile] and #frame[pile] > 0 then return true end
    end
    return false
end

local function setMiniPartsAlpha(card, maybe, platform, alpha, hideExtra)
    local show = not hideExtra and alpha > 0.02
    for _, key in ipairs({'stripe', 'badge', 'shadow'}) do
        local part = maybe(card, key)
        if part then
            part:SetVisible(show)
            if show and part.imageColor then
                local c = part.imageColor
                local mult = key == 'shadow' and 0.52 or 1
                part.imageColor = platform.color(c.r, c.g, c.b, math.floor(255 * alpha * mult))
            end
        end
    end
    local well = maybe(card, 'artWell')
    if well then
        well:SetVisible(show)
        if show then well.imageColor = makeColor(platform, BURN_SOOT, alpha) end
    end
end

local function paintAshPuffs(burst, maybe, platform, b, reduced)
    local show = not reduced and b > 0.16 and b < 1.0
    local t = show and clamp((b - 0.16) / 0.84) or 0
    local alpha = show and math.sin(t * math.pi) * 0.68 or 0
    for i = 1, 2 do
        local ash = maybe(burst, 'ash' .. i)
        if ash then
            ash:SetVisible(alpha > 0.02)
            if alpha > 0.02 then
                local dir = i == 1 and -1 or 1
                local sc = 0.72 + 0.85 * easeOut(t)
                ash:SetAnchoredPosition(dir * (22 + 34 * t), 14 + 68 * t)
                ash:SetLocalScale(sc, sc, 1)
                ash.imageColor = makeColor(platform, BURN_ASH, alpha)
            end
        end
    end
end

local function paintEmbers(burst, maybe, platform, a, b, reduced, ethereal)
    local maxEmbers = reduced and 2 or 4
    local coreCol = ethereal and ETHEREAL_CORE or BURN_EMBER
    local tailCol = ethereal and ETHEREAL_RIM or BURN_FIRE
    for i = 1, 4 do
        local em = maybe(burst, 'ember' .. i)
        if em then
            local show = i <= maxEmbers and b > 0.06 and b < 1.0
            em:SetVisible(show)
            if show then
                local t = clamp((b - 0.06) / 0.94)
                local flutter = reduced and 0 or math.sin(a * 19 + i * 2.1) * 11
                local tw = reduced and 0.92 or (0.72 + 0.28 * math.sin(a * 42 + i * 1.7))
                local sc = (0.95 + 0.40 * math.sin(t * math.pi) - 0.35 * t) * (0.88 + 0.12 * tw)
                em:SetAnchoredPosition(EMBER_X0[i] + EMBER_VX[i] * t + flutter, 10 + EMBER_VY[i] * t)
                em:SetLocalScale(sc, sc, 1)
                em.imageColor = mixColor(platform, coreCol, tailCol, t * 0.85, (1 - t * t) * tw)
            end
        end
    end
end

local function paintScorchGlow(burst, maybe, platform, eth, a, b, f)
    local glow = maybe(burst, 'scorchGlow')
    if not glow then return end
    local ga = f > 0 and (0.78 - 0.62 * f) or (b <= 0 and (0.35 + 0.60 * easeOut(a / M.burn.hold)) or (1 - b * b) * 0.95)
    local gsc = f > 0 and (0.68 - 0.42 * f) or (b <= 0 and (0.75 + 0.72 * easeOut(a / M.burn.hold)) or (1.47 - 0.62 * b))
    glow:SetVisible(ga > 0.02)
    glow:SetAnchoredPosition(0, f > 0 and 0 or 8)
    glow:SetLocalScale(gsc, gsc, 1)
    glow.imageColor = mixColor(platform, eth and ETHEREAL_RIM or BURN_AMBER, eth and ETHEREAL_RIM or BURN_FIRE, clamp(b), ga)
end

local function paintFlameTongue(node, platform, colA, colB, a, b, vis, reduced, cfg)
    if not node then return end
    node:SetVisible(vis)
    if not vis then return end
    local grow = b <= 0 and easeOut(a / M.burn.hold) or 1
    local fade = b > cfg.fadeAt and (1 - clamp((b - cfg.fadeAt) / cfg.fadeSpan)) or 1
    local flick = reduced and 1 or ((1 - cfg.flickAmp) + cfg.flickAmp * math.sin(a * cfg.flickFreq))
    local sc = (cfg.sc0 + cfg.scGrow * grow + cfg.scMid * math.sin(clamp(b) * math.pi)) * (0.74 + 0.26 * fade)
    node:SetAnchoredPosition(0, cfg.y0 + cfg.dy * clamp(b))
    node:SetLocalScale(sc * cfg.sx, sc * cfg.sy, 1)
    node.localRotationZ = reduced and 0 or math.sin(a * cfg.rotFreq) * cfg.rotAmp
    node.imageColor = mixColor(platform, colA, colB, clamp(b), fade * flick)
end

local function paintBurnBurst(burst, maybe, platform, entry, a, b, f, x, y, reduced)
    if not burst then return end
    setActive(burst, true)
    burst:SetVisible(true)
    burst:SetAnchoredPosition(x, y)
    local eth = entry.ethereal == true
    local hotCore = eth and ETHEREAL_CORE or BURN_FLASH
    local hotMid = eth and ETHEREAL_RIM or BURN_FIRE
    paintScorchGlow(burst, maybe, platform, eth, a, b, f)
    local flameVis = f <= 0 and b < 0.92
    paintFlameTongue(maybe(burst, 'flameOuter'), platform, hotMid, BURN_CRIMSON, a, b, flameVis, reduced, FLAME_OUTER_CFG)
    paintFlameTongue(maybe(burst, 'flameCore'), platform, hotCore, BURN_AMBER, a, b, flameVis, reduced, FLAME_CORE_CFG)
    local dust = maybe(burst, 'scorchDust')
    if dust then
        local da = (f <= 0 and b > 0.05 and b < 0.88) and math.sin(clamp((b - 0.05) / 0.83) * math.pi) * 0.72 or 0
        dust:SetVisible(da > 0.02)
        if da > 0.02 then
            local dsc = 0.82 + 0.22 * b
            dust:SetAnchoredPosition(0, 4 + 10 * b)
            dust:SetLocalScale(dsc, dsc, 1)
            dust.imageColor = mixColor(platform, hotCore, BURN_FIRE, b, da)
        end
    end
    local particleB = f > 0 and 1 or b
    paintAshPuffs(burst, maybe, platform, particleB, reduced)
    paintEmbers(burst, maybe, platform, a, particleB, reduced, eth)
end

local function paintCardChar(card, maybe, platform, entry, a, h, b, reduced)
    local plate = card:GetChild('plate')
    local border = maybe(card, 'border')
    if b <= 0 then
        plate.imageColor = mixColor(platform, BURN_AMBER, BURN_FLASH, h * 0.5, 1)
        if border then border.imageColor = mixColor(platform, BURN_FLASH, BURN_AMBER, h, 1) end
        return
    end
    local plateAlpha = 1 - b * b
    plate.imageColor = b < 0.45
        and mixColor(platform, BURN_FIRE, BURN_CHAR, b / 0.45, plateAlpha)
        or mixColor(platform, BURN_CHAR, BURN_SOOT, (b - 0.45) / 0.55, plateAlpha)
    if border then border.imageColor = mixColor(platform, BURN_FLASH, BURN_CRIMSON, clamp(b * 1.4), plateAlpha) end
    setMiniPartsAlpha(card, maybe, platform, 1 - clamp(b * 2.4), b >= 0.42)
    local art = card:GetChild('art')
    if not entry.ember then
        entry.ember = true
        art:SetImage(platform.imageSource, Theme.image.sparkle)
        card:GetChild('name').text = ''
    end
    local tw = reduced and 0.9 or (0.72 + 0.28 * math.sin(a * 44))
    art.imageColor = mixColor(platform, entry.ethereal and ETHEREAL_CORE or BURN_EMBER, BURN_FIRE, b, (1 - b * 0.65) * tw)
    art:SetAnchoredPosition(reduced and 0 or math.sin(a * 23) * 5, 20 + b * 24)
end

function M.new(stage, platform, pileLayout)
    pileLayout = pileLayout or Viewport.pileLayout(stage)
    local self = {active = {}, waiting = {}, inPlay = {}, moving = {}, pileBumps = {}}
    local extra, clock, burstCursor = nil, 0, 0
    local lastSfx = {}
    local overlay = stage:GetChild('feedback')
    local maybe = childLookup()

    local function box(slot) return overlay:GetChild('cardTrail' .. slot) end
    local function exhaustLayer() return maybe(overlay, 'exhaustVfx') end
    local function burstNode(slot)
        local layer = exhaustLayer()
        return layer and maybe(layer, 'burst' .. slot) or nil
    end

    local function playSound(cue, minGap)
        if not platform.sound or not Theme.sound[cue] then return end
        local prev = lastSfx[cue]
        if prev and clock - prev < (minGap or 0.08) then return end
        lastSfx[cue] = clock
        pcall(platform.sound, cue)
    end

    local function endpoint(pile, hand)
        if hand then return Viewport.handSlot(hand.count, hand.index - 1, extra) end
        return pileLayout.point(pile, extra)
    end
    local function handSlot(place)
        if place.pile == 'hand' or place.pile == 'retain' then return place end
    end
    local function point(place)
        local x, y = endpoint(place.pile, handSlot(place))
        return x and {x, y} or L.player.position
    end
    local function retarget(entry)
        local sx = endpoint(entry.from, entry.startHand)
        local tx = endpoint(entry.to, entry.finishHand)
        if sx then entry.start[1] = sx end
        if tx then entry.finish[1] = tx end
    end
    local function syncViewport()
        local width = pileLayout.extraWidth()
        if extra == width then return end
        extra = width
        for _, entry in pairs(self.active) do retarget(entry) end
        for _, entry in ipairs(self.waiting) do retarget(entry) end
    end

    local function setPileScale(pile, s)
        for _, name in ipairs(PILE_PARTS[pile] or {}) do
            local c = maybe(stage, name)
            if c and c.alive ~= false then c:SetLocalScale(s, s, 1) end
        end
    end

    function self.bumpPile(_owner, pile)
        if not PILE_PARTS[pile] then return end
        local existing = self.pileBumps[pile]
        self.pileBumps[pile] = {age = existing and math.min(existing.age, M.pileBump.duration * 0.25) or 0, fresh = true}
    end

    local function updatePileBumps(dt, reduced)
        if next(self.pileBumps) == nil then return end
        local dur = M.pileBump.duration
        local amp = reduced and M.pileBump.ampReduced or M.pileBump.amp
        for pile, bump in pairs(self.pileBumps) do
            local stepDt = bump.fresh and math.min(dt, 0.04) or dt
            bump.fresh = nil
            bump.age = bump.age + stepDt
            if bump.age >= dur then
                setPileScale(pile, 1)
                self.pileBumps[pile] = nil
            else
                local p = bump.age / dur
                local k = p < 0.35 and easeOut(p / 0.35) or (1 - easeOut((p - 0.35) / 0.65))
                setPileScale(pile, 1 + amp * k)
            end
        end
    end

    local function syncExhaustLayer()
        local layer = exhaustLayer()
        if not layer then return end
        local anyBurst = false
        for _, entry in pairs(self.active) do
            if entry.burstSlot then anyBurst = true; break end
        end
        setActive(layer, anyBurst)
        layer:SetVisible(anyBurst)
    end

    local function releaseBurst(entry)
        if not entry or not entry.burstSlot then return end
        local node = burstNode(entry.burstSlot)
        if node then node:SetVisible(false); setActive(node, false) end
        entry.burstSlot = nil
        syncExhaustLayer()
    end

    local function claimBurst(entry)
        local layer = exhaustLayer()
        if not layer then return nil end
        burstCursor = (burstCursor % 2) + 1
        for _, other in pairs(self.active) do
            if other ~= entry and other.burstSlot == burstCursor then other.burstSlot = nil end
        end
        entry.burstSlot = burstCursor
        setActive(layer, true)
        layer:SetVisible(true)
        return burstNode(burstCursor)
    end

    function self.reset()
        for slot = 1, 10 do
            local card = box(slot)
            card:SetVisible(false)
            setActive(card, false)
        end
        for k = 1, 2 do
            local node = burstNode(k)
            if node then node:SetVisible(false); setActive(node, false) end
        end
        local layer = exhaustLayer()
        if layer then layer:SetVisible(false); setActive(layer, false) end
        for pile in pairs(PILE_PARTS) do setPileScale(pile, 1) end
        self.active, self.waiting, self.inPlay, self.moving, self.pileBumps = {}, {}, {}, {}, {}
        lastSfx = {}
    end

    function self.playing(_owner, d, flight)
        self.inPlay[d.uid] = {
            card = {uid = d.uid, cardId = d.cardId},
            pile = 'play',
            position = {flight.tx or 0, (flight.ty or 0) - (flight.stop or 0)},
        }
    end

    local function enqueue(card, from, to, label, opts)
        opts = opts or {}
        local start = from.position or point(from)
        local finish = point(to)
        self.waiting[#self.waiting + 1] = {
            uid = card.uid, cardId = card.cardId, from = from.pile, to = to.pile,
            start = {start[1], start[2]}, finish = {finish[1], finish[2]},
            age = 0, label = label, order = opts.order or 0,
            batchSize = opts.batchSize or 1, kind = opts.kind,
            exhaustOrigin = opts.exhaustOrigin, ethereal = opts.ethereal,
            generated = opts.generated,
            startHand = handSlot(from), finishHand = handSlot(to),
        }
    end

    local function settleInPlay(after)
        for uid, entry in pairs(self.inPlay) do
            local using = after.cardInUse and after.cardInUse.uid == uid
            if not using then
                local definition = after.catalog.cards[entry.card.cardId]
                if definition.type == 'power' then
                    enqueue(entry.card, entry, {pile = 'power'}, '能力生效')
                end
                self.inPlay[uid] = nil
            end
        end
    end

    local function enqueueMove(card, prior, dest, after, kind, detailUid, detailOrigin, counts, batchList)
        local def = after.catalog and after.catalog.cards[card.cardId]
        local isReshuffle = prior.pile == 'discard' and dest.pile == 'draw'
        local exOrigin = (card.uid == detailUid and detailOrigin) or (prior.pile == 'play' and 'using' or prior.pile)
        local isHandEx = dest.pile == 'exhaust' and exOrigin == 'hand'
        local ord = 0
        if dest.pile == 'discard' then ord = counts.discard; counts.discard = ord + 1
        elseif isReshuffle then ord = counts.reshuffle; counts.reshuffle = ord + 1
        elseif isHandEx then ord = counts.exhaust; counts.exhaust = ord + 1 end
        enqueue(card, prior, dest, kind == 'reshuffle' and '洗牌' or nil, {
            order = ord, kind = kind, exhaustOrigin = exOrigin,
            ethereal = def and def.ethereal == true and isHandEx or false,
        })
        if dest.pile == 'discard' then batchList[#batchList + 1] = self.waiting[#self.waiting] end
    end

    function self.sync(_owner, before, after, kind, complete, detail)
        syncViewport()
        local old, new = locations(before), locations(after)
        local priorHasCards = hasCards(before)
        local detailOrigin = type(detail) == 'table' and detail.origin or nil
        local detailUid = type(detail) == 'table' and detail.uid or nil
        local counts, batchList = {discard = 0, reshuffle = 0, exhaust = 0}, {}
        for _, pile in ipairs(piles) do
            for index, card in ipairs(after[pile] or {}) do
                local prior = old[card.uid] or self.inPlay[card.uid]
                if prior and prior.pile ~= pile then
                    if pile ~= 'hand' then
                        enqueueMove(card, prior, new[card.uid], after, kind, detailUid, detailOrigin, counts, batchList)
                    end
                    self.inPlay[card.uid] = nil
                elseif not prior and (pile == 'draw' or pile == 'discard') and (kind == 'cards_created' or priorHasCards) then
                    enqueue(card, {pile = 'generated', position = {L.player.position[1] + 64, L.player.position[2] + 36}},
                        new[card.uid], '生成', {kind = kind, generated = true})
                elseif kind == 'enemy_turn' and pile == 'hand' and prior then
                    enqueue(card, prior, {pile = 'retain', index = index, count = #after.hand}, '保留', {kind = kind})
                end
            end
        end
        for _, item in ipairs(batchList) do item.batchSize = counts.discard end
        if complete then settleInPlay(after) end
    end

    local BURN = M.burn
    local function burnCharStage(card, entry, burst, a, reduced)
        local h = clamp(a / BURN.hold)
        local e = easeOut(h)
        local b = math.max(0, (a - BURN.hold) / BURN.burn)
        local jitter = (b > 0 and not reduced) and math.sin(a * 74) * 2.4 * (1 - b) or 0
        local px = entry.start[1] + jitter
        local py = entry.start[2] + BURN.lift * e + b * 14
        card:SetAnchoredPosition(px, py)
        local sc = 0.5 * (1 + (BURN.scale - 1) * e) * (1 - 0.42 * easeIn(b))
        card:SetLocalScale(sc, sc, 1)
        card.localRotationZ = (b > 0 and not reduced) and math.sin(a * 48) * 3.5 * (1 - b) or 0
        paintCardChar(card, maybe, platform, entry, a, h, b, reduced)
        paintBurnBurst(burst, maybe, platform, entry, a, b, 0, px, py, reduced)
    end

    local function burnStreakStage(card, entry, burst, a, reduced)
        local f = clamp((a - BURN.hold - BURN.burn) / BURN.fly)
        local q = smoothstep(f)
        local sx, sy = entry.start[1], entry.start[2] + BURN.lift + 14
        local cx, cy = (sx + entry.finish[1]) * 0.5, math.max(sy, entry.finish[2]) + 48
        local px, py = bezier(sx, cx, entry.finish[1], q), bezier(sy, cy, entry.finish[2], q)
        card:SetAnchoredPosition(px, py)
        card.localRotationZ = 0
        card:GetChild('plate').imageColor = makeColor(platform, BURN_SOOT, 0)
        local border = maybe(card, 'border')
        if border then border:SetVisible(false) end
        setMiniPartsAlpha(card, maybe, platform, 0, true)
        local art = card:GetChild('art')
        art:SetAnchoredPosition(0, 0)
        art.imageColor = mixColor(platform, entry.ethereal and ETHEREAL_CORE or BURN_EMBER, BURN_FIRE, q * 0.8, 1 - q * 0.35)
        local sc = 0.42 * (1 - q) + 0.20 * q
        card:SetLocalScale(sc, sc, 1)
        paintBurnBurst(burst, maybe, platform, entry, a, 1, f, px, py, reduced)
        if a >= BURN.hold + BURN.burn + BURN.fly then
            releaseBurst(entry)
            self:bumpPile('exhaust')
            return true
        end
        return false
    end

    local function burn(card, entry, reduced)
        if entry.age < 0 then return false end
        if not entry.burnStarted then
            entry.burnStarted = true
            setActive(card, true)
            card:SetVisible(true)
            claimBurst(entry)
            playSound(entry.ethereal and 'card_exhaust_ethereal' or 'card_exhaust_burn', 0.08)
        end
        local burst = entry.burstSlot and burstNode(entry.burstSlot) or nil
        if entry.age < BURN.hold + BURN.burn then
            burnCharStage(card, entry, burst, entry.age, reduced)
            return false
        end
        return burnStreakStage(card, entry, burst, entry.age, reduced)
    end

    local function discardAnim(card, entry, dt)
        if entry.age < 0 then return false end
        if not entry.launched then
            entry.launched = true
            entry.sfxPending = true
            setActive(card, true)
            card:SetVisible(true)
        end
        if entry.sfxPending and dt > 0 then
            entry.sfxPending = nil
            if entry.kind == 'enemy_turn' and (entry.batchSize or 1) >= 2 and entry.order == 0 then
                playSound('card_flutter', 0.12)
            elseif entry.kind ~= 'enemy_turn' and entry.from == 'hand' then
                playSound('card_discard', 0.08)
            end
        end
        local p = clamp(entry.age / T.slow)
        local q = smoothstep(p)
        local sx, sy, tx, ty = entry.start[1], entry.start[2], entry.finish[1], entry.finish[2]
        local cx, cy = (sx + tx) * 0.5 + 32, math.max(sy, ty) + M.discard.arcLift
        card:SetAnchoredPosition(bezier(sx, cx, tx, q), bezier(sy, cy, ty, q))
        local scale = 0.5 + (M.discard.scale - 0.5) * p * p
        card:SetLocalScale(scale, scale, 1)
        card.localRotationZ = M.discard.spin * q
        if p >= 1 then self:bumpPile('discard'); return true end
        return false
    end

    local function reshuffleAnim(card, entry)
        if entry.age < 0 then return false end
        if not entry.launched then
            entry.launched = true
            setActive(card, true)
            card:SetVisible(true)
            if entry.order == 0 then playSound('card_shuffle', 0.15) end
        end
        local p = clamp(entry.age / T.slow)
        local q = smoothstep(p)
        local sx, sy, tx, ty = entry.start[1], entry.start[2], entry.finish[1], entry.finish[2]
        local cx, cy = (sx + tx) * 0.5, math.max(sy, ty) + M.reshuffle.arcLift
        card:SetAnchoredPosition(bezier(sx, cx, tx, q), bezier(sy, cy, ty, q))
        local scale = 0.38 + (0.16 - 0.38) * q
        card:SetLocalScale(scale, scale, 1)
        card.localRotationZ = M.reshuffle.spin * q
        if p >= 1 then self:bumpPile('draw'); return true end
        return false
    end

    local function powerAnim(card, entry)
        local p = clamp(entry.age / M.power.duration)
        local e = easeOut(p)
        card:SetAnchoredPosition(entry.start[1], entry.start[2] + M.power.lift * e)
        local sc = p < 0.35 and (0.5 + 0.16 * easeOut(p / 0.35)) or (0.66 - 0.44 * easeIn((p - 0.35) / 0.65))
        card:SetLocalScale(sc, sc, 1)
        card.localRotationZ = 0
        local border = maybe(card, 'border')
        if border then border.imageColor = makeColor(platform, BURN_FLASH, 1 - p * p) end
        M.fadeMiniCard(card, platform, 1 - p * p, maybe)
        return p >= 1
    end

    local function retainAnim(card, entry)
        local p = clamp(entry.age / M.retain.duration)
        local wave = math.sin(p * math.pi)
        card:SetAnchoredPosition(entry.start[1], entry.start[2] + M.retain.lift * wave)
        local sc = 0.5 + 0.06 * wave
        card:SetLocalScale(sc, sc, 1)
        card.localRotationZ = 0
        local border = maybe(card, 'border')
        if border then border.imageColor = makeColor(platform, BURN_FLASH, wave) end
        M.fadeMiniCard(card, platform, wave, maybe)
        return p >= 1
    end

    local function generatedAnim(card, entry)
        local hold, fly = M.generated.hold, M.generated.fly
        if not entry.launched then
            entry.launched = true
            playSound('card_draw_tick', 0.06)
        end
        if entry.age < hold then
            local h = easeOut(entry.age / hold)
            local sc = 0.24 + 0.30 * h
            card:SetAnchoredPosition(entry.start[1], entry.start[2] + 14 * h)
            card:SetLocalScale(sc, sc, 1)
            local border = maybe(card, 'border')
            if border then border.imageColor = makeColor(platform, BURN_FLASH, 1) end
            return false
        end
        local p = clamp((entry.age - hold) / fly)
        local q = smoothstep(p)
        local sx, sy = entry.start[1], entry.start[2] + 14
        local tx, ty = entry.finish[1], entry.finish[2]
        card:SetAnchoredPosition(bezier(sx, (sx + tx) * 0.5, tx, q), bezier(sy, math.max(sy, ty) + 48, ty, q))
        local sc = 0.54 + (0.16 - 0.54) * q
        card:SetLocalScale(sc, sc, 1)
        card.localRotationZ = (tx >= sx and -1 or 1) * 90 * q
        if p >= 1 then self:bumpPile(entry.to); return true end
        return false
    end

    local function show(slot, entry, catalog, presentation)
        local card = box(slot)
        local definition = catalog.cards[entry.cardId]
        local display = presentation[entry.cardId]
        M.paintMiniCard(card, definition, display, platform, maybe)
        local labels = {discard = '弃牌堆', exhaust = '消耗', draw = '抽牌堆'}
        local title = display and display.name or definition.name
        card:GetChild('name').text = (entry.label or labels[entry.to] or '') .. ' · ' .. title
        card:SetAnchoredPosition(entry.start[1], entry.start[2])
        card:SetLocalScale(0.5, 0.5, 1)
        card.localRotationZ = 0
        if entry.to == 'discard' then
            card:GetChild('name').text = ''
            entry.age = -M.discard.stagger * (entry.order or 0)
        elseif entry.from == 'discard' and entry.to == 'draw' then
            card:GetChild('name').text = ''
            entry.age = -M.reshuffle.stagger * (entry.order or 0)
        elseif entry.to == 'exhaust' and entry.exhaustOrigin == 'hand' then
            entry.age = -M.burn.stagger * (entry.order or 0)
        end
        local visible = entry.age >= 0
        setActive(card, visible)
        card:SetVisible(visible)
    end

    local function takeNext()
        for index, entry in ipairs(self.waiting) do
            if not self.moving[entry.uid] then
                self.moving[entry.uid] = true
                return table.remove(self.waiting, index)
            end
        end
    end

    local function animate(card, entry, dt, reduced)
        if entry.to == 'exhaust' then return burn(card, entry, reduced) end
        if entry.generated then return generatedAnim(card, entry) end
        if entry.to == 'discard' then return discardAnim(card, entry, dt) end
        if entry.from == 'discard' and entry.to == 'draw' then return reshuffleAnim(card, entry) end
        if entry.to == 'power' then return powerAnim(card, entry) end
        if entry.to == 'retain' then return retainAnim(card, entry) end
        local p = clamp(entry.age / T.slow)
        local q = smoothstep(p)
        card:SetAnchoredPosition(entry.start[1] + (entry.finish[1] - entry.start[1]) * q,
            entry.start[2] + (entry.finish[2] - entry.start[2]) * q + math.sin(p * math.pi) * Theme.space.xxl)
        local scale = 0.5 - (0.5 - 0.12 / 0.75) * q
        card:SetLocalScale(scale, scale, 1)
        return p >= 1
    end

    function self.update(_owner, dt, catalog, presentation, fast, reduced)
        clock = clock + (dt or 0)
        local isReduced = reduced == true or platform.reducedMotion == true
        if next(self.active) ~= nil or #self.waiting > 0 then
            syncViewport()
            for slot = 1, 10 do
                local entry = self.active[slot]
                if not entry and #self.waiting > 0 then
                    entry = takeNext()
                    self.active[slot] = entry
                    if entry then show(slot, entry, catalog, presentation) end
                end
                if entry then
                    entry.age = entry.age + dt * (fast and 2 or 1)
                    local card = box(slot)
                    local done = animate(card, entry, dt, isReduced)
                    if entry.arrived and dt > 0 then
                        releaseBurst(entry)
                        card:SetVisible(false)
                        setActive(card, false)
                        self.active[slot] = nil
                        self.moving[entry.uid] = nil
                    elseif done then
                        entry.arrived = true
                    end
                end
            end
        end
        updatePileBumps(dt or 0, isReduced)
    end

    function self.busy() return next(self.active) ~= nil or #self.waiting > 0 end
    function self.hasMotion() return self:busy() or next(self.pileBumps) ~= nil end
    return self
end
return M

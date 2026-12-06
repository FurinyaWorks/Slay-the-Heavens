-- Actor domain model (player & enemies), status definitions, exact STS1 damage/block pipeline,
-- and turn/round status tick rules. Zero UI or platform dependencies.

local Rng = require("domain.rng")

local Actor = {}

local floor = math.floor
local min = math.min
local max = math.max

-- Built-in STS1 status catalog (matches data/statuses.json + Defect & core combat powers).
Actor.STATUS_DEFS = {
    -- Core stat modifiers (signed, [-999, 999])
    strength = { id = "strength", kind = "buff", stack = "intensity", decay = "none", signed = true },
    dexterity = { id = "dexterity", kind = "buff", stack = "intensity", decay = "none", signed = true },
    focus = { id = "focus", kind = "buff", stack = "intensity", decay = "none", signed = true },

    -- Core debuffs (Artifact-eligible)
    vulnerable = { id = "vulnerable", kind = "debuff", stack = "duration", decay = "round_end_minus_1", debuff = true },
    weak = { id = "weak", kind = "debuff", stack = "duration", decay = "round_end_minus_1", debuff = true },
    frail = { id = "frail", kind = "debuff", stack = "duration", decay = "round_end_minus_1", debuff = true },
    poison = { id = "poison", kind = "debuff", stack = "intensity", decay = "turn_start_trigger_then_minus_1", debuff = true },
    entangled = { id = "entangled", kind = "debuff", stack = "intensity", decay = "none", debuff = true },
    no_block = { id = "no_block", kind = "debuff", stack = "duration", decay = "round_end_minus_1", debuff = true },
    no_draw = { id = "no_draw", kind = "debuff", stack = "none", decay = "turn_end_clear", debuff = true },
    bias = { id = "bias", kind = "debuff", stack = "intensity", decay = "none", debuff = true },
-- @FEATURE_START:ineffaCharacter
    lock_on = { id = "lock_on", kind = "debuff", stack = "duration", decay = "round_end_minus_1", debuff = true },
-- @FEATURE_END:ineffaCharacter
    hex = { id = "hex", kind = "debuff", stack = "intensity", decay = "none", debuff = true },
    confusion = { id = "confusion", kind = "debuff", stack = "none", decay = "none", debuff = true },
    constricted = { id = "constricted", kind = "debuff", stack = "intensity", decay = "none", debuff = true },
    slow = { id = "slow", kind = "debuff", stack = "intensity", decay = "none", debuff = true },
    draw_reduction = { id = "draw_reduction", kind = "debuff", stack = "duration", decay = "round_end_minus_1", debuff = true },
    energy_down = { id = "energy_down", kind = "debuff", stack = "intensity", decay = "none", debuff = true },
    shackled = { id = "shackled", kind = "debuff", stack = "intensity", decay = "none", debuff = true },

    -- Universal defensive & utility buffs
    artifact = { id = "artifact", kind = "buff", stack = "intensity", decay = "none" },
    thorns = { id = "thorns", kind = "buff", stack = "intensity", decay = "none" },
    regen = { id = "regen", kind = "buff", stack = "intensity", decay = "turn_end_trigger_then_minus_1" },
    metallicize = { id = "metallicize", kind = "buff", stack = "intensity", decay = "none" },
    plated_armor = { id = "plated_armor", kind = "buff", stack = "intensity", decay = "none" },
    barricade = { id = "barricade", kind = "buff", stack = "none", decay = "none" },
    blur = { id = "blur", kind = "buff", stack = "duration", decay = "none" },
    buffer = { id = "buffer", kind = "buff", stack = "intensity", decay = "none" },
    intangible = { id = "intangible", kind = "buff", stack = "duration", decay = "round_end_minus_1" },
    next_turn_block = { id = "next_turn_block", kind = "buff", stack = "intensity", decay = "none" },
    vigor = { id = "vigor", kind = "buff", stack = "intensity", decay = "none" },
    pen_nib = { id = "pen_nib", kind = "buff", stack = "intensity", decay = "none" },
    double_damage = { id = "double_damage", kind = "buff", stack = "duration", decay = "turn_end_minus_1" },
    duplication = { id = "duplication", kind = "buff", stack = "intensity", decay = "turn_end_clear" },
    ritual = { id = "ritual", kind = "buff", stack = "intensity", decay = "none" },

    -- Enemy powers
    enrage = { id = "enrage", kind = "buff", stack = "intensity", decay = "none" },
    angry = { id = "angry", kind = "buff", stack = "intensity", decay = "none" },
    curl_up = { id = "curl_up", kind = "buff", stack = "intensity", decay = "none" },
    spore_cloud = { id = "spore_cloud", kind = "buff", stack = "intensity", decay = "none" },
    split = { id = "split", kind = "buff", stack = "none", decay = "none" },
    mode_shift = { id = "mode_shift", kind = "buff", stack = "intensity", decay = "none" },
    sharp_hide = { id = "sharp_hide", kind = "buff", stack = "intensity", decay = "none" },
    thievery = { id = "thievery", kind = "buff", stack = "intensity", decay = "none" },
    flight = { id = "flight", kind = "buff", stack = "intensity", decay = "none" },
    malleable = { id = "malleable", kind = "buff", stack = "intensity", decay = "none" },
    regenerate_monster = { id = "regenerate_monster", kind = "buff", stack = "intensity", decay = "none" },
    painful_stabs = { id = "painful_stabs", kind = "buff", stack = "none", decay = "none" },
    shifting = { id = "shifting", kind = "buff", stack = "none", decay = "none" },
    fading = { id = "fading", kind = "buff", stack = "duration", decay = "none" },
    explosive = { id = "explosive", kind = "buff", stack = "duration", decay = "none" },
    reactive = { id = "reactive", kind = "buff", stack = "none", decay = "none" },
    curiosity = { id = "curiosity", kind = "buff", stack = "intensity", decay = "none" },
    unawakened = { id = "unawakened", kind = "buff", stack = "none", decay = "none" },
    life_link = { id = "life_link", kind = "buff", stack = "none", decay = "none" },
    time_warp = { id = "time_warp", kind = "buff", stack = "intensity", decay = "none" },
    stasis = { id = "stasis", kind = "buff", stack = "none", decay = "none" },
    minion = { id = "minion", kind = "buff", stack = "none", decay = "none" },

    -- Geo Traveler (Ironclad) powers
    dark_embrace = { id = "dark_embrace", kind = "buff", stack = "intensity", decay = "none" },
    feel_no_pain = { id = "feel_no_pain", kind = "buff", stack = "intensity", decay = "none" },
    corruption = { id = "corruption", kind = "buff", stack = "none", decay = "none" },
    evolve = { id = "evolve", kind = "buff", stack = "intensity", decay = "none" },
    fire_breathing = { id = "fire_breathing", kind = "buff", stack = "intensity", decay = "none" },
    flame_barrier = { id = "flame_barrier", kind = "buff", stack = "intensity", decay = "none" },
    rage = { id = "rage", kind = "buff", stack = "intensity", decay = "turn_end_clear" },
    combust = { id = "combust", kind = "buff", stack = "intensity", decay = "none" },
    rupture = { id = "rupture", kind = "buff", stack = "intensity", decay = "none" },
    demon_form = { id = "demon_form", kind = "buff", stack = "intensity", decay = "none" },
    berserk = { id = "berserk", kind = "buff", stack = "intensity", decay = "none" },
    brutality = { id = "brutality", kind = "buff", stack = "intensity", decay = "none" },
    double_tap = { id = "double_tap", kind = "buff", stack = "intensity", decay = "turn_end_clear" },
    juggernaut = { id = "juggernaut", kind = "buff", stack = "intensity", decay = "none" },

-- @FEATURE_START:ineffaCharacter
    -- Ineffa (Defect) powers
    electrodynamics = { id = "electrodynamics", kind = "buff", stack = "none", decay = "none" },
    static_discharge = { id = "static_discharge", kind = "buff", stack = "intensity", decay = "none" },
    loop = { id = "loop", kind = "buff", stack = "intensity", decay = "none" },
    storm = { id = "storm", kind = "buff", stack = "intensity", decay = "none" },
    heatsinks = { id = "heatsinks", kind = "buff", stack = "intensity", decay = "none" },
    creative_ai = { id = "creative_ai", kind = "buff", stack = "intensity", decay = "none" },
    echo_form = { id = "echo_form", kind = "buff", stack = "intensity", decay = "none" },
    hello_world = { id = "hello_world", kind = "buff", stack = "intensity", decay = "none" },
    machine_learning = { id = "machine_learning", kind = "buff", stack = "intensity", decay = "none" },
    amplify = { id = "amplify", kind = "buff", stack = "intensity", decay = "turn_end_clear" },
    equilibrium = { id = "equilibrium", kind = "buff", stack = "duration", decay = "turn_end_minus_1" },
    repair = { id = "repair", kind = "buff", stack = "intensity", decay = "none" },
    energized_blue = { id = "energized_blue", kind = "buff", stack = "intensity", decay = "none" },
    rebound = { id = "rebound", kind = "buff", stack = "duration", decay = "turn_end_clear" },
-- @FEATURE_END:ineffaCharacter
    magnetism = { id = "magnetism", kind = "buff", stack = "intensity", decay = "none" },
    mayhem = { id = "mayhem", kind = "buff", stack = "intensity", decay = "none" },
    panache = { id = "panache", kind = "buff", stack = "intensity", decay = "none" },
    colorless_bomb = { id = "colorless_bomb", kind = "buff", stack = "duration", decay = "none" },
    sadistic_nature = { id = "sadistic_nature", kind = "buff", stack = "intensity", decay = "none" },
}

local function copyTable(v)
    if type(v) ~= "table" then
        return v
    end
    local out = {}
    for k, val in pairs(v) do
        out[k] = copyTable(val)
    end
    return out
end

function Actor.new(opts)
    opts = opts or {}
    local maxHp = opts.maxHp or opts.hp or 1
    local hp = opts.hp ~= nil and opts.hp or maxHp
    local actor = {
        id = opts.id or (opts.isPlayer and "player" or "enemy"),
        name = opts.name or opts.id or "Actor",
        isPlayer = opts.isPlayer == true,
        definitionId = opts.definitionId,
        tier = opts.tier,
        hp = hp,
        maxHp = maxHp,
        block = opts.block or 0,
        gold = opts.gold or 0,
        statuses = {},
        powerOrder = {},
        temporaryStrength = 0,
        temporaryDexterity = 0,
        temporaryPowerOrder = nil,
        noDraw = false,
        halfDead = false,
        isDying = false,
        escaped = false,
        isEscaping = false,
        minion = opts.minion == true,
        intents = opts.intents and copyTable(opts.intents) or nil,
        intentIndex = opts.intentIndex or 1,
        ai = opts.ai and copyTable(opts.ai) or nil,
    }
    if opts.statuses then
        for k, v in pairs(opts.statuses) do
            actor.statuses[k] = v
            if v ~= 0 then
                actor.powerOrder[#actor.powerOrder + 1] = k
            end
        end
    end
    return actor
end

function Actor.isActive(a)
    return a ~= nil and a.hp > 0 and not a.escaped and not a.halfDead and not a.isDying and not a.isEscaping
end

function Actor.isPresent(a)
    return a ~= nil and not a.escaped and (a.hp > 0 or a.halfDead)
end

function Actor.getStatus(a, id)
    if not a or not a.statuses then
        return 0
    end
    return a.statuses[id] or 0
end

function Actor.hasStatus(a, id)
    return Actor.getStatus(a, id) ~= 0
end

function Actor.statusDef(id)
    local def = Actor.STATUS_DEFS[id]
    if def then
        return def
    end
    -- Defensive fallback for any custom/data-defined status
    return { id = id, kind = "buff", stack = "intensity", decay = "none" }
end

function Actor.isArtifactEligible(id, amount)
    local def = Actor.STATUS_DEFS[id]
    if def and def.debuff then
        return true
    end
    if def and def.signed and amount <= 0 then
        return true
    end
    if id == "lose_strength" or id == "lose_dexterity" then
        return true
    end
    return false
end

local function emitFeedback(ctx, kind, detail)
    if ctx and ctx.emit then
        ctx:emit(kind, detail)
    end
end

local function emitBus(ctx, eventName, payload)
    if ctx and ctx.bus then
        return ctx.bus:emit(eventName, payload)
    end
    return payload
end

local function hasRelic(ctx, relicId)
    if not ctx then
        return false
    end
    if ctx.hasRelic then
        return ctx:hasRelic(relicId)
    end
    for _, r in ipairs(ctx.relics or {}) do
        local id = type(r) == "table" and r.id or r
        if id == relicId then
            return true
        end
    end
    return false
end

local function updatePowerOrder(actor, id, newValue)
    local order = actor.powerOrder
    if not order then
        order = {}
        actor.powerOrder = order
    end
    local idx = nil
    for i = 1, #order do
        if order[i] == id then
            idx = i
            break
        end
    end
    if newValue == 0 and id ~= "slow" then
        if idx then
            table.remove(order, idx)
        end
    else
        if not idx then
            order[#order + 1] = id
        end
    end
end

-- Consume 1 Artifact stack if present and eligible. Returns true if blocked.
function Actor.consumeArtifact(ctx, actor, blockedId)
    if not Actor.isActive(actor) then
        return false
    end
    local art = actor.statuses.artifact or 0
    if art <= 0 then
        return false
    end
    actor.statuses.artifact = art - 1
    updatePowerOrder(actor, "artifact", actor.statuses.artifact)
    emitFeedback(ctx, "artifact_blocked", { target = actor.id, blocked = blockedId, remaining = actor.statuses.artifact })
    return true
end

-- Apply a status/power to actor with exact STS1 Artifact, clamping, and JustApplied semantics.
function Actor.applyStatus(ctx, target, id, amount, source, sourceIsMonster)
    if not Actor.isActive(target) then
        return false
    end
    local def = Actor.statusDef(id)
    assert(type(amount) == "number" and amount == floor(amount), "status amount must be integer: " .. tostring(id))

    -- Ginger / Turnip relic checks via event_bus
    local blockPayload = emitBus(ctx, "before_apply_status", {
        target = target,
        source = source,
        status = id,
        amount = amount,
        blocked = false,
    })
    if blockPayload and blockPayload.blocked then
        return false
    end

    -- Artifact check (before stacking)
    if Actor.isArtifactEligible(id, amount) and (target.statuses.artifact or 0) > 0 then
        Actor.consumeArtifact(ctx, target, id)
        return false
    end

    -- Special no_draw flag mirror
    if id == "no_draw" then
        if target.noDraw then
            return false
        end
        target.noDraw = true
    end

    local before = target.statuses[id] or 0
    local value = before + 0.0 + amount
    if def.signed then
        value = max(-999, min(999, value))
    elseif id == "plated_armor" and before > 0 then
        value = min(999, value)
    end
    if def.stack == "none" then
        value = value > 0 and 1 or 0
    elseif not def.signed then
        value = max(0, value)
    end

    target.statuses[id] = value
    updatePowerOrder(target, id, value)

    -- Round-end debuff JustApplied suppression (matches abyss_actor.lua)
    if before <= 0 and value > 0 and def.decay == "round_end_minus_1" then
        local fromMonster = sourceIsMonster
        if fromMonster == nil then
            fromMonster = source ~= nil and ctx ~= nil and source ~= ctx.player
        end
        if fromMonster and (id ~= "vulnerable" or (ctx and ctx.phase == "enemy") or sourceIsMonster == true) then
            target[id .. "JustApplied"] = true
        end
    elseif value == 0 and def.decay == "round_end_minus_1" then
        target[id .. "JustApplied"] = nil
    end

    emitFeedback(ctx, "status", {
        source = source and source.id or nil,
        target = target.id,
        status = id,
        amount = value - before,
        total = value,
    })
    emitBus(ctx, "after_apply_status", {
        target = target,
        source = source,
        status = id,
        amount = amount,
        delta = value - before,
        total = value,
    })

    -- Sadistic Nature: when player applies a debuff to an enemy, deal sadistic fixed damage.
    if ctx and source == ctx.player and target ~= ctx.player and id ~= "shackled"
        and value ~= before and Actor.isArtifactEligible(id, amount) then
        local sadistic = Actor.getStatus(ctx.player, "sadistic_nature")
        if sadistic > 0 then
            Actor.dealDamage(ctx, ctx.player, target, sadistic, true, { feedbackSource = "sadistic_nature" })
        end
    end

    return true
end

-- Reduce a status by `amount` (positive integer), removing if <= 0.
function Actor.reduceStatus(ctx, actor, id, amount)
    if not actor or not actor.statuses then
        return 0
    end
    local before = actor.statuses[id] or 0
    if before == 0 then
        return 0
    end
    local after = max(0, before - amount)
    actor.statuses[id] = after
    updatePowerOrder(actor, id, after)
    if after == 0 then
        actor[id .. "JustApplied"] = nil
        if id == "no_draw" then
            actor.noDraw = false
        end
    end
    emitFeedback(ctx, "status", {
        source = actor.id,
        target = actor.id,
        status = id,
        amount = after - before,
        total = after,
    })
    return after
end

function Actor.removeStatus(ctx, actor, id)
    if not actor or not actor.statuses then
        return
    end
    local before = actor.statuses[id] or 0
    if before == 0 and not actor.noDraw then
        return
    end
    actor.statuses[id] = 0
    actor[id .. "JustApplied"] = nil
    if id == "no_draw" then
        actor.noDraw = false
    end
    updatePowerOrder(actor, id, 0)
    emitFeedback(ctx, "status", {
        source = actor.id,
        target = actor.id,
        status = id,
        amount = -before,
        total = 0,
    })
end

local TEMP_FIELDS = { strength = "temporaryStrength", dexterity = "temporaryDexterity" }

local function addTemporaryStat(ctx, actor, stat, amount)
    if not Actor.isActive(actor) or amount <= 0 then
        return false
    end
    Actor.applyStatus(ctx, actor, stat, amount, actor)
    if not Actor.consumeArtifact(ctx, actor, "lose_" .. stat) then
        local field = TEMP_FIELDS[stat]
        actor[field] = (actor[field] or 0) + amount
        actor.temporaryPowerOrder = actor.temporaryPowerOrder or {}
        local seen = false
        for _, existing in ipairs(actor.temporaryPowerOrder) do
            if existing == stat then
                seen = true
                break
            end
        end
        if not seen then
            actor.temporaryPowerOrder[#actor.temporaryPowerOrder + 1] = stat
        end
    end
    return true
end

function Actor.addTemporaryStrength(ctx, actor, amount)
    return addTemporaryStat(ctx, actor, "strength", amount)
end

function Actor.addTemporaryDexterity(ctx, actor, amount)
    return addTemporaryStat(ctx, actor, "dexterity", amount)
end

-- Vulnerable multiplier percentage (150 default, 125 Odd Mushroom on player, 175 Paper Phrog/Frog on enemy).
function Actor.vulnerablePercent(ctx, target)
    local base = (ctx and ctx.rules and ctx.rules.vulnerablePercent) or 150
    if ctx and target == ctx.player and hasRelic(ctx, "odd_mushroom") then
        return 125
    end
    if ctx and target ~= ctx.player and (hasRelic(ctx, "paper_phrog") or hasRelic(ctx, "paper_frog")) then
        return 175
    end
    return base
end

-- Weak multiplier percentage (75 default).
function Actor.weakPercent(ctx, source)
    local base = (ctx and ctx.rules and ctx.rules.weakPercent) or 75
    return base
end

-- Exact STS1 attack damage calculation pipeline.
-- opts: { strengthMultiplier = 1, isStrike = false }
function Actor.calcAttackDamage(ctx, source, target, base, fixed, opts)
    local amount = base + 0.0
    if not fixed and opts and opts.isStrike and ctx and source == ctx.player and hasRelic(ctx, "strike_dummy") then
        amount = amount + 3.0
    end
    local slow = not fixed and target and target.statuses.slow ~= nil
    if slow then
        amount = Rng.float32(amount)
    end
    if not fixed then
        local strMult = (opts and opts.strengthMultiplier) or 1
        local str = source and Actor.getStatus(source, "strength") or 0
        amount = amount + str * strMult
        if slow then
            amount = Rng.float32(amount)
        end
        local vigor = source and Actor.getStatus(source, "vigor") or 0
        amount = amount + vigor
        if slow then
            amount = Rng.float32(amount)
        end
        if source and Actor.getStatus(source, "double_damage") > 0 then
            amount = amount * 2.0
        end
        if source and Actor.getStatus(source, "pen_nib") > 0 then
            amount = amount * 2.0
        end
        if source and Actor.getStatus(source, "weak") > 0 then
            amount = amount * Actor.weakPercent(ctx, source) / 100.0
        end
        if slow then
            amount = Rng.float32(amount)
        end
        if target and Actor.getStatus(target, "vulnerable") > 0 then
            amount = amount * Actor.vulnerablePercent(ctx, target) / 100.0
        end
        if slow then
            local slowStacks = target.statuses.slow or 0
            amount = Rng.float32(amount * Rng.float32(1.0 + 0.1 * slowStacks))
        end
        if target and Actor.getStatus(target, "flight") > 0 then
            amount = amount * 0.5
        end
    end
    if target and Actor.getStatus(target, "intangible") > 0 then
        amount = min(amount, 1.0)
    end
    return max(0, floor(amount))
end

-- Exact STS1 block calculation pipeline.
function Actor.calcBlock(ctx, actor, base, fixed)
    if not fixed and Actor.getStatus(actor, "no_block") > 0 then
        return 0
    end
    local amount = base + 0.0
    if not fixed then
        amount = amount + Actor.getStatus(actor, "dexterity")
        if Actor.getStatus(actor, "frail") > 0 then
            local frailPct = (ctx and ctx.rules and ctx.rules.frailPercent) or 75
            amount = amount * frailPct / 100.0
        end
    end
    return max(0, floor(amount))
end

-- Gain block (capped at 999), emit block event, trigger Juggernaut on player.
function Actor.gainBlock(ctx, actor, base, fixed)
    if not Actor.isActive(actor) then
        return 0
    end
    local before = actor.block
    local gained = Actor.calcBlock(ctx, actor, base, fixed)
    actor.block = min(999, actor.block + gained)
    local actual = actor.block - before
    emitFeedback(ctx, "block", { source = actor.id, target = actor.id, amount = actual, total = actor.block })
    emitBus(ctx, "after_gain_block", { actor = actor, amount = actual, gained = gained })
    if ctx and actor == ctx.player and gained > 0 then
        local jug = Actor.getStatus(actor, "juggernaut")
        if jug > 0 and ctx.enqueueBottom then
            ctx:enqueueBottom({ op = "damageRandom", value = jug, fixed = true, source = actor, feedbackSource = "juggernaut" })
        end
    end
    return actual
end

local function battleEnded(ctx)
    if not ctx then
        return false
    end
    if ctx.phase == "victory" or ctx.phase == "defeat" or ctx.phase == "escaped" then
        return true
    end
    if ctx.player and not Actor.isActive(ctx.player) then
        return true
    end
    if ctx.enemies then
        for _, enemy in ipairs(ctx.enemies) do
            if Actor.isPresent(enemy) then
                return false
            end
        end
        return true
    end
    return false
end

-- Direct HP loss (ignores block; respects Intangible, Buffer, Tungsten Rod, Fairy/Lizard Tail hooks).
function Actor.loseHp(ctx, target, amount, source, reason)
    if not Actor.isActive(target) or amount <= 0 then
        return 0
    end
    if Actor.getStatus(target, "intangible") > 0 then
        amount = min(amount, 1)
    end
    if amount > 0 and Actor.getStatus(target, "buffer") > 0 then
        Actor.reduceStatus(ctx, target, "buffer", 1)
        emitFeedback(ctx, "buffer_blocked", { target = target.id, prevented = amount })
        return 0
    end
    local mod = emitBus(ctx, "modify_hp_loss", {
        target = target,
        source = source,
        amount = amount,
        reason = reason or "hp_loss",
        isAttack = false,
    })
    if mod and mod.amount ~= nil then
        amount = max(0, mod.amount)
    end
    local before = target.hp
    local lost = min(target.hp, amount)
    target.hp = target.hp - lost
    emitFeedback(ctx, reason == "poison" and "status_damage" or "hp_loss", {
        source = source and source.id or nil,
        target = target.id,
        amount = lost,
        reason = reason or "hp_loss",
    })
    if lost > 0 then
        if ctx and target == ctx.player then
            ctx.damagedThisCombat = (ctx.damagedThisCombat or 0) + 1
            if reason == "card" then
                local rupture = Actor.getStatus(target, "rupture")
                if rupture > 0 then
                    Actor.applyStatus(ctx, target, "strength", rupture, target)
                end
            end
        end
        emitBus(ctx, "hp_lost", {
            target = target,
            source = source,
            amount = lost,
            before = before,
            reason = reason or "hp_loss",
            isAttack = false,
        })
    end
    -- Fatal revival hook (Fairy in a Bottle / Lizard Tail)
    if before > 0 and target.hp <= 0 then
        local fatal = emitBus(ctx, "on_fatal_damage", { target = target, source = source, revived = false })
        if not (fatal and fatal.revived) then
            emitBus(ctx, "actor_died", { actor = target, source = source, before = before })
        end
    end
    return lost
end

-- Full STS1 attack/thorns damage pipeline:
-- 1. Compute attack damage (unless precomputed)
-- 2. Cap by Intangible, absorb Block
-- 3. Apply The Boot (player non-fixed attack, 1..4 unblocked -> 5)
-- 4. Apply Buffer (blocks unblocked HP loss > 0)
-- 5. Apply Torii / Tungsten Rod via bus `modify_hp_loss`
-- 6. Deduct HP, Plated Armor -1 on unblocked non-fixed attack
-- 7. Trigger Curl Up, Angry, Thorns, Flame Barrier, Static Discharge, Spore Cloud, AI hpLost, death
function Actor.dealDamage(ctx, source, target, base, fixed, opts)
    opts = opts or {}
    if not Actor.isActive(target) then
        return 0, 0
    end
    if source ~= nil and not opts.allowDeadSource and not Actor.isActive(source) then
        return 0, 0
    end

    local amount
    if opts.precomputed ~= nil then
        amount = opts.precomputed
    else
        amount = Actor.calcAttackDamage(ctx, source, target, base, fixed, opts)
    end
    if Actor.getStatus(target, "intangible") > 0 then
        amount = min(amount, 1)
    end

    local beforeBlock = target.block
    local absorbed = min(target.block, amount)
    target.block = target.block - absorbed
    local unblocked = amount - absorbed
    local brokeBlock = beforeBlock > 0 and target.block == 0

    -- The Boot: player non-fixed attack dealing 1..4 unblocked damage becomes 5.
    if ctx and source == ctx.player and not fixed and unblocked > 0 and unblocked < 5
        and (hasRelic(ctx, "boot") or hasRelic(ctx, "the_boot")) then
        unblocked = 5
    end

    -- Buffer blocks next unblocked HP loss > 0.
    if unblocked > 0 and Actor.getStatus(target, "buffer") > 0 then
        Actor.reduceStatus(ctx, target, "buffer", 1)
        emitFeedback(ctx, "buffer_blocked", { target = target.id, prevented = unblocked })
        unblocked = 0
    end

    -- Relics (Torii, Tungsten Rod, etc.) modify unblocked HP loss.
    if unblocked > 0 then
        local mod = emitBus(ctx, "modify_hp_loss", {
            target = target,
            source = source,
            amount = unblocked,
            isAttack = not fixed,
            reason = opts.reason or (fixed and "thorns" or "attack"),
        })
        if mod and mod.amount ~= nil then
            unblocked = max(0, mod.amount)
        end
    end

    local before = target.hp
    local lost = min(target.hp, unblocked)
    target.hp = target.hp - lost

    emitFeedback(ctx, "damage", {
        source = source and source.id or nil,
        target = target.id,
        amount = lost,
        blocked = absorbed,
        fixed = fixed == true,
        reason = opts.reason or opts.feedbackSource,
        cardUid = opts.card and opts.card.uid,
        cardId = opts.card and (opts.card.cardId or opts.card.id),
        orbMode = opts.orbMode,
        orbGroup = opts.orbGroup,
        orbIndex = opts.orbIndex,
        hitAll = opts.hitAll,
    })

    if lost > 0 and ctx and target == ctx.player then
        ctx.damagedThisCombat = (ctx.damagedThisCombat or 0) + 1
    end

    -- Hand Drill hook: attack broke enemy's block.
    if brokeBlock and not fixed and ctx and source == ctx.player and target ~= ctx.player and target.hp > 0 then
        emitBus(ctx, "block_broken", { source = source, target = target })
    end

    -- Plated Armor loses 1 stack on unblocked non-fixed attack HP loss.
    if not fixed and lost > 0 and Actor.getStatus(target, "plated_armor") > 0 then
        Actor.reduceStatus(ctx, target, "plated_armor", 1)
    end

    -- Flight loses 1 stack on non-fixed attack damage.
    if not fixed and amount > 0 and Actor.getStatus(target, "flight") > 0 then
        Actor.reduceStatus(ctx, target, "flight", 1)
    end

    -- Malleable: gain malleable block and increment malleable when attacked (non-fixed).
    if not fixed and lost > 0 and Actor.getStatus(target, "malleable") > 0 then
        local m = Actor.getStatus(target, "malleable")
        Actor.gainBlock(ctx, target, m, true)
        Actor.applyStatus(ctx, target, "malleable", 1, target)
    end

    -- Shifting (Transient): losing HP reduces Strength for the turn.
    if lost > 0 and target.hp > 0 and not target.isPlayer and Actor.getStatus(target, "shifting") > 0 then
        Actor.applyStatus(ctx, target, "strength", -lost, source)
        target.shiftingGainBack = (target.shiftingGainBack or 0) + lost
    end

    -- Painful Stabs (Book of Stabbing): unblocked attack damage adds a Wound to player discard.
    if not fixed and lost > 0 and ctx and target == ctx.player and source and not source.isPlayer
        and Actor.getStatus(source, "painful_stabs") > 0 and ctx.createCard and ctx.discard then
        ctx.discard[#ctx.discard + 1] = ctx:createCard("wound")
        emitFeedback(ctx, "cards_created", { source = source.id, cardId = "wound", amount = 1, pile = "discard" })
    end

    -- Notify hp_lost & AI damage hooks (Slime split, Guardian Mode Shift, Lagavulin wake).
    emitBus(ctx, "after_damage", {
        source = source,
        target = target,
        amount = lost,
        blocked = absorbed,
        before = before,
        fixed = fixed == true,
        damageCall = true,
    })
    if lost > 0 then
        emitBus(ctx, "hp_lost", {
            target = target,
            source = source,
            amount = lost,
            before = before,
            isAttack = not fixed,
            reason = opts.reason or "attack",
        })
    end

    -- Curl Up: first nonlethal non-fixed unblocked hit on enemy queues bottom block + remove curl_up.
    local curl = Actor.getStatus(target, "curl_up")
    if source and not target.isPlayer and not fixed and lost > 0 and target.hp > 0
        and curl > 0 and not target.curlUpTriggered then
        target.curlUpTriggered = true
        if ctx and ctx.enqueueBottom then
            ctx:enqueueBottom({ op = "resolveCurlUp", target = target, value = curl })
        else
            Actor.gainBlock(ctx, target, curl, true)
            Actor.removeStatus(ctx, target, "curl_up")
        end
    end

    -- Angry: unblocked non-fixed hit grants Strength.
    local angry = (source and not fixed and lost > 0) and Actor.getStatus(target, "angry") or 0
    if angry > 0 and target.hp > 0 then
        Actor.applyStatus(ctx, target, "strength", angry, target)
    end

    -- Thorns / Flame Barrier / Static Discharge retaliation (non-fixed attacks only, no recursion).
    if not fixed and source and source ~= target and not opts.noRetaliate then
        local thorns = Actor.getStatus(target, "thorns")
        if thorns > 0 then
            Actor.dealDamage(ctx, target, source, thorns, true, { allowDeadSource = true, noRetaliate = true, reason = "thorns" })
        end
        local fb = Actor.getStatus(target, "flame_barrier")
        if fb > 0 then
            Actor.dealDamage(ctx, target, source, fb, true, { allowDeadSource = true, noRetaliate = true, reason = "flame_barrier" })
        end
        if ctx and target == ctx.player and lost > 0 then
            local sd = Actor.getStatus(target, "static_discharge")
            if sd > 0 and ctx.enqueueTop then
                for _ = 1, sd do
                    ctx:enqueueTop({ op = "channelOrb", orb = "lightning", value = 1, source = target })
                end
            end
        end
    end

    -- Fatal check (Fairy / Lizard Tail) & Death powers (Spore Cloud, stolen gold, etc.)
    if before > 0 and target.hp <= 0 then
        local fatal = emitBus(ctx, "on_fatal_damage", { target = target, source = source, revived = false })
        if not (fatal and fatal.revived) then
            -- Spore Cloud: apply Vulnerable to player if battle not ended.
            local spore = Actor.getStatus(target, "spore_cloud")
            if spore > 0 and ctx and target ~= ctx.player and not battleEnded(ctx) then
                Actor.applyStatus(ctx, ctx.player, "vulnerable", spore, nil, true)
            end
            -- Return Looter stolen gold on kill.
            if ctx and (target.stolenGold or 0) > 0 and not target.stolenGoldRewarded then
                ctx.stolenGoldReward = (ctx.stolenGoldReward or 0) + target.stolenGold
                target.stolenGoldRewarded = true
            end
            emitBus(ctx, "actor_died", { actor = target, source = source, before = before })
        end
    end

    return lost, absorbed
end

-- Heal actor, respecting Mark of the Bloom & Magic Flower hooks, clamped to maxHp.
function Actor.heal(ctx, target, amount, reason)
    if not target or target.hp <= 0 or amount <= 0 then
        return 0
    end
    if ctx and target == ctx.player and (hasRelic(ctx, "mark_of_the_bloom") or hasRelic(ctx, "mark_of_bloom")) then
        return 0
    end
    if ctx and target == ctx.player and hasRelic(ctx, "magic_flower") then
        amount = floor(amount * 1.5 + 0.5)
    end
    local mod = emitBus(ctx, "modify_heal", { target = target, amount = amount, reason = reason })
    if mod and mod.amount ~= nil then
        amount = max(0, floor(mod.amount))
    end
    local before = target.hp
    target.hp = min(target.maxHp, target.hp + amount)
    local healed = target.hp - before
    emitFeedback(ctx, "heal", { target = target.id, amount = healed, reason = reason })
    if healed > 0 then
        emitBus(ctx, "after_heal", { target = target, amount = healed, before = before, reason = reason })
    end
    return healed
end

-- Turn-start block reset: Barricade keeps all; Blur keeps all and decrements; Calipers loses at most 15.
function Actor.resetBlockAtTurnStart(ctx, actor)
    if not Actor.isActive(actor) then
        return
    end
    if Actor.getStatus(actor, "barricade") > 0 then
        return
    end
    if Actor.getStatus(actor, "blur") > 0 then
        Actor.reduceStatus(ctx, actor, "blur", 1)
        return
    end
    if actor.block > 0 then
        if ctx and actor == ctx.player and hasRelic(ctx, "calipers") then
            actor.block = max(0, actor.block - 15)
        else
            actor.block = 0
        end
        emitFeedback(ctx, "block_reset", { target = actor.id, remaining = actor.block })
    end
end

-- Tick statuses at start of actor's turn (after block reset).
function Actor.tickTurnStart(ctx, actor)
    if not Actor.isActive(actor) then
        return
    end
    -- Clear Flame Barrier at owner's turn start.
    if Actor.getStatus(actor, "flame_barrier") > 0 then
        Actor.removeStatus(ctx, actor, "flame_barrier")
    end
    -- Next Turn Block grants fixed block then clears.
    local ntb = Actor.getStatus(actor, "next_turn_block")
    if ntb > 0 then
        Actor.removeStatus(ctx, actor, "next_turn_block")
        Actor.gainBlock(ctx, actor, ntb, true)
    end
    -- Reset enemy Flight to 3.
    if not actor.isPlayer and Actor.getStatus(actor, "flight") > 0 then
        actor.statuses.flight = 3
    end
    -- Poison triggers at start of actor's turn then decrements by 1.
    local poison = Actor.getStatus(actor, "poison")
    if poison > 0 then
        Actor.loseHp(ctx, actor, poison, actor, "poison")
        if Actor.isActive(actor) then
            Actor.reduceStatus(ctx, actor, "poison", 1)
        end
    end
    if not Actor.isActive(actor) then
        return
    end
    -- Bias loses Focus at start of player turn.
    local bias = Actor.getStatus(actor, "bias")
    if bias > 0 then
        Actor.applyStatus(ctx, actor, "focus", -bias, actor)
    end
    -- Demon Form gains Strength at start of player turn.
    local demon = Actor.getStatus(actor, "demon_form")
    if demon > 0 then
        Actor.applyStatus(ctx, actor, "strength", demon, actor)
    end
    -- Berserk grants Energy at start of player turn.
    local berserk = Actor.getStatus(actor, "berserk")
    if berserk > 0 and ctx and actor == ctx.player then
        ctx.energy = (ctx.energy or 0) + berserk
        emitFeedback(ctx, "energy", { amount = berserk, source = "berserk" })
    end
-- @FEATURE_START:ineffaCharacter
    -- Energized (Charge Battery): grant Energy at start of next player turn then clear.
    local energized = Actor.getStatus(actor, "energized_blue")
    if energized > 0 and ctx and actor == ctx.player then
        Actor.removeStatus(ctx, actor, "energized_blue")
        ctx.energy = (ctx.energy or 0) + energized
        emitFeedback(ctx, "energy", { amount = energized, source = "energized_blue" })
    end
-- @FEATURE_END:ineffaCharacter
    -- Brutality loses HP and draws cards at start of player turn.
    local brutality = Actor.getStatus(actor, "brutality")
    if brutality > 0 and ctx and actor == ctx.player then
        Actor.loseHp(ctx, actor, brutality, actor, "power")
        if Actor.isActive(actor) and ctx.enqueueBottom then
            ctx:enqueueBottom({ op = "draw", value = brutality, source = actor })
        end
    end
end

-- Tick statuses at end of actor's turn.
function Actor.tickTurnEnd(ctx, actor)
    if not Actor.isActive(actor) then
        return
    end
    -- Reset enemy Malleable to 3.
    if not actor.isPlayer and Actor.getStatus(actor, "malleable") > 0 then
        actor.statuses.malleable = 3
    end
    -- Metallicize: gain fixed block at end of turn.
    local met = Actor.getStatus(actor, "metallicize")
    if met > 0 then
        Actor.gainBlock(ctx, actor, met, true)
    end
    -- Plated Armor: gain fixed block at end of turn.
    local plated = Actor.getStatus(actor, "plated_armor")
    if plated > 0 then
        Actor.gainBlock(ctx, actor, plated, true)
    end
    -- Combust (player): lose 1 HP and deal combust fixed damage to all enemies.
    local combust = Actor.getStatus(actor, "combust")
    if combust > 0 and ctx and actor == ctx.player then
        Actor.loseHp(ctx, actor, 1, actor, "power")
        if Actor.isActive(actor) then
            for _, enemy in ipairs(ctx.enemies or {}) do
                if Actor.isActive(enemy) then
                    Actor.dealDamage(ctx, actor, enemy, combust, true, { reason = "combust" })
                end
            end
        end
    end
    if not Actor.isActive(actor) then
        return
    end
    -- Regen: heal amount then decrement by 1.
    local regen = Actor.getStatus(actor, "regen")
    if regen > 0 then
        Actor.heal(ctx, actor, regen, "regen")
        Actor.reduceStatus(ctx, actor, "regen", 1)
    end
    -- Clear player Entangled at end of player's turn.
    if actor.isPlayer and Actor.getStatus(actor, "entangled") > 0 then
        Actor.removeStatus(ctx, actor, "entangled")
    end
    -- Clear turn-end-clear powers (Rage, Double Tap, Amplify, Duplication, No Draw).
    for _, id in ipairs({ "rage", "double_tap", "amplify", "duplication", "no_draw" }) do
        if Actor.getStatus(actor, id) > 0 or (id == "no_draw" and actor.noDraw) then
            Actor.removeStatus(ctx, actor, id)
        end
    end
    -- Turn-end-minus-1 powers (Equilibrium, Double Damage).
-- @FEATURE_START:ineffaCharacter
    if Actor.getStatus(actor, "rebound") > 0 then
        Actor.removeStatus(ctx, actor, "rebound")
    end
-- @FEATURE_END:ineffaCharacter
    for _, id in ipairs({ "equilibrium", "double_damage" }) do
        if Actor.getStatus(actor, id) > 0 then
            Actor.reduceStatus(ctx, actor, id, 1)
        end
    end
    -- Settle Temporary Strength / Dexterity (Artifact-eligible debuff loss).
    local order = actor.temporaryPowerOrder or { "strength", "dexterity" }
    for _, stat in ipairs(order) do
        local field = TEMP_FIELDS[stat]
        local temp = field and actor[field] or 0
        if temp > 0 then
            Actor.applyStatus(ctx, actor, stat, -temp, actor)
            actor[field] = 0
        end
    end
    actor.temporaryPowerOrder = nil
    -- Player Ritual triggers at end of player turn.
    if actor.isPlayer and Actor.getStatus(actor, "ritual") > 0 then
        Actor.applyStatus(ctx, actor, "strength", Actor.getStatus(actor, "ritual"), actor)
    end
    -- Enemy Regenerate heals at end of enemy turn.
    local regenMon = Actor.getStatus(actor, "regenerate_monster")
    if not actor.isPlayer and regenMon > 0 then
        Actor.heal(ctx, actor, regenMon, "regenerate")
    end
    -- Enemy Shifting restores temporary strength lost this turn.
    if not actor.isPlayer and (actor.shiftingGainBack or 0) > 0 then
        local amt = actor.shiftingGainBack
        actor.shiftingGainBack = 0
        Actor.applyStatus(ctx, actor, "strength", amt, actor, true)
    end
    -- Constricted: player takes fixed damage at end of turn.
    local constricted = Actor.getStatus(actor, "constricted")
    if actor.isPlayer and constricted > 0 then
        Actor.dealDamage(ctx, nil, actor, constricted, true, { reason = "constricted" })
    end
end

-- Remove all debuffs (including negative Strength/Dexterity/Focus) from an actor.
function Actor.clearDebuffs(ctx, actor)
    if not actor or not actor.statuses then
        return 0
    end
    local removed = 0
    local toClear = {}
    for id, amount in pairs(actor.statuses) do
        local def = Actor.statusDef(id)
        if def.debuff and amount > 0 then
            toClear[#toClear + 1] = id
        elseif def.signed and amount < 0 then
            toClear[#toClear + 1] = id
        end
    end
    table.sort(toClear)
    for _, id in ipairs(toClear) do
        Actor.removeStatus(ctx, actor, id)
        removed = removed + 1
    end
    if actor.noDraw then
        actor.noDraw = false
    end
    return removed
end

-- Tick round-end decaying statuses (Weak, Vulnerable, Frail, Intangible, Lock-On, No Block, Draw Reduction).
function Actor.tickRoundEnd(ctx, actor)
    if not Actor.isActive(actor) then
        return
    end
    local ids = {}
    for id, amount in pairs(actor.statuses) do
        if amount > 0 then
            local def = Actor.statusDef(id)
            if def.decay == "round_end_minus_1" then
                ids[#ids + 1] = id
            end
        end
    end
    table.sort(ids)
    for _, id in ipairs(ids) do
        local skipKey = id .. "JustApplied"
        if actor[skipKey] then
            actor[skipKey] = nil
        else
            Actor.reduceStatus(ctx, actor, id, 1)
        end
    end
end

return Actor

-- Data-driven enemy intent scheduler and pluggable behavior registry.
-- Exact STS1 / baseline parity for Act 1 enemies (Jaw Worm, Cultist, Louse, Acid/Spike Slimes,
-- Gremlin Gang, Gremlin Nob, Lagavulin, Sentry, Slavers, Fungi Beast, Looter, Guardian,
-- Slime Boss, Hexaghost) plus generic weighted/cycle policies for Act 2–3 enemies.

local Rng = require("domain.rng")
local Actor = require("domain.actor")
local DataEnemies = require("content.data_enemies")

local EnemyAI = {}

local floor = math.floor
local max = math.max

-- Registry: kind -> handler table { prepare?, preBattle?, initialize?, beforeAction?,
-- afterEffects?, afterAction?, hpLost?, onCardPlayed?, flush?, endRound? }
local REGISTRY = {}

function EnemyAI.register(kind, handlers)
    assert(type(kind) == "string" and type(handlers) == "table", "invalid enemy AI registration")
    REGISTRY[kind] = handlers
end

function EnemyAI.get(kind)
    return REGISTRY[kind]
end

local INTENT_ALIASES = {
    single_stab = "big_stab",
    support_beam = "support",
    fly_up = "airborne",
    defend = "protect",
    square_of_protection = "square",
    circle_of_power = "circle",
    slam = "attack",
    explode = "wait",
    attack_debuff = "attack",
    attack = "fire",
    debuff = "burn",
    bash = "attack",
    repulse = "daze",
    suck = "life_suck",
    wound = "stab",
    tail_whip = "tail",
    cut = "attack",
    quick_tackle = "tackle",
    scouring_whip = "whip",
    strong_strike = "big_hit",
    multi_strike = "multi_hit",
    flail = "attack_block",
    wither = "attack_debuff",
}

local function selectIntent(enemy, id)
    for i, intent in ipairs(enemy.intents or {}) do
        if intent.id == id then
            enemy.intentIndex = i
            return intent
        end
    end
    local alt = INTENT_ALIASES[id]
    if alt then
        for i, intent in ipairs(enemy.intents or {}) do
            if intent.id == alt then
                enemy.intentIndex = i
                return intent
            end
        end
    end
    error("unknown enemy intent '" .. tostring(id) .. "' on " .. tostring(enemy.id))
end

local function aiRng(ctx)
    return ctx.aiRng or ctx.rng
end

local function hpRng(ctx)
    return ctx.monsterHpRng or ctx.aiRng or ctx.rng
end

-- Exact STS1 rollMove primary draw: randomInt(rng, rollRange - 1) in [0, rollRange - 1]
local function rollMove(ctx, range)
    return Rng.randomInt(aiRng(ctx), (range or 100) - 1)
end

local function rollFloat(ctx)
    return Rng.randomFloat(aiRng(ctx))
end

local function rollBoolean(ctx)
    return Rng.randomBoolean(aiRng(ctx))
end

local function emitFeedback(ctx, kind, detail)
    if ctx and ctx.emit then
        ctx:emit(kind, detail)
    end
end

-- 1. Cultist / Raven Adept (`ritual_then_attack`)
EnemyAI.register("ritual_then_attack", {
    initialize = function(ctx, enemy)
        rollMove(ctx, enemy.ai.rollRange)
        enemy.aiPhase = "opening"
        enemy.ritualSkipRound = true
        selectIntent(enemy, enemy.ai.ritualIntent)
    end,
    afterAction = function(ctx, enemy)
        rollMove(ctx, enemy.ai.rollRange)
        enemy.aiPhase = "attacking"
        selectIntent(enemy, enemy.ai.attackIntent)
    end,
    endRound = function(ctx, enemy)
        if not Actor.isActive(enemy) then
            return
        end
        if enemy.ritualSkipRound then
            enemy.ritualSkipRound = false
        elseif Actor.getStatus(enemy, "ritual") > 0 then
            Actor.applyStatus(ctx, enemy, "strength", Actor.getStatus(enemy, "ritual"), enemy, true)
        end
    end,
})

-- 2. Jaw Worm (`jaw_worm`)
local function jawWormChoose(ai, last, prev, roll, ctx)
    if roll < (ai.chompCutoff or 25) then
        if last ~= ai.chompIntent then
            return ai.chompIntent
        end
        return rollFloat(ctx) < (ai.bellowAfterChomp or 0.5625) and ai.bellowIntent or ai.thrashIntent
    elseif roll < (ai.thrashCutoff or 55) then
        if last ~= ai.thrashIntent or prev ~= ai.thrashIntent then
            return ai.thrashIntent
        end
        return rollFloat(ctx) < (ai.chompAfterTwoThrashes or 0.357) and ai.chompIntent or ai.bellowIntent
    end
    if last ~= ai.bellowIntent then
        return ai.bellowIntent
    end
    return rollFloat(ctx) < (ai.chompAfterBellow or 0.416) and ai.chompIntent or ai.thrashIntent
end

EnemyAI.register("jaw_worm", {
    preBattle = function(ctx, enemy)
        if enemy.ai.hardMode == true then
            Actor.applyStatus(ctx, enemy, "strength", enemy.ai.preBattleStrength or 3, enemy, true)
            Actor.gainBlock(ctx, enemy, enemy.ai.preBattleBlock or 6, true)
        end
    end,
    initialize = function(ctx, enemy)
        enemy.jawLast, enemy.jawPrev = nil, nil
        local roll = rollMove(ctx, enemy.ai.rollRange)
        local chosen = enemy.ai.chompIntent
        if enemy.ai.hardMode == true then
            chosen = jawWormChoose(enemy.ai, nil, nil, roll, ctx)
        end
        selectIntent(enemy, chosen)
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.jawPrev, enemy.jawLast = enemy.jawLast, executed.id
        local roll = rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, jawWormChoose(enemy.ai, enemy.jawLast, enemy.jawPrev, roll, ctx))
    end,
})

-- 3. Red & Green Louse (`louse`)
local function louseChoose(ctx, enemy)
    local ai = enemy.ai
    local support = rollMove(ctx, ai.rollRange) < (ai.supportCutoff or 25)
    local wanted = support and ai.supportIntent or ai.biteIntent
    if enemy.louseLast == wanted and enemy.lousePrev == wanted then
        wanted = support and ai.biteIntent or ai.supportIntent
    end
    selectIntent(enemy, wanted)
end

EnemyAI.register("louse", {
    prepare = function(ctx, enemy)
        local range = enemy.ai.biteRange
        if range then
            local bite = selectIntent(enemy, enemy.ai.biteIntent)
            local dmg = Rng.randomIntBetween(hpRng(ctx), range.min, range.max)
            if bite.effects and bite.effects[1] then
                bite.effects[1].value = dmg
            end
        end
    end,
    preBattle = function(ctx, enemy)
        local range = enemy.ai.curlUpRange
        if range then
            local curl = Rng.randomIntBetween(hpRng(ctx), range.min, range.max)
            Actor.applyStatus(ctx, enemy, "curl_up", curl, enemy, true)
        end
    end,
    initialize = function(ctx, enemy)
        enemy.louseLast, enemy.lousePrev = nil, nil
        louseChoose(ctx, enemy)
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.lousePrev, enemy.louseLast = enemy.louseLast, executed.id
        louseChoose(ctx, enemy)
    end,
})

-- 4. Acid Slime S (`acid_slime_s`)
EnemyAI.register("acid_slime_s", {
    initialize = function(ctx, enemy)
        rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, rollBoolean(ctx) and enemy.ai.tackleIntent or enemy.ai.weakIntent)
    end,
    afterAction = function(_, enemy, executed)
        selectIntent(enemy, executed.id == enemy.ai.tackleIntent and enemy.ai.weakIntent or enemy.ai.tackleIntent)
    end,
})

-- 5. Acid Slime M & L (`acid_slime_m`, `acid_slime_l`)
local function acidSlimeChoose(ctx, enemy)
    local ai = enemy.ai
    local roll = rollMove(ctx, ai.rollRange)
    local last, prev = enemy.acidLast, enemy.acidPrev
    local id
    if roll < (ai.spitCutoff or 30) then
        if last ~= ai.spitIntent or prev ~= ai.spitIntent then
            id = ai.spitIntent
        else
            id = rollBoolean(ctx) and ai.tackleIntent or ai.weakIntent
        end
    elseif roll < (ai.tackleCutoff or 70) then
        if last ~= ai.tackleIntent then
            id = ai.tackleIntent
        else
            id = rollFloat(ctx) < (ai.spitChance or 0.4) and ai.spitIntent or ai.weakIntent
        end
    else
        if last ~= ai.weakIntent or prev ~= ai.weakIntent then
            id = ai.weakIntent
        else
            id = rollFloat(ctx) < (ai.spitChance or 0.4) and ai.spitIntent or ai.tackleIntent
        end
    end
    selectIntent(enemy, id)
end

local function slimeHpLost(ctx, enemy, before, damageCall)
    if not (damageCall or enemy.hp < before) then
        return
    end
    local divisor = enemy.ai.splitHpDivisor or 2
    if enemy.hp <= 0 or enemy.splitTriggered or enemy.hp > enemy.maxHp / divisor then
        return
    end
    enemy.splitTriggered = true
    selectIntent(enemy, enemy.ai.splitIntent)
    emitFeedback(ctx, "enemy_interrupt", { enemy = enemy.id, intent = enemy.ai.splitIntent })
end

EnemyAI.register("acid_slime_m", {
    initialize = function(ctx, enemy)
        enemy.acidLast, enemy.acidPrev = nil, nil
        acidSlimeChoose(ctx, enemy)
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.acidPrev, enemy.acidLast = enemy.acidLast, executed.id
        acidSlimeChoose(ctx, enemy)
    end,
})

EnemyAI.register("acid_slime_l", {
    preBattle = function(ctx, enemy)
        enemy.statuses.split = -1
    end,
    initialize = function(ctx, enemy)
        enemy.acidLast, enemy.acidPrev = nil, nil
        acidSlimeChoose(ctx, enemy)
    end,
    hpLost = slimeHpLost,
    afterAction = function(ctx, enemy, executed)
        if executed.kind == "split" then
            return
        end
        enemy.acidPrev, enemy.acidLast = enemy.acidLast, executed.id
        acidSlimeChoose(ctx, enemy)
        if enemy.hp > 0 and enemy.splitTriggered then
            selectIntent(enemy, enemy.ai.splitIntent)
        end
    end,
})

-- 6. Spike Slime S, M, L (`rolled_attack`, `spike_slime_m`, `spike_slime_l`)
local function spikeSlimeChoose(ctx, enemy)
    local ai = enemy.ai
    local roll = rollMove(ctx, ai.rollRange)
    local last, prev = enemy.spikeLast, enemy.spikePrev
    local id
    if last == prev and last == ai.tackleIntent then
        id = ai.frailIntent
    elseif last == prev and last == ai.frailIntent then
        id = ai.tackleIntent
    else
        id = roll < (ai.tackleCutoff or 30) and ai.tackleIntent or ai.frailIntent
    end
    selectIntent(enemy, id)
end

EnemyAI.register("rolled_attack", {
    initialize = function(ctx, enemy)
        rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, enemy.ai.attackIntent)
    end,
    afterAction = function(ctx, enemy)
        rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, enemy.ai.attackIntent)
    end,
})

EnemyAI.register("opening_roll_attack", {
    initialize = function(ctx, enemy)
        rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, enemy.ai.attackIntent)
    end,
    afterAction = function(_, enemy)
        selectIntent(enemy, enemy.ai.attackIntent)
    end,
})

EnemyAI.register("spike_slime_m", {
    initialize = function(ctx, enemy)
        enemy.spikeLast, enemy.spikePrev = nil, nil
        spikeSlimeChoose(ctx, enemy)
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.spikePrev, enemy.spikeLast = enemy.spikeLast, executed.id
        spikeSlimeChoose(ctx, enemy)
    end,
})

EnemyAI.register("spike_slime_l", {
    preBattle = function(ctx, enemy)
        enemy.statuses.split = -1
    end,
    initialize = function(ctx, enemy)
        enemy.spikeLast, enemy.spikePrev = nil, nil
        spikeSlimeChoose(ctx, enemy)
    end,
    hpLost = slimeHpLost,
    afterAction = function(ctx, enemy, executed)
        if executed.kind == "split" then
            return
        end
        enemy.spikePrev, enemy.spikeLast = enemy.spikeLast, executed.id
        spikeSlimeChoose(ctx, enemy)
        if enemy.hp > 0 and enemy.splitTriggered then
            selectIntent(enemy, enemy.ai.splitIntent)
        end
    end,
})

-- 7. Gremlin Gang (`mad_gremlin`, `shield_gremlin`, `charge_then_attack`)
EnemyAI.register("mad_gremlin", {
    initialize = function(ctx, enemy)
        rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, enemy.ai.attackIntent)
        Actor.applyStatus(ctx, enemy, "angry", enemy.ai.angryStacks or 1, enemy, true)
    end,
    afterAction = function(_, enemy)
        selectIntent(enemy, enemy.ai.attackIntent)
    end,
})

EnemyAI.register("shield_gremlin", {
    initialize = function(ctx, enemy)
        rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, enemy.ai.protectIntent)
    end,
    afterAction = function(ctx, enemy, executed)
        if executed.id == enemy.ai.protectIntent then
            local alive = 0
            for _, ally in ipairs(ctx.enemies or {}) do
                if Actor.isActive(ally) then
                    alive = alive + 1
                end
            end
            selectIntent(enemy, alive > 1 and enemy.ai.protectIntent or enemy.ai.attackIntent)
        else
            selectIntent(enemy, enemy.ai.attackIntent)
        end
    end,
})

EnemyAI.register("charge_then_attack", {
    initialize = function(ctx, enemy)
        rollMove(ctx, enemy.ai.rollRange)
        enemy.aiCharge = enemy.ai.initialCharge or 1
        selectIntent(enemy, enemy.ai.chargeIntent)
    end,
    beforeAction = function(_, enemy, executed)
        if executed.id == enemy.ai.attackIntent then
            enemy.aiCharge = 0
        end
    end,
    afterAction = function(_, enemy, executed)
        if executed.id == enemy.ai.chargeIntent then
            enemy.aiCharge = (enemy.aiCharge or 0) + 1
        end
        selectIntent(enemy, enemy.aiCharge >= (enemy.ai.chargeLimit or 3) and enemy.ai.attackIntent or enemy.ai.chargeIntent)
    end,
})

-- 8. Fungi Beast (`fungi_beast`)
local function fungiChoose(ctx, enemy)
    local ai = enemy.ai
    local roll = rollMove(ctx, ai.rollRange)
    local last, prev = enemy.fungiLast, enemy.fungiPrev
    local id
    if roll < (ai.biteCutoff or 60) then
        if last == ai.biteIntent and prev == ai.biteIntent then
            id = ai.growIntent
        else
            id = ai.biteIntent
        end
    else
        id = (last == ai.growIntent) and ai.biteIntent or ai.growIntent
    end
    selectIntent(enemy, id)
end

EnemyAI.register("fungi_beast", {
    initialize = function(ctx, enemy)
        enemy.fungiLast, enemy.fungiPrev = nil, nil
        fungiChoose(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "spore_cloud", enemy.ai.sporeCloudStacks or 2, enemy, true)
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.fungiPrev, enemy.fungiLast = enemy.fungiLast, executed.id
        fungiChoose(ctx, enemy)
    end,
})

-- 9. Looter / Mugger (`looter`)
EnemyAI.register("looter", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "thievery", enemy.ai.stealAmount or 15, enemy, true)
    end,
    initialize = function(ctx, enemy)
        enemy.stolenGold, enemy.stolenGoldRewarded = 0, false
        enemy.looterSlashCount, enemy.looterQueuedIntent = 0, nil
        rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, enemy.ai.mugIntent)
    end,
    beforeAction = function(ctx, enemy, executed)
        local ai, id = enemy.ai, executed.id
        enemy.looterQueuedIntent = nil
        if ai.mugger and (id == ai.mugIntent or id == ai.lungeIntent) then
            rollMove(ctx, 3)
        end
        if id == ai.mugIntent then
            if enemy.looterSlashCount == (ai.mugger and 1 or 0) then
                enemy.looterTalk = rollFloat(ctx) < (ai.talkChance or 0.6)
            end
            enemy.looterSlashCount = enemy.looterSlashCount + 1
            if enemy.looterSlashCount == 2 then
                if rollFloat(ctx) < (ai.smokeChance or 0.5) then
                    selectIntent(enemy, ai.smokeIntent)
                else
                    enemy.looterQueuedIntent = ai.lungeIntent
                end
            else
                enemy.looterQueuedIntent = ai.mugIntent
            end
        elseif id == ai.lungeIntent then
            enemy.looterSlashCount = enemy.looterSlashCount + 1
            selectIntent(enemy, ai.smokeIntent)
        elseif id == ai.smokeIntent or id == ai.escapeIntent then
            enemy.looterQueuedIntent = ai.escapeIntent
        end
    end,
    afterAction = function(_, enemy)
        if enemy.looterQueuedIntent then
            selectIntent(enemy, enemy.looterQueuedIntent)
            enemy.looterQueuedIntent = nil
        end
    end,
})

-- 10. Blue & Red Slavers (`blue_guard`, `red_guard`)
local function blueGuardChoose(ctx, enemy)
    local ai = enemy.ai
    local roll = rollMove(ctx, ai.rollRange)
    local last, prev = enemy.blueLast, enemy.bluePrev
    local id
    if last == prev and last == ai.stabIntent then
        id = ai.rakeIntent
    elseif last == prev and last == ai.rakeIntent then
        id = ai.stabIntent
    else
        id = roll < (ai.stabCutoff or 40) and ai.rakeIntent or ai.stabIntent
    end
    selectIntent(enemy, id)
end

EnemyAI.register("blue_guard", {
    initialize = function(ctx, enemy)
        enemy.blueLast, enemy.bluePrev = nil, nil
        blueGuardChoose(ctx, enemy)
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.bluePrev, enemy.blueLast = enemy.blueLast, executed.id
        blueGuardChoose(ctx, enemy)
    end,
})

local function redGuardChoose(ctx, enemy)
    local ai = enemy.ai
    local roll = rollMove(ctx, ai.rollRange)
    local last, prev = enemy.redLast, enemy.redPrev
    local id
    if not enemy.redUsedEntangle and roll >= (ai.entangleCutoff or 75) then
        id = ai.entangleIntent
    elseif enemy.redUsedEntangle and roll >= (ai.stabCutoff or 55)
        and not (last == ai.stabIntent and prev == ai.stabIntent) then
        id = ai.stabIntent
    elseif last ~= ai.scrapeIntent or prev ~= ai.scrapeIntent then
        id = ai.scrapeIntent
    else
        id = ai.stabIntent
    end
    selectIntent(enemy, id)
end

EnemyAI.register("red_guard", {
    initialize = function(ctx, enemy)
        enemy.redLast, enemy.redPrev, enemy.redUsedEntangle = nil, nil, false
        rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, enemy.ai.stabIntent)
    end,
    beforeAction = function(_, enemy, executed)
        if executed.id == enemy.ai.entangleIntent then
            enemy.redUsedEntangle = true
        end
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.redPrev, enemy.redLast = enemy.redLast, executed.id
        redGuardChoose(ctx, enemy)
    end,
})

-- 11. Sentries (`sentry`)
EnemyAI.register("sentry", {
    initialize = function(ctx, enemy)
        local position = 1
        for i, e in ipairs(ctx.enemies or {}) do
            if e == enemy then
                position = i
                break
            end
        end
        rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, position % 2 == 1 and enemy.ai.boltIntent or enemy.ai.beamIntent)
        Actor.applyStatus(ctx, enemy, "artifact", enemy.ai.artifactStacks or 1, enemy, true)
    end,
    afterAction = function(ctx, enemy, executed)
        rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, executed.id == enemy.ai.beamIntent and enemy.ai.boltIntent or enemy.ai.beamIntent)
    end,
})

-- 12. Gremlin Nob (`gremlin_nob`)
EnemyAI.register("gremlin_nob", {
    initialize = function(ctx, enemy)
        enemy.nobLast, enemy.nobPrev = nil, nil
        rollMove(ctx, enemy.ai.rollRange)
        selectIntent(enemy, enemy.ai.bellowIntent)
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.nobPrev, enemy.nobLast = enemy.nobLast, executed.id
        local ai = enemy.ai
        local roll = rollMove(ctx, ai.rollRange)
        local id
        if roll < (ai.bashCutoff or 33) or (enemy.nobLast == ai.rushIntent and enemy.nobPrev == ai.rushIntent) then
            id = ai.bashIntent
        else
            id = ai.rushIntent
        end
        selectIntent(enemy, id)
    end,
    onCardPlayed = function(ctx, enemy, cardDef)
        if cardDef.type == "skill" and Actor.isActive(enemy) and Actor.getStatus(enemy, "enrage") > 0 then
            Actor.applyStatus(ctx, enemy, "strength", Actor.getStatus(enemy, "enrage"), enemy, true)
        end
    end,
})

-- 13. Lagavulin (`sleep_then_cycle`)
EnemyAI.register("sleep_then_cycle", {
    initialize = function(ctx, enemy)
        rollMove(ctx, enemy.ai.rollRange)
        enemy.aiPhase, enemy.aiTurns, enemy.aiCycle = "sleep", 0, 1
        selectIntent(enemy, enemy.ai.sleepIntent)
        Actor.gainBlock(ctx, enemy, enemy.ai.sleepBlock or 8, true)
    end,
    hpLost = function(ctx, enemy, before)
        if enemy.aiPhase ~= "sleep" or enemy.hp >= before or enemy.hp <= 0 then
            return
        end
        enemy.aiPhase = "stunned"
        selectIntent(enemy, enemy.ai.stunnedIntent)
        emitFeedback(ctx, "enemy_wake", { enemy = enemy.id, reason = "hp_loss" })
    end,
    afterAction = function(ctx, enemy)
        local ai = enemy.ai
        if enemy.aiPhase == "sleep" then
            enemy.aiTurns = (enemy.aiTurns or 0) + 1
            if enemy.aiTurns < (ai.sleepTurns or 3) then
                rollMove(ctx, ai.rollRange)
                Actor.gainBlock(ctx, enemy, ai.sleepBlock or 8, true)
            else
                enemy.aiPhase = "awake"
                selectIntent(enemy, ai.awakeCycle[enemy.aiCycle])
                emitFeedback(ctx, "enemy_wake", { enemy = enemy.id, reason = "sleep_complete" })
            end
        elseif enemy.aiPhase == "stunned" then
            rollMove(ctx, ai.rollRange)
            enemy.aiPhase = "awake"
            selectIntent(enemy, ai.awakeCycle[enemy.aiCycle])
        else
            rollMove(ctx, ai.rollRange)
            enemy.aiCycle = enemy.aiCycle % #ai.awakeCycle + 1
            selectIntent(enemy, ai.awakeCycle[enemy.aiCycle])
        end
    end,
})

-- 14. The Guardian (`guardian`)
EnemyAI.register("guardian", {
    initialize = function(ctx, enemy)
        rollMove(ctx, enemy.ai.rollRange)
        enemy.aiPhase = "offense"
        enemy.aiCycle = 1
        enemy.aiThreshold = enemy.ai.initialThreshold or 30
        Actor.applyStatus(ctx, enemy, "mode_shift", enemy.aiThreshold, enemy, true)
        selectIntent(enemy, enemy.ai.offenseCycle[1])
    end,
    hpLost = function(ctx, enemy, before)
        if enemy.aiPhase ~= "offense" or enemy.aiShiftPending or enemy.hp >= before or enemy.hp <= 0 then
            return
        end
        local lost = before - enemy.hp
        if enemy.aiReturning then
            enemy.aiReturnDamage = (enemy.aiReturnDamage or 0) + lost
            if enemy.aiReturnDamage >= enemy.aiThreshold then
                enemy.aiShiftPending = true
            end
            return
        end
        local rem = max(0, Actor.getStatus(enemy, "mode_shift") - lost)
        enemy.statuses.mode_shift = rem
        emitFeedback(ctx, "status", { source = enemy.id, target = enemy.id, status = "mode_shift", amount = -lost, total = rem })
        if rem <= 0 then
            enemy.aiShiftPending = true
        end
    end,
    flush = function(ctx, enemy, actingSource)
        if not enemy.aiShiftPending then
            return
        end
        enemy.aiShiftPending = nil
        if enemy.hp <= 0 then
            return
        end
        if enemy == actingSource then
            enemy.aiSkipAdvance = true
        end
        enemy.aiPhase, enemy.aiCycle = "defense", 1
        enemy.aiThreshold = enemy.aiThreshold + (enemy.ai.thresholdIncrement or 10)
        selectIntent(enemy, enemy.ai.defenseCycle[1])
        Actor.removeStatus(ctx, enemy, "mode_shift")
        Actor.gainBlock(ctx, enemy, enemy.ai.shiftBlock or 20, true)
        emitFeedback(ctx, "enemy_mode", { enemy = enemy.id, mode = "defense" })
    end,
    beforeAction = function(ctx, enemy)
        if enemy.aiPhase ~= "defense" or enemy.aiCycle ~= #enemy.ai.defenseCycle then
            return
        end
        enemy.aiPhase, enemy.aiReturning, enemy.aiReturnDamage = "offense", true, 0
        for i, id in ipairs(enemy.ai.offenseCycle) do
            if id == enemy.ai.returnIntent then
                enemy.aiCycle = i
                break
            end
        end
        selectIntent(enemy, enemy.ai.returnIntent)
        emitFeedback(ctx, "enemy_mode", { enemy = enemy.id, mode = "offense" })
    end,
    afterEffects = function(ctx, enemy)
        if not enemy.aiReturning or not Actor.isActive(ctx.player) then
            return
        end
        enemy.aiReturning, enemy.aiSkipAdvance, enemy.aiReturnDamage = nil, true, nil
        if enemy.hp > 0 then
            Actor.removeStatus(ctx, enemy, "sharp_hide")
            Actor.applyStatus(ctx, enemy, "mode_shift", enemy.aiThreshold, enemy, true)
            if enemy.block > 0 then
                enemy.block = 0
                emitFeedback(ctx, "block_reset", { target = enemy.id })
            end
        end
    end,
    afterAction = function(_, enemy)
        local ai = enemy.ai
        if enemy.aiSkipAdvance then
            enemy.aiSkipAdvance = nil
            return
        end
        if enemy.aiPhase == "offense" then
            enemy.aiCycle = enemy.aiCycle % #ai.offenseCycle + 1
            selectIntent(enemy, ai.offenseCycle[enemy.aiCycle])
        elseif enemy.aiCycle < #ai.defenseCycle then
            enemy.aiCycle = enemy.aiCycle + 1
            selectIntent(enemy, ai.defenseCycle[enemy.aiCycle])
        end
    end,
    onCardPlayed = function(ctx, enemy, cardDef)
        if cardDef.type == "attack" and Actor.isActive(enemy) and Actor.getStatus(enemy, "sharp_hide") > 0 then
            local amt = Actor.getStatus(enemy, "sharp_hide")
            ctx:enqueueBottom({
                op = "damage",
                source = enemy,
                target = ctx.player,
                value = amt,
                fixed = true,
                allowDeadSource = true,
            })
        end
    end,
})

-- 15. Act 1 Bosses: Slime Boss & Hexaghost (`act1_boss`, `slime_boss`, `hexaghost`)
local HEXAGHOST_CYCLE = { "sear", "tackle", "sear", "inflame", "tackle", "sear", "inferno" }

local act1BossHandler = {
    preBattle = function(ctx, enemy)
        if (enemy.ai.policy == "slime_boss" or enemy.ai.kind == "slime_boss") then
            enemy.statuses.split = -1
        end
    end,
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        if enemy.ai.policy == "hexaghost" or enemy.ai.kind == "hexaghost" then
            enemy.hexOrbs, enemy.hexBurnUpgraded = 0, false
            selectIntent(enemy, "activate")
        else
            selectIntent(enemy, "sticky")
        end
    end,
    beforeAction = function(ctx, enemy, executed)
        enemy.act1ExecutingIntent = executed.id
        if enemy.ai.policy ~= "hexaghost" and enemy.ai.kind ~= "hexaghost" then
            return
        end
        if executed.id == "activate" then
            for _, intent in ipairs(enemy.intents or {}) do
                if intent.id == "divider" and intent.effects and intent.effects[1] then
                    intent.effects[1].value = floor(ctx.player.hp / 12) + 1
                end
            end
        elseif executed.id == "sear" and executed.effects and executed.effects[2] then
            executed.effects[2].upgraded = enemy.hexBurnUpgraded == true
        elseif executed.id == "inferno" then
            enemy.hexBurnUpgraded = true
        end
    end,
    afterEffects = function(ctx, enemy)
        if (enemy.ai.policy ~= "hexaghost" and enemy.ai.kind ~= "hexaghost")
            or enemy.act1ExecutingIntent ~= "inferno" or not Actor.isActive(ctx.player) then
            return
        end
        enemy.act1ExecutingIntent = nil
        -- BurnIncreaseAction upgrades all Burns in discard & draw and adds 3 Burn+ to discard.
        for _, pile in ipairs({ ctx.discard, ctx.draw }) do
            for _, card in ipairs(pile or {}) do
                if (card.cardId or card.id) == "burn" and not card.upgraded then
                    card.upgraded = true
                    card.upgrades = 1
                end
            end
        end
        for _ = 1, 3 do
            ctx.discard[#ctx.discard + 1] = ctx:createCard("burn", { upgraded = true })
        end
        emitFeedback(ctx, "cards_created", { source = enemy.id, cardId = "burn", amount = 3, pile = "discard" })
    end,
    afterAction = function(ctx, enemy, executed)
        if enemy.ai.policy == "slime_boss" or enemy.ai.kind == "slime_boss" then
            if enemy.splitTriggered or executed.id == "split" then
                selectIntent(enemy, "split")
            else
                local nextMap = { sticky = "prepare", prepare = "slam", slam = "sticky" }
                selectIntent(enemy, nextMap[executed.id] or "sticky")
            end
            return
        end
        if executed.id == "activate" then
            enemy.hexOrbs = 6
            selectIntent(enemy, "divider")
            return
        end
        if executed.id == "divider" or executed.id == "inferno" then
            enemy.hexOrbs = 0
        else
            enemy.hexOrbs = (enemy.hexOrbs or 0) + 1
        end
        rollMove(ctx, 100)
        selectIntent(enemy, HEXAGHOST_CYCLE[enemy.hexOrbs + 1] or "sear")
    end,
    hpLost = function(ctx, enemy, before, damageCall)
        if enemy.ai.policy == "slime_boss" or enemy.ai.kind == "slime_boss" then
            slimeHpLost(ctx, enemy, before, damageCall)
        end
    end,
}

EnemyAI.register("act1_boss", act1BossHandler)
EnemyAI.register("slime_boss", act1BossHandler)
EnemyAI.register("hexaghost", act1BossHandler)

-- 16. Generic data-driven weighted policy (`weighted`) for Act 2–3 enemies
local function weightedChoose(ctx, enemy)
    local ai = enemy.ai
    local weights = ai.weights or {}
    local total = 0
    for _, w in ipairs(weights) do
        total = total + (w.weight or 1)
    end
    if total <= 0 then
        enemy.intentIndex = (enemy.intentIndex or 1) % #enemy.intents + 1
        return
    end
    local roll = rollMove(ctx, total)
    local acc = 0
    for _, w in ipairs(weights) do
        acc = acc + (w.weight or 1)
        if roll < acc then
            if w.maxConsecutive and enemy.lastIntent == w.intent and (enemy.consecutiveCount or 0) >= w.maxConsecutive then
                -- Pick first alternative
                for _, alt in ipairs(weights) do
                    if alt.intent ~= w.intent then
                        selectIntent(enemy, alt.intent)
                        return
                    end
                end
            end
            selectIntent(enemy, w.intent)
            return
        end
    end
    selectIntent(enemy, weights[1].intent)
end

EnemyAI.register("weighted", {
    initialize = function(ctx, enemy)
        if enemy.ai.openingIntent then
            rollMove(ctx, 100)
            selectIntent(enemy, enemy.ai.openingIntent)
        else
            weightedChoose(ctx, enemy)
        end
    end,
    afterAction = function(ctx, enemy, executed)
        if enemy.lastIntent == executed.id then
            enemy.consecutiveCount = (enemy.consecutiveCount or 1) + 1
        else
            enemy.lastIntent = executed.id
            enemy.consecutiveCount = 1
        end
        weightedChoose(ctx, enemy)
    end,
})

-- =========================================================================
-- Act 2 Enemy AI Handlers (The City)
-- =========================================================================

-- 17. Spheric Guardian (`spheric_guardian`)
EnemyAI.register("spheric_guardian", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "barricade", 1, enemy, true)
        Actor.applyStatus(ctx, enemy, "artifact", 3, enemy, true)
        Actor.gainBlock(ctx, enemy, 40, true)
    end,
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.sgStep = 1
        selectIntent(enemy, "slam")
    end,
    afterAction = function(ctx, enemy, executed)
        rollMove(ctx, 100)
        if enemy.sgStep == 1 then
            enemy.sgStep = 2
            selectIntent(enemy, "activate")
        elseif enemy.sgStep == 2 then
            enemy.sgStep = 3
            selectIntent(enemy, "frail_attack")
        else
            selectIntent(enemy, executed.id == "harden" and "frail_attack" or "harden")
        end
    end,
})

-- 18. Chosen (`chosen`)
EnemyAI.register("chosen", {
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.chosenTurn = 1
        enemy.chosenHexed = false
        selectIntent(enemy, "poke")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.chosenTurn = (enemy.chosenTurn or 1) + 1
        local roll = rollMove(ctx, 100)
        if not enemy.chosenHexed then
            enemy.chosenHexed = true
            selectIntent(enemy, "hex")
        elseif executed.id ~= "debilitate" and executed.id ~= "drain" then
            selectIntent(enemy, roll < 50 and "debilitate" or "drain")
        else
            selectIntent(enemy, roll < 40 and "zap" or "poke")
        end
    end,
})

-- 19. Shelled Parasite (`shelled_parasite`)
EnemyAI.register("shelled_parasite", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "plated_armor", 14, enemy, true)
        Actor.gainBlock(ctx, enemy, 14, true)
    end,
    initialize = function(ctx, enemy)
        enemy.spTurn = 1
        enemy.spLast, enemy.spPrev = nil, nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 50 and "double_strike" or "suck")
    end,
    hpLost = function(ctx, enemy)
        if enemy.hp > 0 and not enemy.spStunnedOnce and Actor.getStatus(enemy, "plated_armor") <= 0 then
            enemy.spStunnedOnce = true
            selectIntent(enemy, "stunned")
            emitFeedback(ctx, "enemy_interrupt", { enemy = enemy.id, intent = "stunned" })
        end
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.spTurn = (enemy.spTurn or 1) + 1
        enemy.spPrev, enemy.spLast = enemy.spLast, executed.id
        local roll = rollMove(ctx, 100)
        if roll < 20 and executed.id ~= "fell" then
            selectIntent(enemy, "fell")
        elseif roll < 60 and not (enemy.spLast == "double_strike" and enemy.spPrev == "double_strike") then
            selectIntent(enemy, "double_strike")
        elseif not (enemy.spLast == "suck" and enemy.spPrev == "suck") then
            selectIntent(enemy, "suck")
        else
            selectIntent(enemy, "double_strike")
        end
    end,
})

-- 20. Byrd (`byrd`)
EnemyAI.register("byrd", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "flight", 3, enemy, true)
    end,
    initialize = function(ctx, enemy)
        enemy.byrdFlying = true
        enemy.byrdLast, enemy.byrdPrev = nil, nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 62 and "peck" or "caw")
    end,
    hpLost = function(ctx, enemy)
        if enemy.hp > 0 and enemy.byrdFlying and Actor.getStatus(enemy, "flight") <= 0 then
            enemy.byrdFlying = false
            selectIntent(enemy, "stunned")
            emitFeedback(ctx, "enemy_interrupt", { enemy = enemy.id, intent = "stunned" })
        end
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.byrdPrev, enemy.byrdLast = enemy.byrdLast, executed.id
        if executed.id == "stunned" then
            selectIntent(enemy, "headbutt")
            return
        elseif executed.id == "headbutt" then
            selectIntent(enemy, "fly_up")
            return
        elseif executed.id == "fly_up" then
            enemy.byrdFlying = true
            Actor.applyStatus(ctx, enemy, "flight", 3, enemy, true)
        end
        local roll = rollMove(ctx, 100)
        if roll < 50 and not (enemy.byrdLast == "peck" and enemy.byrdPrev == "peck") then
            selectIntent(enemy, "peck")
        elseif roll < 70 and enemy.byrdLast ~= "swoop" then
            selectIntent(enemy, "swoop")
        elseif enemy.byrdLast ~= "caw" then
            selectIntent(enemy, "caw")
        else
            selectIntent(enemy, "peck")
        end
    end,
})

-- 21. Snecko (`snecko`)
EnemyAI.register("snecko", {
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.sneckoLast, enemy.sneckoPrev = nil, nil
        selectIntent(enemy, "glare")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.sneckoPrev, enemy.sneckoLast = enemy.sneckoLast, executed.id
        local roll = rollMove(ctx, 100)
        if roll < 40 then
            selectIntent(enemy, "tail_whip")
        elseif enemy.sneckoLast == "bite" and enemy.sneckoPrev == "bite" then
            selectIntent(enemy, "tail_whip")
        else
            selectIntent(enemy, "bite")
        end
    end,
})

-- 22. Snake Plant (`snake_plant`)
EnemyAI.register("snake_plant", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "malleable", 3, enemy, true)
    end,
    initialize = function(ctx, enemy)
        enemy.spLast, enemy.spPrev = nil, nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 65 and "chomp" or "spores")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.spPrev, enemy.spLast = enemy.spLast, executed.id
        local roll = rollMove(ctx, 100)
        if roll < 65 then
            if enemy.spLast == "chomp" and enemy.spPrev == "chomp" then
                selectIntent(enemy, "spores")
            else
                selectIntent(enemy, "chomp")
            end
        else
            if enemy.spLast == "spores" then
                selectIntent(enemy, "chomp")
            else
                selectIntent(enemy, "spores")
            end
        end
    end,
})

-- 23. Centurion (`centurion`)
local function hasLivingAlly(ctx, selfEnemy)
    for _, e in ipairs(ctx.enemies or {}) do
        if e ~= selfEnemy and Actor.isActive(e) then
            return true
        end
    end
    return false
end

EnemyAI.register("centurion", {
    initialize = function(ctx, enemy)
        enemy.centLast, enemy.centPrev = nil, nil
        local roll = rollMove(ctx, 100)
        if roll >= 65 and hasLivingAlly(ctx, enemy) then
            selectIntent(enemy, "defend")
        else
            selectIntent(enemy, "slash")
        end
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.centPrev, enemy.centLast = enemy.centLast, executed.id
        local roll = rollMove(ctx, 100)
        local hasAlly = hasLivingAlly(ctx, enemy)
        if roll >= 65 then
            if hasAlly then
                selectIntent(enemy, (enemy.centLast == "defend" and enemy.centPrev == "defend") and "slash" or "defend")
            else
                selectIntent(enemy, (enemy.centLast == "fury" and enemy.centPrev == "fury") and "slash" or "fury")
            end
        else
            if enemy.centLast == "slash" and enemy.centPrev == "slash" then
                selectIntent(enemy, hasAlly and "defend" or "fury")
            else
                selectIntent(enemy, "slash")
            end
        end
    end,
})

-- 24. Mystic (`mystic`)
local function anyAllyNeedsHeal(ctx)
    for _, e in ipairs(ctx.enemies or {}) do
        if Actor.isActive(e) and (e.maxHp - e.hp) >= 16 then
            return true
        end
    end
    return false
end

EnemyAI.register("mystic", {
    initialize = function(ctx, enemy)
        enemy.mysLast, enemy.mysPrev = nil, nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 40 and "attack_debuff" or "buff")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.mysPrev, enemy.mysLast = enemy.mysLast, executed.id
        if anyAllyNeedsHeal(ctx) and not (enemy.mysLast == "heal" and enemy.mysPrev == "heal") then
            selectIntent(enemy, "heal")
            return
        end
        local roll = rollMove(ctx, 100)
        if roll >= 40 and not (enemy.mysLast == "buff" and enemy.mysPrev == "buff") then
            selectIntent(enemy, "buff")
        elseif not (enemy.mysLast == "attack_debuff" and enemy.mysPrev == "attack_debuff") then
            selectIntent(enemy, "attack_debuff")
        else
            selectIntent(enemy, "buff")
        end
    end,
})

-- 25. Taskmaster (`taskmaster`)
EnemyAI.register("taskmaster", {
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        selectIntent(enemy, "scouring_whip")
    end,
    afterAction = function(ctx, enemy)
        rollMove(ctx, 100)
        selectIntent(enemy, "scouring_whip")
    end,
})

-- 26. Book of Stabbing (`book_of_stabbing`)
EnemyAI.register("book_of_stabbing", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "painful_stabs", 1, enemy, true)
    end,
    initialize = function(ctx, enemy)
        enemy.stabCount = 1
        enemy.bosLast, enemy.bosPrev = nil, nil
        local roll = rollMove(ctx, 100)
        if roll < 15 then
            selectIntent(enemy, "single_stab")
        else
            enemy.stabCount = enemy.stabCount + 1
            local intent = selectIntent(enemy, "multi_stab")
            if intent.effects and intent.effects[1] then
                intent.effects[1].times = enemy.stabCount
            end
        end
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.bosPrev, enemy.bosLast = enemy.bosLast, executed.id
        local roll = rollMove(ctx, 100)
        local useSingle = (roll < 15 and enemy.bosLast ~= "single_stab")
            or (enemy.bosLast == "multi_stab" and enemy.bosPrev == "multi_stab")
        if useSingle then
            selectIntent(enemy, "single_stab")
        else
            enemy.stabCount = (enemy.stabCount or 1) + 1
            local intent = selectIntent(enemy, "multi_stab")
            if intent.effects and intent.effects[1] then
                intent.effects[1].times = enemy.stabCount
            end
        end
    end,
})

-- 27. Gremlin Leader (`gremlin_leader`)
local function countLivingMinions(ctx, leader)
    local n = 0
    for _, e in ipairs(ctx.enemies or {}) do
        if e ~= leader and Actor.isActive(e) then
            n = n + 1
        end
    end
    return n
end

local function gremlinLeaderChoose(ctx, enemy)
    local minions = countLivingMinions(ctx, enemy)
    local roll = rollMove(ctx, 100)
    local last = enemy.glLast
    if minions == 0 then
        if roll < 75 and last ~= "rally" then
            selectIntent(enemy, "rally")
        else
            selectIntent(enemy, "stab")
        end
    elseif minions == 1 then
        if roll < 50 then
            selectIntent(enemy, last ~= "rally" and "rally" or "encourage")
        else
            selectIntent(enemy, last ~= "encourage" and "encourage" or "stab")
        end
    else
        if roll < 66 and last ~= "encourage" then
            selectIntent(enemy, "encourage")
        else
            selectIntent(enemy, last ~= "stab" and "stab" or "encourage")
        end
    end
end

EnemyAI.register("gremlin_leader", {
    initialize = function(ctx, enemy)
        enemy.glLast = nil
        gremlinLeaderChoose(ctx, enemy)
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.glLast = executed.id
        gremlinLeaderChoose(ctx, enemy)
    end,
})

-- 28. Bronze Automaton (`automaton`) & Bronze Orb (`bronze_orb`)
local AUTOMATON_CYCLE = { "flail", "boost", "flail", "boost", "hyper_beam", "stunned" }

EnemyAI.register("automaton", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "artifact", 3, enemy, true)
    end,
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.autoStep = 0
        selectIntent(enemy, "spawn_orbs")
    end,
    afterAction = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.autoStep = (enemy.autoStep or 0) % #AUTOMATON_CYCLE + 1
        selectIntent(enemy, AUTOMATON_CYCLE[enemy.autoStep])
    end,
})

EnemyAI.register("bronze_orb", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "minion", 1, enemy, true)
    end,
    initialize = function(ctx, enemy)
        enemy.orbUsedStasis = false
        enemy.orbLast, enemy.orbPrev = nil, nil
        local roll = rollMove(ctx, 100)
        if roll < 75 then
            selectIntent(enemy, "stasis")
        else
            selectIntent(enemy, "support_beam")
        end
    end,
    beforeAction = function(_, enemy, executed)
        if executed.id == "stasis" then
            enemy.orbUsedStasis = true
        end
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.orbPrev, enemy.orbLast = enemy.orbLast, executed.id
        local roll = rollMove(ctx, 100)
        if not enemy.orbUsedStasis and roll >= 25 then
            selectIntent(enemy, "stasis")
        elseif roll < 70 and not (enemy.orbLast == "support_beam" and enemy.orbPrev == "support_beam") then
            selectIntent(enemy, "support_beam")
        elseif not (enemy.orbLast == "beam" and enemy.orbPrev == "beam") then
            selectIntent(enemy, "beam")
        else
            selectIntent(enemy, "support_beam")
        end
    end,
})

-- 29. The Champ (`champ`)
EnemyAI.register("champ", {
    initialize = function(ctx, enemy)
        enemy.champTurns = 0
        enemy.champEnraged = false
        enemy.champForgeCount = 0
        enemy.champLast = nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 40 and "face_slap" or "heavy_slash")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.champTurns = (enemy.champTurns or 0) + 1
        enemy.champLast = executed.id
        if enemy.hp < enemy.maxHp / 2 and not enemy.champEnraged then
            enemy.champEnraged = true
            enemy.champExecTurn = 0
            selectIntent(enemy, "anger")
            return
        end
        if enemy.champEnraged then
            enemy.champExecTurn = (enemy.champExecTurn or 0) + 1
            if enemy.champExecTurn % 3 == 1 then
                selectIntent(enemy, "execute")
                return
            end
        end
        if enemy.champTurns % 4 == 0 then
            selectIntent(enemy, "taunt")
            return
        end
        local roll = rollMove(ctx, 100)
        if roll < 15 and enemy.champForgeCount < 2 and enemy.champLast ~= "defensive_stance" then
            enemy.champForgeCount = enemy.champForgeCount + 1
            selectIntent(enemy, "defensive_stance")
        elseif roll < 30 and enemy.champLast ~= "gloat" then
            selectIntent(enemy, "gloat")
        elseif roll < 55 and enemy.champLast ~= "face_slap" then
            selectIntent(enemy, "face_slap")
        else
            selectIntent(enemy, "heavy_slash")
        end
    end,
})

-- 30. The Collector (`collector`) & Torch Head (`torch_head`)
EnemyAI.register("collector", {
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.collTurns = 0
        enemy.collDebuffed = false
        enemy.collLast, enemy.collPrev = nil, nil
        selectIntent(enemy, "spawn")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.collTurns = (enemy.collTurns or 0) + 1
        enemy.collPrev, enemy.collLast = enemy.collLast, executed.id
        if enemy.collTurns >= 3 and not enemy.collDebuffed then
            enemy.collDebuffed = true
            selectIntent(enemy, "mega_debuff")
            return
        end
        local minions = countLivingMinions(ctx, enemy)
        local roll = rollMove(ctx, 100)
        if roll < 25 and minions < 2 then
            selectIntent(enemy, "spawn")
        elseif roll < 70 and not (enemy.collLast == "fireball" and enemy.collPrev == "fireball") then
            selectIntent(enemy, "fireball")
        elseif enemy.collLast ~= "buff" then
            selectIntent(enemy, "buff")
        else
            selectIntent(enemy, "fireball")
        end
    end,
})

EnemyAI.register("torch_head", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "minion", 1, enemy, true)
    end,
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        selectIntent(enemy, "tackle")
    end,
    afterAction = function(ctx, enemy)
        rollMove(ctx, 100)
        selectIntent(enemy, "tackle")
    end,
})

-- =========================================================================
-- Act 3 Enemy AI Handlers (The Beyond)
-- =========================================================================

-- 31. Darkling (`darkling`)
EnemyAI.register("darkling", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "life_link", 1, enemy, true)
    end,
    initialize = function(ctx, enemy)
        enemy.darkLast, enemy.darkPrev = nil, nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 50 and "harden" or "nip")
    end,
    afterAction = function(ctx, enemy, executed)
        if enemy.halfDead then
            if executed.id == "regrow" then
                selectIntent(enemy, "reincarnate")
            else
                enemy.halfDead = false
                enemy.hp = max(1, floor(enemy.maxHp / 2))
                emitFeedback(ctx, "enemy_revive", { enemy = enemy.id, hp = enemy.hp })
                selectIntent(enemy, "nip")
            end
            return
        end
        enemy.darkPrev, enemy.darkLast = enemy.darkLast, executed.id
        local roll = rollMove(ctx, 100)
        if roll < 40 and enemy.darkLast ~= "harden" then
            selectIntent(enemy, "harden")
        elseif roll < 70 and enemy.darkLast ~= "chomp" then
            selectIntent(enemy, "chomp")
        elseif not (enemy.darkLast == "nip" and enemy.darkPrev == "nip") then
            selectIntent(enemy, "nip")
        else
            selectIntent(enemy, "chomp")
        end
    end,
})

-- 32. Orb Walker (`orb_walker`)
EnemyAI.register("orb_walker", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "ritual", 3, enemy, true)
    end,
    initialize = function(ctx, enemy)
        enemy.owLast, enemy.owPrev = nil, nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 60 and "laser" or "claw")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.owPrev, enemy.owLast = enemy.owLast, executed.id
        local roll = rollMove(ctx, 100)
        if roll < 60 and not (enemy.owLast == "laser" and enemy.owPrev == "laser") then
            selectIntent(enemy, "laser")
        elseif not (enemy.owLast == "claw" and enemy.owPrev == "claw") then
            selectIntent(enemy, "claw")
        else
            selectIntent(enemy, "laser")
        end
    end,
    endRound = function(ctx, enemy)
        if Actor.isActive(enemy) and Actor.getStatus(enemy, "ritual") > 0 then
            Actor.applyStatus(ctx, enemy, "strength", Actor.getStatus(enemy, "ritual"), enemy, true)
        end
    end,
})

-- 33. Exploder (`exploder`)
EnemyAI.register("exploder", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "explosive", 3, enemy, true)
    end,
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.expTurn = 1
        selectIntent(enemy, "slam")
    end,
    afterAction = function(ctx, enemy, executed)
        if executed.id == "wait" and Actor.getStatus(enemy, "explosive") <= 1 then
            if Actor.isActive(ctx.player) then
                Actor.dealDamage(ctx, enemy, ctx.player, 30, true, { allowDeadSource = true, reason = "explode" })
            end
            enemy.hp = 0
            emitFeedback(ctx, "enemy_exploded", { enemy = enemy.id, damage = 30 })
            return
        end
        enemy.expTurn = (enemy.expTurn or 1) + 1
        local left = Actor.reduceStatus(ctx, enemy, "explosive", 1)
        if left <= 1 or enemy.expTurn >= 3 then
            selectIntent(enemy, "explode")
        else
            selectIntent(enemy, "slam")
        end
    end,
})

-- 34. Repulsor (`repulsor`)
EnemyAI.register("repulsor", {
    initialize = function(ctx, enemy)
        enemy.repLast = nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 80 and "repulse" or "bash")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.repLast = executed.id
        local roll = rollMove(ctx, 100)
        if roll < 80 or enemy.repLast == "bash" then
            selectIntent(enemy, "repulse")
        else
            selectIntent(enemy, "bash")
        end
    end,
})

-- 35. Spiker (`spiker`)
EnemyAI.register("spiker", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "thorns", 3, enemy, true)
    end,
    initialize = function(ctx, enemy)
        enemy.spikerBuffs = 0
        enemy.spikerLast = nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 50 and "cut" or "spike")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.spikerLast = executed.id
        if executed.id == "spike" then
            enemy.spikerBuffs = (enemy.spikerBuffs or 0) + 1
        end
        local roll = rollMove(ctx, 100)
        if (enemy.spikerBuffs or 0) >= 6 or (roll < 50 and enemy.spikerLast ~= "cut") then
            selectIntent(enemy, "cut")
        else
            selectIntent(enemy, "spike")
        end
    end,
})

-- 36. Spire Growth (`spire_growth`)
EnemyAI.register("spire_growth", {
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.sgLast, enemy.sgPrev = nil, nil
        selectIntent(enemy, "constrict")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.sgPrev, enemy.sgLast = enemy.sgLast, executed.id
        if Actor.getStatus(ctx.player, "constricted") == 0 and enemy.sgLast ~= "constrict" then
            local roll = rollMove(ctx, 100)
            if roll < 50 then
                selectIntent(enemy, "constrict")
                return
            end
        end
        local roll = rollMove(ctx, 100)
        if roll < 50 and not (enemy.sgLast == "quick_tackle" and enemy.sgPrev == "quick_tackle") then
            selectIntent(enemy, "quick_tackle")
        elseif not (enemy.sgLast == "smash" and enemy.sgPrev == "smash") then
            selectIntent(enemy, "smash")
        else
            selectIntent(enemy, "quick_tackle")
        end
    end,
})

-- 37. Transient (`transient`)
EnemyAI.register("transient", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "shifting", 1, enemy, true)
        Actor.applyStatus(ctx, enemy, "fading", 5, enemy, true)
    end,
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.transTurn = 0
        local intent = selectIntent(enemy, "attack")
        if intent.effects and intent.effects[1] then
            intent.effects[1].value = 30
        end
    end,
    afterAction = function(ctx, enemy)
        enemy.transTurn = (enemy.transTurn or 0) + 1
        local left = Actor.reduceStatus(ctx, enemy, "fading", 1)
        if left <= 0 then
            enemy.hp = 0
            emitFeedback(ctx, "enemy_faded", { enemy = enemy.id })
            return
        end
        local intent = selectIntent(enemy, "attack")
        if intent.effects and intent.effects[1] then
            intent.effects[1].value = 30 + enemy.transTurn * 10
        end
    end,
})

-- 38. The Maw (`maw`)
EnemyAI.register("maw", {
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.mawTurn = 1
        selectIntent(enemy, "roar")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.mawTurn = (enemy.mawTurn or 1) + 1
        local roll = rollMove(ctx, 100)
        if executed.id == "roar" or executed.id == "drool" then
            if roll < 50 then
                selectIntent(enemy, "slam")
            else
                local intent = selectIntent(enemy, "nom")
                if intent.effects and intent.effects[1] then
                    intent.effects[1].times = max(1, floor(enemy.mawTurn / 2))
                end
            end
        else
            selectIntent(enemy, "drool")
        end
    end,
})

-- 39. Writhing Mass (`writhing_mass`)
local function writhingChoose(ctx, enemy, allowImplant)
    local roll = rollMove(ctx, 100)
    local last = enemy.wmLast
    if allowImplant and not enemy.wmImplanted and roll < 10 and last ~= "implant" then
        selectIntent(enemy, "implant")
    elseif roll < 30 and last ~= "strong_strike" then
        selectIntent(enemy, "strong_strike")
    elseif roll < 55 and last ~= "multi_strike" then
        selectIntent(enemy, "multi_strike")
    elseif roll < 80 and last ~= "flail" then
        selectIntent(enemy, "flail")
    else
        selectIntent(enemy, last ~= "wither" and "wither" or "flail")
    end
end

EnemyAI.register("writhing_mass", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "reactive", 1, enemy, true)
        Actor.applyStatus(ctx, enemy, "malleable", 3, enemy, true)
    end,
    initialize = function(ctx, enemy)
        enemy.wmImplanted = false
        enemy.wmLast = nil
        writhingChoose(ctx, enemy, false)
    end,
    hpLost = function(ctx, enemy, before, damageCall)
        if damageCall and enemy.hp > 0 and enemy.hp < before then
            writhingChoose(ctx, enemy, true)
            emitFeedback(ctx, "enemy_reactive_reroll", { enemy = enemy.id })
        end
    end,
    beforeAction = function(_, enemy, executed)
        if executed.id == "implant" then
            enemy.wmImplanted = true
        end
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.wmLast = executed.id
        writhingChoose(ctx, enemy, true)
    end,
})

-- 40. Giant Head (`giant_head`)
EnemyAI.register("giant_head", {
    preBattle = function(ctx, enemy)
        enemy.statuses.slow = 0
    end,
    initialize = function(ctx, enemy)
        enemy.ghCount = 4
        enemy.ghTimeStacks = 0
        enemy.ghLast, enemy.ghPrev = nil, nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 50 and "glare" or "count")
    end,
    onCardPlayed = function(ctx, enemy)
        if Actor.isActive(enemy) and enemy.statuses.slow ~= nil then
            enemy.statuses.slow = (enemy.statuses.slow or 0) + 1
        end
    end,
    endRound = function(_, enemy)
        if Actor.isActive(enemy) and enemy.statuses.slow ~= nil then
            enemy.statuses.slow = 0
        end
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.ghPrev, enemy.ghLast = enemy.ghLast, executed.id
        enemy.ghCount = (enemy.ghCount or 4) - 1
        if enemy.ghCount <= 0 then
            local dmg = math.min(60, 30 + (enemy.ghTimeStacks or 0) * 5)
            enemy.ghTimeStacks = (enemy.ghTimeStacks or 0) + 1
            local intent = selectIntent(enemy, "it_is_time")
            if intent.effects and intent.effects[1] then
                intent.effects[1].value = dmg
            end
            return
        end
        local roll = rollMove(ctx, 100)
        if roll < 50 and not (enemy.ghLast == "glare" and enemy.ghPrev == "glare") then
            selectIntent(enemy, "glare")
        elseif not (enemy.ghLast == "count" and enemy.ghPrev == "count") then
            selectIntent(enemy, "count")
        else
            selectIntent(enemy, "glare")
        end
    end,
})

-- 41. Nemesis (`nemesis`)
EnemyAI.register("nemesis", {
    initialize = function(ctx, enemy)
        enemy.nemTurn = 1
        enemy.nemLast, enemy.nemPrev = nil, nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 50 and "attack" or "debuff")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.nemTurn = (enemy.nemTurn or 1) + 1
        enemy.nemPrev, enemy.nemLast = enemy.nemLast, executed.id
        if enemy.nemTurn % 2 == 0 then
            Actor.applyStatus(ctx, enemy, "intangible", 1, enemy, true)
        end
        local roll = rollMove(ctx, 100)
        if roll < 30 and enemy.nemLast ~= "scythe" then
            selectIntent(enemy, "scythe")
        elseif roll < 65 and not (enemy.nemLast == "attack" and enemy.nemPrev == "attack") then
            selectIntent(enemy, "attack")
        elseif enemy.nemLast ~= "debuff" then
            selectIntent(enemy, "debuff")
        else
            selectIntent(enemy, "attack")
        end
    end,
})

-- 42. Reptomancer (`reptomancer`) & Dagger (`dagger`)
EnemyAI.register("reptomancer", {
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.repLast = nil
        selectIntent(enemy, "summon")
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.repLast = executed.id
        local daggers = countLivingMinions(ctx, enemy)
        local roll = rollMove(ctx, 100)
        if roll < 33 and daggers < 4 and enemy.repLast ~= "summon" then
            selectIntent(enemy, "summon")
        elseif roll < 67 then
            selectIntent(enemy, "snake_strike")
        else
            selectIntent(enemy, enemy.repLast ~= "big_bite" and "big_bite" or "snake_strike")
        end
    end,
})

EnemyAI.register("dagger", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "minion", 1, enemy, true)
    end,
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        selectIntent(enemy, "wound")
    end,
    afterAction = function(ctx, enemy, executed)
        rollMove(ctx, 100)
        if executed.id == "wound" then
            selectIntent(enemy, "explode")
        else
            selectIntent(enemy, "wound")
        end
    end,
})

-- 43. Awakened One (`awakened_one`)
EnemyAI.register("awakened_one", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "regenerate_monster", 10, enemy, true)
        Actor.applyStatus(ctx, enemy, "curiosity", 1, enemy, true)
        Actor.applyStatus(ctx, enemy, "unawakened", 1, enemy, true)
    end,
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        enemy.aoPhase = 1
        enemy.aoLast, enemy.aoPrev = nil, nil
        selectIntent(enemy, "slash")
    end,
    onCardPlayed = function(ctx, enemy, cardDef)
        if Actor.isActive(enemy) and cardDef.type == "power" and Actor.getStatus(enemy, "curiosity") > 0 then
            Actor.applyStatus(ctx, enemy, "strength", Actor.getStatus(enemy, "curiosity"), enemy, true)
        end
    end,
    afterAction = function(ctx, enemy, executed)
        if executed.id == "rebirth" then
            enemy.aoPhase = 2
            enemy.halfDead = false
            enemy.hp = enemy.maxHp
            Actor.removeStatus(ctx, enemy, "unawakened")
            Actor.removeStatus(ctx, enemy, "curiosity")
            Actor.clearDebuffs(ctx, enemy)
            emitFeedback(ctx, "enemy_revive", { enemy = enemy.id, phase = 2, hp = enemy.hp })
            selectIntent(enemy, "dark_echo")
            return
        end
        enemy.aoPrev, enemy.aoLast = enemy.aoLast, executed.id
        local roll = rollMove(ctx, 100)
        if enemy.aoPhase == 1 then
            if roll < 25 and enemy.aoLast ~= "soul_strike" then
                selectIntent(enemy, "soul_strike")
            elseif not (enemy.aoLast == "slash" and enemy.aoPrev == "slash") then
                selectIntent(enemy, "slash")
            else
                selectIntent(enemy, "soul_strike")
            end
        else
            if roll < 50 and not (enemy.aoLast == "sludge" and enemy.aoPrev == "sludge") then
                selectIntent(enemy, "sludge")
            elseif not (enemy.aoLast == "tackle" and enemy.aoPrev == "tackle") then
                selectIntent(enemy, "tackle")
            else
                selectIntent(enemy, "sludge")
            end
        end
    end,
})

-- 44. Time Eater (`time_eater`)
EnemyAI.register("time_eater", {
    preBattle = function(ctx, enemy)
        enemy.statuses.time_warp = 0
    end,
    initialize = function(ctx, enemy)
        enemy.teUsedHaste = false
        enemy.teLast, enemy.tePrev = nil, nil
        local roll = rollMove(ctx, 100)
        selectIntent(enemy, roll < 45 and "reverberate" or "head_slam")
    end,
    onCardPlayed = function(ctx, enemy)
        if not Actor.isActive(enemy) or enemy.statuses.time_warp == nil then
            return
        end
        local c = (enemy.statuses.time_warp or 0) + 1
        if c >= 12 then
            enemy.statuses.time_warp = 0
            Actor.applyStatus(ctx, enemy, "strength", 2, enemy, true)
            ctx.forceEndPlayerTurn = true
            emitFeedback(ctx, "time_warp_triggered", { enemy = enemy.id })
        else
            enemy.statuses.time_warp = c
        end
    end,
    afterAction = function(ctx, enemy, executed)
        enemy.tePrev, enemy.teLast = enemy.teLast, executed.id
        if not enemy.teUsedHaste and enemy.hp < enemy.maxHp / 2 then
            enemy.teUsedHaste = true
            selectIntent(enemy, "haste")
            return
        end
        local roll = rollMove(ctx, 100)
        if roll < 45 and not (enemy.teLast == "reverberate" and enemy.tePrev == "reverberate") then
            selectIntent(enemy, "reverberate")
        elseif roll < 80 and enemy.teLast ~= "head_slam" then
            selectIntent(enemy, "head_slam")
        elseif enemy.teLast ~= "ripple" then
            selectIntent(enemy, "ripple")
        else
            selectIntent(enemy, "reverberate")
        end
    end,
})

-- 45. Donu & Deca (`donu`, `deca`)
local function selectFirstExisting(enemy, primary, fallback)
    for _, intent in ipairs(enemy.intents or {}) do
        if intent.id == primary then
            selectIntent(enemy, primary)
            return
        end
    end
    selectIntent(enemy, fallback)
end

EnemyAI.register("donu", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "artifact", 2, enemy, true)
    end,
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        selectFirstExisting(enemy, "circle", "circle_of_power")
    end,
    afterAction = function(ctx, enemy, executed)
        rollMove(ctx, 100)
        if executed.id == "beam" then
            selectFirstExisting(enemy, "circle", "circle_of_power")
        else
            selectIntent(enemy, "beam")
        end
    end,
})

EnemyAI.register("deca", {
    preBattle = function(ctx, enemy)
        Actor.applyStatus(ctx, enemy, "artifact", 2, enemy, true)
    end,
    initialize = function(ctx, enemy)
        rollMove(ctx, 100)
        selectIntent(enemy, "beam")
    end,
    afterAction = function(ctx, enemy, executed)
        rollMove(ctx, 100)
        if executed.id == "beam" then
            selectFirstExisting(enemy, "square", "square_of_protection")
        else
            selectIntent(enemy, "beam")
        end
    end,
})

local ENEMY_ID_ALIASES = {
    dagger = "snake_dagger",
}

-- Complete Act 1-3 encounter definitions (matches data/enemies.json + data/catalogs/sts1-acts234.json).
EnemyAI.ENCOUNTERS = {
    -- Act 1 Bosses
    ["Slime Boss"] = { id = "slime_boss", tier = "boss", act = 1, enemies = { "slime_boss" } },
    ["Hexaghost"] = { id = "hexaghost", tier = "boss", act = 1, enemies = { "hexaghost" } },
    ["The Guardian"] = { id = "guardian", tier = "boss", act = 1, enemies = { "guardian" } },
    -- Act 2 Weak
    ["Spheric Guardian"] = { id = "spheric_guardian", tier = "normal", act = 2, enemies = { "spheric_guardian" } },
    ["Chosen"] = { id = "chosen", tier = "normal", act = 2, enemies = { "chosen" } },
    ["Shell Parasite"] = { id = "shelled_parasite", tier = "normal", act = 2, enemies = { "shelled_parasite" } },
    ["3 Byrds"] = { id = "three_byrds", tier = "normal", act = 2, enemies = { "byrd", "byrd", "byrd" } },
    ["2 Thieves"] = { id = "two_thieves", tier = "normal", act = 2, enemies = { "looter", "mugger" } },
    -- Act 2 Hard
    ["Chosen and Byrds"] = { id = "chosen_and_byrds", tier = "normal", act = 2, enemies = { "byrd", "chosen" } },
    ["Sentry and Sphere"] = { id = "sentry_and_sphere", tier = "normal", act = 2, enemies = { "sentry", "spheric_guardian" } },
    ["Snake Plant"] = { id = "snake_plant", tier = "normal", act = 2, enemies = { "snake_plant" } },
    ["Snecko"] = { id = "snecko", tier = "normal", act = 2, enemies = { "snecko" } },
    ["Centurion and Healer"] = { id = "centurion_and_healer", tier = "normal", act = 2, enemies = { "centurion", "mystic" } },
    ["Cultist and Chosen"] = { id = "cultist_and_chosen", tier = "normal", act = 2, enemies = { "raven_adept", "chosen" } },
    ["3 Cultists"] = { id = "three_cultists", tier = "normal", act = 2, enemies = { "raven_adept", "raven_adept", "raven_adept" } },
    ["Shelled Parasite and Fungi"] = { id = "shelled_parasite_and_fungi", tier = "normal", act = 2, enemies = { "shelled_parasite", "fungi_beast" } },
    -- Act 2 Elites
    ["Gremlin Leader"] = { id = "gremlin_leader", tier = "elite", act = 2, enemies = { "mad_gremlin", "sneaky_gremlin", "gremlin_leader" } },
    ["Slavers"] = { id = "slavers", tier = "elite", act = 2, enemies = { "blue_guard", "taskmaster", "red_guard" } },
    ["Book of Stabbing"] = { id = "book_of_stabbing", tier = "elite", act = 2, enemies = { "book_of_stabbing" } },
    -- Act 2 Bosses
    ["Automaton"] = { id = "automaton", tier = "boss", act = 2, enemies = { "automaton" } },
    ["Collector"] = { id = "collector", tier = "boss", act = 2, enemies = { "collector" } },
    ["Champ"] = { id = "champ", tier = "boss", act = 2, enemies = { "champ" } },
    -- Act 3 Weak
    ["3 Darklings"] = { id = "three_darklings", tier = "normal", act = 3, enemies = { "darkling", "darkling", "darkling" } },
    ["Orb Walker"] = { id = "orb_walker", tier = "normal", act = 3, enemies = { "orb_walker" } },
    ["3 Shapes"] = { id = "three_shapes", tier = "normal", act = 3, shapePool = { "exploder", "repulsor", "spiker" }, shapeCount = 3 },
    -- Act 3 Hard
    ["Spire Growth"] = { id = "spire_growth", tier = "normal", act = 3, enemies = { "spire_growth" } },
    ["Transient"] = { id = "transient", tier = "normal", act = 3, enemies = { "transient" } },
    ["4 Shapes"] = { id = "four_shapes", tier = "normal", act = 3, shapePool = { "exploder", "repulsor", "spiker" }, shapeCount = 4 },
    ["Maw"] = { id = "maw", tier = "normal", act = 3, enemies = { "maw" } },
    ["Sphere and 2 Shapes"] = { id = "sphere_and_shapes", tier = "normal", act = 3, enemies = { "spheric_guardian", "repulsor", "spiker" } },
    ["Jaw Worm Horde"] = { id = "jaw_worm_horde", tier = "normal", act = 3, enemies = { "jaw_worm", "jaw_worm", "jaw_worm" }, hardMode = true },
    ["Writhing Mass"] = { id = "writhing_mass", tier = "normal", act = 3, enemies = { "writhing_mass" } },
    -- Act 3 Elites
    ["Giant Head"] = { id = "giant_head", tier = "elite", act = 3, enemies = { "giant_head" } },
    ["Nemesis"] = { id = "nemesis", tier = "elite", act = 3, enemies = { "nemesis" } },
    ["Reptomancer"] = { id = "reptomancer", tier = "elite", act = 3, enemies = { "dagger", "reptomancer", "dagger" } },
    -- Act 3 Bosses
    ["Awakened One"] = { id = "awakened_one", tier = "boss", act = 3, enemies = { "raven_adept", "raven_adept", "awakened_one" } },
    ["Time Eater"] = { id = "time_eater", tier = "boss", act = 3, enemies = { "time_eater" } },
    ["Donu and Deca"] = { id = "donu_and_deca", tier = "boss", act = 3, enemies = { "deca", "donu" } },
    -- Event special encounters
    ["2 Orb Walkers"] = { id = "two_orb_walkers", tier = "normal", act = 3, enemies = { "orb_walker", "orb_walker" } },
    ["3 Fungi Beasts"] = { id = "three_fungi", tier = "normal", act = 1, enemies = { "fungi_beast", "fungi_beast", "fungi_beast" } },
    ["Masked Bandits"] = { id = "masked_bandits", tier = "normal", act = 2, enemies = { "looter", "mugger", "red_guard" } },
}

-- Resolve an enemy definition from catalog or built-in EnemyAI.DEFS, applying Ascension A2-A9 scaling when requested.
local function deepCopy(v)
    if type(v) ~= "table" then
        return v
    end
    local out = {}
    for k, val in pairs(v) do
        out[k] = deepCopy(val)
    end
    return out
end

function EnemyAI.resolveDef(catalog, enemyId, ascension)
    if type(enemyId) == "table" then
        return enemyId
    end
    local resolvedId = ENEMY_ID_ALIASES[enemyId] or enemyId
    local base = nil
    for _, src in ipairs({ catalog, DataEnemies }) do
        if type(src) == "table" then
            if src.byId and src.byId[resolvedId] and src.byId[resolvedId].intents then
                base = src.byId[resolvedId]
                break
            elseif type(src.enemies) == "table" then
                for _, e in ipairs(src.enemies) do
                    if e.id == resolvedId and e.intents then
                        base = e
                        break
                    end
                end
                if base then break end
            end
        end
    end
    if not base then
        return {
            id = enemyId, name = enemyId, hp = 40,
            intents = { { id = "strike", kind = "attack", effects = { { op = "damage", value = 8 } } } },
        }
    end
    local asc = ascension or 0
    if asc < 2 then
        return base
    end
    -- Apply A2/A3/A4 damage scaling (+1/+2/+3) and A7/A8/A9 HP scaling (+5%/+8%/+10%).
    local scaled = deepCopy(base)
    local tier = scaled.tier or "normal"
    local hpMult = 1.0
    if tier == "boss" and asc >= 9 then hpMult = 1.10
    elseif tier == "elite" and asc >= 8 then hpMult = 1.08
    elseif tier == "normal" and asc >= 7 then hpMult = 1.05
    end
    if hpMult > 1.0 then
        if scaled.hpRange then
            scaled.hpRange.min = floor(scaled.hpRange.min * hpMult + 0.5)
            scaled.hpRange.max = floor(scaled.hpRange.max * hpMult + 0.5)
        elseif scaled.hp then
            scaled.hp = floor(scaled.hp * hpMult + 0.5)
        end
    end
    local dmgBonus = 0
    if tier == "boss" and asc >= 4 then dmgBonus = 2
    elseif tier == "elite" and asc >= 3 then dmgBonus = 2
    elseif tier == "normal" and asc >= 2 then dmgBonus = 1
    end
    if dmgBonus > 0 then
        for _, intent in ipairs(scaled.intents or {}) do
            for _, eff in ipairs(intent.effects or {}) do
                if eff.op == "damage" or eff.op == "enemyVampireDamage" then
                    eff.value = (eff.value or 0) + dmgBonus
                end
            end
        end
    end
    return scaled
end

function EnemyAI.resolveEncounter(catalog, encounterId)
    if type(encounterId) == "table" then
        return encounterId
    end
    if type(catalog) == "table" and catalog.encounters and catalog.encounters[encounterId] then
        return catalog.encounters[encounterId]
    end
    if EnemyAI.ENCOUNTERS[encounterId] then
        return EnemyAI.ENCOUNTERS[encounterId]
    end
    for _, enc in pairs(EnemyAI.ENCOUNTERS) do
        if enc.id == encounterId then
            return enc
        end
    end
    return nil
end

-- Handle enemy fatal/death special rules: Darkling Life Link, Awakened One Rebirth, Bronze Orb Stasis return, Minion flee.
function EnemyAI.onEnemyFatal(ctx, enemy)
    if not enemy or enemy.isPlayer then
        return false
    end
    -- Awakened One Phase 1 -> Phase 2 rebirth
    if Actor.getStatus(enemy, "unawakened") > 0 and not enemy.halfDead then
        enemy.halfDead = true
        enemy.hp = 0
        selectIntent(enemy, "rebirth")
        emitFeedback(ctx, "enemy_interrupt", { enemy = enemy.id, intent = "rebirth" })
        return true
    end
    -- Darkling Life Link: enter halfDead regrow unless all living Darklings are now down.
    if Actor.getStatus(enemy, "life_link") > 0 and not enemy.halfDead then
        local otherAlive = false
        for _, e in ipairs(ctx.enemies or {}) do
            if e ~= enemy and Actor.getStatus(e, "life_link") > 0 and e.hp > 0 then
                otherAlive = true
                break
            end
        end
        if otherAlive then
            enemy.halfDead = true
            enemy.hp = 0
            selectIntent(enemy, "regrow")
            emitFeedback(ctx, "enemy_interrupt", { enemy = enemy.id, intent = "regrow" })
            return true
        else
            -- All Darklings are down: clear halfDead on all so combat ends cleanly.
            for _, e in ipairs(ctx.enemies or {}) do
                if Actor.getStatus(e, "life_link") > 0 then
                    e.halfDead = false
                end
            end
        end
    end
    return false
end

function EnemyAI.onEnemyDied(ctx, enemy)
    if not enemy or enemy.isPlayer then
        return
    end
    -- Bronze Orb Stasis: return stolen card to hand (or discard if hand full).
    if enemy.stasisCard then
        local card = enemy.stasisCard
        enemy.stasisCard = nil
        if #ctx.hand < (ctx.maxHand or 10) then
            ctx.hand[#ctx.hand + 1] = card
        else
            ctx.discard[#ctx.discard + 1] = card
        end
        emitFeedback(ctx, "stasis_returned", { enemy = enemy.id, cardId = card.cardId or card.id })
    end
    -- If a non-minion boss/elite dies, all remaining minions flee immediately.
    if Actor.getStatus(enemy, "minion") == 0 then
        local nonMinionAlive = false
        for _, e in ipairs(ctx.enemies or {}) do
            if Actor.isActive(e) and Actor.getStatus(e, "minion") == 0 then
                nonMinionAlive = true
                break
            end
        end
        if not nonMinionAlive then
            for _, e in ipairs(ctx.enemies or {}) do
                if Actor.isActive(e) and Actor.getStatus(e, "minion") > 0 then
                    e.escaped = true
                    emitFeedback(ctx, "enemy_fled", { enemy = e.id })
                end
            end
        end
    end
end

-- Policy alias routing for compiled data_enemies.lua (`kind = "act2" | "act3" | "act3_boss"`).
local POLICY_ALIASES = {
    sphere = "spheric_guardian",
    book = "book_of_stabbing",
    orb = "bronze_orb",
    leader = "gremlin_leader",
    parasite = "shelled_parasite",
    snake = "snake_plant",
    dagger = "dagger",
}

-- Dispatcher API
local function handlerFor(enemy)
    if not (enemy and enemy.ai) then
        return nil
    end
    local kind = enemy.ai.kind
    local policy = enemy.ai.policy
    if kind == "reptomancer" and policy == "dagger" then
        return REGISTRY.dagger
    end
    if kind and REGISTRY[kind] then
        return REGISTRY[kind]
    end
    if policy then
        local resolved = POLICY_ALIASES[policy] or policy
        if REGISTRY[resolved] then
            return REGISTRY[resolved]
        end
    end
    return nil
end

function EnemyAI.currentIntent(enemy)
    if not enemy or not enemy.intents or #enemy.intents == 0 then
        return nil
    end
    return enemy.intents[enemy.intentIndex or 1] or enemy.intents[1]
end

function EnemyAI.prepare(ctx, enemy)
    local h = handlerFor(enemy)
    if h and h.prepare then
        h.prepare(ctx, enemy)
    end
end

function EnemyAI.preBattle(ctx, enemy)
    local h = handlerFor(enemy)
    if h and h.preBattle then
        h.preBattle(ctx, enemy)
    end
end

function EnemyAI.initialize(ctx, enemy)
    local h = handlerFor(enemy)
    if h and h.initialize then
        h.initialize(ctx, enemy)
    else
        enemy.intentIndex = 1
    end
end

function EnemyAI.beforeAction(ctx, enemy, executed)
    local h = handlerFor(enemy)
    if h and h.beforeAction then
        h.beforeAction(ctx, enemy, executed)
    end
end

function EnemyAI.afterEffects(ctx, enemy, executed)
    local h = handlerFor(enemy)
    if h and h.afterEffects then
        h.afterEffects(ctx, enemy, executed)
    end
end

function EnemyAI.afterAction(ctx, enemy, executed)
    local h = handlerFor(enemy)
    if h and h.afterAction then
        h.afterAction(ctx, enemy, executed)
    elseif enemy.intents and #enemy.intents > 0 then
        enemy.intentIndex = (enemy.intentIndex or 1) % #enemy.intents + 1
    end
end

function EnemyAI.hpLost(ctx, enemy, before, damageCall)
    local h = handlerFor(enemy)
    if h and h.hpLost then
        h.hpLost(ctx, enemy, before, damageCall)
    end
end

function EnemyAI.onCardPlayed(ctx, cardDef)
    for _, enemy in ipairs(ctx.enemies or {}) do
        local h = handlerFor(enemy)
        if h and h.onCardPlayed then
            h.onCardPlayed(ctx, enemy, cardDef)
        end
    end
end

function EnemyAI.flush(ctx, actingSource)
    for _, enemy in ipairs(ctx.enemies or {}) do
        local h = handlerFor(enemy)
        if h and h.flush then
            h.flush(ctx, enemy, actingSource)
        end
    end
end

function EnemyAI.endRound(ctx)
    for _, enemy in ipairs(ctx.enemies or {}) do
        local h = handlerFor(enemy)
        if h and h.endRound then
            h.endRound(ctx, enemy)
        end
    end
end

return EnemyAI

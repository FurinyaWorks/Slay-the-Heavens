-- Potion catalog lookup, target validation, execution, Sacred Bark doubling,
-- and Fairy in a Bottle passive revival.

local Rng = require("domain.rng")
local Actor = require("domain.actor")
-- @FEATURE_START:ineffaCharacter
local Orbs = require("domain.orbs")
-- @FEATURE_END:ineffaCharacter
local Effects = require("domain.effects")

local DataPotions = require("content.data_potions")

local Potions = {}

local floor = math.floor
local max = math.max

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

local function hasSacredBark(ctx)
    return hasRelic(ctx, "sacred_bark")
end

local function hasMarkOfBloom(ctx)
    return hasRelic(ctx, "mark_of_the_bloom") or hasRelic(ctx, "mark_of_bloom")
end

function Potions.lookup(catalog, id)
    if type(id) == "table" then
        return id
    end
    local sources = { catalog, DataPotions }
    for _, src in ipairs(sources) do
        if type(src) == "table" then
            if src.byId and src.byId[id] then
                return src.byId[id]
            end
            if src[id] and type(src[id]) == "table" then
                return src[id]
            end
            if type(src.potions) == "table" then
                for _, p in ipairs(src.potions) do
                    if p.id == id then
                        return p
                    end
                end
            end
        end
    end
    return nil
end

-- Return deterministic sorted potion ID pool available for `character` ("ironclad" | "defect").
function Potions.poolForCharacter(catalog, character)
    local role = character or "ironclad"
    local src = catalog or DataPotions
    local out = {}
    if type(src) == "table" and type(src.byClass) == "table" then
        for _, id in ipairs(src.byClass.shared or {}) do
            out[#out + 1] = id
        end
        for _, id in ipairs(src.byClass[role] or {}) do
            out[#out + 1] = id
        end
        table.sort(out)
    end
    return out
end

-- Exact STS1 ordered 33-entry potion pool (matches baseline abyss_potion_random.lua).
local SOURCE_IRONCLAD_POOL = {
    { "BloodPotion", "blood_potion", "common" },
    { "ElixirPotion", "elixir", "uncommon" },
    { "HeartOfIron", "heart_of_iron", "rare" },
    { "Block Potion", "block_potion", "common" },
    { "Dexterity Potion", "dexterity_potion", "common" },
    { "Energy Potion", "energy_potion", "common" },
    { "Explosive Potion", "explosive_potion", "common" },
    { "Fire Potion", "fire_potion", "common" },
    { "Strength Potion", "strength_potion", "common" },
    { "Swift Potion", "swift_potion", "common" },
    { "Weak Potion", "weak_potion", "common" },
    { "FearPotion", "fear_potion", "common" },
    { "AttackPotion", "attack_potion", "common" },
    { "SkillPotion", "skill_potion", "common" },
    { "PowerPotion", "power_potion", "common" },
    { "ColorlessPotion", "colorless_potion", "common" },
    { "SurgePotion", "flex_potion", "common" },
    { "SpeedPotion", "speed_potion", "common" },
    { "BlessingOfTheForge", "blessing_of_the_forge", "common" },
    { "Regen Potion", "regen_potion", "uncommon" },
    { "Ancient Potion", "ancient_potion", "uncommon" },
    { "LiquidBronze", "liquid_bronze", "uncommon" },
    { "SwapBrew", "swap_brew", "uncommon" },
    { "EssenceOfSteel", "essence_of_steel", "uncommon" },
    { "DuplicationPotion", "duplication_potion", "uncommon" },
    { "DistilledChaos", "distilled_chaos", "uncommon" },
    { "LiquidMemories", "liquid_memories", "uncommon" },
    { "RavenPotion", "raven_potion", "rare" },
    { "Fruit Juice", "fruit_juice", "rare" },
    { "SneckoOil", "snecko_oil", "rare" },
    { "FairyPotion", "fairy_in_a_bottle", "rare" },
    { "SmokeBomb", "smoke_bomb", "rare" },
    { "EntropicBrew", "entropic_brew", "rare" },
}

-- @FEATURE_START:ineffaCharacter
local SOURCE_DEFECT_CLASS = {
    { "FocusPotion", "focus_potion", "common" },
    { "PotionOfCapacity", "potion_of_capacity", "uncommon" },
    { "EssenceOfDarkness", "essence_of_darkness", "rare" },
}
-- @FEATURE_END:ineffaCharacter

function Potions.sourcePool(character)
    local entries = SOURCE_IRONCLAD_POOL
-- @FEATURE_START:ineffaCharacter
    local role = character or "ironclad"
    if role == "defect" then
        entries = {}
        for _, e in ipairs(SOURCE_DEFECT_CLASS) do entries[#entries + 1] = e end
        for i = 4, #SOURCE_IRONCLAD_POOL do entries[#entries + 1] = SOURCE_IRONCLAD_POOL[i] end
    end
-- @FEATURE_END:ineffaCharacter
    local out = {}
    for i = 1, #entries do
        local e = entries[i]
        out[i] = { sourceId = e[1], id = e[2], rarity = e[3], sourceIndex = i - 1 }
    end
    return out
end

function Potions.sampleSource(rng, character, opts)
    opts = opts or {}
    local entries = Potions.sourcePool(character)
    local wanted = opts.rarity
    if not wanted then
        local roll = rng and Rng.randomIntBetween(rng, 0, 99) or 0
        wanted = roll < 65 and "common" or (roll < 90 and "uncommon" or "rare")
    end
    local function pickIdx()
        return rng and (Rng.randomIntBetween(rng, 0, #entries - 1) + 1) or 1
    end
    local idx = pickIdx()
    if opts.limited or opts.excludeFruitJuice then
        repeat
            idx = pickIdx()
        until entries[idx].rarity == wanted and entries[idx].sourceId ~= "Fruit Juice"
    else
        while entries[idx].rarity ~= wanted do
            idx = pickIdx()
        end
    end
    return entries[idx]
end

-- Roll a random potion using exact STS1 rarity weights (65% common, 25% uncommon, 10% rare) and full-33 rejection sampling.
function Potions.rollRandom(rng, _catalog, character, opts)
    local selected = Potions.sampleSource(rng, character, opts)
    return selected.id, selected.rarity
end

function Potions.needsTarget(def)
    return def ~= nil and (def.targetPolicy == "enemy_one" or def.target == "enemy")
end

function Potions.potency(ctx, baseValue, scalable)
    if scalable == false or type(baseValue) ~= "number" then
        return baseValue
    end
    return hasSacredBark(ctx) and (baseValue * 2) or baseValue
end

function Potions.canUse(ctx, slotIdx, targetIdx)
    if not ctx or ctx.phase ~= "player" then
        return false, "not_player_turn"
    end
    local slots = ctx.potionSlots or 3
    if type(slotIdx) ~= "number" or slotIdx % 1 ~= 0 or slotIdx < 1 or slotIdx > slots then
        return false, "invalid_potion_slot"
    end
    local id = ctx.potions and ctx.potions[slotIdx]
    if not id then
        return false, "empty_potion_slot"
    end
    local def = Potions.lookup(ctx.potionCatalog, id)
    if not def then
        return false, "unknown_potion"
    end
    if def.passiveOnly or id == "fairy_in_a_bottle" then
        return false, "passive_potion"
    end
    if id == "smoke_bomb" and ctx.tier == "boss" then
        return false, "cannot_escape_boss"
    end
    if Potions.needsTarget(def) then
        if targetIdx == nil then
            return false, "target_required"
        end
        local enemy = ctx.enemies and ctx.enemies[targetIdx]
        if not Actor.isActive(enemy) then
            return false, "invalid_target"
        end
    end
    return true
end

local function scaleEffect(ctx, eff)
    local copy = {}
    for k, v in pairs(eff) do
        copy[k] = v
    end
    -- Potions dealing damage/block bypass Strength/Dexterity/Weak/Frail (fixed = true).
    if copy.op == "damage" or copy.op == "damageAll" or copy.op == "block" then
        copy.fixed = true
    end
    if not copy.noScale and type(copy.value) == "number" and copy.value > 0 then
        copy.value = Potions.potency(ctx, copy.value, true)
    end
    return copy
end

-- Execute a potion from slotIdx during combat.
function Potions.use(ctx, slotIdx, targetIdx)
    local ok, reason = Potions.canUse(ctx, slotIdx, targetIdx)
    if not ok then
        return false, reason
    end
    local id = ctx.potions[slotIdx]
    local def = Potions.lookup(ctx.potionCatalog, id)
    local target = Potions.needsTarget(def) and ctx.enemies[targetIdx] or ctx.player

    -- Consume slot before executing effects (Entropic Brew refills empty slots including this one).
    ctx.potions[slotIdx] = nil
    ctx:emit("potion_used", { slot = slotIdx, id = id, target = target and target.id or nil })

    for _, rawEff in ipairs(def.effects or {}) do
        local eff = scaleEffect(ctx, rawEff)
        local handled = false
-- @FEATURE_START:ineffaCharacter
        if eff.op == "essenceOfDarkness" or eff.op == "channelDarkAllSlots" then
            local o = Orbs.ensure(ctx)
            local total = (o.slots or 0) * (eff.value or 1)
            for _ = 1, total do
                Orbs.channel(ctx, "dark")
            end
            handled = true
        elseif eff.op == "classPotion" then
            if eff.kind == "focus" then
                Actor.applyStatus(ctx, ctx.player, "focus", eff.value or 2, ctx.player)
            elseif eff.kind == "capacity" then
                Orbs.increaseSlots(ctx, eff.value or 2)
            elseif eff.kind == "darkness" then
                local o = Orbs.ensure(ctx)
                for _ = 1, (o.slots or 0) * (eff.value or 1) do
                    Orbs.channel(ctx, "dark")
                end
            end
            handled = true
        end
-- @FEATURE_END:ineffaCharacter
        if not handled then
            if eff.op == "generatePotions" then
                if not hasRelic(ctx, "sozu") then
                    local rng = ctx.potionRng or ctx.rng
                    local cap = ctx.potionSlots or 3
                    local role = ctx.character or "ironclad"
-- @FEATURE_START:ineffaCharacter
                    if not ctx.character and ctx.orbs and ctx.orbs.enabled then
                        role = "defect"
                    end
-- @FEATURE_END:ineffaCharacter
                    for s = 1, cap do
                        if not ctx.potions[s] then
                            ctx.potions[s] = Potions.rollRandom(rng, ctx.potionCatalog, role, { excludeFruitJuice = true })
                        end
                    end
                end
            else
                eff.feedbackSource = id
                Effects.applyOne(ctx, eff, ctx.player, target)
            end
        end
    end

    if ctx.bus then
        ctx.bus:emit("after_potion_used", { slot = slotIdx, id = id, def = def })
    end
    return true
end

-- Execute outside-combat potions (Blood Potion, Fruit Juice, Entropic Brew).
function Potions.useOutsideCombat(run, slotIdx)
    local slots = run.potionSlots or 3
    if type(slotIdx) ~= "number" or slotIdx % 1 ~= 0 or slotIdx < 1 or slotIdx > slots then
        return false, "invalid_potion_slot"
    end
    local id = run.potions and run.potions[slotIdx]
    if not id then
        return false, "empty_potion_slot"
    end
    local def = Potions.lookup(run.potionCatalog, id)
    if not def then
        return false, "unknown_potion"
    end
    if not def.usableOutsideCombat and id ~= "blood_potion" and id ~= "fruit_juice" and id ~= "entropic_brew" then
        return false, "combat_only_potion"
    end
    run.potions[slotIdx] = nil
    local blockedHeal = hasMarkOfBloom(run)
    if id == "blood_potion" then
        local pct = Potions.potency(run, 20, true)
        local heal = max(1, floor(run.maxHp * pct / 100.0 + 0.5))
        if not blockedHeal then
            run.hp = math.min(run.maxHp, run.hp + heal)
        end
    elseif id == "fruit_juice" then
        local gain = Potions.potency(run, 5, true)
        run.maxHp = run.maxHp + gain
        if not blockedHeal then
            run.hp = math.min(run.maxHp, run.hp + gain)
        end
    elseif id == "entropic_brew" then
        if not hasRelic(run, "sozu") then
            local rng = run.streams and run.streams.potionRng or run.rng
            for s = 1, slots do
                if not run.potions[s] then
                    run.potions[s] = Potions.rollRandom(rng, run.potionCatalog, run.character or "ironclad")
                end
            end
        end
    end
    -- Toy Ornithopter heals 5 HP on any potion use (including outside combat).
    if hasRelic(run, "toy_ornithopter") and not blockedHeal then
        run.hp = math.min(run.maxHp, run.hp + 5)
    end
    return true
end

-- Passive Fairy in a Bottle check on fatal player damage.
function Potions.tryFairyRevive(ctx)
    if not ctx or not ctx.potions or hasMarkOfBloom(ctx) then
        return false
    end
    local slots = ctx.potionSlots or 3
    for s = 1, slots do
        if ctx.potions[s] == "fairy_in_a_bottle" then
            ctx.potions[s] = nil
            local pct = Potions.potency(ctx, 30, true)
            local hp = max(1, floor(ctx.player.maxHp * pct / 100.0))
            ctx.player.hp = hp
            ctx:emit("revive", { source = "fairy_in_a_bottle", slot = s, hp = hp })
            return true
        end
    end
    return false
end

return Potions

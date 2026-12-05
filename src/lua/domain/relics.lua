-- Declarative Relic registry hooking cleanly into combat EventBus.
-- Covers Phase 1 starting relics (Burning Blood, Cracked Core) and core combat relics,
-- structured as an extensible hook table for effortless Phase 2 expansion to all 160 relics.

local Actor = require("domain.actor")
-- @FEATURE_START:ineffaCharacter
local Orbs = require("domain.orbs")
-- @FEATURE_END:ineffaCharacter
local Rng = require("domain.rng")

local DataRelics = require("content.data_relics")

local Relics = {}

local floor = math.floor

-- Declarative registry: id -> { hooks = { [eventName] = fn(ctx, payload, counterTable) }, energyBonus?, ... }
local REGISTRY = {}

function Relics.register(id, spec)
    assert(type(id) == "string" and type(spec) == "table", "invalid relic spec")
    spec.id = id
    REGISTRY[id] = spec
end

function Relics.get(id)
    return REGISTRY[id]
end

function Relics.lookup(catalog, id)
    if type(id) == "table" then
        return id
    end
    local sources = { catalog, DataRelics }
    for _, src in ipairs(sources) do
        if type(src) == "table" then
            if src.byId and src.byId[id] then
                return src.byId[id]
            end
            if src[id] and type(src[id]) == "table" then
                return src[id]
            end
            if type(src.relics) == "table" then
                for _, r in ipairs(src.relics) do
                    if r.id == id then
                        return r
                    end
                end
            end
        end
    end
    return REGISTRY[id]
end

function Relics.owns(ctx, id)
    for _, r in ipairs(ctx.relics or {}) do
        local rid = type(r) == "table" and r.id or r
        if rid == id then
            return true
        end
    end
    return false
end

-- Helper to count passive per-turn energy bonuses from boss relics.
function Relics.passiveEnergyBonus(ctx)
    local bonus = 0
    for _, r in ipairs(ctx.relics or {}) do
        local rid = type(r) == "table" and r.id or r
        local spec = REGISTRY[rid]
        if spec and spec.energyBonus then
            if type(spec.energyBonus) == "function" then
                bonus = bonus + spec.energyBonus(ctx)
            else
                bonus = bonus + spec.energyBonus
            end
        end
    end
    return bonus
end

-- Attach all owned relics to combat's EventBus.
function Relics.attachAll(ctx)
    if not ctx or not ctx.bus then
        return
    end
    ctx.relicCounters = ctx.relicCounters or {}
    ctx.relicCombat = ctx.relicCombat or {
        attackPlayedLastTurn = false,
        attacksThisTurn = 0,
        skillsThisTurn = 0,
    }
    for _, r in ipairs(ctx.relics or {}) do
        local rid = type(r) == "table" and r.id or r
        local spec = REGISTRY[rid]
        if spec and spec.hooks then
            for eventName, fn in pairs(spec.hooks) do
                ctx.bus:on(eventName, function(payload)
                    return fn(ctx, payload)
                end, { priority = spec.priority or 10, owner = "relic:" .. rid })
            end
        end
    end
end

-- =========================================================================
-- Built-in Phase 1 Starting & Core Combat Relics
-- =========================================================================

-- Starting Relics
Relics.register("burning_blood", {
    name = "燃烧之血",
    hooks = {
        on_victory = function(ctx)
            if Actor.isActive(ctx.player) then
                Actor.heal(ctx, ctx.player, 6, "burning_blood")
            end
        end,
    },
})

Relics.register("black_blood", {
    name = "黑血",
    hooks = {
        on_victory = function(ctx)
            if Actor.isActive(ctx.player) then
                Actor.heal(ctx, ctx.player, 12, "black_blood")
            end
        end,
    },
})

-- @FEATURE_START:ineffaCharacter
Relics.register("cracked_core", {
    name = "破损核心",
    hooks = {
        battle_start = function(ctx)
            Orbs.channel(ctx, "lightning")
        end,
    },
})

Relics.register("frozen_core", {
    name = "冰冻核心",
    hooks = {
        player_end_turn = function(ctx)
            local o = ctx.orbs
            if o and #o.balls < o.slots then
                Orbs.channel(ctx, "frost")
            end
        end,
    },
})
-- @FEATURE_END:ineffaCharacter

-- Battle-Start Stat & Block Relics
Relics.register("vajra", {
    name = "金刚杵",
    hooks = {
        battle_start = function(ctx)
            Actor.applyStatus(ctx, ctx.player, "strength", 1, ctx.player)
        end,
    },
})

Relics.register("oddly_smooth_stone", {
    name = "意外光滑的石头",
    hooks = {
        battle_start = function(ctx)
            Actor.applyStatus(ctx, ctx.player, "dexterity", 1, ctx.player)
        end,
    },
})

Relics.register("anchor", {
    name = "船锚",
    hooks = {
        battle_start = function(ctx)
            Actor.gainBlock(ctx, ctx.player, 10, true)
        end,
    },
})

Relics.register("horn_cleat", {
    name = "羊角系缆柱",
    hooks = {
        player_turn_start = function(ctx)
            if ctx.turn == 2 then
                Actor.gainBlock(ctx, ctx.player, 14, true)
            end
        end,
    },
})

Relics.register("captains_wheel", {
    name = "船长舵轮",
    hooks = {
        player_turn_start = function(ctx)
            if ctx.turn == 3 then
                Actor.gainBlock(ctx, ctx.player, 18, true)
            end
        end,
    },
})

Relics.register("lantern", {
    name = "灯笼",
    hooks = {
        player_turn_start = function(ctx)
            if ctx.turn == 1 then
                ctx:gainEnergy(1, "lantern")
            end
        end,
    },
})

Relics.register("bag_of_preparation", {
    name = "准备背包",
    hooks = {
        player_turn_start_post_draw = function(ctx)
            if ctx.turn == 1 then
                ctx:drawCards(2)
            end
        end,
    },
})

Relics.register("akabeko", {
    name = "赤牛",
    hooks = {
        battle_start = function(ctx)
            Actor.applyStatus(ctx, ctx.player, "vigor", 8, ctx.player)
        end,
    },
})

Relics.register("bag_of_marbles", {
    name = "弹珠袋",
    hooks = {
        battle_start = function(ctx)
            for _, enemy in ipairs(ctx.enemies or {}) do
                if Actor.isActive(enemy) then
                    Actor.applyStatus(ctx, enemy, "vulnerable", 1, ctx.player, false)
                end
            end
        end,
    },
})

Relics.register("blood_vial", {
    name = "血瓶",
    hooks = {
        battle_start = function(ctx)
            Actor.heal(ctx, ctx.player, 2, "blood_vial")
        end,
    },
})

Relics.register("pantograph", {
    name = "缩放仪",
    hooks = {
        battle_start = function(ctx)
            if ctx.tier == "boss" then
                Actor.heal(ctx, ctx.player, 25, "pantograph")
            end
        end,
    },
})

Relics.register("bronze_scales", {
    name = "铜鳞",
    hooks = {
        battle_start = function(ctx)
            Actor.applyStatus(ctx, ctx.player, "thorns", 3, ctx.player)
        end,
    },
})

Relics.register("thread_and_needle", {
    name = "针线",
    hooks = {
        battle_start = function(ctx)
            Actor.applyStatus(ctx, ctx.player, "plated_armor", 4, ctx.player)
        end,
    },
})

Relics.register("fossilized_helix", {
    name = "化石螺旋",
    hooks = {
        battle_start = function(ctx)
            Actor.applyStatus(ctx, ctx.player, "buffer", 1, ctx.player)
        end,
    },
})

-- @FEATURE_START:ineffaCharacter
-- Ineffa (Defect) Core Relics
Relics.register("data_disk", {
    name = "数据磁盘",
    hooks = {
        battle_start = function(ctx)
            Actor.applyStatus(ctx, ctx.player, "focus", 1, ctx.player)
        end,
    },
})

Relics.register("runic_capacitor", {
    name = "符文电容",
    hooks = {
        player_turn_start = function(ctx)
            if ctx.turn == 1 and ctx.orbs then
                Orbs.increaseSlots(ctx, 3)
            end
        end,
    },
})

Relics.register("inserter", {
    name = "机械臂",
    hooks = {
        player_turn_start = function(ctx)
            local c = (ctx.relicCounters.inserter or 0) + 1
            if c >= 2 then
                ctx.relicCounters.inserter = 0
                if ctx.orbs then
                    Orbs.increaseSlots(ctx, 1)
                end
            else
                ctx.relicCounters.inserter = c
            end
        end,
    },
})

Relics.register("emotion_chip", {
    name = "情感芯片",
    hooks = {
        hp_lost = function(ctx, payload)
            if payload.target == ctx.player and payload.amount > 0 then
                ctx.relicCombat.emotionChipPulse = true
            end
        end,
        player_turn_start = function(ctx)
            if ctx.relicCombat.emotionChipPulse then
                ctx.relicCombat.emotionChipPulse = nil
                if ctx.orbs then
                    Orbs.impulse(ctx)
                end
            end
        end,
    },
})

Relics.register("gold_plated_cables", { name = "镀金电缆", hooks = {} })
-- @FEATURE_END:ineffaCharacter

-- End-of-Turn & Turn-Cycle Relics
Relics.register("orichalcum", {
    name = "奥利哈钢",
    hooks = {
        player_end_turn = function(ctx)
            if Actor.isActive(ctx.player) and (ctx.player.block or 0) == 0 then
                Actor.gainBlock(ctx, ctx.player, 6, true)
            end
        end,
    },
})

Relics.register("happy_flower", {
    name = "开心小花",
    hooks = {
        player_turn_start = function(ctx)
            local c = (ctx.relicCounters.happy_flower or 0) + 1
            if c >= 3 then
                ctx.relicCounters.happy_flower = 0
                ctx:gainEnergy(1, "happy_flower")
            else
                ctx.relicCounters.happy_flower = c
            end
        end,
    },
})

Relics.register("art_of_war", {
    name = "孙子兵法",
    hooks = {
        player_turn_start = function(ctx)
            if ctx.turn > 1 and not ctx.relicCombat.attackPlayedLastTurn then
                ctx:gainEnergy(1, "art_of_war")
            end
            ctx.relicCombat.attackPlayedLastTurn = false
        end,
        on_card_played = function(ctx, payload)
            if payload.def and payload.def.type == "attack" then
                ctx.relicCombat.attackPlayedLastTurn = true
            end
        end,
    },
})

-- Counter & Card-Play Relics
Relics.register("pen_nib", {
    name = "钢笔尖",
    hooks = {
        battle_start = function(ctx)
            if (ctx.relicCounters.pen_nib or 0) == 9 then
                Actor.applyStatus(ctx, ctx.player, "pen_nib", 1, ctx.player)
            end
        end,
        on_card_played = function(ctx, payload)
            if payload.def and payload.def.type == "attack" then
                if Actor.getStatus(ctx.player, "pen_nib") > 0 then
                    ctx.relicCombat.consumePenNib = true
                end
                local c = ((ctx.relicCounters.pen_nib or 0) + 1) % 10
                ctx.relicCounters.pen_nib = c
            end
        end,
        after_card_played = function(ctx)
            if ctx.relicCombat.consumePenNib then
                ctx.relicCombat.consumePenNib = nil
                Actor.removeStatus(ctx, ctx.player, "pen_nib")
            end
            if (ctx.relicCounters.pen_nib or 0) == 9 and Actor.getStatus(ctx.player, "pen_nib") == 0 then
                Actor.applyStatus(ctx, ctx.player, "pen_nib", 1, ctx.player)
            end
        end,
    },
})

Relics.register("nunchaku", {
    name = "双截棍",
    hooks = {
        on_card_played = function(ctx, payload)
            if payload.def and payload.def.type == "attack" then
                local c = ((ctx.relicCounters.nunchaku or 0) + 1) % 10
                ctx.relicCounters.nunchaku = c
                if c == 0 then
                    ctx:gainEnergy(1, "nunchaku")
                end
            end
        end,
    },
})

Relics.register("shuriken", {
    name = "手里剑",
    hooks = {
        player_turn_start = function(ctx)
            ctx.relicCounters.shuriken = 0
            ctx.relicCombat.shurikenTrigger = nil
        end,
        on_victory = function(ctx)
            ctx.relicCounters.shuriken = -1
        end,
        on_card_played = function(ctx, payload)
            if payload.def and payload.def.type == "attack" then
                local c = ((ctx.relicCounters.shuriken or 0) + 1) % 3
                ctx.relicCounters.shuriken = c
                if c == 0 then
                    ctx.relicCombat.shurikenTrigger = true
                end
            end
        end,
        after_card_played = function(ctx)
            if ctx.relicCombat.shurikenTrigger then
                ctx.relicCombat.shurikenTrigger = nil
                Actor.applyStatus(ctx, ctx.player, "strength", 1, ctx.player)
            end
        end,
    },
})

Relics.register("kunai", {
    name = "苦无",
    hooks = {
        player_turn_start = function(ctx)
            ctx.relicCounters.kunai = 0
            ctx.relicCombat.kunaiTrigger = nil
        end,
        on_victory = function(ctx)
            ctx.relicCounters.kunai = -1
        end,
        on_card_played = function(ctx, payload)
            if payload.def and payload.def.type == "attack" then
                local c = ((ctx.relicCounters.kunai or 0) + 1) % 3
                ctx.relicCounters.kunai = c
                if c == 0 then
                    ctx.relicCombat.kunaiTrigger = true
                end
            end
        end,
        after_card_played = function(ctx)
            if ctx.relicCombat.kunaiTrigger then
                ctx.relicCombat.kunaiTrigger = nil
                Actor.applyStatus(ctx, ctx.player, "dexterity", 1, ctx.player)
            end
        end,
    },
})

Relics.register("ornamental_fan", {
    name = "折扇",
    hooks = {
        player_turn_start = function(ctx)
            ctx.relicCounters.ornamental_fan = 0
            ctx.relicCombat.fanTrigger = nil
        end,
        on_victory = function(ctx)
            ctx.relicCounters.ornamental_fan = -1
        end,
        on_card_played = function(ctx, payload)
            if payload.def and payload.def.type == "attack" then
                local c = ((ctx.relicCounters.ornamental_fan or 0) + 1) % 3
                ctx.relicCounters.ornamental_fan = c
                if c == 0 then
                    ctx.relicCombat.fanTrigger = true
                end
            end
        end,
        after_card_played = function(ctx)
            if ctx.relicCombat.fanTrigger then
                ctx.relicCombat.fanTrigger = nil
                Actor.gainBlock(ctx, ctx.player, 4, true)
            end
        end,
    },
})

Relics.register("letter_opener", {
    name = "拆信刀",
    hooks = {
        player_turn_start = function(ctx)
            ctx.relicCounters.letter_opener = 0
            ctx.relicCombat.letterOpenerTrigger = nil
        end,
        on_victory = function(ctx)
            ctx.relicCounters.letter_opener = -1
        end,
        on_card_played = function(ctx, payload)
            if payload.def and payload.def.type == "skill" then
                local c = ((ctx.relicCounters.letter_opener or 0) + 1) % 3
                ctx.relicCounters.letter_opener = c
                if c == 0 then
                    ctx.relicCombat.letterOpenerTrigger = true
                end
            end
        end,
        after_card_played = function(ctx)
            if ctx.relicCombat.letterOpenerTrigger then
                ctx.relicCombat.letterOpenerTrigger = nil
                for _, enemy in ipairs(ctx.enemies or {}) do
                    if Actor.isActive(enemy) then
                        Actor.dealDamage(ctx, ctx.player, enemy, 5, true, { reason = "letter_opener" })
                    end
                end
            end
        end,
    },
})

Relics.register("ink_bottle", {
    name = "墨水瓶",
    hooks = {
        on_card_played = function(ctx)
            local c = ((ctx.relicCounters.ink_bottle or 0) + 1) % 10
            ctx.relicCounters.ink_bottle = c
            if c == 0 then
                ctx:enqueueBottom({ op = "draw", value = 1, source = ctx.player })
            end
        end,
    },
})

-- HP / Incoming Damage / Survival Relics
local function syncRedSkull(ctx)
    local p = ctx.player
    local bloodied = p.hp <= p.maxHp / 2.0
    if bloodied and not ctx.relicCombat.redSkullActive then
        ctx.relicCombat.redSkullActive = true
        Actor.applyStatus(ctx, p, "strength", 3, p)
    elseif not bloodied and ctx.relicCombat.redSkullActive then
        ctx.relicCombat.redSkullActive = false
        Actor.applyStatus(ctx, p, "strength", -3, p)
    end
end

Relics.register("red_skull", {
    name = "红头骨",
    hooks = {
        battle_start = syncRedSkull,
        hp_lost = function(ctx, payload)
            if payload.target == ctx.player then
                syncRedSkull(ctx)
            end
        end,
        after_heal = function(ctx, payload)
            if payload.target == ctx.player then
                syncRedSkull(ctx)
            end
        end,
    },
})

Relics.register("centennial_puzzle", {
    name = "百年积木",
    hooks = {
        hp_lost = function(ctx, payload)
            if payload.target == ctx.player and payload.amount > 0 and not ctx.relicCombat.centennialUsed then
                ctx.relicCombat.centennialUsed = true
                ctx:enqueueTop({ op = "draw", value = 3, source = ctx.player })
            end
        end,
    },
})

Relics.register("torii", {
    name = "鸟居",
    priority = 5,
    hooks = {
        modify_hp_loss = function(ctx, payload)
            if payload.target == ctx.player and payload.isAttack and payload.amount >= 2 and payload.amount <= 5 then
                payload.amount = 1
            end
        end,
    },
})

Relics.register("tungsten_rod", {
    name = "钨合金棍",
    priority = 6,
    hooks = {
        modify_hp_loss = function(ctx, payload)
            if payload.target == ctx.player and payload.amount > 0 then
                payload.amount = payload.amount - 1
            end
        end,
    },
})

Relics.register("meat_on_the_bone", {
    name = "带骨肉",
    hooks = {
        on_victory = function(ctx)
            if Actor.isActive(ctx.player) and ctx.player.hp <= ctx.player.maxHp / 2.0 then
                Actor.heal(ctx, ctx.player, 12, "meat_on_the_bone")
            end
        end,
    },
})

Relics.register("lizard_tail", {
    name = "蜥蜴尾巴",
    priority = 20, -- after Fairy in a Bottle (priority 10)
    hooks = {
        on_fatal_damage = function(ctx, payload)
            if payload.revived or payload.target ~= ctx.player then
                return
            end
            if ctx.relicCounters.lizard_tail_used then
                return
            end
            ctx.relicCounters.lizard_tail_used = true
            local healAmt = math.max(1, floor(ctx.player.maxHp * 0.5))
            ctx.player.hp = healAmt
            payload.revived = true
            ctx:emit("revive", { source = "lizard_tail", hp = ctx.player.hp })
        end,
    },
})

-- Pre-battle Enemy-Modifying Relics
Relics.register("neows_lament", {
    name = "涅奥的悲恸",
    hooks = {
        pre_battle = function(ctx)
            local left = ctx.relicCounters.neows_lament
            if left == nil then
                left = 3
            end
            if left > 0 then
                ctx.relicCounters.neows_lament = left - 1
                for _, enemy in ipairs(ctx.enemies or {}) do
                    enemy.hp = 1
                    ctx:emit("relic_hp_set", { relic = "neows_lament", target = enemy.id, hp = 1 })
                end
            end
        end,
    },
})

Relics.register("preserved_insect", {
    name = "昆虫标本",
    hooks = {
        pre_battle = function(ctx)
            if ctx.tier == "elite" then
                for _, enemy in ipairs(ctx.enemies or {}) do
                    local cap = floor(Rng.float32(Rng.float32(enemy.maxHp) * Rng.float32(0.75)))
                    if enemy.hp > cap then
                        enemy.hp = cap
                        ctx:emit("relic_hp_set", { relic = "preserved_insect", target = enemy.id, hp = enemy.hp })
                    end
                end
            end
        end,
    },
})

-- Energy Boss Relics
Relics.register("philosophers_stone", {
    name = "贤者之石",
    energyBonus = 1,
    hooks = {
        pre_battle = function(ctx)
            for _, enemy in ipairs(ctx.enemies or {}) do
                if Actor.isActive(enemy) then
                    Actor.applyStatus(ctx, enemy, "strength", 1, enemy, true)
                end
            end
        end,
    },
})

for _, id in ipairs({ "coffee_dripper", "cursed_key", "ectoplasm", "sozu", "busted_crown", "fusion_hammer", "velvet_choker", "runic_dome" }) do
    Relics.register(id, { energyBonus = 1, hooks = {} })
end

Relics.register("slavers_collar", {
    name = "奴隶贩子项圈",
    energyBonus = function(ctx)
        return (ctx.tier == "elite" or ctx.tier == "boss") and 1 or 0
    end,
    hooks = {},
})

Relics.register("arena_collar", {
    name = "奴隶贩子项圈",
    energyBonus = function(ctx)
        return (ctx.tier == "elite" or ctx.tier == "boss") and 1 or 0
    end,
    hooks = {},
})

Relics.register("mark_of_pain", {
    name = "苦痛印记",
    energyBonus = 1,
    hooks = {
        battle_start = function(ctx)
            if ctx.createCard and ctx.draw then
                for _ = 1, 2 do
                    local pos = Rng.randomInt(ctx.shuffleRng or ctx.rng, #ctx.draw) + 1
                    table.insert(ctx.draw, pos, ctx:createCard("wound"))
                end
            end
        end,
    },
})

-- =========================================================================
-- Phase 2 Full Act 1-3 Combat & Run Lifecycle Relics
-- =========================================================================

-- @FEATURE_START:ineffaCharacter
-- Ineffa (Defect) additional relics
Relics.register("symbiotic_virus", {
    name = "共生病毒",
    hooks = {
        battle_start = function(ctx)
            Orbs.channel(ctx, "dark")
        end,
    },
})

Relics.register("nuclear_battery", {
    name = "核能电池",
    hooks = {
        battle_start = function(ctx)
            Orbs.channel(ctx, "plasma")
        end,
    },
})
-- @FEATURE_END:ineffaCharacter

-- Combat Start / Turn Start / End of Turn Relics
Relics.register("clockwork_souvenir", {
    name = "发条纪念品",
    hooks = {
        battle_start = function(ctx)
            Actor.applyStatus(ctx, ctx.player, "artifact", 1, ctx.player)
        end,
    },
})

Relics.register("sling", {
    name = "勇气投石索",
    hooks = {
        battle_start = function(ctx)
            if ctx.tier == "elite" then
                Actor.applyStatus(ctx, ctx.player, "strength", 2, ctx.player)
            end
        end,
    },
})

Relics.register("du_vu_doll", {
    name = "巫毒娃娃",
    hooks = {
        battle_start = function(ctx)
            local curses = 0
            for _, pile in ipairs({ ctx.draw, ctx.hand, ctx.discard }) do
                for _, c in ipairs(pile or {}) do
                    local cid = c.cardId or c.id
                    local def = ctx.cardCatalog and ctx.cardCatalog.byId and ctx.cardCatalog.byId[cid]
                    if (def and (def.type == "curse" or def.rarity == "curse"))
                        or cid == "ascenders_bane" or cid == "curse_of_the_bell" or cid == "necronomicurse" then
                        curses = curses + 1
                    end
                end
            end
            if curses > 0 then
                Actor.applyStatus(ctx, ctx.player, "strength", curses, ctx.player)
            end
        end,
    },
})

Relics.register("girya", {
    name = "壶铃",
    hooks = {
        battle_start = function(ctx)
            local lifts = ctx.relicCounters.girya or 0
            if lifts > 0 then
                Actor.applyStatus(ctx, ctx.player, "strength", lifts, ctx.player)
            end
        end,
    },
})

Relics.register("snecko_eye", {
    name = "异蛇之眼",
    drawBonus = 2,
    hooks = {
        battle_start = function(ctx)
            Actor.applyStatus(ctx, ctx.player, "confusion", 1, ctx.player)
        end,
    },
})

Relics.register("red_mask", {
    name = "红面具",
    hooks = {
        battle_start = function(ctx)
            for _, enemy in ipairs(ctx.enemies or {}) do
                if Actor.isActive(enemy) then
                    Actor.applyStatus(ctx, enemy, "weak", 1, ctx.player, false)
                end
            end
        end,
    },
})

Relics.register("gremlin_mask", {
    name = "地精面容",
    hooks = {
        battle_start = function(ctx)
            Actor.applyStatus(ctx, ctx.player, "weak", 1, ctx.player)
        end,
    },
})

Relics.register("raven_mask", {
    name = "邪教徒头套",
    hooks = {
        battle_start = function(ctx)
            ctx:emit("relic_callout", { relic = "raven_mask", text = "CAW!" })
        end,
    },
})

Relics.register("augmentation_core", {
    name = "突变核心",
    hooks = {
        battle_start = function(ctx)
            Actor.addTemporaryStrength(ctx, ctx.player, 3)
        end,
    },
})

Relics.register("ancient_tea_set", {
    name = "古茶具",
    hooks = {
        player_turn_start = function(ctx)
            if ctx.turn == 1 and ctx.relicCounters.ancient_tea_set_ready then
                ctx.relicCounters.ancient_tea_set_ready = false
                ctx:gainEnergy(2, "ancient_tea_set")
            end
        end,
    },
    onCampEnter = function(run)
        run.relicCounters.ancient_tea_set_ready = true
    end,
})

Relics.register("mercury_hourglass", {
    name = "水银沙漏",
    hooks = {
        player_turn_start = function(ctx)
            for _, enemy in ipairs(ctx.enemies or {}) do
                if Actor.isActive(enemy) then
                    Actor.dealDamage(ctx, ctx.player, enemy, 3, true, { reason = "mercury_hourglass" })
                end
            end
        end,
    },
})

Relics.register("brimstone", {
    name = "硫磺",
    hooks = {
        player_turn_start = function(ctx)
            Actor.applyStatus(ctx, ctx.player, "strength", 2, ctx.player)
            for _, enemy in ipairs(ctx.enemies or {}) do
                if Actor.isActive(enemy) then
                    Actor.applyStatus(ctx, enemy, "strength", 1, enemy, true)
                end
            end
        end,
    },
})

Relics.register("self_forming_clay", {
    name = "自成型黏土",
    hooks = {
        hp_lost = function(ctx, payload)
            if payload.target == ctx.player and payload.amount > 0 then
                Actor.applyStatus(ctx, ctx.player, "next_turn_block", 3, ctx.player)
            end
        end,
    },
})

Relics.register("runic_cube", {
    name = "符文立方",
    hooks = {
        hp_lost = function(ctx, payload)
            if payload.target == ctx.player and payload.amount > 0 then
                ctx:enqueueTop({ op = "draw", value = 1, source = ctx.player })
            end
        end,
    },
})

Relics.register("incense_burner", {
    name = "香炉",
    hooks = {
        player_turn_start = function(ctx)
            local c = ((ctx.relicCounters.incense_burner or 0) + 1) % 6
            ctx.relicCounters.incense_burner = c
            if c == 0 then
                Actor.applyStatus(ctx, ctx.player, "intangible", 1, ctx.player)
            end
        end,
    },
})

Relics.register("pocketwatch", {
    name = "怀表",
    hooks = {
        player_turn_start_post_draw = function(ctx)
            if ctx.turn > 1 and ctx.relicCombat.pocketwatchActive then
                ctx.relicCombat.pocketwatchActive = false
                ctx:drawCards(3)
            end
        end,
        player_end_turn = function(ctx)
            ctx.relicCombat.pocketwatchActive = (ctx.cardsPlayedThisTurn or 0) <= 3
        end,
    },
})

Relics.register("stone_calendar", {
    name = "石历",
    hooks = {
        player_end_turn = function(ctx)
            if ctx.turn == 7 then
                for _, enemy in ipairs(ctx.enemies or {}) do
                    if Actor.isActive(enemy) then
                        Actor.dealDamage(ctx, ctx.player, enemy, 52, true, { reason = "stone_calendar" })
                    end
                end
            end
        end,
    },
})

Relics.register("warped_tongs", {
    name = "扭曲火钳",
    hooks = {
        player_turn_start_post_draw = function(ctx)
            local cands = {}
            for _, c in ipairs(ctx.hand or {}) do
                if not c.upgraded then
                    cands[#cands + 1] = c
                end
            end
            if #cands > 0 then
                local rng = ctx.cardRandomRng or ctx.rng
                local pick = cands[rng and (Rng.randomInt(rng, #cands - 1) + 1) or 1]
                pick.upgraded = true
                pick.upgrades = (pick.upgrades or 0) + 1
            end
        end,
    },
})

Relics.register("enchiridion", {
    name = "手册",
    hooks = {
        player_turn_start_post_draw = function(ctx)
            if ctx.turn == 1 and ctx.cardPoolByType and ctx.createCard then
                local pool = ctx:cardPoolByType("power")
                if #pool > 0 then
                    local rng = ctx.cardRandomRng or ctx.rng
                    local cid = pool[rng and (Rng.randomInt(rng, #pool - 1) + 1) or 1]
                    local inst = ctx:createCard(cid, { costForTurn = 0 })
                    if #ctx.hand < (ctx.maxHand or 10) then
                        ctx.hand[#ctx.hand + 1] = inst
                    else
                        ctx.discard[#ctx.discard + 1] = inst
                    end
                end
            end
        end,
    },
})

Relics.register("toolbox", {
    name = "工具箱",
    hooks = {
        player_turn_start_post_draw = function(ctx)
            if ctx.turn == 1 and ctx.cardPoolByType and ctx.createCard then
                local pool = ctx:cardPoolByType("colorless")
                if #pool > 0 then
                    local rng = ctx.cardRandomRng or ctx.rng
                    local cid = pool[rng and (Rng.randomInt(rng, #pool - 1) + 1) or 1]
                    local inst = ctx:createCard(cid)
                    if #ctx.hand < (ctx.maxHand or 10) then
                        ctx.hand[#ctx.hand + 1] = inst
                    else
                        ctx.discard[#ctx.discard + 1] = inst
                    end
                end
            end
        end,
    },
})

Relics.register("nilrys_codex", {
    name = "尼利的宝典",
    hooks = {
        player_end_turn = function(ctx)
            if ctx.cardPoolByType and ctx.createCard then
                local pool = ctx:cardPoolByType("attack")
                if #pool > 0 then
                    local rng = ctx.cardRandomRng or ctx.rng
                    local cid = pool[rng and (Rng.randomInt(rng, #pool - 1) + 1) or 1]
                    local inst = ctx:createCard(cid)
                    local pos = Rng.randomInt(ctx.shuffleRng or ctx.rng, #ctx.draw) + 1
                    table.insert(ctx.draw, pos, inst)
                end
            end
        end,
    },
})

-- Card Play, Exhaust, Shuffle, Status & Enemy Death Relics
Relics.register("mummified_hand", {
    name = "干瘪之手",
    hooks = {
        on_card_played = function(ctx, payload)
            if payload.def and payload.def.type == "power" then
                local cands = {}
                for _, c in ipairs(ctx.hand or {}) do
                    if c ~= payload.card then
                        local effCost = c.costForTurn ~= nil and c.costForTurn or c.cost
                        if type(effCost) == "number" and effCost > 0 then
                            cands[#cands + 1] = c
                        end
                    end
                end
                if #cands > 0 then
                    local rng = ctx.cardRandomRng or ctx.rng
                    local pick = cands[rng and (Rng.randomInt(rng, #cands - 1) + 1) or 1]
                    pick.costForTurn = 0
                end
            end
        end,
    },
})

Relics.register("bird_faced_urn", {
    name = "鸟面瓮",
    hooks = {
        on_card_played = function(ctx, payload)
            if payload.def and payload.def.type == "power" then
                Actor.heal(ctx, ctx.player, 2, "bird_faced_urn")
            end
        end,
    },
})

Relics.register("orange_pellets", {
    name = "橙色药丸",
    hooks = {
        player_turn_start = function(ctx)
            ctx.relicCombat.pelletsTypes = {}
        end,
        on_card_played = function(ctx, payload)
            local t = payload.def and payload.def.type
            if t == "attack" or t == "skill" or t == "power" then
                ctx.relicCombat.pelletsTypes = ctx.relicCombat.pelletsTypes or {}
                ctx.relicCombat.pelletsTypes[t] = true
                if ctx.relicCombat.pelletsTypes.attack and ctx.relicCombat.pelletsTypes.skill and ctx.relicCombat.pelletsTypes.power then
                    ctx.relicCombat.pelletsTypes = {}
                    Actor.clearDebuffs(ctx, ctx.player)
                end
            end
        end,
    },
})

Relics.register("unceasing_top", {
    name = "永动陀螺",
    hooks = {
        after_card_played = function(ctx)
            if ctx.phase == "player" and #(ctx.hand or {}) == 0 and (#(ctx.draw or {}) + #(ctx.discard or {})) > 0
                and not (ctx.player and ctx.player.noDraw) then
                ctx:enqueueBottom({ op = "draw", value = 1, source = ctx.player })
            end
        end,
    },
})

Relics.register("charons_ashes", {
    name = "卡戎的骨灰",
    hooks = {
        on_card_exhausted = function(ctx)
            for _, enemy in ipairs(ctx.enemies or {}) do
                if Actor.isActive(enemy) then
                    Actor.dealDamage(ctx, ctx.player, enemy, 3, true, { reason = "charons_ashes" })
                end
            end
        end,
    },
})

Relics.register("dead_branch", {
    name = "枯木树枝",
    hooks = {
        on_card_exhausted = function(ctx)
            if ctx.cardPoolByType and ctx.createCard then
                local rng = ctx.cardRandomRng or ctx.rng
                local types = { "attack", "skill", "power" }
                local pool = ctx:cardPoolByType(types[rng and (Rng.randomInt(rng, 2) + 1) or 1])
                if #pool > 0 then
                    local cid = pool[rng and (Rng.randomInt(rng, #pool - 1) + 1) or 1]
                    local inst = ctx:createCard(cid)
                    if #ctx.hand < (ctx.maxHand or 10) then
                        ctx.hand[#ctx.hand + 1] = inst
                    else
                        ctx.discard[#ctx.discard + 1] = inst
                    end
                end
            end
        end,
    },
})

Relics.register("the_abacus", {
    name = "算盘",
    hooks = {
        on_shuffle = function(ctx)
            Actor.gainBlock(ctx, ctx.player, 6, true)
        end,
    },
})

Relics.register("sundial", {
    name = "日晷",
    hooks = {
        on_shuffle = function(ctx)
            local c = ((ctx.relicCounters.sundial or 0) + 1) % 3
            ctx.relicCounters.sundial = c
            if c == 0 then
                ctx:gainEnergy(2, "sundial")
            end
        end,
    },
})

Relics.register("gremlin_horn", {
    name = "地精之角",
    hooks = {
        actor_died = function(ctx, payload)
            if payload.actor and not payload.actor.isPlayer then
                local anyAlive = false
                for _, e in ipairs(ctx.enemies or {}) do
                    if Actor.isActive(e) then
                        anyAlive = true
                        break
                    end
                end
                if anyAlive then
                    ctx:gainEnergy(1, "gremlin_horn")
                    ctx:enqueueBottom({ op = "draw", value = 1, source = ctx.player })
                end
            end
        end,
    },
})

Relics.register("ginger", {
    name = "生姜",
    hooks = {
        before_apply_status = function(ctx, payload)
            if payload.target == ctx.player and payload.status == "weak" and payload.amount > 0 then
                payload.blocked = true
            end
        end,
    },
})

Relics.register("turnip", {
    name = "萝卜",
    hooks = {
        before_apply_status = function(ctx, payload)
            if payload.target == ctx.player and payload.status == "frail" and payload.amount > 0 then
                payload.blocked = true
            end
        end,
    },
})

Relics.register("champion_belt", {
    name = "冠军腰带",
    hooks = {
        after_apply_status = function(ctx, payload)
            if payload.source == ctx.player and payload.target ~= ctx.player
                and payload.status == "vulnerable" and payload.delta > 0 then
                Actor.applyStatus(ctx, payload.target, "weak", 1, ctx.player, false)
            end
        end,
    },
})

Relics.register("hand_drill", {
    name = "手钻",
    hooks = {
        block_broken = function(ctx, payload)
            if payload.target and Actor.isActive(payload.target) then
                Actor.applyStatus(ctx, payload.target, "vulnerable", 2, ctx.player, false)
            end
        end,
    },
})

Relics.register("toy_ornithopter", {
    name = "玩具扑翼机",
    hooks = {
        after_potion_used = function(ctx)
            Actor.heal(ctx, ctx.player, 5, "toy_ornithopter")
        end,
    },
})

Relics.register("face_of_cleric", {
    name = "牧师的脸",
    hooks = {
        on_victory = function(ctx)
            if Actor.isActive(ctx.player) then
                ctx.player.maxHp = ctx.player.maxHp + 1
                Actor.heal(ctx, ctx.player, 1, "face_of_cleric")
            end
        end,
    },
})

-- =========================================================================
-- Run-Level Pickup / Room / Camp / Shop / Reward Relics
-- =========================================================================

Relics.register("strawberry", {
    name = "草莓",
    hooks = {},
    onObtain = function(run) run:gainMaxHp(7, true) end,
})
Relics.register("pear", {
    name = "梨子",
    hooks = {},
    onObtain = function(run) run:gainMaxHp(10, true) end,
})
Relics.register("mango", {
    name = "芒果",
    hooks = {},
    onObtain = function(run) run:gainMaxHp(14, true) end,
})
Relics.register("lees_waffle", {
    name = "李氏华夫饼",
    hooks = {},
    onObtain = function(run)
        run:gainMaxHp(7, false)
        run:heal(run.maxHp)
    end,
})
Relics.register("old_coin", {
    name = "古钱币",
    hooks = {},
    onObtain = function(run) run:gainGold(300) end,
})
Relics.register("potion_belt", {
    name = "药水腰带",
    hooks = {},
    onObtain = function(run) run.potionSlots = (run.potionSlots or 3) + 2 end,
})
Relics.register("omamori", {
    name = "御守",
    hooks = {},
    onObtain = function(run) run.relicCounters.omamori = 2 end,
})
Relics.register("matryoshka", {
    name = "俄罗斯套娃",
    hooks = {},
    onObtain = function(run) run.relicCounters.matryoshka = 2 end,
})
Relics.register("winged_greaves", {
    name = "飞翼靴",
    hooks = {},
    onObtain = function(run) run.relicCounters.winged_greaves = 3 end,
})
Relics.register("nloths_mask", {
    name = "恩洛斯的饥饿面容",
    hooks = {},
    onObtain = function(run) run.relicCounters.nloths_mask = 1 end,
})
Relics.register("maw_bank", {
    name = "巨口储蓄罐",
    hooks = {},
    onObtain = function(run) run.relicCounters.maw_bank_active = true end,
    onEnterRoom = function(run)
        if run.relicCounters.maw_bank_active then
            run:gainGold(12)
        end
    end,
})
Relics.register("meal_ticket", {
    name = "餐券",
    hooks = {},
    onShopEnter = function(run) run:heal(15) end,
})
Relics.register("eternal_feather", {
    name = "永恒羽毛",
    hooks = {},
    onCampEnter = function(run)
        local heal = floor(#(run.deck or {}) / 5) * 3
        if heal > 0 then
            run:heal(heal)
        end
    end,
})
Relics.register("ssserpent_head", {
    name = "蛇首",
    hooks = {},
    onEnterRoom = function(run, roomType)
        if roomType == "event" then
            run:gainGold(50)
        end
    end,
})
Relics.register("ceramic_fish", {
    name = "陶瓷小鱼",
    hooks = {},
    onCardObtain = function(run) run:gainGold(9) end,
})
Relics.register("darkstone_periapt", {
    name = "黑石护符",
    hooks = {},
    onCardObtain = function(run, _, def)
        if def and (def.type == "curse" or def.rarity == "curse") then
            run:gainMaxHp(6, true)
        end
    end,
})
Relics.register("bloody_idol", {
    name = "鲜血神像",
    hooks = {},
    onGoldGain = function(run, amount)
        if amount > 0 then
            run:heal(5)
        end
    end,
})
Relics.register("whetstone", {
    name = "磨刀石",
    hooks = {},
    onObtain = function(run) if run.upgradeRandomCards then run:upgradeRandomCards(2, "attack") end end,
})
Relics.register("war_paint", {
    name = "战纹颜料",
    hooks = {},
    onObtain = function(run) if run.upgradeRandomCards then run:upgradeRandomCards(2, "skill") end end,
})
Relics.register("necronomicon", {
    name = "死灵之书",
    hooks = {},
    onObtain = function(run) run:obtainCard("necronomicurse") end,
})
Relics.register("tiny_house", {
    name = "小屋子",
    hooks = {},
    onObtain = function(run)
        run:gainMaxHp(5, true)
        run:gainGold(50)
        if run.upgradeRandomCards then run:upgradeRandomCards(1) end
    end,
})
Relics.register("calling_bell", {
    name = "召唤铃",
    hooks = {},
    onObtain = function(run)
        run:obtainCard("curse_of_the_bell")
        if run.grantRandomRelic then
            run:grantRandomRelic("common")
            run:grantRandomRelic("uncommon")
            run:grantRandomRelic("rare")
        end
    end,
})
Relics.register("prismatic_shard", {
    name = "棱镜碎片",
    hooks = {},
    onObtain = function(run)
        if (run.startingOrbSlots or 0) == 0 then
            run.startingOrbSlots = 1
        end
    end,
})
Relics.register("pandoras_box", {
    name = "潘多拉的魔盒",
    hooks = {},
    onObtain = function(run)
        if run.transformStarterCards then
            run:transformStarterCards()
        end
    end,
})
Relics.register("empty_cage", {
    name = "空鸟笼",
    hooks = {},
    onObtain = function(run)
        if run.removeRandomCards then
            run:removeRandomCards(2)
        end
    end,
})
Relics.register("astrolabe", {
    name = "星盘",
    hooks = {},
    onObtain = function(run)
        if run.transformRandomCards then
            run:transformRandomCards(3, true)
        end
    end,
})
Relics.register("dollys_mirror", {
    name = "多莉之镜",
    hooks = {},
    onObtain = function(run)
        if run.deck and #run.deck > 0 then
            local src = run.deck[#run.deck]
            run:obtainCard(src.cardId or src.id, src.upgraded)
        end
    end,
})
Relics.register("cauldron", {
    name = "大锅",
    hooks = {},
    onObtain = function(run)
        if run.grantRandomPotions then
            run:grantRandomPotions(5)
        end
    end,
})
Relics.register("orrery", {
    name = "星象仪",
    hooks = {},
    onObtain = function(run)
        run.pendingOrreryRewards = (run.pendingOrreryRewards or 0) + 5
    end,
})

-- Passive query relics (checked directly in Actor / Cards / Potions / Combat / Rooms / Events / Run)
for _, id in ipairs({
    "calipers", "boot", "the_boot", "odd_mushroom", "paper_phrog", "paper_frog", "sacred_bark",
    "magic_flower", "mark_of_the_bloom", "mark_of_bloom", "medical_kit", "blue_candle",
    "runic_pyramid", "strike_dummy", "chemical_x", "ice_cream", "strange_spoon", "frozen_eye",
    "tactical_badge", "bottled_flame", "bottled_lightning", "bottled_tornado",
    "molten_egg", "toxic_egg", "frozen_egg", "singing_bowl", "question_card", "prayer_wheel",
    "white_beast_statue", "black_star", "golden_idol", "nloths_gift", "regal_pillow",
    "dream_catcher", "shovel", "peace_pipe", "tiny_chest", "juzu_bracelet",
    "membership_card", "courier", "smiling_mask", "spirit_poop", "circlet",
}) do
    if not REGISTRY[id] then
        Relics.register(id, { hooks = {} })
    end
end

-- Run lifecycle dispatch helper
function Relics.notifyRun(run, callbackName, ...)
    if not run or not run.relics then
        return
    end
    for _, r in ipairs(run.relics) do
        local rid = type(r) == "table" and r.id or r
        local spec = REGISTRY[rid]
        if spec and spec[callbackName] then
            spec[callbackName](run, ...)
        end
    end
end

function Relics.onObtain(run, relicId)
    local spec = REGISTRY[relicId]
    if spec and spec.onObtain then
        spec.onObtain(run)
    end
end

-- Roll a deterministic unowned relic of given rarity ("common"|"uncommon"|"rare"|"shop"|"boss") from catalog.
function Relics.rollFromPool(rng, rarity, ownedList, catalog, character)
    local owned = {}
    for _, r in ipairs(ownedList or {}) do
        local rid = type(r) == "table" and r.id or r
        owned[rid] = true
    end
    local src = catalog or DataRelics
    local pool = {}
    if type(src) == "table" and src.byRarity and type(src.byRarity[rarity]) == "table" then
        for _, rid in ipairs(src.byRarity[rarity]) do
            local def = src.byId and src.byId[rid]
            local cls = def and def.class or "shared"
            if not owned[rid] and (cls == "shared" or cls == (character or "ironclad")) then
                pool[#pool + 1] = rid
            end
        end
    end
    if #pool == 0 then
        return "circlet"
    end
    table.sort(pool)
    local idx = rng and (Rng.randomInt(rng, #pool - 1) + 1) or 1
    return pool[idx]
end

-- =========================================================================
-- Exact STS1 Shared RelicPool & Source-ID Normalization (abyss_relic_pool.lua)
-- =========================================================================

local LEGACY_SOURCE_TO_LOCAL = {
    ["Burning Blood"] = "burning_blood",
-- @FEATURE_START:ineffaCharacter
    ["Cracked Core"] = "cracked_core",
-- @FEATURE_END:ineffaCharacter
    ["Anchor"] = "anchor",
    ["Vajra"] = "vajra",
    ["Bag of Preparation"] = "bag_of_preparation",
    ["Lantern"] = "lantern",
    ["Oddly Smooth Stone"] = "oddly_smooth_stone",
    ["Bronze Scales"] = "bronze_scales",
    ["Membership Card"] = "membership_card",
    ["The Courier"] = "courier",
    ["Smiling Mask"] = "smiling_mask",
    ["Black Blood"] = "black_blood",
    ["ArenaCollar"] = "arena_collar",
    ["SlaversCollar"] = "arena_collar",
    ["Sozu"] = "sozu",
    ["Black Star"] = "black_star",
    ["Circlet"] = "circlet",
    ["Red Circlet"] = "circlet",
    ["Matryoshka"] = "matryoshka",
    ["NlothsMask"] = "nloths_mask",
    ["Cursed Key"] = "cursed_key",
    ["NeowsBlessing"] = "neows_lament",
}

local LEGACY_LOCAL_TO_SOURCE = {
    burning_blood = "Burning Blood",
-- @FEATURE_START:ineffaCharacter
    cracked_core = "Cracked Core",
-- @FEATURE_END:ineffaCharacter
    anchor = "Anchor",
    vajra = "Vajra",
    bag_of_preparation = "Bag of Preparation",
    lantern = "Lantern",
    oddly_smooth_stone = "Oddly Smooth Stone",
    bronze_scales = "Bronze Scales",
    membership_card = "Membership Card",
    courier = "The Courier",
    smiling_mask = "Smiling Mask",
    black_blood = "Black Blood",
    arena_collar = "ArenaCollar",
    slavers_collar = "ArenaCollar",
    sozu = "Sozu",
    black_star = "Black Star",
    circlet = "Circlet",
    matryoshka = "Matryoshka",
    nloths_mask = "NlothsMask",
    cursed_key = "Cursed Key",
    neows_lament = "NeowsBlessing",
}

local function buildSourceMaps(catalog)
    local src = catalog or DataRelics
    local srcToLocal, localToSrc = {}, {}
    for k, v in pairs(LEGACY_SOURCE_TO_LOCAL) do srcToLocal[k] = v end
    for k, v in pairs(LEGACY_LOCAL_TO_SOURCE) do localToSrc[k] = v end
    if type(src) == "table" and type(src.byId) == "table" then
        for id, def in pairs(src.byId) do
            if type(def) == "table" and type(def.sourceId) == "string" then
                srcToLocal[def.sourceId] = id
                if not localToSrc[id] then
                    localToSrc[id] = def.sourceId
                end
            end
        end
    end
    return srcToLocal, localToSrc
end

function Relics.localId(id, catalog)
    if type(id) ~= "string" then return id end
    local srcToLocal = buildSourceMaps(catalog)
    return srcToLocal[id] or id
end

function Relics.sourceId(id, catalog)
    if type(id) ~= "string" then return id end
    local _, localToSrc = buildSourceMaps(catalog)
    return localToSrc[id] or id
end

local POOL_TIERS = { "common", "uncommon", "rare", "shop", "boss" }

local CHANNEL_LIMITS = {
    elite = { 50, 83 },
    event = { 50, 83 },
    shovel = { 50, 83 },
    shop = { 48, 82 },
    ["small-chest"] = { 75, 100 },
    ["medium-chest"] = { 35, 85 },
    ["large-chest"] = { 0, 75 },
}

local SPAWN_GATES = {
    ["Ancient Tea Set"] = { kind = "max-floor", floor = 48 },
    ["Black Blood"] = { kind = "owns-relic", id = "Burning Blood" },
    ["FrozenCore"] = { kind = "owns-relic", id = "Cracked Core" },
    ["Bottled Flame"] = { kind = "nonbasic-card-type", cardType = "ATTACK" },
    ["Bottled Lightning"] = { kind = "nonbasic-card-type", cardType = "SKILL" },
    ["Bottled Tornado"] = { kind = "card-type", cardType = "POWER" },
    ["CeramicFish"] = { kind = "max-floor", floor = 48 },
    ["Darkstone Periapt"] = { kind = "max-floor", floor = 48 },
    ["Dream Catcher"] = { kind = "max-floor", floor = 48 },
    ["Ectoplasm"] = { kind = "max-act", act = 1 },
    ["Frozen Egg 2"] = { kind = "max-floor", floor = 48 },
    ["Girya"] = { kind = "campfire-limit", maxCampfireRelics = 2, maxExclusiveFloor = 48 },
    ["Juzu Bracelet"] = { kind = "max-floor", floor = 48 },
    ["Matryoshka"] = { kind = "max-floor", floor = 40 },
    ["MawBank"] = { kind = "max-floor", floor = 48, excludeRoom = "shop" },
    ["MealTicket"] = { kind = "max-floor", floor = 48, excludeRoom = "shop" },
    ["Meat on the Bone"] = { kind = "max-floor", floor = 48 },
    ["Molten Egg 2"] = { kind = "max-floor", floor = 48 },
    ["Old Coin"] = { kind = "max-floor", floor = 48, excludeRoom = "shop" },
    ["Omamori"] = { kind = "max-floor", floor = 48 },
    ["Peace Pipe"] = { kind = "campfire-limit", maxCampfireRelics = 2, maxExclusiveFloor = 48 },
    ["Potion Belt"] = { kind = "max-floor", floor = 48 },
    ["Prayer Wheel"] = { kind = "max-floor", floor = 48 },
    ["PreservedInsect"] = { kind = "max-floor", floor = 52 },
    ["Question Card"] = { kind = "max-floor", floor = 48 },
    ["Regal Pillow"] = { kind = "max-floor", floor = 48 },
    ["Shovel"] = { kind = "campfire-limit", maxCampfireRelics = 2, maxExclusiveFloor = 48 },
    ["Singing Bowl"] = { kind = "max-floor", floor = 48 },
    ["Smiling Mask"] = { kind = "max-floor", floor = 48, excludeRoom = "shop" },
    ["The Courier"] = { kind = "max-floor", floor = 48, excludeRoom = "shop" },
    ["Tiny Chest"] = { kind = "max-floor", floor = 35 },
    ["Toxic Egg 2"] = { kind = "max-floor", floor = 48 },
    ["WingedGreaves"] = { kind = "max-floor", floor = 40 },
}

local function listContains(t, id)
    for _, v in ipairs(t or {}) do
        if v == id then return true end
    end
    return false
end

local function gateAllowed(g, ctx)
    if not g or g.kind == "always" then return true end
    local fl = ctx.floor or 1
    local act = ctx.act or 1
    local room = ctx.room or "monster"
    if g.kind == "max-floor" then
        return (ctx.endless or fl <= g.floor) and room ~= g.excludeRoom
    elseif g.kind == "max-act" then
        return act <= g.act
    elseif g.kind == "owns-relic" then
        return listContains(ctx.owned, g.id)
    elseif g.kind == "campfire-limit" then
        local n = 0
        for _, id in ipairs(ctx.owned or {}) do
            if id == "Peace Pipe" or id == "Shovel" or id == "Girya" then
                n = n + 1
            end
        end
        return (ctx.endless or fl < g.maxExclusiveFloor) and n < g.maxCampfireRelics
    elseif g.kind == "card-type" or g.kind == "nonbasic-card-type" then
        for _, card in ipairs(ctx.deck or {}) do
            if card.type == g.cardType and (g.kind == "card-type" or card.rarity ~= "BASIC") then
                return true
            end
        end
        return false
    end
    return true
end

function Relics.newPool(seed, catalog, character)
    local src = catalog or DataRelics
    local role = character or "ironclad"
    local rawQueues = src and src.queues and (src.queues[role] or src.queues.ironclad)
    if not rawQueues then
        return nil
    end
    local rng = Rng.new(seed)
    local queues = {}
    local tierOf = {}
    for _, tier in ipairs(POOL_TIERS) do
        local q = {}
        for i, id in ipairs(rawQueues[tier] or {}) do
            q[i] = id
            tierOf[id] = tier
        end
        Rng.shuffle(rng, q)
        queues[tier] = q
    end
    return {
        queues = queues,
        tierOf = tierOf,
        rng = rng,
        catalog = src,
    }
end

function Relics.rarityForChannel(channel, roll)
    local b = assert(CHANNEL_LIMITS[channel], "unknown relic rarity channel: " .. tostring(channel))
    return roll < b[1] and "common" or (roll < b[2] and "uncommon" or "rare")
end

function Relics.rollPoolTier(pool, channel)
    return Relics.rarityForChannel(channel, Rng.randomInt(pool.rng, 99))
end

local SCREENLESS_REJECT = { "Bottled Flame", "Bottled Lightning", "Bottled Tornado", "Whetstone" }
local NONCAMP_REJECT = { "Peace Pipe", "Shovel", "Girya" }

function Relics.drawFromPool(pool, tier, ctx, opts)
    opts = opts or {}
    ctx = ctx or {}
    local fromTail = opts.fromTail == true
    local reject = opts.screenless and SCREENLESS_REJECT or (opts.noncamp and NONCAMP_REJECT) or {}
    local steps = 0
    local function take(requested, tail)
        steps = steps + 1
        assert(steps <= 1000, "nonterminating relic eligibility")
        local q = pool.queues[requested]
        local id
        if q and #q > 0 then
            id = table.remove(q, (tail and requested ~= "boss") and #q or 1)
        elseif requested == "common" or requested == "shop" then
            id = take("uncommon", false)
        elseif requested == "uncommon" then
            id = take("rare", false)
        else
            id = requested == "boss" and "Red Circlet" or "Circlet"
        end
        local resolved = id == "Red Circlet" and "Circlet" or id
        if not gateAllowed(SPAWN_GATES[resolved], ctx) then
            return take(requested, true)
        end
        return id
    end
    local srcId
    repeat
        srcId = take(tier, fromTail)
    until not listContains(reject, srcId)
    local resolvedSrc = srcId == "Red Circlet" and "Circlet" or srcId
    local lid = Relics.localId(resolvedSrc, pool.catalog)
    local def = Relics.lookup(pool.catalog, lid)
    local rar = (def and def.rarity) or (resolvedSrc == "Circlet" and "special") or pool.tierOf[resolvedSrc] or tier
    return {
        id = lid,
        sourceId = resolvedSrc,
        rarity = rar,
        unavailable = def == nil,
    }
end

function Relics.listRegistered()
    local out = {}
    for id in pairs(REGISTRY) do
        out[#out + 1] = id
    end
    table.sort(out)
    return out
end

return Relics

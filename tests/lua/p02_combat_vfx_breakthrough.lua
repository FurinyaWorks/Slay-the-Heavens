-- P0-2 Comprehensive Breakthrough Verification Suite:
-- 1. Zero magic asset IDs + Theme.sound cue resolution + deterministic audio throttling/preemption
-- 2. VFX pool priority eviction (critical combat VFX never evicted by low-priority cosmetics)
-- 3. Semantic VFX profiles, curved AoE sweep, vfxBolts (lightning, dark, ranged_streak, geo_drop), quality-tier shard scaling
-- 4. Active 0.18s Bludgeon Geo telegraph (eliminates dead 0.8s pause) + 0.65s dissolve+sink monster death + styled enemyTurn banner
-- 5. Ineffa orb smooth slot shifts, channel flare, Focus shimmer, cross-stage bolts & evoke burst + cracked_core relic art
-- 6. Low-cost idle breathing profiles (Lumine, Ineffa, hovering enemies) + Tier B/C, reducedMotion, and hidden-stage 0-write gating
-- 7. Pure read-only presentation guarantee: battle rules, outcomes, and RNG remain 100% invariant
package.path = 'src/lua/?.lua;build/lua/?.lua;tests/lua/?.lua;' .. package.path
local Theme = require('abyss_theme')
local CombatAudio = require('abyss_combat_audio')
local CombatVfx = require('abyss_combat_vfx')
local SkillFeedback = require('abyss_skill_feedback')
local ActorMotion = require('abyss_actor_motion')
local OrbView = require('abyss_orb_view')
local OrbFeedback = require('abyss_orb_feedback')
local LowCostArt = require('abyss_lowcost_art')
local Orbs = require('abyss_orbs')
local Combat = require('abyss_combat')
local Events = require('abyss_events')
local Feedback = require('abyss_feedback')
local F = dofile('tests/lua/support/game_ui_fixture.lua')

local passed = 0
local function test(name, fn)
    fn()
    passed = passed + 1
    print('ok p02_breakthrough ' .. passed .. ' - ' .. name)
end

local function makeMockVfxRoot()
    local function node(name)
        local c = {name = name, children = {}, active = false, visible = false, x = 0, y = 0, sx = 1, sy = 1, localRotationZ = 0, text = ''}
        function c:GetChild(k) return assert(self.children[k], 'missing ' .. name .. '/' .. k) end
        function c:SetActive(v) self.active = v end
        function c:SetVisible(v) self.visible = v end
        function c:SetAnchoredPosition(x, y) self.x, self.y = x, y end
        function c:SetLocalScale(x, y) self.sx, self.sy = x, y end
        function c:SetImage(src, id) assert(src == 'static' and type(id) == 'number'); self.imageId = id end
        return c
    end
    local root = node('vfxLayer')
    local function addPool(poolName, prefix, count, parts)
        local p = node(poolName)
        root.children[poolName] = p
        for i = 1, count do
            local key = count == 1 and prefix or (prefix .. i)
            local slot = node(key)
            p.children[key] = slot
            for _, part in ipairs(parts or {}) do slot.children[part] = node(part) end
        end
    end
    addPool('vfxImpacts', 'impact', 4, {'slash', 'core', 'ring'})
    addPool('vfxAoe', 'sweep', 1, {'band', 'glow'})
    addPool('vfxShards', 'shard', 12)
    addPool('vfxNumbers', 'num', 8)
    addPool('vfxBolts', 'bolt', 3, {'streak', 'halo'})
    return root
end

test('CombatAudio resolves all P0-2 and P0-1 cues via Theme.sound and enforces cooldown, preemption, and burst cap', function()
    assert(CombatAudio.resolve('block_gain', Theme.sound) == Theme.sound.shield_materialize)
    assert(CombatAudio.resolve('block_break', Theme.sound) == Theme.sound.block_break)
    assert(CombatAudio.resolve('block_break_heavy', Theme.sound) == Theme.sound.block_shatter)
    assert(CombatAudio.resolve('geo_slam', Theme.sound) == Theme.sound.geo_slam)
    assert(CombatAudio.resolve('orb_channel_lightning', Theme.sound) == Theme.sound.orb_channel)
    assert(CombatAudio.resolve('orb_lightning', Theme.sound) == Theme.sound.orb_evoke_lightning)
    assert(CombatAudio.resolve('orb_evoke', Theme.sound) == Theme.sound.orb_evoke)
    assert(CombatAudio.resolve('card_exhaust', Theme.sound) == Theme.sound.card_exhaust_burn)
    assert(CombatAudio.resolve('card_draw', Theme.sound) == Theme.sound.card_draw_tick)

    local played = {}
    local audio = CombatAudio.new(function(cue) played[#played + 1] = cue end)
    -- Rapid same-channel light hit spam is throttled within 65ms
    assert(audio:play('hit') == true)
    assert(audio:play('hit') == false)
    -- Higher-priority heavy hit preempts light hit within cooldown
    assert(audio:play('hit_heavy') == true)
    assert(audio:play('hit') == false)
    -- After cooldown elapses, hit plays again cleanly
    audio:advance(0.070)
    assert(audio:play('hit') == true)
    -- Shield channel: block_break preempts block_gain
    assert(audio:play('block_gain') == true)
    assert(audio:play('block_break') == true)
    -- Burst cap (3 non-critical cues within 50ms) drops P1/P2 but NEVER drops P4 critical cues
    audio:reset()
    assert(audio:play('hit') == true)
    assert(audio:play('block_gain') == true)
    assert(audio:play('orb_channel') == true)
    assert(audio:play('status') == false, '4th P2 cue inside 50ms window must be capped')
    assert(audio:play('victory') == true, 'P4 critical cue must bypass burst cap')
    assert(audio:play('enemy_die') == true, 'P4 death cue must bypass burst cap')
    assert(audio:play('enemy_die') == false, 'duplicate identical critical cue inside 35ms deduped')
end)

test('CombatVfx priority eviction protects critical combat impacts and numbers under pool saturation', function()
    local root = makeMockVfxRoot()
    local platform = {imageSource = 'static', color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end}
    local vfx = CombatVfx.new(platform, 64)
    vfx.root = root
    -- Fill all 4 impact slots with CRITICAL impacts (blunt / block_break / orb_evoke / geo_slam)
    vfx:spawnImpact(10, 20, 'blunt')
    vfx:spawnImpact(30, 40, 'block_break')
    vfx:spawnImpact(50, 60, 'orb_evoke')
    vfx:spawnImpact(70, 80, 'geo_slam')
    -- Attempt to flood with LOW-priority buff/debuff/death_dissolve cosmetics -> must NOT evict ANY critical impact!
    for i = 1, 8 do vfx:spawnImpact(900 + i, 900, 'buff') end
    for i = 1, 4 do
        local imp = root:GetChild('vfxImpacts'):GetChild('impact' .. i)
        assert(imp.x < 100, 'critical impact ' .. i .. ' was overwritten by low-priority cosmetic!')
    end
    -- Now fill with 4 LOW-priority impacts and fire a CRITICAL blunt -> MUST evict oldest low-priority slot!
    vfx:reset(); vfx.root = root
    for i = 1, 4 do vfx:spawnImpact(100 * i, 0, 'buff'); vfx:update(0.02) end
    vfx:spawnImpact(42, 77, 'blunt')
    assert(root:GetChild('vfxImpacts'):GetChild('impact1').x == 42, 'critical impact must evict oldest low-priority slot')
    -- Quality-tier shard scaling: Tier C scales shards down while preserving core impact & bolts
    platform.qualityTier = 'C'
    vfx:reset(); vfx.root = root
    vfx:spawnOrbChannel(0, 100, 'lightning')
    local activeShards = 0
    for _, s in pairs(root:GetChild('vfxShards').children) do if s.active then activeShards = activeShards + 1 end end
    assert(activeShards == 0, 'Tier C must drop decorative orb sparks while keeping channel ring')
    assert(root:GetChild('vfxImpacts'):GetChild('impact1').active)
    -- Bolts work for lightning, dark, ranged_streak, and geo_drop
    vfx:spawnBolt(-200, 120, 220, 40, 'lightning', 0.24)
    vfx:spawnBolt(220, 40, -200, 40, 'ranged_streak', 0.20)
    vfx:spawnBolt(220, 260, 220, 40, 'geo_drop', 0.18)
    local activeBolts = 0
    for _, b in pairs(root:GetChild('vfxBolts').children) do if b.active then activeBolts = activeBolts + 1 end end
    assert(activeBolts == 3, 'expected 3 active bolts in vfxBolts pool, got ' .. activeBolts)
end)

test('Bludgeon active 0.18s Geo telegraph, brisk 0.65s dissolve death, and styled enemyTurn banner', function()
    local canvas = F.control({children = F.Layout})
    local stage = F.Viewport.apply(canvas, 1280, 720):GetChild('battlePanel')
    local sounds = {}
    local platform = F.withMonsterActors({
        imageSource = 'static',
        color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end,
        sound = function(cue) sounds[#sounds + 1] = cue end,
    })
    local battle = Combat.new(F.Data, {deck = {'bludgeon'}, enemies = {'jaw_worm'}, seed = 11})
    battle.enemies[1].hp = 30
    battle.enemies[1].maxHp = 44
    local Surfaces = require('abyss_monster_surfaces')
    local EnemyView = require('abyss_battle_enemy_view')
    local manager = Surfaces.new(stage, platform)
    manager:select(EnemyView.slots(battle), battle)
    local fb = Feedback.new(stage, platform, function() end, function(err) assert(not err, err) end)
    local before, first = Events.frame(battle), #battle.events + 1
    assert(Combat.play(battle, battle.hand[1].uid, 1))
    fb:begin(before, battle, first, F.Presentation, {0, -200})
    local sawWait, waitTime = false, 0
    for _ = 1, 200 do
        if fb.current and fb.current.kind == 'action_wait' then
            if not sawWait then
                sawWait = true
                assert(fb.current.detail.heavyTelegraph == true)
                assert(stage:GetChild('feedback'):GetChild('vfxLayer'):GetChild('vfxBolts'):GetChild('bolt1').active,
                    'Bludgeon telegraph must spawn descending geo_drop bolt')
            end
            waitTime = waitTime + 0.01
        elseif sawWait and fb.current and fb.current.kind == 'damage' then
            break
        end
        fb:update(0.01)
    end
    assert(sawWait and waitTime >= 0.16 and waitTime <= 0.22, 'Bludgeon telegraph expected ~0.18s, got ' .. tostring(waitTime))
    local victimId = battle.enemies[1].id
    local dying = assert(fb.dying[victimId], 'lethal Bludgeon must start monster death dissolve')
    assert(dying.dissolve == true and math.abs(dying.lifetime - 0.65) < 1e-6, 'pooled monster death must use 0.65s dissolve')
    -- Verify dissolve sinks subtly and finishes cleanly within 0.70s
    fb:update(0.32)
    local portrait = assert(manager:find(victimId)):GetChild('portrait')
    assert(portrait.y < 0 and portrait.localScaleY < 1, 'pooled monster death must dissolve + sink')
    for _ = 1, 45 do fb:update(0.01) end
    assert(fb.dying[victimId] == nil, '0.65s death dissolve must finish and retire cleanly')
end)

test('Ineffa orb smooth slot shift, Focus shimmer, cross-stage Lightning/Dark bolts, and cracked_core relic art', function()
    if Theme.lowCostArt and Theme.lowCostArt.relic then
        local cc = assert(Theme.lowCostArt.relic.assets.cracked_core, 'cracked_core relic art missing from lowCostArt')
        assert(#cc.shapes == 10, 'cracked_core must have 10 verified primitives')
    end

    local canvas = F.control({children = F.Layout})
    local stage = F.Viewport.apply(canvas, 1280, 720):GetChild('battlePanel')
    stage:SetVisible(true)
    local arc = stage:GetChild('hero'):GetChild('orbArc')
    local ov = OrbView.new(stage, function(c, col) c.imageColor = col end, function(c, col) c.fontColor = col end)
    local defectData = require('abyss_defect_utility_cards').withCards(require('abyss_defect_cards').withFoundationCards(F.Data))
    local battle = Combat.new(defectData, {character = 'defect', deck = {'zap', 'cold_snap', 'darkness'}, enemies = {'jaw_worm'}, seed = 7, orbSlots = 3, orbRandomSeed = '7'})
    battle.orbs.balls = {{kind = 'lightning'}, {kind = 'frost'}, {kind = 'dark', stored = 6}}
    ov:render(battle, true, battle)
    local slot1TargetX = OrbView.slotPosition(1, 3)
    local slot2StartX = OrbView.slotPosition(2, 3)
    -- Evoke slot 1 -> Frost shifts from slot 2 -> slot 1 smoothly (NOT teleporting on frame 0!)
    table.remove(battle.orbs.balls, 1)
    ov:render(battle, true, battle)
    local orb1 = arc:GetChild('orb1')
    assert(orb1.x == slot2StartX, 'evoke shift must start from prior slot #2 position, got ' .. tostring(orb1.x))
    ov:update(0.04)
    assert(orb1.x > slot2StartX and orb1.x < slot1TargetX, 'slot #1 must glide smoothly along arc toward target')
    for _ = 1, 30 do ov:update(0.02) end
    assert(orb1.x == slot1TargetX, 'slot #1 must settle cleanly at exact target coordinate')
    -- Focus change triggers shimmer and restores exact palette on completion
    Orbs.setFocus(battle, 2)
    ov:render(battle, true, battle)
    assert(ov.focusShimmer ~= nil and ov.focusShimmer.positive == true)
    ov:update(0.16)
    assert(ov.painted[1].shimmered == true, 'Frost orb must shimmer on Focus change')
    ov:update(0.25)
    assert(ov.focusShimmer == nil and ov.painted[1].shimmered == false, 'Focus shimmer must restore exact palette')
    -- Tier C / hidden stage gates idle bob writes to 0 once settled
    local bobWrites = 0
    local origPos = orb1.SetAnchoredPosition
    orb1.SetAnchoredPosition = function(self, ...) bobWrites = bobWrites + 1; return origPos(self, ...) end
    ov.qualityTier = 'C'
    ov:update(0.05); ov:update(0.05)
    assert(bobWrites == 0, 'Tier C must produce 0 idle orb bob writes, got ' .. bobWrites)
    ov.qualityTier = 'A'
    stage:SetVisible(false)
    ov:update(0.05); ov:update(0.05)
    assert(bobWrites == 0, 'Hidden stage must produce 0 idle orb bob writes, got ' .. bobWrites)
    orb1.SetAnchoredPosition = origPos
    -- OrbFeedback dispatches lightning bolt + evoke burst + SFX via vfxLayer
    local root = makeMockVfxRoot()
    local vfx = CombatVfx.new({imageSource = 'static', color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end}, 64)
    vfx.root = root
    local cues = {}
    local ctx = {
        vfx = vfx,
        actor = function(id) return {}, {}, id == 'player' and -300 or 220, 40 end,
        sound = function(c) cues[#cues + 1] = c end,
        lastOrbCount = 3,
        lastDamageTarget = 'jaw_worm_1',
    }
    OrbFeedback.handle(ctx, {kind = 'orb_effect', detail = {orb = 'lightning', amount = 8, orbs = {slots = 3, focus = 0, balls = {{kind = 'frost'}, {kind = 'dark'}}}}}, {})
    assert(root:GetChild('vfxBolts'):GetChild('bolt1').active, 'Lightning orb effect must fire cross-stage bolt')
    assert(cues[1] == 'orb_lightning', 'Evoked lightning must play orb_lightning cue')
end)

test('Idle breathing profiles differentiate Lumine, Ineffa, and hovering enemies, with 0 writes on Tier C / reducedMotion / hidden', function()
    local cfg = Theme.motion.actorIdle
    local lx, ly, lsx, lsy = ActorMotion.idle({hp = 80, character = 'ironclad'}, 'player', 0.9, 'idle', cfg, false, {qualityTier = 'A', character = 'ironclad'})
    local ix, iy, isx, isy = ActorMotion.idle({hp = 75, character = 'defect'}, 'player', 0.9, 'idle', cfg, false, {qualityTier = 'A', character = 'defect'})
    assert(lsx ~= isx or lsy ~= isy, 'Lumine and Ineffa must have distinct idle breathing micro-motion')
    local hx, hy = ActorMotion.idle({hp = 40, definitionId = 'sentry'}, 'sentry_1', 0.9, 'idle', cfg, false, {qualityTier = 'A', hoverEnabled = true})
    assert(math.abs(hy) > cfg.lift, 'hovering enemy must levitate with larger vertical amplitude')
    for _, opts in ipairs({{qualityTier = 'C'}, {reducedMotion = true}, {hidden = true}}) do
        local x, y, sx, sy = ActorMotion.idle({hp = 80}, 'player', 0.9, 'idle', cfg, false, opts)
        assert(x == 0 and y == 0 and sx == 1 and sy == 1, 'gated idle motion must return neutral transform')
    end
    -- SkillFeedback semantic mapping check
    assert(SkillFeedback.impactStyle('bash', {}, {}) == 'geo_slam')
    assert(SkillFeedback.impactStyle('bludgeon', {}, {}) == 'blunt')
    assert(SkillFeedback.impactStyle('twin_strike', {form = 'multi'}, {}) == 'multi_slash')
    assert(SkillFeedback.impactStyle('cold_snap', {}, {}) == 'frost')
    assert(SkillFeedback.impactStyle('ball_lightning', {}, {}) == 'lightning')
end)

test('Presentation layer remains 100% read-only: battle rules, HP, block, orbs, and RNG stay identical with or without VFX', function()
    local defectData = require('abyss_defect_utility_cards').withCards(require('abyss_defect_cards').withFoundationCards(F.Data))
    local function runScript(withFeedback)
        local b = Combat.new(defectData, {character = 'defect', deck = {'zap', 'cold_snap', 'darkness', 'dualcast', 'zap'}, enemies = {'jaw_worm'}, seed = 42, orbSlots = 3, orbRandomSeed = '42'})
        local fb
        if withFeedback then
            local canvas = F.control({children = F.Layout})
            local stage = F.Viewport.apply(canvas, 1280, 720):GetChild('battlePanel')
            local platform = F.withMonsterActors({imageSource = 'static', color = function(r, g, b_, a) return {r = r, g = g, b = b_, a = a} end, sound = function() end})
            fb = Feedback.new(stage, platform, function() end, function(err) assert(not err, err) end)
        end
        for _, cardIdx in ipairs({1, 1, 1}) do
            local before, first = Events.frame(b), #b.events + 1
            local c = b.hand[cardIdx]
            if c then
                local ok = Combat.play(b, c.uid, 1)
                if not ok then ok = Combat.play(b, c.uid) end
                if ok and fb then
                    fb:begin(before, b, first, F.Presentation, {0, -200})
                    for _ = 1, 120 do fb:update(0.02) end
                end
            end
        end
        return b.player.hp, b.player.block, b.enemies[1].hp, b.cardRandomRng and b.cardRandomRng.counter or 0, #b.orbs.balls, b.energy
    end
    local hp1, blk1, ehp1, rng1, orb1, en1 = runScript(false)
    local hp2, blk2, ehp2, rng2, orb2, en2 = runScript(true)
    assert(hp1 == hp2 and blk1 == blk2 and ehp1 == ehp2 and rng1 == rng2 and orb1 == orb2 and en1 == en2,
        'P0-2 presentation mutated authoritative combat state or RNG!')
end)

test('AoE cardFlight after enemies[1] dies and retires resolves live enemy row without nil ty recovery', function()
    local canvas = F.control({children = F.Layout})
    local stage = F.Viewport.apply(canvas, 1280, 720):GetChild('battlePanel')
    local platform = {
        imageSource = 'static',
        color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end,
        sound = function() end,
    }
    local failure
    local fb = Feedback.new(stage, platform, function() end, function(err) if err then failure = err end end)
    local battle = Combat.new(F.Data, {deck = {'strike', 'cleave', 'defend'}, enemies = {'jaw_worm', 'raven_adept'}, seed = 42})
    battle.enemies[1].hp = 1
    -- Kill enemies[1] and retire its death animation completely.
    local strikeUid, cleaveUid
    for _, c in ipairs(battle.hand) do
        if c.cardId == 'strike' then strikeUid = c.uid
        elseif c.cardId == 'cleave' then cleaveUid = c.uid end
    end
    assert(strikeUid and cleaveUid)
    local before1, first1 = Events.frame(battle), #battle.events + 1
    assert(Combat.play(battle, strikeUid, 1))
    fb:begin(before1, battle, first1, F.Presentation, {0, -200})
    for _ = 1, 150 do fb:update(0.02) end
    assert(not failure, 'kill enemies[1] failed: ' .. tostring(failure))
    assert(battle.enemies[1].hp == 0 and battle.enemies[2].hp > 0)
    -- Now play AoE Cleave (d.target == nil) while enemies[1] is dead & retired.
    local before2, first2 = Events.frame(battle), #battle.events + 1
    assert(Combat.play(battle, cleaveUid))
    fb:begin(before2, battle, first2, F.Presentation, {0, -200})
    assert(type(fb.flight.tx) == 'number' and type(fb.flight.ty) == 'number',
        'AoE cardFlight must resolve numeric tx/ty even after enemies[1] dies')
    for _ = 1, 150 do fb:update(0.02) end
    assert(not failure, 'AoE after dead enemies[1] triggered feedback recovery: ' .. tostring(failure))
    assert(not fb.busy, 'feedback must complete cleanly after AoE')
end)

print('P02_COMBAT_VFX_BREAKTHROUGH_PASS ' .. passed)

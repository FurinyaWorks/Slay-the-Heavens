-- Short-lived battle presentation. Each actor has one pose writer; all controls belong to ResourceMgr.
local Rules = require("content.data_rules")
local Material = require("ui.attack_material")
local Slash = require("ui.slash_motion")
local Heavy = require("ui.heavy_motion")
local EnemyFx = require("ui.enemy_attack_fx")
local Motion = {}
Motion.__index = Motion

local templates = {
    crescent = "VfxCrescent", slash = "VfxImpact", heavy = "VfxHeavy", bite = "VfxBite", sweep = "VfxAoe",
    guard = "VfxGuard", shard = "VfxShard", impact = "VfxImpact", aoe = "VfxAoe", number = "VfxNumber",
}
local contact = { crescent = 0.30, slash = 0.11, heavy = 0.18, sweep = 0.12, bite = 0.30, guard = 0.06 }
local DEPARTURE_HOLD_LIMIT = 1.8
local sin, pi, min, max = math.sin, math.pi, math.min, math.max
local function clamp(t) return max(0, min(1, t)) end

function Motion.new(rm, p)
    return setmetatable({ rm = rm, p = p, actors = {}, hits = {}, waiting = {}, poses = {}, intents = {} }, Motion)
end

-- Two staggered bands recycle the same diagonal rain streaks. One group move per depth
-- at 12/8 Hz leaves HUD, hands and actor labels outside the weather layer.
function Motion:setRain(page, enabled, tier)
    if not enabled then
        if self.rain then self.rm:retire("ForestRain"); self.rain = nil end
        return
    end
    if not self.rain then
        local ctrl = self.rm:mount({ id = "ForestRain", scope = "battle", pageId = "PageBattle",
            templateId = "ForestRain", parent = self.p:child(page, "sceneHost") })
        if ctrl then
            self.rain = { self.p:child(ctrl, "band0"), self.p:child(ctrl, "band1"), clock = 0, elapsed = 0 }
        end
    end
    if self.rain then self.rain.interval = tier == "A" and 1 / 12 or 1 / 8 end
end

function Motion:rainStep(dt)
    local rain = self.rain
    rain.elapsed = rain.elapsed + dt
    rain.clock = (rain.clock + dt) % 27
    if rain.elapsed < rain.interval then return end
    rain.elapsed = rain.elapsed % rain.interval
    for i = 1, 2 do
        local drop = (rain.clock * (i == 1 and 110 or 200)) % 270
        self.p:setPos(rain[i], drop * 0.3, -drop)
    end
end

function Motion:actor(uid, art, x, y, boss, departure)
    self.actors[uid] = { art = art, x = x, y = y, boss = boss, departure = departure }
end

function Motion:pose(uid, kind, duration, contactTime)
    local actor = self.actors[uid]
    local root = actor and self.rm:get(actor.art)
    if not root then return end
    local old = self.poses[uid]
    if old and old.root == root and old.kind == "death" then return end
    self.poses[uid] = { actor = actor, root = root, kind = kind, time = 0, duration = duration, contact = contactTime,
        slot = kind == "death" and self.rm:get("MonsterSlot_" .. uid) or nil }
end

local function holdDeparture(pose, hit, dt)
    if not pose or pose.kind ~= "death" or pose.time >= pose.contact or not hit.departureAt then return end
    local available = max(0, DEPARTURE_HOLD_LIMIT - (pose.age or 0))
    local remaining = min(available, max(0, hit.departureAt - hit.elapsed + dt))
    pose.time = min(pose.time, pose.contact - remaining)
end

function Motion:add(cue, layer, audio, readouts, contactOnly, crowded, deathAudio)
    local actor = self.actors[cue.targetId] or (cue.targetId == "hero" and self.actors.player)
    -- Synthetic cues from the legacy Host API sometimes identify only an enemy index.
    if not actor and not cue.sound then actor = self.actors[cue.targetId == "enemy_2" and 2 or 1] end
    if not actor then return end
    local hit = {
        cue = cue, layer = layer, actor = actor, audio = audio, deathAudio = deathAudio,
        contactOnly = contactOnly, compactBite = crowded and cue.kind == "bite", readouts = readouts, elapsed = -(cue.delay or 0),
        at = cue.enemyStyle and EnemyFx.contact(cue.enemyStyle) or contact[cue.kind] or Material.contact[cue.kind] or 0, duration = cue.duration or 0.48,
    }
    if cue.kind == "heavy" then
        local at, duration = Heavy.timing(cue.cardId)
        if at then hit.groundStrike, hit.at, hit.duration = true, at, duration end
    end
    -- Match a true lethal receipt to its own beat. Temporary knockdowns can
    -- still use the damaging contact even without a definitive death receipt.
    if cue.kind ~= "guard" and cue.amount > 0 then hit.departureAt = hit.at end
    if cue.contactBeats then
        for i, receipt in ipairs(cue.contactBeats) do
            if receipt.enemyDied then
                hit.departureAt = hit.at + (i - 1) * 0.13
                break
            end
        end
    end
    holdDeparture(self.poses[cue.targetId], hit, 0)
    -- Successive casts may overlap the same sweep. Keep its existing silhouette
    -- and register the later strike at its own position and contact time.
    if cue.sound and not contactOnly and (cue.kind == "bite" or cue.kind == "sweep" or cue.kind == "wide") then
        for _, earlier in ipairs(self.hits) do
            if not earlier.contactOnly and earlier.cue.kind == cue.kind
                    and earlier.cue.sourceId == cue.sourceId and not earlier.struck
                    and (cue.kind ~= "bite" or earlier.cue.targetId == cue.targetId) then
                hit.contactOnly = true
                if earlier.cue.targetId == cue.targetId then hit.repeatLead = earlier end
                break
            end
        end
    end
    -- Each cue can reuse its burst and contact controls. Retiring slots count against the cap.
    if #self.hits >= 8 then
        for _, existing in ipairs(self.hits) do
            local newBeat = cue.contactBeats and #cue.contactBeats == 1 and cue.contactBeats[1]
            local oldBeat = existing.cue.contactBeats and #existing.cue.contactBeats == 1 and existing.cue.contactBeats[1]
            local canMerge = not cue.contactBeats and not existing.cue.contactBeats
                or newBeat and oldBeat and newBeat.amount > 0 and oldBeat.amount > 0
                    and newBeat.blocked == 0 and oldBeat.blocked == 0 and newBeat.sound == oldBeat.sound
                    and not newBeat.enemyDied and not oldBeat.enemyDied
            if canMerge and not cue.heroDamageBeats and not existing.struck and existing.cue.targetId == cue.targetId
                and existing.cue.sourceId == cue.sourceId and existing.cue.kind == cue.kind
                and existing.cue.enemyStyle == cue.enemyStyle
                and existing.cue.cardUid == cue.cardUid and existing.cue.trigger == cue.trigger
                and existing.cue.orbMode == cue.orbMode then
                for _, receipt in ipairs(cue.discharges or {}) do
                    existing.cue.discharges = existing.cue.discharges or {}
                    table.insert(existing.cue.discharges, receipt)
                end
                existing.total = (existing.total or existing.cue.amount) + cue.amount
                if oldBeat and newBeat then oldBeat.amount = oldBeat.amount + newBeat.amount end
                if cue.breakGuard then existing.breakGuard = true end
                return existing.cue
            end
        end
        -- A different recipient still needs a physical contact and a visible
        -- number. Keep its cue in Lua until an animation slot is free.
        self.waiting[#self.waiting + 1] = hit
        return cue
    end
    self.hits[#self.hits + 1] = hit
    self:sampleHit(hit, 0)
    return cue
end

local function playSound(api, audio, key)
    local sfx = key and Rules.sound and Rules.sound[key]
    if sfx and audio and not audio.muted and audio.sfxVolume > 0 and api.playSfx then api.playSfx(sfx) end
end

function Motion:mount(hit, suffix, template, x, y, parent)
    if self.rm:owned("vfx") >= 24 then return end
    local cue = hit.cue
    local ctrl = self.rm:spawnVfx(cue.id .. suffix, template, parent or hit.layer, hit.duration + (cue.delay or 0), cue)
    if ctrl then
        self.p:setPos(ctrl, x, y)
        self.p:setVisible(ctrl, true)
    end
    return ctrl
end

function Motion:contactFeedback(hit, receipt, at)
    local cue, p, actor = hit.cue, self.p, hit.actor
    local guardGain = cue.kind == "guard"
    if receipt.amount > 0 then
        if not guardGain then
            self:pose(cue.targetId, hit.groundStrike and "stagger" or "hurt", hit.groundStrike and 0.33 or 0.25, 0)
        end
        hit.number = hit.number or self:mount(hit, "_number", "VfxNumber", actor.x + 56, actor.y + 51, hit.readouts)
        if hit.number then
            p:setVisible(hit.number, true)
            p:setText(hit.number, (guardGain and "+" or "−") .. tostring(receipt.amount))
            if guardGain then p:setFontColor(hit.number, 0.70, 0.92, 1, 1) end
            hit.numberAt = at
        end
    elseif hit.number then
        p:setVisible(hit.number, false)
    end
    if receipt.breakGuard then
        hit.left = hit.left or self:mount(hit, "_breakL", "VfxGuardBreakLeft", actor.x, actor.y)
        hit.right = hit.right or self:mount(hit, "_breakR", "VfxGuardBreakRight", actor.x, actor.y)
        hit.breakAt = at
    elseif receipt.blocked > 0 and receipt.amount == 0 then
        hit.guard = hit.guard or self:mount(hit, "_block", "VfxShard", actor.x, actor.y)
        if hit.guard then
            p:setSize(hit.guard, 16, 53)
            p:setRotZ(hit.guard, -37)
            hit.guardAt = at
        end
    end
    playSound(p.nativeApi, hit.audio, receipt.sound)
    if receipt.enemyDied then playSound(p.nativeApi, hit.deathAudio, "enemy_die") end
end

function Motion:sampleHit(hit, dt)
    local cue, p, actor = hit.cue, self.p, hit.actor
    hit.elapsed = min(hit.duration, hit.elapsed + dt)
    local t = hit.elapsed
    if t < 0 then return end
    if not hit.poseStarted and cue.sourceId and cue.sourceId ~= cue.targetId and not cue.orbMode and not cue.trigger then
        hit.poseStarted = true
        local pose = cue.sourceId == "player" and "playerStrike" or cue.enemyStyle and EnemyFx.pose(cue.enemyStyle)
            or (cue.kind == "heavy" and "heavy" or "attack")
        self:pose(cue.sourceId, pose, hit.duration, hit.at)
    end
    if not hit.contactOnly and cue.kind ~= "hpLoss"
        and (t >= hit.at or hit.groundStrike or cue.enemyStyle or cue.kind == "bite" or cue.kind == "crescent" or Material.contact[cue.kind]) and not hit.started then
        hit.started = true
        if cue.kind == "bite" then
            for _, previous in ipairs(self.hits) do
                if previous.struck and previous.effect and previous.cue.kind == cue.kind
                    and previous.cue.targetId == cue.targetId and previous.cue.sourceId == cue.sourceId then
                    hit.effect = self.rm:renewVfx(previous.cue.id, cue.id, hit.duration, cue)
                    if hit.effect then
                        previous.effect, previous.reusedBy = nil, hit
                        break
                    end
                end
            end
        end
        if not hit.effect then
            local template = (hit.compactBite and "VfxBiteCompact") or (cue.kind == "enemyAttack" and "VfxEnemyAttack")
                or templates[cue.kind] or (Material.contact[cue.kind] and "VfxCardMaterial") or "VfxImpact"
            hit.effect = self:mount(hit, "", template, actor.x, actor.y)
        end
        if hit.effect and cue.kind == "enemyAttack" then EnemyFx.bind(hit, p, self.actors[cue.sourceId]) end
        if cue.kind == "number" and hit.effect then p:setText(hit.effect, tostring(cue.amount)) end
    end
    if t >= hit.at and self.heroContact and cue.enemyStyle and cue.targetId == "player" then
        local beats = cue.heroDamageBeats
        local reached = math.min(beats and #beats or 1, 1 + math.floor((t - hit.at) / 0.13))
        for i = (hit.healthBeat or 0) + 1, reached do self.heroContact(cue.id, beats and beats[i] or cue.amount) end
        hit.healthBeat = reached
    end
    if t >= hit.at and not hit.struck then
        hit.struck = true
        if cue.sound then
            if not cue.contactBeats then
                self:contactFeedback(hit, { amount = cue.suppressNumber and 0 or hit.total or cue.amount,
                    blocked = 0, breakGuard = cue.breakGuard or hit.breakGuard, sound = cue.sound }, hit.at)
            end
            while hit.repeatLead and hit.repeatLead.reusedBy do hit.repeatLead = hit.repeatLead.reusedBy end
            local repeatsBody = hit.repeatLead and hit.repeatLead.effect
            if repeatsBody then hit.repeatLead.flareTime = hit.repeatLead.elapsed end
            local firstContact = cue.contactBeats and cue.contactBeats[1]
            if hit.contactOnly and not repeatsBody and (not firstContact or (firstContact.amount > 0 and not firstContact.breakGuard)) then
                hit.effect = self:mount(hit, "", "VfxShard", actor.x, actor.y)
                if hit.effect then
                    p:setSize(hit.effect, 18, 75)
                    p:setRotZ(hit.effect, -36)
                    p:setImageColor(hit.effect, 1, 0.91, 0.68, 1)
                end
            end
        end
    end
    if t >= hit.at and cue.contactBeats then
        local reached = math.min(#cue.contactBeats, 1 + math.floor((t - hit.at) / 0.13))
        for i = (hit.contactBeat or 0) + 1, reached do
            self:contactFeedback(hit, cue.contactBeats[i], hit.at + (i - 1) * 0.13)
        end
        hit.contactBeat = reached
    end
    local tail = clamp((t - hit.at) / max(0.001, hit.duration - hit.at))
    if hit.numberAt then
        local age = clamp((t - hit.numberAt) / max(0.001, hit.duration - hit.numberAt))
        p:setPos(hit.number, actor.x + 56, actor.y + 51 + 30 * (1 - (1-age)^2))
        local pop = 1 + 0.22 * sin(pi * min(1, age * 3))
        p:setScale(hit.number, pop, pop)
    end
    if hit.breakAt then
        local age = clamp((t - hit.breakAt) / max(0.001, hit.duration - hit.breakAt))
        local dx, angle = 46 * age, 33 * age
        local y = actor.y + 12 * sin(pi * age) - 22 * age * age
        p:setPos(hit.left, actor.x - dx, y)
        p:setRotZ(hit.left, angle)
        p:setPos(hit.right, actor.x + dx, y)
        p:setRotZ(hit.right, -angle)
    end
    if hit.guardAt then
        local age = clamp((t - hit.guardAt) / 0.18)
        p:setScale(hit.guard, 1 + 0.65 * age, 1 - 0.45 * age)
        p:setImageColor(hit.guard, 0.55, 0.80, 0.93, (1 - age)^1.3)
    end
    if not hit.effect then return end
    if hit.contactOnly then
        p:setScale(hit.effect, 1 - tail, 1 - tail * tail)
        return
    end
    if Material.contact[cue.kind] then
        local paintTail = hit.flareTime and clamp((t - hit.flareTime) / max(.001, hit.duration - hit.flareTime)) or tail
        Material.sample(hit, p, self.actors, t, paintTail)
    elseif hit.profile then
        EnemyFx.sample(hit, p, t, tail)
    elseif cue.kind == "bite" then
        local gap = t < hit.at and (36 + 12 * sin(pi * t / hit.at) - 30 * (t / hit.at)^3) or (6 + 12 * tail)
        if cue.hitCount and cue.hitCount > 1 and t >= hit.at then
            local cycles = math.min(3, cue.hitCount - 1)
            gap = gap + 14 * math.abs(sin(pi * math.min(cycles, (t - hit.at) / .13)))
        end
        if hit.flareTime then
            gap = 6 + 13 * sin(pi * clamp((t - hit.flareTime) / .09))
        end
        p:setPos(p:child(hit.effect, "upper"), 0, gap)
        p:setPos(p:child(hit.effect, "lower"), 0, -gap)
        local scale = 1 - 0.40 * tail * tail
        p:setScale(hit.effect, scale, scale)
    elseif cue.kind == "crescent" or cue.kind == "slash" then
        Slash.sample(self, hit, self.actors[cue.sourceId] or actor)
    elseif hit.groundStrike then
        Heavy.sample(hit, p)
    elseif cue.kind == "heavy" then
        p:setScale(hit.effect, 0.86 + 0.45 * tail, 0.62 + 0.58 * sin(pi * tail))
    elseif cue.kind == "sweep" then
        p:setPos(hit.effect, actor.x - 26 + 48 * tail, actor.y + 22 * tail)
        p:setScale(hit.effect, 0.55 + sin(pi * tail) * 0.88, 1 - 0.68 * tail)
    elseif cue.kind == "guard" then
        local pulse = 0.84 + 0.24 * sin(pi * tail)
        p:setScale(hit.effect, pulse, pulse)
    end
end

-- Resolve draw-order references once at the dissolve boundary, then touch each facet once.
-- No actor art is cloned, decoded or traversed again on subsequent animation ticks.
local function dissolveFacets(root, count)
    local buckets = {{}, {}, {}, {}, {}, {}, {}}
    local n = 0
    local function append(children)
        for _, child in ipairs(children) do
            n = n + 1
            local bucket = buckets[1 + n % #buckets]
            bucket[#bucket + 1] = child
        end
    end
    local children = root:GetChildren()
    if count > 60 then
        for _, batch in ipairs(children) do append(batch:GetChildren()) end
    else
        append(children)
    end
    local facets = {}
    for _, bucket in ipairs(buckets) do
        for _, child in ipairs(bucket) do facets[#facets + 1] = child end
    end
    return facets
end

function Motion:revive(uid)
    local pose = self.poses[uid]
    if not pose or pose.kind ~= "death" then return false end
    self.poses[uid] = nil
    local root = self.rm:get(pose.actor.art)
    if root == pose.root then
        for i = 1, pose.hidden or 0 do self.p:setVisible(pose.facets[i], true) end
        self.p:setPos(root, 0, 0)
        self.p:setScale(root, 1, 1)
        self.p:setRotZ(root, 0)
    end
    return true
end

function Motion:retireActor(uid, pose)
    local actor, slotId = pose.actor, "MonsterSlot_" .. uid
    if self.rm:get(actor.art) == pose.root then self.rm:retire(actor.art) end
    if pose.slot and self.rm:get(slotId) == pose.slot then self.rm:retire(slotId) end
    if self.actors[uid] == actor then self.actors[uid] = nil end
end

function Motion:tick(dt)
    if self.rain then self:rainStep(dt) end
    local p = self.p
    for i = #self.hits, 1, -1 do
        local h = self.hits[i]
        self:sampleHit(h, dt)
        if h.elapsed >= h.duration then
            self.rm:retire(h.cue.id)
            self.rm:retire(h.cue.id .. "_number")
            self.rm:retire(h.cue.id .. "_breakL")
            self.rm:retire(h.cue.id .. "_breakR")
            self.rm:retire(h.cue.id .. "_block")
            table.remove(self.hits, i)
        end
    end
    for _, hit in ipairs(self.waiting) do
        hit.elapsed = min(0, hit.elapsed + dt)
        holdDeparture(self.poses[hit.cue.targetId], hit, dt)
    end
    while #self.hits < 8 and #self.waiting > 0 do
        local nextHit = table.remove(self.waiting, 1)
        if nextHit.repeatLead and not self.rm:get(nextHit.repeatLead.cue.id) then
            nextHit.contactOnly, nextHit.repeatLead = false, nil
        end
        self.hits[#self.hits + 1] = nextHit
        self:sampleHit(nextHit, 0)
    end
    for uid, pose in pairs(self.poses) do
        local actor = pose.actor
        local root = self.rm:get(actor.art) == pose.root and pose.root or nil
        pose.time = min(pose.duration, pose.time + dt)
        if pose.kind == "death" then pose.age = (pose.age or 0) + dt end
        local t = pose.time / pose.duration
        local side = actor.art == "BattleHeroPortrait" and 1 or -1
        local x, y, angle, sx, sy = 0, 0, 0, 1, 1
        if pose.kind == "arrive" then
            x, y = 24 * (1 - t)^2, 8 * (1 - t)^2
        elseif pose.kind == "playerStrike" then
            local lead = clamp(pose.time / max(0.05, pose.contact))
            local rebound = 1 - clamp((pose.time - pose.contact) / max(0.05, pose.duration - pose.contact))
            x = 18 * lead^2 * rebound^2
            sx, sy = 1 + 0.025 * lead * rebound, 1 - 0.02 * lead * rebound
        elseif pose.kind == "stagger" then
            x,y,angle,sx,sy = Heavy.stagger(pose.time,actor.boss)
        elseif pose.kind == "hurt" then
            local kick = sin(pi * t) * (1 - t)
            if uid == "player" then
                x, sx, sy = -22 * kick, 1 + 0.045 * kick, 1 - 0.04 * kick
            else
                x, angle = 23 * kick, -11 * kick
            end
        elseif pose.kind == "death" then
            local progress = clamp((pose.time - pose.contact) / (pose.duration - pose.contact))
            local drop = clamp(progress / 0.56)
            local eased = 1 - (1 - drop)^2
            if actor.departure == "flatten" then
                x, y, sx, sy = 6 * eased, -31 * eased, 1 + 0.17 * eased, 1 - 0.75 * eased
            elseif actor.departure == "dissolve" then
                y, sx, sy = 17 * progress, 1 - 0.18 * progress, 1 + 0.08 * progress
            else
                x, y, angle = 40 * eased, -37 * drop^2, -83 * eased
            end
            local release = actor.departure == "dissolve" and 0.19 or 0.59
            local dissolve = clamp((progress - release) / (1 - release))
            if dissolve > 0 and root then
                if not pose.facets then
                    pose.facets = dissolveFacets(root, self.rm:getSlot(actor.art).primitiveCount)
                    pose.hidden = 0
                end
                local hidden = math.floor(#pose.facets * dissolve)
                for i = pose.hidden + 1, hidden do p:setVisible(pose.facets[i], false) end
                pose.hidden = hidden
            end
        elseif pose.kind == "cast" then
            local charge = sin(pi * clamp(pose.time / max(.001, pose.contact)))
            x, y, angle, sy = -side * 9 * charge, 6 * charge, side * 6 * charge, 1 + .045 * charge
        elseif pose.kind == "dive" then
            local u = clamp(pose.time / pose.contact)
            local back = 1 - clamp((pose.time - pose.contact) / (pose.duration - pose.contact))
            x, y, angle = side * 65 * u * back, 39 * sin(pi * u) * back, -side * 19 * u * back
        else
            local forward = pose.kind == "heavy" and 46 or 32
            local lead = clamp(pose.time / max(0.001, pose.contact))
            local travel = lead < 0.62 and -8 * sin(pi * lead / 1.24)
                or -8 + (forward + 8) * clamp((lead - 0.62) / 0.38)
            local rebound = 1 - clamp((pose.time - pose.contact) / (pose.duration - pose.contact))
            x, angle = side * travel * rebound^2, -side * 6 * lead * rebound
        end
        if root then
            p:setPos(root, x, y)
            p:setScale(root, sx, sy)
            p:setRotZ(root, angle)
        end
        if t >= 1 or not root then
            if pose.kind == "death" then self:retireActor(uid, pose) end
            self.poses[uid] = nil
        end
    end
    self:tickIntents(dt)
end

local function applyIntentRest(p, entry)
    if entry.halo then
        p:setPos(entry.halo, entry.haloX, entry.haloY)
        p:setScale(entry.halo, 1, 1)
        if entry.haloColor then p:setImageColor(entry.halo, entry.haloColor) end
    end
    if entry.mark and entry.hasMark then
        p:setPos(entry.mark, entry.markX, entry.markY)
        p:setScale(entry.mark, 1, 1)
        if entry.markColor then p:setImageColor(entry.mark, entry.markColor) end
    end
    if entry.front then
        p:setPos(entry.front, entry.frontX, entry.frontY)
        p:setScale(entry.front, 1, 1)
        if entry.frontColor then p:setImageColor(entry.front, entry.frontColor) end
    end
    if entry.value then
        if entry.hasValue then
            p:setPos(entry.value, entry.valX, entry.valY)
            if entry.valColor then p:setFontColor(entry.value, entry.valColor) end
        end
        local vs = entry.valScale or 1
        p:setScale(entry.value, vs, vs)
    end
end

function Motion:sampleIntent(entry)
    local p = self.p
    if entry.mode == "pulse" then
        local u = clamp(entry.time / max(0.001, entry.duration))
        local wave = sin(pi * u)
        local valScale = (entry.valScale or 1) * (1 + 0.15 * wave)
        local iconScale = entry.tierChanged and (1 + 0.10 * wave) or 1
        if entry.halo then
            p:setPos(entry.halo, entry.haloX, entry.haloY)
            p:setScale(entry.halo, 1, 1)
            if entry.haloColor then p:setImageColor(entry.halo, entry.haloColor) end
        end
        if entry.front then
            if entry.mark and entry.hasMark then
                p:setPos(entry.mark, entry.markX, entry.markY)
                p:setScale(entry.mark, 1, 1)
                if entry.markColor then p:setImageColor(entry.mark, entry.markColor) end
            end
            p:setPos(entry.front, entry.frontX, entry.frontY)
            p:setScale(entry.front, iconScale, iconScale)
            if entry.frontColor then p:setImageColor(entry.front, entry.frontColor) end
        elseif entry.mark and entry.hasMark then
            p:setPos(entry.mark, entry.markX, entry.markY)
            p:setScale(entry.mark, iconScale, iconScale)
            if entry.markColor then p:setImageColor(entry.mark, entry.markColor) end
        end
        if entry.value then
            if entry.hasValue then
                p:setPos(entry.value, entry.valX, entry.valY)
                if entry.valColor then p:setFontColor(entry.value, entry.valColor) end
            end
            p:setScale(entry.value, valScale, valScale)
        end
    else
        local u = clamp(entry.time / max(0.001, entry.duration))
        local alpha = 1 - (1 - u) * (1 - u)
        local dy = 6 * (1 - alpha)
        if entry.halo then
            p:setPos(entry.halo, entry.haloX, entry.haloY + dy)
            p:setScale(entry.halo, 1, 1)
            if entry.haloColor then
                p:setImageColor(entry.halo, entry.haloColor.r, entry.haloColor.g, entry.haloColor.b,
                    (entry.haloColor.a or 1) * alpha)
            end
        end
        if entry.mark and entry.hasMark then
            p:setPos(entry.mark, entry.markX, entry.markY + dy)
            p:setScale(entry.mark, 1, 1)
            if entry.markColor then
                p:setImageColor(entry.mark, entry.markColor.r, entry.markColor.g, entry.markColor.b,
                    (entry.markColor.a or 1) * alpha)
            end
        end
        if entry.front then
            p:setPos(entry.front, entry.frontX, entry.frontY + dy)
            p:setScale(entry.front, 1, 1)
            if entry.frontColor then
                p:setImageColor(entry.front, entry.frontColor.r, entry.frontColor.g, entry.frontColor.b,
                    (entry.frontColor.a or 1) * alpha)
            end
        end
        if entry.value then
            if entry.hasValue then
                p:setPos(entry.value, entry.valX, entry.valY + dy)
                if entry.valColor then
                    p:setFontColor(entry.value, entry.valColor.r, entry.valColor.g, entry.valColor.b,
                        (entry.valColor.a or 1) * alpha)
                end
            end
            local vs = entry.valScale or 1
            p:setScale(entry.value, vs, vs)
        end
    end
end

function Motion:playIntent(uid, mode, spec)
    if not uid or not spec or not spec.halo then return end
    local entry = {
        mode = mode == "pulse" and "pulse" or "enter",
        time = 0,
        duration = mode == "pulse" and 0.20 or 0.26,
        slot = spec.slot,
        halo = spec.halo,
        mark = spec.mark,
        front = spec.front,
        value = spec.value,
        haloX = spec.haloX or 0,
        haloY = spec.haloY or 114,
        haloColor = spec.haloColor,
        markX = spec.markX or 0,
        markY = spec.markY or 114,
        markColor = spec.markColor,
        hasMark = spec.hasMark ~= false,
        frontX = spec.frontX or -5,
        frontY = spec.frontY or 112,
        frontColor = spec.frontColor,
        valX = spec.valX or 26,
        valY = spec.valY or 97,
        valColor = spec.valColor,
        valScale = spec.valScale or 1,
        hasValue = spec.hasValue == true,
        tierChanged = spec.tierChanged == true,
    }
    self.intents[uid] = entry
    self:sampleIntent(entry)
end

function Motion:syncIntentTarget(uid, spec)
    local entry = self.intents[uid]
    if not entry then return false end
    entry.slot = spec.slot
    entry.halo = spec.halo
    entry.mark = spec.mark
    entry.front = spec.front
    entry.value = spec.value
    entry.haloX = spec.haloX or entry.haloX
    entry.haloY = spec.haloY or entry.haloY
    entry.haloColor = spec.haloColor
    entry.markX = spec.markX or entry.markX
    entry.markY = spec.markY or entry.markY
    entry.markColor = spec.markColor
    entry.hasMark = spec.hasMark ~= false
    entry.frontX = spec.frontX or entry.frontX
    entry.frontY = spec.frontY or entry.frontY
    entry.frontColor = spec.frontColor
    entry.valX = spec.valX or entry.valX
    entry.valY = spec.valY or entry.valY
    entry.valColor = spec.valColor
    entry.valScale = spec.valScale or 1
    entry.hasValue = spec.hasValue == true
    self:sampleIntent(entry)
    return true
end

function Motion:clearIntent(uid, restore)
    local entry = self.intents[uid]
    if not entry then return end
    if restore then applyIntentRest(self.p, entry) end
    self.intents[uid] = nil
end

function Motion:tickIntents(dt)
    local p = self.p
    for uid, entry in pairs(self.intents) do
        local slotAlive = entry.slot and self.rm:get("MonsterSlot_" .. tostring(uid)) == entry.slot
        if not slotAlive then
            self.intents[uid] = nil
        else
            entry.time = min(entry.duration, entry.time + dt)
            if entry.time >= entry.duration then
                applyIntentRest(p, entry)
                self.intents[uid] = nil
            else
                self:sampleIntent(entry)
            end
        end
    end
end

function Motion:cancel()
    if self.finishHeroHealth then self.finishHeroHealth() end
    self:setRain(nil, false)
    for uid, entry in pairs(self.intents) do
        if entry.slot and self.rm:get("MonsterSlot_" .. tostring(uid)) == entry.slot then
            applyIntentRest(self.p, entry)
        end
    end
    for uid, pose in pairs(self.poses) do
        if pose.kind == "death" then
            self:retireActor(uid, pose)
        else
            local root = self.rm:get(pose.actor.art)
            if root == pose.root then
                self.p:setScale(root, 1, 1)
                self.p:setPos(root, 0, 0)
                self.p:setRotZ(root, 0)
            end
        end
    end
    -- Also covers numbers already handed to ResourceMgr after a saturated burst.
    if self.rm:owned("vfx") > 0 then self.rm:retireGroup("vfx") end
    self.hits, self.waiting, self.poses, self.intents = {}, {}, {}, {}
end

return Motion

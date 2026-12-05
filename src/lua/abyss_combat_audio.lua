-- Presentation-only semantic SFX resolution and deterministic throttling.
-- Resolves every cue exclusively through Theme.sound (zero magic asset IDs).
local M = {}

local ALIAS = {
    block_gain = 'shield_materialize',
    block_break_heavy = 'block_shatter',
    orb_channel_lightning = 'orb_channel',
    orb_channel_frost = 'orb_channel',
    orb_channel_dark = 'orb_channel',
    orb_channel_plasma = 'orb_channel',
    orb_lightning = 'orb_evoke_lightning',
    orb_lightning_zap = 'orb_passive_lightning',
    orb_frost = 'orb_passive_frost',
    orb_dark = 'orb_passive_dark',
    orb_plasma = 'orb_evoke',
    orb_focus = 'orb_passive_lightning',
    card_draw = 'card_draw_tick',
    card_exhaust = 'card_exhaust_burn',
    card_exhaust_heavy = 'burn_whoosh',
}

local CHANNEL_SPEC = {
    -- Critical combat milestones & actor voices: same-cue dedup only, never dropped by burst cap.
    victory = {'critical', 0.035, 4},
    defeat = {'critical', 0.035, 4},
    turn = {'critical', 0.035, 4},
    player_action = {'critical', 0.035, 4},
    -- Shield channel: shatter preempts absorb/materialize.
    block_break = {'shield', 0.075, 3},
    block_break_heavy = {'shield', 0.075, 3},
    block_shatter = {'shield', 0.075, 3},
    block_hit = {'shield', 0.075, 2},
    block_gain = {'shield', 0.075, 2},
    shield_materialize = {'shield', 0.075, 2},
    -- Impact channel: heavy / Geo slam / hurt preempt light hit.
    hit_heavy = {'impact', 0.065, 3},
    geo_slam = {'impact', 0.065, 3},
    hurt = {'impact', 0.065, 3},
    geo_thud = {'impact', 0.065, 2},
    geo_rock_impact = {'impact', 0.065, 2},
    hit = {'impact', 0.065, 2},
    -- Orb effect channel: evoke / lightning evoke preempt passive ticks.
    orb_evoke = {'orb_effect', 0.075, 3},
    orb_evoke_lightning = {'orb_effect', 0.075, 3},
    orb_lightning = {'orb_effect', 0.075, 3},
    orb_lightning_zap = {'orb_effect', 0.075, 2},
    orb_passive_lightning = {'orb_effect', 0.075, 2},
    orb_frost = {'orb_effect', 0.075, 2},
    orb_passive_frost = {'orb_effect', 0.075, 2},
    orb_dark = {'orb_effect', 0.075, 2},
    orb_passive_dark = {'orb_effect', 0.075, 2},
    orb_plasma = {'orb_effect', 0.075, 2},
    orb_focus = {'orb_effect', 0.075, 2},
    -- Orb channel cadence dedups Tempest/Rainbow bursts cleanly.
    orb_channel = {'orb_channel', 0.080, 2},
    orb_channel_lightning = {'orb_channel', 0.080, 2},
    orb_channel_frost = {'orb_channel', 0.080, 2},
    orb_channel_dark = {'orb_channel', 0.080, 2},
    orb_channel_plasma = {'orb_channel', 0.080, 2},
    -- Status & heal channel prevents AoE multi-target ear-blast.
    status = {'status', 0.100, 2},
    heal = {'status', 0.100, 2},
    -- Card UI channel: exhaust preempts hover/draw ticks.
    card_exhaust = {'card_ui', 0.055, 2},
    card_exhaust_burn = {'card_ui', 0.055, 2},
    card_exhaust_heavy = {'card_ui', 0.055, 2},
    burn_whoosh = {'card_ui', 0.055, 2},
    card_exhaust_ethereal = {'card_ui', 0.055, 2},
    card_hover = {'card_ui', 0.080, 1},
    card_draw = {'card_ui', 0.055, 1},
    card_draw_tick = {'card_ui', 0.055, 1},
    card_discard = {'card_ui', 0.055, 1},
    card_shuffle = {'card_ui', 0.055, 1},
    card_flutter = {'card_ui', 0.055, 1},
    card_flip = {'card_ui', 0.055, 1},
}

local BURST_WINDOW = 0.050
local BURST_CAP = 3

local function classify(cue)
    local spec = CHANNEL_SPEC[cue]
    if spec then return spec[1], spec[2], spec[3] end
    if type(cue) == 'string' and (cue:find('^enemy_die') or cue:find('^action_')) then
        return 'critical', 0.035, 4
    end
    return 'misc', 0.050, 2
end

function M.resolve(cue, themeSound)
    if type(cue) ~= 'string' or type(themeSound) ~= 'table' then return nil end
    local aliased = ALIAS[cue]
    if aliased and themeSound[aliased] then return themeSound[aliased] end
    return themeSound[cue]
end

local function burstFull(burst, now)
    local active = 0
    for i = 1, #burst do
        if now - burst[i] < BURST_WINDOW then active = active + 1 end
    end
    return active >= BURST_CAP
end

local function recordBurst(self, now)
    self.burstIndex = self.burstIndex % BURST_CAP + 1
    self.burst[self.burstIndex] = now
end

function M.new(sink)
    local self = {
        sink = sink,
        clock = 0,
        channels = {},
        burst = {},
        burstIndex = 0,
    }

    function self:advance(dt)
        if type(dt) == 'number' and dt > 0 and dt == dt and dt < math.huge then
            self.clock = self.clock + dt
        end
    end

    function self:reset()
        self.clock = 0
        self.channels = {}
        self.burst = {}
        self.burstIndex = 0
    end

    function self:play(cue)
        if not cue then return false end
        local channel, cooldown, priority = classify(cue)
        local now = self.clock
        local state = self.channels[channel]
        if state and (now - state.time) < cooldown then
            if channel == 'critical' then
                if state.cue == cue then return false end
            elseif priority <= state.priority then
                return false
            end
        end
        if priority <= 2 and burstFull(self.burst, now) then return false end
        self.channels[channel] = {time = now, priority = priority, cue = cue}
        if priority < 4 then recordBurst(self, now) end
        if self.sink then self.sink(cue) end
        return true
    end

    return self
end

return M

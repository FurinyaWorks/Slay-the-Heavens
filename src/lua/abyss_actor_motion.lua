-- Presentation samples only. Existing feedback poses still own actions and death.
local ByrdTrial = require('abyss_byrd_ground_trial')
local M = {}
local TAU = math.pi * 2

local HOVERING = {
    sentry = true,
    hexaghost = true,
    spheric_guardian = true,
    book_of_stabbing = true,
    bronze_orb = true,
    orb_walker = true,
    transient = true,
    byrd = true,
}

-- A visual clock never advances the committed action queue or catches up on resume.
function M.advance(clock, dt, config)
    assert(type(dt) == 'number' and dt == dt and dt >= 0 and dt < math.huge, 'invalid idle delta')
    return (clock + math.min(dt, config.maxDelta)) % config.period
end

-- Select once before composing the existing pose, hit and death transforms.
-- Death/escape must suppress breathing even when a hit or attack is still alive.
function M.state(actor, posed, effect, dying, escaping)
    if not actor then return 'inactive' end
    if dying or actor.hp <= 0 or actor.halfDead or actor.isDead or actor.isDying then return 'death' end
    if escaping or actor.escaped then return 'escape' end
    if effect and (effect.kind == 'damage' or effect.kind == 'hp_loss' or effect.kind == 'status_damage')
        and ((effect.detail.amount or 0) > 0 or (effect.detail.blocked or 0) > 0) then return 'hit' end
    if posed then return 'action' end
    return 'idle'
end

-- Preserve the phase seeds for the three renamed actor definitions.
local phaseSeeds = {raven_adept = 176, blue_guard = 32, red_guard = 313}
local function phase(id, definition)
    local hash, first = 0, 1
    local seed = phaseSeeds[definition]
    if seed and (id == definition or id:sub(1, #definition + 1) == definition .. '_') then
        hash, first = seed, #definition + 1
    end
    for i = first, #id do hash = (hash * 31 + id:byte(i)) % 360 end
    return hash / 360 * TAU
end

local function quantizeClock(clock, opts)
    local tier = opts and opts.qualityTier or 'A'
    if tier == 'B' then return math.floor(clock * 15) / 15 end
    if opts and opts.quantize ~= false then return math.floor(clock * 30) / 30 end
    return clock
end

local function isDefectPlayer(actor, id, opts)
    if id ~= 'player' then return false end
    return (actor and actor.character == 'defect') or (opts and opts.character == 'defect')
end

-- Portrait-only motion preserves the HP/intent/status and input hitbox positions.
-- Stable actor IDs replace the source's random starting animation track time.
-- Four scalar returns avoid one transform allocation per actor per frame.
function M.idle(actor, id, clock, state, config, nativeArtEnabled, opts)
    if state ~= 'idle' then return 0, 0, 1, 1 end
    if opts and (opts.hidden or opts.reducedMotion or opts.qualityTier == 'C') then return 0, 0, 1, 1 end
    if nativeArtEnabled ~= false and ByrdTrial.isGrounded(actor) then return 0, 0, 1, 1 end
    local definition = actor.definitionId or id
    local t = opts and quantizeClock(clock, opts) or clock
    local angle = t / config.period * TAU + phase(id, definition)
    local wave = math.sin(angle)
    if isDefectPlayer(actor, id, opts) then
        local poise = math.sin(angle * 1.15)
        return 0, config.lift * wave, 1 - config.scale * 0.35 * poise, 1 + config.scale * 0.85 * wave
    end
    if opts and opts.hoverEnabled ~= false and HOVERING[definition] and not ByrdTrial.isGrounded(actor) then
        local hover = config.hoverLift or 4.0
        return 0.5 * math.sin(angle * 0.5), hover * wave, 1, 1 + config.scale * 0.65 * wave
    end
    if definition == 'raven_adept' then
        return config.sway * wave, config.lift * wave / 2, 1, 1 + config.scale * wave / 2
    elseif definition == 'jaw_worm' or definition:find('slime', 1, true) then
        return 0, config.lift * wave / 2, 1 - config.scale * wave, 1 + config.scale * wave
    end
    return 0, config.lift * wave, 1 + config.scale * wave / 2, 1 + config.scale * wave
end

return M

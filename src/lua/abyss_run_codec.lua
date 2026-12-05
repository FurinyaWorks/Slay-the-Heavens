local Run = require('abyss_run')
local Seed = require('abyss_run_seed')
local Map = require('abyss_map')
local Random = require('abyss_sts_random')
local Encounters = require('abyss_encounter_queue')
local Relics = require('abyss_relic_pool')
local Pending = require('abyss_relic_pending')
local Admission = require('abyss_run_admission')
local M = {}
local classes = {ironclad=true, defect=true}
local profiles = {['full-source']=3, ['release-three-act']=3, ['competition-two-act']=2}
local streams = {'eventRng','miscRng','treasureRng','cardRng'}
local fields = {'act','floor','hp','maxHp','gold','potions','relics','relicCounters','deck','elapsedSeconds'}
local continuation = {'nextDeckUid','roomGeneration','combatGeneration','seed','scoreStats','victories',
    'cardRarityOffset','unknown','bossInitialization','bossHistory','keys','endingUnlocked','endingWinEligible',
    'mapBirthAct','mapBirthContext','potionChanceModifier','shopPurgeCount','nodeFlow',
    'shopRemoveCount','shopRelicRewardSerial','masterMaxOrbs','neowStatus','neowHistorySource','secretPortal'}
local function integer(value, minimum, maximum)
    return type(value)=='number' and value%1==0 and value>=minimum and value<=maximum
end
local function natural(value)
    return integer(value,0,2147483647)
end
local function validSecretPortal(value, act)
    return value==nil or (act==3 and (value=='armed' or value=='used'))
end
local function validateContinuation(state, act)
    assert(natural(state.nextDeckUid) and natural(state.roomGeneration) and natural(state.seed) and natural(state.victories))
    assert(integer(state.cardRarityOffset,-40,5))
    for _, key in ipairs({'combatGeneration','shopPurgeCount','shopRemoveCount','shopRelicRewardSerial','masterMaxOrbs'}) do
        assert(state[key]==nil or natural(state[key]))
    end
    for _, key in ipairs({'scoreStats','unknown','keys','bossInitialization'}) do assert(type(state[key])=='table') end
    for _, key in ipairs({'startingMaxHp','normalWins','bosses','champion','perfect','goldGained','mysteryRooms'}) do
        assert(state.scoreStats[key]==nil or natural(state.scoreStats[key]))
    end
    for key, kind in pairs({bossHistory='table',mapBirthContext='table',nodeFlow='table',endingUnlocked='boolean',
        endingWinEligible='boolean',neowStatus='string',neowHistorySource='string'}) do
        assert(state[key]==nil or type(state[key])==kind)
    end
    assert(validSecretPortal(state.secretPortal, act))
    assert(state.mapBirthAct==nil or integer(state.mapBirthAct,1,3))
    assert(state.potionChanceModifier==nil or integer(state.potionChanceModifier,-2147483648,2147483647))
end
local function savedCharacter(p)
    if p.defaultGeo==nil then return p.character end
    if p.defaultGeo==true and p.character==nil then
        return Admission.defaultCharacter({},p.campaignProfile)
    end
end
local function validPlayerSeed(p)
    -- V1 also used seedSource='player' for platform-injected seeds.
    if p.playerSeed==nil then return true end
    if p.seedSource~='player' then return false end
    local ok, seed, code = pcall(Seed.player,p.playerSeed)
    return ok and code==p.playerSeed and seed==p.seed
end
local function validIdentity(p)
    local limit = profiles[p.campaignProfile]
    return classes[savedCharacter(p)] and limit and integer(p.act,1,limit)
        and integer(p.ascension,0,14) and type(p.seed)=='string'
        and (p.seedSource=='player' or p.seedSource=='generated') and validPlayerSeed(p)
end
local function items(list, predicate, bound)
    if type(list)~='table' then return false end
    for k,v in pairs(list) do
        if not integer(k,1,bound) or not predicate(v) then return false end
    end
    return true
end
local function id(value)
    return type(value)=='string' and value~=''
end
local function card(value)
    return type(value)=='table' and id(value.cardId) and natural(value.uid)
        and type(value.upgraded)=='boolean' and (value.upgrades==nil or natural(value.upgrades))
end
local function validInventory(p)
    return integer(p.potionSlots,0,99) and items(p.potions,id,p.potionSlots)
        and items(p.relics,id,#p.relics) and items(p.deck,card,#p.deck) and type(p.relicCounters)=='table'
end
local function validPortalJump(p, map)
    local jump = map.portalJump
    if jump==nil then return true end
    if p.act~=3 or not integer(jump,2,#map.path) or map.path[jump]~='f50_l4' then return false end
    if map.wingedJumps~=nil then
        if type(map.wingedJumps)~='table' then return false end
        for _, step in ipairs(map.wingedJumps) do if step==jump then return false end end
    end
    return true
end
local function validMap(p)
    local map = p.mapState
    return type(map)=='table' and map.seed==p.seed and items(map.path,id,#map.path)
        and type(map.visited)=='table' and map.currentNodeId==(map.path[#map.path] or false)
        and validPortalJump(p,map)
end
local function restoreRng(run,p)
    for _, name in ipairs(streams) do
        local snap = p.rngCounters[name]
        assert(type(snap)=='table' and (snap.counter==nil or natural(snap.counter)))
        run[name] = Random.restore(snap)
    end
    for name, rng in pairs(p.rngCounters.shopRng) do
        assert(type(rng)=='table' and (rng.counter==nil or natural(rng.counter)))
        run.shopRng = run.shopRng or {}
        run.shopRng[name] = Random.restore(rng)
    end
end

function M.valid(p)
    if not validIdentity(p) or not validMap(p) or not validInventory(p) then return false end
    for _, key in ipairs({'floor','hp','maxHp','gold'}) do
        if not natural(p[key]) then return false end
    end
    local elapsed = p.elapsedSeconds
    if type(p.continuation)~='table' or not validSecretPortal(p.continuation.secretPortal, p.act) then return false end
    if p.mapState.portalJump~=nil and p.continuation.secretPortal~='used' then return false end
    return type(elapsed)=='number' and elapsed>=0 and elapsed<math.huge and p.hp>0 and p.hp<=p.maxHp
        and type(p.rngCounters)=='table'
end
local function snapshotStreams(run)
    local state = {}
    for _, name in ipairs(streams) do state[name] = Random.snapshot(run[name]) end
    state.shopRng = {}
    for name, rng in pairs(run.shopRng or {}) do state.shopRng[name] = Random.snapshot(rng) end
    return state
end
local function safeBoundary(run,map)
    return run.phase=='map' and not run.combat and not run.rewards and not Pending.owner(run)
        and (not run.nodeFlow or run.nodeFlow.complete) and map.runSeed==run.runSeed and (map.act or 1)==run.act
end
function M.capture(run,map)
    if next(run.pendingCombatRewards or {}) then return nil,'pending_rewards' end
    if not safeBoundary(run,map) then return nil end
    local defaultGeo = run.character==nil and Admission.defaultCharacter(run.data,run.campaignProfile)~=nil
    -- A Geo record has no explicit character, so readers without this variant reject it.
    local p = {schemaVersion=1, campaignProfile=run.campaignProfile,
        character=run.character, defaultGeo=defaultGeo or nil,
        ascension=run.ascension or 0, seed=run.runSeed, seedSource=run.seedSource or 'generated',
        playerSeed=run.playerSeed, potionSlots=run.potionSlots or run.data.rules.player.potionSlots, continuation={}}
    for _, key in ipairs(fields) do p[key] = run[key] end
    for _, key in ipairs(continuation) do p.continuation[key] = run[key] end
    p.relicCounters = p.relicCounters or {}
    p.rngCounters = snapshotStreams(run)
    p.continuation.encounters = Encounters.snapshot(run.encounters)
    if run.relicPool then p.continuation.relicPool = Relics.snapshot(run.relicPool) end
    local visited = {}
    for _, node in ipairs(map.path) do visited[node] = true end
    p.mapState = {seed=map.runSeed,path=map.path,currentNodeId=map.currentNodeId or false,
        visited=visited,wingedJumps=map.wingedJumps,portalJump=map.portalJump}
    return p
end

local function restoreMap(run,state)
    local map = Map.generate(run.data,state.seed,run.act,run.mapBirthContext)
    local jumps, visited = {}, {}
    for _, step in ipairs(state.wingedJumps or {}) do jumps[step] = true end
    local portalJump = state.portalJump
    if portalJump~=nil then
        assert(run.act==3 and run.secretPortal=='used')
        assert(integer(portalJump,2,#state.path) and not jumps[portalJump] and state.path[portalJump]=='f50_l4')
    end
    for i, node in ipairs(state.path) do
        local isPortal = portalJump==i
        local boost = Map.prepareEmeraldBoost(map,node,jumps[i],isPortal)
        assert(Map.choose(map,node,jumps[i],isPortal))
        if boost then assert(Map.commitEmeraldBoost(map,node,boost)) end
        visited[node] = true
    end
    assert(map.portalJump==portalJump)
    for node in pairs(visited) do assert(state.visited[node]==true) end
    for node in pairs(state.visited) do assert(visited[node]) end
    assert(map.floor==run.floor or map.floor==0 and run.floor==1)
    return map
end

function M.restore(data,p,options)
    if p.defaultGeo then
        assert(p.character==nil and Admission.defaultCharacter(data,p.campaignProfile,options))
    end
    local run = Run.new(data,p.seed,{experimental=true,campaign=true,
        campaignProfile=p.campaignProfile,character=p.character,ascension=p.ascension,playerSeed=p.playerSeed,
        ineffaCharacter=options==true or type(options)=='table' and options.ineffaCharacter==true})
    run.seedSource,run.potionSlots = p.seedSource,p.potionSlots
    for _, key in ipairs(fields) do run[key] = p[key] end
    local state = p.continuation
    validateContinuation(state, p.act)
    for _, key in ipairs(continuation) do
        if state[key]~=nil then run[key] = state[key] end
    end
    restoreRng(run,p)
    run.encounters = Encounters.restore(state.encounters)
    assert((run.encounters.act or 1)==run.act and run.encounters.rawSeed==run.runSeed)
    if run.relicPool then run.relicPool = Relics.restore(state.relicPool,run.relicPool.catalog) end
    return run,restoreMap(run,p.mapState)
end

return M

local Wire = require('abyss_save_wire')
local Codec = require('abyss_run_codec')
local M = {}
local slots = {meta='STH_SaveMeta_v1', progress='STH_Progress_v1', resume='STH_RunResume_v1'}
local classes = {ironclad=true, defect=true}
local function failure(reason) return {ok=false,reason=reason} end
local function integer(value)
    return type(value)=='number' and value%1==0 and math.abs(value)<=9007199254740991
end

local function rolePair(pair, predicate)
    if type(pair)~='table' then return false end
    for key in pairs(pair) do if not classes[key] then return false end end
    return predicate(pair.ironclad) and predicate(pair.defect)
end

local function progress(p, writing)
    if not rolePair(p.unlockedAscension,integer) then return false end
    if not rolePair(p.victories,function(n) return integer(n) and n>=0 end) then return false end
    if not rolePair(p.neowUnlocked,function(v) return type(v)=='boolean' end) then return false end
    if type(p.achievements)~='table' then return false end
    for id, value in pairs(p.achievements) do
        if type(id)~='string' or id=='' or value~=true then return false end
    end
    for role in pairs(classes) do
        local value = p.unlockedAscension[role]
        local clamped = math.max(0,math.min(14,value))
        if writing then p.unlockedAscension[role] = clamped
        elseif value~=clamped then return false end
    end
    return true
end

local validators = {
    meta=function(p) return classes[p.activeClass] and integer(p.lastUpdated) and type(p.buildTag)=='string' end,
    progress=progress,
    resume=function(p) return p.cleared==true or Codec.valid(p) end,
}

local function validate(kind,p,writing)
    if type(p)~='table' then return failure('invalid_payload') end
    if p.schemaVersion~=1 then return failure('unsupported_version') end
    local called, valid = pcall(validators[kind],p,writing)
    if not called or not valid then return failure('invalid_fields') end
end

local function seal(p)
    p.checksum = nil
    p.checksum = Wire.checksum(Wire.encode(p))
    return Wire.encode(p)
end

local function verified(kind,payload)
    local called,p = pcall(Wire.decode,payload)
    if not called then return failure('invalid_payload') end
    local invalid = validate(kind,p)
    if invalid then return invalid end
    local checksum = p.checksum
    if seal(p)~=payload or checksum~=p.checksum then return failure('checksum_mismatch') end
    return {ok=true,value=p}
end

-- The host returns a payload (or nil for an empty slot) and acknowledges
-- writes/deletes with true. An absent adapter gets an isolated session store.
function M.new(host)
    host = host or {}
    local store, memory = {}, {}
    local resume
    local offline = not (host.readSlot or host.writeSlot or host.deleteSlot)
    local function call(method,key,payload)
        local adapter = host[method]
        if type(adapter)=='function' then return pcall(adapter,key,payload) end
        if not offline then return false end
        if method=='readSlot' then return true,memory[key] end
        memory[key] = payload
        return true,true
    end

    local function read(kind)
        local called,payload = call('readSlot',slots[kind])
        if not called or payload==false then return failure('read_failed') end
        if payload==nil then return failure('empty_slot') end
        return verified(kind,payload),payload
    end

    local function write(kind,p)
        local copied,value = pcall(function() return Wire.decode(Wire.encode(p)) end)
        if not copied then return failure('invalid_payload') end
        local invalid = validate(kind,value,true)
        if invalid then return invalid end
        local payload = seal(value)
        if #payload>262144 then return failure('payload_too_large') end
        local called,accepted = call('writeSlot',slots[kind],payload)
        if not called or accepted~=true then return failure('write_failed') end
        return {ok=true,bytes=#payload},payload
    end

    local function checkResumeSlot()
        local called,payload = call('readSlot',slots.resume)
        if not called or payload==false then return failure('read_failed') end
        if payload~=resume.payload then
            resume={}
            return failure('resume_slot_changed')
        end
    end

    function store.readMeta() return (read('meta')) end
    function store.writeMeta(p) return (write('meta',p)) end
    function store.readProgress() return (read('progress')) end
    function store.writeProgress(p) return (write('progress',p)) end
    function store.saveRunResume(run,map)
        if resume and (not resume.available or resume.run and resume.run~=run) then
            return failure('resume_slot_unavailable')
        end
        local called,p,reason = pcall(Codec.capture,run,map)
        if not called or not p then return failure(reason or 'unsafe_checkpoint') end
        local changed=resume and checkResumeSlot()
        if changed then return changed end
        local result,payload=write('resume',p)
        if resume and result.ok then resume.run,resume.payload=run,payload end
        return result
    end
    local function restoreRunResume(data,options)
        local result,payload = read('resume')
        if not result.ok then return result end
        if result.value.cleared==true then return failure('empty_slot'),payload end
        local called,run,map = pcall(Codec.restore,data,result.value,options)
        if not called then return failure('invalid_checkpoint') end
        return {ok=true,run=run,map=map},payload
    end
    function store.restoreRunResume(data,options)
        return (restoreRunResume(data,options))
    end
    -- Title admission owns this Store instance's write/delete access. Other
    -- callers retain the unscoped operations until a host opens the slot.
    function store.openRunResume(data,admit,options)
        resume={}
        if not admit then return failure('resume_slot_unavailable') end
        local saved,payload=restoreRunResume(data,options)
        if saved.ok and not admit(saved.run) then return failure('resume_slot_unavailable') end
        if saved.ok or saved.reason=='empty_slot' then
            resume={available=true,run=saved.run,payload=payload}
        end
        return saved
    end
    function store.clearRunResume(run)
        if resume then
            if not run or resume.run~=run then return {ok=true} end
            local changed=checkResumeSlot()
            if changed then
                if changed.reason=='resume_slot_changed' then return {ok=true} end
                return changed
            end
        end
        local called,accepted = call('deleteSlot',slots.resume)
        if called and accepted==true then
            if resume then resume.run,resume.payload=nil,nil end
            return {ok=true}
        end
        local result,payload = write('resume',{schemaVersion=1,cleared=true})
        if not result.ok then return failure('delete_failed') end
        if resume then resume.run,resume.payload=nil,payload end
        return result
    end
    function store.beforeNodeEntry(run,map)
        if not offline then store.saveRunResume(run,map) end
    end
    local lastRun, lastFlow, lastRewards, lastPhase
    function store.syncRun(run,map)
        if offline or not run then return end
        local phase, flow, rewards = run.phase, run.nodeFlow, run.pendingCombatRewards
        if run==lastRun and flow==lastFlow and rewards==lastRewards and phase==lastPhase then return end
        local result
        if phase=='victory' or phase=='defeat' then
            result = store.clearRunResume(run)
        elseif phase=='map' then
            result = store.saveRunResume(run,map)
        end
        if not result or result.ok or result.reason=='unsafe_checkpoint' or result.reason=='pending_rewards' then
            lastRun,lastFlow,lastRewards,lastPhase = run,flow,rewards,phase
        end
    end
    return store
end

return M

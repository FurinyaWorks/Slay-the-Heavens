local Data = require('abyss_data')
local Map = require('abyss_map')
local Run = require('abyss_run')
local Store = require('abyss_save_store')
local Wire = require('abyss_save_wire')
local Codec = require('abyss_run_codec')

local slot = 'STH_RunResume_v1'
local function checkpoint(profile, character, ascension, ineffaCharacter)
    local run = Run.new(Data, '5151', {
        experimental=true, campaign=true, campaignProfile=profile, character=character, ascension=ascension,
        ineffaCharacter=ineffaCharacter,
    })
    local map = Map.generate(run.data, run.runSeed, run.act, assert(Run.freezeMapContext(run)))
    for _=1,8 do assert(Map.choose(map, Map.available(map)[1].id)) end
    run.floor = map.floor
    return run, map
end

local function eliteCount(map)
    local count = 0
    for _, node in ipairs(map.nodes) do if node.type=='elite' then count=count+1 end end
    return count
end

local function checkA14(original, restored)
    local run = restored.run
    assert(run.ascension==14 and run.data.rules.ascension==14, 'A14 must rebuild the rules')
    local bane
    for _, card in ipairs(run.data.cards.cards) do
        if card.id=='ascenders_bane' then bane=card end
    end
    assert(bane and bane.type=='curse' and bane.ethereal and bane.cost==-2, 'missing A14 Curse definition')
    assert(run.deck[#run.deck].cardId=='ascenders_bane', 'missing A14 Curse instance')
    local normalMap = Map.generate(Data, run.runSeed, run.act)
    assert(eliteCount(restored.map)>eliteCount(normalMap), 'A14 must rebuild increased elite density')
    assert(Wire.encode(restored.map)==Wire.encode(original), 'A14 map and walked path must match')
end

local function adapter()
    local slots, writes = {}, 0
    return {
        writeSlot=function(key, payload) slots[key]=payload; writes=writes+1; return true end,
        readSlot=function(key) return slots[key] end,
    }, function() return writes end
end

for _, profile in ipairs({'competition-two-act', 'release-three-act'}) do
    local run, map = checkpoint(profile, nil, 14)
    assert(run.character==nil and run.characterProfile==nil, 'fixture must use the unprepared Geo loadout')
    local host = adapter()
    local saved = Store.new(host).saveRunResume(run, map)
    assert(saved.ok, profile .. ' default Geo save: ' .. tostring(saved.reason))
    local raw = host.readSlot(slot)
    local record = Wire.decode(raw)
    assert(record.character==nil and record.defaultGeo==true)
    local reader = Store.new(host)
    local restored = reader.restoreRunResume(Data)
    assert(restored.ok, restored.reason)
    checkA14(map, restored)
    local resumed = restored.run
    assert(resumed.character==nil and resumed.characterProfile==nil and resumed.campaignProfile==profile)
    assert(Wire.encode(resumed.data.cards.starter_deck)==Wire.encode(run.data.cards.starter_deck))
    assert(Wire.encode(resumed.data.rules.player)==Wire.encode(run.data.rules.player))
    assert(Wire.encode(resumed.deck)==Wire.encode(run.deck))
    assert(reader.saveRunResume(resumed, restored.map).ok and host.readSlot(slot)==raw)
    record.character = 'defect'
    assert(not Codec.valid(record), 'Geo marker must reject a conflicting character')
end

for _, character in ipairs({'ironclad', 'defect'}) do
    local ineffa = character=='defect'
    local run, map = checkpoint('release-three-act', character, 14, ineffa)
    local host, writeCount = adapter()
    assert(Store.new(host).saveRunResume(run, map).ok)
    local raw = host.readSlot(slot)
    local record = Wire.decode(raw)
    assert(record.character==character and record.defaultGeo==nil, 'explicit v1 bytes must omit the Geo marker')
    local reader = Store.new(host)
    if ineffa then
        assert(reader.restoreRunResume(Data).reason=='invalid_checkpoint', 'defect resume requires ineffaCharacter=true')
    end
    local restored = reader.restoreRunResume(Data, ineffa and {ineffaCharacter=true} or nil)
    assert(restored.ok and restored.run.character==character and restored.run.characterProfile.id==character)
    checkA14(map, restored)
    assert(reader.saveRunResume(restored.run, restored.map).ok and host.readSlot(slot)==raw)
    run.character = nil
    assert(reader.saveRunResume(run, map).reason=='invalid_fields')
    assert(writeCount()==2 and host.readSlot(slot)==raw, 'prepared data with no role must preserve the old slot')
end

local run, map = checkpoint('full-source')
local host, writeCount = adapter()
assert(Store.new(host).saveRunResume(run, map).reason=='invalid_fields')
assert(writeCount()==0, 'an unmarked full-source run must not acquire a role')

print('NATIVE_SAVE_GEO_IDENTITY 5 passed')

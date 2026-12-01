local Store = require('abyss_save_store')
local Wire = require('abyss_save_wire')
local Run = require('abyss_run')
local Map = require('abyss_map')
local Random = require('abyss_sts_random')
local Data = require('abyss_data')
local Acts = require('abyss_acts')
local resume, progress, meta = 'STH_RunResume_v1','STH_Progress_v1','STH_SaveMeta_v1'
local count = 0
local function test(name, action)
    action()
    count = count + 1
    print('PASS '..name)
end
local function same(a,b)
    assert(Wire.encode(a)==Wire.encode(b),'different values')
end
local function host(slots)
    return {
        readSlot=function(key) return slots[key] end,
        writeSlot=function(key,value) slots[key]=value; return true end,
        deleteSlot=function(key) slots[key]=nil; return true end,
    }
end
local function checkpoint(class,act)
    local run = Run.new(Data,'-812345678912345678',{experimental=true,campaign=true,character=class})
    for chapter=1,act-1 do
        local floor=Acts.get(chapter).last
        run.phase,run.pendingAct,run.floor='act_transition',chapter+1,floor
        run.nodeFlow={floor=floor,complete=true,roomKind='boss_treasure',result='boss_treasure_complete'}
        assert(Run.advanceAct(run))
    end
    local map=Map.generate(run.data,run.runSeed,act,assert(Run.mapContext(run)))
    for _=1,12 do assert(Map.choose(map,Map.available(map)[1].id)) end
    run.floor,run.hp,run.gold,run.elapsedSeconds,run.roomGeneration=map.floor,43,287,1462.375,29
    run.maxHp=run.maxHp+7
    run.seedSource,run.ascension=class=='ironclad' and 'player' or 'generated',act==2 and 7 or 14
    run.potionSlots,run.potions=3,{[1]='fire_potion',[3]='energy_potion'}
    run.relics[#run.relics+1]='pen_nib'
    if class=='defect' then run.relics[#run.relics+1]='inserter' end
    run.relicCounters={pen_nib=8,inserter=1}
    for i=1,19 do
        run.deck[#run.deck+1]={uid=run.nextDeckUid,cardId=run.deck[1].cardId,upgraded=i%2==0}
        run.nextDeckUid=run.nextDeckUid+1
    end
    run.deck[1].upgraded,run.deck[1].upgrades=true,1
    if class=='ironclad' then
        local special={{cardId='ritual_dagger',misc=18},{cardId='rampage',rampageBonus=8},
            {cardId='searing_blow',upgrades=5,searingBlowCopyUpgrades=5}}
        for _,entry in ipairs(special) do
            entry.uid,entry.upgraded=run.nextDeckUid,true
            run.deck[#run.deck+1]=entry
            run.nextDeckUid=run.nextDeckUid+1
        end
    end
    run.shopRng={merchant=Random.fromSeed('32'),potion=Random.fromSeed('11')}
    Random.randomInt(run.shopRng.potion,4)
    for _,name in ipairs({'eventRng','miscRng','cardRng','treasureRng'}) do
        Random.randomInt(run[name],13)
        Random.randomFloat(run[name])
        Random.shuffle(run[name],{1,2,3,4})
    end
    return run,map
end
local slots = {}
local writer = Store.new(host(slots))
local fixtureRun,fixtureMap
test('canonical wire and FNV-1a vectors',function()
    assert(Wire.checksum('')=='811c9dc5' and Wire.checksum('hello')=='4f9f2cab')
    local complex={label='line\n"\\%00\0\255',nested={true,false,-2147483649},['1']='key',[1]='index'}
    same(complex,Wire.decode(Wire.encode(complex)))
    assert(Wire.encode({b=1,a=2})==Wire.encode({a=2,b=1}))
    assert(not pcall(Wire.decode,'t2:s1:ayn'))
end)
for act,class in ipairs({'ironclad','defect'}) do
    test(class..' full cross-instance restore',function()
        local run,map=checkpoint(class,act+1)
        local written=writer.saveRunResume(run,map)
        assert(written.ok,written.reason)
        print('BYTES '..class..' Act '..run.act..' '..resume..' '..written.bytes)
        local restored=Store.new(host(slots)).restoreRunResume(Data)
        assert(restored.ok,restored.reason)
        local copy=restored.run
        for _,key in ipairs({'deck','relics','relicCounters','potions','potionSlots','gold','hp','maxHp','act','floor',
            'seedSource','runSeed','ascension','elapsedSeconds','shopRng','nextDeckUid','unknown','encounters','relicPool'}) do
            same(run[key],copy[key])
        end
        same(map,restored.map)
        assert(copy.deck~=run.deck and restored.map.path~=map.path)
        local serialized=slots[resume]
        assert(Store.new(host(slots)).saveRunResume(copy,restored.map).ok)
        assert(slots[resume]==serialized)
        for _,key in ipairs({'eventRng','miscRng','cardRng','treasureRng'}) do
            same(Random.snapshot(run[key]),Random.snapshot(copy[key]))
            for _=1,4 do assert(Random.randomLongHex(run[key])==Random.randomLongHex(copy[key])) end
        end
        fixtureRun,fixtureMap=run,map
    end)
end
test('meta and progress round trip with canonical class keys',function()
    local p={schemaVersion=1,unlockedAscension={ironclad=-4,defect=20},victories={ironclad=3,defect=8},
        neowUnlocked={ironclad=true,defect=false},achievements={['escaped:act2']=true,victory=true}}
    local m={schemaVersion=1,activeClass='defect',lastUpdated=1796200000,buildTag='2.6.0-dev'}
    local mw,pw=writer.writeMeta(m),writer.writeProgress(p)
    assert(mw.ok and pw.ok)
    print('BYTES '..meta..' '..mw.bytes)
    print('BYTES '..progress..' '..pw.bytes)
    local reader=Store.new(host(slots))
    local saved=assert(reader.readProgress().value)
    assert(p.unlockedAscension.defect==20 and p.unlockedAscension.ironclad==-4)
    same(saved.unlockedAscension,{ironclad=0,defect=14})
    same(saved.victories,p.victories)
    same(saved.achievements,p.achievements)
    same(saved.neowUnlocked,p.neowUnlocked)
    local loaded=assert(reader.readMeta().value)
    assert(type(loaded.checksum)=='string')
    loaded.checksum=nil
    same(loaded,m)
    p.victories.silent=1
    assert(writer.writeProgress(p).reason=='invalid_fields')
    same(saved,reader.readProgress().value)
end)
test('corruption and unsupported inputs fail closed',function()
    local original=slots[resume]
    local function rejected(changes, reason, rehash)
        local p=Wire.decode(original)
        changes(p)
        if rehash then
            p.checksum=nil
            p.checksum=Wire.checksum(Wire.encode(p))
        end
        slots[resume]=Wire.encode(p)
        local result=writer.restoreRunResume(Data)
        assert(not result.ok and result.reason==reason,result.reason)
    end
    rejected(function(p) p.gold=p.gold+1 end,'checksum_mismatch')
    rejected(function(p) p.schemaVersion=2 end,'unsupported_version',true)
    rejected(function(p) p.hp=nil end,'invalid_fields',true)
    rejected(function(p) p.rngCounters.cardRng=nil end,'invalid_checkpoint',true)
    for _,class in ipairs({'silent','watcher'}) do
        rejected(function(p) p.character=class end,'invalid_fields',true)
    end
    rejected(function(p) p.ascension=15 end,'invalid_fields',true)
    slots[resume]=original:sub(1,-2)
    assert(writer.restoreRunResume(Data).reason=='invalid_payload')
    slots[resume]='{"schemaVersion":1}'
    assert(writer.restoreRunResume(Data).reason=='invalid_payload')
    slots[resume]=original
    assert(writer.restoreRunResume(Data).ok)
end)
test('unsafe combat and room phases preserve prior checkpoint',function()
    local original=slots[resume]
    for _,phase in ipairs({'combat','node','reward','act_transition'}) do
        fixtureRun.phase=phase
        assert(writer.saveRunResume(fixtureRun,fixtureMap).reason=='unsafe_checkpoint')
        assert(slots[resume]==original)
    end
    fixtureRun.phase='map'
end)
for _,outcome in ipairs({'victory','defeat','abandon'}) do
    test('clear at '..outcome,function()
        assert(writer.saveRunResume(fixtureRun,fixtureMap).ok)
        if outcome=='abandon' then assert(writer.clearRunResume().ok)
        else
            fixtureRun.phase=outcome
            writer.syncRun(fixtureRun,fixtureMap)
            fixtureRun.phase='map'
            writer.syncRun(fixtureRun,fixtureMap)
            fixtureRun.phase=outcome
            writer.syncRun(fixtureRun,fixtureMap)
            fixtureRun.phase='map'
        end
        assert(Store.new(host(slots)).restoreRunResume(Data).reason=='empty_slot')
    end)
end
test('offline store is session local and failing host stays fail closed',function()
    local offline=Store.new()
    assert(offline.saveRunResume(fixtureRun,fixtureMap).ok)
    assert(offline.restoreRunResume(Data).ok)
    assert(Store.new().restoreRunResume(Data).reason=='empty_slot')
    assert(offline.clearRunResume().ok)
    assert(offline.restoreRunResume(Data).reason=='empty_slot')
    local broken=Store.new({readSlot=function() error('offline') end,writeSlot=function() return false end})
    assert(broken.restoreRunResume(Data).reason=='read_failed')
    assert(broken.saveRunResume(fixtureRun,fixtureMap).reason=='write_failed')
    assert(broken.clearRunResume().reason=='delete_failed')
end)
print('NATIVE_SAVE_V1 '..count..' passed')

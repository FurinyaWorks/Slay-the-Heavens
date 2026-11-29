-- The immutable 319009d5 JVM vectors keep upstream source IDs. The exact #949
-- substitutions apply only to their current-runtime expectation, not the
-- production pool, shuffle or the historical checkpoint presented for restore.
local P,R,C=require('abyss_relic_pool'),require('abyss_sts_random'),require('abyss_combat')
local M={}
local renames={rare={old='Gambling Chip',current='Tactical Badge'},boss={old='SlaversCollar',current='ArenaCollar'}}
local function same(a,b,path)
 assert(type(a)==type(b),'type mismatch: '..path)
 if type(a)~='table' then assert(a==b,path..': '..tostring(a)..' ~= '..tostring(b));return end
 for k,v in pairs(a) do same(v,b[k],path..'.'..tostring(k)) end
 for k in pairs(b) do assert(a[k]~=nil,'missing '..path..'.'..tostring(k)) end
end
local function currentQueues(queues)
 local expected,changed={},{}
 for tier,source in pairs(queues) do
  local projected={};expected[tier]=projected
  for i,id in pairs(source) do
   for renameTier,row in pairs(renames) do
    assert(id~=row.current,'current ID in immutable JVM vector: '..id)
    if id==row.old then
     assert(tier==renameTier and not changed[tier],'nonunique or wrong-tier historical migration: '..id)
     changed[tier]=true;id=row.current
    end
   end
   projected[i]=id
  end
 end
 for tier in pairs(renames) do assert(changed[tier],'missing historical migration in '..tier) end
 return expected
end
M.currentQueues=currentQueues
function M.assertVector(run,case)
 local pool=run.relicPool
 local original=C.copy(case.queues)
 local expected=currentQueues(case.queues)
 local live=P.snapshot(pool)
 same(live.queues,expected,'current '..case.seed..' queues')
 local rawRng=R.fromSeed(case.seed)
 for i,word in ipairs(case.randomLongHex) do
  assert(R.randomLongHex(rawRng)==word,'JVM RNG word '..i..' at seed '..case.seed)
 end
 assert(#case.randomLongHex==5 and rawRng.counter==case.relicRngCounterAfter,'five unchanged shuffle draws')
 same(live.rng,R.snapshot(rawRng),'current '..case.seed..' RNG')
 same(P.snapshot(P.restore(live,run.data.relicSource)),live,'current checkpoint round trip')
 local old={version=live.version,sourceCommit=live.sourceCommit,queues=case.queues,rng=live.rng}
 same(P.snapshot(P.restore(old,run.data.relicSource)),live,'old-ID checkpoint migration')
 same(case.queues,original,'unchanged historical queues')
end
return M

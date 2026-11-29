package.path='src/lua/?.lua;build/lua/?.lua;'..package.path
local F={R=require('abyss_run'),C=require('abyss_combat'),S=require('abyss_sts_random'),N=require('abyss_nodes'),Map=require('abyss_map'),D=require('abyss_data')}
local frozen=dofile('tests/fixtures/max-hp-relics-vectors.lua')
local currentQueues=dofile('tests/lua/support/current_class_relic_pool_vectors.lua').currentQueues
F.vectors={health=frozen.health,channels={}}
for i,raw in ipairs(frozen.channels)do
 local case=F.C.copy(raw);case.queues=currentQueues(raw.queues)
 -- Derive the same-slot ID correspondence once from the exact complete queues.
 -- Apply it only to expected IDs in partial queues and shop entries/trace.
 local aliases,released={},{}
 for tier,q in pairs(raw.queues)do
  for slot,id in ipairs(q)do
   local current=case.queues[tier][slot]
   if current~=id then aliases[id]={tier=tier,current=current};released[current]=true end
  end
 end
 local function currentId(tier,id)
  assert(not released[id],'released ID in frozen Max HP channel: '..id)
  local row=aliases[id];if not row then return id end
  assert(row.tier==tier,'wrong-tier frozen Max HP channel: '..id)
  return row.current
 end
 for tier,q in pairs(case.afterQueues or {})do for slot,id in ipairs(q)do q[slot]=currentId(tier,id)end end
 for _,offer in ipairs(case.offers or {})do
  offer.sourceId=currentId(offer.tier,offer.sourceId)
  for _,step in ipairs(offer.trace)do step.id=currentId(step.tier,step.id)end
 end
 F.vectors.channels[i]=case
end
function F.eq(a,b,label)assert(a==b,(label or 'value')..': '..tostring(a)..' ~= '..tostring(b))end
function F.same(a,b,seen)
 F.eq(type(a),type(b));if type(a)~='table'then F.eq(a,b);return end
 seen=seen or {};if seen[a]==b then return end;seen[a]=b
 for k,v in pairs(a)do F.same(v,b[k],seen)end
 for k in pairs(b)do assert(a[k]~=nil,'extra key '..tostring(k))end
end
function F.new(case)
 local r=F.R.new(F.D,case.seed,{experimental=true,character=case.character})
 F.same(r.relicPool.queues,case.queues);F.same(F.S.snapshot(r.relicPool.rng),case.afterInitialization)
 F.eq(r.maxHp,case.startingMaximum);F.eq(r.hp,case.startingMaximum)
 r.hp=30;return r
end
function F.remove(r,source)
 r.data=F.C.copy(r.data)
 for i,d in ipairs(r.data.relics.relics)do if d.sourceId==source then table.remove(r.data.relics.relics,i);return end end
 error('missing expected source definition')
end
function F.enter(r,kind)
 local map=F.Map.generate(F.D,r.eventSeed or r.seed);local id=F.Map.available(map)[1].id
 for _,node in ipairs(map.nodes)do if node.id==id then node.type=kind;node.roomKind=nil end end
 assert(F.N.enter(r,map,id));return map
end
function F.snapshotFailure(r,command)
 local before=F.C.copy(r);local data,deck,pool,flow,battle=r.data,r.deck,r.relicPool,r.nodeFlow,r.combat
 local called,ok=pcall(command);assert(called and not ok)
 F.same(r,before);F.eq(r.data,data);F.eq(r.deck,deck);F.eq(r.relicPool,pool);F.eq(r.nodeFlow,flow);F.eq(r.combat,battle)
end
return F

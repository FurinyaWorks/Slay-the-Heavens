-- Source-directory/dispatcher coverage only. This explicitly does NOT certify
-- every effect dependency, mandatory source grid or natural/device execution.
local Pool=require('abyss_event_pool')
local Act1,Act2,Act3=require('abyss_act1_events'),require('abyss_act2_events'),require('abyss_act3_events')
local legacy={match_game=true,cleric=true,purifier=true,goop=true,upgrade_shrine=true,golden_wing=true,shining_light=true,golden_shrine=true,living_wall=true,fountain=true}
local seen,count={},0
for act=1,2 do
 local pool=Pool.new('full',false,act)
 local eligible=Pool.eligible(pool,{act=act,floor=act==1 and 7 or 27,row=act==1 and 6 or 9,mapRows=15,gold=1000,hp=80,maxHp=80,relicCount=3,cursed=true,elapsedSeconds=900})
 for _,group in ipairs({eligible.act,eligible.rare})do for _,original in ipairs(group)do
  local id=assert(Pool.contentId[original],'missing original event mapping: '..original)
  assert(legacy[id]or Act1.ids[id]or Act2.ids[id],'missing original event dispatcher: '..id)
  if not seen[original]then seen[original]=true;count=count+1 end
 end end
end
assert(count==42,'complete first-two-act source event identity set')
assert(not seen.SecretPortal and not seen.NoteForYourself,'unavailable history/later-act predicate bypassed')
local pool3=Pool.new('full',false,3)
local shortAct3=Pool.eligible(pool3,{act=3,floor=36,row=1,mapRows=15,gold=1000,hp=40,maxHp=80,relicCount=3,cursed=true,elapsedSeconds=799},true)
for _,original in ipairs(shortAct3.rare)do assert(original~='SecretPortal','SecretPortal must require elapsedSeconds>=800')end
local eligible3=Pool.eligible(pool3,{act=3,floor=36,row=1,mapRows=15,gold=1000,hp=40,maxHp=80,relicCount=3,cursed=true,elapsedSeconds=800},true)
for _,group in ipairs({eligible3.act,eligible3.rare})do for _,original in ipairs(group)do
 local id=assert(Pool.contentId[original],'missing original event mapping: '..original)
 assert(legacy[id]or Act1.ids[id]or Act2.ids[id]or Act3.ids[id],'missing original event dispatcher: '..id)
 if not seen[original]then seen[original]=true;count=count+1 end
end end
assert(count==50 and seen.SecretPortal and not seen.NoteForYourself,'complete three-act source event identity set including SecretPortal')
local legacySeven=Pool.new('restricted-seven',false,1)
assert(#legacySeven.act==4 and #legacySeven.shrine==3 and #legacySeven.once==0)
assert(not pcall(Pool.new,'restricted-seven',false,2),'legacy Act1 mode broadened')
print('ORIGINAL_EVENT_DISPATCH_PASS 50 identities; real effect dependencies NOT_CERTIFIED')

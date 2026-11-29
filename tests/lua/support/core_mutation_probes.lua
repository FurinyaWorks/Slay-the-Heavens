package.path='src/lua/?.lua;build/lua/?.lua;'..package.path

local cases={
 ['Living Wall refuses a card newly bottled during selection']=function()
  local Run,Map,Nodes=require('abyss_run'),require('abyss_map'),require('abyss_nodes')
  local data=require('abyss_data')
  local run,map=Run.new(data,'42'),Map.generate(data,'42')
  local nodeId=Map.available(map)[1].id
  for _,node in ipairs(map.nodes) do
   if node.id==nodeId then
    node.type='event'
    node.eventId='living_wall'
    break
   end
  end
  assert(Nodes.enter(run,map,nodeId))
  assert(Nodes.chooseEvent(run,'forget'))
  local card=run.deck[1]
  card.inBottleLightning=true
  local ok,why=Nodes.chooseEvent(run,'forget',card.uid)
  assert(ok==false and why=='card_not_purgeable',
   '[ABYSS_ASSERT living-wall-stale-purge:a newly bottled card cannot be purged] '..tostring(ok)..' '..tostring(why))
  assert(run.deck[1]==card and run.nodeFlow.event.stage=='choose_card')
 end,
 ['Byrd grounds when Flight reaches zero']=function()
  local Combat,Data=require('abyss_combat'),require('abyss_data')
  local state=Combat.new(Data,{enemies={'byrd'},deck={},seed=42,hp=500,maxHp=500})
  local enemy=state.enemies[1]
  assert(enemy.statuses.flight==3)
  local hp=enemy.hp
  Combat.applyEffects(state,{{op='damage',value=6,times=3}},state.player,enemy)
  assert(enemy.hp==hp-9 and enemy.statuses.flight==0)
  assert(enemy.intents[enemy.intentIndex].id=='stunned',
   '[ABYSS_ASSERT act2-flight-grounding:zero Flight sets the grounded intent]')
 end,
 ['treasure relic refuses a broken sapphire backlink']=function()
  local Treasure=require('abyss_treasure')
  local reward={items={
   {slot=1,kind='relic',id='anchor',sourceId='Anchor',available=true,linkedSlot=2},
   {slot=2,kind='sapphire',linkedSlot=1,relicId='anchor'},
  }}
  assert(Treasure.take(reward,1))
  reward.items[2].linkedSlot=999
  local claim,reason=Treasure.take(reward,1)
  assert(claim==nil and reason=='invalid_treasure_link',
   '[ABYSS_ASSERT treasure-reciprocal-link:broken backlink refuses the relic claim]')
 end,
}

local name=rawget(_G,'ABYSS_MUTATION_CASE')
assert(cases[name],'a known core mutation probe is required')()

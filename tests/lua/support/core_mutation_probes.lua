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

local function assertSameValues(actual,expected)
 if actual==expected then return end
 assert(type(actual)=='table' and type(expected)=='table')
 for key,value in pairs(expected) do assertSameValues(actual[key],value) end
 for key in pairs(actual) do assert(expected[key]~=nil) end
end

local function preparedNeow(seed)
 local Neow,Run=require('abyss_neow'),require('abyss_run')
 local run=Run.new(require('abyss_data'),seed)
 run.phase,run.gold='node',99
 run.nodeFlow={type='event',event={id='neow'}}
 assert(Neow.prepare(run,run.nodeFlow.event,{bossCount=1}))
 assert(Neow.choose(run,run.nodeFlow,'continue'))
 return run
end

cases['Neow refuses a protected first pick when removing two cards']=function()
 local Nodes,Combat=require('abyss_nodes'),require('abyss_combat')
 local run=preparedNeow('4')
 run.hp=79
 local first,second,size=run.deck[1].uid,run.deck[2].uid,#run.deck
 assert(Nodes.chooseEvent(run,'reward_3'))
 assert(run.hp==58 and run.nodeFlow.event.selectionTotal==2)
 assert(Nodes.chooseEvent(run,'select',first))
 assert(#run.deck==size and run.nodeFlow.event.selectedUids[1]==first)
 local flow,deck,card=run.nodeFlow,run.deck,run.deck[1]
 card.inBottleFlame=true
 local before=Combat.copy(run,{[run.data]=run.data})
 local ok,why=Nodes.chooseEvent(run,'select',second)
 assert(ok==false and why=='invalid_card',
  '[ABYSS_ASSERT neow-stale-purge:protected prior choice refuses both removals] '..tostring(ok)..' '..tostring(why))
 assertSameValues(run,before)
 assert(run.nodeFlow==flow and run.deck==deck and run.deck[1]==card)
 card.inBottleFlame=nil
 assert(Nodes.chooseEvent(run,'select',second))
 assert(#run.deck==size-2 and run.nodeFlow.event.stage=='neow_result')
end

cases['Time Eater Haste cannot heal an inactive actor']=function()
 local Combat,TimeEater,Random=require('abyss_combat'),require('abyss_time_eater'),require('abyss_sts_random')
 local Actions=require('abyss_card_actions')
 local streams={seed='42'}
 for _,id in ipairs({'aiRng','monsterHpRng','cardRandomRng','shuffleRng'}) do streams[id]=Random.fromSeed('42') end
 local state=Combat.new(require('abyss_data'),{enemies={'time_eater'},deck={},roomSeed='42',roomStreams=streams,hp=1000,maxHp=1000})
 local enemy=state.enemies[1]
 local haste
 for _,intent in ipairs(enemy.intents) do
  if intent.id=='haste' then haste=intent;break end
 end
 enemy.hp=300
 TimeEater.beforeAction(state,enemy,assert(haste))
 assert(enemy.timeEaterHealAmount==-72)
 enemy.hp=290
 local heal={op='timeEater',kind='heal'}
 assert(TimeEater.execute(Combat,state,heal,enemy,Actions) and enemy.hp==218)
 for _,lifecycle in ipairs({
  {hp=0,name='defeated'}, {hp=100,name='escaped',flag='escaped'},
  {hp=100,name='dying',flag='isDying'}, {hp=100,name='dormant',flag='halfDead'},
 }) do
  enemy.hp,enemy.timeEaterHealAmount=lifecycle.hp,50
  if lifecycle.flag then enemy[lifecycle.flag]=true end
  local events=#state.events
  assert(TimeEater.execute(Combat,state,heal,enemy,Actions))
  assert(enemy.hp==lifecycle.hp,
   '[ABYSS_ASSERT time-eater-inactive-haste:inactive actor cannot heal] '..lifecycle.name)
  assert(enemy.timeEaterHealAmount==50 and #state.events==events)
  if lifecycle.flag then enemy[lifecycle.flag]=nil end
 end
end

cases['event battle setup refusal restores published owners']=function()
 local Run,Combat,Random=require('abyss_run'),require('abyss_combat'),require('abyss_sts_random')
 local run={phase='node',act=1,floor=7,runSeed='42',relics={},relicPool={},miscRng=Random.fromSeed('42'),
  data={rules={player={drawPerTurn=5,energyPerTurn=3}},relics={relics={{id='odd_mushroom',rarity='special'}}}}}
 local room=Run.roomStreams(run,run.floor)
 local source='The Mushroom Lair'
 local prepared={version=1,source=source,floor=run.floor,runSeed=run.runSeed,roomSeed=room.seed,
  prepared={monsterHpRng=Random.snapshot(room.monsterHpRng)}}
 local flow={type='event',event={id='mushrooms',preparedCombat=prepared,
  combatRequest={roomClass='event',sourceEncounter=source,gold=20,fixedRelicId='odd_mushroom'}}}
 run.nodeFlow=flow
 local misc,pool=run.miscRng,run.relicPool
 local original,reached=Combat.new,false
 local refusal='event constructor refused setup'
 Combat.new=function(_,options)
  assert(options.preparedEncounter and options.roomSeed==room.seed)
  reached=true
  return nil,refusal
 end
 local ok,why=Run.startEventCombat(run)
 Combat.new=original
 assert(reached,'fixture must reach combat construction')
 assert(ok==false and why==refusal,
  '[ABYSS_ASSERT event-start-rollback:failed setup stays rejected] '..tostring(why))
 assert(run.phase=='node' and run.nodeFlow==flow and flow.event.preparedCombat==prepared)
 assert(run.miscRng==misc and run.relicPool==pool and not run.combat and not run.eventCombat)
end

cases['emerald key refuses a different battle generation before claim']=function()
 local fixture=dofile('tests/lua/support/emerald_run_fixture.lua')
 local Run=fixture.Run
 local run,map,id=fixture.fixture(true)
 assert(fixture.Nodes.enter(run,map,id))
 local rewards=fixture.victory(run)
 local battle,flow,offer=run.combat,run.nodeFlow,rewards.emeraldKey
 local generation=battle.combatGeneration
 assert(offer and generation==offer.combatGeneration and Run.canClaimEmeraldKey(run))
 battle.combatGeneration=generation+1
 local before=fixture.snapshot(run)
 local claimed,why=Run.claimEmeraldKey(run)
 assert(claimed==false and why=='no_pending_emerald_key',
  '[ABYSS_ASSERT emerald-stale-battle:an offer cannot outlive its battle generation] '..tostring(claimed)..' '..tostring(why))
 assert(not Run.canClaimEmeraldKey(run) and not run.keys.emerald and not offer.claimed)
 fixture.same(run,before)
 assert(run.combat==battle and run.nodeFlow==flow and run.rewards==rewards and rewards.emeraldKey==offer)
 battle.combatGeneration=generation
 assert(Run.canClaimEmeraldKey(run) and Run.claimEmeraldKey(run))
 assert(run.keys.emerald and run.rewards.emeraldKey.claimed)
end

local function temporaryCardState()
 local Combat=require('abyss_combat')
 return Combat.new(require('abyss_data'),{seed=42,cardRandomSeed='42',deck={'strike','defend'},enemies={'raven_adept'}})
end

local function rejectTemporaryCard(state,effect,reason)
 local Build,Random=require('abyss_build_actions'),require('abyss_sts_random')
 local random,uid,active,events=state.cardRandomRng,state.nextUid,state.cardInUse,state.events
 local rng,eventCount=Random.snapshot(random),#events
 local piles={}
 for _,name in ipairs({'hand','draw','discard','exhaust'}) do
  piles[name]={owner=state[name],cards={table.unpack(state[name])}}
 end
 local ok,why=pcall(Build.makeCard,state,effect)
 assert(ok or type(why)=='string' and why:find(reason,1,true),tostring(why))
 assert(not ok,
  '[ABYSS_ASSERT build-actions-invalid:temporary generation refuses invalid input] '..reason..': '..tostring(why))
 assert(state.nextUid==uid and state.cardInUse==active and state.events==events and #events==eventCount)
 assert(state.cardRandomRng==random)
 assertSameValues(Random.snapshot(random),rng)
 for name,pile in pairs(piles) do
  assert(state[name]==pile.owner and #state[name]==#pile.cards)
  for i,card in ipairs(pile.cards) do assert(state[name][i]==card) end
 end
end

cases['temporary generation refuses an unsupported destination']=function()
 rejectTemporaryCard(temporaryCardState(),{cardId='strike',value=1,pile='discard'},'invalid temporary destination')
end

cases['temporary generation refuses the active card UID']=function()
 local state=temporaryCardState()
 state.cardInUse=assert(table.remove(state.hand,1))
 state.draw={assert(table.remove(state.hand,1))}
 state.nextUid=state.cardInUse.uid
 rejectTemporaryCard(state,{cardId='strike',value=1,pile='draw',randomSpot=true},'invalid nextUid')
end

local function mapNeowBlessing()
 local Nodes,Run,Map=require('abyss_nodes'),require('abyss_run'),require('abyss_map')
 local run=Run.new(require('abyss_data'),'0')
 local map=Map.generate(run.data,run.runSeed)
 assert(Nodes.beginNeow(run,map,{bossCount=1}))
 assert(Nodes.chooseEvent(run,'continue'))
 return run
end

cases['boss swap spends starter before drawing the boss queue']=function()
 local Nodes,Pool,Random=require('abyss_nodes'),require('abyss_relic_pool'),require('abyss_sts_random')
 local run=mapNeowBlessing()
 assert(run.relics[1]=='burning_blood' and #run.relics==1)
 assert(run.nodeFlow.event.rewards[4].type=='BOSS_RELIC')
 local snapshot=Pool.snapshot(run.relicPool)
 snapshot.queues.boss={'Black Blood','Busted Crown'}
 snapshot.queues.rare={'Old Coin'}
 run.relicPool=Pool.restore(snapshot,run.relicPool.catalog)
 local neowRng=Random.snapshot(run.nodeFlow.event.neowRng)
 local ok,status=Nodes.chooseEvent(run,'reward_4')
 assert(ok and status=='pending' and #run.relics==1 and run.relics[1]=='busted_crown',
  '[ABYSS_ASSERT NEOW_BOSS_SWAP] '..tostring(ok)..' '..tostring(status)..' '..table.concat(run.relics,','))
 local settled=Pool.snapshot(run.relicPool)
 assertSameValues(settled.queues.boss,{})
 for tier,queue in pairs(snapshot.queues) do
  if tier~='boss' then assertSameValues(settled.queues[tier],queue) end
 end
 assertSameValues(settled.rng,snapshot.rng)
 assertSameValues(Random.snapshot(run.nodeFlow.event.neowRng),neowRng)
 assert(run.nodeFlow.event.stage=='neow_result')
end

cases['full potion claim fails atomically and retries the same offer']=function()
 local Nodes,Run,Combat=require('abyss_nodes'),require('abyss_run'),require('abyss_combat')
 local run=mapNeowBlessing()
 assert(run.nodeFlow.event.rewards[2].type=='THREE_SMALL_POTIONS')
 assert(Nodes.chooseEvent(run,'reward_2'))
 for _=1,Run.potionCapacity(run) do assert(Run.obtainPotion(run,'fire_potion')) end
 assert(Run.potionCapacity(run)>=2)
 local before,flow=Combat.copy(run,{[run.data]=run.data}),run.nodeFlow
 local id=flow.event.potionOffers[1].id
 local ok,why=Nodes.chooseEvent(run,'potion_1')
 assert(ok==false and why=='potion_slots_full',
  '[ABYSS_ASSERT NEOW_FULL_POTION] '..tostring(ok)..' '..tostring(why))
 assert(run.nodeFlow==flow and not flow.event.potionOffers[1].claimed)
 assertSameValues(run,before)
 assert(Run.discardPotion(run,2))
 ok,why=Nodes.chooseEvent(run,'potion_1')
 local event=run.nodeFlow.event
 assert(ok and why=='pending' and event.stage=='neow_potions')
 assert(run.potions[2]==id and event.potionOffers[1].id==id)
 assert(event.potionOffers[1].claimed and event.potionOffers[1].slot==2)
 assertSameValues(event.potionOffers[2],before.nodeFlow.event.potionOffers[2])
 assertSameValues(event.potionOffers[3],before.nodeFlow.event.potionOffers[3])
 assertSameValues(run.shopRng,before.shopRng)
 assertSameValues(event.neowRng,before.nodeFlow.event.neowRng)
end

local name=rawget(_G,'ABYSS_MUTATION_CASE')
assert(cases[name],'a known core mutation probe is required')()

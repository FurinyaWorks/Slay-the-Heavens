-- Constructor-only enemy ownership. No player, opening AI, deck or relic work.
local Copy=require('abyss_copy').copy
local Actors=require('abyss_actor')
local Effects=require('abyss_effects')
local EnemyAI=require('abyss_enemy_ai')
local Random=require('abyss_sts_random')
local Formation=require('abyss_encounter_formation')
local SourcePositions=require('abyss_monster_source_positions')
local M={}
-- Raised constructor values from the repository-pinned STS1 PC reference.
-- Each row names its HP threshold, range, and individual intent effect overrides.
local ascended={
 raven_adept={7,50,56,2,{raven_adept_2={4}}},
 jaw_worm={7,42,46,2,{jaw_worm_1={12},jaw_worm_3={4}}},
 jaw_worm_hard={7,42,46,2,{chomp={12},bellow={4}}},
 red_louse={7,11,16}, green_louse={7,12,18},
 acid_slime_s={7,9,13,2,{acid_slime_s_1={4}}},
 acid_slime_m={7,29,34,2,{acid_slime_m_1={8},acid_slime_m_3={12}}},
 acid_slime_l={7,68,72,2,{acid_slime_l_1={12},acid_slime_l_3={18}}},
 spike_slime_s={7,11,15,2,{spike_slime_s_1={6}}},
 spike_slime_m={7,29,34,2,{spike_slime_m_1={10}}},
 spike_slime_l={7,67,73,2,{spike_slime_l_1={18}}},
 looter={7,46,50,2,{looter_1={11},looter_lunge={14}}},
 blue_guard={7,48,52,2,{blue_guard_1={13},blue_guard_2={8}}},
 red_guard={7,48,52,2,{red_guard_1={14},red_guard_3={9}}},
 fungi_beast={7,24,28,2,{fungi_beast_2={4}}},
 mad_gremlin={7,21,25,2,{mad_gremlin_1={5}}},
 sneaky_gremlin={7,11,15,2,{sneaky_gremlin_1={10}}},
 fat_gremlin={7,14,18,2,{fat_gremlin_1={5}}},
 wizard_gremlin={7,22,26,2,{wizard_gremlin_3={30}}},
 shield_gremlin={7,13,17,2,{shield_gremlin_2={8}}},
 gremlin_nob={8,85,90,3,{gremlin_nob_2={8},gremlin_nob_3={16}}},
 lagavulin={8,112,115,3,{lagavulin_2={20},lagavulin_3={20}}},
 lagavulin_awake={8,112,115,3,{attack={20}}},
 sentry={8,39,45,3,{sentry_1={10}}},
 guardian={9,250,250,4,{guardian_2={36},guardian_6={10}}},
 hexaghost={9,264,264,4,{tackle={6},inferno={3}}},
 slime_boss={9,150,150,4,{slam={38}}},
 spheric_guardian={nil,nil,nil,2,{frail_attack={11},slam={11},harden={[2]=11}}},
 centurion={7,78,83,2,{slash={14},fury={7}}},
 mystic={7,50,58,2,{attack={9},buff={3}}},
 taskmaster={8,57,64,3,{whip={[2]=2}}},
 book_of_stabbing={8,168,172,3,{multi_stab={7},big_stab={24}}},
 snake_plant={7,78,82,2,{chomp={8}}},
 chosen={7,98,103,2,{poke={6},zap={21},debilitate={12}}},
 shelled_parasite={7,70,75,2,{fell={21},double_strike={7},life_suck={12}}},
 byrd={7,26,33,2,{swoop={14}}},
 snecko={7,120,125,2,{bite={18},tail={10}}},
 mugger={7,50,54,2,{mug={11},lunge={18}}},
 bandit_pointy={7,34,34,2,{pointy_special={6}}},
 bandit_leader={7,37,41,2,{agonizing_slash={12},cross_slash={17}}},
 bandit_bear={7,40,44,2,{lunge={10},maul={20}}},
 gremlin_leader={8,145,155,3,{encourage={4}}},
 torch_head={9,40,45}, bronze_orb={9,54,60},
 collector={9,300,300,4,{fireball={21},buff={[2]=4}}},
 automaton={9,320,320,4,{flail={8},boost={[2]=4},hyper_beam={50}}},
 champ={9,440,440,4,{heavy_slash={18},face_slap={14},gloat={3},anger={[2]=9}}},
 orb_walker={7,92,102,2,{laser={11},claw={16}}},
 repulsor={7,31,38,2,{attack={13}}},
 spiker={7,44,60,2,{attack={9}}},
 exploder={7,30,35,2,{attack={11}}},
 maw={nil,nil,nil,2,{slam={30}}},
 spire_growth={7,190,190,2,{tackle={18},smash={25}}},
 darkling={7,50,59,2,{chomp={9}}},
 transient={nil,nil,nil,2,{attack={40}}},
 writhing_mass={7,175,175,2,{big_hit={38},multi_hit={9},attack_block={16},attack_debuff={12}}},
 giant_head={8,520,520}, nemesis={8,200,200,3,{fire={7}}},
 reptomancer={8,190,200,3,{snake_strike={16},big_bite={34}}},
 awakened_one={9,320,320}, donu={9,265,265,4,{beam={12}}},
 deca={9,265,265,4,{beam={12}}}, time_eater={9,480,480,4,{reverberate={8},head_slam={32}}},
}

local function tuneBossDefense(enemy,intent)
 if intent.id=='boost' then intent.effects[1].value=12 end
 if enemy.id=='collector' and intent.id=='buff'then intent.effects[1].value=18 end
 if intent.id=='defensive_stance'then intent.effects[1].value,intent.effects[2].value=18,6 end
end

local function tuneIntent(enemy,level,row)
 local changes=row[4] and level>=row[4] and row[5] or {}
 for _,intent in ipairs(enemy.intents)do
  for index,value in pairs(changes[intent.id] or {})do intent.effects[index].value=value end
  if enemy.id=='byrd' and level>=2 and intent.id=='peck'then intent.effects[1].times=6 end
  if level>=7 and intent.id=='shield_gremlin_1' then intent.effects[1].value=8 end
  if level>=9 then tuneBossDefense(enemy,intent) end
 end
end

local function tuneAi(enemy,level)
 local ai=enemy.ai
 if ai.kind=='louse'then
  if level>=2 then ai.biteRange={min=6,max=8} end
  if level>=7 then ai.curlUpRange={min=4,max=8} end
 elseif ai.kind=='guardian' and level>=9 then ai.initialThreshold=35
 elseif ai.kind=='jaw_worm' and ai.hardMode and level>=2 then ai.preBattleStrength=4 end
end

local function tuneEnemy(state,enemy)
 local level=state.rules and state.rules.ascension or 0
 local row=ascended[enemy.id]
 if level<2 or not row then return end
 if row[1] and level>=row[1] then
  if enemy.hpRange then enemy.hpRange={min=row[2],max=row[3]} end
  enemy.hp=row[3]
 end
 tuneIntent(enemy,level,row)
 if enemy.ai then tuneAi(enemy,level) end
end

function M.beforeAction(state,enemy,random,intent)
 EnemyAI.beforeAction(state,enemy,random,intent)
 if (state.rules.ascension or 0)>=2 and enemy.transientCount then
  local damage=enemy.intents[1].effects[1]
  damage.value=damage.value+10
 end
end

function M.afterAction(state,enemy,random,intent)
 EnemyAI.afterAction(state,enemy,random,intent)
 if (state.rules.ascension or 0)<3 or not enemy.giantHeadCount then return end
 local move=enemy.intents[enemy.intentIndex]
 if move.id=='it_is_time'then move.effects[1].value=move.effects[1].value+10 end
end

function M.preBattle(state,enemy,random)
 EnemyAI.preBattle(state,enemy,random)
 local level=state.rules.ascension or 0
 if level>=2 and enemy.definitionId=='spiker'then Actors.applyPower(state,enemy,'thorns',1,enemy) end
 if level>=4 and enemy.definitionId=='awakened_one'then Actors.applyPower(state,enemy,'strength',2,enemy) end
end

function M.rebirth(state,enemy,enqueue)
 local rebirth=require('abyss_awakened_one').rebirth
 if (state.rules.ascension or 0)<9 then return rebirth(state,enemy,enqueue) end
 return rebirth(state,enemy,function(battle,effect)
  enemy.maxHp=320
  if effect.kind=='heal'then effect.value=320 end
  return enqueue(battle,effect)
 end)
end
local function index(entries)
 local result={};for _,entry in ipairs(entries)do result[entry.id]=entry end;return result
end
local function registerList(catalog,kind,list,label)
 for _,definition in ipairs(list)do
  assert(not catalog[kind][definition.id],'duplicate '..label)
  catalog[kind][definition.id]=Copy(definition)
 end
end
function M.register(catalog)
 require('abyss_event_combat_enemies').register(catalog,Copy)
 require('abyss_act4_enemies').register(catalog)
 require('abyss_act1_bosses').register(catalog,Copy)
 require('abyss_act3_bosses').register(catalog,Copy)
 require('abyss_reptomancer').register(catalog,Copy)
 require('abyss_darklings').register(catalog,Copy)
 for _,entry in ipairs({{require('abyss_act2_enemies'),'Act2'},{require('abyss_act3_enemies'),'Act3'}})do
  registerList(catalog,'enemies',entry[1].enemies,entry[2]..' enemy')
  registerList(catalog,'statuses',entry[1].statuses,entry[2]..' status')
 end
end
local function policy(enemy,kind,detail)
 return enemy.ai and enemy.ai.kind==kind and (detail==nil or enemy.ai.policy==detail)
end
local function splitPolicy(enemy)
 return policy(enemy,'spike_slime_l')or policy(enemy,'acid_slime_l')or policy(enemy,'act1_boss','slime_boss')
end
local function specialMove(enemy,intent)
 local kind,ai=intent.kind,enemy.ai
 local ownerKind=ai and ai.kind
 local supported=kind=='escape'and ownerKind=='looter'
  or kind=='charge'and ownerKind=='charge_then_attack'
  or kind=='split'and splitPolicy(enemy)
 assert(supported and ai[kind..'Intent']==intent.id,kind..' intent requires matching AI')
 assert(type(intent.effects)=='table'and next(intent.effects)==nil,kind..' intent has effects')
end
local function unknownInactive(enemy,intent)
 if policy(enemy,'event_combat','romeo')and intent.id=='mock'then return 'Romeo Mock has effects'end
 if policy(enemy,'awakened_one')and intent.id=='rebirth'then return 'Rebirth has effects'end
 if policy(enemy,'act3','exploder')and intent.id=='wait'then return 'Exploder wait has effects'end
 if policy(enemy,'act1_boss')then return 'inactive enemy intent has effects'end
end
local function inactiveMove(enemy,intent)
 if policy(enemy,'darkling')and (intent.id=='regrow'or intent.id=='reincarnate')then return 'Darkling inactive move has effects'end
 if intent.kind=='unknown'then return unknownInactive(enemy,intent)end
 if intent.kind=='sleep'or intent.kind=='stunned'then return 'inactive enemy intent has effects'end
end
local function validateIntent(enemy,intent)
 if require('abyss_act4_enemies').validateIntent(enemy,intent)then return end
 if intent.kind=='charge'or intent.kind=='split'or intent.kind=='escape'then return specialMove(enemy,intent)end
 local inactive=inactiveMove(enemy,intent)
 if inactive then assert(type(intent.effects)=='table'and next(intent.effects)==nil,inactive)
 else assert(Effects.supported(intent.effects),'unsupported enemy intent')end
end
local function sampleHp(state,enemy,explicitHp,hpRandom)
 if not explicitHp and enemy.ai and enemy.ai.preHpRoll then hpRandom(state,enemy.ai.preHpRoll)end
 if explicitHp then enemy.hp=explicitHp
 elseif enemy.hpRange then enemy.hp=enemy.hpRange.min+hpRandom(state,enemy.hpRange.max-enemy.hpRange.min+1)-1
 elseif state.monsterHpRng and not(enemy.ai and enemy.ai.noHpRoll)then hpRandom(state,1)end
end
function M.make(state,id,serial,explicitHp,hpRandom)
 local enemy=Copy(assert(state.catalog.enemies[id],'unknown enemy: '..tostring(id)))
 tuneEnemy(state,enemy)
 if policy(enemy,'act3','transient')then require('abyss_act3_enemies').bindSharedStatuses(state.catalog.statuses,Copy)end
 sampleHp(state,enemy,explicitHp,hpRandom)
 EnemyAI.prepare(state,enemy,hpRandom)
 if enemy.darklingNip and state.rules and (state.rules.ascension or 0)>=2 then
  enemy.darklingNip=enemy.darklingNip+2
  for _,intent in ipairs(enemy.intents)do
   if intent.id=='nip'then intent.effects[1].value=enemy.darklingNip end
  end
 end
 for _,intent in ipairs(enemy.intents)do validateIntent(enemy,intent)end
 enemy.definitionId,enemy.id,enemy.maxHp=id,id..'_'..serial,enemy.hp
 enemy.block,enemy.statuses,enemy.intentIndex=0,{},1
 enemy.powerOrder={}
 Actors.bindStatuses(enemy,state.catalog.statuses)
 -- Source constructors append Split directly before any pre-battle actions.
 if id=='acid_slime_l' or id=='spike_slime_l' or id=='slime_boss' then
  enemy.statuses.split=-1;require('abyss_power_order').directAdd(enemy,'split')
 end
 return enemy
end
function M.splitPosition(parent,childIndex)
 if parent.ai.splitPositions then return Copy(parent.ai.splitPositions[childIndex])end
 -- Large slime takeTurn places medium children +/-134 source pixels from the parent.
 local origin=parent.sourcePosition or {x=0,y=0}
 return {x=origin.x+(childIndex==1 and -134 or 134),y=origin.y}
end
local function sourceSpec(options)
 if options.sourceEncounter~=nil then
  assert(Formation.supports(options.sourceEncounter),'unknown source formation')
  assert(options.enemies==nil,'source formation cannot mix with explicit enemies')
  assert(type(options.encounterBoundary)=='table','source formation needs explicit boundaries')
 end
end
function M.group(state,options,construct)
 sourceSpec(options)
 if options.sourceEncounter~=nil then
  local callbacks,constructors=options.encounterBoundary,0
  state.enemies=Formation.assemble(options.sourceEncounter,{
   misc=callbacks.misc,visualFloat=callbacks.visualFloat,construct=function(id,x,y)
    constructors=constructors+1
    local actor=construct(state,id,constructors);actor.sourcePosition={x=x,y=y};return actor
   end})
  state.sourceEncounter=options.sourceEncounter
  for i,enemy in ipairs(state.enemies)do enemy.id=enemy.definitionId..'_'..i end
  state.nextEnemyId=#state.enemies+1
 else
  local ids=options.enemies or {'raven_adept'};assert(#ids>0,'empty encounter')
  local positions=SourcePositions.positions(options.encounterSource,options.encounterVisualFloat)
  if positions then assert(#positions==#ids,'source formation size mismatch')end
  for i,id in ipairs(ids)do
   local enemy=construct(state,id,i)
   if positions then enemy.sourcePosition=positions[i]end
   state.enemies[#state.enemies+1]=enemy;state.nextEnemyId=i+1
  end
 end
end
local function constructorCatalog(data)
 local prepared,catalog=require('abyss_combat_catalog').prepare(data)
 catalog.enemies=require('abyss_combat_catalog').enemies(prepared)
 catalog.potions=index(Copy(prepared.potions and prepared.potions.potions or {}))
 M.register(catalog);return catalog
end
local function keys(catalog)
 local result={}
 for _,kind in ipairs({'cards','enemies','statuses'})do
  result[kind]={};for id in pairs(catalog[kind])do result[kind][id]=true end
 end
 return result
end
local function additions(catalog,before)
 local result={}
 for kind,ids in pairs(before)do
  result[kind]={};for id,definition in pairs(catalog[kind])do if not ids[id]then result[kind][id]=Copy(definition)end end
 end
 return result
end
function M.prepare(data,options,construct)
 assert(type(options)=='table'and type(options.roomSeed)=='string','preparation needs raw room seed')
 assert(options.preparedEncounter==nil,'cannot prepare an already prepared encounter')
 assert(options.sourceEncounter~=nil or options.enemies~=nil,'preparation needs explicit encounter identity')
 sourceSpec(options)
 local streams=assert(options.roomStreams,'preparation needs source room streams')
 local state={catalog=constructorCatalog(data),monsterHpRng=Random.cloneState(streams.monsterHpRng),
  enemies={},nextEnemyId=1,roomSeed=options.roomSeed,rules=data.rules}
 local before=keys(state.catalog)
 M.group(state,options,construct)
 local ids={};for _,actor in ipairs(state.enemies)do ids[#ids+1]=actor.definitionId end
 return {version=1,roomSeed=options.roomSeed,ascension=data.rules.ascension,
  sourceEncounter=options.sourceEncounter,enemyIds=Copy(options.enemies),
  actorIds=ids,actors=state.enemies,monsterHpRng=Random.snapshot(state.monsterHpRng),catalogAdditions=additions(state.catalog,before)}
end
local function validatePrepared(prepared,options)
 assert(type(prepared)=='table'and prepared.version==1,'invalid prepared encounter')
 assert(prepared.roomSeed==options.roomSeed,'prepared encounter room seed mismatch')
 assert(options.enemies==nil and options.sourceEncounter==nil,'prepared encounter cannot mix with enemies or source formation')
 if prepared.sourceEncounter~=nil then
  assert(Formation.supports(prepared.sourceEncounter),'prepared encounter source missing')
  assert(prepared.enemyIds==nil,'prepared formation cannot mix with explicit enemies')
 else
  assert(type(prepared.enemyIds)=='table','prepared explicit enemy identities missing')
 end
 assert(type(prepared.actors)=='table'and #prepared.actors>0,'empty prepared encounter')
 assert(type(prepared.actorIds)=='table'and #prepared.actorIds==#prepared.actors,'prepared actor identities missing')
end
local function adoptAdditions(catalog,preparedAdditions)
 for _,kind in ipairs({'cards','enemies','statuses'})do
  for id,definition in pairs(preparedAdditions[kind]or {})do
   assert(not catalog[kind][id],'prepared constructor definition conflicts with current catalog')
   catalog[kind][id]=Copy(definition)
  end
 end
end
local function validateActor(state,actor,actorIndex,prepared)
 assert(state.catalog.enemies[actor.definitionId],'prepared enemy definition missing')
 assert(actor.definitionId==prepared.actorIds[actorIndex],'prepared actor identity mismatch')
 assert(actor.id==actor.definitionId..'_'..actorIndex and actor.hp==actor.maxHp and actor.hp>0,'invalid prepared enemy identity or HP')
 assert(actor.block==0 and actor.intentIndex==1 and type(actor.statuses)=='table','prepared actor already initialized')
 local split=actor.definitionId=='acid_slime_l' or actor.definitionId=='spike_slime_l' or actor.definitionId=='slime_boss'
 for id,amount in pairs(actor.statuses)do
  assert(split and id=='split' and amount==-1,'prepared actor already initialized')
 end
 if split then
  assert(actor.statuses.split==-1 and #actor.powerOrder==1 and actor.powerOrder[1]=='split','prepared Split constructor missing')
 else assert(next(actor.statuses)==nil,'prepared actor already initialized')end
 if prepared.enemyIds then assert(actor.definitionId==prepared.enemyIds[actorIndex],'prepared actor source mismatch')end
 Actors.bindStatuses(actor,state.catalog.statuses)
end
function M.adopt(state,options)
 local prepared=options.preparedEncounter;validatePrepared(prepared,options)
 assert(state.roomSeed==prepared.roomSeed,'prepared encounter requires source room streams')
 assert((state.rules.ascension or 0)==(prepared.ascension or 0),'prepared encounter ascension mismatch')
 adoptAdditions(state.catalog,assert(prepared.catalogAdditions,'prepared constructor definitions missing'))
 state.monsterHpRng=Random.restore(prepared.monsterHpRng)
 state.enemies=Copy(prepared.actors)
 for i,actor in ipairs(state.enemies)do validateActor(state,actor,i,prepared)end
 state.sourceEncounter=prepared.sourceEncounter;state.nextEnemyId=#state.enemies+1
end
return M

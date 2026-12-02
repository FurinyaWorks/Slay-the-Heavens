package.path='src/lua/?.lua;build/lua/?.lua;'..package.path
local Run=require('abyss_run')
local Map=require('abyss_map')
local Nodes=require('abyss_nodes')
local Combat=require('abyss_combat')
local Actors=require('abyss_actor')
local Orbs=require('abyss_orbs')
local Inventory=require('abyss_inventory')
local Rewards=require('abyss_relic_rewards')
local Pool=require('abyss_relic_pool')
local Names=require('abyss_relic_names')
local D=require('abyss_data')

local count,failed=0,0
local function eq(a,b,label)
    assert(a==b,(label or 'value')..': '..tostring(a)..' ~= '..tostring(b))
end
local function test(name,fn)
    local ok,why=pcall(fn)
    count=count+1
    if not ok then failed=failed+1 end
    print((ok and 'PASS ' or 'FAIL ')..name..(ok and '' or ': '..tostring(why)))
end

local function newDefectBattle(relics,options)
    options=options or {}
    local r=Run.new(D,options.seed or '42',{experimental=true,character=options.character or 'defect'})
    for _,id in ipairs(relics or {}) do
        assert(Run.obtainRelic(r,id),'failed to obtain '..tostring(id))
    end
    if options.deck then
        r.deck={}
        for i,card in ipairs(options.deck) do
            if type(card)=='table' then
                r.deck[i]={uid=i,cardId=card.cardId,upgraded=card.upgraded==true}
            else
                r.deck[i]={uid=i,cardId=card,upgraded=false}
            end
        end
    end
    assert(Run.startCombat(r,options.encounter or 'raven_adept_solo'))
    local s=r.combat
    if options.hp then s.player.hp=options.hp; s.player.maxHp=math.max(s.player.maxHp,options.hp) end
    for _,e in ipairs(s.enemies) do
        e.hp=options.enemyHp or 500
        e.maxHp=options.enemyHp or 500
        e.block=0
    end
    return r,s
end

local function setEnemyIntent(enemy,kind,value)
    enemy.intents={{id='test_move',kind=kind,effects=kind=='attack' and {{op='damage',value=value}} or {{op='block',value=value or 0}}}}
    enemy.intentIndex=1
    enemy.ai=nil
end

local function nextBattle(r)
    local old=r.combat
    for _,e in ipairs(old.enemies) do Combat.damage(old,old.player,e,50000,true) end
    assert(Run.finishCombat(r))
    assert(Run.leaveCombatRewards(r))
    assert(Run.startCombat(r,'raven_adept_solo'))
    assert(r.combat~=old)
    for _,e in ipairs(r.combat.enemies) do e.hp=500; e.maxHp=500 end
    return r.combat
end

local seven={
    {id='symbiotic_virus',sourceId='Symbiotic Virus',name='共生病毒',rarity='uncommon'},
    {id='gold_plated_cables',sourceId='Cables',name='镀金线缆',rarity='uncommon'},
    {id='emotion_chip',sourceId='Emotion Chip',name='情感芯片',rarity='rare'},
    {id='runic_capacitor',sourceId='Runic Capacitor',name='符文电容器',rarity='shop'},
    {id='inserter',sourceId='Inserter',name='机械臂',rarity='boss'},
    {id='frozen_core',sourceId='FrozenCore',name='冻结核心',rarity='boss'},
    {id='nuclear_battery',sourceId='Nuclear Battery',name='核能电池',rarity='boss'},
}

test('all 7 missing Defect class relics are defined with canonical IDs, rarities, Chinese names and pool isolation',function()
    local defectRun=Run.new(D,'42',{experimental=true,character='defect'})
    local ironcladRun=Run.new(D,'42')
    local silentRun=Run.new(D,'42',{experimental=true,character='silent'})
    local watcherRun=Run.new(D,'42',{experimental=true,character='watcher'})
    local function poolSet(run)
        local seen={}
        for _,q in pairs(run.relicPool.queues) do
            for _,src in ipairs(q) do seen[src]=true end
        end
        return seen
    end
    local dPool,iPool,sPool,wPool=poolSet(defectRun),poolSet(ironcladRun),poolSet(silentRun),poolSet(watcherRun)
    assert(dPool['DataDisk'],'DataDisk stays in Defect pool')
    for _,spec in ipairs(seven) do
        local def=assert(Rewards.definition(defectRun,spec.sourceId),'missing def '..spec.sourceId)
        eq(def.id,spec.id)
        eq(def.sourceId,spec.sourceId)
        eq(def.rarity,spec.rarity)
        eq(def.name,spec.name)
        eq(Names.get(D,spec.id),spec.name)
        eq(Names.get(nil,spec.sourceId),spec.name)
        assert(type(def.description)=='string' and #def.description>0,'empty description '..spec.id)
        assert(dPool[spec.sourceId],'Defect pool missing '..spec.sourceId)
        assert(not iPool[spec.sourceId],'Ironclad pool leaked '..spec.sourceId)
        assert(not sPool[spec.sourceId],'Silent pool leaked '..spec.sourceId)
        assert(not wPool[spec.sourceId],'Watcher pool leaked '..spec.sourceId)
    end
    -- Verify EVERY relic in Defect's complete class queues resolves as available.
    local defectCount=0
    for _,tier in ipairs({'common','uncommon','rare','shop','boss'}) do
        for _,src in ipairs(defectRun.relicPool.catalog.queues[tier]) do
            local def=assert(Rewards.definition(defectRun,src),'Defect queue relic unavailable: '..src)
            eq(def.rarity,tier,'rarity mismatch for '..src)
            defectCount=defectCount+1
        end
    end
    eq(defectCount,33+30+26+17+22,'complete 128 Defect source relic catalog available')
end)

test('Ironclad legacy Boss treasure excludes and rejects Defect relics',function()
    local r,map=Run.new(D,10),Map.generate(D,10)
    while Map.available(map)[1].floor<16 do assert(Map.choose(map,Map.available(map)[1].id)) end
    assert(Nodes.enter(r,map,Map.available(map)[1].id))
    for _,enemy in ipairs(r.combat.enemies) do enemy.hp=0 end
    assert(Run.finishCombat(r))
    assert(Run.claimCardReward(r,0))
    dofile('tests/lua/support/finish_combat_rewards.lua')(r)
    assert(Nodes.completeCombat(r,map))
    r.relicPool=nil
    local node=Nodes.available(r,map)[1]
    eq(node.roomKind,'boss_treasure')
    assert(Nodes.enter(r,map,node.id))
    eq(r.nodeFlow.chest,nil,'legacy reward path')
    local offers=r.nodeFlow.reward.relics
    eq(#offers,3,'legacy Boss choices')
    for _,spec in ipairs(seven) do
        for _,id in ipairs(offers) do assert(id~=spec.id,'Ironclad offered '..id) end
    end
    -- Seed stale offers and satisfy Frozen Core's replacement prerequisite.
    r.relics[#r.relics+1]='cracked_core'
    for _,spec in ipairs(seven) do
        r.nodeFlow.reward.relics[1]=spec.id
        local ok,why=Nodes.claimBossTreasure(r,1)
        eq(ok,false,'Ironclad claim '..spec.id)
        eq(why,'boss_relic_unavailable')
        for _,id in ipairs(r.relics) do assert(id~=spec.id,'Ironclad acquired '..id) end
    end
end)

test('Symbiotic Virus channels 1 Dark at combat start and preserves held-relic preBattle order with Cracked Core and Nuclear Battery',function()
    local _,s1=newDefectBattle({'Symbiotic Virus'})
    eq(#s1.orbs.balls,2)
    eq(s1.orbs.balls[1].kind,'lightning')
    eq(s1.orbs.balls[2].kind,'dark')
    eq(s1.orbs.balls[2].stored,6)

    -- Cracked Core -> Symbiotic Virus -> Nuclear Battery fills all 3 slots in order
    local _,s2=newDefectBattle({'symbiotic_virus','nuclear_battery'})
    eq(#s2.orbs.balls,3)
    eq(s2.orbs.balls[1].kind,'lightning')
    eq(s2.orbs.balls[2].kind,'dark')
    eq(s2.orbs.balls[3].kind,'plasma')
    eq(s2.energy,4,'Nuclear Battery Plasma triggers +1 Energy on Turn 1')

    -- Replace Cracked Core with Frozen Core, then Nuclear Battery before Symbiotic Virus
    local _,s3=newDefectBattle({'frozen_core','nuclear_battery','symbiotic_virus'})
    eq(#s3.orbs.balls,2)
    eq(s3.orbs.balls[1].kind,'plasma')
    eq(s3.orbs.balls[2].kind,'dark')
    eq(s3.energy,4)

    -- Safe no-op on zero-slot / non-orb Ironclad combat
    local ir=Run.new(D,'42')
    assert(Run.obtainRelic(ir,'symbiotic_virus'))
    assert(Run.obtainRelic(ir,'nuclear_battery'))
    assert(Run.startCombat(ir,'raven_adept_solo'))
    assert(ir.combat.orbs==nil or (ir.combat.orbs.slots==0 and #ir.combat.orbs.balls==0))
end)

test('Nuclear Battery channels 1 Plasma pre-battle and grants +1 Energy every turn including Turn 1',function()
    local r,s=newDefectBattle({'Nuclear Battery'})
    eq(#s.orbs.balls,2)
    eq(s.orbs.balls[1].kind,'lightning')
    eq(s.orbs.balls[2].kind,'plasma')
    eq(s.energy,4,'Turn 1 has 3 base + 1 Plasma energy')
    setEnemyIntent(s.enemies[1],'defend',0)
    assert(Run.endTurn(r))
    eq(s.turn,2)
    eq(s.energy,4,'Turn 2 also has 3 base + 1 Plasma energy')
end)

test('Gold-Plated Cables triggers rightmost orb (index 1) passive twice for Lightning, Frost, Dark and Plasma',function()
    -- Lightning in slot 1, Frost in slot 2
    local r1,s1=newDefectBattle({'Cables'})
    Orbs.channel(s1,'frost',Combat)
    eq(s1.orbs.balls[1].kind,'lightning')
    eq(s1.orbs.balls[2].kind,'frost')
    setEnemyIntent(s1.enemies[1],'attack',10)
    local hpBefore=s1.enemies[1].hp
    local pHpBefore=s1.player.hp
    assert(Run.endTurn(r1))
    eq(s1.enemies[1].hp,hpBefore-6,'Lightning slot 1 zaps twice (3+3=6)')
    eq(s1.player.hp,pHpBefore-(10-2),'Frost slot 2 grants 2 Block only once')

    -- Frost in slot 1, Dark in slot 2 (replace Cracked Core with Frozen Core first so slots start empty)
    local r2,s2=newDefectBattle({'frozen_core','gold_plated_cables'})
    Orbs.channel(s2,'frost',Combat)
    Orbs.channel(s2,'dark',Combat)
    Orbs.channel(s2,'lightning',Combat) -- fill slot 3 so Frozen Core does not channel
    Orbs.setFocus(s2,2)
    setEnemyIntent(s2.enemies[1],'attack',15)
    local p2Before=s2.player.hp
    local e2Before=s2.enemies[1].hp
    assert(Run.endTurn(r2))
    eq(s2.player.hp,p2Before-(15-8),'Frost slot 1 triggers twice with Focus +2: (2+2)*2 = 8 Block')
    eq(s2.orbs.balls[2].stored,6+8,'Dark slot 2 grows once: 6+8=14')
    eq(s2.enemies[1].hp,e2Before-5,'Lightning slot 3 zaps once: 3+2=5')

    -- Dark in slot 1, Dark in slot 2 (end-of-turn + Darkness+ darkImpulse)
    local r3,s3=newDefectBattle({'frozen_core','gold_plated_cables'})
    Orbs.channel(s3,'dark',Combat)
    Orbs.channel(s3,'dark',Combat)
    Orbs.channel(s3,'frost',Combat)
    assert(Orbs.darkImpulse(s3))
    eq(s3.orbs.balls[1].stored,18,'Darkness+ grows slot 1 Dark twice (6+6+6=18)')
    eq(s3.orbs.balls[2].stored,12,'Darkness+ grows slot 2 Dark once (6+6=12)')
    setEnemyIntent(s3.enemies[1],'defend',0)
    assert(Run.endTurn(r3))
    eq(s3.orbs.balls[1].stored,30,'End turn grows slot 1 Dark twice (18+6+6=30)')
    eq(s3.orbs.balls[2].stored,18,'End turn grows slot 2 Dark once (12+6=18)')

    -- Plasma in slot 1 gives +2 Energy at Turn 1 and Turn 2
    local r4,s4=newDefectBattle({'frozen_core','nuclear_battery','gold_plated_cables'})
    eq(s4.orbs.balls[1].kind,'plasma')
    eq(s4.energy,5,'Plasma in slot 1 with Cables grants +2 Energy on Turn 1 (3+2=5)')
    setEnemyIntent(s4.enemies[1],'defend',0)
    assert(Run.endTurn(r4))
    eq(s4.energy,5,'Plasma in slot 1 with Cables grants +2 Energy on Turn 2 (3+2=5)')
end)

test('Gold-Plated Cables stacks additively with Loop on rightmost orb',function()
    -- Loop 1 + Cables + Plasma in slot 1 -> +1 (Loop) + 1 (normal) + 1 (Cables) = +3 Energy (6 total)
    local r1,s1=newDefectBattle({'frozen_core','nuclear_battery','gold_plated_cables'})
    require('abyss_orb_powers').apply(s1,'loop',1)
    setEnemyIntent(s1.enemies[1],'defend',0)
    assert(Run.endTurn(r1))
    eq(s1.energy,6,'Loop 1 + Cables + Plasma slot 1 = 3 base + 3 Plasma = 6 Energy')

    -- Loop 2 + Cables + Dark in slot 1 (fill remaining slots to block Frozen Core)
    local r2,s2=newDefectBattle({'frozen_core','symbiotic_virus','gold_plated_cables'})
    Orbs.channel(s2,'frost',Combat)
    Orbs.channel(s2,'frost',Combat)
    require('abyss_orb_powers').apply(s2,'loop',2)
    setEnemyIntent(s2.enemies[1],'defend',0)
    -- Turn 1 end: Dark grows twice (normal + Cables) -> 6 + 6 + 6 = 18
    -- Turn 2 start: Loop 2 grows Dark twice -> 18 + 6 + 6 = 30
    assert(Run.endTurn(r2))
    eq(s2.orbs.balls[1].stored,30,'Turn 1 end (normal+Cables) + Turn 2 start (Loop 2) = 6 + 24 = 30')
end)

test('Emotion Chip triggers all orb passives only after HP loss, respects full Block, clears pulse and stacks with Cables',function()
    local r,s=newDefectBattle({'frozen_core','emotion_chip','symbiotic_virus','nuclear_battery'})
    Orbs.channel(s,'frost',Combat)
    -- Orbs: [1]=Dark(6), [2]=Plasma, [3]=Frost
    eq(s.energy,4,'Turn 1: Emotion Chip did not trigger (no prior HP loss)')
    eq(s.player.block,0)
    eq(s.orbs.balls[1].stored,6)

    -- Enemy attacks for 2, Frost passive grants 2 Block -> 0 HP lost -> Emotion Chip MUST NOT trigger on Turn 2!
    setEnemyIntent(s.enemies[1],'attack',2)
    local hp1=s.player.hp
    assert(Run.endTurn(r))
    eq(s.player.hp,hp1,'attack was fully blocked by Frost passive')
    eq(s.orbs.balls[1].stored,12,'Dark grew only once on Turn 1 end (6 -> 12), no Emotion Chip on Turn 2')
    eq(s.energy,4,'Turn 2 Energy is 3 + 1 normal Plasma (no Emotion Chip)')
    eq(s.player.block,0,'No Emotion Chip Frost block on Turn 2')

    -- Enemy attacks for 10, Frost blocks 2 -> 8 HP lost -> Emotion Chip MUST trigger on Turn 3!
    setEnemyIntent(s.enemies[1],'attack',10)
    assert(Run.endTurn(r))
    eq(s.player.hp,hp1-8,'player lost 8 HP on Enemy Turn 2')
    -- Turn 2 end: Dark 12 -> 18. Turn 3 start Emotion Chip: Dark 18 -> 24, Plasma +1 Energy, Frost +2 Block.
    -- Turn 3 start ordinary Plasma: +1 Energy. Total energy = 3 + 2 = 5!
    eq(s.orbs.balls[1].stored,24,'Dark grew on Turn 2 end (+6) AND Turn 3 Emotion Chip (+6)')
    eq(s.energy,5,'Turn 3 Energy = 3 base + 1 Emotion Chip Plasma + 1 normal Plasma')
    eq(s.player.block,2,'Turn 3 starts with 2 Block from Emotion Chip Frost passive')

    -- Turn 3: Enemy does NOT attack (0 HP lost) -> pulse cleared -> Turn 4 MUST NOT trigger Emotion Chip!
    setEnemyIntent(s.enemies[1],'defend',0)
    assert(Run.endTurn(r))
    eq(s.orbs.balls[1].stored,30,'Dark grew only once on Turn 3 end (24 -> 30)')
    eq(s.energy,4,'Turn 4 Energy back to normal 4')
    eq(s.player.block,0,'Turn 4 Block is 0 (pulse cleared)')

    -- Self-HP loss during player turn triggers Emotion Chip on next turn, and stacks with Cables!
    assert(Run.obtainRelic(r,'gold_plated_cables'))
    s=r.combat
    s.relics[#s.relics+1]='gold_plated_cables'
    Combat.applyEffects(s,{{op='loseHp',value=3}},s.player,s.player)
    setEnemyIntent(s.enemies[1],'defend',0)
    assert(Run.endTurn(r))
    -- Turn 4 end: Dark(slot 1) grows twice (+12 -> 42).
    -- Turn 5 start Emotion Chip + Cables: Dark(slot 1) grows twice (+12 -> 54), Plasma +1, Frost +2.
    -- Turn 5 start ordinary Plasma: +1. Total Energy = 3 + 1 + 1 = 5.
    eq(s.orbs.balls[1].stored,54,'Self HP loss triggered Emotion Chip + Cables double Dark growth (30+12+12=54)')
    eq(s.energy,5,'Emotion Chip Plasma + normal Plasma = 5 Energy')
    eq(s.player.block,2,'Emotion Chip Frost block = 2')

    -- Cross-combat reset: lose HP right before victory -> Battle 2 Turn 1 must NOT trigger Emotion Chip
    Combat.applyEffects(s,{{op='loseHp',value=2}},s.player,s.player)
    local b2=nextBattle(r)
    eq(b2.orbs.balls[1].stored,6,'Battle 2 Turn 1 does not inherit Battle 1 Emotion Chip pulse')
    eq(b2.energy,4,'Battle 2 Turn 1 has only normal Plasma energy')

    -- Lightning orb under Emotion Chip deals damage on Turn 2 start after HP loss
    local rl,sl=newDefectBattle({'emotion_chip'})
    eq(sl.orbs.balls[1].kind,'lightning')
    local eBefore=sl.enemies[1].hp
    setEnemyIntent(sl.enemies[1],'attack',5)
    assert(Run.endTurn(rl))
    -- Turn 1 end: Lightning deals 3. Enemy hits player for 5 -> Emotion Chip triggers on Turn 2 start -> Lightning deals another 3!
    eq(sl.enemies[1].hp,eBefore-6,'Lightning dealt 3 at Turn 1 end + 3 at Turn 2 start via Emotion Chip')
end)

test('Emotion Chip lethal Lightning waits for the turn 2 hand to be drawn',function()
    local r,s=newDefectBattle({'emotion_chip'},{enemyHp=6})
    setEnemyIntent(s.enemies[1],'attack',5)
    assert(Run.endTurn(r))
    eq(s.turn,2)
    eq(s.enemies[1].hp,0,'Emotion Chip Lightning kills on turn 2')
    eq(#s.hand,s.rules.player.drawPerTurn,'turn 2 draw completed before lethal Lightning')
end)

test('Runic Capacitor grants +3 orb slots on Turn 1 only, caps at 10, and stacks with Inserter',function()
    local r,s=newDefectBattle({'Runic Capacitor'})
    eq(s.orbs.slots,6,'Defect 3 + Runic Capacitor 3 = 6 slots on Turn 1')
    setEnemyIntent(s.enemies[1],'defend',0)
    assert(Run.endTurn(r))
    eq(s.orbs.slots,6,'Runic Capacitor does not re-trigger on Turn 2')

    -- Cap at 10 when starting with 8 slots
    local r2=Run.new(D,'42',{experimental=true,character='defect'})
    r2.masterMaxOrbs=8
    assert(Run.obtainRelic(r2,'runic_capacitor'))
    assert(Run.startCombat(r2,'raven_adept_solo'))
    eq(r2.combat.orbs.slots,10,'Runic Capacitor caps at max 10 orb slots')

    -- Runic Capacitor + Inserter progression up to 10-slot cap
    local r3,s3=newDefectBattle({'runic_capacitor','inserter'},{hp=500})
    eq(s3.orbs.slots,6,'Turn 1: 3 + 3 = 6 (Inserter counter=1)')
    eq(s3.relicCounters.inserter,1)
    setEnemyIntent(s3.enemies[1],'defend',0)
    local expectedSlots={6,7,7,8,8,9,9,10,10,10,10}
    for turn=2,11 do
        assert(Run.endTurn(r3))
        eq(s3.turn,turn)
        eq(s3.orbs.slots,expectedSlots[turn],'Turn '..turn..' slots')
    end
end)

test('Inserter gains +1 orb slot every 2 turns (2, 4, 6...) and persists counter across combats',function()
    local r=Run.new(D,'42',{experimental=true,character='defect'})
    assert(Run.obtainRelic(r,'Inserter'))
    eq(r.relicCounters.inserter,0,'Inserter initializes counter to 0 on equip')
    assert(Run.startCombat(r,'raven_adept_solo'))
    local s=r.combat
    s.enemies[1].hp=500; s.enemies[1].maxHp=500
    setEnemyIntent(s.enemies[1],'defend',0)
    eq(s.orbs.slots,3,'Turn 1: counter 0->1, still 3 slots')
    eq(s.relicCounters.inserter,1)
    assert(Run.endTurn(r))
    eq(s.orbs.slots,4,'Turn 2: counter 1->0, gains 1 slot (4)')
    eq(s.relicCounters.inserter,0)
    assert(Run.endTurn(r))
    eq(s.orbs.slots,4,'Turn 3: counter 0->1, stays 4 slots')
    eq(s.relicCounters.inserter,1)

    -- Finish Battle 1 on Turn 3 with counter == 1 -> Battle 2 Turn 1 triggers immediately!
    local b2=nextBattle(r)
    eq(b2.orbs.slots,4,'Battle 2 Turn 1 triggers Inserter immediately (persisted counter 1->0)')
    eq(b2.relicCounters.inserter,0)
    setEnemyIntent(b2.enemies[1],'defend',0)
    assert(Run.endTurn(r))
    eq(b2.orbs.slots,4,'Battle 2 Turn 2 counter 0->1')
    assert(Run.endTurn(r))
    eq(b2.orbs.slots,5,'Battle 2 Turn 3 counter 1->0, gains 1 slot (5)')
end)

test('Frozen Core replaces Cracked Core, enforces ownership prerequisite, channels Frost only when empty slot exists, and triggers same-turn passive',function()
    -- Ironclad without Cracked Core cannot obtain Frozen Core and bossEligible is false
    local ironclad=Run.new(D,'42')
    local frozenDef=assert(Rewards.definition(ironclad,'FrozenCore'))
    assert(not Inventory.bossEligible(frozenDef,ironclad.relics),'Ironclad not boss-eligible for Frozen Core')
    local ok,why=Run.obtainRelic(ironclad,'frozen_core')
    assert(not ok and why=='relic_condition_unmet','Ironclad cannot obtain Frozen Core without Cracked Core')

    -- The Defect source queue can offer Frozen Core while Cracked Core is held.
    local r=Run.new(D,'42',{experimental=true,character='defect'})
    local snap=Pool.snapshot(r.relicPool)
    for i,id in ipairs(snap.queues.boss) do
        if id=='FrozenCore' then table.remove(snap.queues.boss,i); table.insert(snap.queues.boss,1,id); break end
    end
    local eligible=Pool.restore(snap,r.relicPool.catalog)
    eq(Pool.draw(eligible,'boss',Rewards.context(r,{room='treasure'})),'FrozenCore')
    eq(r.relics[1],'cracked_core')
    assert(Run.obtainRelic(r,'FrozenCore'))
    eq(#r.relics,1,'Frozen Core replaced Cracked Core in-place')
    eq(r.relics[1],'frozen_core')

    -- Spawn gate in boss queue respects Cracked Core ownership
    local gatedPool=Pool.restore(snap,r.relicPool.catalog)
    local drawn=Pool.draw(gatedPool,'boss',Rewards.context(r,{room='treasure'}))
    assert(drawn~='FrozenCore','boss pool skips FrozenCore once Cracked Core was replaced')

    -- Combat start has NO Lightning (Cracked Core replaced); ending turn with empty slots channels 1 Frost AND gains same-turn Block
    assert(Run.startCombat(r,'raven_adept_solo'))
    local s=r.combat
    s.enemies[1].hp=500; s.enemies[1].maxHp=500
    eq(#s.orbs.balls,0,'Cracked Core no longer channels Lightning')
    setEnemyIntent(s.enemies[1],'attack',5)
    local hp1=s.player.hp
    assert(Run.endTurn(r))
    eq(#s.orbs.balls,1,'Frozen Core channeled 1 Frost')
    eq(s.orbs.balls[1].kind,'frost')
    eq(s.player.hp,hp1-(5-2),'Newly channeled Frost immediately granted 2 passive Block on the same turn')

    -- Fill all 3 orb slots: Frozen Core MUST NOT channel or evoke when full!
    Orbs.channel(s,'dark',Combat)
    Orbs.channel(s,'plasma',Combat)
    eq(#s.orbs.balls,3)
    local energyBefore=s.energy
    setEnemyIntent(s.enemies[1],'defend',0)
    assert(Run.endTurn(r))
    eq(#s.orbs.balls,3,'still 3 orbs')
    eq(s.orbs.balls[1].kind,'frost','first orb was NOT evoked')
    eq(s.orbs.balls[2].kind,'dark','second orb intact')
    eq(s.orbs.balls[3].kind,'plasma','third orb intact')
    eq(s.energy,4,'no extra evoke energy from full slots')
    assert(energyBefore>=3)

    -- Zero orb slots: Frozen Core does NOT channel
    Orbs.loseSlots(s,3)
    eq(s.orbs.slots,0)
    eq(#s.orbs.balls,0)
    setEnemyIntent(s.enemies[1],'defend',0)
    assert(Run.endTurn(r))
    eq(#s.orbs.balls,0,'Frozen Core does not channel with 0 slots')

    -- Frozen Core + Gold-Plated Cables: empty slot channels Frost into slot 1, Cables triggers it twice (4 Block)!
    local rc,sc=newDefectBattle({'frozen_core','gold_plated_cables'})
    eq(#sc.orbs.balls,0)
    setEnemyIntent(sc.enemies[1],'attack',6)
    local hpC=sc.player.hp
    assert(Run.endTurn(rc))
    eq(#sc.orbs.balls,1)
    eq(sc.orbs.balls[1].kind,'frost')
    eq(sc.player.hp,hpC-(6-4),'Frozen Core Frost in slot 1 triggers twice with Cables (4 Block)')
end)

assert(failed==0,tostring(failed)..' Defect class relic cases failed')
print('DEFECT_CLASS_RELICS_PASS '..count)

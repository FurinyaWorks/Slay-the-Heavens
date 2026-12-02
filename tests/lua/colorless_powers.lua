package.path='src/lua/?.lua;build/lua/?.lua;'..package.path
local C=require('abyss_combat');local A=require('abyss_actor');local data=require('abyss_data')
local function eq(a,b)assert(a==b,tostring(a)..' ~= '..tostring(b))end
local function new(id,up)
 local s=C.new(data,{deck={},enemies={'jaw_worm','jaw_worm'},seed=17,shuffleSeed='17'})
 for _,enemy in ipairs(s.enemies)do enemy.hp=1000;enemy.maxHp=1000;enemy.block=0;enemy.intents={{id='wait',effects={{op='block',value=0}}}};enemy.intentIndex=1;enemy.ai=nil end
 s.hand={{cardId=id,uid=1,upgraded=up==true}};s.nextUid=20;s.energy=5
 return s
end
local function play(s,id,uid,target)s.hand[#s.hand+1]={cardId=id,uid=uid,upgraded=false};assert(C.play(s,uid,target))end
local s=new('panache');assert(C.play(s,1));for i=2,6 do play(s,'good_instincts',i)end;eq(s.enemies[1].hp,990);eq(s.enemies[2].hp,990)
s=new('sadistic_nature',true);assert(C.play(s,1));play(s,'blind',2,1);eq(s.enemies[1].hp,993)
A.addStatus(s.enemies[2],'artifact',1);play(s,'trip',3,2);eq(s.enemies[2].hp,1000)
s=new('the_bomb');assert(C.play(s,1));assert(C.endTurn(s));eq(s.enemies[1].hp,1000);assert(C.endTurn(s));eq(s.enemies[1].hp,1000);assert(C.endTurn(s));eq(s.enemies[1].hp,960)
s=new('magnetism');assert(C.play(s,1));assert(C.endTurn(s));eq(#s.hand,1);assert(s.catalog.cards[s.hand[1].cardId].color=='colorless')
s=new('mayhem');assert(C.play(s,1));s.draw={{cardId='swift_strike',uid=2,upgraded=false}}
for uid=3,7 do s.draw[#s.draw+1]={cardId='defend',uid=uid,upgraded=false}end
assert(C.endTurn(s));eq(s.enemies[1].hp+s.enemies[2].hp,1993);eq(s.discard[1].cardId,'swift_strike')
s=new('panic_button');assert(C.play(s,1));eq(s.player.block,30);play(s,'good_instincts',2);eq(s.player.block,30);C.block(s,s.player,5,true);eq(s.player.block,35)
s=new('dark_shackles');assert(C.play(s,1,1));eq(s.enemies[1].statuses.strength,-9);assert(C.endTurn(s));eq(s.enemies[1].statuses.strength,0)
s=new('mind_blast');s.draw={{cardId='defend',uid=2},{cardId='strike',uid=3},{cardId='anger',uid=4}};assert(C.play(s,1,1));eq(s.enemies[1].hp,997)
s=new('hand_of_greed');s.enemies[1].hp=10;local gold=s.player.gold;assert(C.play(s,1,1));eq(s.player.gold,gold+20)
s=new('hand_of_greed',true);s.enemies[1].hp=10;s.enemies[2].hp=0;gold=s.player.gold;assert(C.play(s,1,1));eq(s.player.gold,gold+25)
s=new('apparition');assert(C.play(s,1));C.damage(s,s.enemies[1],s.player,100);eq(s.player.hp,79)
s=new('jax',true);assert(C.play(s,1));eq(s.player.hp,77);eq(s.player.statuses.strength,3)
s=new('panic_button');A.addStatus(s.player,'artifact',1);assert(C.play(s,1));eq(s.player.statuses.artifact,0);eq(s.player.statuses.no_block or 0,0)
s=new('bandage_up');s.player.hp=40;s.relics={'magic_flower'};assert(C.play(s,1));eq(s.player.hp,46)
s=new('bandage_up');s.player.hp=40;s.relics={'mark_of_bloom'};assert(C.play(s,1));eq(s.player.hp,40)

do
 local Run=require('abyss_run')
 local run=Run.new(data,'42')
 run.deck={{uid=1,cardId='the_bomb',upgraded=false}}
 run.nextDeckUid=2
 run.originalCommands={}
 assert(Run.startCombat(run,'raven_adept_solo'))
 local battle=run.combat
 local catalog,player,enemy=battle.catalog,battle.player,battle.enemies[1]
 local definitions,statuses=catalog.statuses,player.statuses
 local hand,discard,events=battle.hand,battle.discard,battle.events
 local card=assert(hand[1])
 local bombId,commandId='colorless_bomb_1','bomb-late-refusal'
 -- Panache's on-use tail wins after the Bomb has created its Power.
 A.applyPower(battle,player,'panache',1,player)
 battle.colorlessPanacheDamage,player.panacheDamage=10,10
 enemy.hp=1
 local energy,eventCount,discardCount=battle.energy,#events,#discard
 assert(not definitions[bombId] and not statuses[bombId] and not battle.colorlessBombs)
 local function checkBomb()
  assert(rawequal(battle.catalog,catalog) and rawequal(catalog.statuses,definitions))
  assert(rawequal(player.statusDefinitions,definitions))
  eq(definitions[bombId].id,bombId);eq(statuses[bombId],3)
  assert(rawequal(battle.colorlessBombs,player.colorlessBombs))
  eq(#battle.colorlessBombs,1)
  local bomb=battle.colorlessBombs[1]
  eq(bomb.id,bombId);eq(bomb.turns,3);eq(bomb.damage,40)
 end
 local finish,refusals=Run.finishCombat,0
 Run.finishCombat=function(staged)
  assert(rawequal(staged,run) and rawequal(staged.combat,battle))
  eq(C.outcome(battle),'victory');checkBomb()
  assert(finish(staged));eq(staged.phase,'reward')
  refusals=refusals+1
  return false,'bomb_late_refusal'
 end
 local called,accepted,reason=pcall(Run.play,run,card.uid,nil,commandId)
 Run.finishCombat=finish
 eq(called,true);eq(accepted,false);eq(reason,'bomb_late_refusal');eq(refusals,1)
 assert(rawequal(run.combat,battle) and rawequal(battle.catalog,catalog))
 assert(rawequal(catalog.statuses,definitions) and rawequal(player.statusDefinitions,definitions))
 assert(rawequal(player.statuses,statuses))
 eq(definitions[bombId],nil);eq(statuses[bombId],nil)
 eq(battle.colorlessBombs,nil);eq(player.colorlessBombs,nil)
 eq(run.phase,'combat');eq(enemy.hp,1);eq(statuses.panache,1)
 assert(rawequal(battle.hand,hand) and rawequal(hand[1],card))
 assert(rawequal(battle.discard,discard) and rawequal(battle.events,events))
 eq(#hand,1);eq(#discard,discardCount);eq(#events,eventCount);eq(battle.energy,energy)
 eq(run.originalCommands[commandId],nil)
 assert(Run.play(run,card.uid,nil,commandId))
 eq(run.phase,'reward');eq(enemy.hp,0);checkBomb()
 eq(run.originalCommands[commandId].uid,card.uid)
 assert(not definitions.colorless_bomb_2)
end

print('ok colorless persistent Powers, kill rewards, dynamic damage and special effects')

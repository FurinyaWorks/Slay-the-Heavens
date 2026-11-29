package.path='src/lua/?.lua;build/lua/?.lua;'..package.path
local Run,C,Actions,Data=require('abyss_run'),require('abyss_combat'),require('abyss_card_actions'),require('abyss_data')
local Random=require('abyss_sts_random')
local failed=0
local mutationCase=rawget(_G,'ABYSS_MUTATION_CASE')
local selected=0
local function test(name,fn)
 if mutationCase then
  if name==mutationCase then selected=selected+1;fn() end
  return
 end
 local ok,why=pcall(fn)
 if not ok then failed=failed+1 end
 print((ok and 'PASS 'or 'FAIL ')..name..(ok and ''or ': '..tostring(why)))
end
local function setup(card,relics,character)
 local r=Run.new(Data,42,{character=character or 'defect',experimental=true});r.deck={{uid=31,cardId=card}}
 r.relics=relics or {};r.relicCounters={nunchaku=9}
 assert(Run.startCombat(r,'raven_adept_solo'));return r,r.combat,r.combat.hand[1]
end
test('Chaos auto attack updates Nunchaku once through both use and after-card hooks',function()
 local r,s,card=setup('strike_blue',{'nunchaku'});s.hand={};s.draw={card}
 assert(Run.obtainPotion(r,'distilled_chaos'));assert(Run.usePotion(r,1))
 assert(s.relicCounters.nunchaku==0);assert(s.energy==4);assert(#s.cardsPlayedThisTurn==1)
end)
test('Native attack keeps exactly one relic callback per physical or purged use',function()
 local r,s,card=setup('strike',{'nunchaku'},'ironclad');local hp=s.enemies[1].hp
 assert(Run.obtainPotion(r,'duplication_potion'));assert(Run.usePotion(r,1))
 assert(Run.play(r,card.uid,1));assert(#s.cardsPlayedThisTurn==2)
 assert(s.relicCounters.nunchaku==1 and s.energy==3);assert(s.enemies[1].hp==hp-12)
 assert((s.player.statuses.duplication or 0)==0 and #s.discard==1)
end)
test('Duplication on a non-purge auto card consumes one and queues a purged replay',function()
 local r,s,card=setup('strike_blue');local hp=s.enemies[1].hp
 assert(Run.obtainPotion(r,'duplication_potion'));assert(Run.usePotion(r,1))
 s.hand={};s.draw={card}
 assert(Run.obtainPotion(r,'distilled_chaos'));assert(Run.usePotion(r,1))
 assert((s.player.statuses.duplication or 0)==0);assert(#s.cardsPlayedThisTurn==2)
 assert(s.enemies[1].hp==hp-12);assert(#s.discard==1 and s.discard[1].uid==card.uid)
end)
test('Forethought free-once flag clears after a physical class card is automatically used',function()
 local _,s,card=setup('defend_blue');card.freeToPlayOnce=true;s.hand={}
 assert(C.cardDefinition(s,card).cost==0)
 C.queueCard(s,card,{append=true,purge=false,exhaustCards=false});Actions.drain(C,s)
 assert(not card.freeToPlayOnce);assert(C.cardDefinition(s,card).cost==1)
end)
test('random autoplay with one live target consumes exactly one draw and attacks that actor',function()
 local s=C.new(Data,{seed=42,cardRandomSeed='42',deck={},enemies={'raven_adept','jaw_worm'}})
 local dead,live=s.enemies[1],s.enemies[2]
 C.damage(s,s.player,dead,dead.hp,true)
 assert(dead.hp==0 and live.hp>6 and live.block==0,'fixture needs one defeated and one unblocked live actor')
 local hp,energy=live.hp,s.energy
 local expected=Random.cloneState(s.cardRandomRng)
 Random.randomInt(expected,0)
 local card=Actions.fresh(C,s,'strike')
 C.queueCard(s,card,{randomTarget=true,exhaustCards=false})
 Actions.drain(C,s)
 assert(live.hp==hp-6,'[ABYSS_ASSERT queued-one-live:only live target takes damage]')
 assert(dead.hp==0 and s.energy==energy)
 assert(#s.discard==1 and s.discard[1]==card and #s.exhaust==0)
 assert(not s.queuedCards and not s.actionQueue and not s.cardInUse)
 local before,after=Random.snapshot(expected),Random.snapshot(s.cardRandomRng)
 assert(after.counter==before.counter and table.concat(after.words,',')==table.concat(before.words,','))
end)
assert(not mutationCase or selected==1,'unknown or duplicate autoplay mutation case')
assert(failed==0,tostring(failed)..' automatic lifecycle checks failed')
print('AUTO_LIFECYCLE_PASS relic use/after, duplication, one-shot cost cleanup')

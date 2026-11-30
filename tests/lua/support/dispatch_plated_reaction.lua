-- Advanced play uses the typed queue. Both callbacks happen after card disposal.
local Combat=require('abyss_combat')
local Actions=require('abyss_card_actions')
local Reactions=require('abyss_combat_reactions')
local data=require('abyss_data')
local state=Combat.new(data,{seed=42,deck={},enemies={'shelled_parasite','raven_adept'},
    enableStances=true,hp=500,maxHp=500})
local enemy=state.enemies[1]
enemy.block=0
enemy.statuses.plated_armor=1
local card={cardId='twin_strike',uid=state.nextUid,upgraded=false}
state.nextUid=state.nextUid+1
state.hand[#state.hand+1]=card

local original=Actions.enqueueReaction
local trace={}
Actions.enqueueReaction=function(owner,effect,top)
    if effect.op=='platedRemove' then
        assert(owner==state and owner.actionQueue and top==true,'Plated removal must enter at TOP')
        assert(owner.cardInUse==nil and owner.discard[#owner.discard]==card)
        trace[#trace+1]='TOP'
        Reactions.enqueueReaction=function(nextOwner,nextEffect,nextTop)
            if nextEffect.op=='monsterChangeState' then
                assert(nextOwner==state and nextTop==nil and enemy.statuses.plated_armor==1)
                trace[#trace+1]='BOTTOM'
            end
            return original(nextOwner,nextEffect,nextTop)
        end
    end
    return original(owner,effect,top)
end
local ok,played=pcall(Combat.play,state,card.uid,1)
Actions.enqueueReaction=original
assert(ok,played)
assert(played and Reactions.enqueueReaction==original)
assert(table.concat(trace,',')=='TOP,BOTTOM','Dispatch must read the live TOP then BOTTOM admission slot')
assert(enemy.statuses.plated_armor==nil and enemy.intents[enemy.intentIndex].id=='stunned')
assert(state.actionQueue==nil and state.cardActions==nil)
print('PLATED_DISPATCH_LIVE_ADMISSION_PASS')

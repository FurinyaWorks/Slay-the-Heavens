-- Exercise actual Host targeting, actor artwork, and the independent feedback clock.
local candidatePath=package.path
local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
package.path=candidatePath
local Catalog=require('abyss_monster_art_data')
local Theme=require('abyss_theme')
local deck={'strike','strike','defend'}
local formation={'acid_slime_m','acid_slime_m','raven_adept'}
local host,ui,panel,event=H.setup(deck,formation)
local surfaces=require('abyss_monster_surfaces').get(panel)
local function newBattle()
 local battle=H.F.Combat.new(H.F.Data,{deck=deck,enemies=formation,seed=42})
 for i,enemy in ipairs(battle.enemies)do enemy.sourcePosition={x=-170+i*210,y=0}end
 host.run.combat=battle
 host:refresh()
 return battle
end
local function box(enemy)return assert(surfaces:find(enemy.id),'missing surface '..enemy.id)end
local function art(enemy)return box(enemy):GetChild('monsterArt')end
local function primitive(enemy,index)
 return art(enemy):GetChild('monsterSamples'):GetChild(string.format('group%03d',math.floor((index-1)/60)))
  :GetChild(string.format('shape%04d',index-1))
end
local function observeColour(control)
 local last=control.imageColor
 local metrics={writes=0,same=0,geometry=0}
 local original=getmetatable(control)
 local mt={}
 for key,value in pairs(original)do mt[key]=value end
 rawset(control,'imageColor',nil)
 function mt.__index(self,key)
  if key=='imageColor'then return last end
  return original.__index(self,key)
 end
 function mt.__newindex(self,key,value)
  if key~='imageColor'then return original.__newindex(self,key,value)end
  metrics.writes=metrics.writes+1
  if last and value.r==last.r and value.g==last.g and value.b==last.b and value.a==last.a then metrics.same=metrics.same+1 end
  last=value
 end
 setmetatable(control,mt)
 local rotate=control.SetLocalRotation
 if rotate then
  function control:SetLocalRotation(...)
   metrics.geometry=metrics.geometry+1
   return rotate(self,...)
  end
 end
 return metrics
end
local failures={}
local function check(label,actual,expected)
 if actual~=expected then failures[#failures+1]=label..': expected '..tostring(expected)..', got '..tostring(actual)end
end
local function alpha(control)return assert(control.imageColor).a end

local battle=newBattle()
local first,second,fallback=table.unpack(battle.enemies)
local fallbackPortrait=box(fallback):GetChild('portrait')
assert(fallbackPortrait.visible,'fixture must expose the actual atlas fallback')
assert(art(first).visible and art(second).visible,'fixture must expose actual fine art')
local asset=assert(Catalog.assets[Catalog.bindings[second.definitionId]])
assert(asset.slots[1].colour[4]==255 and asset.slots[474].colour[4]==27,'unexpected authored alpha fixture')
local firstShape,secondShape,translucent=primitive(first,1),primitive(second,1),primitive(second,474)
local observers={}
for n=1,#asset.slots do observers[n]=observeColour(primitive(second,n))end
local function metric(key)
 local count=0
 for _,value in ipairs(observers)do count=count+value[key]end
 return count
end
local function sample(label,a,b,c,d)
 local firstAlpha,secondAlpha,translucentAlpha,atlasAlpha=alpha(firstShape),alpha(secondShape),alpha(translucent),alpha(fallbackPortrait)
 print(string.format('DIM %s selected1=%d selected2=%d source27=%d atlas=%d writes=%d same=%d geometry=%d',
  label,firstAlpha,secondAlpha,translucentAlpha,atlasAlpha,metric('writes'),metric('same'),metric('geometry')))
 check(label..' first',firstAlpha,a);check(label..' second',secondAlpha,b)
 check(label..' authored translucency',translucentAlpha,c);check(label..' atlas',atlasAlpha,d)
end
local function dragTo(enemy,begin)
 local target=box(enemy)
 if begin then event('card1','down',31)end
 event(begin and 'card1' or 'dragLayer','drag',31,target.x,target.y)
end

sample('idle',255,255,27,255)
host:update(.05) -- Write a pose before aiming, as on an already visible battlefield.
dragTo(first,true)
assert(ui.gesture.drawnTarget==1,'actual pointer did not lock the first target')
sample('aim-first-render',255,102,10,102)
host:update(.05)
sample('aim-first-feedback',255,102,10,102)
local previous=metric('writes')
for _=1,4 do host:update(.05)end
check('stable idle motion submits no shape color',metric('writes')-previous,0)

ui.feedback.effects[second.id]={kind='damage',age=0,stop=.1,dir=1,detail={amount=6},ink=Theme.color.danger,
 style={form='single',family='none'},oldHp=1,hp=.75}
local neutralGreen=secondShape.imageColor.g
host:update(.05)
check('damage flash changes native RGB',secondShape.imageColor.g~=neutralGreen,true)
check('damage flash preserves aim alpha',alpha(secondShape),102)
check('knockback poses the native art with its fallback',art(second).x,box(second):GetChild('portrait').x)
ui.feedback.effects[second.id]=nil
host:update(.05)
check('damage flash recovers its original RGB',secondShape.imageColor.g,neutralGreen)

dragTo(second)
assert(ui.gesture.drawnTarget==2,'actual pointer did not switch to the second target')
sample('aim-switch-render',102,255,27,102)
host:update(.05)
sample('aim-switch-feedback',102,255,27,102)
dragTo(fallback)
assert(ui.gesture.drawnTarget==3,'actual pointer did not switch to the atlas target')
host:update(.05)
sample('aim-atlas-feedback',102,102,10,255)

-- Drive a real production feedback clock with a contact/death snapshot while
-- another actor is targeted. A dead enemy can outlast the card action.
local clock={age=0,alpha=1,lifetime=1.8,tone={r=128,g=192,b=64,a=255}}
ui.feedback.dying[second.id]=clock
host:update(1/6) -- The source fade recurrence is 1 * (1 - 3/6) = 0.5.
check('death clock uses original recurrence',clock.alpha,.5)
sample('aim-and-death',102,51,5,255)
check('death contact RGB survives alpha composition',secondShape.imageColor.g,154)
ui:render()
sample('aim-and-death-rerender',102,51,5,255)

ui.feedback.dying[fallback.id]={age=0,alpha=.5,lifetime=1.8,tone=clock.tone}
ui.feedback:update(0)
check('atlas death alpha reaches the actual portrait',alpha(fallbackPortrait),127)
ui:render()
check('atlas redraw preserves independent death alpha',alpha(fallbackPortrait),127)
ui.feedback.dying[fallback.id]=nil
ui.feedback:update(0)

local newActors=H.F.Combat.summonEnemies(battle,{{id='acid_slime_m',x=720,y=0}})
local added=assert(newActors[1])
ui:render()
assert(art(added).visible,'summon must show native fine art')
check('summon uses the current aim rule',alpha(primitive(added,1)),102)
event('dragLayer','drag',31,0,Theme.layout.hand.y)
event('dragLayer','up',31,0,Theme.layout.hand.y)
assert(not ui.gesture and not ui.selected,'actual input did not cancel targeting')
sample('cancel-with-fade',255,127,13,255)
check('summon restores when aim clears',alpha(primitive(added,1)),255)
assert(#battle.events>0 and battle.player.hp>0 and battle.energy==3,'aim or cancel unexpectedly played a card')

host:update(2)
assert(not ui.feedback.dying[second.id] and not surfaces:find(second.id),'expired death must retire its surface')
local oldFirst,oldFallback,oldAdded=box(first),box(fallback),box(added)
local replacement=newBattle()
assert(not oldFirst.alive and not oldFallback.alive and not oldAdded.alive,'replacement battle must destroy prior actor surfaces')
for _,enemy in ipairs(replacement.enemies)do
 local control=enemy.definitionId=='acid_slime_m' and primitive(enemy,1) or box(enemy):GetChild('portrait')
 check('replacement restores full alpha '..enemy.id,alpha(control),255)
end
check('static shape geometry remains cached during aim and fade',metric('geometry'),0)
check('unnecessary repeated shape color submissions',metric('same'),0)
assert(#failures==0,table.concat(failures,'\n'))
print('MONSTER_AIM_OPACITY_PASS')

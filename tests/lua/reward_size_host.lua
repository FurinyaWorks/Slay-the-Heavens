local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local Layout=require('abyss_battle_reward_layout')
local draw=Layout.render
local targets,buttons,calls={},{},0
local function watch(c)
 if targets[c]then return end
 targets[c]=true
 local setter=c.SetSizeDelta
 c.SetSizeDelta=function(self,...)calls=calls+1;return setter(self,...)end
end
Layout.render=function(frame,child,...)
 local box=child('rewardList')
 for _,name in ipairs({'goldReward','stolenGold','relicReward1','relicReward2','emeraldKeyReward','claimPotion','cardReward','continue','skip'})do buttons[child(name)]=true end
 for _,c in ipairs({box,box:GetChild('border'),box:GetChild('plate'),box:GetChild('title'),box:GetChild('subtitle'),(child('potionReward'))})do watch(c)end
 return draw(frame,child,...)
end
local h,root=F.fixture();assert(F.start(h));assert(Run.startCombat(h.run,'raven_adept_solo'));h:refresh()
local u=h.battleUI
local function preserveGraph(value)
 local saved={}
 local function remember(v)
  if type(v)~='table' or saved[v]then return end
  local copy={};saved[v]=copy
  for k,item in pairs(v)do copy[k]=item;remember(k);remember(item)end
 end
 remember(value)
 return function()
  for original,copy in pairs(saved)do
   for k,v in pairs(original)do assert(copy[k]==v,'run/RNG graph changed')end
   for k,v in pairs(copy)do assert(original[k]==v,'run/RNG graph entry removed')end
  end
 end
end
local function preserveControls()
 local saved={}
 local keys={'x','y','sizeDeltaX','sizeDeltaY','visible','raycastTarget','interactable','text','click','parent','kind'}
 local function capture(c)
  local values={};for _,k in ipairs(keys)do values[k]=c[k]end
  saved[c]=values
 end
 for c in pairs(targets)do capture(c)end
 for c in pairs(buttons)do capture(c)end
 return function()
  for c,values in pairs(saved)do
   for _,k in ipairs(keys)do assert(c[k]==values[k],'layout/control contract changed: '..k)end
  end
 end
end

local runUnchanged,controlsUnchanged=preserveGraph(h.run),preserveControls()
local before=calls
for _=1,3 do u:render(true)end
local hidden=calls-before
runUnchanged();controlsUnchanged()
print('REWARD_SIZE_HOST hidden repeated renders=3 writes='..hidden)
-- Real reward generation and native button handler open the card picker.
local panel=root:GetChild('battlePanel');local stage=panel:GetChild('stage')or panel
local hero=stage:GetChild('hero')
local player=h.run.combat.player
local hp,fill,ghost=hero:GetChild('hp'),hero:GetChild('hpFill'),hero:GetChild('hpGhost')
for _,value in ipairs({0,1,41})do
 player.hp=value;u:render(true)
 assert(hp.text==value..'/'..player.maxHp and fill.fillAmount==value/player.maxHp)
 assert(ghost.fillAmount==fill.fillAmount)
end
local hpWrites=0
local function watchHealth(control,key)
 local value=control[key]
 local native=getmetatable(control)
 rawset(control,key,nil)
 setmetatable(control,{
  __index=function(self,name)
   if name==key then return value end
   return native.__index(self,name)
  end,
  __newindex=function(self,name,new)
   if name==key then hpWrites=hpWrites+1;value=new;return end
   native.__newindex(self,name,new)
  end,
 })
end
watchHealth(hp,'text');watchHealth(fill,'fillAmount');watchHealth(ghost,'fillAmount')
-- Settle through Run so Burning Blood heals the permanent state after combat.
for _,enemy in ipairs(h.run.combat.enemies)do enemy.hp=0 end
assert(Run.finishCombat(h.run));h:refresh()
assert(h.run.hp==47 and h.run.combat.player.hp==41)
assert(hp.text=='47/'..h.run.maxHp and fill.fillAmount==47/h.run.maxHp and ghost.fillAmount==fill.fillAmount,
 'visible hero health must read committed victory HP')
assert(hpWrites==3,'victory health should write text, fill and ghost once')
for _=1,3 do u:render(true)end
assert(hpWrites==3,'stable reward frames rewrote hero health')
print('REWARD_HEALTH_PASS zero=0 nearDeath=1 settled=47 writes=3 stable=0')
local button=stage:GetChild('cardReward')
assert(button.visible and button.interactable and button.click)
assert(button.click()~=false);assert(u.rewardScreen=='cards' and u.rewardView)
runUnchanged=preserveGraph(h.run);controlsUnchanged=preserveControls()
local animation=u.rewardView.cards[1].rise
before=calls;u:update(1/60)
local animated=calls-before
assert(u.rewardView.cards[1].rise~=animation,'actual reward entrance must continue animating')
runUnchanged();controlsUnchanged()
print('REWARD_SIZE_HOST actual reward animation update=1 writes='..animated)
assert(hidden==0 and animated==0,'stable reward dimensions were redundantly submitted by real Host')
-- A native size setter may synchronously re-enter the same real BattleUI.
-- Expanded -> ordinary completes inside the outer setter; the next full render
-- must restore 680, not trust the outer call's obsolete successful promise.
local Theme=require('abyss_theme')
u.rewardScreen='list'
local rewards=h.run.rewards
rewards.relics={{claimed=false,sourceId='black_star',unavailable=true},{claimed=false,sourceId='black_star',unavailable=true}}
rewards.emeraldKey={claimed=false};rewards.goldClaimed=false;rewards.cardResolved=false
local box=stage:GetChild('rewardList');local setter=box.SetSizeDelta
local armed=true;local writes=0;local heights={}
box.SetSizeDelta=function(self,width,height)
 writes=writes+1;heights[#heights+1]=height
 local result=setter(self,width,height)
 if armed then
  armed=false
  rewards.relics[1].claimed=true;rewards.relics[2].claimed=true
  u:render(true)
  rewards.relics[1].claimed=false;rewards.relics[2].claimed=false
 end
 return result
end
u:render(true)
assert(#heights==2 and heights[1]==680 and heights[2]==516,'real Host did not exercise both ordered native sizes')
assert(box.sizeDeltaY==516,'nested native write was not applied')
local beforeRetry=writes;u:render(true)
assert(writes==beforeRetry+1 and box.sizeDeltaY==Theme.layout.battleRewards.expanded.stage[4],
 'real Host cached obsolete expanded height instead of restoring 680')
u:render(true);assert(writes==beforeRetry+1,'restored Host size was not cached')
print('REWARD_SIZE_HOST reentry heights=680,516,680 next stable writes=0')
print('REWARD_SIZE_HOST_PASS')

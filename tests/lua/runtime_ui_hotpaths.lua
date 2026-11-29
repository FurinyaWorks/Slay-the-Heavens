local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local host,root=F.fixture();assert(F.start(host));assert(Run.startCombat(host.run,'raven_adept_solo'));host:refresh()
local ui,panel=host.battleUI,root:GetChild('battlePanel')
local render,renders=ui.render,0
ui.render=function(self,...)renders=renders+1;return render(self,...)end
host:refresh()
print('RUNTIME_HOST refresh battle renders='..renders)
if not ABYSS_RUNTIME_BASELINE then assert(renders==1,'stable battle refresh must paint exactly once')end
renders=0;ui:setActive(true);assert(renders==1,'standalone activation must render')
for _=1,180 do ui:update(1/60)end
local counts={position=0,size=0,scale=0}
local watched={}
for i=1,#host.run.combat.hand do
 local box=panel:GetChild('card'..i)
 for _,control in ipairs({box,box:GetChild('hit')})do
  watched[#watched+1]=control
  for method,key in pairs({SetAnchoredPosition='position',SetSizeDelta='size',SetLocalScale='scale'})do
   local original=control[method]
   control[method]=function(self,...)counts[key]=counts[key]+1;return original(self,...)end
  end
 end
end
local saved={}
local function remember(value)
 if type(value)~='table' or saved[value]then return end
 local copy={};saved[value]=copy;for k,v in pairs(value)do copy[k]=v;remember(k);remember(v)end
end
remember(host.run)
local fields={}
for _,c in ipairs(watched)do fields[c]={x=c.x,y=c.y,sx=c.sizeDeltaX,sy=c.sizeDeltaY,scale=c.scale[1],rotation=c.localRotationZ}end
for _=1,300 do ui:update(1/60)end
print('RUNTIME_HOST settled cards='..#host.run.combat.hand..' frames=300 position='..counts.position..' size='..counts.size..' scale='..counts.scale)
for original,copy in pairs(saved)do
 for k,v in pairs(original)do assert(copy[k]==v,'stable UI mutated run/RNG')end
 for k,v in pairs(copy)do assert(original[k]==v,'stable UI removed run/RNG state')end
end
for c,v in pairs(fields)do
 assert(c.x==v.x and c.y==v.y and c.sizeDeltaX==v.sx and c.sizeDeltaY==v.sy and c.scale[1]==v.scale and c.localRotationZ==v.rotation,'stable hand geometry changed')
end
if not ABYSS_RUNTIME_BASELINE then assert(counts.position==0 and counts.size==0 and counts.scale==0,'settled card geometry resubmitted')end
local name=F.actorControl(panel,'enemy1'):GetChild('name')
local setNameVisible,nameWrites=name.SetVisible,0
name.SetVisible=function(self,...)
 nameWrites=nameWrites+1
 return setNameVisible(self,...)
end
for _=1,30 do ui:update(1/60)end
assert(not name.visible and nameWrites==0,'hidden enemy name resubmitted '..nameWrites..' visibility writes')
setNameVisible(name,true)
ui:update(1/60)
assert(not name.visible and nameWrites==1,'enemy name visibility did not recover after an external change')
local reject=true
name.SetVisible=function(self,value)
 if reject then reject=false;return false end
 return setNameVisible(self,value)
end
setNameVisible(name,true)
ui:update(1/60)
assert(name.visible and not reject,'native rejection fixture did not attempt the hide')
ui:update(1/60)
assert(not name.visible,'enemy name visibility was not retried after a rejected write')
name.SetVisible=setNameVisible
-- The final paint follows native visibility callbacks. An activation-only
-- paint would leave an old energy counter after this public command commits.
local mapPanel=root:GetChild('mapPanel')
local visible=mapPanel.SetVisible
local injected=false
mapPanel.SetVisible=function(self,value)
 local result=visible(self,value)
 if not injected then
  injected=true
  local uid
  for _,card in ipairs(host.run.combat.hand)do
   if F.Combat.canPlay(host.run.combat,card.uid,nil)then uid=card.uid;break end
  end
  assert(uid and Run.play(host.run,uid),'native reentry public command did not execute')
 end
 return result
end
host:refresh();mapPanel.SetVisible=visible
assert(injected,'native visibility injection did not execute')
assert(panel:GetChild('energy').text==require('abyss_numbers').integer(host.run.combat.energy)..'/3','GameUI final paint missed reentrant Run.play')
print('RUNTIME_HOST native visibility reentry final paint PASS')

-- An in-place publication need not create a combat event or replace its owner.
local reveal=require('abyss_page_reveal')
local register=reveal.registerSource
local registrations=0
reveal.registerSource=function(platform,page)
 register(platform,page)
 if page=='battlePanel' then
  registrations=registrations+1
  if registrations==2 then host.run.combat.energy=2 end
 end
end
renders=0;host:refresh();reveal.registerSource=register
assert(registrations>=2 and panel:GetChild('energy').text=='2/3','final paint missed synchronous in-place publication')
if not ABYSS_RUNTIME_BASELINE then assert(renders==1,'synchronous publication painted the stable battle twice')end

local failure={}
host.run.combat.energy=1
mapPanel.SetVisible=function()error(failure,0)end
renders=0
local ok,reason=pcall(host.refresh,host)
mapPanel.SetVisible=visible
assert(not ok and reason==failure,'sibling visibility error lost its identity')
assert(renders==1 and panel:GetChild('energy').text=='1/3','sibling failure must leave exactly one current battle paint')
print('RUNTIME_UI_HOTPATHS_PASS')

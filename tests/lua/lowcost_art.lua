local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Art=require('abyss_lowcost_art')
local Theme=require('abyss_theme')
local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
local icon=root:GetChild('relicBar'):GetChild('slot1'):GetChild('icon')
local pool=icon.parent:GetChild('iconArt')
local platform={imageSource='static',color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end}
local unsupportedParent={GetChild=function()error('unnamed icon must not look up an art pool')end}
for _,unsupported in ipairs({{parent=unsupportedParent},{name=42,parent=unsupportedParent},
 {name='icon',parent={alive=false,GetChild=unsupportedParent.GetChild}}})do
 assert(not Art.paint(unsupported,'relic','calling_bell',42,platform),'unnamed icon retains existing picture')
 Art.hide(unsupported);Art.scale(unsupported,1)
end
assert(not Art.paint(nil,'relic','calling_bell',42,platform),'missing optional icon retains fallback')
local dead=setmetatable({alive=false},{__index=function()error('dead icon must not be read')end})
assert(not Art.paint(dead,'relic','calling_bell',42,platform))
local deadPool=setmetatable({alive=false},{__index=function()error('dead pool must not be written')end})
assert(not Art.paint({name='icon',parent={GetChild=function()return deadPool end}},'relic','calling_bell',42,platform))
local writes=0
for _,shape in pairs(pool.children)do local set=shape.SetImage;shape.SetImage=function(self,...)writes=writes+1;return set(self,...)end end
local relics=0
for id,asset in pairs(Theme.lowCostArt.relic.assets)do
 assert(Art.paint(icon,'relic',id,42,platform),id)
 assert(pool.visible and not icon.visible)
 for i=0,15 do assert(pool:GetChild('shape'..i).visible==(i<#asset.shapes),id..' stale shape '..i)end
 local before=writes;assert(Art.paint(icon,'relic',id,42,platform));assert(writes==before,'cached shape writes')
 relics=relics+1
end
assert(not Art.paint(icon,'relic','unknown',42,platform));assert(not pool.visible and icon.visible)
local first=pool:GetChild('shape0');local original=first.SetImage
local calls=0;first.SetImage=function()calls=calls+1;return false end
assert(not Art.paint(icon,'relic','calling_bell',42,platform));assert(icon.visible and not pool.visible)
assert(not Art.paint(icon,'relic','calling_bell',42,platform) and calls==1,'failed source must not retry each frame')
first.SetImage=original;Art.hide(icon)
local reentered=false
first.SetImage=function(self,...)
 if not reentered then reentered=true;assert(Art.paint(icon,'relic','runic_cube',42,platform))end
 return original(self,...)
end
assert(not Art.paint(icon,'relic','snecko_eye',42,platform));assert(not pool.visible and icon.visible,'uncertain nested setter must keep a visible fallback')
assert(Art.paint(icon,'relic','runic_cube',42,platform));assert(pool.visible and not icon.visible)
assert(pool:GetChild('shape0').imageId==Theme.lowCostArt.relic.assets.runic_cube.shapes[1].image,'newer owner must repaint after a stale write')
first.SetImage=original
local originalColor=platform.color
Art.hide(icon);local colorNested=false
platform.color=function(...)
 if not colorNested then colorNested=true;assert(Art.paint(icon,'relic','runic_cube',42,platform))end
 return originalColor(...)
end
assert(not Art.paint(icon,'relic','snecko_eye',42,platform))
assert(icon.visible and not pool.visible,'color factory reentry must revoke uncertain pixels')
platform.color=originalColor;assert(Art.paint(icon,'relic','runic_cube',42,platform))
local oldMeta=getmetatable(first);local newMeta={}
for key,value in pairs(oldMeta)do newMeta[key]=value end
local fieldNested=false
newMeta.__newindex=function(control,key,value)
 if key=='imageColor' and not fieldNested then
  fieldNested=true;assert(Art.paint(icon,'relic','calling_bell',42,platform))
 end
 rawset(control,key,value)
end
rawset(first,'imageColor',nil);setmetatable(first,newMeta);Art.hide(icon)
assert(not Art.paint(icon,'relic','snecko_eye',42,platform))
assert(icon.visible and not pool.visible,'native color field reentry must revoke uncertain pixels')
setmetatable(first,oldMeta);assert(Art.paint(icon,'relic','calling_bell',42,platform))
local actor=F.control(F.Templates.AbyssMonsterActor)
local portrait=actor:GetChild('portrait');local enemies=0
for id,asset in pairs(Theme.lowCostArt.enemy.assets)do
 assert(Art.paint(portrait,'enemy',id,160,platform),id)
 Art.pose(actor,3,4,1.1,.9,{r=255,g=255,b=255,a=102},.5,platform)
 local art=actor:GetChild('portraitArt');assert(art.x==3 and art.y==4)
 assert(math.abs(art.localScaleX-1.76)<.001)
 local alpha=art:GetChild('shape0').imageColor.a;assert(alpha==51,'dim/death alpha must reach native art')
 Art.dim(portrait,.4);Art.pose(actor,3,4,1,1,{r=255,g=255,b=255,a=255},.5,platform)
 assert(art:GetChild('shape0').imageColor.a==51,'aim dim must compose with feedback alpha')
 Art.dim(portrait,1)
 enemies=enemies+1
end
local Relics=require('abyss_relic_view_ui')
local view=Relics.new(root:GetChild('relicPanel'),root:GetChild('relicBar'),'click',platform,function()return ''end,function()end,function()end,'map')
for id in pairs(Theme.lowCostArt.relic.assets)do
 local run={data=F.Data,relics={id},phase='map',relicCounters={}}
 view:refreshBar(run,true);assert(pool.visible and not icon.visible,'production bar '..id)
 assert(view:open(run,1));assert(root:GetChild('relicPanel'):GetChild('single'):GetChild('iconArt').visible,'production details '..id)
 view:close()
end
-- Exercise the actual battle renderer and then its independent feedback writer.
local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
local host,ui,panel,event=H.setup({'strike','strike','strike'},{'raven_adept','jaw_worm'})
event('card1','down',7);event('card1','drag',7,-300,100)
assert(ui.gesture and ui.gesture.moving and ui.selected,'real drag must be active')
ui:render()
local box=F.actorControl(panel,'enemy1')
local figure=box:GetChild('portraitArt');assert(figure.visible and not box:GetChild('portrait').visible)
assert(figure:GetChild('shape0').imageColor.a==102,'real untargeted enemy art must dim: '..tostring(figure:GetChild('shape0').imageColor.a)..' selected='..tostring(ui.selected)..' busy='..tostring(ui.busy))
ui.feedback:update(.1)
assert(figure:GetChild('shape0').imageColor.a==102,'feedback animation must preserve target dim')
ui.gesture=nil;ui.selected=nil;ui:render()
assert(figure:GetChild('shape0').imageColor.a==255,'leaving target mode restores full art alpha')
Art.pose(box,9,7,1.2,.8,{r=255,g=255,b=255,a=255},.5)
Art.pose(box,11,8,1.3,.7,{r=255,g=255,b=255,a=255},.5)
local poseScale=figure.localScaleX;ui:render()
assert(figure.x==11 and figure.y==8 and figure.localScaleX==poseScale,'ordinary render must preserve the latest feedback pose even with a cached tint')
assert(figure:GetChild('shape0').imageColor.a==127,'ordinary render must preserve death fade alpha')
-- Full renders must keep the atlas and authored art in sync with the cached pose.
do
 local atlas=box:GetChild('portrait')
 local shape=figure:GetChild('shape0')
 local asset=assert(Theme.lowCostArt.enemy.assets[host.run.combat.enemies[1].definitionId])
 local white={r=255,g=255,b=255,a=255}
 local restored={r=216,g=192,b=180,a=255}
 local phase,trace,atlasReveals,poolReveals='',{},0,{}
 local function record(moment)
  trace[#trace+1]=string.format('%s %s atlas=%s pool=%s alpha=%d',
   phase,moment,tostring(atlas.visible),tostring(figure.visible),shape.imageColor.a)
 end
 local setAtlas,setPool=atlas.SetVisible,figure.SetVisible
 function atlas:SetVisible(value)
  local wasVisible=self.visible
  local accepted=setAtlas(self,value)
  if self.visible and not wasVisible then atlasReveals=atlasReveals+1;record('atlas reveal')end
  return accepted
 end
 function figure:SetVisible(value)
  local wasVisible=self.visible
  local accepted=setPool(self,value)
  if self.visible and not wasVisible then
   record('pool reveal')
   local colors={}
   for i=1,#asset.shapes do colors[i]=self:GetChild('shape'..(i-1)).imageColor end
   poolReveals[#poolReveals+1]={phase=phase,atlasVisible=atlas.visible,colors=colors}
  end
  return accepted
 end
 local function pose(tone,alpha)Art.pose(box,11,8,1.3,.7,tone,alpha)end
 phase='pose(0)';pose(white,0);record('returned')
 local hiddenAtZero=not atlas.visible and not figure.visible
 phase='render(0)';ui:render();record('returned')
 local hiddenAfterZero=not atlas.visible and not figure.visible
 -- The previous visible alpha was .5, within the ordinary tint cache step.
 phase='pose(.55)';pose(white,.55);record('returned')
 local poolOnlyAfterPartialPose=figure.visible and not atlas.visible
 phase='render(.55)';ui:render();record('returned')
 local poolOnlyAfterPartialRender=figure.visible and not atlas.visible
 phase='pose(-.25)';pose(white,-.25);record('returned')
 phase='render(-.25)';ui:render();record('returned')
 local hiddenAfterNegative=not atlas.visible and not figure.visible
 phase='pose(1)';pose(restored,1);record('returned')
 local poolOnlyAfterPose=figure.visible and not atlas.visible
 phase='render(1)';ui:render();record('returned')
 atlas.SetVisible,figure.SetVisible=setAtlas,setPool
 print('LOWCOST_ART_RENDER_VISIBILITY '..table.concat(trace,' | '))
 assert(hiddenAtZero and hiddenAfterZero and hiddenAfterNegative,
  'full render must keep both portrait layers hidden at nonpositive alpha')
 assert(poolOnlyAfterPartialPose and poolOnlyAfterPartialRender and poolOnlyAfterPose
  and figure.visible and not atlas.visible and atlasReveals==0,
  'full render must never reveal the atlas while cached art owns the portrait')
 assert(#poolReveals==2, 'only the two positive poses may reveal the pool')
 local function assertReveal(reveal,expectedPhase,tone,alpha)
  assert(reveal.phase==expectedPhase and not reveal.atlasVisible,
   'pool must reveal in '..expectedPhase..' with the atlas already hidden')
  for i,sample in ipairs(asset.shapes)do
   local a,c=reveal.colors[i],sample.colour
   assert(a.r==math.floor(c.r*tone.r/255) and a.g==math.floor(c.g*tone.g/255)
    and a.b==math.floor(c.b*tone.b/255) and a.a==math.floor((c.a or 255)*alpha),
    'exact RGBA before '..expectedPhase..' pool reveal for shape '..i)
  end
 end
 assertReveal(poolReveals[1],'pose(.55)',white,.55)
 assertReveal(poolReveals[2],'pose(1)',restored,1)
end
print('LOWCOST_ART_PASS '..relics..' '..enemies)

local eventRegistry=assert(Theme.lowCostArt.event)
assert(eventRegistry.capacity==60 and eventRegistry.canvas==330)
assert(#eventRegistry.unavailable==0)
local eventView=root:GetChild('nodePanel'):GetChild('eventView')
local eventIcon=eventView:GetChild('art')
local eventPool=assert(eventView:GetChild('artArt'))
local eventWrites=0
platform.imageFillRight=9
for index=0,59 do
 local shape=assert(eventPool:GetChild('shape'..index))
 local setImage=shape.SetImage
 function shape:SetImage(...)
  eventWrites=eventWrites+1
  return setImage(self,...)
 end
 function shape:SetFillUnused()self.filled=false end
 function shape:SetFillHorizontal(side,amount)
  assert(side==9 and amount==.5)
  self.filled=true
 end
end
local events, masks=0,0
for id,asset in pairs(eventRegistry.assets)do
 local before=eventWrites
 assert(Art.paint(eventIcon,'event',id,330,platform),id)
 assert(eventPool.visible and not eventIcon.visible,id)
 assert(eventWrites==before+#asset.shapes,id)
 for index=1,60 do
  local shape=asset.shapes[index]
  local control=eventPool:GetChild('shape'..(index-1))
  assert(control.visible==(shape~=nil),id..' stale child '..index)
  if shape then
   assert(control.imageId==shape.image and control.filled==shape.halfMask,id)
   for axis=1,3 do assert(control.rotation[axis]==shape.rotation[axis],id)end
   if shape.halfMask then masks=masks+1 end
  end
 end
 before=eventWrites
 assert(Art.paint(eventIcon,'event',id,330,platform) and eventWrites==before,id)
 events=events+1
end
assert(events==49)
assert(not Art.paint(eventIcon,'event','missing',330,platform))
assert(not eventPool.visible and eventIcon.visible)
local firstEventShape=eventPool:GetChild('shape0')
local setEventImage,setPoolVisible=firstEventShape.SetImage,eventPool.SetVisible
local rejectImage,reenterOnHide
function firstEventShape:SetImage(...)
 if rejectImage then rejectImage=false;reenterOnHide=true;return false end
 return setEventImage(self,...)
end
function eventPool:SetVisible(value)
 if not value and reenterOnHide then
  reenterOnHide=false
  assert(Art.paint(eventIcon,'event','duplicator',330,platform))
  assert(self.visible and not eventIcon.visible)
 end
 return setPoolVisible(self,value)
end
for _,id in ipairs({'face_trader','missing'})do
 rejectImage=id~='missing';reenterOnHide=not rejectImage
 assert(not Art.paint(eventIcon,'event',id,330,platform))
 assert(not reenterOnHide and (eventPool.visible or eventIcon.visible),id..' reentry must leave a picture')
 assert(Art.paint(eventIcon,'event','duplicator',330,platform))
 assert(eventPool.visible and not eventIcon.visible)
end
print('EVENT_ART_POOL_PASS '..events..' '..masks)

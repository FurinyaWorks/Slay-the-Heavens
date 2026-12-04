local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local flags=require('abyss_art_features').flags
local Asset=require('abyss_traveler_portrait_assets')
local art=assert(Asset.battleApprovedNative)
assert(flags.battlePortrait and flags.selectionAvatar and flags.monsters and Asset.battle133==nil)
assert(F.Theme.presentationProfile=='official-assets-first' and art.count==464 and #art.rows==464 and art.cache)
assert(art.jsonSha256=='a0c792109a74f71be0a52d9a59f39828e1d4818ce8d1bba915606b984d89f831'
 and art.literalSha256=='73070e14234502e7a61b0be601b9ada017bb4d90b0f58cccd305673cd2fddfef',
 'approved native Lumine drawing identity changed')
assert(type(F.Theme.icon.player)=='table' and F.Theme.icon.player.status=='placeholder'
 and F.Theme.icon.player.id==105292,'the regression must exercise the shipped yellow fallback')
local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
local panel=root:GetChild('battlePanel')
local hero=panel:GetChild('hero')
local figure=assert(hero:GetChild('officialFigure'))
local fallback=assert(hero:GetChild('portrait'))
local controlCount,images,destroyed=0,{},0
local function under(c,ancestor)
 while c do if c==ancestor then return true end;c=c.parent end
 return false
end
local function visible(c)
 if not c.activeInHierarchy then return false end
 while c do if c.visible~=true then return false end;c=c.parent end
 return true
end
Enum={ImageSource={StaticReference='static'},ImageType={Stretch=2},ImageFillHorizontalType={Right=1}}
Color={FromRGBA=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end}
game={InstantiateClientUIControl=function(index,parent)
 assert(index==41 or index==73 or index==89)
 local c=F.control({name='portraitNative',kind=index==73 and 'container' or 'image'},parent)
 c.SetFillHorizontal=function()end;c.SetFillUnused=function()end
 c.enableMask=false;c.enableFill=false
 if index~=73 then c:SetImage('static',index==89 and 100003 or 100001) end
 if under(parent,figure) then
  controlCount=controlCount+1
  if index~=73 then images[#images+1]=c end
 end
 return c
end,DestroyClientUIControl=function(c)
 if under(c,figure) then destroyed=destroyed+1 end
 F.destroyControl(c)
end}
local portraits=assert(require('abyss_traveler_portraits').new(root,nil,flags))
for _,name in ipairs({'nodePanel','choicePanel'})do
 local p=root:GetChild(name);local prior=getmetatable(p);local active=true
 setmetatable(p,{__index=function(c,k)if k=='active'then return active end;return prior.__index(c,k)end,
                 __newindex=function(c,k,v)assert(k~='active');return prior.__newindex(c,k,v)end})
 p.SetActive=function(c,v)active=v;F.setEngineActive(c,v)end
end
local ui=F.GameUI.new(root,F.Data,F.Presentation,'click',{seed=1,imageSource='static',nativePageLifecycle=true,
 color=Color.FromRGBA,portraits=portraits})
root.ui=ui
assert(F.start(ui));assert(ui.run.character==nil,'explicit class override')
assert(Run.startCombat(ui.run,'raven_adept_solo'))
ui.run.combat=F.Combat.new(F.Data,{deck={'bludgeon'},enemies={'acid_slime_s'},seed=11})
local first=ui.run.combat
ui:refresh()
for i=1,500 do ui:update(.02);if portraits:status().battle.phase=='ready' then break end end
local generation=portraits:status().battle.generation
local function retained(shown,context)
 local function expect(condition,message)assert(condition,(context or ui.run.phase)..': '..message)end
 local state=portraits:status().battle
 expect(state.phase=='ready' and state.total==464 and state.owned==473 and state.generation==generation,'portrait owner')
 expect(controlCount==473 and #images==464 and destroyed==0,'portrait lifetime')
 expect(visible(figure)==shown and not visible(fallback),'formal or fallback visibility')
 for i,c in ipairs(images)do
  local row,col=art.rows[i],c.imageColor
  expect(c.alive and under(c,figure) and visible(c)==shown,'image control unavailable')
  expect(c.imageId==row[1] and col.r==row[15] and col.g==row[16] and col.b==row[17] and col.a==row[18],'image identity or rgba')
 end
end
retained(true)
ui.battleUI:playSlot(1);assert(ui.battleUI.selected)
ui.battleUI:playSelected(1);assert(ui.battleUI.busy)
local death=false
for _=1,500 do
 for id in pairs(ui.battleUI.feedback.dying)do
  if id~='player' and not death then death=true;retained(true)end
 end
 if not ui.battleUI.busy then break end
 ui:update(.02);retained(true,'death playback')
end
assert(death and not ui.battleUI.busy and ui.run.phase=='reward' and ui.mode=='battle' and ui.battleUI.rewardScreen=='list')
retained(true)
F.click(root,'battlePanel','continue');assert(ui.mode=='map')
retained(false)
assert(Run.startCombat(ui.run,'raven_adept_solo'));assert(first~=ui.run.combat)
ui:refresh();ui:update(.02)
retained(true)
local firstImage=images[1]
local before=firstImage.imageId
firstImage:SetImage('static',100003)
local ok,err=pcall(retained,true,'replacement image negative control')
assert(not ok and tostring(err):find('image identity or rgba',1,true),tostring(err))
firstImage:SetImage('static',before)

fallback:SetVisible(true)
figure:SetVisible(false)
ok,err=pcall(retained,true,'yellow fallback negative control')
assert(not ok and tostring(err):find('formal or fallback visibility',1,true),tostring(err))
fallback:SetVisible(false)
figure:SetVisible(true)
retained(true,'restored after negative controls')
print('TASK89_OFFICIAL_HOST_PASS')

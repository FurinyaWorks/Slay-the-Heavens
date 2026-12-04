local binding,potionBinding=...
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Settings=require('abyss_run_menu_material')
local canvas=F.control({children=F.Layout})
local root=F.Viewport.apply(canvas,1280,720)
local menu=root:GetChild('runMenu')
local live,created,destroyed=0,0,0
local rejectDestroy,rejectHide,abort,teardown,failCreate
local visible=menu.SetVisible
function menu:SetVisible(show)
 if not show and rejectHide then return false end
 return visible(self,show)
end
local function create(_,mount,name)
 if failCreate then return end
 local part=F.control(assert(F.Templates[name]),mount)
 assert(not mount.children[name])
 mount.children[name]=part
 live,created=live+1,created+1
 if abort then local callback=abort;abort=nil;callback() end
 return part
end
local function destroy(part)
 assert(not teardown,'retirement after engine abandonment')
 if rejectDestroy then return false end
 part.parent.children[part.name]=nil
 F.destroyControl(part)
 live,destroyed=live-1,destroyed+1
 return true
end
local material=Settings.new(root,binding,create,destroy)
local potionMaterial=potionBinding and require('abyss_potion_popup_material').new(potionBinding,create,destroy)
local tier='A'
local function yes()return true end
local host=F.GameUI.new(root,F.Data,F.Presentation,'click',{
 seed=1,runMenuMaterial=material,potionPopupMaterial=potionMaterial,
 cursorEvents={CursorDown='down',CursorUp='up'},
 keyEvents={KeyboardCraftspersonKey42Down='backspace'},
 color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,imageSource='static',
 visualQualityFactory={currentTier=function()return tier end,release=yes,stop=yes,resume=yes,abandon=yes,
  create=function(nextTier)tier=nextTier;return true end,readback=function(expected)return tier==expected end},
})
root.ui=host
local function tick(dt)
 local state=material:update(dt or .016)
 if state=='ready' then host:refresh()
 elseif state=='failed' then host:closeExit()
 elseif state=='hide' then host:refresh() end
 return state
end
local function untilReady()
 for _=1,10 do if menu.visible then break end;tick() end
 assert(menu.visible and not material:blocked())
end
local function click(box,id)
 local hit=box:GetChild('hit')
 hit.listeners.down({touchId=id});hit.listeners.up({touchId=id})
 return hit.click({touchId=id})
end
local picker=menu:GetChild('qualityPreference')
local function highlight(selected)
 for _,name in ipairs({'A','B','C'}) do
  local art=picker:GetChild(name):GetChild('art')
  assert(art:GetChild('highlight').visible==(name==selected))
  assert(art:GetChild('selected').visible==(name==selected))
 end
end
assert(created==0 and live==0 and not menu.visible)
assert(host:openMenu() and not menu.visible and material:blocked())
assert(not click(picker:GetChild('B'),3),'hidden Settings accepted a physical press')
assert(not picker:GetChild('C'):GetChild('hit').click(),'click-only bypassed native readiness')
tick();assert(live==6 and not menu.visible)
untilReady();assert(live==14 and not menu:GetChild('mainMenu').visible)
assert(not picker:GetChild('B'):GetChild('hit').click({touchId=3}),'pending press was replayed after reveal')
highlight('A')
for index,name in ipairs({'B','C','A'})do
 assert(click(picker:GetChild(name),index+4))
 for _=1,5 do host:update(.05);tick() end
 assert(tier==name and host.visualQuality.current==name and live==14)
 highlight(name)
end
rejectHide=true
local beforeHide=destroyed
assert(click(menu:GetChild('resume'),8) and menu.visible and not host.menuOpen and material:blocked())
assert(tick()=='hide' and menu.visible and live==14 and destroyed==beforeHide)
rejectHide,rejectDestroy=false,true
assert(tick()=='hide' and not menu.visible and live==14)
for _=1,10 do tick()end
assert(live==14 and host:openMenu() and not menu.visible)
rejectDestroy=false
untilReady();assert(live==14 and assert(menu.keyListeners.backspace)())
assert(not menu.visible and not menu.disableKeyEventPassthrough and live==0)
assert(F.start(host));assert(host.run and host:openMenu())
untilReady();assert(live==18 and menu:GetChild('mainMenu').visible)
local run=host.run
assert(click(menu:GetChild('mainMenu'),9) and host.sessionPaused and host.run==run and live==0)
assert(host:openMenu());failCreate=true
local failed=false
for _=1,10 do if tick()=='failed' then failed=true;break end end
assert(failed and not menu.visible and not host.menuOpen and live==0)
failCreate=false
assert(host:openMenu())
abort=function()
 F.destroyControl(root);teardown=true;material:abandon();host:onEngineDestroy()
end
local retired=destroyed
tick();assert(teardown and destroyed==retired)
print('RUN_MENU_MATERIAL_PASS')

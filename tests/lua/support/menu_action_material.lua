local binding,potionBinding=...
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local MenuMaterial=require('abyss_menu_action_material')
local PageReveal=require('abyss_page_reveal')
local function setup(tier,forceRecovery)
 local canvas=F.control({children=F.Layout})
 local root=F.Viewport.apply(canvas,1280,720)
 local menu=root:GetChild('menuPanel')
 local live,created,returned,reads={},0,0,0
 local host
 local reject=tier=='C'
 local delay=tier=='C'
 local partial,missing,partialTicks
 local rejectDestroy
 local function countReads(control)
  local read=control.GetChildren
  control.GetChildren=function(box)reads=reads+1;return read(box)end
 end
 for _,scope in ipairs(binding)do
  for _,group in ipairs(scope.groups)do
   local mount=root
   for _,key in ipairs(group.path)do mount=mount:GetChild(key)end
   countReads(mount)
  end
 end
 local function create(_,mount,name)
  if reject then reject=false;return end
  local part=F.control(assert(F.Templates[name]),mount)
  local function instrument(box)
   countReads(box)
   for _,entry in pairs(box.children)do instrument(entry)end
  end
  instrument(part)
  if delay or forceRecovery then
   delay=false;partial,missing,partialTicks=part,part.children,0
   part.children={}
  end
  assert(not mount.children[name])
  mount.children[name]=part
  live[part]=true;created=created+1
  return part
 end
 local function destroy(part)
  assert(live[part],'unexpected menu material retirement')
  if rejectDestroy then return false end
  if part==partial then partial,missing=nil,nil end
  part.parent.children[part.name]=nil
  live[part]=nil;F.destroyControl(part)
  return true
 end
 local function resident()
  local total=0
  for _ in pairs(live) do total=total+1 end
  return total
 end
 local artwork=MenuMaterial.new(root,binding,create,destroy)
 local potionMaterial=require('abyss_potion_popup_material').new(potionBinding,create,destroy)
 local function yes()return true end
 local p={seed=1,menuActionMaterial=artwork,potionPopupMaterial=potionMaterial,
  imageSource='static',color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,
  cursorEvents={CursorDown='down',CursorUp='up',CursorEnter='enter',CursorExit='exit'},
  presentationReady=function(intent)
   if intent.page=='menuPanel' then return artwork:ready(host) end
   return true
  end,
  visualQualityFactory={currentTier=function()return tier end,release=yes,stop=yes,resume=yes,abandon=yes,
   create=yes,readback=yes},
  settle=function(victory)
   returned=returned+1
   assert(victory==(tier~='A'))
   return returned>1
  end,
 }
 host=F.GameUI.new(root,F.Data,F.Presentation,'click',p);root.ui=host
 local function tap(name,id)
  local hit=menu:GetChild(name):GetChild('hit')
  hit.listeners.down({touchId=id});hit.listeners.up({touchId=id})
  return hit.click({touchId=id})
 end
 local function pulse()
   if partial and not forceRecovery then
    partialTicks=partialTicks+1
    if partialTicks==2 then partial.children=missing end
   end
   artwork:service(.05)
   if artwork:step(host) then host:refresh() end
   local gate=host.pageReveal
   local departing,changed,repaint=gate:advanceDeparture(PageReveal.intent(host),.05)
   if not departing then
    host:update(.05)
    changed,repaint=gate:step(PageReveal.intent(host),.05)
   end
   if changed and repaint~=false then host:refresh() end
   gate:paint(not host.exitOpen or host.routeOpen)
 end
 local function pump(expectFailure)
  local before=reads
  for frame=0,110 do
   if expectFailure and host.pageReveal.state=='failed' then return frame,reads-before end
   if not host.pageReveal:covered() and artwork:ready(host) then return frame,reads-before end
   pulse()
  end
  error('menu cover did not publish: '..tostring(host.pageReveal.state)..' '..tostring(host.pageReveal.error))
 end
 assert(created==0 and not tap('start',1) and not artwork:ready(host))
 if forceRecovery then
  pump(true)
  assert(created==1 and resident()==1 and host.pageReveal.timedOut,
   'an unacknowledged native root must retain exactly one slot until recovery')
  assert(host.pageReveal.state=='failed' and not tap('start',1) and host:recoverPage(),
   'native art failure must keep the title commands covered and Settings recovery usable')
  forceRecovery=false
  assert(host:closeExit())
 end
 local startup,startReads=pump()
 print('MENU_ACTION_READY tier='..tier..' startup_frames='..startup..' child_reads='..startReads)
 assert(host.visualQuality.current==tier and resident()==6)
 local start=menu:GetChild('start')
 local hit=start:GetChild('hit')
 local face=start:GetChild('v25MenuFace')
 assert(face:GetChild('normal').visible and not face:GetChild('hover').visible)
 hit.listeners.enter({})
 assert(face:GetChild('hover').visible and #face:GetChild('hover'):GetChildren()==1)
 hit.listeners.exit({})
 assert(face:GetChild('normal').visible)
 assert(tap('start',2));pump();assert(F.confirmStart(host));pump()
 assert(host.run and resident()==0)
 return host,menu,tap,pump,resident,function()return returned end,pulse,function(value)rejectDestroy=value end
end
local host,menu,tap,pump,resident,settled,pulse,rejectDestroy=setup('A')
local run=host.run
assert(host:openMenu() and host:returnToMainMenu())
local resume,resumeReads=pump()
print('MENU_ACTION_READY tier=A resume_frames='..resume..' child_reads='..resumeReads)
assert(host.run==run and resident()==9 and menu:GetChild('continueRun').visible)
rejectDestroy(true)
assert(tap('continueRun',3));pulse()
assert(host.run==run and resident()==9 and not host.sessionPaused)
run.phase='defeat';host:refresh()
assert(not tap('start',4));pulse()
assert(resident()==9,'new outcome leased over unretired title material')
rejectDestroy(false);pump()
assert(host.mode=='defeat' and resident()==8 and menu:GetChild('result').visible)
assert(menu:GetChild('start'):GetChild('officialResultLabel').visible)
assert(not tap('settle',5) and settled()==1 and host.settlementError)
assert(tap('settle',6) and settled()==2 and host.settlementRequested)
for _,tier in ipairs({'B','C'}) do
 host,menu,tap,pump,resident,settled=setup(tier)
 host.run.phase='victory';host.run.nodeFlow={complete=true,result='boss_treasure_complete'};host:refresh();pump()
 assert(host.mode=='victory' and resident()==8 and menu:GetChild('settle').visible)
 if tier=='B' then
  local previous=host.run
  assert(tap('start',3));pump()
  assert(host.characterOpen and resident()==0)
  assert(F.confirmStart(host));pump()
  assert(host.run and host.run~=previous and resident()==0)
 else
  assert(not tap('settle',3) and settled()==1)
  assert(tap('settle',4) and settled()==2)
 end
end
setup('A',true)
print('MENU_ACTION_MATERIAL_PASS')

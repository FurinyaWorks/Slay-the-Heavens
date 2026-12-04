local originals,shells,asset,binding=...
local H=dofile('tests/lua/support/game_ui_fixture.lua')
local Popup=require('abyss_battle_potion_popup')
local RunPopup=require('abyss_potion_discard_ui')
local Run=require('abyss_run')
local Material=require('abyss_potion_popup_material')

local failDestroy,failBind
local creates,destroys=0,0
local function create(index,host,name)
    assert(index==binding.templateIndex and name==asset.name)
    creates=creates+1
    local root=H.control(asset,host)
    host.children[name]=root
    if failBind then root.children.hit=nil end
    return root
end
local function destroy(root)
    root.parent.children[root.name]=nil
    if failDestroy then return false end -- Still alive despite being detached.
    H.destroyControl(root);destroys=destroys+1
    return true
end
local material=Material.new(binding,create,destroy)
local cursor={CursorDown='down',CursorUp='up',CursorDrag='drag',CursorEndDrag='end',CursorExit='exit'}
local mobile={potionX=-240,potionStep=45,potionPopupBottom=250}
local platform={cursorEvents=cursor,potionPopupMaterial=material,mobileRunHud=mobile}
local legacy={cursorEvents=cursor,mobileRunHud=mobile}
local function active(host)return assert(host:GetChild(asset.name)) end
local function tap(control,id)
    control.listeners.down({touchId=id});control.listeners.up({touchId=id})
    return control.listeners.click({touchId=id})
end
local function owner()
    return {active=true,run={phase='combat',combat={phase='player',turn=1},potions={'energy','fire'}}}
end
local used,closed=0,0
local function makeBattle(root,state,port)
    return Popup.new(root,state,port,'click',{
        item=function(slot)return {name='药水 '..slot,canUse=true,targetPolicy=slot==2 and 'enemy_one'} end,
        text=function(item)return item.name..' 说明内容' end,
        use=function(slot)used=used+slot;return true end,
        discard=function()return true end,
        changed=function()closed=closed+1 end,
    })
end
local host,oldHost=H.control(shells[1]),H.control(originals[1])
local state=owner()
local popup,oldPopup=makeBattle(host,state,platform),makeBattle(oldHost,owner(),legacy)
assert(not host.visible and #host:GetChildren()==0 and creates==0)
failBind=true
assert(not popup:open(2) and not host.visible and #host:GetChildren()==0 and creates==1 and destroys==1)
failBind=false
local originalPosition=host.SetAnchoredPosition
host.SetAnchoredPosition=function(self,x,y)
    assert(not popup:close() and not popup:open(1))
    return originalPosition(self,x,y)
end
assert(not popup:open(2) and not host.visible and #host:GetChildren()==0 and creates==2 and destroys==2)
host.SetAnchoredPosition=originalPosition
assert(popup:open(2) and oldPopup:open(2))
local body=active(host)
assert(host.visible and host.raised and host.x==oldHost.x and host.y==oldHost.y)
assert(body.sizeDeltaX==oldHost.sizeDeltaX and body.sizeDeltaY==oldHost.sizeDeltaY)
for _,name in ipairs({'title','effect','target','dismiss','hit','use','discard'})do
    local current,old=body:GetChild(name),oldHost:GetChild(name)
    assert(current.text==old.text and current.x==old.x and current.y==old.y)
    assert(current.sizeDeltaX==old.sizeDeltaX and current.sizeDeltaY==old.sizeDeltaY)
end
local use=body:GetChild('use')
use.listeners.down({touchId=12});use.listeners.up({touchId=12})
assert(not use.listeners.click({touchId=13}) and state.potionMenu.slot==2 and used==0)
failDestroy=true
assert(tap(body:GetChild('dismiss'),14) and closed==1 and not host.visible and not body.visible and body.alive)
assert(not popup:open(2) and not use.listeners.click({touchId=12}) and creates==3)

local runHost=H.control(shells[2])
local run=Run.new(H.Data,42);run.hp=10
assert(Run.obtainPotion(run,'blood_potion'))
local changes=0
local runPopup=RunPopup.new(runHost,'click',platform,function()return true end,function()changes=changes+1 end)
assert(runPopup.localPanel and not runPopup.visible and #runHost:GetChildren()==0)
assert(runPopup:open(run,1) and body.alive and not body.visible and not host.visible and creates==4)
local firstRunBody=active(runHost)
assert(firstRunBody~=body and runHost.visible and not material.acquire(host,'third'))
local bodyMeta=getmetatable(body)
setmetatable(body,{__index=function(control,key)
    if key=='alive' then error('temporary stale native wrapper') end
    return bodyMeta.__index(control,key)
end,__newindex=bodyMeta.__newindex})
material.service(.25)
setmetatable(body,bodyMeta)
assert(body.alive and not host.visible)
failDestroy=false
material.service(.25)
assert(not body.alive and firstRunBody.alive and runHost.visible)
assert(firstRunBody:GetChild('title').text~='' and tap(firstRunBody:GetChild('use'),16))
assert(run.hp>10 and changes==1 and not run.potions[1] and not runHost.visible and not firstRunBody.alive)
assert(popup:open(2) and not use.listeners.click({touchId=12}))
assert(tap(active(host):GetChild('use'),15) and used==2 and not state.potionMenu and #host:GetChildren()==0)
assert(Run.obtainPotion(run,'fire_potion') and runPopup:open(run,1))
local secondRunBody=active(runHost)
assert(tap(secondRunBody:GetChild('discard'),17) and changes==2 and not run.potions[1] and not secondRunBody.alive)
assert(creates==destroys and #runHost:GetChildren()==0)

assert(Run.startCombat(run,'raven_adept_solo') and Run.obtainPotion(run,'fire_potion'))
assert(not runPopup:open(run,1) and #runHost:GetChildren()==0)
platform.previewingRoute=function()return true end
assert(runPopup:open(run,1))
local routeBody=active(runHost)
assert(not routeBody:GetChild('use').interactable and routeBody:GetChild('discard').interactable)
assert(not tap(routeBody:GetChild('use'),18) and run.potions[1]=='fire_potion')
assert(tap(routeBody:GetChild('dismiss'),19) and changes==3 and not routeBody.alive)

assert(runPopup:open(run,1))
local engineOwned=active(runHost)
local late=engineOwned:GetChild('discard').listeners.click
runHost.GetChildren=function()error('engine already destroyed host')end
engineOwned.SetVisible=function()error('engine already destroyed body')end
material.abandon()
assert(late({touchId=20})==false and changes==3 and run.potions[1]=='fire_potion')
assert(material.releaseAll() and creates==destroys+1)
print('POTION_POPUP_LEASE_PASS')

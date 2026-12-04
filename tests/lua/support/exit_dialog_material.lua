local binding,settingsBinding,potionBinding=...
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Exit=require('abyss_exit_dialog_material')
local Settings=require('abyss_run_menu_material')
local canvas=F.control({children=F.Layout})
local root=F.Viewport.apply(canvas,1280,720)
local panel,menu=root:GetChild('exitPanel'),root:GetChild('runMenu')
local live,created,settled=0,0,0
local rejectHide,lateDestroy,failCreate,failAttached,beforeCreate,engineDead
local deferAttachment,hydrating
local pending={}
local function isExit(name)return name:match('^AbyssExitDialog_')~=nil end
local function instantiate(_,mount,name)
    if isExit(name) and failCreate then return end
    local part=F.control(assert(F.Templates[name]),mount)
    assert(not mount.children[name],'Exit state reused a living material')
    mount.children[name]=part
    if isExit(name) then
        live,created=live+1,created+1
        assert(live<=8,'a second Exit dialog leased passive art')
        if deferAttachment then
            deferAttachment=false
            local list=part.GetChildren
            hydrating={root=part,mount=mount,children=part.children,polls=0}
            local receipt=hydrating
            function part:GetChildren()
                receipt.polls=receipt.polls+1
                return list(self)
            end
            mount.children[name]=nil
            part.children={}
        end
        if failAttached and live==3 then failAttached=false;error('attached allocation failed') end
        if beforeCreate then local callback=beforeCreate;beforeCreate=nil;callback() end
    end
    return part
end
local function destroy(part)
    assert(not engineDead,'Exit teardown touched a destroyed engine tree')
    part.parent.children[part.name]=nil
    if isExit(part.name) then
        if lateDestroy then pending[part]=true;return true end
        live=live-1
    end
    F.destroyControl(part)
    return true
end
local original=panel.SetVisible
function panel:SetVisible(value)
    if rejectHide and not value then return false end
    return original(self,value)
end
local owner=Exit.new(root,binding,instantiate,destroy)
local settings=Settings.new(root,settingsBinding,instantiate,destroy)
local potions=require('abyss_potion_popup_material').new(potionBinding,instantiate,destroy)
local host=F.GameUI.new(root,F.Data,F.Presentation,'click',{
    seed=1,exitDialogMaterial=owner,runMenuMaterial=settings,potionPopupMaterial=potions,
    cursorEvents={CursorDown='down',CursorUp='up'},keyEvents={KeyboardCraftspersonKey42Down='backspace'},
    color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,imageSource='static',
    settle=function(victory)assert(victory==false);settled=settled+1;return true end,
})
owner:bindDisable(host)
root.ui=host
local cancel,confirm=panel:GetChild('cancel'),panel:GetChild('confirm')
local function hit(box)return assert(box:GetChild('hit'))end
local function touch(box,id)
    local target=hit(box)
    target.listeners.down({touchId=id});target.listeners.up({touchId=id})
    return target.click({touchId=id})
end
local function tick(dt)
    local exit=owner:update(dt)
    if exit=='refresh' then host:refresh()
    elseif exit=='failed' then host:closeExit() end
    local run=settings:update(dt)
    if run=='ready' or run=='hide' then host:refresh() end
    return exit
end
local function settingsReady()
    for _=1,10 do if menu.visible then break end;tick(1/60) end
    assert(menu.visible)
end
local function allStates()
    for _,box in ipairs({cancel,confirm})do
        for _,state in ipairs({'normal','hover','pressed','disabled'})do
            local face=hit(box):GetChild(state)
            assert(face:GetChild('label').text~='')
            assert(#face:GetChild('roundedButton'):GetChildren()==1)
        end
    end
end

assert(live==0 and created==0 and not panel.visible)
assert(host:openMenu());settingsReady()
assert(menu.keyListeners.backspace() and not menu.visible and live==0)
assert(host:openMenu());settingsReady()
assert(touch(menu:GetChild('quit'),1) and panel.visible and live==8 and not owner:blocked(true))
allStates()
assert(touch(cancel,2) and not panel.visible and live==0)
assert(host:openExit() and panel.visible and live==8)
local confirmHit=hit(confirm)
confirmHit.listeners.down({touchId=3});confirmHit.listeners.up({touchId=3})
rejectHide=true
assert(touch(cancel,4) and panel.visible and live==8 and owner:blocked(false))
rejectHide=false;lateDestroy=true
tick(.25)
assert(not panel.visible and live==8 and next(pending)~=nil)
local retained=created
assert(host:openExit() and panel.visible and not cancel.visible and not confirm.visible)
assert(panel:GetChild('blocker').visible and panel:GetChild('veil').visible)
assert(not confirmHit.click({touchId=3}) and settled==0 and created==retained)
tick(.25);assert(panel.visible and live==8 and created==retained and owner:blocked(true))
lateDestroy=false
for part in pairs(pending)do F.destroyControl(part);pending[part]=nil;live=live-1 end
assert(tick(.25)=='refresh' and panel.visible and cancel.visible and confirm.visible and live==8)
assert(not confirmHit.click({touchId=3}) and settled==0)
assert(touch(cancel,5) and live==0)

assert(host:openExit() and live==8)
lateDestroy=true
assert(touch(cancel,12) and not panel.visible and live==8)
assert(host:openExit() and panel.visible and not confirm.visible)
for _=1,15 do tick(.25);assert(panel.visible and live==8) end
assert(tick(.25)=='failed' and not panel.visible and not host.exitOpen and live==8)
lateDestroy=false
for part in pairs(pending)do F.destroyControl(part);pending[part]=nil;live=live-1 end
tick(.25);assert(live==0)

failCreate=true
assert(host:openExit() and panel.visible and not confirm.visible and owner:blocked(true))
assert(not touch(confirm,6) and settled==0)
assert(tick(1/60)=='refresh')
assert(tick(1/60)=='failed' and not panel.visible and not host.exitOpen and live==0)
failCreate=false
deferAttachment=true
local beforeHydration=created
assert(host:openExit() and panel.visible and not confirm.visible and live==1)
local receipt=assert(hydrating)
assert(receipt.polls==1 and created==beforeHydration+1)
host:refresh();assert(receipt.polls==1 and owner:blocked(true))
receipt.mount.children[receipt.root.name]=receipt.root
receipt.root.children.rim=receipt.children.rim
assert(tick(1/60)=='refresh' and receipt.polls==2 and live==1 and not confirm.visible)
host:refresh();assert(receipt.polls==2 and not touch(confirm,13) and settled==0)
receipt.root.children=receipt.children
assert(tick(1/60)=='refresh' and live==8 and created==beforeHydration+8 and confirm.visible)
assert(host.exitOpen and not confirmHit.click({touchId=13}) and settled==0)
assert(receipt.mount.children[receipt.root.name]==receipt.root and touch(cancel,14) and live==0)
failAttached=true
assert(host:openExit() and panel.visible and not confirm.visible and owner:blocked(true))
assert(tick(1/60)=='refresh' and live==8 and confirm.visible)
assert(touch(cancel,11) and live==0)
beforeCreate=function()assert(host:closeExit())end
assert(host:openExit() and not host.exitOpen and not panel.visible and live==0)

assert(F.start(host) and host.run and host:openMenu())
settingsReady()
assert(touch(menu:GetChild('mainMenu'),7) and host.sessionPaused and live==0)
local run=host.run
assert(host:requestNavigation('new') and panel.visible and live==8)
assert(host.navigationAction=='new' and confirm.localScaleX==.58)
assert(touch(cancel,8) and host.run==run and host.sessionPaused and not panel.visible and live==0)
assert(host:openExit() and panel.visible and confirm.localScaleX==1 and live==8)
assert(touch(confirm,9) and settled==1 and host.settlementRequested and live==8)
assert(not touch(confirm,10) and settled==1)
host:disable();assert(not panel.visible and live==0)
owner:abandon();engineDead=true;assert(owner:release())
print('EXIT_DIALOG_MATERIAL_PASS')

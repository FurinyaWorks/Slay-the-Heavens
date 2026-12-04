local binding=...
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Combat=require('abyss_combat')
local Choice=require('abyss_choice_ui')
local ChoiceMaterial=require('abyss_choice_material')
local Scry=require('abyss_scry')
local stage=F.control({children=F.Layout}):GetChild('stage')
local root=assert(stage:GetChild('choicePanel'))
local live,created,attempts=0,0,0
local retryDestroy,failCreate,closeOnAttach
local engineDead,readsAfterTeardown=false,0
local function monitor(control)
 local children=control.GetChildren
 control.GetChildren=function(self)
  if engineDead then readsAfterTeardown=readsAfterTeardown+1 end
  return children(self)
 end
end
local function create(_,mount,name)
 if failCreate then failCreate=false;return end
 local material=F.control(assert(F.Templates[name]),mount)
 monitor(material);monitor(mount)
 assert(next(mount.children)==nil)
 mount.children[name]=material
 created,live=created+1,live+1
 if closeOnAttach then
  local close=closeOnAttach;closeOnAttach=nil;close()
 end
 return material
end
local function destroy(material)
 attempts=attempts+1
 if retryDestroy then return false end
 material.parent.children[material.name]=nil
 F.destroyControl(material)
 live=live-1
 return true
end
local material=ChoiceMaterial.new(stage,binding,create,destroy)
local deck={};for i=1,30 do deck[i]='defend' end
local battle=Combat.new(F.Data,{deck=deck,enemies={'raven_adept'},seed=42,enableStances=true})
local run={phase='combat',combat=battle,combatGeneration=7}
local accepted=0
local view=Choice.new(root,F.Presentation,'click',{
 choiceMaterial=material,imageSource='static',cursorEvents={CursorDown='down',CursorUp='up'},
 color=function(r,g,b,a)return {r=r,g=g,b=b,a=a} end,
},function(kind,uids,token,generation,owner)
 accepted=accepted+1
 assert(generation==7 and owner==battle)
 local choose=kind=='potion' and Combat.choosePotionStance or Scry.choose
 return choose(owner,uids,token,generation)
end)
local function tap(name,id)
 local hit=root:GetChild(name):GetChild('hit')
 for _,event in ipairs({'down','up'})do hit.listeners[event]({touchId=id})end
 return hit.listeners.click({touchId=id})
end
local function frames()
 for _=1,6 do view:update(.016) end
 assert(view:presentationReady())
end
local function check(role,shown)
 for _,scope in ipairs(binding)do
  if scope.role==role then
   for _,group in ipairs(scope.groups)do
    local mount=stage
    for _,key in ipairs(group.path)do mount=assert(mount:GetChild(key)) end
    assert(mount.visible==shown and #mount:GetChildren()==(shown and 1 or 0))
    if shown then assert(mount:GetChildren()[1].name==group.parts[1].name) end
   end
  end
 end
end
view:update(.016);material:service(1)
assert(created==0 and live==0)
battle.combatGeneration=7;Combat.resolvePotionActions(battle,{{op='potionStanceChoice'}})
assert(view:refresh(run,true) and not view:presentationReady())
view:update(.016)
assert(live==4 and not tap('option2',2) and not view:select(2) and not view:confirm() and accepted==0)
frames();assert(live==12 and root:GetChild('option2').visible and not root:GetChild('cards').visible)
check('confirm',true);check('potion',true)
assert(not tap('confirm',2) and accepted==0 and battle.pendingPotionChoice)
assert(tap('option2',2) and tap('confirm',2) and battle.player.stance=='Calm' and not view.visible)
assert(accepted==1 and live==0)
check('confirm',false);check('potion',false)
assert(Scry.begin(battle,3)=='pause' and view:refresh(run,true))
failCreate=true
view:update(.016);assert(not view:presentationReady() and live==0)
frames();check('confirm',true);check('potion',false)
local caption=root:GetChild('confirm'):GetChild('hit'):GetChild('normal'):GetChild('label')
assert(caption.text=='全部保留' and live==4)
retryDestroy=true
assert(tap('confirm',3) and accepted==2 and not battle.pendingScry and not view.visible)
local rejected=attempts
assert(live==4 and rejected>0)
material:service(.1);assert(attempts==rejected)
retryDestroy=false;material:service(.15);assert(live==0 and attempts>rejected)
assert(Scry.begin(battle,2)=='pause' and view:refresh(run,true))
closeOnAttach=function()view:close()end
view:update(.016);material:service(.25)
assert(not view.visible and live==0,'a canceled mount retained native roots')
assert(view:refresh(run,true))
local before=attempts
closeOnAttach=function()
 F.destroyControl(stage);engineDead=true;view:onEngineDestroy()
end
view:update(.016);material:service(1)
assert(engineDead and material:release() and attempts==before and readsAfterTeardown==0,
 'a reentrant engine teardown accessed a retired control')
print('CHOICE_ACTION_MATERIAL_PASS')

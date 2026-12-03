-- Each drawable actor owns its source-art surface independently.
local CardDisplay=require('abyss_card_display')
local ByrdTrial=require('abyss_byrd_ground_trial')
local M={}
local bindings=setmetatable({},{__mode='k'})
-- Keep aim and feedback for fallback art even without a paintable native binding.
local owners=setmetatable({},{__mode='k'})
local OPACITY_STEP,OPACITY_TAIL=0.1,0.02
local function optionalChild(box,name)
 local ok,control=pcall(box.GetChild,box,name)
 return ok and control or nil
end
local function sameTint(state,r,g,b,opacity,exact)
 local prev=state.tintOpacity
 if prev==nil or state.tintR~=r or state.tintG~=g or state.tintB~=b then return false end
 if prev==opacity then return true end
 if exact or opacity<=0 or opacity>=1 then return false end
 if opacity<OPACITY_TAIL and prev>=OPACITY_TAIL then return false end
 return math.abs(opacity-prev)<OPACITY_STEP
end
local function resolveShapes(state)
 if state.shapes and state.shapesAsset==state.asset then return state.shapes end
 local pool=state.samples or state.root:GetChild('monsterSamples')
 local shapes,group={},nil
 for index=1,#state.asset.slots do
  if (index-1)%60==0 then group=pool:GetChild(string.format('group%03d',math.floor((index-1)/60))) end
  shapes[index]=group:GetChild(string.format('shape%04d',index-1))
 end
 state.shapes,state.shapesAsset=shapes,state.asset
 return shapes
end
local function clearTintCache(state)
 state.tintR,state.tintG,state.tintB,state.tintOpacity=nil,nil,nil,nil
 state.shapes,state.shapesAsset=nil,nil
end
local function tint(state,colour,alpha,exact)
 local r,g,b=colour.r,colour.g,colour.b
 local opacity=(colour.a or 255)/255*alpha
 if sameTint(state,r,g,b,opacity,exact) then return end
 local ok,err=pcall(function()
  local shapes,color,slots=resolveShapes(state),state.platform.color,state.asset.slots
  for index=1,#slots do
   local c=slots[index].colour
   shapes[index].imageColor=color(math.floor(c[1]*r/255),math.floor(c[2]*g/255),
    math.floor(c[3]*b/255),math.floor(c[4]*opacity))
  end
 end)
 if not ok then clearTintCache(state);error(err,0) end
 state.tintR,state.tintG,state.tintB,state.tintOpacity=r,g,b,opacity
end
function M.aimOpacity(box)
 local state=owners[box]
 return state and state.aimOpacity or 1
end
local function sameGroundedPose(state,pose,x,y,sx,sy,alpha)
 return state.asset.grounded and pose.x==x and pose.y==y and pose.sx==sx and pose.sy==sy and pose.alpha==alpha
end
function M.pose(box,x,y,sx,sy,colour,alpha)
 local state=owners[box]
 if not state then return end
 local ready=bindings[box]~=nil
 local pose=state.poseState or {}
 local stable=ready and sameGroundedPose(state,pose,x,y,sx,sy,alpha)
 pose.x,pose.y,pose.sx,pose.sy,pose.tone,pose.alpha=x,y,sx,sy,colour,alpha
 state.poseState=pose
 if not ready then return end
 if not stable then
  state.root:SetAnchoredPosition(state.x+x-state.origin[1],state.y+y-state.origin[2])
  state.root:SetLocalScale(sx,sy,1)
  state.root:SetVisible(alpha>0)
 end
 if alpha<=0 then return end
 tint(state,colour,alpha*state.aimOpacity,alpha>=1)
end
local function useFallback(state,box,base)
 local pose=state.poseState
 if not pose then return false end
 local tone=pose.tone
 local alpha=math.floor((tone.a or 255)*(pose.alpha*state.aimOpacity))
 if tone.r~=base.r or tone.g~=base.g or tone.b~=base.b or alpha~=(base.a or 255) then
  box:GetChild('portrait').imageColor=state.platform.color(tone.r,tone.g,tone.b,alpha)
 end
 return false
end
local function replayPose(state,box,colour)
 local pose=state.poseState
 if not bindings[box] then state.poseState=nil end
 bindings[box]=state
 if pose then M.pose(box,pose.x,pose.y,pose.sx,pose.sy,pose.tone,pose.alpha)
 else M.pose(box,0,0,1,1,{r=colour.r,g=colour.g,b=colour.b},1)end
end
local function actorForm(actor,data)
 if not actor then return nil end
 local id=actor.definitionId
 if id=='guardian' then return actor.aiPhase=='defense' and 'defense' or 'offense' end
 if id=='awakened_one' then
  if actor.halfDead then return 'half_dead' end
  return actor.awakenedForm==2 and 'form2' or 'form1'
 end
 if id=='darkling' then return actor.halfDead and 'half_dead' or 'alive' end
 if id=='byrd' then return ByrdTrial.isGrounded(actor,data) and 'grounded' or 'airborne' end
 if id=='lagavulin' then return actor.asleep and 'asleep' or 'awake' end
 return nil
end
local function assetFor(data,actor)
 local definitionId=actor.definitionId
 local form=actorForm(actor,data)
 local identity=data.bindings and ((form and data.bindings[definitionId..'_'..form]) or data.bindings[definitionId])
 local legacy=data.asset
 local asset=data.assets and data.assets[identity] or (legacy and definitionId==legacy.enemyId and legacy)
 if asset and ByrdTrial.isGrounded(actor,data)then return ByrdTrial.art(asset)end
 return asset
end
local function retainByrdSamplePool(view,asset)
 if not asset or asset.enemyId~='byrd' or view.data.status~='refined-release'then return end
 -- Native child lookups can return fresh proxies. Keep one stable sample
 -- owner for each Byrd variant until retirement or replacement.
 view.samples=assert(optionalChild(view.root,'monsterSamples'),'missing Byrd art pool')
end
local function newPool(stage,platform,data,poolIndex,actorBox)
 local overlay=not actorBox and optionalChild(stage,'topBar')
 local view={root=actorBox and optionalChild(actorBox,'monsterArt') or overlay and optionalChild(overlay,poolIndex and poolIndex>1 and 'monsterArt'..poolIndex or 'monsterArt'),platform=platform,data=data,origin=actorBox and {0,0} or data.hostOrigin or {0,0}}
 view.host={GetChild=function(_,name)
  if name=='artSamples' and view.samples then return view.samples end
  return view.root and view.root:GetChild(name=='artSamples' and 'monsterSamples' or name)
 end}
 function view:onEngineDestroy()
  self.engineDestroyed=true
  local owner=actorBox or self.box
  if owner then bindings[owner]=nil;owners[owner]=nil end
  self.box,self.asset,self.actorId,self.actorForm,self.selectedAsset,self.poseState=nil,nil,nil,nil,nil,nil
  self.aimOpacity=nil
  clearTintCache(self)
  self.root,self.samples,self.sampleScale=nil,nil,nil
 end
 function view:clear()
  if self.engineDestroyed then return end
  local owner=actorBox or self.box
  if owner then bindings[owner]=nil;owners[owner]=nil end
  self.poseState,self.aimOpacity=nil,nil
  clearTintCache(self)
  if not self.root then return end
  if self.box then
   self.box:GetChild('portrait'):SetVisible(true)
  end
  CardDisplay.clearNativeArt(self.host)
  self.root:SetVisible(false)
  self.box,self.asset,self.actorId,self.actorForm,self.selectedAsset=nil,nil,nil,nil,nil
  self.samples,self.sampleScale=nil,nil
 end
 function view:select(rows)
  assert(not self.engineDestroyed,'monster art engine destroyed')
  local wanted,wantedId,wantedAsset,wantedForm
  if self.root and self.data.enabled and self.platform.nativeMonsterArtEnabled~=false then
   for slot,entry in ipairs(rows)do
    local asset=assetFor(self.data,entry.actor)
    if asset and (not poolIndex or slot==poolIndex)then wanted,wantedId,wantedAsset,wantedForm=actorBox or stage:GetChild('enemy'..slot),entry.id,asset,actorForm(entry.actor,self.data);break end
   end
  end
  if wanted~=self.box or wantedId~=self.actorId or wantedAsset~=self.selectedAsset or wantedForm~=self.actorForm then
   self:clear()
   self.box,self.actorId,self.actorForm=wanted,wantedId,wantedForm
   retainByrdSamplePool(self,wantedAsset)
  end
  self.selectedAsset=wantedAsset
  local owner=actorBox or wanted
  if owner then owners[owner]=self end
 end
 function view:write(box,x,y,portrait,colour)
  assert(not self.engineDestroyed,'monster art engine destroyed')
  if box~=(actorBox or self.box) then return false end
  self.aimOpacity=(colour.a or 255)/255
  if box~=self.box then return useFallback(self,box,colour) end
  self.asset=self.selectedAsset or self.data.asset
  local fallback=box:GetChild('portrait')
  local ok=CardDisplay.writeNativeArt(self.host,{id=self.asset.cardId or self.asset.enemyId},self.asset,self.platform,fallback)
  if not ok then bindings[box]=nil;clearTintCache(self);self.root:SetVisible(false);return useFallback(self,box,colour) end
  self.x,self.y=actorBox and 0 or x,actorBox and 0 or y
  local pool=self.samples or self.root:GetChild('monsterSamples')
  local scale=portrait/math.max(self.data.canvas[1],self.data.canvas[2])
  if (not self.samples or self.sampleScale~=scale) and pool:SetLocalScale(scale,scale,1)~=false then self.sampleScale=scale end
  replayPose(self,box,colour)
  return true
 end
 return view
end
function M.new(stage,platform,data,surfaces)
 data=data or (platform.nativeMonsterArtEnabled==false and {} or require('abyss_monster_art_data'))
 if not surfaces then return newPool(stage,platform,data)end -- Explicit legacy unit fixture only.
 local view={pools={}}
 function view:release(box,engineDestroyed)local pool=self.pools[box];if pool then
  if engineDestroyed then pool:onEngineDestroy()else pool:clear()end;self.pools[box]=nil
 end end
 function view:onEngineDestroy()
  self.engineDestroyed=true
  for box in pairs(self.pools)do self:release(box,true)end
 end
 function view:clear()for box in pairs(self.pools)do self:release(box)end end
 function view:select(rows)
  assert(not self.engineDestroyed,'monster art engine destroyed')
  local wanted={}
  for _,entry in ipairs(rows)do
   local box=assert(surfaces:find(entry.id),'missing monster instance surface')
   wanted[box]=true
   local pool=self.pools[box]
   if not pool then pool=newPool(stage,platform,data,nil,box);self.pools[box]=pool end
   pool:select({entry})
  end
  for box,pool in pairs(self.pools)do if not wanted[box]then pool:clear();self.pools[box]=nil end end
 end
 function view:write(box,x,y,portrait,colour)
  assert(not self.engineDestroyed,'monster art engine destroyed')
  local pool=self.pools[box]
  return pool and pool:write(box,x,y,portrait,colour) or false
 end
 return view
end
function M.forgetBox(box)
 local state=owners[box];bindings[box]=nil;owners[box]=nil
 if state then state:onEngineDestroy()end
end
function M.clearBox(box)
 local state=owners[box]
 if state then state:clear()end
end
return M

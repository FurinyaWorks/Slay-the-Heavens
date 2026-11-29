-- Each drawable actor owns its source-art surface independently.
local CardDisplay=require('abyss_card_display')
local M={}
-- The actor owns aim and feedback even when only its fallback is drawable.
local owners=setmetatable({},{__mode='k'})
local function optionalChild(box,name)
 local ok,control=pcall(box.GetChild,box,name)
 return ok and control or nil
end
local function tint(state,colour,alpha)
 local opacity=(colour.a or 255)/255*alpha
 local key=table.concat({colour.r,colour.g,colour.b,opacity},':')
 if key==state.tone then return end
 state.tone=key
 local pool=state.samples
 for index,slot in ipairs(state.asset.slots)do
  local group=pool:GetChild(string.format('group%03d',math.floor((index-1)/60)))
  local control=group:GetChild(string.format('shape%04d',index-1))
  local c=slot.colour
  control.imageColor=state.platform.color(math.floor(c[1]*colour.r/255),math.floor(c[2]*colour.g/255),
   math.floor(c[3]*colour.b/255),math.floor(c[4]*opacity))
 end
end
function M.aimOpacity(box)
 local state=owners[box]
 return state and state.aimOpacity or 1
end
function M.pose(box,x,y,sx,sy,colour,alpha)
 local state=owners[box]
 if not state then return end
 local pose=state.poseState or {}
 pose.x,pose.y,pose.sx,pose.sy,pose.tone,pose.alpha=x,y,sx,sy,colour,alpha
 state.poseState=pose
 if not state.ready then return end
 state.root:SetAnchoredPosition(state.x+x-state.origin[1],state.y+y-state.origin[2])
 state.root:SetLocalScale(sx,sy,1)
 state.root:SetVisible(alpha>0)
 tint(state,colour,alpha*state.aimOpacity)
end
local function useFallback(state,box,base)
 local pose=state.poseState
 if not pose then return false end
 local tone=pose.tone
 local alpha=math.floor((tone.a or 255)*(pose.alpha*state.aimOpacity))
 -- The slot already applied its base aim tint. Replay only an active feedback change.
 if tone.r~=base.r or tone.g~=base.g or tone.b~=base.b or alpha~=(base.a or 255) then
  box:GetChild('portrait').imageColor=state.platform.color(tone.r,tone.g,tone.b,alpha)
 end
 return false
end
local function assetFor(data,definitionId)
 local identity=data.bindings and data.bindings[definitionId]
 local legacy=data.asset
 return data.assets and data.assets[identity] or (legacy and definitionId==legacy.enemyId and legacy)
end
local function newPool(stage,platform,data,poolIndex,actorBox)
 local overlay=not actorBox and optionalChild(stage,'topBar')
 local view={root=actorBox and optionalChild(actorBox,'monsterArt') or overlay and optionalChild(overlay,poolIndex and poolIndex>1 and 'monsterArt'..poolIndex or 'monsterArt'),platform=platform,data=data,origin=actorBox and {0,0} or data.hostOrigin or {0,0}}
 view.samples=view.root and optionalChild(view.root,'monsterSamples')
 view.host={GetChild=function(_,name)
  if name=='artSamples' then return view.samples end
  return view.root and view.root:GetChild(name)
 end}
 function view:onEngineDestroy()
  self.engineDestroyed=true
  local owner=actorBox or self.box
  if owner then owners[owner]=nil end
  self.box,self.asset,self.tone,self.actorId,self.selectedAsset=nil,nil,nil,nil,nil
  self.ready,self.poseState,self.aimOpacity=nil,nil,nil
  self.root,self.samples,self.sampleScale=nil,nil,nil
 end
 function view:clear()
  if self.engineDestroyed then return end
  local owner=actorBox or self.box
  if owner then owners[owner]=nil end
  self.ready,self.poseState,self.aimOpacity=nil,nil,nil
  if not self.root then return end
  if self.box then
   self.box:GetChild('portrait'):SetVisible(true)
  end
  CardDisplay.clearNativeArt(self.host)
  self.root:SetVisible(false)
  self.box,self.asset,self.tone,self.actorId,self.selectedAsset=nil,nil,nil,nil,nil
 end
 function view:select(rows)
  assert(not self.engineDestroyed,'monster art engine destroyed')
  local wanted,wantedId,wantedAsset
  if self.root and self.data.enabled and self.platform.nativeMonsterArtEnabled~=false then
   for slot,entry in ipairs(rows)do
    local asset=assetFor(self.data,entry.actor.definitionId)
    if asset and (not poolIndex or slot==poolIndex)then wanted,wantedId,wantedAsset=actorBox or stage:GetChild('enemy'..slot),entry.id,asset;break end
   end
  end
  if wanted~=self.box or wantedId~=self.actorId or wantedAsset~=self.selectedAsset then self:clear();self.box,self.actorId=wanted,wantedId end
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
  local ok=CardDisplay.writeNativeArt(self.host,{id=self.asset.enemyId},self.asset,self.platform,fallback)
  if not ok then self.ready=false;self.root:SetVisible(false);return useFallback(self,box,colour) end
  self.x,self.y=actorBox and 0 or x,actorBox and 0 or y
  local scale=portrait/math.max(self.data.canvas[1],self.data.canvas[2])
  if self.sampleScale~=scale then
   if self.samples:SetLocalScale(scale,scale,1)~=false then self.sampleScale=scale end
  end
  self.ready=true
  local pose=self.poseState
  if pose then M.pose(box,pose.x,pose.y,pose.sx,pose.sy,pose.tone,pose.alpha)
  else M.pose(box,0,0,1,1,{r=colour.r,g=colour.g,b=colour.b},1)end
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
 local state=owners[box]
 if state then state:onEngineDestroy()end
end
function M.clearBox(box)
 local state=owners[box]
 if state then state:clear()end
end
return M

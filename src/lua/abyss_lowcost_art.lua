-- Small authored illustrations on existing icon/Actor owners; no gameplay state.
local Theme=require('abyss_theme')
local M={}
local painted=setmetatable({},{__mode='k'})
local suppressedAtlas=setmetatable({},{__mode='k'})
local OPACITY_STEP,OPACITY_TAIL=0.1,0.02
local function sameTint(state,r,g,b,opacity,exact)
 local prev=state.tintOpacity
 if prev==nil or state.tintR~=r or state.tintG~=g or state.tintB~=b then return false end
 if prev==opacity then return true end
 if exact or opacity<=0 or opacity>=1 then return false end
 if opacity<OPACITY_TAIL and prev>=OPACITY_TAIL then return false end
 return math.abs(opacity-prev)<OPACITY_STEP
end
local function poolFor(icon)
 if not icon or icon.alive==false then return nil end
 if type(icon.name)~='string' then return nil end
 local parent=icon and icon.parent
 if not parent or parent.alive==false then return nil end
 local ok,pool=pcall(parent.GetChild,parent,icon.name..'Art')
 if not ok or not pool or pool.alive==false then return nil end
 return pool
end
local function visible(control,value)return control:SetVisible(value)~=false end
local function current(pool,icon,state)
 return painted[pool]==state and pool.alive~=false and icon.alive~=false
  and icon.parent==state.parent and pool.parent==state.parent
  and (not state.surface or state.surface.alive~=false and state.surface.parent==pool)
end
local function paintAtlas(icon,pool,hide)
 local parent=icon.parent
 suppressedAtlas[icon]=hide or nil
 visible(icon,not hide)
 -- A native setter may paint the next relic and complete this older write last.
 local nextOwner=pool and painted[pool]
 local nextHides=suppressedAtlas[icon] or (nextOwner and nextOwner.hideAtlas)
 if (hide==true)==(nextHides==true) or icon.alive==false or icon.parent~=parent then return end
 if nextHides or not nextOwner or not nextOwner.ready then visible(icon,not nextHides)end
end
local function fallback(pool,icon,state,restore)
 visible(pool,false)
 local active=painted[pool]
 if not active or not current(pool,icon,active)then return end
 if active~=state then
  -- The outer visibility write may have hidden a newly painted event.
  if not active.asset then return end
  active.ready=false;active.shapes=nil
 elseif restore==false then return end
 paintAtlas(icon,pool,active.hideAtlas)
end
local function check(pool,icon,state)
 if current(pool,icon,state)then return end
 local newer=painted[pool]
 if newer and current(pool,icon,newer)then
  newer.ready=false;newer.shapes=nil;fallback(pool,icon,newer)
 end
 error('artwork ownership changed')
end
local function colour(pool,icon,state,control,r,g,b,a)
 local value=state.color(r,g,b,a);check(pool,icon,state)
 control.imageColor=value;check(pool,icon,state)
end
local function matches(state,asset,size,platform,surface)
 return state.asset==asset and state.size==size and state.source==platform.imageSource
  and state.color==platform.color and state.fillRight==platform.imageFillRight and state.surface==surface
end
local function hideOwnedAtlas(pool,icon,state)
 if icon.visible==false then return end
 local accepted=visible(icon,false);check(pool,icon,state);assert(accepted)
end
local function presentCachedArt(pool,icon,old)
  local ok=pcall(function()
   hideOwnedAtlas(pool,icon,old)
   -- A cached paint preserves a hidden pose until a positive pose arrives.
   if not old.poseHidden then
    local accepted=visible(pool,true);check(pool,icon,old);assert(accepted)
   end
  end)
  if ok and current(pool,icon,old)then return true end
  if not ok and current(pool,icon,old)then old.ready=false;old.shapes=nil;fallback(pool,icon,old)end
  return false
end
local function drawEventShape(call, control, shape, fillRight)
 call(control,'SetPivot',shape.pivot[1],shape.pivot[2])
 call(control,'SetLocalScale',shape.scale[1],shape.scale[2],1)
 call(control,'SetLocalRotation',shape.rotation[1],shape.rotation[2],shape.rotation[3])
 if shape.halfMask then
  assert(fillRight~=nil,'horizontal mask direction unavailable')
  call(control,'SetFillHorizontal',fillRight,.5)
 else
  call(control,'SetFillUnused')
 end
end
local function draw(pool,icon,token,registry,asset,size,platform)
 local function call(control,method,...)
  check(pool,icon,token)
  local accepted=control[method](control,...);check(pool,icon,token)
  assert(accepted~=false,'artwork setter rejected')
 end
 return pcall(function()
  -- The imported sibling already shares the icon's authored anchor position.
  -- Native handles need not expose initial x/y getters before their first write.
  call(pool,'SetVisible',false)
  call(pool,'SetLocalScale',size/registry.canvas,size/registry.canvas,1)
  local shapes={}
  for i=1,registry.capacity do
   local control=(token.surface or pool):GetChild('shape'..(i-1));local shape=asset.shapes[i]
   if shape then
    shapes[i]=control
    call(control,'SetImage',platform.imageSource,shape.image)
    if shape.pivot then
     control.enableMask=shape.halfMask;check(pool,icon,token)
     drawEventShape(call,control,shape,token.fillRight)
    end
    call(control,'SetAnchoredPosition',shape.x,shape.y);call(control,'SetSizeDelta',shape.w,shape.h)
    if not shape.pivot then call(control,'SetLocalRotation',0,0,shape.rotation or 0) end
    local c=shape.colour;colour(pool,icon,token,control,c.r,c.g,c.b,c.a or 255)
   end
   call(control,'SetVisible',shape~=nil)
  end
  token.shapes=shapes
  call(pool,'SetVisible',true);call(icon,'SetVisible',false)
 end)
end
local function finish(pool,icon,token,ok)
 if not ok and current(pool,icon,token)then token.failed=true;token.shapes=nil;fallback(pool,icon,token)end
 if ok and current(pool,icon,token)then token.ready=true;return true end
 return false
end
local function hidePool(pool,icon,restore,hideAtlas)
 local token={parent=icon.parent,hideAtlas=hideAtlas}
 painted[pool]=token
 fallback(pool,icon,token,restore)
 if current(pool,icon,token)then painted[pool]=nil end
end
local function hideRelicAtlas(kind,id)
 -- The official atlas entry for Blue Candle is the generic treasure box.
 return kind=='relic' and id=='blue_candle' and Theme.presentationProfile=='official-assets-first'
end
local function paintWithoutPool(icon,hideAtlas)
 if icon and icon.alive~=false and (hideAtlas or suppressedAtlas[icon])then paintAtlas(icon,nil,hideAtlas)end
 return false
end
local function eventSurface(pool,kind)
 if kind~='event' then return end
 local ok,surface=pcall(pool.GetChild,pool,'AbyssNodeEventArtContent')
 if ok then return surface end
end
local function repaintCachedArt(pool,icon,old)
 if old.failed then
  if old.hideAtlas and icon.visible~=false and current(pool,icon,old)then fallback(pool,icon,old)end
  return false
 end
 if old.ready then return presentCachedArt(pool,icon,old)end
end
function M.ownsPortrait(icon)
 local pool=poolFor(icon);local state=pool and painted[pool]
 return state~=nil and state.ready==true and current(pool,icon,state)
end
function M.paint(icon,kind,id,size,platform)
 local hideAtlas=hideRelicAtlas(kind,id)
 local pool=poolFor(icon)
 if not pool then return paintWithoutPool(icon,hideAtlas)end
 if not hideAtlas then suppressedAtlas[icon]=nil end
 local registry=Theme.lowCostArt and Theme.lowCostArt[kind]
 local asset=registry and registry.assets[id]
 if not asset or not platform.imageSource or not platform.color then
  hidePool(pool,icon,nil,hideAtlas)
  return false
 end
 local old=painted[pool]
 local surface=eventSurface(pool,kind)
 if old and matches(old,asset,size,platform,surface)then
  local reused=repaintCachedArt(pool,icon,old)
  if reused~=nil then return reused end
 end
 local token={asset=asset,size=size,source=platform.imageSource,color=platform.color,fillRight=platform.imageFillRight,hideAtlas=hideAtlas,
  parent=icon.parent,pose=old and old.pose,dim=old and old.dim,surface=surface}
 painted[pool]=token
 return finish(pool,icon,token,draw(pool,icon,token,registry,asset,size,platform))
end
function M.hide(icon,restore)
 local pool=poolFor(icon)
 if not pool then
  if restore~=false then paintWithoutPool(icon,false)end
  return
 end
 hidePool(pool,icon,restore)
end
-- Relic consumed/charged presentation must colour the actual native shapes,
-- not only the atlas fallback hidden behind them. Reuses the painted pool.
function M.tint(icon,ink)
 local pool=poolFor(icon);local state=pool and painted[pool]
 if not state or not state.ready or state.tint==ink then return end
 local ok=pcall(function()
  local shapes=state.shapes
  for i,shape in ipairs(state.asset.shapes)do
   local c=shape.colour
   colour(pool,icon,state,shapes and shapes[i] or pool:GetChild('shape'..(i-1)),math.floor(c.r*ink/255),
    math.floor(c.g*ink/255),math.floor(c.b*ink/255),c.a or 255)
  end
  state.tint,state.tintOpacity=ink,nil
 end)
 if not ok and current(pool,icon,state)then state.ready=false;state.shapes=nil;fallback(pool,icon,state)end
end
function M.scale(icon,scale)
 local pool=poolFor(icon);local state=pool and painted[pool]
 if state then pool:SetLocalScale(state.size/100*scale,state.size/100*scale,1)end
end
local function applyPoseVisibility(pool,icon,state,hidden)
 if (state.poseHidden==true)==hidden then return end
 local accepted=visible(pool,not hidden);check(pool,icon,state);assert(accepted)
 state.poseHidden=hidden
end
local function applyPoseTint(pool,icon,state,tone,rawOpacity,opacity,exact)
 local r,g,b=tone.r,tone.g,tone.b
 if sameTint(state,r,g,b,opacity,exact) then return end
 local shapes=state.shapes
 for i,shape in ipairs(state.asset.shapes)do
  local c=shape.colour
  colour(pool,icon,state,shapes and shapes[i] or pool:GetChild('shape'..(i-1)),
   math.floor(c.r*r/255),math.floor(c.g*g/255),math.floor(c.b*b/255),
   math.floor((c.a or 255)*(tone.a or 255)/255*rawOpacity))
 end
 state.tintR,state.tintG,state.tintB,state.tintOpacity=r,g,b,opacity
end
function M.pose(box,x,y,sx,sy,tone,alpha)
 local icon=box:GetChild('portrait');local pool=poolFor(icon);local state=pool and painted[pool]
 if not state or not state.ready then return end
 local rawOpacity=(state.dim or 1)*alpha
 local opacity=(tone.a or 255)/255*rawOpacity
 local ok=pcall(function()
  local accepted=pool:SetAnchoredPosition(x,y);check(pool,icon,state);assert(accepted~=false)
  accepted=pool:SetLocalScale(state.size/100*sx,state.size/100*sy,1);check(pool,icon,state);assert(accepted~=false)
  state.pose={x=x,y=y,sx=sx,sy=sy,tone=tone,alpha=alpha}
  hideOwnedAtlas(pool,icon,state)
  if alpha<=0 then
   applyPoseVisibility(pool,icon,state,true)
   return
  end
  applyPoseTint(pool,icon,state,tone,rawOpacity,opacity,state.poseHidden or alpha>=1)
  applyPoseVisibility(pool,icon,state,false)
 end)
 if not ok and current(pool,icon,state)then state.ready=false;state.shapes=nil;visible(pool,false);visible(icon,true)end
end
function M.dim(icon,alpha)
 local pool=poolFor(icon);local state=pool and painted[pool]
 if state then state.dim=alpha end
end
function M.refresh(box,tone)
 local icon=box:GetChild('portrait');local pool=poolFor(icon);local state=pool and painted[pool]
 if not state or not state.ready then return end
 local pose=state.pose
 if pose then M.pose(box,pose.x,pose.y,pose.sx,pose.sy,pose.tone,pose.alpha)
 else M.pose(box,icon.x or 0,icon.y or 0,icon.localScaleX or 1,icon.localScaleY or 1,tone,1)end
end
return M

-- Native image/text replacement for AbstractCreature.renderPowerIcons' ordered row.
-- Source list membership/order stays in Actors; this module only owns native outputs.
local Combat=require('abyss_combat')
local Actors=require('abyss_actor')
local Theme=require('abyss_theme')
local Surfaces=require('abyss_monster_power_surfaces')
local EnemyView=require('abyss_battle_enemy_view')
local number=require('abyss_numbers').integer
local M={}
local retiredPublication={}
local function countColour(entry,amount)
 return entry.overflow and Theme.color.text or amount<0 and {r=255,g=0,b=0,a=255}or entry.isTurnBased and {r=255,g=255,b=255,a=255}or {r=0,g=255,b=0,a=255}
end
function M.new(platform,picture,tint,ink,onCreate,onRetire)
 local self={pools={},missingIcons={}}
 local function valid(rows)
  assert(not self.engineDestroyed,'monster power publication cancelled')
  local pool,row,box=rows.pool,rows.row,rows.box
  local control,_,selected=pool:find(row.id)
  if self.pools[rows.actorBox]~=pool or control~=box or selected~=row or box.alive==false then
   error(retiredPublication,0)
  end
 end
 local function native(rows,control,name,...)
  valid(rows)
  local value=control[name](control,...)
  valid(rows)
  return value
 end
 local function paintIcon(rows,icon,entry,size)
  native(rows,icon,'SetVisible',not entry.overflow)
  native(rows,icon,'SetAnchoredPosition',0,0);native(rows,icon,'SetSizeDelta',size,size)
  if entry.overflow then return end
  local image=(Theme.icon.status[entry.id] or Theme.icon.status[entry.id:match('^colorless_bomb_') and 'colorless_bomb' or entry.icon])
  if (not image or Theme.icon.statusReplacementNotes and Theme.icon.statusReplacementNotes[entry.id])and not self.missingIcons[entry.id]then
   self.missingIcons[entry.id]=true;print('ABYSS_POWER_ICON_MISSING '..entry.id..' using labelled unknown placeholder')
  end
  valid(rows);picture(icon,image or Theme.icon.intent.unknown);valid(rows)
  tint(icon,{r=255,g=255,b=255,a=255});valid(rows)
 end
 local function paint(rows,entry,index,layout,visible)
  local box=rows.box
  local x=layout.firstX+(index-1)%layout.columns*layout.pitch
  local y=layout.firstY-math.floor((index-1)/layout.columns)*layout.rowPitch
  -- Native icons have no transparent atlas padding: keep their full rectangle below HP.
  native(rows,box,'SetAnchoredPosition',x,y)
  for _,name in ipairs({'edge','body','badge'})do native(rows,native(rows,box,'GetChild',name),'SetVisible',false)end
  paintIcon(rows,native(rows,box,'GetChild','icon'),entry,layout.icon)
  local amount=entry.sourceAmount or entry.amount
  local count=native(rows,box,'GetChild','count')
  local shown=amount>0 or amount<0 and entry.canGoNegative==true
  native(rows,count,'SetVisible',shown)
  valid(rows);count.text=entry.overflow and '+'..number(amount)or shown and number(amount)or '';valid(rows)
  local width=math.max(Theme.layout.nativeText.lineHeight,utf8.len(count.text)*Theme.font.small)
  native(rows,count,'SetSizeDelta',width,Theme.layout.nativeText.lineHeight)
  native(rows,count,'SetAnchoredPosition',layout.countX-width/2,layout.countY)
  ink(count,countColour(entry,amount));valid(rows)
  local hit=native(rows,box,'GetChild','hit');native(rows,hit,'SetVisible',true);native(rows,hit,'SetAnchoredPosition',0,0);native(rows,hit,'SetSizeDelta',layout.pitch,layout.hitHeight)
  native(rows,box,'SetVisible',visible)
 end
 local function publish(rows,capacity,overflow,layout)
  for index,row in ipairs(rows)do
   row.hidden=overflow and not row.status.overflow and index>=capacity
   local slot=row.status.overflow and capacity or index
   rows.row,rows.box=row,assert(rows.pool:find(row.id))
   paint(rows,row.status,slot,layout,not row.hidden)
  end
 end
 function self.release(_,actorBox,engineDestroyed)
  local pool=self.pools[actorBox]
  if pool then
   if engineDestroyed then pool:onEngineDestroy()else pool:clear()end;self.pools[actorBox]=nil
  end
 end
 function self.onEngineDestroy(_)
  self.engineDestroyed=true
  local pools=self.pools;self.pools={}
  local failure
  for _,pool in pairs(pools)do local ok,why=pcall(pool.onEngineDestroy,pool);if not ok then failure=why end end
  assert(not failure,failure)
 end
 function self.render(_,actorBox,actorSlot,actor,g)
  assert(not self.engineDestroyed,'monster power view engine destroyed')
  if not actor.escaped and not Actors.isPresent(actor) then return self:release(actorBox) end
  local pool=self.pools[actorBox]
  if not pool then
   pool=Surfaces.new(actorBox:GetChild('statusRow'),platform,function(slot,box)onCreate(actorSlot,slot,box,self.pools[actorBox])end,onRetire)
   self.pools[actorBox]=pool
  end
  local rows={actorBox=actorBox,pool=pool}
  for _,entry in ipairs(Combat.statusView(actor))do rows[#rows+1]={id=entry.id,status=entry}end
  local layout=EnemyView.powerLayout(g,platform.touchScreen and platform.touchScreen())
  local capacity=layout.columns*layout.rows
  local overflow=#rows>capacity
  if overflow then rows[#rows+1]={id='@more',status={overflow=true,amount=#rows-capacity+1,offset=capacity}}end
  pool:select(rows,actor.id)
  -- A synchronous native callback can publish a newer status row for this box.
  local ok,why=pcall(publish,rows,capacity,overflow,layout)
  if not ok and not rawequal(why, retiredPublication) then error(why,0)end
 end
 return self
end
return M

local monsterControl=dofile('tests/lua/support/monster_control_fixture.lua')
local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
local T=require('abyss_theme')
local function near(a,b,eps)assert(math.abs(a-b)<(eps or 0.0001),tostring(a)..' ~= '..tostring(b))end
assert(T.presentationProfile~='official-assets-first','compatibility profile required')
for _,touch in ipairs({false,true})do
 local h,u,p,e=H.setup({'strike'},nil,{touchScreen=function()return touch end})
 local enemy=monsterControl(p,'enemy1');local ex,ey=enemy.x+10,enemy.y+8
 e('card1','down',7);e('card1','drag',7,ex,ey)
 local layer=p:GetChild('dragLayer');local r=layer:GetChild('reticle')
 local n=T.layout.cardDrag.aimDots
 assert(u.gesture.drawnTarget==1,'lock must resolve the live enemy')
 assert(layer.visible and r.visible and r.kind=='image')
 local last=layer:GetChild('aim'..n)
 near(last.x,r.x);near(last.y,r.y-r.sizeDeltaY/2)
 for i=1,n do
  local part=layer:GetChild('aim'..i)
  assert(part.visible and part.sizeDeltaX>0 and part.sizeDeltaY>0,'visible aim controls need nonzero bounds')
 end
 local g=require('abyss_battle_enemy_view').geometry(h.run.combat.enemies[1])
 near(r.x,g.hitX);near(r.y,g.hitY)
 e('dragLayer','drag',7,-285,0)
 assert(u.gesture.drawnTarget==nil and r.visible,'blank ground clears target lock and keeps free aim')
 near(r.x,-285);near(r.y,0);near(r.sizeDeltaX,T.layout.cardDrag.aimDot[2]*2)
 assert(r.imageColor.r==T.color.textDim.r and r.imageColor.g==T.color.textDim.g)
 e('dragLayer','drag',7,0,T.layout.hand.y)
 assert(not layer.visible and h.run.combat.energy==3,'cancel remains unspent and hides the whole aim layer')
end
local h,u,p,e=H.setup({'strike'})
e('card1','down',7);e('card1','drag',7,0,0);e('dragLayer','drag',7,0,300)
local layer=p:GetChild('dragLayer');local dot=layer:GetChild('aim'..T.layout.cardDrag.aimDots)
near(dot.x,0);near(dot.y,300)
print('AIM_VISUAL_PARITY_PASS 3')

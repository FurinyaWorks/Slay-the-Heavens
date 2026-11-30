local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
local Display=require('abyss_card_display')
local host,ui,panel,_,tap=H.setup()
local run=host.run
for _,enemy in ipairs(run.combat.enemies) do enemy.hp=0 end
assert(H.Run.finishCombat(run))
host:refresh()
tap('cardReward',1)
assert(ui.rewardScreen=='cards')
local full,faces,render,body=0,0,ui.render,Display.permanentText
function ui:render(...) full=full+1;return render(self,...) end
Display.permanentText=function(...) faces=faces+1;return body(...) end
local card1,card2=panel:GetChild('card1'),panel:GetChild('card2')
local initialY=card1.y
local clean=true
local function settle(label)
    for _=1,90 do ui:update(1/60) end
    print(('AUD04 %s full=%d faces=%d'):format(label,full,faces))
    clean=clean and full==0 and faces==0
    full,faces=0,0
end
settle('enter')
assert(card1.y>initialY and card1.scale[1]==H.F.Theme.layout.rewardPick.scale)
local x,y=card2.x,card2.y
ui:setHover(1);settle('hover')
assert(card1:GetChild('glow').visible and card1.scale[1]==H.F.Theme.layout.rewardPick.hoverScale)
assert(card2.x==x and card2.y==y)
ui:setHover(2);settle('switch')
assert(not card1:GetChild('glow').visible and card2:GetChild('glow').visible)
ui:setHover(nil);settle('leave')
assert(not card2:GetChild('glow').visible and card2.y==y)

-- Resource generation can change in place while the logical offer survives.
ui:setHover(2)
local offer=run.rewards.cards[1]
local metadata={cardId=offer,runtime=true}
local published,write=0,Display.writeNativeArt
Display.writeNativeArt=function(box,definition,art,...)
    if box==card1 and art==metadata then published=published+1 end
    return write(box,definition,art,...)
end
Display.bindNativeAssets(ui.presentation,{[offer]=metadata})
ui:update(1/60)
assert(published>0, 'rebound reward art was not submitted')

-- A genuine change to an offer during movement must publish new content.
ui:setHover(1)
local id=run.rewards.cards[1]=='strike' and 'defend' or 'strike'
run.rewards.cards[1]=id
ui:update(1/60)
assert(card1:GetChild('name').text==ui.presentation[id].name, 'replacement offer kept an old face')
tap('card1',2)
assert(run.rewards.cardResolved and ui.rewardScreen=='list')
assert(clean, 'animation or hover repainted unchanged reward faces')
print('HOTFIX_AUD04_PASS')

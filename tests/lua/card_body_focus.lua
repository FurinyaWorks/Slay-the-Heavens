local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
local D=require('abyss_card_display')
local h,u,p,event,_,_,_,root=H.setup({'defend','strike'},{'raven_adept'},{touchScreen=function()return true end})
h:resize(2556,1179)
local battle=h.run.combat
local instance=battle.hand[1]
local body=u.presentation[instance.cardId]
local complete=string.rep('测试一段完整正文。',10)..'<color=#FFBB99>结尾。</color>'
body.text,body.combatText=complete,complete
u:render()
local label=p:GetChild('card1'):GetChild('label')
assert(D.bodyOverflows(label),'fixture must exceed normal card capacity')
local before=H.F.Combat.copy(battle)
local deck=root:GetChild('deckPanel')
local close=deck:GetChild('close'):GetChild('hit')
local blocker=deck:GetChild('blocker')
local function hold(touch)
    event('card1','down',touch);h:update(.36)
    assert(u.info and u.info.uid==instance.uid)
end
local CLOSING_PUNCT={['，']=true,['。']=true,['、']=true,['；']=true,['：']=true,['）']=true,['」']=true,['！']=true,['？']=true,['》']=true,['』']=true,['】']=true,['”']=true,['’']=true,['％']=true,['↑']=true,['↓']=true,[',']=true,['.']=true,[')']=true,[';']=true,[':']=true,['!']=true,['?']=true,['%']=true}
local OPENING_PUNCT={['（']=true,['「']=true,['《']=true,['『']=true,['【']=true,['“']=true,['‘']=true,['(']=true}
local function richChars(s)
    local out,color,i,n={},'',1,#s
    while i<=n do
        if s:byte(i)==60 then
            local stop=s:find('>',i,true)
            if stop then
                local tag=s:sub(i,stop)
                if tag=='</color>' then color='' elseif tag:find('^<color=') then color=tag end
                i=stop+1
            else out[#out+1]={'<',color};i=i+1 end
        else local ch=s:match('[%z\1-\127\194-\244][\128-\191]*',i);out[#out+1]={ch,color};i=i+#ch end
    end
    return out
end
local function assertWrappedBody(actual,expected,width,font,tag)
    assert(not actual:find('<[^>]*\n[^>]*>'),tag..': broken rich tag across newline')
    local opens,closes=0,0
    for _ in actual:gmatch('<color=#[0-9A-Fa-f]+>') do opens=opens+1 end
    for _ in actual:gmatch('</color>') do closes=closes+1 end
    assert(opens==closes,tag..': mismatched color tags')
    for span in actual:gmatch('<color=#[0-9A-Fa-f]+>.-</color>') do assert(not span:find('\n',1,true),tag..': newline inside color span') end
    local plain,lines,start=actual:gsub('<[^>]+>',''),{},1
    while true do
        local nl=plain:find('\n',start,true)
        lines[#lines+1]=nl and plain:sub(start,nl-1) or plain:sub(start)
        if not nl then break end
        start=nl+1
    end
    for i,ln in ipairs(lines) do
        assert(not ln:find('^ ') and not ln:find(' $'),tag..': leading/trailing space on line '..i)
        local first,last
        for ch in ln:gmatch('[%z\1-\127\194-\244][\128-\191]*') do if not first then first=ch end;last=ch end
        if i>1 and first then assert(not CLOSING_PUNCT[first],tag..': orphan line-start punctuation '..first) end
        if i<#lines and last then assert(not OPENING_PUNCT[last],tag..': trailing opening punctuation '..last) end
    end
    local a,e,ai,ei=richChars(actual),richChars(expected),1,1
    while ei<=#e do
        local ec=e[ei][1]
        if ec=='\n' then assert(ai<=#a and a[ai][1]=='\n',tag..': missing explicit newline');ai,ei=ai+1,ei+1
        elseif ec==' ' then
            while ei<#e and e[ei+1][1]==' ' do ei=ei+1 end
            if ai==1 or a[ai-1][1]=='\n' or ei==#e or e[ei+1][1]=='\n' then ei=ei+1
            else assert(ai<=#a and (a[ai][1]==' ' or a[ai][1]=='\n'),tag..': dropped inline space');ai,ei=ai+1,ei+1 end
        elseif ai<=#a and a[ai][1]=='\n' and ai>1 and a[ai-1][1]~='\n' then ai=ai+1
        else assert(ai<=#a and a[ai][1]==ec and a[ai][2]==e[ei][2],tag..': body mutated');ai,ei=ai+1,ei+1 end
    end
    assert(ai==#a+1,tag..': trailing characters in wrapped body')
    assert(actual==D.wrapBody(expected,width,font),tag..': wrapped body diverges from D.wrapBody')
end
local function focus(touch)
    hold(touch)
    event('card1','up',touch)
    assert(h.deckUI.focusRead and h.deckUI.visible and not u.active)
    local large=deck:GetChild('cardFocus'):GetChild('face'):GetChild('label')
    assert(large.fontSize>=H.F.Theme.font.minimum)
    assertWrappedBody(large.text,complete,large.sizeDeltaX,large.fontSize,'focused_card')
    assert(large.localScaleX<1 and large.sizeDeltaX*large.localScaleX< H.F.Theme.layout.card.size[1])
    event('card1','click',touch)
    close.click({touchId=touch})
    blocker.click({touchId=touch})
    assert(h.deckUI.visible,'opening touch dismissed the full card')
end
hold(71)
event('card1','endDrag',71);event('card1','click',71)
assert(not h.deckUI.visible and not u.info,'cancelled hold opened the large card')
hold(75)
local source=p:GetChild('card1'):GetChild('hit')
source.listeners.up({touchId=75,dragging=true})
assert(not h.deckUI.visible and not u.info,'dragging Up opened the large card before EndDrag')
focus(72)
close.listeners.down({touchId=72})
close.listeners.down({touchId=99});close.listeners.up({touchId=99});close.click({touchId=99})
close.listeners.up({touchId=72});close.listeners.endDrag({touchId=72})
close.click({touchId=72,dragging=true})
assert(h.deckUI.visible,'cancelled close press dismissed the full card')
close.listeners.down({touchId=72});close.listeners.up({touchId=72})
close.listeners.down({touchId=74});close.listeners.up({touchId=74})
assert(close.click({touchId=74}) and not h.deckUI.visible and u.active,
    'missing Click from a completed touch blocked the next deliberate press')
focus(73)
battle.turn=battle.turn+1;h:update(.05)
assert(not h.deckUI.visible and not u.info,'old turn retained the full card')
event('card1','click',73)
assert(battle.energy==before.energy and #battle.hand==#before.hand and u.selected==nil)
local desktop,ui,desktopPanel,mouse=H.setup({'strike'},{'raven_adept'},
    {keyEvents={KeyboardSprintKeyDown='right'}})
local display=ui.presentation.strike
display.text,display.combatText=complete,complete
ui:render()
mouse('card1','enter',80);desktop:update(.36)
assert(ui.info and ui.info.transient and not desktop.deckUI.visible)
assert(desktopPanel.keyListeners.right() and desktop.deckUI.visible and not ui.selected,
    'explicit desktop inspect failed')
assert(desktop:closeDeck() and ui.active and desktop.run.combat.energy==3)
local S=dofile('tests/lua/support/looter_potion_ui_fixture.lua')
local rewards,rewardUI,_,rewardEvent,rewardTap=S.reward(true)
local offers=rewards.run.rewards
offers.cards={'perfected_strike'}
local offered=rewardUI.presentation.perfected_strike
offered.text,offered.combatText=complete,complete
rewardTap('cardReward',91)
rewardEvent('card1','down',92);rewards:update(.36);rewardEvent('card1','up',92)
rewards:update(.05)
assert(rewards.deckUI.focusRead and rewards.deckUI.visible and not offers.cardResolved,
    'opening redraw invalidated the live reward read or claimed it')
offers.cards={'defend'}
rewards:update(.05)
assert(not rewards.deckUI.visible and not offers.cardResolved,'old offer retained the reader')
-- Real mobile pointer end callbacks should not repaint a settled battle.
local function verifyReadClose(kind)
    local counters={full=0,enemies=0,cards=0}
    local function spy(object,key,counter)
        local original=assert(object[key])
        object[key]=function(...)
            counters[counter]=counters[counter]+1
            return original(...)
        end
    end
    local Render=require('abyss_battle_render')
    local install=Render.install
    local ports,renderHost
    Render.install=function(owner,ownership,facade,deps)
        local api=install(owner,ownership,facade,deps)
        ports,renderHost=deps,facade
        return api
    end
    local host,ui,panel,dispatch=H.setup({'defend','strike'},nil,{touchScreen=function()return true end})
    Render.install=install
    spy(ui,'render','full')
    spy(ports,'renderEnemies','enemies')
    spy(assert(renderHost.cardView),'renderCards','cards')
    ui:render()
    for key,count in pairs(counters)do assert(count==1,'invalid positive render probe: '..key) end
    local card=panel:GetChild('card1')
    assert(not D.bodyOverflows(card:GetChild('label')),'close fixture must use ordinary short text')
    local battle=host.run.combat
    local uid=battle.hand[1].uid
    local energy,hand,discard=battle.energy,#battle.hand,#battle.discard
    local function resetCounts()for key in pairs(counters)do counters[key]=0 end end
    local function noPaint(phase)
        for key,count in pairs(counters)do
            assert(count==0,('%s %s repainted %s %d times'):format(kind,phase,key,count))
        end
    end
    resetCounts()
    dispatch('card1','down',81);host:update(.36)
    local info=assert(ui.info,'hold did not open card details')
    assert(info.uid==uid and info.press and info.press.touch==81)
    noPaint('opening')
    dispatch('card1',(kind=='draggingUp' or kind=='mutatedUp') and 'up' or kind,82)
    assert(ui.info==info,'a different pointer dismissed card details')
    noPaint('foreign pointer')
    if kind=='draggingUp' then
        local up=card:GetChild('hit').listeners.up
        up({touchId=81,dragging=true})
    else
        if kind=='mutatedUp' then battle.hand[1].costForTurn=0 end
        dispatch('card1',kind=='mutatedUp' and 'up' or kind,81)
    end
    assert(not ui.info and not host.deckUI.visible,'ending short read left a reader visible')
    if kind=='mutatedUp' then
        assert(counters.full>=1 and counters.enemies>=1 and counters.cards>=1,'changed card face did not take full fallback')
    else noPaint('release') end
    resetCounts()
    dispatch('card1','click',81)
    assert(not ui.selected and not ui.gesture and not ui.carry and battle.energy==energy
        and #battle.hand==hand and #battle.discard==discard,'ending read replayed the consumed click')
    noPaint('trailing click')
    host:disable()
end
if require('abyss_theme').presentationProfile=='official-assets-first' then
    for _,kind in ipairs({'up','exit','endDrag','draggingUp','mutatedUp'})do verifyReadClose(kind) end
end

print('CARD_BODY_FOCUS_PASS')

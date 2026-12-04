local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
local Display=require('abyss_card_display')
local C=H.F.Combat
local h,u,p,event=H.setup({'defend','perfected_strike','bash','shockwave','strike'},{'raven_adept'},
    {touchScreen=function()return true end})
h:resize(2556,1179)
local battle=h.run.combat
local panel=p:GetChild('statusInfo')
local function slot(id)
    for i,card in ipairs(battle.hand)do if card.cardId==id then return i,card end end
    error('missing fixture card '..id)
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
local function assertWrappedBody(actual,expected,width,font)
    assert(not actual:find('<[^>]*\n[^>]*>'),'broken rich tag across newline: '..actual)
    local opens,closes=0,0
    for _ in actual:gmatch('<color=#[0-9A-Fa-f]+>') do opens=opens+1 end
    for _ in actual:gmatch('</color>') do closes=closes+1 end
    assert(opens==closes,'mismatched color tags: '..actual)
    for span in actual:gmatch('<color=#[0-9A-Fa-f]+>.-</color>') do assert(not span:find('\n',1,true),'newline inside color span: '..span) end
    local plain,lines,start=actual:gsub('<[^>]+>',''),{},1
    while true do
        local nl=plain:find('\n',start,true)
        lines[#lines+1]=nl and plain:sub(start,nl-1) or plain:sub(start)
        if not nl then break end
        start=nl+1
    end
    for i,ln in ipairs(lines) do
        assert(not ln:find('^ ') and not ln:find(' $'),'leading/trailing space on line '..i..': '..ln)
        local first,last
        for ch in ln:gmatch('[%z\1-\127\194-\244][\128-\191]*') do if not first then first=ch end;last=ch end
        if i>1 and first then assert(not CLOSING_PUNCT[first],'orphan line-start punctuation '..first..' in '..actual) end
        if i<#lines and last then assert(not OPENING_PUNCT[last],'trailing opening punctuation '..last..' in '..actual) end
    end
    local a,e,ai,ei=richChars(actual),richChars(expected),1,1
    while ei<=#e do
        local ec=e[ei][1]
        if ec=='\n' then assert(ai<=#a and a[ai][1]=='\n','missing explicit newline');ai,ei=ai+1,ei+1
        elseif ec==' ' then
            while ei<#e and e[ei+1][1]==' ' do ei=ei+1 end
            if ai==1 or a[ai-1][1]=='\n' or ei==#e or e[ei+1][1]=='\n' then ei=ei+1
            else assert(ai<=#a and (a[ai][1]==' ' or a[ai][1]=='\n'),'dropped inline space: '..actual..' / '..expected);ai,ei=ai+1,ei+1 end
        elseif ai<=#a and a[ai][1]=='\n' and ai>1 and a[ai-1][1]~='\n' then ai=ai+1
        else assert(ai<=#a and a[ai][1]==ec and a[ai][2]==e[ei][2],'card face lost canonical body: '..actual..' / '..expected);ai,ei=ai+1,ei+1 end
    end
    assert(ai==#a+1,'trailing characters in wrapped body: '..actual..' / '..expected)
    assert(actual==Display.wrapBody(expected,width,font),'wrapped body diverges from Display.wrapBody')
end
local function assertBody(box,expected)
    local label=box:GetChild('label')
    assertWrappedBody(label.text,expected,label.sizeDeltaX,label.fontSize)
    assert(select(2,Display.fitBody(label.text,{label.sizeDeltaX,label.sizeDeltaY})),'native card body overflows')
end
local function tip(index)
    return panel:GetChild('powerTips'):GetChild('tip'..index)
end
local function read(id,touch,keywords)
    local i,card=slot(id)
    local name='card'..i
    local box=p:GetChild(name)
    local energy,hp,count=battle.energy,battle.player.hp,#battle.hand
    local definition=C.cardDefinition(battle,card)
    local expected=Display.combatText(u.presentation[id],definition,card,C.cardPreview(battle,card),battle)
    assertBody(box,expected)
    event(name,'down',touch);h:update(.36)
    assert(u.info and u.info.uid==card.uid and u.hover==i,'read pose must own the held UID')
    assert(box.localScaleX>1 and math.abs(box.localRotationZ)<.1,'held card must lift, grow and straighten')
    assertBody(box,expected)
    assert(panel.visible==(#keywords>0),'only a genuine keyword can show a tooltip')
    if panel.visible then
        for index,keyword in ipairs(keywords)do
            assert(tip(index).visible and tip(index):GetChild('copy').text:find(keyword,1,true))
        end
        assert(not tip(#keywords+1).visible,'extra card text leaked into the keyword tip list')
        assert(not panel:GetChild('title').visible and not panel:GetChild('summary').visible
            and not panel:GetChild('hit').visible and not panel:GetChild('page').visible)
    end
    local other='card'..(i%#battle.hand+1)
    event(other,'up',touch);event(other,'click',touch);event(other,'exit',touch)
    event(name,'up',touch+100);event(name,'exit',touch+100)
    assert(u.info and u.info.uid==card.uid,'foreign source or touch retired the read')
    event(name,'up',touch);event(name,'click',touch);h:update(.4)
    local draw=p:GetChild('drawIcon'):GetChild('hit')
    assert(not draw.click({touchId=touch}) and not h.deckUI.visible,'retargeted release opened the draw pile')
    assert(not u.info and not panel.visible and not u.hover,'released read left card details open')
    assert(battle.energy==energy and battle.player.hp==hp and #battle.hand==count,'reading must not play a card')
    assert(u.selected==nil,'reading must not leave a selected card')
end
read('defend',17,{})
read('perfected_strike',17,{})
read('bash',17,{'易伤'})
read('shockwave',17,{'虚弱','易伤','消耗'})
local i=slot('perfected_strike')
local name='card'..i
event(name,'down',18);h:update(.36)
table.remove(battle.hand,i);h:update(.05)
assert(not u.info and not panel.visible and not u.hover,'departed UID must retire an already-open read')
event(name,'up',18);event(name,'click',18)
assert(#battle.hand==4,'stale release consumed a replacement card')
local bash='card'..slot('bash')
event(bash,'down',19);h:update(.36)
battle.turn=battle.turn+1;h:update(.05)
assert(not u.info and not panel.visible and not u.hover,'prior turn left an already-open read')
event(bash,'up',19);event(bash,'click',19)
event(bash,'down',20);h:update(.36)
assert(u:cancelAim() and not u.info and not panel.visible)
event(bash,'up',20);event(bash,'click',20)
event(bash,'down',21);h:update(.36)
assert(u.info and not u:openHelp({index=0},nil,true),'unrelated hover stole the held card')
event(bash,'exit',21)
assert(not u.info and not panel.visible and not u.hover,'leaving the held source stranded the read')
event(bash,'up',21);event(bash,'click',21)
event(bash,'down',22);u.active=false;h:update(.4)
assert(not u.info and not panel.visible,'inactive owner allowed delayed help')
assert(#battle.hand==4 and battle.energy==3 and not u.selected,'invalidated help changed combat')
print('R2_HAND_HELP_PASS')

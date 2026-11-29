-- Real controller + generated native tree; no game-client/visual acceptance claim.
local H = dofile('tests/lua/support/battle_gesture_fixture.lua')
local Theme, C = require('abyss_theme'), H.F.Combat
local monsterControl=dofile('tests/lua/support/monster_control_fixture.lua')
local sourceGeometry=dofile('tests/lua/support/source_intent_geometry.lua')
local count, failed = 0, 0
local function eq(a,b,label) assert(a==b,(label or '')..': '..tostring(a)..' ~= '..tostring(b)) end
local function test(name, fn)
    count=count+1;local ok,err=pcall(fn);if not ok then failed=failed+1 end
    print((ok and 'ok ' or 'not ok ')..count..' - '..name..(ok and '' or ': '..tostring(err)))
end
for _,upgraded in ipairs({false,true}) do
    test('Shockwave text, detail and area flight '..tostring(upgraded),function()
        local h,u,p,event,tap,drain=H.setup({{cardId='shockwave',upgraded=upgraded}},{'raven_adept','raven_adept'})
        local s=h.run.combat;local amount=upgraded and 5 or 3
        local card=p:GetChild('card1')
        assert(card:GetChild('label').text:find('每个敌人',1,true))
        assert(card:GetChild('label').text:find(tostring(amount)..' 回合虚弱',1,true))
        assert(card:GetChild('label').text:find(tostring(amount)..' 回合易伤',1,true))
        assert(card:GetChild('label').text:find('消耗',1,true))
        event('card1','enter',7);h:update(0.4)
        local info=p:GetChild('statusInfo');assert(info.visible)
        local tips=info:GetChild('powerTips');assert(tips.visible)
        local expected={'虚弱','易伤','消耗'}
        for i,title in ipairs(expected) do
            local tip=tips:GetChild('tip'..i);assert(tip.visible)
            local copy=tip:GetChild('copy').text
            eq(copy:match('^<color=[^>]+>(.-)</color>'),title,'keyword row '..i)
            assert(copy:match('</color>\n(.+)'),'keyword explanation '..i)
        end
        assert(not tips:GetChild('tip4').visible,'exactly three keyword rows')
        event('card1','exit',7)
        assert(not info.visible,'card hover closes on exit')
        local first=s.enemies[1]
        eq(first.definitionId,'raven_adept','controlled front actor')
        sourceGeometry(assert(monsterControl(p,'enemy1')),first)
        tap('card1',8);tap('playArea',8);assert(u.busy)
        -- Area x remains the source zone center; y follows its first front-row actor.
        local sourceX=(1010+1850)/2/1.5-640
        -- Independent sts@319009d5 Raven Adept constructor facts, also checked on
        -- the real native box above: drawY=-10, hitbox230x240, source anchor340.
        local sourceY=(require('abyss_battle_enemy_view').floorY-10+math.max(230,240)/2)*(720/1080)-720/2
        eq(math.abs(u.feedback.flight.tx-sourceX)<1e-8,true,'area flight center')
        eq(math.abs(u.feedback.flight.ty-sourceY)<1e-8,true,'enemy row')
        eq(s.energy,1);eq(#s.exhaust,1);eq(#s.discard,0)
        -- Captured UI playback must see each target's complete pair before the next target.
        local observed={}
        local seen={}
        for _=1,400 do
            local current=u.feedback.current
            if current and current.kind=='status' and not seen[current] then
                seen[current]=true
                observed[#observed+1]=current.detail.target..':'..current.detail.status
                local display=u.displayBattle
                if #observed==1 then eq(display.enemies[1].statuses.weak,amount);eq(display.enemies[2].statuses.weak,nil) end
                if #observed==2 then eq(display.enemies[1].statuses.vulnerable,amount);eq(display.enemies[2].statuses.weak,nil) end
            end
            if not u.busy then break end
            h:update(0.01)
        end
        assert(not u.busy);eq(table.concat(observed,','),'raven_adept_1:weak,raven_adept_1:vulnerable,raven_adept_2:weak,raven_adept_2:vulnerable')
        eq(#s.events,0,'playback releases events once')
    end)
end
test('rule refusal is shown separately from a rolled back internal exception',function()
    local h,u,p,_,tap=H.setup({'shockwave'},{'raven_adept'})
    local s=h.run.combat
    s.energy=1
    tap('card1',8)
    eq(p:GetChild('notice').text,'能量不足')

    s.energy=3
    C.addStatus(s.enemies[1],'vulnerable',2147483647)
    local messages,previousPrint={},print
    print=function(message) messages[#messages+1]=tostring(message) end
    local called,err=pcall(function() tap('card1',9);tap('playArea',9) end)
    print=previousPrint
    assert(called,err)
    local diagnostic=table.concat(messages,'\n')
    assert(diagnostic:find('ABYSS_FEEDBACK command_failed',1,true))
    assert(diagnostic:find('status stack overflow',1,true))
    assert(diagnostic:find('play uid='..s.hand[1].uid,1,true))
    assert(p:GetChild('notice').text:find('战斗操作发生错误',1,true))
    eq(s.energy,3);eq(s.enemies[1].statuses.weak,nil)
    eq(#s.hand,1);eq(#s.exhaust,0)
end)
print('SHOCKWAVE_FEEDBACK '..(count-failed)..' passed; '..failed..' failed')
assert(failed==0,'Shockwave feedback regression')

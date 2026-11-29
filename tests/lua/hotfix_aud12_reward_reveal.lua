local Reveal=require('abyss_page_reveal')

local function check(readiness,replaceBattle,painted)
    local shown=false
    local frame={SetAnchoredPosition=function()end,SetSizeDelta=function()end}
    local cover={
        SetVisible=function(_,visible)shown=visible end,
        SetAsLastSibling=function()end,
        GetChild=function(_,name)
            if name=='veil' or name=='blocker' then return frame end
        end,
    }
    local ready,checked=true,false
    local gate=Reveal.new(cover,function(intent)
        if intent.phase=='reward' then
            assert(intent.rewards=='list','readiness saw the pre-paint reward intent')
            checked=true
        end
        return ready
    end,nil,{full={0,0,1280,720},battlePanel={0,0,1100,600}})
    local run,battle={},{}
    local function intent(phase,rewards,combat)
        return {page='battlePanel',mode='battle',phase=phase,rewards=rewards,run=run,battle=combat or battle}
    end
    local fight=intent('combat')
    assert(not gate:step(fight) and gate:step(fight) and not shown)

    ready=readiness
    assert(gate:begin(intent('reward')) and not shown)
    local reward=intent('reward','list',replaceBattle and {} or battle)
    local published=gate:finish(reward,painted)
    if replaceBattle or not painted then
        assert(not published and shown and not checked and gate.intent==reward)
    elseif not ready then
        assert(not published and shown and checked and gate.intent==reward)
        assert(gate:covered() and not gate:step(reward))
        ready=true
        assert(gate:step(reward) and not shown)
    else
        assert(published and not shown and checked and gate.published==reward)
    end
end

check(true,false,true)
check(false,false,true)
check(true,true,true)
check(true,false,false)
print('PC13_REWARD_REVEAL_PASS')

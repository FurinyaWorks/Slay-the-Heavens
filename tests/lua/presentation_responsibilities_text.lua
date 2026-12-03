package.path='src/lua/?.lua;build/lua/?.lua;'..package.path
local Trace=dofile('tests/lua/support/presentation_trace.lua')
local P=require('abyss_character_presentation')
local Profiles=require('abyss_character_profiles')
local Data=require('abyss_data')
local Existing=require('abyss_presentation')
local Keywords=require('abyss_card_keywords')
local function assertWatcherKeywords(prepared,shown)
    local run={data=prepared}
    local nested={effects={{['then']={{op='exhaustRandom'}}}}}
    local legacy=assert(Keywords.runTips(run,nested,false,'消耗'),'nested effect lost its keyword')
    assert(legacy[1].name=='消耗')

    local expected={cut_through_fate=true,third_eye=true,just_lucky=true}
    local cases,missing=0,{}
    for _,card in ipairs(prepared.cards.cards)do
        if expected[card.id]then
            local upgraded={}
            for k,v in pairs(card)do upgraded[k]=v end
            for k,v in pairs(card.upgrade)do upgraded[k]=v end
            local face=shown[card.id]
            for i,definition in ipairs({card,upgraded})do
                local text=i==1 and face.text or face.upgradeText
                local tips=Keywords.runTips(run,definition,i==2,text)
                cases=cases+1
                local scry=0
                for _,tip in ipairs(tips or {})do
                    if tip.name=='占卜' then scry=scry+1 end
                end
                if scry~=1 then
                    missing[#missing+1]=card.id..(i==1 and ' base' or ' upgraded')
                end
            end
        end
    end
    assert(cases==6,'expected six Watcher Scry variants')
    assert(#missing==0,'missing Scry keyword: '..table.concat(missing,', '))
end
local trace=Trace.new()
for _,id in ipairs({'ironclad','silent','defect','watcher'})do
    local prepared=Profiles.prepare(Data,id)
    local shown=P.prepare(Existing,prepared)
    if id=='watcher' then assertWatcherKeywords(prepared,shown) end
    for _,card in ipairs(prepared.cards.cards)do
        trace:add({id,card.id,shown[card.id]})
    end
end
-- A nested effect keeps the original dynamic path, validation and punctuation.
local conditional={id='probe',name='测试',type='attack',cost=1,
    effects={{op='conditional',['if']='target_poison',['then']={{op='damage',value=7}}}}}
local shown=P.prepare({},{cards={cards={conditional}}}).probe
assert(shown.text=='若目标有中毒，对目标造成 7 点伤害。')
assert(shown.combatText=='若目标有中毒，对目标造成 {effects.0.then.0.value} 点伤害。')
trace:add(shown)
local orb={id='probe',name='测试',type='skill',cost=1,
    effects={{op='channelOrb',orb='lightning',value=1},{op='channelOrb',orb='lightning',value=1}}}
assert(P.prepare({},{cards={cards={orb}}}).probe.text=='生成 2 个闪电球。')
for _,effect in ipairs({{op='invented',value=1},{op='channelOrb',orb='unknown',value=1}})do
    conditional.effects={effect};assert(not pcall(P.prepare,{},{cards={cards={conditional}}}))
end
print('PRESENTATION_WORDING_TRACE '..trace.count..' '..string.format('%.0f',trace.hash))
-- Filled from the independently executed pre-refactor implementation.
-- This records every base/upgrade/static/live display field in source order.
assert(trace.count==361 and trace.hash==1837256485,'wording changed from the frozen native contract')

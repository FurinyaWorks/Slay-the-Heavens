local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Store=require('abyss_save_store')
local Map=require('abyss_map')
local Run=require('abyss_run')

local slot='STH_RunResume_v1'
local baneText='不能打出。虚无。无法从牌组移除。'
local cases={
    {id='geo-a0',profile='competition-two-act',level=0},
    {id='defect-a0',profile='release-three-act',level=0,character='defect'},
    {id='geo-a14',profile='competition-two-act',level=14},
    {id='defect-a14',profile='release-three-act',level=14,character='defect'},
}
local function checkpoint(case)
    local run=Run.new(F.Data,'5151',{
        experimental=true,campaign=true,campaignProfile=case.profile,character=case.character,ascension=case.level,
        ineffaCharacter=case.character=='defect',
    })
    local map=Map.generate(run.data,run.runSeed,run.act,assert(Run.freezeMapContext(run)))
    assert(Map.choose(map,Map.available(map)[1].id))
    run.floor=map.floor
    local bytes
    local writer=Store.new({writeSlot=function(key,payload)
        assert(key==slot)
        bytes=payload
        return true
    end})
    local saved=writer.saveRunResume(run,map)
    assert(saved.ok,saved.reason)
    return bytes
end

local function showDeck(case)
    local bytes=checkpoint(case)
    if case.character=='defect' then
        local isolated=Store.new({readSlot=function(key) assert(key==slot); return bytes end})
        local offRoot=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
        local offUi=F.GameUI.new(offRoot,F.Data,F.Presentation,'click',{
            campaign=true,campaignProfile=case.profile,runResumeStore=isolated,imageSource='static',
            color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,
        })
        assert(offUi.mode=='menu' and offUi.run==nil,'defect checkpoint must stay isolated when ineffaCharacter is OFF')
    end
    local reader=Store.new({readSlot=function(key)
        assert(key==slot)
        return bytes
    end})
    local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
    local ui=F.GameUI.new(root,F.Data,F.Presentation,'click',{
        campaign=true,campaignProfile=case.profile,ineffaCharacter=case.character=='defect',
        runResumeStore=reader,imageSource='static',
        color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,
        newSeed=function()error('continuing from title must reuse the saved seed')end,
    })
    root.ui=ui
    assert(ui.mode=='menu' and ui.run and ui.run.character==case.character and ui.run.ascension==case.level)
    assert(ui.map.floor==1 and ui.run.runSeed=='5151')
    assert(F.click(root,'menuPanel','continueRun'))
    assert(ui.mode=='map' and ui.mapUI.navigationEnabled)
    assert(F.click(root,'deckEntry','open'))
    ui:update(0)
    local panel=root:GetChild('deckPanel')
    assert(panel.visible)
    local grid=panel:GetChild('grid')
    assert(grid.visible and grid.itemCount==#ui.run.deck)

    local id=case.level==14 and 'ascenders_bane' or case.character=='defect' and 'zap' or F.Data.cards.starter_deck.cards[1]
    local index
    for i,card in ipairs(ui.run.deck) do
        if card.cardId==id then index=i end
        assert(case.level==14 or card.cardId~='ascenders_bane')
    end
    local item=assert(grid.items[assert(index,id)-1])
    assert(ui.deckUI.bindings[item].uid==ui.run.deck[index].uid)
    local face=item:GetChild('face')
    assert(face.visible)
    if case.level==14 then
        assert(face:GetChild('name').text=='进阶之灾')
        assert(face:GetChild('type').text=='诅咒' and face:GetChild('cost').text=='')
        assert(face:GetChild('label').text==baneText)
        assert(item:GetChild('hit').click())
        local focus=panel:GetChild('cardFocus'):GetChild('face')
        assert(focus.visible and focus:GetChild('name').text=='进阶之灾')
        assert(focus:GetChild('label').text==baneText)
    elseif case.character=='defect' then
        assert(face:GetChild('name').text=='引雷')
        assert(face:GetChild('label').text:find('闪电',1,true))
    else
        local display=assert(F.Presentation[id])
        assert(face:GetChild('name').text==display.name and face:GetChild('label').text==display.text)
    end
    print('TITLE_RESUME_CARD_FACE_PASS '..case.id)
end

for _,case in ipairs(cases) do showDeck(case) end

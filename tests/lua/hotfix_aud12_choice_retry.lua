local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Reveal=require('abyss_page_reveal')
local Run=require('abyss_run')

local function test(kind)
    local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
    local ready,progress=true,0
    local host=F.GameUI.new(root,F.Data,F.Presentation,'click',{
        seed=42,experimentalCharacters=true,imageSource='static',
        color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,
        presentationReady=function(intent)
            if intent.page~='choicePanel' or ready then return true end
            if kind=='pile' then progress=progress+1;return false,nil,progress end
            return false
        end,
    })
    local gate=host.pageReveal
    local cover=root:GetChild('pageReveal')
    local retry=cover:GetChild('cancel')
    local function tick(dt)
        assert(host:update(dt))
        local changed,repaint=gate:step(Reveal.intent(host),dt)
        if changed and repaint~=false then host:refresh() end
        gate:paint(true)
    end
    local function untilVisible()
        for _=1,160 do
            if not gate:covered() then return end
            tick(.05)
        end
        error('native page remained covered: '..tostring(gate.error))
    end

    untilVisible()
    assert(F.start(host,kind=='potion' and 'watcher' or 'ironclad'))
    untilVisible()
    local run=host.run
    if kind=='pile' then
        local deck={{uid=1,cardId='headbutt'}}
        for i=2,9 do deck[i]={uid=i,cardId='defend'} end
        run.deck,run.nextDeckUid=deck,10
    else
        assert(Run.obtainPotion(run,'stance_potion'))
        assert(Run.obtainPotion(run,'stance_potion'))
    end
    assert(Run.startCombat(run,'raven_adept_solo'))
    local battle=run.combat
    if kind=='pile' then
        local headbutt
        for _,pile in ipairs({battle.hand,battle.draw}) do
            for i,card in ipairs(pile) do
                if card.cardId=='headbutt' then headbutt=table.remove(pile,i);break end
            end
        end
        table.insert(battle.hand,1,assert(headbutt))
        for _=1,2 do battle.discard[#battle.discard+1]=table.remove(battle.draw) end
        assert(#battle.discard==2)
    end
    host:refresh()
    untilVisible()

    ready=false
    local energy,hp,turn=battle.energy,battle.enemies[1].hp,battle.turn
    if kind=='potion' then
        assert(host.battleUI:usePotion(1))
    else
        host.battleUI:playSlot(1)
        host.battleUI:playSelected(1)
        assert(battle.energy==energy-1 and battle.enemies[1].hp<hp)
    end
    local pending=assert(battle.pendingPotionChoice or battle.pendingPileChoice)
    local action,energyAfter,hpAfter=battle.pendingPlay,battle.energy,battle.enemies[1].hp
    for _=1,120 do
        tick(.2)
        if gate.state=='failed' then break end
    end
    local reason=kind=='pile' and 'preparation_timeout' or 'preparation_stalled'
    assert(gate.error==reason and retry.visible and cover.visible)
    assert(host.choiceUI.visible and host.choiceUI.context.pending==pending)
    local context,epoch,inventory=host.choiceUI.context,gate.epoch,run.potions
    local choice=root:GetChild('choicePanel')
    local pick=choice:GetChild('card1'):GetChild('hit').click
    local confirm=choice:GetChild('confirm'):GetChild('hit').click
    local function sameChoice()
        assert(host.run==run and run.combat==battle and host.choiceUI.context==context)
        assert((battle.pendingPotionChoice or battle.pendingPileChoice)==pending and battle.pendingPlay==action)
        assert(gate.epoch==epoch and battle.energy==energyAfter and battle.enemies[1].hp==hpAfter and battle.turn==turn)
        assert(run.potions==inventory)
        if kind=='potion' then assert(not inventory[1] and inventory[2]=='stance_potion') end
    end

    host.battleUI:endTurn()
    assert(not host.battleUI:usePotion(2) and not pick() and not confirm())
    sameChoice()
    assert(retry:GetChild('label').text=='重试' and cover:GetChild('message').text=='画面暂未准备完成，可重试。')
    assert(retry:GetChild('hit').click(),'mandatory choice recovery must retry the covered page')
    assert(gate.state=='preparing' and gate:covered() and not retry.visible)
    assert(not retry:GetChild('hit').click() and not pick() and not confirm())
    sameChoice()
    tick(.05)
    assert(gate.state=='preparing' and gate:covered())
    sameChoice()
    ready=true
    tick(.05)
    assert(gate.state=='ready' and gate:covered() and not pick())
    untilVisible()
    sameChoice()
    local first=host.choiceUI.cards[1]
    assert(pick() and confirm())
    assert(not confirm(),'finished choice accepted a second confirmation')
    assert(not battle.pendingPotionChoice and not battle.pendingPileChoice)
    if kind=='potion' then
        assert(battle.player.stance==first.id and run.potions[2]=='stance_potion' and not run.potions[1])
    else
        assert(battle.draw[#battle.draw]==first and #battle.discard==2 and battle.energy==energyAfter
            and battle.enemies[1].hp==hpAfter)
    end
    print('AUD12_CHOICE_RETRY_PASS '..kind)
end

test('potion')
test('pile')

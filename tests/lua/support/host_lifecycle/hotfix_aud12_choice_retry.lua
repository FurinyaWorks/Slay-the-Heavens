local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Reveal=require('abyss_page_reveal')
local Run=require('abyss_run')
local Random=require('abyss_sts_random')

local function deckRetry(host,gate,run,untilFailed)
    local Cards=require('abyss_card_actions')
    local battle=run.combat
    assert(Run.play(run,battle.hand[1].uid));host:refresh()
    local pending=assert(battle.pendingChoice)
    local token,uid=pending.token,battle.hand[1].uid
    untilFailed()
    assert(gate.intent.page=='deckPanel' and host.deckUI.choiceToken==token)
    for _,throws in ipairs({false,true}) do
        local choose,marker=Cards.choose,{}
        Cards.choose=function(...)
            assert(choose(...))
            if throws then error(marker,0) end
            return false,'test_choice_refused'
        end
        local called,ok,reason=pcall(Run.chooseCard,run,token,uid)
        Cards.choose=choose
        if throws then assert(not called and ok==marker)
        else assert(called and not ok and reason=='test_choice_refused') end
        assert(battle.pendingChoice==pending and pending.token==token)
        assert(host:recoverPage() and gate.state=='preparing','rollback lost the current deck retry')
        untilFailed()
    end
    assert(Run.chooseCard(run,token,uid))
    if battle.pendingChoice then assert(Run.chooseCard(run,battle.pendingChoice.token,0)) end
    assert(not battle.pendingChoice and host.deckUI.visible and gate.state=='failed')
    assert(not host:recoverPage() and gate.state=='failed','retry accepted a retired mandatory deck choice')
    print('AUD12_CHOICE_RETRY_PASS deck')
end

local function test(kind)
    local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
    local ready,progress=true,0
    local targetPage=kind=='deck' and 'deckPanel' or 'choicePanel'
    local host=F.GameUI.new(root,F.Data,F.Presentation,'click',{
        seed=42,experimentalCharacters=true,imageSource='static',
        cursorEvents={CursorDown='down',CursorUp='up',CursorExit='exit',CursorEndDrag='endDrag'},
        color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,
        presentationReady=function(intent)
            if intent.page~=targetPage or ready then return true end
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

    local function untilFailed()
        for _=1,120 do
            tick(.2)
            if gate.state=='failed' then return end
        end
        error('expected the native preparation to time out')
    end

    untilVisible()
    assert(F.start(host,kind=='potion' and 'watcher' or 'ironclad'))
    untilVisible()
    local run=host.run
    local openingCard=({pile='headbutt',deck='purity'})[kind]
    if openingCard then
        local deck={{uid=1,cardId=openingCard}}
        for i=2,9 do deck[i]={uid=i,cardId='defend'} end
        run.deck,run.nextDeckUid=deck,10
    else
        assert(Run.obtainPotion(run,'stance_potion'))
        assert(Run.obtainPotion(run,'stance_potion'))
    end
    assert(Run.startCombat(run,'raven_adept_solo'))
    local battle=run.combat
    if openingCard then
        local offered
        for _,pile in ipairs({battle.hand,battle.draw}) do
            for i,card in ipairs(pile) do
                if card.cardId==openingCard then offered=table.remove(pile,i);break end
            end
        end
        table.insert(battle.hand,1,assert(offered))
    end
    if kind=='pile' then
        for _=1,2 do battle.discard[#battle.discard+1]=table.remove(battle.draw) end
        assert(#battle.discard==2)
    end
    host:refresh()
    untilVisible()

    ready=false
    if kind=='deck' then return deckRetry(host,gate,run,untilFailed) end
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
    untilFailed()
    local reason=kind=='pile' and 'preparation_timeout' or 'preparation_stalled'
    assert(gate.error==reason and retry.visible and cover.visible)
    assert(host.choiceUI.visible and host.choiceUI.context.pending==pending)
    local context,epoch,inventory=host.choiceUI.context,gate.epoch,run.potions
    local choice=root:GetChild('choicePanel')
    local pick=choice:GetChild('card1'):GetChild('hit').click
    local confirm=choice:GetChild('confirm'):GetChild('hit').click
    local rng=battle.cardRandomRng
    local counter=Random.snapshot(rng).counter
    local function sameChoice()
        assert(host.run==run and run.combat==battle and host.choiceUI.context==context)
        assert((battle.pendingPotionChoice or battle.pendingPileChoice)==pending and battle.pendingPlay==action)
        assert(gate.epoch==epoch and battle.energy==energyAfter and battle.enemies[1].hp==hpAfter and battle.turn==turn)
        assert(run.potions==inventory and battle.cardRandomRng==rng and Random.snapshot(rng).counter==counter)
        if kind=='potion' then assert(not inventory[1] and inventory[2]=='stance_potion') end
    end

    host.battleUI:endTurn()
    assert(not host.battleUI:usePotion(2) and not pick() and not confirm())
    sameChoice()
    assert(retry:GetChild('label').text=='重试' and cover:GetChild('message').text=='画面暂未准备完成，可重试。')
    local hit=retry:GetChild('hit')
    local oldPointer={touchId=12}
    if hit.listeners.down then hit.listeners.down(oldPointer) end
    assert(hit.click({}),'anonymous Click must retry the current mandatory choice')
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
    if kind=='potion' then
        untilVisible()
        run.phase='map' -- Start a second real replay encounter on the same host.
        assert(Run.startCombat(run,'raven_adept_solo'))
        host:refresh()
        untilVisible()
        ready=false
        assert(host.battleUI:usePotion(2))
        untilFailed()
        local replacement=assert(host.choiceUI.context)
        assert(gate.state=='failed' and gate.epoch>epoch and replacement.pending~=pending
            and replacement.battle~=battle and replacement.combatGeneration>context.combatGeneration)
        if hit.listeners.up then hit.listeners.up(oldPointer) end
        assert(not hit.click(oldPointer) and gate.state=='failed','late recovery click retried a replacement potion')

        local freshPointer={touchId=13}
        local function press()
            hit.listeners.down(freshPointer)
            hit.listeners.up(freshPointer)
        end
        for _,name in ipairs({'exit','endDrag'}) do
            for _,anonymous in ipairs({false,{}}) do
                hit.listeners.down(freshPointer)
                hit.listeners[name](anonymous or nil)
                hit.listeners.up(freshPointer)
                assert(not hit.click(freshPointer) and gate.state=='failed','anonymous '..name..' did not retire the recovery gesture')
            end
        end
        local combat=run.combat
        press()
        run.combatGeneration=run.combatGeneration+1
        assert(not hit.click(freshPointer) and gate.state=='failed','retry accepted a retired combat generation')
        run.combatGeneration=replacement.combatGeneration
        hit.listeners.down(freshPointer)
        hit.listeners.exit({touchId=99})
        hit.listeners.endDrag({touchId=99})
        hit.listeners.up(freshPointer)
        assert(hit.click(freshPointer) and gate.state=='preparing','unrelated pointer canceled the current owner')
        -- Keep the native preparation blocked, then retire the choice through its
        -- public Run command while the previously published UI is still present.
        untilFailed()
        assert(gate.state=='failed' and combat.pendingPotionChoice==replacement.pending)
        press()
        assert(Run.choosePotionStance(run,{'Calm'},replacement.token,replacement.combatGeneration,combat))
        assert(host.choiceUI.context==replacement and not combat.pendingPotionChoice)
        assert(not hit.click(freshPointer) and gate.state=='failed','retry accepted a retired core choice')
    end
    print('AUD12_CHOICE_RETRY_PASS '..kind)
end

local function anonymousMenuRecovery()
    local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
    local host=F.GameUI.new(root,F.Data,F.Presentation,'click',{
        seed=42,imageSource='static',cursorEvents={CursorDown='down',CursorUp='up'},
        color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,
        presentationReady=function()return false,'asset rejected'end,
    })
    host.pageReveal:step(Reveal.intent(host),1)
    host:refresh()
    local cancel=root:GetChild('pageReveal'):GetChild('cancel')
    assert(host.pageReveal.state=='failed' and cancel.visible and not host.exitOpen)
    local hit=cancel:GetChild('hit')
    hit.listeners.down({})
    hit.listeners.up({})
    assert(hit.click({}) and host.exitOpen,'ordinary mouse recovery failed')
    host:closeExit()
    host.pageReveal:step(Reveal.intent(host),1)
    host:refresh()
    assert(host.pageReveal.state=='failed' and cancel.visible and not host.exitOpen)
    assert(hit.click({}) and host.exitOpen,'anonymous menu recovery failed after a mouse sequence')
end

local case=ABYSS_MUTATION_CASE
if not case or case=='menu' then
    anonymousMenuRecovery()
    print('AUD12_CHOICE_RETRY_PASS menu')
end
for _,kind in ipairs({'potion','pile','deck'}) do
    if not case or case==kind then test(kind) end
end

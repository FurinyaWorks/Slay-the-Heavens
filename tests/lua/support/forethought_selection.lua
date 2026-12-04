local GameUI=require('abyss_game_ui')
local make=GameUI.new
GameUI.new=function(root,data,presentation,event,platform)
    platform.presentationReady=function()return true end
    return make(root,data,presentation,event,platform)
end
local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
local reveal=require('abyss_page_reveal')

local function openChoice(touchScreen,deckIds)
    local host,_,_,_,tap,drain,_,root=H.setup(deckIds or {'forethought','bludgeon','defend','defend'},{'raven_adept'},
        {touchScreen=function()return touchScreen end})
    local function settle()
        for _=1,6 do
            host:update(0.06)
            if host.pageReveal:step(reveal.intent(host)) then host:refresh() end
        end
        assert(not host.pageReveal:covered(),'ready page remained covered')
    end
    host:resize(650,360)
    settle()
    local battle=host.run.combat
    local deck=root:GetChild('deckPanel')
    local grid=deck:GetChild('grid')
    local close=deck:GetChild('close'):GetChild('hit')
    local function playChoice()
        local slot
        for i,card in ipairs(battle.hand) do
            if card.cardId=='forethought' then slot=i;card.upgraded=true;break end
        end
        assert(slot)
        tap('card'..slot,70);tap('playArea',71);drain();settle()
        assert(battle.pendingChoice and battle.pendingChoice.multiple and host.deckUI.visible)
        assert(close:GetChild('normal'):GetChild('label').text=='确认选择')
        local session,epoch=host.deckUI.openSession,host.pageReveal.epoch
        return function(index,touch,count,feedback)
            local cell=assert(grid.items[index])
            cell:GetChild('hit').click({touchId=touch})
            assert(#battle.pendingChoice.selected==count)
            assert(cell:GetChild('uid').text==feedback)
            assert(not host.pageReveal:covered() and host.pageReveal.epoch==epoch
                and host.deckUI.openSession==session,'selection restarted page preparation')
        end
    end
    return host,battle,close,playChoice(),playChoice
end

local cases={}
function cases.selection()
    local host,battle,close,clickCard=openChoice(false)
    clickCard(0,100,1,'已选择')
    local first=battle.pendingChoice.selected[1]
    local stale=battle.pendingChoice.token
    clickCard(1,101,2,'已选择')
    assert(not H.Run.chooseCard(host.run,stale,0),'superseded tokens cannot confirm')
    clickCard(1,102,1,'')
    assert(battle.pendingChoice.selected[1]==first)
    local count=#battle.hand
    close.click({touchId=103})
    assert(not host.deckUI.visible and not battle.pendingChoice and #battle.hand==count-1 and battle.draw[1].uid==first)
    assert(not close.click({touchId=103}),'duplicate confirmation must not retake control')
end

function cases.paired()
    local host,battle,close,clickCard=openChoice(true)
    clickCard(0,201,1,'已选择')
    clickCard(1,202,2,'已选择')
    local choice=battle.pendingChoice
    local first,second=table.unpack(choice.selected)
    local handCount,drawCount=#battle.hand,#battle.draw
    local owner={touchId=205}
    close.listeners.down(owner)
    close.listeners.up(owner)
    close.click({touchId=206})
    assert(host.deckUI.visible and battle.pendingChoice==choice
        and #battle.hand==handCount and #battle.draw==drawCount,
        'an unpaired touch confirmed another touch’s Forethought selection')
    close.click(owner)
    assert(not host.deckUI.visible and not battle.pendingChoice and #battle.hand==handCount-2
        and #battle.draw==drawCount+2 and battle.draw[1].uid==second and battle.draw[2].uid==first,
        'the owning touch must confirm both selected UIDs exactly once')
    assert(not close.click(owner) and #battle.draw==drawCount+2,'duplicate owning Click must not confirm again')
end

function cases.anonymous()
    local host,battle,close,clickCard=openChoice(false)
    clickCard(0,301,1,'已选择')
    clickCard(0,302,0,'')
    local handCount,drawCount=#battle.hand,#battle.draw
    close.click()
    assert(not host.deckUI.visible and not battle.pendingChoice and #battle.hand==handCount
        and #battle.draw==drawCount,'anonymous confirmation must close an empty selection without moving cards')
end

local function confirmTouch(close,id)
    local event={touchId=id}
    close.listeners.down(event)
    close.listeners.up(event)
    close.click(event)
end

function cases.exit()
    local host,battle,close,clickCard=openChoice(true)
    clickCard(0,201,1,'已选择')
    local choice=battle.pendingChoice
    local uid=choice.selected[1]
    local handCount,drawCount=#battle.hand,#battle.draw
    local owner={touchId=205}
    close.listeners.down(owner)
    close.listeners.exit(owner)
    close.click({touchId=206})
    assert(host.deckUI.visible and battle.pendingChoice==choice
        and #battle.hand==handCount and #battle.draw==drawCount,
        'foreign Click confirmed after the original press exited')
    confirmTouch(close,207)
    assert(not host.deckUI.visible and not battle.pendingChoice and #battle.hand==handCount-1
        and #battle.draw==drawCount+1 and battle.draw[1].uid==uid)
end

function cases.reopen()
    local host,battle,close,_,reopen=openChoice(true,{'forethought','forethought','bludgeon','defend','defend'})
    local session=host.deckUI.openSession
    local oldChoice=battle.pendingChoice
    local oldPress={touchId=205}
    close.listeners.down(oldPress)
    local initialDraw=#battle.draw
    close.click()
    assert(not host.deckUI.visible and not battle.pendingChoice and #battle.draw==initialDraw,
        'anonymous zero confirmation must close without moving cards')
    local clickCard=reopen()
    assert(host.deckUI.openSession~=session and battle.pendingChoice~=oldChoice)
    clickCard(0,201,1,'已选择')
    local choice=battle.pendingChoice
    local uid=choice.selected[1]
    local handCount,drawCount=#battle.hand,#battle.draw
    for _,id in ipairs({206,207}) do
        local newer={touchId=id}
        close.listeners.down(newer)
        close.listeners.exit(newer)
    end
    close.click(oldPress)
    assert(host.deckUI.visible and battle.pendingChoice==choice
        and #battle.hand==handCount and #battle.draw==drawCount,
        'stale Click confirmed after reopening and two cancelled presses')
    confirmTouch(close,208)
    assert(not host.deckUI.visible and not battle.pendingChoice and #battle.hand==handCount-1
        and #battle.draw==drawCount+1 and battle.draw[1].uid==uid)
end

assert(cases[FORETHOUGHT_HOST_CASE or 'selection'],'unknown Forethought Host scenario')()
print('FORETHOUGHT_SELECTION_HOST_PASS')

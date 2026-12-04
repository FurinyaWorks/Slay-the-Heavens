import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildUI} from '../scripts/build-ui.mjs';
import {buildLuaData,luaString} from '../scripts/build-lua-data.mjs';
import {runLua} from '../scripts/test-lua.mjs';

test('persistent title retires only the closed deck browser and preserves its resume state',t=>{
  const directory=mkdtempSync(join(tmpdir(),'deck-title-residency-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  buildUI(directory,undefined,{officialAssets:true,nativePageLifecycle:true});
  buildLuaData('data',join(directory,'abyss_data.lua'));
  const entry=join(directory,'deck-title-residency.lua');
  writeFileSync(entry,`
package.path=${luaString(directory+'/?.lua;')}..package.path
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local browser=F.deckBrowser()
local create,destroy=browser.create,browser.destroy
local roots,detached={},{}
local live,created,attempts=0,0,0
local hold
browser.clock=function()return 0 end
function browser.create(parent,part)
    local control=create(parent,part)
    if not part then
        roots[control]=true
        live,created=live+1,created+1
    end
    return control
end
function browser.destroy(control)
    attempts=attempts+1
    if roots[control] and hold then
        if not detached[control] then
            for key,child in pairs(control.parent.children)do
                if child==control then control.parent.children[key]=nil;break end
            end
            local original=getmetatable(control)
            detached[control]=original
            setmetatable(control,{
                __index=function(node,key)
                    if key=='alive' then
                        if hold=='throw' then error('detached liveness unavailable') end
                        return nil
                    end
                    return original.__index(node,key)
                end,
                __newindex=original.__newindex,
            })
        end
        return -- Accepted or deferred; the detached root still owns live descendants.
    end
    if roots[control] then roots[control]=nil;live=live-1 end
    return destroy(control)
end
local host,root=F.fixture(nil,nil,nil,nil,nil,nil,nil,nil,browser)
assert(F.start(host))
local run,deck=host.run,host.deckUI
local menuView=require('abyss_game_ui_menu_view')
local function tick(dt)
    menuView.serviceTitleBrowser(host,dt)
    if not host.disabled then host:update(dt) end
end
local deckPanel=root:GetChild('deckPanel')
while #run.deck<12 do
    local slot=F.Combat.copy(run.deck[1]);slot.uid=#run.deck+100
    run.deck[#run.deck+1]=slot
end
local function settle()
    local frames=0
    repeat frames=frames+1;tick(1/60) until not deck.pendingGrid or frames==10
    assert(not deck.pendingGrid and not deck.prepareError,deck.prepareError)
    return frames
end
assert(host:openDeck());settle()
assert(deckPanel:GetChild('deckSort'):GetChild('cost'):GetChild('hit').click());settle()
assert(deckPanel:GetChild('next'):GetChild('hit').click());settle()
assert(deck.pageIndex==2 and deck.sortMode=='cost' and deck.sortAscending)
local warm=created
assert(host:closeDeck() and live==10)
assert(host:openMenu());tick(.3)
assert(live==10 and attempts==0,'temporary menu evicted the deck')
assert(host:closeExit())
assert(host:openDeck());local warmFrames=settle()
assert(created==warm and deck.pageIndex==2 and deck.sortMode=='cost')
assert(host:closeDeck())

hold='throw'
assert(host:openMenu() and host:returnToMainMenu())
assert(host.mode=='menu' and host.run==run and host.sessionPaused)
tick(.016)
assert(attempts==10 and live==10,'persistent title did not retire the hidden roots')
assert(#deckPanel:GetChild('pileGrid'):GetChildren()==0,'title retained attached deck roots')
tick(.1);assert(attempts==10)
hold='unknown'
tick(.15);assert(attempts==20 and live==10)
assert(host:continueRun() and host.run==run and not host.sessionPaused)
assert(host:openDeck())
tick(.016)
assert(deck.pendingGrid and live==10 and created==warm,'resume doubled deck allocations before acknowledgement')
for control,meta in pairs(detached)do
    setmetatable(control,meta)
    destroy(control)
    roots[control]=nil;live=live-1
end
hold=nil
tick(.25)
local reopenFrames=settle()
assert(host.run==run and deck.pageIndex==2 and deck.sortMode=='cost' and deck.sortAscending)
assert(created>warm and live==2,'reopening failed to build only the selected page')
assert(host:closeDeck() and host:openMenu() and host:returnToMainMenu())
tick(.016)
assert(live==0 and #deckPanel:GetChild('pileGrid'):GetChildren()==0)

-- A native Destroy can synchronously invalidate the view during the title request.
assert(host:continueRun() and host:openDeck());settle()
assert(host:closeDeck() and host:openMenu())
local ordinaryDestroy=browser.destroy
local destroyedOnTitle=0
browser.destroy=function(control)
    destroyedOnTitle=destroyedOnTitle+1
    F.monsterActors().destroy(root)
    host:onEngineDestroy()
    return ordinaryDestroy(control)
end
local titleOwner={sessionPaused=true,mode='menu'}
titleOwner.deckUI={serviceTitleResidency=function()titleOwner.disabled=true end}
assert(not menuView.requestTitle(titleOwner,{titleMaterial={request=function()error('stale title request')end}}))
host:returnToMainMenu()
assert(host.disabled and destroyedOnTitle==1,'remaining title roots invoked native Destroy after owner teardown')
print('TITLE_DECK_PASS warmFrames='..warmFrames..' reopenFrames='..reopenFrames)
`);
  const result=runLua(entry);
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/TITLE_DECK_PASS/);
  t.diagnostic(result.stdout.trim().split('\n').at(-1));
});

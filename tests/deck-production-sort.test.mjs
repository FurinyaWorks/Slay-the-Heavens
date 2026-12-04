import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildUI} from '../scripts/build-ui.mjs';
import {buildLuaData,luaString,toLua} from '../scripts/build-lua-data.mjs';
import {nativeAudioBuildArgs} from '../scripts/build-native-audio-game.mjs';
import {gameLayout} from '../scripts/game-ui-layout.mjs';
import {runLua} from '../scripts/test-lua.mjs';

test('production deck sorts with the official toolbar and preserves read-only and choice paths',t=>{
  const directory=mkdtempSync(join(tmpdir(),'deck-production-sort-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const {options}=nativeAudioBuildArgs(['base.gil','--work-key=offline-candidate']);
  buildUI(directory,undefined,options);
  const layout=JSON.parse(readFileSync(join(directory,'game-ui.json'),'utf8'));
  const panel=layout.controls.find(c=>c.name==='stage').children.find(c=>c.name==='deckPanel');
  const legacy=gameLayout().controls.find(c=>c.name==='deckPanel');
  for(const name of ['browseTitle','sortoriginal','sorttype','sortcost']){
    assert(!panel.children.some(c=>c.name===name),name);
    assert(legacy.children.some(c=>c.name===name),name);
  }
  const toolbar=panel.children.find(c=>c.name==='deckSort');
  for(const name of ['original','type','cost']){
    const button=toolbar.children.find(c=>c.name===name);
    assert.equal(button.children.find(c=>c.name==='hit').kind,'cursorArea');
  }

  buildLuaData('data',join(directory,'abyss_data.lua'));
  const modules=readdirSync(directory).filter(name=>name.endsWith('.lua')).map(name=>name.slice(0,-4));
  const entry=join(directory,'deck-production-sort.lua');
  writeFileSync(entry,`
local generated=${luaString(directory)}
for _,name in ipairs(${toLua(modules)})do
    package.preload[name]=assert(loadfile(generated..'/'..name..'.lua'))
end
local F
local GameUI=require('abyss_game_ui')
local createGame=GameUI.new
GameUI.new=function(root,data,presentation,event,platform)
    local serial=0
    platform.mapEdgePool=require('abyss_map_edge_pool').new(root:GetChild('mapPanel'),
        {templateIndex=1,groupSizes={36,50,40}},function(_,parent)
            serial=serial+1
            local control=F.control(F.Templates.AbyssMapEdge,parent)
            parent.children[serial]=control
            return control
        end,function(control)
            for key,child in pairs(control.parent.children)do
                if child==control then control.parent.children[key]=nil;break end
            end
            F.destroyControl(control)
        end)
    return createGame(root,data,presentation,event,platform)
end
F=dofile('tests/lua/support/game_ui_fixture.lua')
local host,root=F.fixture(nil,nil,nil,{CursorDown='down',CursorUp='up'},nil,nil,nil,nil,F.deckBrowser())
assert(F.start(host))
local deck,run=host.deckUI,host.run
local panel=root:GetChild('deckPanel')
local toolbar=panel:GetChild('deckSort')
local function sort(name,touch)
    return toolbar:GetChild(name):GetChild('hit').click({touchId=touch})
end
local function update()
    for _=1,80 do
        host:update(1/60)
        if not deck.pendingGrid then break end
    end
    assert(not deck.pendingGrid and not deck.prepareError,deck.prepareError or 'deck preparation did not finish')
end
local function uids(cards)
    local names={}
    for i,card in ipairs(cards)do names[i]=card.uid end
    return table.concat(names,',')
end
local original=uids(run.deck)
assert(host:openDeck())
update()
assert(toolbar.visible and deck.browserShell and deck.paged)
for _,name in ipairs({'original','type','cost'})do
    assert(sort(name,41))
    assert(deck.sortMode==name and deck.sortAscending and toolbar:GetChild(name):GetChild('direction').localRotationZ==0)
    assert(sort(name,42))
    assert(not deck.sortAscending and toolbar:GetChild(name):GetChild('direction').localRotationZ==180)
end
update()
assert(uids(run.deck)==original)
assert(host:closeDeck())
assert(host:openDeck() and deck.sortMode=='cost' and not deck.sortAscending)
update()
assert(host:closeDeck())

assert(require('abyss_run').startCombat(run,'raven_adept_solo'))
local draw=uids(run.combat.draw)
assert(deck:openPile(run,'draw'))
update()
assert(not toolbar.visible and not sort('cost',43))
assert(uids(run.combat.draw)==draw)
assert(deck:close())

local choices=F.Combat.copy(run.deck)
local picked
local function choose(token,uid) picked={token,uid};return true end
local choice={token='choice',op='discover',cards=choices}
run.combat.pendingChoice=choice
assert(deck:open(run,choice,choose))
local grid=panel:GetChild('grid')
deck:update(0)
assert(grid.visible and not toolbar.visible and not sort('type',44))
local cell=assert(grid.items[0])
cell:GetChild('hit').click()
assert(picked[1]=='choice' and picked[2]==choices[1].uid)
assert(not deck.visible)
assert(deck:inspectText(run,'标题','只读说明'))
assert(not toolbar.visible and panel:GetChild('details').visible)
assert(deck:close())
print('PRODUCTION_DECK_SORT_PASS')
`);
  const result=runLua(entry);
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/PRODUCTION_DECK_SORT_PASS/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { buildUI } from '../scripts/build-ui.mjs';
import { buildLuaData, toLua } from '../scripts/build-lua-data.mjs';
import { bindBrowserQuality, bindCardQuality, browserQualityManifest, cardQualityBindingSource, qualityNames } from '../scripts/card-quality-templates.mjs';

test('centered Settings applies the selected tier and retries the latest busy selection', t => {
  const dir = mkdtempSync(join(tmpdir(), 'live-quality-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  buildLuaData('data', join(dir, 'abyss_data.lua'));
  buildUI(dir, undefined, {
    officialAssets: true, nativePageLifecycle: true, refinedReleaseMonsterArt: true, qualityMaterials: true,
  });
  const templates = JSON.parse(readFileSync(join(dir, 'game-ui-templates.json'), 'utf8'));
  const manifest = JSON.parse(readFileSync(join(dir, browserQualityManifest), 'utf8'));
  const names = new Set([...qualityNames, ...Object.values(manifest).flat().map(part => part.name)]);
  const indices = Object.fromEntries([...names].map((name, index) => [name, index + 1]));
  const occupied = Object.values(indices);
  const binding = cardQualityBindingSource(
    bindCardQuality(indices, occupied, templates), bindBrowserQuality(manifest, indices, occupied, templates),
  );
  writeFileSync(join(dir, 'abyss_card_quality_binding.lua'), binding);
  const lua = createRequire(import.meta.url).resolve('fengari-node-cli/src/lua-cli.js');
  const result = spawnSync(process.execPath, [lua, '-e', `
package.path=${toLua(dir.replaceAll('\\','/')+'/?.lua;src/lua/?.lua;')}..package.path
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local GameUI=require('abyss_game_ui')
local create=GameUI.new
local CardSkin=require('abyss_card_skin')
local Factory=require('abyss_card_quality_factory')
local live={}
local function mountImageMethods(control)
    if control.kind=='image' then
        control.SetFillUnused=function()end
        control.SetFillHorizontal=function(_,direction,amount)assert(direction=='right' and amount==.5)end
    end
    for _,child in ipairs(control:GetChildren())do mountImageMethods(child)end
end
local function instantiate(_,parent,name)
    assert(next(parent.children)==nil)
    local control=F.control(assert(F.Templates[name]),parent)
    mountImageMethods(control)
    parent.children[name],live[control]=control,parent
    return control
end
local function destroy(control)
    local parent=assert(live[control])
    parent.children[control.name],live[control]=nil,nil
    return true
end
GameUI.new=function(root,data,presentation,event,platform)
    platform.visualQualityFactory=Factory.new(root,instantiate,destroy)
    platform.imageFillRight='right'
    return create(root,data,presentation,event,platform)
end
local host,stage=F.fixture(nil,nil,nil,nil,nil,nil,nil,nil,F.deckBrowser())
assert(F.start(host))
assert(require('abyss_run').startCombat(host.run,'raven_adept_solo'))
host.run.combat=F.Combat.new(F.Data,{deck={'defend','defend','defend','defend','defend','defend'},enemies={'raven_adept'}})
host:refresh()
local function browser(tier)
    assert(host:openDeck('draw'))
    for _=1,60 do host:update(.05) end
    assert(not host.deckUI.prepareError,host.deckUI.prepareError)
    local faces=stage:GetChild('deckPanel'):GetChild('pileGrid'):GetChildren()
    assert(#faces>0)
    for _,root in ipairs(faces)do assert(CardSkin.referenceGeometry(root:GetChild('face')).cardFaceTier==tier) end
    assert(host:closeDeck())
    return faces[1]
end
local menu=stage:GetChild('runMenu')
local picker=menu:GetChild('qualityPreference')
local function click(tier)return picker:GetChild(tier):GetChild('hit').click()end
local function selected(tier)return picker:GetChild(tier):GetChild('art'):GetChild('selected').visible end
assert(not click('A'))
assert(host:openMenu())
assert(menu.visible and menu:GetChild('title').text=='设置')
assert(menu:GetChild('face').anchoredPositionX==0 and menu:GetChild('face').anchoredPositionY==0)
for _,tier in ipairs({'A','B','C','A'})do
    assert(click(tier) and host.visualQuality.current==tier and selected(tier))
end
assert(menu:GetChild('resume'):GetChild('hit').click())
local old=browser('A')
assert(host:openMenu())
host.run.combat.actionQueue={}
assert(click('B') and host.visualQuality.current=='A' and host.visualQuality.pending=='B')
assert(click('C') and host.visualQuality.pending=='C')
assert(menu:GetChild('qualityStatus').visible)
assert(menu:GetChild('resume'):GetChild('hit').click() and not menu.visible)
host:refresh()
assert(host.visualQuality.current=='A')
host.run.phase='map'
host:refresh()
assert(host.visualQuality.current=='C' and host.visualQuality.pending==nil)
host.run.combat.actionQueue=nil
host.run.phase='combat'
host:refresh()
assert(host:openMenu())
host.battleUI.busy=true
assert(click('B') and host.visualQuality.current=='C')
assert(menu:GetChild('resume'):GetChild('hit').click())
host.battleUI.busy=false
host:update(.05)
assert(host.visualQuality.current=='B' and host.visualQuality.pending==nil)
assert(browser('B')~=old and old.alive==false)
assert(host:openMenu() and selected('B'))
assert(menu:GetChild('mainMenu'):GetChild('hit').click())
assert(host.sessionPaused and host.mode=='menu')
`], { encoding: 'utf8', timeout: 30000 });
  assert.equal(result.status, 0, result.stdout + result.stderr + String(result.error ?? ''));
});

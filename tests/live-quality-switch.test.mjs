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
local slotResets={}
local function mountImageMethods(control,spec)
    if control.kind=='image' then
        control.SetFillUnused=function(self)self.halfFill=false end
        control.SetFillHorizontal=function(self,direction,amount)
            assert(direction=='right' and amount==.5)
            self.halfFill=true
        end
        if control.name:match('^part%d+$') or control.name:match('^well%d+$') then
            -- Render slots arrive with the generated image, transform and mask.
            control:SetImage('static',spec.image)
            control:SetPivot(table.unpack(spec.pivot or {.5,.5}))
            local scale=spec.scale or {1,1}
            control:SetLocalScale(scale[1],scale[2],1)
            control:SetLocalRotation(0,0,spec.rotation or 0)
            control.enableMask=spec.fill~=nil
            control.halfFill=control.enableMask
            local image=control.SetImage
            control.SetImage=function(self,source,id)
                slotResets[self]=(slotResets[self] or 0)+1
                return image(self,source,id)
            end
        end
    end
    for _,child in ipairs(spec.children or {})do mountImageMethods(control:GetChild(child.name),child)end
end
local function instantiate(_,parent,name)
    assert(next(parent.children)==nil)
    local spec=assert(F.Templates[name])
    local control=F.control(spec,parent)
    mountImageMethods(control,spec)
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

-- The permanent deck has six attacks and four skills. Reuse the same ten roots.
local catalog,ownedIds={},{}
for _,card in ipairs(F.Data.cards.cards)do catalog[card.id]=card end
local attack,skill,attacks,skills=nil,nil,0,0
for _,card in ipairs(host.run.deck)do
    ownedIds[card.cardId]=true
    if catalog[card.cardId].type=='attack' then attack=card;attacks=attacks+1
    elseif catalog[card.cardId].type=='skill' then skills=skills+1 end
end
for _,card in ipairs(F.Data.cards.cards)do
    if card.type=='skill' and F.Presentation[card.id] and not ownedIds[card.id] then skill=card.id;break end
end
assert(attacks==6 and skills==4 and attack and skill)
local function snapshot(root)
    local fields={}
    local function read(control)
        local function vec(v)return v and table.concat(v,',') or '' end
        local c=control.visible and (control.imageColor or control.fontColor)
        fields[#fields+1]=table.concat({control.name,control.text,tostring(control.visible),
            tostring(control.raycastTarget),tostring(control.enableMask),tostring(control.halfFill),
            control.imageId or '',control.anchoredPositionX or '',control.anchoredPositionY or '',
            control.sizeDeltaX or '',control.sizeDeltaY or '',control.fontSize or '',
            vec(control.pivot),vec(control.scale),vec(control.rotation),
            c and table.concat({c.r,c.g,c.b,c.a},',') or ''},'|')
        local children=control:GetChildren()
        table.sort(children,function(a,b)return a.name<b.name end)
        for _,child in ipairs(children)do read(child)end
    end
    read(root)
    return table.concat(fields,';')
end
local function openPermanent(tier)
    assert(host:openDeck())
    for _=1,90 do
        if not host.deckUI.pendingGrid then break end
        host:update(.05)
    end
    assert(not host.deckUI.pendingGrid and not host.deckUI.prepareError,host.deckUI.prepareError)
    local roots=stage:GetChild('deckPanel'):GetChild('pileGrid'):GetChildren()
    assert(#roots==10)
    table.sort(roots,function(a,b)
        if a.anchoredPositionY~=b.anchoredPositionY then return a.anchoredPositionY>b.anchoredPositionY end
        return a.anchoredPositionX<b.anchoredPositionX
    end)
    local snapshots,resets={},{}
    for i,root in ipairs(roots)do
        local face=root:GetChild('face')
        assert(root.visible and root:GetChild('hit').raycastTarget and CardSkin.referenceGeometry(face).cardFaceTier==tier)
        snapshots[i]=snapshot(root)
        local count=0
        local function countSlots(control)
            count=count+(slotResets[control] or 0)
            for _,child in ipairs(control:GetChildren())do countSlots(child)end
        end
        countSlots(face)
        resets[i]=count
    end
    assert(host:closeDeck())
    slotResets={}
    return roots,snapshots,resets
end
local retired
for _,tier in ipairs({'A','B','C','A'})do
    assert(host:openMenu() and click(tier) and host.visualQuality.current==tier)
    assert(menu:GetChild('resume'):GetChild('hit').click())
    local cold,look,resets=openPermanent(tier)
    if retired then for _,root in ipairs(retired)do assert(not root.alive)end end
    local geometry=CardSkin.referenceGeometry(cold[1]:GetChild('face'))
    local capacity=geometry.wellProfiles and (geometry.wellCapacity+geometry.frameCapacity) or 0
    local changed
    for i,card in ipairs(host.run.deck)do
        if card==attack then changed=i end
        local expected=catalog[card.cardId].type=='skill' and capacity or 0
        assert(resets[i]==expected,('tier %s fresh %s slot resets: got %d, expected %d'):format(
            tier,catalog[card.cardId].type,resets[i],expected))
    end
    local warm,warmLook,warmResets=openPermanent(tier)
    for i,root in ipairs(cold)do assert(warm[i]==root and warmLook[i]==look[i] and warmResets[i]==0)end
    if capacity>0 then
        local original=attack.cardId
        attack.cardId=skill
        local moved,skillLook,skillResets=openPermanent(tier)
        attack.cardId=original
        local restored,attackLook,attackResets=openPermanent(tier)
        for i,root in ipairs(cold)do
            local touched=i==changed
            assert(moved[i]==root and restored[i]==root)
            assert((skillLook[i]~=look[i])==touched and attackLook[i]==look[i],
                ('tier %s card %d appearance did not round-trip'):format(tier,i))
            assert(skillResets[i]==(touched and capacity or 0) and attackResets[i]==skillResets[i])
        end
    end
    retired=cold
end

assert(require('abyss_run').startCombat(host.run,'raven_adept_solo'))
host.run.combat=F.Combat.new(F.Data,{deck={'defend','defend','defend','defend','defend','defend'},enemies={'raven_adept'}})
host:refresh()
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

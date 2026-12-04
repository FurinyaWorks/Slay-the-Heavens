import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {prepareProductionInputs} from '../scripts/runtime-baseline/production-inputs.mjs';
import {luaTimeoutMs} from '../scripts/ci-timeout-policy.mjs';

function countNodes(node) {
  let n = 1;
  for (const child of node.children ?? []) n += countNodes(child);
  return n;
}

function findAll(nodes, predicate, trail = '') {
  const found = [];
  for (const node of nodes) {
    const path = trail ? `${trail}/${node.name}` : node.name;
    if (predicate(node, path)) found.push({path, node});
    found.push(...findAll(node.children ?? [], predicate, path));
  }
  return found;
}

test('inactive island build defaults and PC runtime deactivation with full reactivation fidelity', async t => {
  const dir = mkdtempSync(join(tmpdir(), 's109-inactive-islands-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));

  await prepareProductionInputs(dir);
  const layout = JSON.parse(readFileSync(join(dir, 'game-ui.json'), 'utf8'));
  const templates = JSON.parse(readFileSync(join(dir, 'game-ui-templates.json'), 'utf8'));

  // 1. Build-time checks: unused portrait groups, blockedPill, and relic tooltip start inactive.
  const portraitHosts = [
    ...findAll(layout.controls, (n, p) => p.endsWith('/stsReferenceBack/portraits')),
    ...findAll(templates, (n, p) => p.endsWith('/stsReferenceBack/portraits') || p === 'AbyssDeckBrowserBack/portraits'),
  ];
  assert.ok(portraitHosts.length >= 40, `expected >= 40 portrait hosts, got ${portraitHosts.length}`);
  for (const {path, node} of portraitHosts) {
    const attack = node.children.find(c => c.name === 'attack');
    const skill = node.children.find(c => c.name === 'skill');
    const power = node.children.find(c => c.name === 'power');
    assert.equal(attack.active, true, `${path}/attack should start active`);
    assert.equal(attack.visible, true, `${path}/attack should start visible`);
    assert.equal(skill.active, false, `${path}/skill should start inactive`);
    assert.equal(skill.visible, false, `${path}/skill should start hidden`);
    assert.equal(power.active, false, `${path}/power should start inactive`);
    assert.equal(power.visible, false, `${path}/power should start hidden`);
  }

  const blockedPills = [
    ...findAll(layout.controls, n => n.name === 'blockedPill'),
    ...findAll(templates, n => n.name === 'blockedPill'),
  ];
  assert.ok(blockedPills.length >= 40, `expected >= 40 blockedPill controls, got ${blockedPills.length}`);
  for (const {path, node} of blockedPills) {
    assert.equal(node.active, false, `${path} should start inactive`);
    assert.equal(node.visible, false, `${path} should start hidden`);
    assert.equal(countNodes(node), 5, `${path} should retain its 5-control geometry`);
  }

  const relicTips = findAll(layout.controls, (n, p) => p === 'stage/relicBar/tooltip');
  assert.equal(relicTips.length, 1);
  assert.equal(relicTips[0].node.active, false);
  assert.equal(relicTips[0].node.visible, false);
  assert.equal(countNodes(relicTips[0].node), 5);

  const [statusDismiss] = findAll(layout.controls, (_, path) => path === 'stage/battlePanel/statusDismiss');
  assert.equal(statusDismiss.node.focusable, false, 'actor-detail dismissal must stay out of focus navigation');

  // 2. Runtime PC verification: measure active counts at idle and prove every island reactivates cleanly.
  const luaPath = dir.replaceAll('\\', '/') + '/?.lua;src/lua/?.lua;';
  const harness = `
package.path = ${JSON.stringify(luaPath)} .. package.path
local F = dofile('tests/lua/support/game_ui_fixture.lua')
local GameUI = require('abyss_game_ui')
local CardSkin = require('abyss_card_skin')
local templates = require('abyss_ui_templates')
local templateNames = require('performance_templates')
local destroy = F.monsterActors().destroy

local function bindActiveSpec(c, spec)
  local init = true
  if spec and spec.active == false then init = false end
  c.active = init
  F.setEngineActive(c, init)
  function c:SetActive(v)
    assert(type(v) == 'boolean', 'SetActive requires boolean')
    self.active = v
    F.setEngineActive(self, v)
  end
  local byName = {}
  for _, chSpec in ipairs((spec and (spec.children or spec.controls)) or {}) do
    byName[chSpec.name] = chSpec
  end
  for name, child in pairs(c.children or {}) do
    bindActiveSpec(child, byName[name])
  end
end

local canvasSpec = {children = F.Layout}
local canvas = F.control(canvasSpec)
bindActiveSpec(canvas, canvasSpec)
local stage = assert(canvas:GetChild('stage'))
local host
local new = GameUI.new
GameUI.new = function(...) host = new(...); return host end
script = {object = canvas, GetParam = function(_, n) return n == 'nativeBgmEnabled' end, EnableUpdate = function(s, a) s.updating = a end}
Enum = {
  ImageSource = {StaticReference = 'static'},
  ImageType = {Basic = 'basic', Stretch = 'stretch'},
  ImageFillHorizontalType = {Right = 'right'},
  CursorEventType = {
    CursorClick = 'click', CursorDown = 'down', CursorUp = 'up',
    CursorDrag = 'drag', CursorEndDrag = 'endDrag', CursorEnter = 'enter', CursorExit = 'exit',
  },
  Device = {Mobile = 'mobile', MobileController = 'mobileController', KeyboardAndMouse = 'pc'},
}
local function color(r, g, b, a) return {r = r, g = g, b = b, a = a} end
Color = setmetatable({FromRGBA = color}, {__call = function(_, ...) return color(...) end})
local serial = 0
game = {
  IsTestPlay = function() return false end,
  GetUICanvasSize = function() return 1920, 1080 end,
  GetDevice = function() return 'pc' end,
  GetCursorUIPos = function() return 0, 0 end,
  InstantiateClientUIControl = function(index, parent)
    local name = assert(templateNames[index], 'unbound template ' .. tostring(index))
    local spec = assert(templates[name])
    local box = F.control(spec, parent)
    bindActiveSpec(box, spec)
    serial = serial + 1
    parent.children['clone_' .. serial] = box
    if box.kind == 'image' then
      function box:SetFillUnused() self.fill = nil end
      function box:SetFillHorizontal(side, amount) self.fill = {side, amount} end
    end
    return box
  end,
  DestroyClientUIControl = destroy,
  ServerSignal = function() return {SendSignal = function() end} end,
}

dofile('src/lua/abyss_ui.lua')
OnStart()
GameUI.new = new
host.seed = 42

local function ready()
  return script.updating and not host.disabled and not host.starting and not host.pageReveal:covered()
    and not host.battleUI.busy and not (host.prologue and host.prologue:covering())
end
local function settle(lim)
  for _ = 0, lim or 240 do if ready() then return end; OnUpdate(1/60) end
  error('failed to settle: ' .. tostring(host.mode))
end
local function click(panel, btn) assert(F.click(stage, panel, btn), panel .. '/' .. btn); settle() end
local function countActive(node, parentAct)
  if not node or node.alive == false then return 0, 0 end
  local act = (parentAct ~= false) and (node.active ~= false)
  local tot, a = 1, act and 1 or 0
  for _, ch in pairs(node.children or {}) do
    local ct, ca = countActive(ch, act)
    tot = tot + ct; a = a + ca
  end
  return tot, a
end
local function assertPortraitGroups(portraits, expectedKind, label)
  for _, kind in ipairs({'attack', 'skill', 'power'}) do
    local g = portraits:GetChild(kind)
    local wanted = kind == expectedKind
    assert(g.visible == wanted and g.active == wanted and g.activeInHierarchy == wanted,
      label .. ' portrait group mismatch for ' .. kind .. ': vis=' .. tostring(g.visible) .. ' act=' .. tostring(g.active))
  end
end

settle()
local bp = stage:GetChild('battlePanel')
local statusInfo = bp:GetChild('statusInfo')
local dragLayer = bp:GetChild('dragLayer')
local feedback = bp:GetChild('feedback')
local previewBack = stage:GetChild('mapPanel'):GetChild('previewBack')
local relicBar = stage:GetChild('relicBar')
local relicTip = relicBar:GetChild('tooltip')

-- Menu idle: all islands already inactive.
assert(not statusInfo.active and not dragLayer.active and not feedback.active and not previewBack.active and not relicTip.active,
  'islands must start inactive on menu')

-- Enter combat via Neow + map.
click('menuPanel', 'start')
if not host.characterSelection.info then click('characterPanel', 'traveler') end
click('characterPanel', 'confirm')
for _, o in ipairs({1, 2, 1}) do click('nodePanel', 'eventView/option' .. o) end
local first = assert(F.Nodes.available(host.run, host.map)[1])
local mapSlot
for i, id in pairs(host.mapUI.slots) do if id == first.id then mapSlot = i; break end end
click('mapPanel', 'node' .. assert(mapSlot))

-- Island 3a (idleFeedback): opening turn notice must activate feedback, then deactivate once settled.
local turnNotice = feedback:GetChild('v25TurnNotice')
assert(turnNotice.visible and feedback.active and feedback.activeInHierarchy,
  'opening turn notice must activate feedback overlay')
for _ = 1, 180 do OnUpdate(1/60) end
assert(not turnNotice.visible and not feedback.active and not feedback.activeInHierarchy,
  'idle feedback must deactivate after turn notice completes')

-- Prepare a 10-card hand containing attack, skill, and power cards.
local battle = assert(host.run.combat)
battle.hand[#battle.hand + 1] = {uid = 9001, cardId = 'inflame', upgraded = false}
F.Combat.draw(battle, 10 - #battle.hand)
assert(#battle.hand == 10, 'expected 10-card hand')
host.battleUI:render()

-- Assert all 7 islands are 0 active controls in steady idle 10-card PC combat.
local _, totalIdleActive = countActive(canvas, true)
assert(select(2, countActive(statusInfo, true)) == 0, 'statusInfo must be 0 active at idle')
assert(select(2, countActive(dragLayer, true)) == 0, 'dragLayer must be 0 active at idle')
assert(select(2, countActive(feedback, true)) == 0, 'feedback must be 0 active at idle')
assert(select(2, countActive(previewBack, true)) == 0, 'previewBack must be 0 active at idle')
assert(select(2, countActive(relicTip, true)) == 0, 'relicTooltip must be 0 active at idle')

-- Island 4 (pagedUnusedPortraitGroups) & Island 5 (pagedHiddenBlockedPill) on hand cards.
local seenTypes = {}
for i = 1, 10 do
  local card = bp:GetChild('card' .. i)
  local def = battle.catalog.cards[battle.hand[i].cardId]
  local kind = (def.type == 'attack' or def.type == 'skill' or def.type == 'power') and def.type or 'skill'
  seenTypes[kind] = true
  assertPortraitGroups(card:GetChild('stsReferenceBack'):GetChild('portraits'), kind, 'hand card ' .. i)
  local pill = card:GetChild('blockedPill')
  assert(not pill.visible and not pill.active and select(2, countActive(pill, true)) == 0,
    'hand card ' .. i .. ' blockedPill must be inactive')
end
assert(seenTypes.attack and seenTypes.skill and seenTypes.power, 'test hand must cover attack, skill, and power')

-- Island 1 (statusInfo): activates on actor detail and deactivates on dismiss.
local ui = host.battleUI
local statusDismiss = bp:GetChild('statusDismiss')
assert(ui:showStatus(0), 'showStatus(0) must open hero detail')
assert(statusInfo.visible and statusInfo.active and statusInfo.activeInHierarchy, 'statusInfo must reactivate when shown')
assert(statusInfo:GetChild('title').text ~= '', 'statusInfo must render hero title')
assert(statusDismiss.visible and statusDismiss.activeInHierarchy and statusDismiss.raycastTarget,
  'actor detail must expose the ground dismissal control')
assert(not statusInfo:GetChild('hit').visible and not statusInfo.disableCursorEventPassthrough,
  'actor detail must leave the modal hit hidden and allow cursor passthrough')
assert(F.click(stage, 'battlePanel', 'statusDismiss'), 'ground dismissal must consume the Host click')
assert(not statusInfo.visible and not statusInfo.active and not statusInfo.activeInHierarchy,
  'statusInfo must deactivate when dismissed')
assert(not statusDismiss.visible and not ui.info and not ui.selected and not ui.gesture and not ui.carry,
  'dismissal must leave no reader, card selection, or pointer capture')

-- Island 2 (dragLayer): activates on card drag and deactivates when drag ends.
local card1 = bp:GetChild('card1')
local card1Hit = card1:GetChild('hit')
local cx, cy = 960 + (card1.x or 0), 540 + (card1.y or 0)
card1Hit.listeners.down({touchId = 11, GetUIPos = function() return cx, cy end})
assert(ui.gesture and ui.gesture.uid == battle.hand[1].uid and ui.gesture.touch == 11,
  'the first card press after dismissal must own the capture')
card1Hit.listeners.drag({touchId = 11, GetUIPos = function() return cx, cy + 120 end})
assert(dragLayer.visible and dragLayer.active and dragLayer.activeInHierarchy,
  'dragLayer must reactivate during card drag')
assert(dragLayer:GetChild('hit').visible and dragLayer:GetChild('hit').activeInHierarchy,
  'dragLayer hit must be active during drag')
dragLayer:GetChild('hit').listeners.up({touchId = 11, GetUIPos = function() return 0, 0 end})
assert(not ui.gesture and not dragLayer.visible and not dragLayer.active and not dragLayer.activeInHierarchy,
  'dragLayer must deactivate after drag ends')

-- Island 3b (idleFeedback): reactivates during played card feedback & card flow, deactivates when idle.
local strikeSlot
for i, c in ipairs(battle.hand) do
  if c.cardId == 'strike' then strikeSlot = i; break end
end
assert(strikeSlot, 'expected strike in hand')
battle.energy = 5
local strikeUid, energyBefore = battle.hand[strikeSlot].uid, battle.energy
local strikeBox = bp:GetChild('card' .. strikeSlot)
local strikeHit = strikeBox:GetChild('hit')
local sx, sy = 960 + (strikeBox.x or 0), 540 + (strikeBox.y or 0)
strikeHit.listeners.down({touchId = 12, GetUIPos = function() return sx, sy end})
strikeHit.listeners.up({touchId = 12, GetUIPos = function() return sx, sy end})
strikeHit.click({touchId = 12, GetUIPos = function() return sx, sy end})
assert(ui.selected == strikeUid and not ui.gesture, 'the card tap must select Strike and release capture')
local surfaces = require('abyss_monster_surfaces').get(bp)
local enemyBox = assert(surfaces:find(battle.enemies[1].id))
local enemyHit = enemyBox:GetChild('hit')
local scale = require('abyss_viewport').scale(ui.canvasWidth, ui.canvasHeight)
local enemyEvent = {touchId = 13, GetUIPos = function()
  return ui.canvasWidth / 2 + (enemyBox.x + enemyHit.x) * scale,
         ui.canvasHeight / 2 + (enemyBox.y + enemyHit.y) * scale
end}
enemyHit.listeners.down(enemyEvent)
enemyHit.listeners.up(enemyEvent)
enemyHit.click(enemyEvent)
assert(host.battleUI.busy and feedback.active and feedback.activeInHierarchy,
  'feedback must reactivate during played card presentation')
settle()
assert(battle.energy == energyBefore - battle.catalog.cards.strike.cost, 'Strike must spend energy after dismissal')
for _, card in ipairs(battle.hand) do
  assert(card.uid ~= strikeUid, 'the played Strike must leave the hand')
end
for _ = 1, 120 do OnUpdate(1/60) end
assert(not host.battleUI.busy and not host.battleUI.feedback.cardFlow:busy()
  and not feedback.active and not feedback.activeInHierarchy,
  'feedback must deactivate once card play and trails finish')

-- Island 5b (blockedPill reactivation): reactivates when a non-battle blocked face is rendered, then deactivates.
local focusFace = stage:GetChild('deckPanel'):GetChild('cardFocus'):GetChild('face')
local focusPill = focusFace:GetChild('blockedPill')
assert(not focusPill.active and not focusPill.visible, 'cardFocus blockedPill starts inactive')
CardSkin.apply(focusFace, battle.catalog.cards.strike, {color = color}, {dim = true, blockReason = 'insufficient_energy'})
assert(focusPill.active and focusPill.activeInHierarchy and focusPill.visible,
  'blockedPill must reactivate when blocked pill is shown')
assert(focusFace:GetChild('blockedReason').text == '能量不足', 'blockedReason text must render')
CardSkin.apply(focusFace, battle.catalog.cards.strike, {color = color}, {dim = false})
assert(not focusPill.visible and not focusPill.active, 'blockedPill must deactivate when unblocked')

-- Island 4b (paged deck browser): unused portrait groups and blockedPill stay inactive across paged deck cards.
click('deckEntry', 'open')
local grid = stage:GetChild('deckPanel'):GetChild('pileGrid')
local checkedDeckCards = 0
for _, ch in pairs(grid.children or {}) do
  if ch.alive ~= false and ch.visible and ch.children and ch.children.face then
    checkedDeckCards = checkedDeckCards + 1
    local face = ch.children.face
    local pill = face:GetChild('blockedPill')
    assert(not pill.active and select(2, countActive(pill, true)) == 0, 'paged deck card blockedPill must be inactive')
    local back = face:GetChild('stsReferenceBack')
    local portraits = back:GetChild('portraits')
    if not portraits then
      for _, sub in pairs(back.children or {}) do
        if sub.children and sub.children.portraits then portraits = sub.children.portraits; break end
      end
    end
    assert(portraits, 'missing paged deck portraits')
    local activeGroups = 0
    for _, kind in ipairs({'attack', 'skill', 'power'}) do
      local g = portraits:GetChild(kind)
      assert(g.active == g.visible, 'paged deck portrait active must match visible')
      if g.active then activeGroups = activeGroups + 1 end
    end
    assert(activeGroups == 1, 'exactly one portrait group must be active per paged deck card')
  end
end
assert(checkedDeckCards > 0, 'expected paged deck cards')
click('deckPanel', 'pileReturn')

-- Island 6 (mapReturnFlag / mapPanel/previewBack): activates when route preview opens, deactivates on return.
assert(not previewBack.visible and not previewBack.active, 'previewBack must be inactive during combat')
local routeHit = bp:GetChild('topBar'):GetChild('battleRoute'):GetChild('hit')
routeHit.listeners.down({touchId = 21})
routeHit.listeners.up({touchId = 21})
assert(routeHit.click({touchId = 21}) and host.routeOpen, 'battleRoute must open map preview from combat')
settle()
assert(previewBack.visible and previewBack.active and previewBack.activeInHierarchy,
  'previewBack must reactivate when route preview is open')
assert(previewBack:GetChild('label').text == '返回战斗', 'previewBack caption must render')
local backHit = previewBack:GetChild('hit')
backHit.listeners.down({touchId = 22})
backHit.listeners.up({touchId = 22})
assert(backHit.click({touchId = 22}), 'previewBack click must return to combat')
settle()
assert(not host.routeOpen and not previewBack.visible and not previewBack.active and not previewBack.activeInHierarchy,
  'previewBack must deactivate when returning to combat')

-- Island 7 (relicTooltip): activates on relic hover enter, deactivates on hover exit.
assert(not relicTip.visible and not relicTip.active, 'relicTooltip must be inactive before hover')
local slot1Hit = relicBar:GetChild('slot1'):GetChild('hit')
assert(slot1Hit.listeners.enter(), 'relic slot1 hover enter must succeed')
assert(relicTip.visible and relicTip.active and relicTip.activeInHierarchy,
  'relicTooltip must reactivate on relic hover')
assert(relicTip:GetChild('name').text ~= '' and relicTip:GetChild('effect').text ~= '',
  'relicTooltip must render name and effect')
assert(slot1Hit.listeners.exit(), 'relic slot1 hover exit must succeed')
assert(not relicTip.visible and not relicTip.active and not relicTip.activeInHierarchy,
  'relicTooltip must deactivate on hover exit')

print('INACTIVE_ISLANDS_PASS totalIdleActive=' .. totalIdleActive .. ' checkedDeckCards=' .. checkedDeckCards)
`;
  const scriptPath = join(dir, 'inactive_islands_probe.lua');
  writeFileSync(scriptPath, harness);
  const require = createRequire(resolve('package.json'));
  const result = spawnSync(process.execPath, [
    require.resolve('fengari-node-cli/src/lua-cli.js'),
    '-e',
    `dofile(${JSON.stringify(scriptPath.replaceAll('\\', '/'))})`,
  ], {
    encoding: 'utf8',
    timeout: luaTimeoutMs.veryHeavy,
    maxBuffer: 4 * 1024 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(result.stderr, '', result.stderr);
  assert.match(result.stdout, /INACTIVE_ISLANDS_PASS totalIdleActive=\d+ checkedDeckCards=\d+/);
});

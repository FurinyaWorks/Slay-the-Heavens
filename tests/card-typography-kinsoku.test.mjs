import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { nativeTheme } from '../scripts/native-ui-theme.mjs';
import { officialAssetsTheme } from '../scripts/official-assets-layout.mjs';
import { cardTierGeometry } from '../scripts/sts-card-reference-profile.mjs';
import { buildUiTheme } from '../scripts/build-ui-theme.mjs';
import { luaString } from '../scripts/build-lua-data.mjs';
import { runLua } from '../scripts/test-lua.mjs';

test('CardDisplay.writeBody and writeFocusedBody enforce CJK kinsoku without orphan punctuation across all Geo, Ineffa, Status and Curse cards', t => {
  const base = resolve('.artifacts/test-tmp');
  mkdirSync(base, { recursive: true });
  const dir = mkdtempSync(join(base, 'card-typography-kinsoku-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const theme = officialAssetsTheme(nativeTheme, { includeEnemyLowCostArt: false });
  theme.officialAssets.stsCardReference.geometry = cardTierGeometry('A');
  theme.officialAssets.stsCardReference.geometryByTier = {
    A: cardTierGeometry('A'),
    B: cardTierGeometry('B'),
    C: cardTierGeometry('C'),
  };
  const themeJsonPath = join(dir, 'theme.json');
  writeFileSync(themeJsonPath, JSON.stringify(theme), 'utf8');
  buildUiTheme(themeJsonPath, 'data', join(dir, 'abyss_theme.lua'));

  const luaScriptPath = join(dir, 'verify_kinsoku.lua');
  writeFileSync(
    luaScriptPath,
    `package.path = ${luaString(dir.replaceAll('\\', '/') + '/?.lua;build/lua/?.lua;src/lua/?.lua;')} .. package.path
local Data = require('abyss_data')
local Presentation = require('abyss_presentation')
local Theme = require('abyss_theme')
local Display = require('abyss_card_display')
local Profiles = require('abyss_character_profiles')
local CharacterPresentation = require('abyss_character_presentation')

local CLOSING = {
  ['，']=true, ['。']=true, ['、']=true, ['；']=true, ['：']=true, ['）']=true, ['」']=true,
  ['！']=true, ['？']=true, ['》']=true, ['』']=true, ['】']=true, ['”']=true, ['’']=true,
  ['％']=true, ['↑']=true, ['↓']=true,
  [',']=true, ['.']=true, [')']=true, [';']=true, [':']=true, ['!']=true, ['?']=true, ['%']=true,
}
local OPENING = {
  ['（']=true, ['「']=true, ['《']=true, ['『']=true, ['【']=true, ['“']=true, ['‘']=true, ['(']=true,
}

local function utf8Chars(s)
  local out = {}
  for ch in s:gmatch('[%z\\1-\\127\\194-\\244][\\128-\\191]*') do out[#out + 1] = ch end
  return out
end

local function charUnits(ch)
  if #ch > 1 then return 1.0 end
  if ch == '%' then return 0.95 end
  if ch:match('[ilI.,:;! ]') then return 0.35 end
  if ch:match('[MW]') then return 0.9 end
  return 0.65
end

local function wrapNaive(text, fontSize, boxW)
  local plain = text:gsub('<[^>]+>', '')
  local lines = {}
  local start = 1
  while true do
    local nl = plain:find('\\n', start, true)
    local para = nl and plain:sub(start, nl - 1) or plain:sub(start)
    if para == '' then
      lines[#lines + 1] = ''
    else
      local cur, used = '', 0
      for _, ch in ipairs(utf8Chars(para)) do
        local adv = charUnits(ch) * fontSize
        if used > 0 and used + adv > boxW + 1e-6 then
          lines[#lines + 1] = cur
          if ch == ' ' then cur, used = '', 0 else cur, used = ch, adv end
        else
          cur = cur .. ch
          used = used + adv
        end
      end
      if cur ~= '' or #lines == 0 then lines[#lines + 1] = cur end
    end
    if not nl then break end
    start = nl + 1
  end
  return lines
end

local function splitLines(text)
  local plain = text:gsub('<[^>]+>', '')
  local lines, start = {}, 1
  while true do
    local nl = plain:find('\\n', start, true)
    lines[#lines + 1] = nl and plain:sub(start, nl - 1) or plain:sub(start)
    if not nl then break end
    start = nl + 1
  end
  return lines
end

local function assertRichTagsClean(text, tag)
  assert(not text:find('{effects%.') and not text:find('{expungerHits}', 1, true), tag .. ': unexpanded template token')
  assert(not text:find('<[^>]*\\n[^>]*>'), tag .. ': broken rich tag syntax across newline')
  local opens, closes = 0, 0
  for _ in text:gmatch('<color=#[0-9A-Fa-f]+>') do opens = opens + 1 end
  for _ in text:gmatch('</color>') do closes = closes + 1 end
  assert(opens == closes, tag .. ': mismatched color tags ' .. opens .. '/' .. closes)
  for span in text:gmatch('<color=#[0-9A-Fa-f]+>.-</color>') do
    assert(not span:find('\\n', 1, true), tag .. ': newline inside color span: ' .. span)
  end
end

local function assertKinsokuClean(outText, rawText, fontSize, boxW, boxH, tag)
  assertRichTagsClean(outText, tag)
  local canonicalRaw = rawText:gsub('<[^>]+>', ''):gsub('%s+', '')
  local canonicalOut = outText:gsub('<[^>]+>', ''):gsub('%s+', '')
  assert(canonicalRaw == canonicalOut, tag .. ': non-whitespace copy changed: ' .. canonicalOut .. ' vs ' .. canonicalRaw)

  local explicitLines = splitLines(outText)
  local naiveLines = wrapNaive(outText, fontSize, boxW)
  assert(#naiveLines == #explicitLines,
    tag .. ': naive wrap re-wrapped explicit line (' .. #explicitLines .. ' -> ' .. #naiveLines .. '): ' .. outText)
  local lineScale = Theme.layout.card.reading.lineScale
  assert(#naiveLines * fontSize * lineScale <= boxH + 0.01,
    tag .. ': wrapped lines exceed boxH (' .. (#naiveLines * fontSize * lineScale) .. ' > ' .. boxH .. ')')

  for i, ln in ipairs(naiveLines) do
    local chars = utf8Chars(ln)
    assert(not ln:find('^ ') and not ln:find(' $'), tag .. ': leading/trailing space on line ' .. i .. ': "' .. ln .. '"')
    if i > 1 and #chars > 0 then
      assert(not CLOSING[chars[1]], tag .. ': orphan line-start punctuation "' .. chars[1] .. '" on line ' .. i .. ': ' .. ln)
    end
    if i < #naiveLines and #chars > 0 then
      assert(not OPENING[chars[#chars]], tag .. ': trailing opening punctuation "' .. chars[#chars] .. '" on line ' .. i .. ': ' .. ln)
    end
  end
  return naiveLines
end

local function makeMockFace()
  local methods = {}
  function methods:GetChild(name) return self.children[name] end
  function methods:GetChildren()
    local out = {}
    for _, v in pairs(self.children) do out[#out + 1] = v end
    return out
  end
  function methods:SetVisible(v) self.visible = v; return true end
  function methods:SetAnchoredPosition(x, y) self.pos = {x, y}; return true end
  function methods:SetSizeDelta(w, h) self.size = {w, h}; self.sizeDeltaX = w; self.sizeDeltaY = h; return true end
  function methods:SetLocalScale(x, y, z) self.scale = {x, y, z}; return true end
  local function node(name)
    return setmetatable({name = name, alive = true, visible = true, children = {}, pos = {0, 0}, size = {120, 76}, scale = {1, 1, 1}}, {__index = methods})
  end
  local face = node('card')
  local chrome = node('stsReferenceChrome')
  chrome.children.frame = node('frame')
  chrome.children.plaqueFaceA = node('plaqueFaceA')
  face.children.stsReferenceChrome = chrome
  local back = node('stsReferenceBack')
  back.children.portraits = node('portraits')
  face.children.stsReferenceBack = back
  face.children.type = node('type')
  face.children.art = node('art')
  local samples = node('artSamples')
  samples.sizeDeltaX, samples.sizeDeltaY = 120, 82
  face.children.artSamples = samples
  local body = node('description')
  face.children.description = body
  return face, body
end

local function makePreview(card, mode)
  local preview = {}
  if not card.effects then return preview end
  for idx, eff in ipairs(card.effects) do
    if type(eff.value) == 'number' then
      local val = eff.value
      if mode == 'buffed' then val = val + 3
      elseif mode == 'debuffed' then
        val = math.max(0, math.floor(val * 0.75))
        if val == eff.value and val > 0 then val = val - 1 end
      end
      preview[idx] = {op = eff.op, low = val, high = val}
    elseif eff.op == 'damageEqualToBlock' then
      local blk = mode == 'buffed' and 24 or (mode == 'debuffed' and 5 or 12)
      preview[idx] = {op = eff.op, low = blk, high = blk}
    elseif eff.op == 'conditional' and eff['then'] then
      local branch = {}
      for cidx, ceff in ipairs(eff['then']) do
        if type(ceff.value) == 'number' then
          local val = ceff.value
          if mode == 'buffed' then val = val + 3 elseif mode == 'debuffed' then val = math.max(0, val - 1) end
          branch[cidx] = {op = ceff.op, low = val, high = val}
        end
      end
      preview[idx] = {op = eff.op, ['then'] = branch}
    end
  end
  return preview
end

local variantsChecked, uniqueCards = 0, 0
local electrodynamicsLines = {}

local function checkCard(card, disp)
  uniqueCards = uniqueCards + 1
  local modes = {'permanent'}
  if disp.combatText or disp.upgradeCombatText or card.id == 'body_slam' then
    modes[#modes + 1] = 'buffed'
    modes[#modes + 1] = 'debuffed'
  end
  for _, upgraded in ipairs({false, true}) do
    local def = {}
    for k, v in pairs(card) do def[k] = v end
    if upgraded and card.upgrade then
      for k, v in pairs(card.upgrade) do def[k] = v end
    end
    local inst = {id = card.id, upgraded = upgraded}
    for _, mode in ipairs(modes) do
      local rawText = mode == 'permanent'
        and Display.permanentText(disp, def, inst)
        or Display.combatText(disp, def, inst, makePreview(def, mode))
      local face, body = makeMockFace()
      local fits = Display.writeBody(body, rawText, face)
      local tag = card.id .. (upgraded and '+' or '') .. '[' .. mode .. ']'
      assert(fits and not Display.bodyOverflows(body), tag .. ': writeBody overflowed')
      assert(body.fontSize >= Theme.font.minimum, tag .. ': fontSize below minimum')
      local lines = assertKinsokuClean(body.text, rawText, body.fontSize, body.size[1], body.size[2], tag)
      if card.id == 'electrodynamics' and mode == 'permanent' then
        electrodynamicsLines[upgraded and 'upgraded' or 'base'] = lines
      end
      variantsChecked = variantsChecked + 1
    end
  end
end

local seen = {}
for _, card in ipairs(Data.cards.cards) do
  local disp = Presentation[card.id]
  if disp then
    seen[card.id] = true
    checkCard(card, disp)
  end
end

local defectData = Profiles.prepare(Data, 'defect')
local defectPres = CharacterPresentation.prepare(Presentation, defectData)
for _, card in ipairs(defectData.cards.cards) do
  if not seen[card.id] then
    local disp = defectPres[card.id]
    if disp then
      seen[card.id] = true
      checkCard(card, disp)
    end
  end
end

assert(uniqueCards == 167, 'expected 167 unique cards (Geo + Ineffa + Status/Curse), got ' .. uniqueCards)
assert(variantsChecked == 650, 'expected 650 card variants, got ' .. variantsChecked)

-- Explicit electrodynamics check: 4 clean lines, ends with "闪电球。", zero orphan period
assert(electrodynamicsLines.base and #electrodynamicsLines.base == 4 and electrodynamicsLines.base[4] == '闪电球。',
  'electrodynamics base line layout regressed')
assert(electrodynamicsLines.upgraded and #electrodynamicsLines.upgraded == 4 and electrodynamicsLines.upgraded[4] == '闪电球。',
  'electrodynamics upgraded line layout regressed')

-- Multi-atom <color=...> span wrapping must close and reopen cleanly across explicit line breaks
local colored = '<color=#E8C56E>每次打出攻击牌，获得2点格挡。</color>'
local wrappedColor = Display.wrapBody(colored, 120, 14)
assert(wrappedColor:find('\\n', 1, true), 'expected multi-line wrap for long colored span')
assertKinsokuClean(wrappedColor, colored, 14, 120, 76, 'multi_atom_color')

-- Focused detail body writer must also emit kinsoku-safe lines and preserve color tags
local longFocused = string.rep('自己的回合开始时，保留已有格挡。', 5) .. '<color=#7DC77A>9↑</color>点。'
local focusFace, focusBody = makeMockFace()
local focusFits = Display.writeFocusedBody(focusBody, longFocused, focusFace)
assert(focusFits and not Display.bodyOverflows(focusBody), 'focused body should fit')
assertKinsokuClean(focusBody.text, longFocused, focusBody.fontSize, focusBody.size[1], focusBody.size[2], 'focused_body')

print('CARD_TYPOGRAPHY_KINSOKU_PASS cards=' .. uniqueCards .. ' variants=' .. variantsChecked)
`,
    'utf8'
  );

  const result = runLua(luaScriptPath, { timeout: 30000 });
  assert.equal(result.status, 0, `${result.stderr}\n${result.stdout}`);
  assert.match(result.stdout, /CARD_TYPOGRAPHY_KINSOKU_PASS cards=167 variants=650/);
});

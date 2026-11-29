import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUI } from '../scripts/build-ui.mjs';
import { gameLayout, resultStats } from '../scripts/game-ui-layout.mjs';
import { runLua } from '../scripts/test-lua.mjs';
import { nativeTheme } from '../scripts/native-ui-theme.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import narrativeCopy from '../data/presentation/narrative.zh-CN.json' with { type: 'json' };

test('closed pile remembers its page without keeping the retired battle', () => {
  const result = runLua('tests/lua/support/hotfix_aud08_pile_bookmark.lua');
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /AUD08_PILE_BOOKMARK_PASS/);
});

test('deck HUD rejects stale native touches across ownership changes', () => {
  const result = runLua('tests/lua/support/hotfix_aud11_deck_input.lua');
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /AUD11_DECK_INPUT_PASS/);
});

test('composed native tree has exactly one menu, battle, map and node panel', () => {
  const layout = gameLayout();
  assert.equal(layout.script, 'abyss_ui');
  assert.deepEqual(layout.controls.map(control => control.name).sort(), ['battlePanel', 'cardKeywordTip', 'characterPanel', 'choicePanel', 'combatRewards', 'deckEntry', 'deckPanel', 'exitEntry', 'exitPanel', 'mapPanel', 'menuPanel', 'nodePanel', 'officialBattleBackdrop', 'pageReveal', 'potionEntry', 'potionPanel', 'prologuePanel', 'relicBar', 'relicEntry', 'relicPanel', 'runMenu', 'victoryEasterEgg']);
  for (const control of layout.controls.filter(control => !['menuPanel', 'exitEntry'].includes(control.name))) {
    assert.equal(control.visible, false, `${control.name} must not bleed through during startup`);
  }
  const keywordTip = layout.controls.find(control => control.name === 'cardKeywordTip');
  assert.equal(keywordTip.kind, 'container');
  assert.deepEqual(keywordTip.children.map(control => [control.name, control.kind, control.raycastTarget]),
    [['border', 'image', false], ['plate', 'image', false], ['copy', 'text', false]],
    'one display-only keyword tip must not block native card input');
  assert.equal(keywordTip.children.find(control => control.name === 'copy').text.content, '',
    'keyword copy starts empty until the runtime supplies a card');
  const backdrop = layout.controls.find(control => control.name === 'officialBattleBackdrop');
  assert.equal(backdrop.kind, 'container');
  assert.deepEqual(backdrop.size, nativeTheme.canvas.base);
  assert.equal(layout.controls[0], backdrop, 'official artwork stays behind every interactive page');
  assert.deepEqual(backdrop.children.map(control => control.name), ['act1_1', 'act1_2', 'act1_3', 'act2_1', 'act2_2', 'act2_3', 'boss1', 'boss2', 'readabilityVeil']);
  for (const control of backdrop.children) {
    assert.equal(control.kind, 'image', 'backgrounds must not intercept page input');
    assert.notEqual(control.focusable, true);
    if (control.name !== 'readabilityVeil') assert.equal(control.visible, false);
  }
  const egg = layout.controls.find(control => control.name === 'victoryEasterEgg');
  assert.equal(egg.isolateNavigation, undefined);
  const blocker = egg.children.find(control => control.name === 'blocker');
  assert.equal(blocker.kind, 'cursorArea');
  assert.deepEqual(blocker.size, nativeTheme.canvas.base);
  assert.equal(blocker.focusable, false);
  assert.equal(egg.children.find(control => control.name === 'close').children.find(control => control.name === 'hit').kind, 'cursorArea');
  const result = layout.controls.find(control => control.name === 'menuPanel').children.find(control => control.name === 'result');
  assert.equal(result.children.find(control => control.name === 'viewEasterEgg').visible, false, 'victory action starts unavailable');
});

test('title carries no version label (Pan 2026-10-31: 首页版本号砍掉) and no custom announcement', () => {
  const theme = structuredClone(nativeTheme);
  const layout = gameLayout(theme), menu = layout.controls.find(control => control.name === 'menuPanel');
  assert.equal(menu.children.some(control => control.name === 'codeVersion'), false);
  assert.equal(menu.children.some(control => control.name === 'releaseNotes'), false);
  assert.equal(layout.controls.some(control => control.name === 'releaseNotesPanel'), false);
});

test('menu and result follow the approved win.png composition inside the safe area', () => {
  const theme = nativeTheme, layout = theme.layout.nativeMenu;
  const menu = gameLayout().controls.find(control => control.name === 'menuPanel').children;
  const find = (list, name) => list.find(control => control.name === name);
  assert.equal(find(menu, 'title').text.content, '杀戮原塔2');
  const result = find(menu, 'result');
  assert.equal(result.visible, false, 'result cells must not bleed into the main menu');
  assert.deepEqual(resultStats.map(key => find(result.children, `stat_${key}`).position[0]),
    [0, 1, 2, 3].map(i => layout.stats.origin[0] + i * layout.stats.step));
  // Primary restart is gold-filled with dark ink; settlement is the outlined secondary action.
  const start = find(menu, 'start'), settle = find(menu, 'settle');
  assert.equal(find(start.children, 'plate').colour, theme.color.gold);
  assert.equal(find(start.children, 'label').text.colour, theme.color.textOnLight);
  assert.equal(find(settle.children, 'border').colour, theme.color.gold);
  assert.deepEqual(start.size, layout.resultRestart.slice(2));
  // Top-down hierarchy: emblem > title > subtitle > stats > detail > buttons > status, all in the safe area.
  const order = [layout.emblem, layout.title, layout.subtitle, [0, layout.stats.origin[1]], layout.detail, layout.settle, layout.status];
  for (let i = 1; i < order.length; i++) assert.ok(order[i][1] < order[i - 1][1]);
  const [w, h] = theme.canvas.base, { x, y } = theme.canvas.safe;
  for (const frame of [layout.emblem, layout.title, layout.status, layout.start, layout.resultRestart, layout.settle]) {
    assert.ok(Math.abs(frame[0]) + frame[2] / 2 <= w / 2 - x && Math.abs(frame[1]) + frame[3] / 2 <= h / 2 - y);
  }
});

test('result settlement button starts hidden and uses the approved two-button placement', () => {
  const menu = gameLayout().controls.find(control => control.name === 'menuPanel');
  const settle = menu.children.find(control => control.name === 'settle');
  const restart = nativeTheme.layout.nativeMenu.resultRestart;
  assert.equal(settle.visible, false);
  assert.deepEqual(settle.position, nativeTheme.layout.nativeMenu.settle.slice(0, 2));
  assert.ok(restart[0] + restart[2] / 2 < settle.position[0] - settle.size[0] / 2);
  assert.equal(settle.children.find(control => control.name === 'label').text.content, '结束并结算');
  for (const state of ['normal', 'selected', 'disabled']) assert.ok(settle.children.find(control => control.name === state));
});

test('generated Chinese display and native tree exercise the real game entry and run controllers', () => {
  buildUI();
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
  const narrative = readFileSync('build/lua/abyss_narrative.lua', 'utf8');
  assert.ok(narrative.includes(`["codeVersion"]="v${version}"`));
  assert.doesNotMatch(narrative, /releaseNotes|sourceCommit|sourceDirty/,
    'runtime presentation carries only the current version, not announcement history or development identity');
  // Each real-tree fixture retains its bounded runner deadline and all cases.
  const scripts = [
    ['tests/lua/game_ui.lua', /^LUA_GAME_UI_PASS 16$/m],
    ['tests/lua/game_ui_deck.lua', /^LUA_GAME_UI_DECK_PASS 6$/m],
    ['tests/lua/game_ui_prologue.lua',
      /^ok prologue 14 - transition stays silent on entry, completion and cancellation\r?\nLUA_GAME_UI_PROLOGUE_PASS 14$/m],
  ];
  const output = scripts.map(([script, marker]) => {
    const result = runLua(script);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.match(result.stdout, marker);
    return result.stdout;
  }).join('\n');
  const previews = Object.fromEntries(output.split(/\r?\n/).filter(line => line.startsWith('LORE_PREVIEW\t'))
    .map(line => { const [, name, text] = line.split('\t'); return [name, text.replaceAll('\\n', '\n')]; }));
  const { nativeMenu: menu } = nativeTheme.layout, { font: size } = nativeTheme;
  // Each line is checked against the control that actually displays it.
  assert.equal(previews.menu, '', 'the start screen has no route or control instructions');
  const targets = { victory: [menu.subtitle, size.body], defeat: [menu.subtitle, size.body],
    settlementError: [menu.status, size.small] };
  for (const [name, [frame, font]] of Object.entries(targets)) {
    assert.ok(previews[name], `missing actual controller output for ${name}`);
    // Conservative local budget: one full font-size per codepoint, no auto-shrink.
    const lines = previews[name].split('\n');
    const rows = lines.reduce((sum, line) => sum + Math.max(1, Math.ceil([...line].length * font / frame[2])), 0);
    assert.ok(rows * nativeTheme.layout.nativeText.lineHeight <= frame[3], `${name} overflows its existing control`);
  }
  writeFileSync('build/lore-preview.json', JSON.stringify(previews, null, 2) + '\n');
});

test('the game name appears only on the title screen; other pages name their own scene', () => {
  const layout = gameLayout();
  const named = [];
  const walk = (list, path) => { for (const control of list) {
    const here = path + '/' + control.name;
    if (control.text?.content?.includes('杀戮原塔')) named.push(here);
    walk(control.children ?? [], here);
  } };
  walk(layout.controls, '');
  assert.deepEqual(named, ['/menuPanel/title']);
  const battleTitle = layout.controls.find(c => c.name === 'battlePanel').children.find(c => c.name === 'title');
  assert.equal(battleTitle.text.content, '战斗');
});

test('cinematic and merchant controls stay inside the phone safe area and clear of shop goods', () => {
  const theme = nativeTheme, [w, h] = theme.canvas.base, { x, y } = theme.canvas.safe;
  const { prologue, merchant, nativeNode: node } = theme.layout;
  const inside = ([cx, cy, cw, ch]) => Math.abs(cx) + cw / 2 <= w / 2 - x && Math.abs(cy) + ch / 2 <= h / 2 - y;
  for (const frame of [prologue.seal, prologue.title, prologue.line, merchant.frame, merchant.box, merchant.portrait, merchant.name, merchant.line])
    assert.ok(inside(frame), JSON.stringify(frame));
  const reveal = gameLayout().controls.find(c => c.name === 'pageReveal');
  const subtitle = reveal.children.find(c => c.name === 'subtitle');
  assert.deepEqual(subtitle.position, [0, 0]);
  assert.ok(inside([...subtitle.position, ...subtitle.size]));
  assert.equal(subtitle.visible, false);
  assert.equal(subtitle.raycastTarget, false);
  assert.equal(subtitle.text.outline, false);
  assert.equal(subtitle.text.align, 'centre');
  assert.equal(subtitle.text.valign, 'middle');
  assert.ok([...narrativeCopy.flow.bossEntrance.full].length * subtitle.text.fontSize <= subtitle.size[0]);
  // The compact dialogue sits below the goods. Check both axes: colorless
  // prices can share its vertical band while remaining to its left.
  const top = (f) => f[1] + f[3] / 2, bottom = (f) => f[1] - f[3] / 2;
  const prices=[...node.shop.relics.columns.map(cx=>[cx,node.shop.relics.priceY,...node.price.size]),
    ...node.shop.potions.columns.map(cx=>[cx,node.shop.potions.priceY,...node.price.size]),
    [node.shop.removal[0],node.shop.removalPriceY,...node.price.size]];
  for (const price of prices) {
    for (const frame of [merchant.frame, merchant.box, merchant.portrait, merchant.name, merchant.line])
      assert.ok(top(frame)<=bottom(price) || frame[0]+frame[2]/2<=price[0]-price[2]/2 ||
        frame[0]-frame[2]/2>=price[0]+price[2]/2, JSON.stringify(frame));
  }
  assert.ok(merchant.box[0] - merchant.box[2] / 2 > node.back[0] + node.back[2] / 2);
  assert.ok(merchant.box[0] + merchant.box[2] / 2 < node.confirm[0] - node.confirm[2] / 2);
  const opening=gameLayout().controls.find(c=>c.name==='prologuePanel');
  const count=c=>1+(c.children??[]).reduce((n,c)=>n+count(c),0);
  assert.equal(count(opening),112,'reference composition has a fixed bounded native budget');
  assert.deepEqual(opening.children.map(c=>c.name),['scene','fade','blocker']);
  const scene=opening.children[0],seal=scene.children.find(c=>c.name==='seal');
  assert.equal(seal.children.reduce((n,g)=>n+g.children.length,0),95,'retains the actual Liyue emblem geometry');
  assert.equal(prologue.hold,undefined,'no fixed loading-screen hold');
  assert.equal(prologue.elementStep,0.12,'short interpolation of completed stages');
  assert.equal(opening.children.at(-1).focusable,false);
});

test('opening completion waits for the native destination without reading unrelated resources',()=>{
  const result=runLua('tests/lua/game_ui_prologue_readiness.lua');
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/LUA_OPENING_NATIVE_READINESS_PASS/);
});

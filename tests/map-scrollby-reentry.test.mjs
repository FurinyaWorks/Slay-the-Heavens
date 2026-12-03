import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync, unlinkSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { runLua } from '../scripts/test-lua.mjs';
import { buildUI } from '../scripts/build-ui.mjs';
import { buildLuaData, luaString, toLua } from '../scripts/build-lua-data.mjs';
import { applyV25MapLayout } from '../scripts/v25-map-layout.mjs';
import { nativeTheme } from '../scripts/native-ui-theme.mjs';

const require = createRequire(import.meta.url);

test('map scrollBy / post-closeExit reentry guards stop stale SetVisible storms across all paths', () => {
  const result = runLua('tests/lua/map_scrollby_reentry.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^MAP_SCROLLBY_REENTRY_PASS 9$/m);
});

test('negative control: unguarded map render reproduces hundreds of stale SetVisible calls after closeExit', () => {
  const source = readFileSync('src/lua/abyss_map_ui.lua', 'utf8').replaceAll('\r\n', '\n');
  const anchor = 'local function active() return renderStill(epoch, ownerMap, wasVisible, wasRootVisible) end';
  assert.equal(source.split(anchor).length - 1, 1, 'exact renderStill guard anchor required');
  const mutant = source.replace(anchor, 'local function active() return true end');
  const entry = join(tmpdir(), `map-scrollby-mutant-${randomUUID()}.lua`);
  writeFileSync(
    entry,
    `package.preload.abyss_map_ui=assert(load(${luaString(mutant)},'@map-scrollby-mutant'))\ndofile('tests/lua/map_scrollby_reentry.lua')\n`
  );
  try {
    const result = runLua(entry);
    assert.notEqual(result.status, 0, 'unguarded mutant must fail the stale SetVisible assertion');
    assert.match(result.stdout + result.stderr, /stale SetVisible after closeExit from header: (\d+)/);
    const count = Number((result.stdout + result.stderr).match(/stale SetVisible after closeExit from header: (\d+)/)[1]);
    assert.ok(count >= 150, `expected hundreds of stale SetVisible calls without guard, got ${count}`);
  } finally {
    unlinkSync(entry);
  }
});

test('V25 fitted Boss route and Boss ink reentry abort immediately without corrupting ink cache', (t) => {
  const parent = resolve('.artifacts/test-tmp');
  mkdirSync(parent, { recursive: true });
  const directory = mkdtempSync(join(parent, 'map-boss-reentry-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  buildLuaData('data', join(directory, 'abyss_data.lua'));
  buildUI(directory, undefined, { v25BattleChrome: true });
  const layout = JSON.parse(readFileSync(join(directory, 'game-ui.json'), 'utf8'));
  const panel = layout.controls.find(c => c.name === 'stage').children.find(c => c.name === 'mapPanel');
  if (!panel.children.some(c => c.name === 'v25MapPaper')) applyV25MapLayout(layout, nativeTheme);
  writeFileSync(join(directory, 'abyss_ui_layout.lua'), 'return ' + toLua(layout.controls));
  const modules = readdirSync(directory).filter(n => n.endsWith('.lua')).map(n => n.slice(0, -4));
  const body = `package.path=${luaString(directory.replaceAll('\\', '/') + '/?.lua;src/lua/?.lua')}
for _,name in ipairs(${toLua(modules)}) do package.preload[name]=assert(loadfile(${luaString(directory.replaceAll('\\', '/'))}..'/'..name..'.lua')) end
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local cursor={CursorDown='down',CursorUp='up',CursorExit='exit',CursorEndDrag='endDrag'}
local h,r=F.fixture(nil,nil,nil,cursor);assert(F.start(h))
h.run.bossInitialization={bossList={'Slime Boss'}}
assert(Run.startCombat(h.run,'raven_adept_solo'));h:refresh()
assert(h:openMenu())
local mapBtn=r:GetChild('runMenu'):GetChild('map'):GetChild('hit')
mapBtn.listeners.down({touchId=1});mapBtn.listeners.up({touchId=1});assert(mapBtn.click({touchId=1}))
local mapPanel=r:GetChild('mapPanel')
local bossHost=mapPanel:GetChild('bossViewport'):GetChild('bossInkHost')
local tracking,stale=false,0
local function wrap(node)
  local orig=node.SetVisible
  if type(orig)=='function' then
    node.SetVisible=function(self,v) if tracking then stale=stale+1 end; return orig(self,v) end
  end
  for _,c in pairs(node.children or {}) do wrap(c) end
end
wrap(mapPanel)
-- Reenter closeExit on ink00 while scrolling to the Boss floor
local ink0=bossHost:GetChild('ink00')
local origInk=ink0.SetVisible
local reentered=false
ink0.SetVisible=function(self,v)
  origInk(self,v)
  if not reentered then
    reentered=true
    assert(h:closeExit())
    tracking=true
  end
end
h.mapUI:scrollBy(99999)
tracking=false
assert(reentered and not h.routeOpen and not h.mapUI.visible and not mapPanel.visible)
assert(stale==0,'Boss ink reentry emitted stale SetVisible: '..stale)
-- Reopen and scroll to Boss again: ink cache must NOT be falsely primed by aborted paint
ink0.SetVisible=origInk
assert(h:openMenu())
mapBtn.listeners.down({touchId=2});mapBtn.listeners.up({touchId=2});assert(mapBtn.click({touchId=2}))
assert(h.mapUI:scrollBy(99999))
assert(bossHost.visible and bossHost:GetChild('ink00').visible,'reopened Boss art failed to paint after aborted render')
-- Now test fitted Boss route overflow dash SetSizeDelta reentry + cleanup on reopen
local Layout=require('abyss_map_layout')
local origShared=Layout.bossRoute.sharedSlots
Layout.bossRoute.sharedSlots=1
assert(h.mapUI:setScroll(0))
assert(h.mapUI:scrollBy(99999))
local overflow=mapPanel:GetChild('bossRouteOverflow')
local visDashes={}
for i=1,60 do
  local d=overflow:GetChild('dash'..i)
  if not d then break end
  if d.visible then visDashes[#visDashes+1]=d end
end
assert(#visDashes>=2,'expected at least 2 visible Boss route overflow dashes at Boss scroll, got '..#visDashes)
local dash1,dash2=visDashes[1],visDashes[2]
assert(h.mapUI:setScroll(0))
assert(not dash1.visible and not dash2.visible,'overflow dashes must start hidden at scroll 0')
local origDash2Size=dash2.SetSizeDelta
local dashReentered=false
dash2.SetSizeDelta=function(self,w,hh)
  origDash2Size(self,w,hh)
  if not dashReentered then
    dashReentered=true
    assert(h:closeExit())
    tracking=true
  end
end
h.mapUI:scrollBy(99999)
tracking=false
dash2.SetSizeDelta=origDash2Size
assert(dashReentered,'expected dash2 SetSizeDelta reentry to fire')
assert(not h.routeOpen and not h.mapUI.visible,'closeExit must hide map')
assert(not dash2.visible,'interrupted overflow dash2 must not be shown after closeExit reentry')
assert(stale==0,'Boss route overflow dash reentry emitted stale SetVisible: '..stale)
assert(dash1.visible,'expected dash1 to have been shown before dash2 interrupted')
-- Reopen at scroll 0 (away from Boss): dash1 must be cleaned up by finishRoutes
assert(h:openMenu())
mapBtn.listeners.down({touchId=3});mapBtn.listeners.up({touchId=3});assert(mapBtn.click({touchId=3}))
assert(h.mapUI:setScroll(0))
assert(not dash1.visible and not dash2.visible,'aborted overflow dash1 leaked visible on next render')
Layout.bossRoute.sharedSlots=origShared
print('MAP_BOSS_REENTRY_PASS')
`;
  const run = spawnSync(process.execPath, [require.resolve('fengari-node-cli/src/lua-cli.js'), '-e', body], {
    encoding: 'utf8',
    maxBuffer: 2 * 1024 * 1024,
    env: {
      ...process.env,
      LUA_PATH: directory.replaceAll('\\', '/') + '/?.lua;./src/lua/?.lua',
      LUA_PATH_5_3: directory.replaceAll('\\', '/') + '/?.lua;./src/lua/?.lua',
      LUA_INIT: '',
      LUA_INIT_5_3: '',
    },
  });
  assert.equal(run.status, 0, run.stdout + run.stderr + String(run.error ?? ''));
  assert.match(run.stdout, /MAP_BOSS_REENTRY_PASS/);
});

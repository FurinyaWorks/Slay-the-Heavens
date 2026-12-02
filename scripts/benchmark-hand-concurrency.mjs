// Opt-in 10-hand concurrent hover / drag / play / live-quality benchmark.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { buildUI } from './build-ui.mjs';
import { buildLuaData, toLua } from './build-lua-data.mjs';
import { bindBrowserQuality, bindCardQuality, browserQualityManifest, cardQualityBindingSource, qualityNames } from './card-quality-templates.mjs';

const require = createRequire(import.meta.url);
const dir = mkdtempSync(join('D:/ai-cache', 'sth-hand10-'));
try {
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
  const lua = require.resolve('fengari-node-cli/src/lua-cli.js');
  const fixtureSrc = readFileSync('tests/lua/support/game_ui_fixture.lua', 'utf8');
  const needle = 'return NativeContract.control(self,spec)';
  assert.equal(fixtureSrc.split(needle).length, 2, 'fixture anchor changed');
  const instrumentedFixture = fixtureSrc.replace(needle, 'local control=NativeContract.control(self,spec); observeControl(control,spec); return control');
  const script = `
package.path=${toLua(dir.replaceAll('\\','/')+'/?.lua;src/lua/?.lua;')}..package.path
local counts={nativeCalls=0,propertyWrites=0,methods={},properties={}}
local observe=dofile('scripts/runtime-baseline/observer.lua')
function observeControl(control,spec) observe(control,counts,true,spec) end
local F=assert(load(${toLua(instrumentedFixture)},'@game_ui_fixture.lua'))()
local GameUI=require('abyss_game_ui')
local create=GameUI.new
local Factory=require('abyss_card_quality_factory')
local live={}
local liveCount=0
local function countTree(n)
  local c=1
  for _,ch in ipairs(n:GetChildren()) do c=c+countTree(ch) end
  return c
end
local function mountImageMethods(control)
  if control.kind=='image' then
    control.SetFillUnused=function()end
    control.SetFillHorizontal=function()end
  end
  for _,child in ipairs(control:GetChildren())do mountImageMethods(child)end
end
local function instantiate(_,parent,name)
  local control=F.control(assert(F.Templates[name]),parent)
  mountImageMethods(control)
  parent.children[name],live[control]=control,parent
  liveCount=liveCount+countTree(control)
  return control
end
local function destroy(control)
  local parent=assert(live[control])
  liveCount=liveCount-countTree(control)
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
local deck={'strike','defend','bash','cleave','shrug_it_off','pommel_strike','iron_wave','inflame','anger','heavy_blade'}
host.run.combat=F.Combat.new(F.Data,{deck=deck,enemies={'raven_adept','jaw_worm'}})
while #host.run.combat.hand<10 and #host.run.combat.draw>0 do
  table.insert(host.run.combat.hand,table.remove(host.run.combat.draw))
end
assert(#host.run.combat.hand==10,'expected 10 cards in hand')
local function snap()
  return {calls=counts.nativeCalls,writes=counts.propertyWrites,live=liveCount}
end
local function diff(a,b)
  return {calls=b.calls-a.calls,writes=b.writes-a.writes,live=b.live}
end
local results={}
for _,tier in ipairs({'A','B','C'}) do
  assert(host.visualQuality:select(tier))
  assert(host.visualQuality:applyPending())
  host:refresh()
  for _=1,30 do host:update(1/60) end
  local mountedAfter10=liveCount
  local s0=snap()
  host.battleUI:setHover(1)
  local s1=snap()
  host.battleUI:setHover(5)
  local s2=snap()
  host.battleUI:setHover(10)
  local s3=snap()
  host.battleUI:setHover(nil)
  local s4=snap()
  -- Idle 60 frames with 10 cards in hand
  local mBefore={}
  for k,v in pairs(counts.methods) do mBefore[k]=v end
  for _=1,60 do host:update(1/60) end
  local s5=snap()
  if tier=='A' then
    local parts={}
    for k,v in pairs(counts.methods) do
      local d=v-(mBefore[k] or 0)
      if d>0 then parts[#parts+1]=k..':'..d end
    end
    table.sort(parts)
    print('IDLE60_METHODS ' .. table.concat(parts, ', '))
  end
  results[tier]={
    mountedMaterialNodes=mountedAfter10,
    hover1=diff(s0,s1),
    hover5=diff(s1,s2),
    hover10=diff(s2,s3),
    unhover=diff(s3,s4),
    idle60=diff(s4,s5),
  }
end
assert(host.visualQuality:select('A'))
assert(host.visualQuality:applyPending())
host:refresh()
local afterReturnA=liveCount
print('HAND10_BENCH ' .. string.format(
  'A_mat=%d B_mat=%d C_mat=%d A_ret=%d A_h5_calls=%d B_h5_calls=%d C_h5_calls=%d A_idle60_calls=%d',
  results.A.mountedMaterialNodes, results.B.mountedMaterialNodes, results.C.mountedMaterialNodes, afterReturnA,
  results.A.hover5.calls, results.B.hover5.calls, results.C.hover5.calls, results.A.idle60.calls
))
`;
  const r = spawnSync(process.execPath, [lua, '-e', script], { encoding: 'utf8', timeout: 60000 });
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    process.exit(1);
  }
  console.log(r.stdout.trim());
} finally {
  rmSync(dir, { recursive: true, force: true });
}

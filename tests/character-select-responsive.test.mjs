import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { toLua } from '../scripts/build-lua-data.mjs';

const require = createRequire(import.meta.url);

test('Viewport.characterSelectFraming adapts cleanly across 16:9, 21:9, 19.5:9 and 4:3 without stretching or face cropping', () => {
  const lua = require.resolve('fengari-node-cli/src/lua-cli.js');
  const script = `
package.path='build/lua/?.lua;src/lua/?.lua;'..package.path
local Viewport = require('abyss_viewport')
local cases = {
  {name='16:9', w=1280, h=720, mode='standard', edge=true},
  {name='21:9', w=2520, h=1080, mode='ultrawide', edge=true},
  {name='19.5:9', w=2532, h=1170, mode='ultrawide', edge=true},
  {name='4:3', w=1024, h=768, mode='compact', edge=false},
}
for _, c in ipairs(cases) do
  local f = Viewport.characterSelectFraming(c.w, c.h)
  assert(f.mode == c.mode, c.name .. ' expected mode ' .. c.mode .. ', got ' .. tostring(f.mode))
  assert(f.showEdgePeriphery == c.edge, c.name .. ' edge periphery mismatch')
  assert(f.portraitScale >= 0.90 and f.portraitScale <= 1.0, c.name .. ' invalid uniform scale')
  assert(f.backdropWidth >= f.logicalWidth, c.name .. ' backdrop must cover full width')
  -- Verify hero face bounds remain strictly inside logical viewport with safe margin
  local faceHalfW = 140 * f.portraitScale
  local heroX = 180 + f.portraitOffsetX
  assert(heroX + faceHalfW <= f.logicalWidth / 2 - 20, c.name .. ' hero face clipped on right')
  assert(heroX - faceHalfW >= -f.logicalWidth / 2 + 20, c.name .. ' hero face clipped on left')
end
print('RESPONSIVE_SELECT_PASS 4/4')
`;
  const r = spawnSync(process.execPath, [lua, '-e', script], { encoding: 'utf8', timeout: 15000 });
  assert.equal(r.status, 0, r.stdout + r.stderr + String(r.error ?? ''));
  assert.match(r.stdout, /RESPONSIVE_SELECT_PASS 4\/4/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { buildUI } from '../scripts/build-ui.mjs';
import { writePortraitModule } from '../scripts/official-portraits.mjs';
import { nativeScriptStorageProfile, packNativeScript } from '../scripts/native-script-storage.mjs';

const require = createRequire(import.meta.url);
const moduleName = 'abyss_traveler_portrait_assets';
const lua = require.resolve('fengari-node-cli/src/lua-cli.js');

function assertExactValues(directory, name, packed, subject, expectedCount) {
  const storage = join(directory, 'packed.lua');
  const exactValues = join(directory, 'exact-values.lua');
  writeFileSync(storage, packed);
  writeFileSync(exactValues, `
local expected=dofile(arg[1])
local actual=dofile(arg[2])
if arg[3]=='portrait' then expected.battlePixel=nil end
local seen={}
local function compare(a,b,path)
  assert(type(a)==type(b),path .. ' type')
  if type(a)=='number' then
      assert(math.type(a)==math.type(b) and a==b and (a~=0 or 1/a==1/b),path .. ' numeric value')
  elseif type(a)=='table' then
      assert(not seen[b],path .. ' shared table')
      seen[b]=true
      for key,value in pairs(a) do compare(value,b[key],path .. '.' .. tostring(key)) end
      for key in pairs(b) do assert(a[key]~=nil,path .. ' unexpected key: ' .. tostring(key)) end
  else
      assert(a==b,path .. ' value')
  end
end
compare(expected,actual,arg[3])
if arg[4] then
    local count=0
    for id, asset in pairs(actual) do
        assert(asset.cardId==id and asset.count==#asset.rows, 'invalid ready card: ' .. id)
        count=count+1
    end
    assert(count==tonumber(arg[4]), 'unexpected ready card count: ' .. count)
end
`);
  const args = [lua, exactValues, join(directory, name + '.lua'), storage, subject];
  if (expectedCount !== undefined) args.push(String(expectedCount));
  const result = spawnSync(process.execPath, args,
    { encoding: 'utf8', timeout: 90_000 });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
}

for (const ineffaCharacter of [false, true]) {
  test(`production portrait storage preserves every loaded value (${ineffaCharacter ? 'dual' : 'default'})`, t => {
    const directory = mkdtempSync(join(tmpdir(), 'abyss-portrait-storage-'));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    writeFileSync(join(directory, 'art-render-v2.json'), '{}');
    const source = writePortraitModule(directory, {
      officialAssets: true, ineffaCharacter, imageTemplateIndex: 1234,
      containerTemplateIndex: 5678, selectionHalfImageTemplateIndex: 4321,
    });
    const packed = packNativeScript(moduleName, source, nativeScriptStorageProfile);
    // Compare against the original eight-alias literal format after the
    // launch profile's pre-existing removal of the unrelated battlePixel.
    const retainedSource = source.replace(/^battlePixel=.*,$\n/m, '');
    assert.notEqual(retainedSource, source);
    const eightAliases = packNativeScript(moduleName, retainedSource, 'competition-lua-v3');
    assert(Buffer.byteLength(eightAliases) - Buffer.byteLength(packed) >= 3_000);

    assertExactValues(directory, moduleName, packed, 'portrait');
  });
}


test('production artwork theme storage preserves every loaded value and leaves older profiles intact', t => {
  const directory = mkdtempSync(join(tmpdir(), 'abyss-theme-storage-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  buildUI(directory, undefined, {
    officialAssets: true, refinedReleaseMonsterArt: true, nativePageLifecycle: true,
    qualityMaterials: true, artFeatures: { cards: true },
  });
  const name = 'abyss_theme';
  const source = readFileSync(join(directory, name + '.lua'), 'utf8');
  const packed = packNativeScript(name, source, nativeScriptStorageProfile);
  const eightAliases = packNativeScript(name, source, 'competition-lua-v3');
  assert(Buffer.byteLength(eightAliases) - Buffer.byteLength(packed) >= 7_000);
  assertExactValues(directory, name, packed, 'theme');
});

for (const ineffaCharacter of [false, true]) {
  test(`production ready card storage preserves every loaded asset (${ineffaCharacter ? 'dual' : 'default'})`, t => {
    const directory = mkdtempSync(join(tmpdir(), 'abyss-ready-card-storage-'));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    buildUI(directory, undefined, {
      officialAssets: true, refinedReleaseMonsterArt: true, nativePageLifecycle: true,
      qualityMaterials: true, artFeatures: { cards: true }, ineffaCharacter,
    });
    const name = 'abyss_ready_card_assets';
    const unoptimizedName = 'ready_card_reference';
    const source = readFileSync(join(directory, name + '.lua'), 'utf8');
    const packed = packNativeScript(name, source, nativeScriptStorageProfile);
    const before = packNativeScript(unoptimizedName, source, nativeScriptStorageProfile);
    assert(Buffer.byteLength(before) - Buffer.byteLength(packed) >= (ineffaCharacter ? 150_000 : 75_000));
    for (const profile of [undefined, 'lossless-lua-v1', 'lossless-lua-v2', 'competition-lua-v3']) {
      assert.equal(packNativeScript(name, source, profile), packNativeScript(unoptimizedName, source, profile));
    }
    assertExactValues(directory, name, packed, 'ready card', ineffaCharacter ? 150 : 75);
  });
}

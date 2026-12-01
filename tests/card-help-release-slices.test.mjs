import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const entry = 'tests/lua/card_help_release.lua';
const ranges = Array.from({ length: 8 }, (_, i) => [
  i === 0 ? entry : `tests/lua/card_help_release_slice_${i + 1}.lua`, i * 4 + 1, Math.min((i + 1) * 4, 31),
]);
const wrappers = () => Object.fromEntries(ranges.slice(1).map(([path]) => [path, read(path)]));

function validatePartitions(rows, actualWrappers) {
  assert.deepEqual(rows, ranges, 'only the eight reviewed complete ranges');
  for (const [path, first, last] of ranges.slice(1))
    assert.equal(actualWrappers[path], `assert(loadfile('${entry}'))(${first},${last})\n`, 'each complete executable tail wrapper');
  const seen = rows.flatMap(([, first, last]) => Array.from({ length: last - first + 1 }, (_, i) => first + i));
  assert.deepEqual(seen, Array.from({ length: 31 }, (_, i) => i + 1), 'all 31 original case identities exactly once');
}

function validateCurrentRunner(source) {
  assert.doesNotMatch(source, /card_help_release/, 'no family-specific timeout exception');
  assert.match(source, /fixture \|\| composedHost \? luaTimeoutMs\.heavy : luaTimeoutMs\.default/, 'ordinary fixture classification remains intact');
  assert.match(source, /timeout \?\?=/, 'explicit timeout overrides are preserved');
}

test('eight original-budget card-help fixtures preserve all 31 case identities and central budget', () => {
  validatePartitions(ranges, wrappers());
  const discovered = readdirSync('tests/lua').filter(name => /^card_help_release.*\.lua$/.test(name)).map(name => 'tests/lua/' + name).sort();
  assert.deepEqual(discovered, ranges.map(([path]) => path).sort(), 'raw Lua discovery includes all eight fixtures with no duplicate family');
  validateCurrentRunner(read('scripts/test-lua.mjs'));
});

test('card-help coverage contracts reject skipped ranges, inert wrappers and missing wrappers', () => {
  const skipped = ranges.map(row => [...row]); skipped[1][1]++;
  const overlap = ranges.map(row => [...row]); overlap[0][2]++;
  assert.throws(() => validatePartitions(skipped, wrappers()), /complete ranges/);
  assert.throws(() => validatePartitions(overlap, wrappers()), /complete ranges/);
  const inert = wrappers(); inert[ranges[1][0]] = '-- ' + inert[ranges[1][0]];
  assert.throws(() => validatePartitions(ranges, inert), /executable tail wrapper/);
  const missing = wrappers();
  delete missing[ranges.at(-1)[0]];
  assert.throws(() => validatePartitions(ranges, missing), /executable tail wrapper/);
});

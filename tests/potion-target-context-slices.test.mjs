import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const entry = 'tests/lua/battle_ui_potion_target_context.lua';
const tail = 'tests/lua/battle_ui_potion_target_context_slice_2.lua';
const ranges = [[entry, 1, 4], [tail, 5, 8]];

function validatePartitions(rows, wrapper) {
  assert.deepEqual(rows, ranges, 'only the two reviewed complete ranges');
  assert.equal(wrapper, `assert(loadfile('${entry}'))(5,8)\n`, 'complete executable tail wrapper');
  const covered = rows.flatMap(([, first, last]) => Array.from({ length: last - first + 1 }, (_, i) => first + i));
  assert.deepEqual(covered, [1, 2, 3, 4, 5, 6, 7, 8], 'all eight registered identities exactly once');
}

function validateCurrentRunner(source) {
  assert.doesNotMatch(source,/battle_ui_potion_target_context/,'no current family-specific timeout exception');
  assert.match(source,/fixture \|\| composedHost \? luaTimeoutMs\.heavy : luaTimeoutMs\.default/,'context fixtures retain the ordinary classification');
  assert.match(source,/timeout \?\?=/,'explicit timeout overrides are preserved');
}

test('current potion context discovery and wrappers retain both complete ranges and the ordinary budget',()=>{
  validatePartitions(ranges,read(tail));
  const discovered=readdirSync('tests/lua').filter(name=>/^battle_ui_potion_target_context(?:_slice_\d+)?\.lua$/.test(name)).map(name=>'tests/lua/'+name).sort();
  assert.deepEqual(discovered,[entry,tail]);
  validateCurrentRunner(read('scripts/test-lua.mjs'));
});

test('current potion context budget rejects classification drift, timeout overrides and a missing wrapper',()=>{
  const source=read('scripts/test-lua.mjs');
  for(const [before,after]of [
    ['luaTimeoutMs.heavy : luaTimeoutMs.default','luaTimeoutMs.heavy : luaTimeoutMs.heavy'],
    ['fixture || composedHost','composedHost'],
    ['timeout ??=','timeout ='],
  ]){
    const changed=source.replace(before,after);
    assert.notEqual(changed,source,'negative control changes actual runner: '+before);
    assert.throws(()=>validateCurrentRunner(changed));
  }
  assert.throws(()=>validatePartitions([[entry,1,4],[tail,6,8]],read(tail)),/complete ranges/);
  assert.throws(()=>validatePartitions([[entry,1,5],[tail,5,8]],read(tail)),/complete ranges/);
  assert.throws(()=>validatePartitions(ranges,'-- '+read(tail)),/executable tail wrapper/);
  assert.throws(()=>validatePartitions(ranges,''),/executable tail wrapper/);
});

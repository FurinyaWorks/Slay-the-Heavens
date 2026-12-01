import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const entry = 'tests/lua/battle_ui_potion_target_pointers.lua';
const tails = [2,3,4].map(n => `tests/lua/battle_ui_potion_target_pointers_slice_${n}.lua`);
const prefix = "local first,last=...\nfirst,last=first or 1,last or 2\nassert(type(first)=='number'and type(last)=='number'and first%1==0 and last%1==0 and first>=1 and last<=7 and first<=last,'invalid potion pointer slice')\nlocal registered,executed=0,0\n";
const before = 'local test,finish = H.suite("LUA_POTION_TARGET_POINTERS")\n';
const middle = 'local originalTest=test\ntest=function(name,fn)\n registered=registered+1\n if registered<first or registered>last then return end\n executed=executed+1\n return originalTest(name,fn)\nend\n';
const footer = "assert(registered==7,'all original potion pointer cases must register')\nassert(executed==last-first+1,'all selected potion pointer cases must execute')\nprint('POTION_TARGET_POINTER_PART '..first..' '..last..' '..executed)\n";
const ranges = [[entry, 1, 2], [tails[0], 3, 4], [tails[1], 5, 6], [tails[2], 7, 7]];

function validatePartitions(rows, wrappers) {
  assert.deepEqual(rows, ranges, 'only the four reviewed complete ranges');
  for (const [i, [, first, last]] of ranges.slice(1).entries()) assert.equal(wrappers[i], `assert(loadfile('${entry}'))(${first},${last})\n`, 'complete executable tail wrapper');
  const covered = rows.flatMap(([, first, last]) => Array.from({ length: last - first + 1 }, (_, i) => first + i));
  assert.deepEqual(covered, [1, 2, 3, 4, 5, 6, 7], 'all seven registered identities exactly once');
}

function validateCurrentRunner(source) {
  assert.doesNotMatch(source,/battle_ui_potion_target_pointers/,'no current family-specific timeout exception');
  assert.match(source,/fixture \|\| composedHost \? luaTimeoutMs\.heavy : luaTimeoutMs\.default/,'pointer fixtures retain the ordinary classification');
  assert.match(source,/timeout \?\?=/,'explicit timeout overrides are preserved');
}

test('current potion pointer coverage retains four executable ranges, raw discovery and the ordinary fixture budget',()=>{
  const wrappers=tails.map(read),source=read(entry);
  assert.ok(source.startsWith(prefix),'current entry retains its reviewed range gate');
  assert.ok(source.endsWith('finish()\n'+footer),'current entry enforces registration and execution counts');
  assert.equal(source.split(before+middle).length,2,'current entry registers each selected range exactly once');
  validatePartitions(ranges,wrappers);
  const discovered=readdirSync('tests/lua').filter(name=>/^battle_ui_potion_target_pointers(?:_slice_\d+)?\.lua$/.test(name)).map(name=>'tests/lua/'+name).sort();
  assert.deepEqual(discovered,[entry,...tails],'current raw runner discovers every complete pointer range');
  assert.throws(()=>validatePartitions([[entry,1,2],[tails[0],4,4],...ranges.slice(2)],wrappers),/complete ranges/);
  assert.throws(()=>validatePartitions([[entry,1,3],...ranges.slice(1)],wrappers),/complete ranges/);
  assert.throws(()=>validatePartitions(ranges,wrappers.map(wrapper=>'-- '+wrapper)),/executable tail wrapper/);
  validateCurrentRunner(read('scripts/test-lua.mjs'));
});

test('current potion pointer budget rejects classification drift, timeout overrides and missing wrappers',()=>{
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
  assert.throws(()=>validatePartitions(ranges,tails.slice(0,-1).map(read)),/executable tail wrapper/);
});

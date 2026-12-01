import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {runLua,shardLuaScripts} from '../scripts/test-lua.mjs';
import {discoverJs,jsShard,timings} from '../scripts/ci-shards.mjs';

const entry='tests/lua/battle_ui_drag_click_compatibility.lua';
const slices=[{path:entry,first:1,last:7},{path:'tests/lua/battle_ui_drag_click_compatibility_slice_2.lua',first:8,last:15}];

for(const slice of slices){
  test(`real drag release preserves independent Click-only actions and original card ownership, cases ${slice.first}–${slice.last}`,t=>{
    const started=Date.now(),result=runLua(slice.path,{timeout:30000});
    assert.equal(result.status,0,result.stdout+result.stderr);
    const expected=Array.from({length:slice.last-slice.first+1},(_,i)=>slice.first+i);
    assert.match(result.stdout,new RegExp(`LUA_DRAG_CLICK_COMPATIBILITY ${expected.length} passed; 0 failed`));
    assert.equal([...result.stdout.matchAll(/^PASS /gm)].length,expected.length);
    assert.deepEqual([...result.stdout.matchAll(/^DRAG_CLICK_COMPATIBILITY_CASE (\d+)$/gm)].map(match=>Number(match[1])),expected);
    assert.match(result.stdout,new RegExp(`DRAG_CLICK_COMPATIBILITY_SLICE ${slice.first} ${slice.last} ${expected.length}`));
    t.diagnostic(`Lua fixture ${slice.path}: ${Date.now()-started} ms; original cases ${expected.join(',')}`);
  });
}

test('raw and Node discovery retain both drag slices exactly once in every hosted scheduling plan',()=>{
  const raw=readdirSync('tests/lua').filter(name=>name.endsWith('.lua')).map(name=>'tests/lua/'+name);
  const expected=slices.map(slice=>slice.path);
  const verifyFamily=files=>assert.deepEqual(files.filter(path=>path.startsWith('tests/lua/battle_ui_drag_click_compatibility')&&path.endsWith('.lua')).sort(),[...expected].sort());
  verifyFamily(raw);
  for(const missing of expected)
    assert.throws(()=>verifyFamily(raw.filter(path=>path!==missing)),'missing raw family entry must fail');
  for(const extra of [
    'tests/lua/battle_ui_drag_click_compatibility_slice_3.lua',
    'tests/lua/battle_ui_drag_click_compatibility_noncanonical_disabled.lua',
    'tests/lua/battle_ui_drag_click_compatibility_slice_wrong.lua',
  ])
    assert.throws(()=>verifyFamily([...raw,extra]),'extra canonical or noncanonical family entry must fail');
  assert.throws(()=>verifyFamily([...raw,expected[0]]),'duplicate raw family entry must fail');
  assert.throws(()=>verifyFamily(raw.map(path=>path===expected[1]?'tests/lua/battle_ui_drag_click_compatibility_slice_99.lua':path)),
    'a wrong replacement slice cannot stand in for the accepted raw entry');
  for(const workers of [1,2]){
    const actual=Array.from({length:8},(_,i)=>shardLuaScripts(raw,`${i+1}/8`,timings,workers)).flat().filter(path=>expected.includes(path));
    assert.deepEqual(actual.sort(),[...expected].sort(),`all raw shards retain each drag slice exactly once with ${workers} worker(s)`);
  }
  const contract='tests/battle-drag-click-compatibility.test.mjs',js=discoverJs();
  assert.equal(js.filter(path=>path===contract).length,1);
  for(const [platform,count]of [['win32',8],['linux',4]]){
    const actual=Array.from({length:count},(_,i)=>jsShard(js,`${i+1}/${count}`,platform).files).flat();
    assert.equal(actual.filter(path=>path===contract).length,1,`${platform} executes the complete drag regression once`);
  }
});

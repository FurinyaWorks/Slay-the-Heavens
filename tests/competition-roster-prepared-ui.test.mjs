import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {runLua,shardLuaScripts} from '../scripts/test-lua.mjs';
import {discoverJs,jsShard,timings} from '../scripts/ci-shards.mjs';

const entry='tests/lua/competition_roster_prepared_ui.lua';
const slices=[{path:entry,first:1,last:18},{path:'tests/lua/competition_roster_prepared_ui_slice_2.lua',first:19,last:33}];

for(const slice of slices)test(`configured-source prepared UI checks direct, click and touch cases ${slice.first}–${slice.last}`,t=>{
 const started=Date.now(),result=runLua(slice.path,{timeout:30000});
 assert.equal(result.status,0,result.stdout+result.stderr);
 const expected=Array.from({length:slice.last-slice.first+1},(_,i)=>slice.first+i);
 assert.match(result.stdout,new RegExp(`COMPETITION_PREPARED_UI_PASS ${expected.length}; native/natural NOT_RUN`));
 assert.deepEqual([...result.stdout.matchAll(/^COMPETITION_PREPARED_UI_CASE (\d+)$/gm)].map(match=>Number(match[1])),expected);
 assert.match(result.stdout,new RegExp(`COMPETITION_PREPARED_UI_SLICE ${slice.first} ${slice.last} ${expected.length}`));
 t.diagnostic(`Lua fixture ${slice.path}: ${Date.now()-started} ms; original cases ${expected.join(',')}`);
});

test('raw and Node discovery retain both prepared UI slices exactly once in every hosted plan',()=>{
 const raw=readdirSync('tests/lua').filter(name=>name.endsWith('.lua')).map(name=>'tests/lua/'+name),expected=slices.map(slice=>slice.path);
 const verifyFamily=files=>assert.deepEqual(files.filter(path=>path.startsWith('tests/lua/competition_roster_prepared_ui')&&path.endsWith('.lua')).sort(),[...expected].sort());
 verifyFamily(raw);
 for(const missing of expected)
   assert.throws(()=>verifyFamily(raw.filter(path=>path!==missing)),'missing raw family entry must fail');
 for(const extra of [
   'tests/lua/competition_roster_prepared_ui_slice_3.lua',
   'tests/lua/competition_roster_prepared_ui_noncanonical_disabled.lua',
   'tests/lua/competition_roster_prepared_ui_slice_wrong.lua',
 ])
   assert.throws(()=>verifyFamily([...raw,extra]),'extra canonical or noncanonical family entry must fail');
 assert.throws(()=>verifyFamily([...raw,expected[0]]),'duplicate raw family entry must fail');
 assert.throws(()=>verifyFamily(raw.map(path=>path===expected[1]?'tests/lua/competition_roster_prepared_ui_slice_99.lua':path)),
   'a wrong replacement slice cannot stand in for the accepted raw entry');
 for(const workers of [1,2]){
  const actual=Array.from({length:8},(_,i)=>shardLuaScripts(raw,`${i+1}/8`,timings,workers)).flat().filter(path=>expected.includes(path));
  assert.deepEqual(actual.sort(),[...expected].sort(),`every raw prepared UI slice executes once with ${workers} worker(s)`);
 }
 const contract='tests/competition-roster-prepared-ui.test.mjs',js=discoverJs();assert.equal(js.filter(path=>path===contract).length,1);
 for(const [platform,count]of [['win32',8],['linux',4]]){
  const actual=Array.from({length:count},(_,i)=>jsShard(js,`${i+1}/${count}`,platform).files).flat();
  assert.equal(actual.filter(path=>path===contract).length,1,`${platform} executes the complete prepared UI regression once`);
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {shardLuaScripts} from '../scripts/test-lua.mjs';
import {discoverJs,jsShard,timings} from '../scripts/ci-shards.mjs';
import {qualityShardMatrices} from '../scripts/ci-quality-shape.mjs';
const read=path=>readFileSync(path,'utf8').replaceAll('\r\n','\n');
const manifest=JSON.parse(read('tests/fixtures/ui-regression-partitions.json'));
const originals=[
 ['potion_targeting',5,4,'POTION_TARGETING'],
 ['game_ui_exit',15,5,'GAME_UI_EXIT'],
 ['feedback_continuous_cards',9,4,'FEEDBACK_CONTINUOUS_CARDS'],
 ['battle_ui_potion_target_failures',7,3,'BATTLE_UI_POTION_TARGET_FAILURES'],
];
test('UI regression partitions retain complete wrappers and cover every original case range',()=>{
 assert.equal(manifest.partitions.length,originals.length);
 for(const [index,[name,total,last,label]]of originals.entries()){
  const part=manifest.partitions[index],entry=`tests/lua/${name}.lua`;
  assert.equal(part.entry,entry);assert.equal(part.total,total);assert.equal(part.label,label);
  assert.deepEqual(part.slices,[{path:entry,first:1,last},{path:`tests/lua/${name}_slice_2.lua`,first:last+1,last:total}]);
  assert.equal(read(part.slices[1].path),`assert(loadfile("${entry}"))(${last+1},${total})\n`);
  assert.deepEqual(part.slices.flatMap(({first,last})=>Array.from({length:last-first+1},(_,i)=>first+i)),Array.from({length:total},(_,i)=>i+1));
 }
});
test('raw runner, Node discovery, and every hosted shard plan retain all eight UI slices exactly once',()=>{
 const raw=readdirSync('tests/lua').filter(name=>name.endsWith('.lua')).map(name=>'tests/lua/'+name);
 const expected=manifest.partitions.flatMap(part=>part.slices.map(slice=>slice.path));
 const names=originals.map(([name])=>name).join('|');
 assert.deepEqual(raw.filter(path=>new RegExp(`^tests/lua/(?:${names})(?:_slice_\\d+)?\\.lua$`).test(path)).sort(),[...expected].sort());
 assert.match(read('scripts/test-lua.mjs'),/readdirSync\('tests\/lua'\)/);
 assert.match(read('scripts/test-lua.mjs'),/filter\(file => file\.endsWith\('\.lua'\)\)/);
 for(const workers of [1,2]){
  const count=qualityShardMatrices.windows.length;
  const actual=Array.from({length:count},(_,i)=>shardLuaScripts(raw,`${i+1}/${count}`,timings,workers)).flat().filter(path=>expected.includes(path));
  assert.deepEqual(actual.sort(),[...expected].sort(),`all raw CI shards retain each slice exactly once with ${workers} worker(s)`);
 }
 const contract='tests/ui-regression-partitions.test.mjs',js=discoverJs();
 assert.equal(js.filter(path=>path===contract).length,1);
 assert.match(JSON.parse(read('package.json')).scripts.test,/node --test --test-concurrency=1 tests\/\*\.test\.mjs/);
 for(const [platform,count]of [['win32',qualityShardMatrices.windows.length],['linux',qualityShardMatrices.posix.length]]){
  const actual=Array.from({length:count},(_,i)=>jsShard(js,`${i+1}/${count}`,platform).files).flat();
  assert.equal(actual.filter(path=>path===contract).length,1,`${platform} hosted JS plans execute this source-preservation contract exactly once`);
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {runLua} from '../scripts/test-lua.mjs';
const read=path=>readFileSync(path,'utf8').replaceAll('\r\n','\n');
const support='tests/lua/support/battle_ui_cases.lua';
const slices=[['battle_ui.lua',1,26],['battle_ui_slice_2.lua',27,33],['battle_ui_slice_6.lua',34,34,1,3],
  ['battle_ui_slice_7.lua',34,38,4,6],['battle_ui_slice_3.lua',39,44],['battle_ui_slice_4.lua',45,47],
  ['battle_ui_slice_5.lua',48,53]];
const sequence=(first,last)=>Array.from({length:last-first+1},(_,i)=>first+i);
const wrapper=(row)=>`dofile('${support}')(${row.slice(1).join(',')})`;
const cleanWrapper=source=>{
  assert.doesNotMatch(source,/--\[=*\[/,'no block-commented executable wrapper');
  return source.split('\n').filter(line=>!line.startsWith('--')).join('\n').trim();
};
function validateUniverse(indices,seeds){
  assert.deepEqual(indices,[...sequence(1,34),...sequence(34,53)],'every other 52 logical cases once; playback case34 twice');
  assert.deepEqual(seeds,sequence(1,6),'all six original playback seeds exactly once');
}
function validatePartitions(rows,wrappers){
  assert.deepEqual(rows,slices,'only the seven reviewed case and seed ranges');
  for(const row of rows)assert.equal(cleanWrapper(wrappers[row[0]]),wrapper(row),'complete executable original-budget wrapper');
  validateUniverse(rows.flatMap(([,first,last])=>sequence(first,last)),
    rows.filter(([,first,last])=>first<=34&&last>=34).flatMap(([,first,last,seedFirst=1,seedLast=6])=>sequence(seedFirst,seedLast)));
}
const readWrappers=()=>Object.fromEntries(slices.map(([file])=>[file,read('tests/lua/'+file)]));

test('current battle UI discovery preserves the seven wrappers and central fixture budget',()=>{
  validatePartitions(slices,readWrappers());
  const discovered=readdirSync('tests/lua').filter(file=>/^battle_ui(?:_slice_\d+)?\.lua$/.test(file)).sort();
  assert.deepEqual(discovered,slices.map(([file])=>file).sort());
  const runner=read('scripts/test-lua.mjs');
  for(const [file]of slices)assert.ok(runner.includes(`'tests/lua/${file}'`),'all seven entries retain the heavy fixture classification');
  assert.match(runner,/fixture \|\| composedHost \? luaTimeoutMs\.heavy : luaTimeoutMs\.default/);
  assert.match(runner,/timeout \?\?=/);
});

test('battle UI seed-slice guards reject skipped/overlapping seeds and inert wrappers',()=>{
  const skipped=slices.map(row=>[...row]);skipped[2][3]=2;
  const overlap=slices.map(row=>[...row]);overlap[3][3]=3;
  assert.throws(()=>validatePartitions(skipped,readWrappers()),/reviewed case and seed ranges/);
  assert.throws(()=>validatePartitions(overlap,readWrappers()),/reviewed case and seed ranges/);
  assert.throws(()=>validateUniverse([...sequence(1,34),...sequence(34,53)],[1,2,4,5,6]),/six original playback seeds/);
  assert.throws(()=>validateUniverse([...sequence(1,34),...sequence(34,53)],[1,2,3,3,4,5,6]),/six original playback seeds/);
  const inert=readWrappers();inert['battle_ui_slice_6.lua']='-- '+inert['battle_ui_slice_6.lua'];
  assert.throws(()=>validatePartitions(slices,inert),/executable original-budget wrapper/);
  const blocked=readWrappers();blocked['battle_ui_slice_6.lua']='--[[\n'+blocked['battle_ui_slice_6.lua']+']]\n';
  assert.throws(()=>validatePartitions(slices,blocked),/block-commented executable wrapper/);
});

test('the frozen battle UI cases execute across seven slices with all six playback seeds exactly once',()=>{
  const seen=[],seeds=[];
  for(const [file,first,last,seedFirst=1,seedLast=6] of slices){
    const result=runLua('tests/lua/'+file);
    assert.equal(result.status,0,result.stdout+result.stderr);
    const indices=[...result.stdout.matchAll(/^ok UI (\d+) - /gm)].map(row=>Number(row[1]));
    assert.deepEqual(indices,sequence(first,last));
    const markers=[...result.stdout.matchAll(/^UI_PLAYBACK_SEED (\d+)$/gm)].map(row=>Number(row[1]));
    assert.deepEqual(markers,first<=34&&last>=34?sequence(seedFirst,seedLast):[],'each entry completes only its assigned playback seeds');
    seen.push(...indices);seeds.push(...markers);
  }
  validateUniverse(seen,seeds);
});

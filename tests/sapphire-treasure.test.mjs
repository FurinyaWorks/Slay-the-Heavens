import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runLua } from '../scripts/test-lua.mjs';
import { sapphireSliceMs } from '../scripts/ci-timeout-policy.mjs';

const lock=JSON.parse(readFileSync('tests/fixtures/sapphire-treasure-source-contract.json','utf8'));
const digest=text=>createHash('sha256').update(text).digest('hex');

test('Sapphire source contract pins exact chest/reward/room/effect and hook blobs',()=>{
  assert.equal(lock.sourceRepository,'aeubanks/sts');
  assert.equal(lock.sourceCommit,'319009d5df0a82d9fb0f23cc22322286c6a87ec0');
  assert.deepEqual(lock.sources.map(row=>row.path),[
    'rewards/chests/AbstractChest.java','rewards/RewardItem.java','rooms/TreasureRoom.java',
    'rooms/TreasureRoomBoss.java','vfx/ObtainKeyEffect.java','relics/Matryoshka.java',
    'relics/CursedKey.java','rooms/AbstractRoom.java','rewards/chests/BossChest.java',
  ]);
  for(const row of lock.sources){
    assert.equal(row.url,`https://github.com/aeubanks/sts/blob/${lock.sourceCommit}/${row.path}`);
    assert.match(row.gitBlobSha,/^[a-f0-9]{40}$/);assert.match(row.sha256,/^[a-f0-9]{64}$/);
    assert.ok(Number.isInteger(row.size)&&row.size>0);
  }
  assert.equal(lock.sources[0].gitBlobSha,'72a42aa9cca3b882f9a4a6c77b4e26f2f78df1a8');
  assert.equal(lock.sources[1].gitBlobSha,'a23c192d58c6304acd76505da7365490636f1f31');
  assert.equal(lock.behavior.availability,'Settings.isFinalActAvailable && !Settings.hasSapphireKey');
  assert.deepEqual(lock.behavior.openOrder,['onChestOpen','goldAndCursedChestRewards','baseRelic',
    'sapphireLinkedToLastReward','onChestOpenAfter']);
  assert.equal(lock.behavior.gameplayRngDrawsForChoice,0);
  assert.match(lock.behavior.linkedRelic,/not a Matryoshka-added extra relic/);
  assert.equal(lock.fieldMapping['Settings.isFinalActAvailable'],'run.endingUnlocked == true');
  for(const boundary of ['CORE + LOCAL MOCKED-NATIVE UI','no source full-chest RNG parity','UNIMPLEMENTED',
    'Legacy claimTreasure(run)','not newly token-bound','Local mocked-native Sapphire UI wired through both source-bound choices',
    'actual native acceptance NOT_RUN',
    'history producer/persistence UNWIRED','natural campaign evidence NOT_RUN']){
    assert.ok(lock.implementationBoundary.includes(boundary),boundary);
  }
});

const sapphireSlices=[
  ['sapphire_treasure.lua',1,7],['sapphire_treasure_slice_2.lua',8,13],
  ['sapphire_treasure_slice_3.lua',15,18],['sapphire_treasure_slice_4.lua',14,14],
  ['sapphire_treasure_slice_5.lua',19,21],
];

test('Sapphire budget partition keeps every original body and discovers each of 21 groups exactly once',()=>{
  const read=path=>readFileSync(path,'utf8').replaceAll('\r\n','\n');
  assert.equal(digest(read('tests/lua/sapphire_treasure.lua')),
    '1032c2146280eb73011f91d7dad76407cd02d19c9ff7feed44f194ec05ac54ee','all original cases, assertions and variants');
  const fixture=read('tests/lua/support/sapphire_source_fixture.lua');
  const originalFixture=fixture.replace("  for _,id in ipairs({'Sozu','ArenaCollar','Black Blood'})do front(snap.queues.boss,id)end\n",
    "  for _,id in ipairs({'Sozu','SlaversCollar','Black Blood'})do front(snap.queues.boss,id)end\n");
  assert.equal(digest(originalFixture),
    '6359769726601a70e890bd18fd4f3d631f4586f8c54a6359457bf6883cdc7bac','unchanged source stream/checkpoint fixture');
  assert.deepEqual(readdirSync('tests/lua').filter(file=>/^sapphire_treasure(?:_slice_\d+)?\.lua$/.test(file)).sort(),
    sapphireSlices.map(([file])=>file).sort(),'raw Lua discovery and the JS wrapper execute the same files');
  const covered=[];
  for(const [index,[file,first,last]] of sapphireSlices.entries()){
    if(index===0)assert.ok(read('tests/lua/'+file).includes(`sliceFirst,sliceLast=sliceFirst or ${first},sliceLast or ${last}\n`));
    else assert.equal(read('tests/lua/'+file),`assert(loadfile('tests/lua/sapphire_treasure.lua'))(${first},${last})\n`);
    covered.push(...Array.from({length:last-first+1},(_,i)=>first+i));
  }
  assert.deepEqual(covered.sort((a,b)=>a-b),Array.from({length:21},(_,i)=>i+1),'no omitted or duplicate original group');
});

test('Nodes chest choice remains linked, source-bound, once-only and transactional across all five slices',t=>{
  let groups=0;
  for(const [file,first,last] of sapphireSlices){
    const started=performance.now();
    const result=runLua(`tests/lua/${file}`,{timeout:sapphireSliceMs});
    t.diagnostic(`${file}: ${Math.round(performance.now()-started)} ms`);
    assert.equal(result.status,0,result.stdout+result.stderr);
    const expected=Array.from({length:last-first+1},(_,i)=>first+i);
    assert.deepEqual([...result.stdout.matchAll(/^ok sapphire treasure (\d+) - /gm)].map(match=>Number(match[1])),expected);
    assert.match(result.stdout,new RegExp(`^SAPPHIRE_TREASURE_PASS ${expected.length}$`,'m'));groups+=expected.length;
  }
  assert.equal(groups,21);
});

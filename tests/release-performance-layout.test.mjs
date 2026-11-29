import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {performanceLayout, verifyPerformanceLayoutSource, verifyNativePerformanceLayout} from '../scripts/runtime-baseline/release-performance-layout.mjs';

const shared = JSON.parse(readFileSync(new URL('./fixtures/release-performance-v211-shared-scene.json', import.meta.url)));
// Match the formal verifier's committed Git bytes, not checkout line endings.
const legacySource = execFileSync('git', ['show', 'HEAD:scripts/v25-battle-scene.mjs'],
  {cwd:fileURLToPath(new URL('..', import.meta.url))});
const readLegacy = path => {assert.equal(path, 'scripts/v25-battle-scene.mjs'); return legacySource;};

test('accepts the approved v2.1 shared scene from the published GIL and frozen source', () => {
  const contract = verifyPerformanceLayoutSource('2.1.2', readLegacy);
  assert.equal(contract.sceneSlots, 0);
  assert.deepEqual(verifyNativePerformanceLayout([{name:'battlePanel', children:[shared]}], ['abyss_ui'], '2.1.2'), {
    version:'2.1.2', sceneHost:'v25BattleScene', sceneSlots:0,
    sceneSha256:'6bc039381e84ac25117741f2d1968ac963d2ddedb96df2a26471250afd6fdc92',
  });
});

test('rejects absent, forged or duplicate legacy backgrounds even when their report would claim zero slots', () => {
  for (const scenes of [[], [{name:'v25BattleScene',kind:'container',children:[]}], [shared, shared]]) {
    assert.throws(() => verifyNativePerformanceLayout([{name:'battlePanel',children:scenes}], ['abyss_ui'], '2.1.2'), /approved|ambiguous/);
  }
  const altered = structuredClone(shared); altered.position[0] += 1;
  assert.throws(() => verifyNativePerformanceLayout([{name:'battlePanel',children:[altered]}], ['abyss_ui'], '2.1.2'), /approved/);
  assert.throws(() => verifyNativePerformanceLayout([{name:'battlePanel',children:[shared]}], ['abyss_ui','abyss_chapter_battle_scene_data'], '2.1.2'), /chapter/);
  assert.throws(() => verifyPerformanceLayoutSource('2.1.2', () => Buffer.concat([legacySource, Buffer.from(' ')])), /approved.*source/);
});

test('v2.2 keeps the chapter-scene contract and cannot claim the historical shared layout', () => {
  assert.equal(performanceLayout('2.2.0').sceneSlots, 249);
  assert.throws(() => verifyNativePerformanceLayout([{name:'battlePanel',children:[shared]}], ['abyss_ui'], '2.2.0'), /chapter/);
  assert.throws(() => verifyNativePerformanceLayout([{name:'battlePanel',children:[{name:'chapterBattleScene'}]}], ['abyss_ui'], '2.2.0'), /paint data/);
});

test('no missing or unreviewed version receives a weaker layout by default', () => {
  for (const version of [undefined, '', '2.0.9', '2.3.0', '3.0.0', '2.01.2', 'v2.1.2', '2.1.2-rc']) {
    assert.throws(() => performanceLayout(version), /approved.*version/);
  }
});

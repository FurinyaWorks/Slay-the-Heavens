import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
// v2.1.1 publication afe80c... / source 06c2577... and reviewed v2.2
// sources 32a15219 and 1f1349ca. Keep each scene generator and geometry
// paired with the revision against which it was reviewed.
const chapterSceneSource = 'scripts/v220-chapter-battle-scenes.mjs';
const chapterGeometrySource = 'scripts/v220-battle-scene-geometry.mjs';
const shared = Object.freeze({sceneHost:'v25BattleScene', sceneSlots:0,
  sceneSha256:'6bc039381e84ac25117741f2d1968ac963d2ddedb96df2a26471250afd6fdc92',
  sourceRevisions:Object.freeze([Object.freeze({
    'scripts/v25-battle-scene.mjs':'7456e0019b9762ee2d81a75ff6ee773f69cf7df38a0ce9cc9664231baea09beb',
  })])});
const chapter = Object.freeze({sceneHost:'chapterBattleScene', sceneSlots:249, sceneSha256:null,
  sourceRevisions:Object.freeze([
    Object.freeze({
      [chapterSceneSource]:'bc08a6d2fbe8365bd2739fa2673b2c1526d398f113078ffdd2a6cc46ec805096',
      [chapterGeometrySource]:'bec4c113aef1ff76bd15cc9cd682a572bf878ace3869cb91b7b5a7a65c2bda84',
    }),
    Object.freeze({
      [chapterSceneSource]:'926e26a5f5be388cbd55f4fbded8ba06908eb1059a2f5d8c65dd51f0079b3b54',
      [chapterGeometrySource]:'045cc18864a9593f5aeb45490299a70d549934149b162d296510635adbaa32cf',
    }),
    Object.freeze({
      [chapterSceneSource]:'00ec77b0e8b8c171269e4ce086747a6a7bbbca471d1d8380f37500e781daafe9',
      [chapterGeometrySource]:'76c333b7e74f4d7b8777ded08d8af2317683bd6055b7c1c56945ac80be53abe8',
    }),
    Object.freeze({
      [chapterSceneSource]:'a0606911fd5312a9077cb32319b03770bbce0b26145f5faeb03494ec3c8c089d',
      [chapterGeometrySource]:'76c333b7e74f4d7b8777ded08d8af2317683bd6055b7c1c56945ac80be53abe8',
    }),
  ])});

export function performanceLayout(version) {
  assert(typeof version === 'string' && /^2\.(?:1|2)\.(?:0|[1-9]\d*)$/.test(version),
    'No approved formal layout for engineering version');
  return version.startsWith('2.1.') ? shared : chapter;
}

export function verifyPerformanceLayoutSource(version, readSource) {
  const contract = performanceLayout(version);
  const paths = Object.keys(contract.sourceRevisions[0]);
  const actual = paths.map(path => sha256(readSource(path)));
  assert(contract.sourceRevisions.some(revision => paths.every((path, index) => actual[index] === revision[path])),
    'Frozen source differs from approved scene source: ' + paths.join(', '));
  return contract;
}

const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
function named(nodes, name) {
  return nodes.flatMap(node => [...(node.name === name ? [node] : []), ...named(node.children ?? [], name)]);
}

export function verifyNativePerformanceLayout(controls, modules, version) {
  const contract = performanceLayout(version);
  const panels = named(controls, 'battlePanel');
  assert.equal(panels.length, 1, 'Missing or ambiguous native battle panel');
  const scenes = named(panels[0].children ?? [], contract.sceneHost);
  assert.equal(scenes.length, 1, 'Missing or ambiguous approved ' + contract.sceneHost + ' scene');
  const packagedChapter = modules.includes('abyss_chapter_battle_scene_data');
  if (contract.sceneSlots === 0) {
    assert(!packagedChapter && named(panels, 'chapterBattleScene').length === 0,
      'v2.1 shared layout cannot include a chapter scene or paint data');
    assert.equal(sha256(JSON.stringify(canonical(scenes[0]))), contract.sceneSha256,
      'Native shared scene differs from the approved published layout');
  } else {
    assert(packagedChapter, 'Native chapter scene requires its packaged paint data');
    assert.equal(named(panels, 'v25BattleScene').length, 0, 'Chapter scene retains an unapproved shared background');
  }
  return {version, sceneHost:contract.sceneHost, sceneSlots:contract.sceneSlots, sceneSha256:contract.sceneSha256};
}

export function verifyPerformanceLayoutReceipt(layout, version) {
  const {sceneHost, sceneSlots, sceneSha256} = performanceLayout(version);
  assert.deepEqual(layout, {version, sceneHost, sceneSlots, sceneSha256},
    'Measured native layout differs from frozen engineering version');
}

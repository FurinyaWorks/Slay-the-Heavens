import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
// v2.1.1 publication afe80c... / source 06c2577... and reviewed v2.2
// source 32a152... . A new layout requires an explicit reviewed contract.
const shared = Object.freeze({sceneHost:'v25BattleScene', sceneSlots:0,
  sceneSha256:'6bc039381e84ac25117741f2d1968ac963d2ddedb96df2a26471250afd6fdc92',
  sources:Object.freeze({'scripts/v25-battle-scene.mjs':'7456e0019b9762ee2d81a75ff6ee773f69cf7df38a0ce9cc9664231baea09beb'})});
const chapter = Object.freeze({sceneHost:'chapterBattleScene', sceneSlots:249, sceneSha256:null,
  sources:Object.freeze({
    'scripts/v220-chapter-battle-scenes.mjs':'bc08a6d2fbe8365bd2739fa2673b2c1526d398f113078ffdd2a6cc46ec805096',
    'scripts/v220-battle-scene-geometry.mjs':'bec4c113aef1ff76bd15cc9cd682a572bf878ace3869cb91b7b5a7a65c2bda84',
  })});

export function performanceLayout(version) {
  assert(typeof version === 'string' && /^2\.(?:1|2)\.(?:0|[1-9]\d*)$/.test(version),
    'No approved formal layout for engineering version');
  return version.startsWith('2.1.') ? shared : chapter;
}

export function verifyPerformanceLayoutSource(version, readSource) {
  const contract = performanceLayout(version);
  for (const [path, expected] of Object.entries(contract.sources)) {
    assert.equal(sha256(readSource(path)), expected, 'Frozen source differs from approved scene source: ' + path);
  }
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

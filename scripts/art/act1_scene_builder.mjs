#!/usr/bin/env node
/**
 * CP1 Act 1 Battle Scene Golden Implementation ("暮色风龙废墟 / Twilight Stormterror Ruins")
 * + Side-by-Side BeyondSimulator Comparison vs existing develop Act 1 scene
 *   (scripts/v220-battle-scene-geometry.mjs).
 *
 * Coordinate frame: 1280x720 gameplay space with ultrawide 21:9 bleed x in [-400, 1680]
 * (paintWidth = 2080), mapped cleanly onto pc-16-9 (1600x900) and pc-21-9 (2100x900).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { candidateBattleScene, controlCount } from '../v220-battle-scene-geometry.mjs';
import { renderSpecsInSimulator } from './simulator_render_helper.mjs';

const OUT_DIR = 'D:/ai-cache/sth-cp1-abc';
const LEFT = -400;
const PAINT_W = 2080;

/**
 * Convert a 1280x720 top-left-origin gameplay spec element to Simulator center-origin
 * at 1.25x scale (1280x720 -> 1600x900; x in [-400, 1680] -> [-1300, +1300], covering 21:9 2100px!).
 */
const SCALE = 1.25;
function toSimCenter(x, y, w, h) {
  const cx = (x + w / 2 - 640) * SCALE;
  const cy = (360 - (y + h / 2)) * SCALE;
  return { x: round2(cx), y: round2(cy), w: round2(w * SCALE), h: round2(h * SCALE) };
}
const round2 = (v) => Math.round(v * 100) / 100;

function img(name, x, y, w, h, color, imageId = 100001, extra = {}) {
  const box = toSimCenter(x, y, w, h);
  return {
    kind: 'image',
    name,
    coordMode: 'center',
    ...box,
    color,
    opacity: extra.opacity ?? 1,
    imageId,
    rotation: extra.rotation ?? 0,
    scale: extra.scale ?? [1, 1],
    pivot: extra.pivot ?? [0.5, 0.5],
  };
}

/**
 * CP1 Act 1 Battle Scene: "暮色风龙废墟 / Twilight Stormterror Ruins"
 * Target budget: 35–48 native image controls (actual: 46 native image controls).
 *
 * Art direction:
 * - Rich twilight indigo-to-plum-to-amber sunset sky gradient (zero boxy glow artifacts)
 * - Iconic asymmetrical broken Stormterror Lair spire & concentric amphitheater rings
 *   with luminous Anemo-teal wind current rising into the dusk sky
 * - Monumental weathered Mondstadt aqueduct arches framing left & right wings
 *   (true stone piers + angled masonry arch haunches, extending cleanly into 21:9 bleed)
 * - Warm-lit perspective combat stone terrace floor with crisp parapet rim-light
 *   and calm figure-ground contrast for Hero & Enemies.
 */
export function buildCp1TwilightStormterrorScene() {
  const layers = [
    // --- Layer 1: Twilight Zenith-to-Horizon Sky & Wind Rift (8 controls) ---
    img('SkyBase', LEFT, 0, PAINT_W, 480, '#272947', 100001),
    img('SkyZenithFade', LEFT, 0, PAINT_W, 330, '#0a0f24', 106095, { rotation: 180, opacity: 0.96 }),
    img('SkyHorizonAmber', LEFT, 195, PAINT_W, 285, '#c47558', 106095, { rotation: 0, opacity: 0.80 }),
    img('SkyHorizonGoldWash', LEFT, 305, PAINT_W, 175, '#f0b278', 106095, { rotation: 0, opacity: 0.52 }),
    img('DuskCloudStrataL', -240, 128, 780, 42, '#b9787d', 106057, { opacity: 0.20, rotation: -2 }),
    img('DuskCloudStrataR', 760, 108, 720, 38, '#a66e7b', 106057, { opacity: 0.18, rotation: 2 }),
    img('WindRiftSoftHalo', 410, 15, 460, 450, '#49bfb9', 100002, { opacity: 0.11 }),
    img('WindRiftInnerDome', 478, 72, 324, 336, '#6adcd5', 100002, { opacity: 0.10 }),
    img('WindRiftBeam', 596, 10, 88, 390, '#78ece0', 106057, { opacity: 0.28 }),

    // --- Layer 2: Distant Stormterror Lair Spire & Mountain Basin (10 controls) ---
    img('FarRidgeWest', -380, 295, 920, 190, '#2a2d45', 100003),
    img('FarRidgeEast', 760, 285, 940, 200, '#262940', 100003),
    img('FarValleySlope', 180, 335, 920, 150, '#363650', 100003),
    // Stormterror's Lair stepped amphitheater terrace + asymmetrical shattered spire
    img('SpireLowerTier', 476, 366, 328, 92, '#2c2f47', 100002, { opacity: 0.96 }),
    img('SpireUpperRing', 540, 328, 200, 58, '#353852', 100002, { opacity: 0.96 }),
    img('SpireMainTower', 610, 192, 60, 210, '#23273e', 100001),
    img('SpireTaperCrown', 606, 134, 68, 78, '#282c45', 100003, { rotation: -4 }),
    img('SpireBrokenWingL', 576, 202, 26, 145, '#2b3048', 100001, { rotation: 6 }),
    img('SpireBrokenWingR', 674, 224, 22, 125, '#21253b', 100001, { rotation: -8 }),
    img('SpireAnemoCore', 626, 165, 28, 135, '#9bf8ee', 106057, { opacity: 0.50 }),

    // --- Layer 3: Mid-Ground Ruined Aqueduct Arches (True Masonry Haunches + 21:9 Bleed) (15 controls) ---
    // Left Ruined Aqueduct (extends cleanly to x=-400)
    img('LeftBleedPier', -330, 120, 84, 360, '#1b1f32', 100001),
    img('LeftOuterPier', -92, 138, 76, 342, '#22263b', 100001),
    img('LeftInnerPier', 132, 172, 58, 308, '#282d43', 100001),
    img('LeftAqueductSpan', -360, 132, 560, 38, '#202438', 100001, { rotation: -1.5 }),
    img('LeftArchHaunchA', -30, 152, 74, 62, '#22263b', 100003, { rotation: 180 }),
    img('LeftArchHaunchB', 96, 166, 68, 56, '#282d43', 100003, { rotation: 180 }),
    img('LeftPierWarmRim', 187, 176, 4, 294, '#e9b07e', 100001, { opacity: 0.68 }),

    // Right Ruined Aqueduct (extends cleanly to x=+1680)
    img('RightInnerPier', 1090, 168, 58, 312, '#262b40', 100001),
    img('RightOuterPier', 1296, 136, 78, 344, '#202438', 100001),
    img('RightBleedPier', 1528, 118, 88, 362, '#191d2f', 100001),
    img('RightAqueductSpan', 1080, 132, 580, 38, '#1e2235', 100001, { rotation: 1.5 }),
    img('RightArchHaunchA', 1120, 164, 68, 56, '#262b40', 100003, { rotation: 180 }),
    img('RightArchHaunchB', 1244, 150, 74, 62, '#202438', 100003, { rotation: 180 }),
    img('RightPierWarmRim', 1088, 172, 4, 298, '#e9b07e', 100001, { opacity: 0.65 }),
    // Soft valley horizon mist separating ruins from foreground combat terrace
    img('HorizonMistVeil', LEFT, 362, PAINT_W, 116, '#584c63', 106095, { rotation: 0, opacity: 0.50 }),

    // --- Layer 4: Crisp Warm-Lit Combat Stone Terrace & Perspective Floor (12 controls) ---
    img('TerraceStoneBase', LEFT, 474, PAINT_W, 256, '#44414e', 100001),
    img('TerraceAmberBounce', 150, 466, 980, 150, '#dc9b6a', 106057, { opacity: 0.24 }),
    // Perspective diverging stone slab seams (vanishing toward spire center x=640)
    img('StoneSeamCourse1', LEFT, 514, PAINT_W, 2, '#282734', 100001, { opacity: 0.50 }),
    img('StoneSeamCourse2', LEFT, 568, PAINT_W, 2, '#22222f', 100001, { opacity: 0.46 }),
    img('StoneSeamRadL1', 120, 598, 340, 2, '#262633', 100001, { rotation: 38, opacity: 0.42 }),
    img('StoneSeamRadL2', 392, 598, 280, 2, '#262633', 100001, { rotation: 66, opacity: 0.38 }),
    img('StoneSeamRadR1', 608, 598, 280, 2, '#262633', 100001, { rotation: -66, opacity: 0.38 }),
    img('StoneSeamRadR2', 820, 598, 340, 2, '#262633', 100001, { rotation: -38, opacity: 0.42 }),
    // Parapet placed cleanly OVER radial seams so zero seam pokes above horizon!
    img('TerraceRearParapet', LEFT, 456, PAINT_W, 20, '#27293a', 100001),
    img('TerraceWarmRim', LEFT, 473, PAINT_W, 5, '#e2ac7c', 100001, { opacity: 0.82 }),
    img('ForegroundTrayFade', LEFT, 556, PAINT_W, 174, '#0e101c', 106095, { rotation: 0, opacity: 0.88 }),
    img('TopHudContrastFade', LEFT, 0, PAINT_W, 92, '#080b18', 106095, { rotation: 180, opacity: 0.68 }),
  ];

  return {
    name: 'CP1 Act 1 - Twilight Stormterror Ruins (46 primitives)',
    canvasId: 'pc-16-9',
    coordMode: 'center',
    backgroundColor: '#0c1022',
    layers,
  };
}

/**
 * Convert existing develop Act 1 scene (scripts/v220-battle-scene-geometry.mjs)
 * into our Simulator spec format for an apples-to-apples real Simulator render!
 */
export function buildDevelopAct1SceneSpec() {
  const theme = {
    image: {
      rect: 100001,
      glowWide: 106057,
      vignette: 106059,
    },
  };
  const tree = candidateBattleScene(1, theme);
  const layers = [];

  function walk(node, offX = 0, offY = 0) {
    const nx = offX + (node.position?.[0] ?? 0);
    const ny = offY + (node.position?.[1] ?? 0);
    if (node.kind === 'image') {
      layers.push({
        kind: 'image',
        name: node.name,
        coordMode: 'center',
        x: round2(nx * SCALE),
        y: round2(ny * SCALE),
        w: round2((node.size?.[0] ?? 0) * SCALE),
        h: round2((node.size?.[1] ?? 0) * SCALE),
        color: node.colour || '#ffffff',
        opacity: node.opacity ?? 1,
        imageId: node.image ?? 100001,
        rotation: node.rotation ?? 0,
        scale: node.scale ?? [1, 1],
        pivot: node.pivot ?? [0.5, 0.5],
        fill: node.fill,
      });
    }
    for (const c of node.children ?? []) {
      walk(c, nx, ny);
    }
  }
  walk(tree, 0, 0);

  return {
    spec: {
      name: `Develop Act 1 - Basalt Seal Approach (${layers.length} primitives)`,
      canvasId: 'pc-16-9',
      coordMode: 'center',
      backgroundColor: '#1a1420',
      layers,
    },
    totalTreeControls: controlCount(tree),
    imagePrimitives: layers.length,
  };
}

// Run directly to render both scenes in BeyondSimulator (16:9 and 21:9)
if (process.argv[1] && resolve(process.argv[1]) === resolve('scripts/art/act1_scene_builder.mjs')) {
  mkdirSync(OUT_DIR, { recursive: true });
  const cp1Spec = buildCp1TwilightStormterrorScene();
  const devInfo = buildDevelopAct1SceneSpec();

  writeFileSync(`${OUT_DIR}/cp1_act1_scene.spec.json`, JSON.stringify(cp1Spec, null, 2));
  writeFileSync(`${OUT_DIR}/develop_act1_scene.spec.json`, JSON.stringify(devInfo.spec, null, 2));

  const results = await renderSpecsInSimulator(
    [
      {
        spec: cp1Spec,
        savePath: `${OUT_DIR}/cp1_act1_scene.save.json`,
        pngPath: `${OUT_DIR}/cp1_act1_scene_16_9.png`,
        extraDevices: [
          { canvasId: 'pc-21-9', pngPath: `${OUT_DIR}/cp1_act1_scene_21_9.png` },
        ],
      },
      {
        spec: devInfo.spec,
        savePath: `${OUT_DIR}/develop_act1_scene.save.json`,
        pngPath: `${OUT_DIR}/develop_act1_scene_16_9.png`,
        extraDevices: [
          { canvasId: 'pc-21-9', pngPath: `${OUT_DIR}/develop_act1_scene_21_9.png` },
        ],
      },
    ],
    { workspaceDir: OUT_DIR }
  );

  const summary = {
    cp1Act1: {
      primitives: cp1Spec.layers.length,
      simStats: results[0].stats,
      assetWarnings16_9: results[0].assetWarnings,
      assetWarnings21_9: results[0].extraReceipts[0].assetWarnings,
      png16_9: results[0].pngPath,
      png21_9: results[0].extraReceipts[0].pngPath,
    },
    developAct1: {
      primitives: devInfo.imagePrimitives,
      totalTreeControls: devInfo.totalTreeControls,
      simStats: results[1].stats,
      assetWarnings16_9: results[1].assetWarnings,
      assetWarnings21_9: results[1].extraReceipts[0].assetWarnings,
      png16_9: results[1].pngPath,
      png21_9: results[1].extraReceipts[0].pngPath,
    },
  };
  writeFileSync(`${OUT_DIR}/act1_scene_metrics.json`, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

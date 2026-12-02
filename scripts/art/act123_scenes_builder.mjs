#!/usr/bin/env node
/**
 * CP2 Golden Battle Scenes Builder (Act 1, Act 2, Act 3)
 *
 * Produces:
 *   - data/art/chapter-battle-scenes-golden.json (production golden scene data)
 *   - Real BeyondSimulator renders (16:9 + 21:9) & triptych under D:\ai-cache\sth-cp2-cp3\
 *
 * Budget: 40–52 native image controls per act (vs 190–229 in legacy geometry!)
 * Native IDs ONLY:
 *   100001 (solid rect), 100002 (disc/ellipse), 100003 (triangle),
 *   106095 (linear gradient), 106057 (radial soft glow), 106059 (soft radial vignette)
 *
 * Coordinate frame: 1280x720 gameplay space with full 21:9 ultrawide bleed x in [-400, 1680]
 * (paintWidth = 2080), mapped cleanly onto pc-16-9 (1600x900) and pc-21-9 (2100x900).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { renderSpecsInSimulator } from './simulator_render_helper.mjs';

const OUT_DIR = 'D:/ai-cache/sth-cp2-cp3';
const GOLDEN_JSON_PATH = resolve('data/art/chapter-battle-scenes-golden.json');
const PYTHON_EXE = 'C:/Users/Administrator/AppData/Local/Programs/Python/Python312/python.exe';

const LEFT = -400;
const PAINT_W = 2080;
const SCALE = 1.25;
const ALLOWED_IDS = new Set([100001, 100002, 100003, 106095, 106057, 106059]);

const round2 = (v) => Math.round(v * 100) / 100;

function toSimCenter(x, y, w, h) {
  const cx = (x + w / 2 - 640) * SCALE;
  const cy = (360 - (y + h / 2)) * SCALE;
  return { x: round2(cx), y: round2(cy), w: round2(w * SCALE), h: round2(h * SCALE) };
}

function img(name, x, y, w, h, color, imageId = 100001, extra = {}) {
  if (!ALLOWED_IDS.has(imageId)) {
    throw new Error(`Disallowed native imageId ${imageId} in ${name}`);
  }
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
    gameplayBox: [round2(x), round2(y), round2(w), round2(h)],
  };
}

/**
 * Act 1: 暮色风龙废墟 / Twilight Stormterror Ruins (46 native image controls)
 * Reused & refined from verified CP1 Golden Act 1.
 */
export function buildAct1Scene() {
  const layers = [
    // --- Layer 1: Twilight Zenith-to-Horizon Sky & Wind Rift (9 controls) ---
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
    img('SpireLowerTier', 476, 366, 328, 92, '#2c2f47', 100002, { opacity: 0.96 }),
    img('SpireUpperRing', 540, 328, 200, 58, '#353852', 100002, { opacity: 0.96 }),
    img('SpireMainTower', 610, 192, 60, 210, '#23273e', 100001),
    img('SpireTaperCrown', 606, 134, 68, 78, '#282c45', 100003, { rotation: -4 }),
    img('SpireBrokenWingL', 576, 202, 26, 145, '#2b3048', 100001, { rotation: 6 }),
    img('SpireBrokenWingR', 674, 224, 22, 125, '#21253b', 100001, { rotation: -8 }),
    img('SpireAnemoCore', 626, 165, 28, 135, '#9bf8ee', 106057, { opacity: 0.50 }),

    // --- Layer 3: Mid-Ground Ruined Aqueduct Arches + 21:9 Bleed (15 controls) ---
    img('LeftBleedPier', -330, 120, 84, 360, '#1b1f32', 100001),
    img('LeftOuterPier', -92, 138, 76, 342, '#22263b', 100001),
    img('LeftInnerPier', 132, 172, 58, 308, '#282d43', 100001),
    img('LeftAqueductSpan', -360, 132, 560, 38, '#202438', 100001, { rotation: -1.5 }),
    img('LeftArchHaunchA', -30, 152, 74, 62, '#22263b', 100003, { rotation: 180 }),
    img('LeftArchHaunchB', 96, 166, 68, 56, '#282d43', 100003, { rotation: 180 }),
    img('LeftPierWarmRim', 187, 176, 4, 294, '#e9b07e', 100001, { opacity: 0.68 }),

    img('RightInnerPier', 1090, 168, 58, 312, '#262b40', 100001),
    img('RightOuterPier', 1296, 136, 78, 344, '#202438', 100001),
    img('RightBleedPier', 1528, 118, 88, 362, '#191d2f', 100001),
    img('RightAqueductSpan', 1080, 132, 580, 38, '#1e2235', 100001, { rotation: 1.5 }),
    img('RightArchHaunchA', 1120, 164, 68, 56, '#262b40', 100003, { rotation: 180 }),
    img('RightArchHaunchB', 1244, 150, 74, 62, '#202438', 100003, { rotation: 180 }),
    img('RightPierWarmRim', 1088, 172, 4, 298, '#e9b07e', 100001, { opacity: 0.65 }),
    img('HorizonMistVeil', LEFT, 362, PAINT_W, 116, '#584c63', 106095, { rotation: 0, opacity: 0.50 }),

    // --- Layer 4: Crisp Warm-Lit Combat Stone Terrace & Perspective Floor (12 controls) ---
    img('TerraceStoneBase', LEFT, 474, PAINT_W, 256, '#44414e', 100001),
    img('TerraceAmberBounce', 150, 466, 980, 150, '#dc9b6a', 106057, { opacity: 0.24 }),
    img('StoneSeamCourse1', LEFT, 514, PAINT_W, 2, '#282734', 100001, { opacity: 0.50 }),
    img('StoneSeamCourse2', LEFT, 568, PAINT_W, 2, '#22222f', 100001, { opacity: 0.46 }),
    img('StoneSeamRadL1', 120, 598, 340, 2, '#262633', 100001, { rotation: 38, opacity: 0.42 }),
    img('StoneSeamRadL2', 392, 598, 280, 2, '#262633', 100001, { rotation: 66, opacity: 0.38 }),
    img('StoneSeamRadR1', 608, 598, 280, 2, '#262633', 100001, { rotation: -66, opacity: 0.38 }),
    img('StoneSeamRadR2', 820, 598, 340, 2, '#262633', 100001, { rotation: -38, opacity: 0.42 }),
    img('TerraceRearParapet', LEFT, 456, PAINT_W, 20, '#27293a', 100001),
    img('TerraceWarmRim', LEFT, 473, PAINT_W, 5, '#e2ac7c', 100001, { opacity: 0.82 }),
    img('ForegroundTrayFade', LEFT, 556, PAINT_W, 174, '#0e101c', 106095, { rotation: 0, opacity: 0.88 }),
    img('TopHudContrastFade', LEFT, 0, PAINT_W, 92, '#080b18', 106095, { rotation: 180, opacity: 0.68 }),
  ];

  return {
    id: 'act1',
    act: 1,
    titleZh: '暮色风龙废墟',
    titleEn: 'Twilight Stormterror Ruins',
    name: `Golden Act 1 - Twilight Stormterror Ruins (${layers.length} primitives)`,
    canvasId: 'pc-16-9',
    coordMode: 'center',
    backgroundColor: '#0c1022',
    groundY: 474,
    bleedX: [LEFT, LEFT + PAINT_W],
    primitiveCount: layers.length,
    layers,
  };
}

/**
 * Act 2: 琥珀暮色璃月露台 / Amber Dusk Liyue Karst Terrace (48 native image controls)
 *
 * Art direction:
 * - Warm burnt-plum zenith melting into amber-crimson sunset & golden sun disc glow
 * - Layered misty Liyue karst mountain spires (Jueyun Karst silhouettes + golden mist sea)
 * - Distant gilded Liyue pavilion / tiered pagoda crowning the central karst peak
 * - Carved warm stone terrace balustrade with glowing amber stone lanterns framing left & right wings
 * - Slate-amber perspective stone combat floor with crisp figure-ground contrast for Hero & Enemies
 */
export function buildAct2Scene() {
  const layers = [
    // --- Layer 1: Warm Amber-Crimson Sunset Sky & Golden Sun Halo (9 controls) ---
    img('SkyBase', LEFT, 0, PAINT_W, 480, '#4a2632', 100001),
    img('SkyZenithPlum', LEFT, 0, PAINT_W, 300, '#1a1122', 106095, { rotation: 180, opacity: 0.94 }),
    img('SkyCrimsonBand', LEFT, 145, PAINT_W, 260, '#a84438', 106095, { rotation: 0, opacity: 0.78 }),
    img('SkyAmberHorizon', LEFT, 255, PAINT_W, 225, '#ec984c', 106095, { rotation: 0, opacity: 0.82 }),
    img('SunOuterHalo', 390, 28, 500, 480, '#f5a64d', 100002, { opacity: 0.13 }),
    img('SunMidHalo', 475, 110, 330, 320, '#fcc46e', 100002, { opacity: 0.16 }),
    img('SunDisc', 544, 178, 192, 192, '#ffe5a8', 100002, { opacity: 0.28 }),
    img('SunsetCloudL', -180, 120, 740, 36, '#e89668', 106057, { opacity: 0.22, rotation: -3 }),
    img('SunsetCloudR', 740, 102, 760, 38, '#e2885c', 106057, { opacity: 0.20, rotation: 2.5 }),

    // --- Layer 2: Layered Misty Liyue Karst Peaks & Gilded Pagoda (15 controls) ---
    // Far misty karst spires (staggered heights & widths for organic Jueyun Karst silhouettes)
    img('FarKarstW1', -260, 198, 260, 272, '#6a3d3f', 100003),
    img('FarKarstW2', 170, 212, 165, 258, '#764644', 100003),
    img('FarKarstE1', 925, 196, 178, 276, '#714242', 100003),
    img('FarKarstE2', 1270, 186, 270, 284, '#62383c', 100003),
    img('FarMistBand', LEFT, 300, PAINT_W, 178, '#e8a466', 106095, { rotation: 0, opacity: 0.42 }),
    // Mid karst cliffs & central peak supporting the gilded pagoda
    img('MidKarstLeft', -360, 246, 560, 234, '#3d252b', 100003),
    img('MidKarstRight', 1060, 240, 620, 240, '#3a2329', 100003),
    img('CenterKarstBase', 430, 286, 420, 194, '#442a2e', 100003),
    // Distant Gilded Liyue Pagoda Silhouette (clean stepped eaves + warm interior glow)
    img('PagodaBody', 610, 248, 60, 74, '#351f24', 100001),
    img('PagodaEaveLower', 572, 274, 136, 22, '#2d1a20', 100003),
    img('PagodaEaveUpper', 586, 240, 108, 22, '#2b181e', 100003),
    img('PagodaRoofCrown', 600, 206, 80, 38, '#28161c', 100003),
    img('PagodaFinial', 637, 184, 6, 28, '#f0b868', 100001, { opacity: 0.88 }),
    img('PagodaWarmWindow', 626, 256, 28, 42, '#ffcf74', 106057, { opacity: 0.65 }),
    img('MidMistVeil', LEFT, 356, PAINT_W, 122, '#7d4a3f', 106095, { rotation: 0, opacity: 0.48 }),

    // --- Layer 3: Stone Terrace Balustrade Pillars & Glowing Liyue Lanterns (13 controls) ---
    // Left terrace pillar + warm stone lantern
    img('LeftBleedPillar', -330, 190, 78, 284, '#24181e', 100001),
    img('LeftPillarShaft', 106, 294, 52, 178, '#332328', 100001),
    img('LeftPillarCap', 94, 282, 76, 16, '#483033', 100001),
    img('LeftLanternRoof', 100, 244, 64, 22, '#2d1c22', 100003),
    img('LeftLanternCore', 118, 262, 28, 22, '#ffd47e', 100001, { opacity: 0.92 }),
    img('LeftLanternGlow', 62, 210, 140, 130, '#ffaa44', 106057, { opacity: 0.42 }),
    // Right terrace pillar + warm stone lantern
    img('RightBleedPillar', 1532, 190, 78, 284, '#22161c', 100001),
    img('RightPillarShaft', 1122, 294, 52, 178, '#312126', 100001),
    img('RightPillarCap', 1110, 282, 76, 16, '#462e31', 100001),
    img('RightLanternRoof', 1116, 244, 64, 22, '#2b1a20', 100003),
    img('RightLanternCore', 1134, 262, 28, 22, '#ffd47e', 100001, { opacity: 0.92 }),
    img('RightLanternGlow', 1078, 210, 140, 130, '#ffaa44', 106057, { opacity: 0.42 }),
    // Carved horizontal stone balustrade rail spanning ultrawide bleed
    img('BalustradeRailTop', LEFT, 412, PAINT_W, 12, '#493334', 100001),

    // --- Layer 4: Warm Slate-Amber Perspective Combat Stone Floor (12 controls) ---
    img('TerraceStoneBase', LEFT, 474, PAINT_W, 256, '#4a3d3b', 100001),
    img('TerraceSunsetBounce', 160, 462, 960, 154, '#f0a65c', 106057, { opacity: 0.25 }),
    img('StoneSeamCourse1', LEFT, 516, PAINT_W, 2, '#2c2324', 100001, { opacity: 0.50 }),
    img('StoneSeamCourse2', LEFT, 570, PAINT_W, 2, '#251d1f', 100001, { opacity: 0.46 }),
    img('StoneSeamRadL1', 120, 598, 340, 2, '#2a2123', 100001, { rotation: 38, opacity: 0.42 }),
    img('StoneSeamRadL2', 392, 598, 280, 2, '#2a2123', 100001, { rotation: 66, opacity: 0.38 }),
    img('StoneSeamRadR1', 608, 598, 280, 2, '#2a2123', 100001, { rotation: -66, opacity: 0.38 }),
    img('StoneSeamRadR2', 820, 598, 340, 2, '#2a2123', 100001, { rotation: -38, opacity: 0.42 }),
    // Parapet & golden sunset rim placed cleanly OVER radial seams -> ZERO z-seam artifacts!
    img('TerraceRearParapet', LEFT, 452, PAINT_W, 24, '#2d2024', 100001),
    img('TerraceGoldRim', LEFT, 473, PAINT_W, 5, '#f2b86d', 100001, { opacity: 0.86 }),
    img('ForegroundTrayFade', LEFT, 556, PAINT_W, 174, '#140e12', 106095, { rotation: 0, opacity: 0.88 }),
    img('TopHudContrastFade', LEFT, 0, PAINT_W, 92, '#100a14', 106095, { rotation: 180, opacity: 0.72 }),
  ];

  return {
    id: 'act2',
    act: 2,
    titleZh: '琥珀暮色璃月露台',
    titleEn: 'Amber Dusk Liyue Karst Terrace',
    name: `Golden Act 2 - Amber Dusk Liyue Karst Terrace (${layers.length} primitives)`,
    canvasId: 'pc-16-9',
    coordMode: 'center',
    backgroundColor: '#1a101d',
    groundY: 474,
    bleedX: [LEFT, LEFT + PAINT_W],
    primitiveCount: layers.length,
    layers,
  };
}

/**
 * Act 3: 渊下黑曜地脉殿 / Abyssal Obsidian Ley-Line Cavern (48 native image controls)
 *
 * Art direction:
 * - Deep abyssal indigo-violet vaulted cavern ceiling & cavernous vignette depth
 * - Dramatic central luminous cyan-violet Ley-Line energy pillar & floating concentric arcane rings
 * - Flanking angled obsidian monoliths with crisp cyan energy rim-lights (extending into 21:9 bleed)
 * - Dark reflective obsidian stone arena floor with subtle cyan Ley-Line bounce & zero z-seam artifacts
 */
export function buildAct3Scene() {
  const layers = [
    // --- Layer 1: Deep Abyssal Indigo-Violet Cavern Backdrop & Circular Ley-Line Halos (9 controls) ---
    img('CavernBase', LEFT, 0, PAINT_W, 480, '#161430', 100001),
    img('CavernZenithVoid', LEFT, 0, PAINT_W, 310, '#070816', 106095, { rotation: 180, opacity: 0.96 }),
    img('CavernHorizonViolet', LEFT, 220, PAINT_W, 260, '#3a2564', 106095, { rotation: 0, opacity: 0.68 }),
    img('LeyOuterHalo', 350, -10, 580, 560, '#6a46d4', 100002, { opacity: 0.13 }),
    img('LeyMidHalo', 430, 54, 420, 400, '#3ca0d8', 100002, { opacity: 0.14 }),
    img('LeyInnerHalo', 504, 118, 272, 268, '#4be4f6', 100002, { opacity: 0.14 }),
    img('CavernVaultArchL', -400, -10, 740, 230, '#0c0d1f', 100003, { rotation: 180 }),
    img('CavernVaultArchR', 940, -10, 740, 230, '#0c0d1f', 100003, { rotation: 180 }),
    img('CavernDeepVignette', LEFT, 0, PAINT_W, 474, '#080918', 106059, { opacity: 0.28 }),

    // --- Layer 2: Central Luminous Ley-Line Pillar & Floating Arcane Rings (11 controls) ---
    img('LeyDistantCragL', -220, 290, 760, 190, '#191834', 100003),
    img('LeyDistantCragR', 740, 286, 760, 194, '#181732', 100003),
    img('LeyAltarBase', 470, 396, 340, 82, '#1d1b3b', 100002),
    // Concentric floating arcane rings placed around the Ley-Line axis (beam shines cleanly through!)
    img('ArcaneRingOuter', 450, 174, 380, 108, '#4be4f5', 100002, { rotation: -8, opacity: 0.28 }),
    img('ArcaneRingOuterCut', 466, 180, 348, 96, '#1a183c', 100002, { rotation: -8, opacity: 0.42 }),
    img('ArcaneRingInner', 514, 214, 252, 72, '#9e6cff', 100002, { rotation: 11, opacity: 0.38 }),
    img('ArcaneRingInnerCut', 526, 219, 228, 62, '#1c1942', 100002, { rotation: 11, opacity: 0.36 }),
    img('LeyBeamHalo', 586, 10, 108, 454, '#3ae4f6', 106057, { opacity: 0.42 }),
    img('LeyBeamCore', 626, 16, 28, 442, '#cdfbff', 106057, { opacity: 0.80 }),
    img('FloatingShardL', 454, 128, 22, 48, '#2b2858', 100003, { rotation: 16 }),
    img('FloatingShardR', 804, 138, 20, 44, '#292652', 100003, { rotation: -18 }),

    // --- Layer 3: Flanking Angled Obsidian Monoliths with Cyan Rim-Lights (15 controls) ---
    // Left monolith cluster (extends across 21:9 left bleed, crisp angled monoliths)
    img('LeftBleedMonolith', -360, 96, 126, 382, '#0f1022', 100001, { rotation: 4 }),
    img('LeftOuterMonolith', -98, 128, 96, 352, '#14152b', 100001, { rotation: 6 }),
    img('LeftInnerMonolith', 124, 172, 72, 308, '#1b1d38', 100001, { rotation: 8 }),
    img('LeftInnerBevel', 127, 154, 70, 26, '#232648', 100001, { rotation: 8 }),
    img('LeftOuterRimCyan', -2, 136, 4, 332, '#4ae8f8', 100001, { rotation: 6, opacity: 0.48 }),
    img('LeftInnerRimCyan', 194, 176, 4, 294, '#5cf2ff', 100001, { rotation: 8, opacity: 0.82 }),
    img('LeftRuneNode', 148, 256, 16, 46, '#4be8fa', 106057, { rotation: 8, opacity: 0.56 }),

    // Right monolith cluster (extends across 21:9 right bleed)
    img('RightInnerMonolith', 1084, 172, 72, 308, '#1a1c36', 100001, { rotation: -8 }),
    img('RightInnerBevel', 1083, 154, 70, 26, '#222546', 100001, { rotation: -8 }),
    img('RightOuterMonolith', 1282, 128, 96, 352, '#131429', 100001, { rotation: -6 }),
    img('RightBleedMonolith', 1514, 96, 126, 382, '#0e0f20', 100001, { rotation: -4 }),
    img('RightInnerRimCyan', 1082, 176, 4, 294, '#5cf2ff', 100001, { rotation: -8, opacity: 0.82 }),
    img('RightOuterRimCyan', 1280, 136, 4, 332, '#4ae8f8', 100001, { rotation: -6, opacity: 0.48 }),
    img('RightRuneNode', 1116, 256, 16, 46, '#4be8fa', 106057, { rotation: -8, opacity: 0.56 }),
    // Low abyssal floor mist separating cavern depth from combat floor
    img('AbyssalMistVeil', LEFT, 372, PAINT_W, 106, '#392868', 106095, { rotation: 0, opacity: 0.52 }),

    // --- Layer 4: Dark Reflective Obsidian Arena Floor (13 controls) ---
    img('ObsidianFloorBase', LEFT, 474, PAINT_W, 256, '#23243b', 100001),
    img('ObsidianCyanReflection', 310, 468, 660, 166, '#32cde8', 106057, { opacity: 0.24 }),
    img('ObsidianVioletSheen', 80, 488, 1120, 144, '#6b48c8', 106057, { opacity: 0.16 }),
    img('StoneSeamCourse1', LEFT, 514, PAINT_W, 2, '#131426', 100001, { opacity: 0.58 }),
    img('StoneSeamCourse2', LEFT, 568, PAINT_W, 2, '#101122', 100001, { opacity: 0.54 }),
    img('StoneSeamRadL1', 120, 598, 340, 2, '#14162a', 100001, { rotation: 38, opacity: 0.50 }),
    img('StoneSeamRadL2', 392, 598, 280, 2, '#14162a', 100001, { rotation: 66, opacity: 0.45 }),
    img('StoneSeamRadR1', 608, 598, 280, 2, '#14162a', 100001, { rotation: -66, opacity: 0.45 }),
    img('StoneSeamRadR2', 820, 598, 340, 2, '#14162a', 100001, { rotation: -38, opacity: 0.50 }),
    // Parapet + luminous cyan Ley-Line rim placed cleanly OVER radial seams!
    img('ObsidianRearParapet', LEFT, 456, PAINT_W, 20, '#14152c', 100001),
    img('ObsidianCyanRim', LEFT, 473, PAINT_W, 4, '#5ceeff', 100001, { opacity: 0.76 }),
    img('ForegroundTrayFade', LEFT, 556, PAINT_W, 174, '#080914', 106095, { rotation: 0, opacity: 0.90 }),
    img('TopHudContrastFade', LEFT, 0, PAINT_W, 92, '#050610', 106095, { rotation: 180, opacity: 0.72 }),
  ];

  return {
    id: 'act3',
    act: 3,
    titleZh: '渊下黑曜地脉殿',
    titleEn: 'Abyssal Obsidian Ley-Line Cavern',
    name: `Golden Act 3 - Abyssal Obsidian Ley-Line Cavern (${layers.length} primitives)`,
    canvasId: 'pc-16-9',
    coordMode: 'center',
    backgroundColor: '#090a18',
    groundY: 474,
    bleedX: [LEFT, LEFT + PAINT_W],
    primitiveCount: layers.length,
    layers,
  };
}

export function buildAllGoldenScenes() {
  const act1 = buildAct1Scene();
  const act2 = buildAct2Scene();
  const act3 = buildAct3Scene();
  for (const s of [act1, act2, act3]) {
    if (s.primitiveCount < 40 || s.primitiveCount > 52) {
      throw new Error(`Scene ${s.id} count ${s.primitiveCount} outside target 40-52 budget`);
    }
  }
  return {
    schemaVersion: 1,
    coordinateFrame: {
      gameplayWidth: 1280,
      gameplayHeight: 720,
      bleedX: [LEFT, LEFT + PAINT_W],
      paintWidth: PAINT_W,
      simulatorScale: SCALE,
    },
    allowedNativeImageIds: [...ALLOWED_IDS],
    scenes: { act1, act2, act3 },
  };
}

function composeTriptych(act1Png, act2Png, act3Png, outPng, counts) {
  const py = `
from PIL import Image, ImageDraw, ImageFont
import sys

p1, p2, p3, out_path, c1, c2, c3 = sys.argv[1:8]
imgs = [Image.open(p).convert("RGB") for p in (p1, p2, p3)]
tile_w, tile_h = 600, 338
pad = 24
header_h = 74
footer_h = 46
W = tile_w * 3 + pad * 4
H = header_h + tile_h + footer_h + pad

canvas = Image.new("RGB", (W, H), (14, 16, 28))
draw = ImageDraw.Draw(canvas)

def get_font(size):
    for cand in [
        "C:/Windows/Fonts/msyhbd.ttc",
        "C:/Windows/Fonts/msyh.ttc",
        "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arial.ttf",
    ]:
        try:
            return ImageFont.truetype(cand, size)
        except Exception:
            pass
    return ImageFont.load_default()

f_title = get_font(26)
f_cap = get_font(18)

draw.text((pad, 20), "CP2 Golden Battle Scenes Triptych (Act 1-3 · BeyondSimulator 16:9 · 40-52 Native Primitives/Act)", fill=(244, 224, 178), font=f_title)

labels = [
    f"Act 1 · 暮色风龙废墟 ({c1} prims)",
    f"Act 2 · 琥珀暮色璃月露台 ({c2} prims)",
    f"Act 3 · 渊下黑曜地脉殿 ({c3} prims)",
]
for i, (im, label) in enumerate(zip(imgs, labels)):
    x = pad + i * (tile_w + pad)
    y = header_h
    resized = im.resize((tile_w, tile_h), Image.Resampling.LANCZOS)
    draw.rectangle([x - 2, y - 2, x + tile_w + 1, y + tile_h + 1], outline=(98, 108, 146), width=2)
    canvas.paste(resized, (x, y))
    draw.text((x + 6, y + tile_h + 10), label, fill=(224, 232, 248), font=f_cap)

canvas.save(out_path)
print("SAVED_TRIPTYCH:", out_path)
`;
  execFileSync(PYTHON_EXE, ['-c', py, act1Png, act2Png, act3Png, outPng, String(counts[0]), String(counts[1]), String(counts[2])], {
    stdio: 'inherit',
  });
}

if (process.argv[1] && resolve(process.argv[1]) === resolve('scripts/art/act123_scenes_builder.mjs')) {
  mkdirSync(OUT_DIR, { recursive: true });
  const golden = buildAllGoldenScenes();
  writeFileSync(GOLDEN_JSON_PATH, JSON.stringify(golden, null, 2));

  const { act1, act2, act3 } = golden.scenes;
  const jobs = [act1, act2, act3].map((scene) => ({
    spec: scene,
    savePath: `${OUT_DIR}/${scene.id}.save.json`,
    pngPath: `${OUT_DIR}/${scene.id}_16_9.png`,
    extraDevices: [
      { canvasId: 'pc-21-9', pngPath: `${OUT_DIR}/${scene.id}_21_9.png` },
    ],
  }));

  const results = await renderSpecsInSimulator(jobs, { workspaceDir: OUT_DIR });

  composeTriptych(
    `${OUT_DIR}/act1_16_9.png`,
    `${OUT_DIR}/act2_16_9.png`,
    `${OUT_DIR}/act3_16_9.png`,
    `${OUT_DIR}/act123_triptych_16_9.png`,
    [act1.primitiveCount, act2.primitiveCount, act3.primitiveCount]
  );

  const summary = results.map((r, idx) => {
    const s = [act1, act2, act3][idx];
    return {
      id: s.id,
      title: `${s.titleZh} / ${s.titleEn}`,
      primitiveCount: s.primitiveCount,
      simStats: r.stats,
      assetWarnings16_9: r.assetWarnings,
      assetWarnings21_9: r.extraReceipts[0].assetWarnings,
      png16_9: r.pngPath,
      png21_9: r.extraReceipts[0].pngPath,
    };
  });
  writeFileSync(`${OUT_DIR}/act123_metrics.json`, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

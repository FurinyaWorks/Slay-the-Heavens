import {collectorThrone, groundY, paintWidth, sceneHeight} from './v220-battle-scene-geometry.mjs';
import {refinedReleaseMonsterIds} from './refined-release-monsters.mjs';

const batchSize = 60;
const backgroundCapacity = 261;
const totalSlotCount = 250;
const nativeEdgeBleed = .45;
const left = -400;
const right = 1680;
export const chapterBattleSceneHost = 'chapterBattleScene';

const children = node => node.controls ?? node.children ?? [];
const find = (node, name) => children(node).find(child => child.name === name);
const isBasicShape = image => image.image >= 100001 && image.image <= 100006;
const rounded = value => Math.round(value * 1000) / 1000;
const nativePoint = ([x, y]) => [x - 640, 338 - y];

// Exact 4-layer deterministic 250-slot pool: 214 Basic + 36 Gallery/Stretch.
// Every act and encounter mood reuses these fixed renderer-family ranges.
const SLOT_RANGES = Object.freeze({
  l1SkyBase:   {start: 0,   count: 1,   basic: true},  // slot 1
  l1SkyGlows:  {start: 1,   count: 3,   basic: false}, // slots 2..4
  l1FarShapes: {start: 4,   count: 41,  basic: true},  // slots 5..45
  l1Mist:      {start: 45,  count: 3,   basic: false}, // slots 46..48
  l1Accents:   {start: 48,  count: 4,   basic: false}, // slots 49..52
  l2MidShapes: {start: 52,  count: 102, basic: true},  // slots 53..154
  l2FocalGlow: {start: 154, count: 4,   basic: false}, // slots 155..158 (155,156 = ambient shimmer)
  l2LightRay:  {start: 158, count: 4,   basic: false}, // slots 159..162 (159 = ambient shimmer)
  l2MoodLight: {start: 162, count: 4,   basic: false}, // slots 163..166 (163,164,165 = mood; 166 = accent)
  l3Floor:     {start: 166, count: 54,  basic: true},  // slots 167..220 (203..220 reserve space for Collector throne)
  l3FloorFx:   {start: 220, count: 6,   basic: false}, // slots 221..226 (AO, light pool, bounce, hero shadow, mist)
  l4FgShapes:  {start: 226, count: 16,  basic: true},  // slots 227..242 (dark foreground silhouettes)
  l4FrameFx:   {start: 242, count: 5,   basic: false}, // slots 243..247 (hand fade, top fade, vignette + L/R mood rims)
  l4Motes:     {start: 247, count: 3,   basic: false}, // slots 248..250 (3 ambient micro-motion motes)
});

// 1-based slot indices for the 6 encounter mood slots and 6 ambient motion slots.
export const MOOD_SLOT_INDICES = Object.freeze([163, 164, 165, 245, 246, 247]);
export const AMBIENT_SHIMMER_SLOTS = Object.freeze([155, 156, 159]);
export const AMBIENT_MOTE_SLOTS = Object.freeze([248, 249, 250]);

// Visible sole row and opaque foot ranges relative to the centre of the
// 106px refined release matte.
const measuredStances = Object.freeze({
  acid_slime_s: [38, [[-22, 20]]], acid_slime_m: [46, [[-26, 25]]], acid_slime_l: [45, [[-26, 23]]],
  spike_slime_s: [30, [[-35, 22]]], spike_slime_m: [38, [[-23, 17]]], spike_slime_l: [22, [[-24, 24]]],
  slime_boss: [38, [[-37, 33]]],
  blue_guard: [47, [[-28, -13], [26, 43]]], taskmaster: [47, [[-24, -7], [12, 29]]],
  red_guard: [47, [[-41, -25], [25, 42]]],
  red_louse: [50, [[10, 17]]], green_louse: [44, [[-12, 5]]], raven_adept: [46, [[4, 10], [16, 22]]],
  looter: [46, [[-21, -15], [13, 20]]], mugger: [48, [[-26, -15], [14, 29]]],
  sneaky_gremlin: [45, [[-17, 0], [13, 30]]], shield_gremlin: [44, [[-35, -18], [34, 45]]],
  wizard_gremlin: [49, [[-2, 0]]], mad_gremlin: [42, [[-16, -3], [9, 15]]], fat_gremlin: [44, [[13, 20]]],
  jaw_worm: [44, [[-17, 13]]], fungi_beast: [47, [[-2, 7]]],
  lagavulin: [48, [[-40, -6], [18, 45]]], guardian: [48, [[-40, -18], [15, 35]]],
  centurion: [52, [[14, 30]]], mystic: [47, [[21, 31]]],
  snake_plant: [43, [[-25, 28]]], shelled_parasite: [44, [[-14, -8], [6, 12]]],
  snecko: [33, [[-26, -15], [27, 38]]], automaton: [46, [[-23, -5], [2, 26]]],
  // Champ's raised forefoot ends five matte rows above the weight-bearing sole.
  champ: [48, [[10, 30]]],
  // Measure the body above the baked contact ellipse and keep that ellipse.
  gremlin_nob: [43, []], chosen: [43, []], torch_head: [34, []], gremlin_leader: [43, []],
});
const sourceAltitudeStances = Object.freeze({
  sentry: 'hovering', hexaghost: 'hovering', spheric_guardian: 'hovering',
  book_of_stabbing: 'hovering', bronze_orb: 'hovering',
  // Collector sits above the room's floor on its throne in the source battle.
  collector: 'perched',
  // EnemyView and ByrdTrial resolve the landing pose when Flight is depleted.
  byrd: 'flight',
});
const footprints = ranges => ranges.map(([l, r]) => [(l + r) / 2, r - l + 1]);

function enemyGroundContact(y, healthGap) {
  const measured = Object.entries(measuredStances);
  const classes = [
    ...measured.map(([id]) => [id, 'grounded']),
    ...Object.entries(sourceAltitudeStances),
  ];
  const unclassified = new Set(refinedReleaseMonsterIds);
  for (const [id] of classes) {
    if (!unclassified.delete(id)) throw Error('Unknown or duplicate release monster stance: ' + id);
  }
  if (unclassified.size) throw Error('Missing release monster stance: ' + [...unclassified].join(', '));
  return {
    y, depth: .35, healthGap, artSize: 106,
    classification: Object.fromEntries(classes),
    feet: Object.fromEntries(measured.map(([id, [row]]) => [id, row / 106])),
    footprints: Object.fromEntries(measured.map(([id, [, ranges]]) => [id, footprints(ranges)])),
  };
}

export function applyChapterBattlePlacement(theme) {
  const {layout, canvas} = theme;
  const {hand, enemyHealthGap, enemyPowerFloorY} = theme.officialAssets.refinedBattlePlacement;
  const centerY = canvas.base[1] / 2;
  // The 210px production Traveler matte puts the visible soles 93px below
  // the figure centre. Move only the art and contact, keeping the HUD anchor.
  const portraitOffsetY = -6;
  layout.player.position[1] = centerY - (groundY - 5) + 93;
  theme.officialAssets.battlePortraitPosition = [theme.officialAssets.battlePortraitPosition[0], portraitOffsetY];
  layout.player.groundShadow = {y: -93, offsetY: portraitOffsetY, footprints: [[-21, 12], [28, 18]]};
  layout.player.groundedStatusLane = [-168, 42];
  // The reference five-card centre projects to -313.33 at 720p. The native
  // cost badge protrudes above the card, so the settled fan sits 6.67px lower.
  Object.assign(layout.hand, hand);
  layout.enemyRow.nativePowerFloorY = enemyPowerFloorY;
  layout.enemyRow.groundContact = enemyGroundContact(centerY - (groundY - 21), enemyHealthGap);
  layout.battleNotice.position = [0, 252];
}

// Balanced ear-clipping triangulation for chapter geometry without V25 CSS wash-out.
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function triangulate(points) {
  const polygon = points.filter((point, i) =>
    Math.abs(cross(points[(i + points.length - 1) % points.length], point, points[(i + 1) % points.length])) > 1e-7);
  const area = polygon.reduce((sum, p, i) => {
    const q = polygon[(i + 1) % polygon.length];
    return sum + p[0] * q[1] - p[1] * q[0];
  }, 0);
  const remaining = Array.from(polygon.keys());
  if (area < 0) remaining.reverse();
  const result = [];
  while (remaining.length > 3) {
    let selected = null;
    for (let i = 0; i < remaining.length; i++) {
      const indices = [remaining[(i + remaining.length - 1) % remaining.length], remaining[i], remaining[(i + 1) % remaining.length]];
      const [a, b, c] = indices.map(index => polygon[index]);
      if (cross(a, b, c) <= 1e-7) continue;
      const coincident = p => [a, b, c].some(v => p[0] === v[0] && p[1] === v[1]);
      const contains = remaining.some(index => !indices.includes(index) && !coincident(polygon[index])
        && cross(a, b, polygon[index]) >= -1e-7 && cross(b, c, polygon[index]) >= -1e-7 && cross(c, a, polygon[index]) >= -1e-7);
      if (contains) continue;
      const sq = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
      const quality = cross(a, b, c) / (sq(a, b) + sq(b, c) + sq(c, a));
      if (!selected || quality > selected.quality) selected = {i, vertices: [a, b, c], quality};
    }
    if (!selected) throw Error('Chapter battle scene has invalid polygon geometry');
    result.push(selected.vertices);
    remaining.splice(selected.i, 1);
  }
  if (remaining.length === 3) result.push(remaining.map(index => polygon[index]));
  return result;
}

const rect = (name, x, y, w, h, colour, opacity = 1, rotation = 0) =>
  ({name, type: 'rect', box: [x, y, w, h], colour, opacity, rotation});
const poly = (name, points, colour, opacity = 1) =>
  ({name, type: 'polygon', points, colour, opacity});
const line = (name, points, colour, width = 2, opacity = 1) =>
  ({name, type: 'line', points, colour, width, opacity});
const sprite = (name, token, box, colour, opacity = 1, {mode = 'basic', rotation = 0} = {}) =>
  ({name, type: 'sprite', token, box, colour, opacity, mode, rotation});
const hexToRgb = hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16));

// Emit native UI controls with calibrated authored RGB (no V25 desaturation crush).
function emitChapterShape(shape, theme) {
  const makeImage = (name, box, image, extra = {}) => ({
    name, kind: 'image',
    position: nativePoint([box[0] + box[2] / 2, box[1] + box[3] / 2]),
    size: box.slice(2),
    image,
    colour: shape.colour,
    opacity: shape.opacity ?? 1,
    ...extra,
  });
  if (shape.type === 'rect') {
    const extra = shape.rotation ? {rotation: shape.rotation} : {};
    return [makeImage(shape.name, shape.box, theme.image.rect, extra)];
  }
  if (shape.type === 'sprite') {
    const id = theme.image[shape.token];
    if (!Number.isSafeInteger(id) || id <= 100006) {
      throw Error('Unknown or non-gallery chapter scene sprite token: ' + shape.token);
    }
    const extra = {imageType: shape.mode === 'stretch' ? 'stretch' : 'basic'};
    if (shape.rotation) extra.rotation = shape.rotation;
    return [makeImage(shape.name, shape.box, id, extra)];
  }
  if (shape.type === 'line') {
    return shape.points.slice(1).map((p, index) => {
      const a = shape.points[index];
      const dx = p[0] - a[0], dy = p[1] - a[1], length = Math.hypot(dx, dy);
      return makeImage(shape.name + index,
        [(p[0] + a[0] - length) / 2, (p[1] + a[1] - shape.width) / 2, length, shape.width],
        theme.image.rect,
        {rotation: -Math.atan2(dy, dx) * 180 / Math.PI});
    });
  }
  // Polygon -> balanced ear-clipped right-triangle pairs using built-in 100003.
  const out = [];
  const half = (foot, end, a) => {
    const ux = end[0] - foot[0], uy = end[1] - foot[1];
    const width = Math.hypot(ux, uy), height = Math.hypot(a[0] - foot[0], a[1] - foot[1]);
    if (width < 1e-7 || height < 1e-7) return;
    const sign = Math.sign(ux * (a[1] - foot[1]) - uy * (a[0] - foot[0]));
    const pad = nativeEdgeBleed;
    const origin = [foot[0] - ux / width * pad + uy / width * sign * pad, foot[1] - uy / width * pad - ux / width * sign * pad];
    out.push({
      name: shape.name + 'Tri' + out.length, kind: 'image',
      position: origin, size: [(width + pad * 3) * 2, height + pad * 3],
      image: 100003, colour: shape.colour, opacity: shape.opacity ?? 1,
      pivot: [.5, 0], rotation: Math.atan2(uy, ux) * 180 / Math.PI,
      scale: [1, sign], fill: {shape: 'horizontal', from: 'right', amount: .5},
    });
  };
  for (const vertices of triangulate(shape.points)) {
    const sides = vertices.map((a, i) => ({i, length: Math.hypot(a[0] - vertices[(i + 1) % 3][0], a[1] - vertices[(i + 1) % 3][1])}));
    const edge = sides.sort((a, b) => b.length - a.length)[0].i;
    const [b, c, a] = [vertices[edge], vertices[(edge + 1) % 3], vertices[(edge + 2) % 3]].map(nativePoint);
    const dx = c[0] - b[0], dy = c[1] - b[1];
    const t = ((a[0] - b[0]) * dx + (a[1] - b[1]) * dy) / (dx * dx + dy * dy);
    const foot = [b[0] + dx * t, b[1] + dy * t];
    for (const end of [b, c]) half(foot, end, a);
  }
  return out;
}

// Shared foreground rock/masonry silhouette framing (Layer 4, exact 16 basic slots).
function foregroundFramingShapes(debrisCol, upperCol) {
  return [
    poly('WestNearDebris', [[left, 676], [-130, 646], [42, 668], [134, 720], [left, 720]], debrisCol),
    poly('EastNearDebris', [[1142, 720], [1242, 666], [1422, 650], [right, 674], [right, 720]], debrisCol),
    poly('WestUpperFrame', [[left, 0], [56, 0], [left, 118]], upperCol),
    poly('EastUpperFrame', [[1224, 0], [right, 0], [right, 118]], upperCol),
  ];
}

// Shared perspective arena stone floor (Layer 3, <= 34 basic slots leaving 20 spare for Collector throne).
function arenaFloorShapes(rear, palette) {
  const [base, curb, westSlab, eastSlab, frontSlab, seam, crack] = palette;
  const vanishingX = 640;
  const radialX = [-260, 48, 355, 925, 1232, 1540];
  const radialLines = radialX.map((x, index) =>
    line('Depth' + index, [[vanishingX + (x - vanishingX) * .28, rear + 6], [x, 721]], seam, 2, .24));
  // Keep horizontal joints clear of the y=482..506 actor sole lane.
  const courses = [
    [[left, rear + 28], [640, rear + 22], [right, rear + 28]],
    [[left, 534], [640, 526], [right, 534]],
    [[left, 608], [640, 598], [right, 608]],
  ];
  return [
    rect('ContinuousStone', left, rear, paintWidth, sceneHeight - rear + 12, base),
    rect('RaisedRearEdge', left, rear, paintWidth, 8, curb),
    poly('WestLargePaving', [[195, 512], [248, 476], [398, 474], [435, 514]], westSlab),
    poly('EastLargePaving', [[845, 540], [1165, 544], [1340, 628], [910, 622]], eastSlab),
    poly('FrontBrokenPaving', [[270, 676], [492, 634], [620, 688], [585, 720], [210, 720]], frontSlab),
    ...radialLines,
    ...courses.map((points, index) => line('PavingJoint' + index, points, seam, 2, .26)),
    line('WestBreak', [[102, 566], [156, 544], [188, 520]], crack, 2, .34),
    line('EastBreak', [[1110, 530], [1052, 550], [1006, 582]], crack, 2, .32),
  ];
}

// Act 1: Geo Ruin Cavern — warm torchlit basalt sanctuary carved into a deep amethyst rift.
function act1SceneSpec() {
  const obeliskX = 576; // Centered cleanly in the hero-vs-enemy sightline
  return {
    l1SkyBase: [rect('OpaqueSky', left, 0, paintWidth, sceneHeight, '#1A1324')],
    l1SkyGlows: [
      sprite('ZenithShade', 'fogFall', [left, 0, paintWidth, 250], '#0C0813', .76, {mode: 'stretch'}),
      sprite('HorizonWarmMist', 'fogRise', [left, 190, paintWidth, 255], '#563142', .60, {mode: 'stretch'}),
      sprite('DeepAmethystBloom', 'glowWide', [270, 95, 650, 385], '#8A5878', .36),
    ],
    l1FarShapes: [
      poly('FarChasmVault', [[220, 440], [285, 128], [472, 70], [728, 74], [935, 134], [1020, 440]], '#281C33'),
      poly('FarSteppedRidge', [[260, 438], [398, 392], [492, 344], [584, 306], [684, 348], [802, 388], [965, 438]], '#4A3446'),
      poly('FarInnerRidge', [[340, 438], [488, 384], [596, 356], [712, 378], [872, 438]], '#3C2A3B'),
      poly('FarSpireLeft', [[415, 385], [434, 244], [456, 224], [474, 380]], '#34243A'),
      poly('FarSpireRight', [[706, 382], [726, 240], [750, 260], [762, 388]], '#322338'),
    ],
    l1Mist: [
      sprite('ChasmMistLeft', 'glowWide', [40, 260, 740, 210], '#6D435E', .24),
      sprite('ChasmMistRight', 'glowWide', [460, 266, 760, 205], '#5F3B58', .22),
      sprite('ChasmHorizonFog', 'fogRise', [left, 320, paintWidth, 128], '#6A3F52', .38, {mode: 'stretch'}),
    ],
    l1Accents: [
      sprite('DeepRiftAmber', 'glowWide', [390, 225, 370, 235], '#C2744A', .28),
      sprite('ChasmUpperHaze', 'glowWide', [440, 52, 400, 185], '#825B92', .24),
      sprite('DistantCrystalA', 'twinkle', [438, 168, 15, 15], '#F5CA84', .42),
      sprite('DistantCrystalB', 'twinkle', [734, 180, 14, 14], '#E8BA7A', .36),
    ],
    l2MidShapes: [
      // Organic sculpted basalt cavern arch opening wide so hero & enemy intents sit cleanly in the nave
      poly('CavernTopArch', [[left, 0], [right, 0], [right, 96], [620, 62], [left, 96]], '#472E25'),
      poly('WestBasaltWall', [[left, 0], [516, 0], [312, 124], [244, 264], [218, 444], [left, 444]], '#613F2E'),
      poly('WestBasaltLit', [[224, 440], [248, 264], [316, 126], [398, 92], [296, 266], [262, 440]], '#84573C'),
      poly('WestRecess', [[left, 24], [202, 68], [160, 250], [142, 440], [left, 440]], '#332224'),
      poly('EastBasaltWall', [[768, 0], [right, 0], [right, 442], [1066, 442], [1046, 256], [992, 134]], '#5A3A2C'),
      poly('EastBasaltLit', [[986, 142], [1042, 258], [1060, 440], [1024, 440], [998, 260], [954, 154]], '#7D523A'),
      poly('EastRecess', [[1122, 68], [right, 24], [right, 442], [1146, 442], [1168, 254]], '#302022'),
      // Carved Geo Ruin Columns tucked safely at the left/right edges
      rect('WestColumn', 110, 128, 58, 310, '#53382D'),
      rect('WestColTrim', 150, 146, 6, 274, '#9E704B', .68),
      rect('EastColumn', 1118, 128, 58, 310, '#4F352B'),
      rect('EastColTrim', 1126, 150, 6, 270, '#966946', .65),
      // Two warm Geo Brazier Pedestals flanking the arena (far clear of Lumine & enemies!)
      poly('WestBrazierBase', [[144, 438], [154, 372], [198, 372], [208, 438]], '#4B342A'),
      rect('WestBrazierBowl', 140, 361, 72, 14, '#78523C'),
      rect('WestBrazierLip', 146, 358, 60, 5, '#A6754D', .85),
      poly('WestBrazierFlame', [[158, 360], [176, 320], [194, 360]], '#FF9838'),
      poly('WestBrazierCore', [[166, 360], [176, 334], [186, 360]], '#FFF3BA'),
      poly('EastBrazierBase', [[1080, 438], [1090, 372], [1134, 372], [1144, 438]], '#493229'),
      rect('EastBrazierBowl', 1076, 361, 72, 14, '#734E39'),
      rect('EastBrazierLip', 1082, 358, 60, 5, '#A0704A', .85),
      poly('EastBrazierFlame', [[1094, 360], [1112, 320], [1130, 360]], '#FF9636'),
      poly('EastBrazierCore', [[1102, 360], [1112, 334], [1122, 360]], '#FFF0B4'),
      // Central Seal Obelisk & Stepped Altar in the open sightline between hero and enemies
      rect('SealStep', obeliskX - 88, 420, 176, 18, '#5E4638'),
      rect('SealPlinth', obeliskX - 52, 405, 104, 16, '#4A362E'),
      poly('SealObelisk', [[obeliskX - 28, 406], [obeliskX - 36, 304], [obeliskX, 248], [obeliskX + 36, 304], [obeliskX + 28, 406]], '#6E533E'),
      poly('SealObeliskLit', [[obeliskX - 8, 402], [obeliskX - 12, 308], [obeliskX, 268], [obeliskX + 22, 310], [obeliskX + 16, 402]], '#A2744A'),
      line('SealCarving', [[obeliskX - 18, 338], [obeliskX, 314], [obeliskX + 18, 338], [obeliskX, 366], [obeliskX - 18, 338]], '#F6BA5E', 3, .90),
      rect('SealCoreGem', obeliskX - 5, 334, 10, 10, '#FFE6A4', .94, 45),
      // Subtle masonry rock fissures
      line('WestFissure', [[62, 74], [94, 144], [82, 224]], '#9A6D50', 2, .30),
      line('EastFissure', [[1210, 80], [1174, 152], [1192, 228]], '#94694E', 2, .28),
    ],
    l2FocalGlow: [
      sprite('ObeliskAura', 'glowWide', [obeliskX - 142, 224, 284, 224], '#F2A048', .36),      // 155 Ambient #1
      sprite('WestBrazierGlow', 'glow', [80, 246, 192, 192], '#FFB84E', .48),                  // 156 Ambient #2
      sprite('EastBrazierGlow', 'glow', [1016, 246, 192, 192], '#FFB44A', .46),                // 157
      sprite('ObeliskStarburst', 'sparkle', [obeliskX - 44, 302, 88, 54], '#FFE6A6', .38),     // 158
    ],
    l2LightRay: [
      sprite('CavernSunbeamMain', 'glowWide', [464, -12, 204, 560], '#F6C67E', .16, {rotation: -18}), // 159 Ambient #3
      sprite('CavernSunbeamSec', 'glowWide', [642, -6, 158, 520], '#EAAE6A', .11, {rotation: -16}),  // 160
      sprite('CavernDustShaft', 'glowWide', [516, 48, 220, 440], '#DFAB72', .10, {rotation: -17}),   // 161 (silky feathered!)
      sprite('HeroWarmRimRay', 'glowWide', [252, 18, 148, 495], '#ECC286', .11, {rotation: -20}),    // 162
    ],
    l2MoodLight: [
      undefined,
      undefined,
      undefined,
      sprite('ObeliskFloorFlare', 'glow', [obeliskX - 104, 384, 208, 76], '#E29346', .24),           // 166
    ],
    l3Floor: arenaFloorShapes(436, ['#5A463B', '#7A5B47', '#664E40', '#544036', '#4E3C33', '#2E221D', '#8C6A52']),
    l3FloorFx: [
      sprite('RearWallAO', 'fogFall', [left, 434, paintWidth, 46], '#181016', .62, {mode: 'stretch'}),
      sprite('ArenaLightPool', 'glowWide', [145, 422, 990, 178], '#DC9C64', .28),
      sprite('WestBrazierFloorPool', 'glow', [54, 432, 270, 98], '#EA9444', .19),
      sprite('EastBrazierFloorPool', 'glow', [956, 432, 270, 98], '#E68E42', .17),
      sprite('HeroContactShadow', 'glow', [254, 482, 126, 24], '#0E0912', .54),
      sprite('RearFloorMist', 'glowWide', [180, 404, 920, 78], '#8A5D64', .14),
    ],
    l4FgShapes: foregroundFramingShapes('#171219', '#120D16'),
    l4FrameFx: [
      sprite('NearDepth', 'fogRise', [left, 535, paintWidth, 197], '#110D15', .88, {mode: 'stretch'}),
      sprite('DarkCeiling', 'fogFall', [left, 0, paintWidth, 132], '#0F0B14', .82, {mode: 'stretch'}),
      sprite('StageVignette', 'vignette', [left, 0, paintWidth, sceneHeight], '#0A0710', .34),
      sprite('LeftRimFrame', 'fadeRight', [left, 0, 560, sceneHeight], '#140D12', .42, {mode: 'stretch'}),
      sprite('RightRimFrame', 'fadeLeft', [1120, 0, 560, sceneHeight], '#140D12', .42, {mode: 'stretch'}),
    ],
    l4Motes: [
      sprite('AmberEmber1', 'glowTight', [232, 342, 16, 16], '#FFD682', .84),
      sprite('AmberEmber2', 'glowTight', [598, 290, 14, 14], '#FFC262', .78),
      sprite('AmberEmber3', 'twinkle', [978, 336, 15, 15], '#FFE8AC', .76),
    ],
  };
}

// Act 2: Twilight Citadel / Jade Aqueduct — cool dusk jade-teal colonnade with warm Liyue lanterns & moonlight rays.
function act2SceneSpec() {
  const gateX = 556; // Centered in open sightline between Lumine and 3-enemy Byrd row!
  const pillars = [68, 466, 1138, 1444]; // Strictly framing; clears hero (316) AND enemies (640..1095)!
  const pagodas = [[218, 298, 38], [336, 268, 44], [556, 246, 48], [866, 290, 42], [1004, 272, 44]];
  return {
    l1SkyBase: [rect('OpaqueSky', left, 0, paintWidth, sceneHeight, '#142630')],
    l1SkyGlows: [
      sprite('ZenithTwilight', 'fogFall', [left, 0, paintWidth, 255], '#0A161E', .78, {mode: 'stretch'}),
      sprite('JadeHorizonBand', 'fogRise', [left, 180, paintWidth, 252], '#3B6E70', .64, {mode: 'stretch'}),
      sprite('MistBasinBloom', 'glowWide', [240, 82, 720, 390], '#7BB2A8', .32),
    ],
    l1FarShapes: [
      poly('UpperKarstRidge', [[left, 336], [312, 206], [646, 228], [1068, 218], [right, 260], [right, 426], [left, 426]], '#27464F'),
      poly('LowerKarstRidge', [[left, 386], [280, 336], [620, 314], [980, 354], [right, 348], [right, 426], [left, 426]], '#1F3A42'),
      ...pagodas.flatMap(([x, y, w], index) => [
        rect('FarCivicHall' + index, x - w / 2, y, w, 420 - y, index % 2 === 0 ? '#2B4A50' : '#315459'),
        poly('FarHallEave' + index, [[x - w * .74, y + 6], [x, y - 13], [x + w * .74, y + 6]], '#3E6568'),
        rect('FarLamp' + index, x - 3, y + 16, 6, 12, '#F5BA62', .82),
      ]),
    ],
    l1Mist: [
      sprite('ValleyCloudsLeft', 'glowWide', [20, 272, 760, 196], '#5F9490', .24),
      sprite('ValleyCloudsRight', 'glowWide', [500, 276, 780, 192], '#548888', .22),
      sprite('ValleyMistVeil', 'fogRise', [left, 328, paintWidth, 108], '#4C8280', .38, {mode: 'stretch'}),
    ],
    l1Accents: [
      sprite('TwilightMoonHalo', 'glowWide', [428, 92, 300, 255], '#C8EFE4', .30),
      sprite('TwilightMoonCore', 'glow', [530, 152, 92, 92], '#ECFFF8', .32),
      sprite('FarPagodaGlowL', 'glow', [282, 258, 98, 80], '#F4B65A', .22),
      sprite('FarPagodaGlowR', 'glow', [960, 260, 98, 80], '#F4B65A', .20),
    ],
    l2MidShapes: [
      // Clean sweeping Liyue overhang vault & upturned eave fascia
      rect('Vault', left, 0, paintWidth, 96, '#1E2D34'),
      rect('VaultBeam', left, 94, paintWidth, 14, '#2F464C'),
      rect('VaultJadeTrim', left, 108, paintWidth, 5, '#648A84', .75),
      // Terraced stone balustrade along the rear edge
      rect('DistantStoneRail', left, 392, paintWidth, 34, '#2D4248'),
      rect('DistantStoneCap', left, 386, paintWidth, 7, '#64827E', .85),
      ...([148, 268, 382, 756, 892, 1018].map((x, index) =>
        rect('RailPost' + index, x, 393, 8, 30, '#456165', .75))),
      // 4 Monumental Jade-Stone Framing Pillars (hero & enemies completely clear!)
      ...pillars.flatMap((x, index) => [
        poly('JadeRib' + index, [[x - 22, 92], [x + 28, 102], [x + 22, 422], [x - 24, 426]], '#334549'),
        rect('JadeRibLit' + index, x + 8, 106, 10, 310, '#4E6B6D', .75),
        rect('CopperInlay' + index, x - 6, 114, 5, 298, '#9A8862', .60),
        rect('RibCapital' + index, x - 34, 102, 72, 14, '#4F5E5B'),
        rect('RibStoneShoe' + index, x - 32, 414, 68, 14, '#4E5B56'),
      ]),
      // Warm Liyue Hanging Citadel Lanterns on inner framing pillars (warm vs cool jewel contrast!)
      rect('WestLanternCord', 114, 110, 3, 76, '#6E6655'),
      rect('WestLanternCap', 100, 184, 30, 7, '#4B3A2C'),
      rect('WestLanternBody', 103, 191, 24, 34, '#EC8E3A'),
      rect('WestLanternCore', 108, 196, 14, 24, '#FFE8A0'),
      rect('WestLanternBase', 102, 225, 26, 6, '#4B3A2C'),
      rect('EastLanternCord', 1088, 110, 3, 76, '#6E6655'),
      rect('EastLanternCap', 1074, 184, 30, 7, '#4B3A2C'),
      rect('EastLanternBody', 1077, 191, 24, 34, '#EC8E3A'),
      rect('EastLanternCore', 1082, 196, 14, 24, '#FFE8A0'),
      rect('EastLanternBase', 1076, 225, 26, 6, '#4B3A2C'),
      // Central Jade Water Gate shifted into clear sightline
      poly('WaterGateRoof', [[gateX - 66, 354], [gateX - 30, 336], [gateX + 30, 336], [gateX + 66, 354], [gateX + 48, 360], [gateX - 48, 360]], '#3E5B5E'),
      line('GateRidge', [[gateX - 62, 352], [gateX - 24, 337], [gateX + 24, 337], [gateX + 62, 352]], '#9AB09C', 2, .72),
      rect('CentralWaterGate', gateX - 40, 356, 80, 42, '#22363C'),
      rect('CopperGateBar', gateX - 36, 382, 72, 4, '#928666', .65),
    ],
    l2FocalGlow: [
      sprite('WaterGateMistGlow', 'glowWide', [gateX - 122, 286, 244, 162], '#90CEC2', .28), // 155 Ambient #1
      sprite('WestLanternGlow', 'glow', [28, 122, 174, 174], '#FAAE4A', .44),                 // 156 Ambient #2
      sprite('EastLanternGlow', 'glow', [1002, 122, 174, 174], '#FAA846', .42),               // 157
      sprite('WestLanternSparkle', 'sparkle', [74, 188, 82, 46], '#FFEBB2', .32),             // 158
    ],
    l2LightRay: [
      sprite('MoonBeamMain', 'glowWide', [492, -6, 196, 550], '#B0E4DA', .16, {rotation: 21}),   // 159 Ambient #3
      sprite('MoonBeamSec', 'glowWide', [764, 4, 164, 520], '#92CCC4', .11, {rotation: 21}),     // 160
      sprite('MoonMistShaft', 'glowWide', [552, 42, 210, 445], '#86C0BA', .09, {rotation: 19}),  // 161 (silky feathered!)
      sprite('HeroMoonRimRay', 'glowWide', [244, 16, 146, 495], '#BAE8E0', .12, {rotation: 19}), // 162
    ],
    l2MoodLight: [
      undefined,
      undefined,
      undefined,
      sprite('EastLanternRim', 'glow', [1038, 168, 100, 92], '#FFC66C', .26),                   // 166
    ],
    l3Floor: arenaFloorShapes(428, ['#445452', '#5A6E69', '#4C5E5A', '#3E4E4C', '#3A4A48', '#222F2E', '#6D827A']),
    l3FloorFx: [
      sprite('RearWallAO', 'fogFall', [left, 426, paintWidth, 46], '#101C20', .60, {mode: 'stretch'}),
      sprite('ArenaLightPool', 'glowWide', [140, 422, 1000, 178], '#98C8BE', .26),
      sprite('WestLanternFloorPool', 'glow', [32, 432, 250, 96], '#E8A250', .17),
      sprite('EastLanternFloorPool', 'glow', [984, 432, 250, 96], '#E49E4C', .16),
      sprite('HeroContactShadow', 'glow', [254, 482, 126, 24], '#0C1418', .54),
      sprite('RearFloorMist', 'glowWide', [170, 400, 940, 78], '#72A49E', .15),
    ],
    l4FgShapes: foregroundFramingShapes('#11181B', '#0D151A'),
    l4FrameFx: [
      sprite('NearDepth', 'fogRise', [left, 535, paintWidth, 197], '#0C1418', .88, {mode: 'stretch'}),
      sprite('UnderVault', 'fogFall', [left, 0, paintWidth, 134], '#0D171D', .84, {mode: 'stretch'}),
      sprite('StageVignette', 'vignette', [left, 0, paintWidth, sceneHeight], '#081014', .34),
      sprite('LeftRimFrame', 'fadeRight', [left, 0, 560, sceneHeight], '#0A1418', .40, {mode: 'stretch'}),
      sprite('RightRimFrame', 'fadeLeft', [1120, 0, 560, sceneHeight], '#0A1418', .40, {mode: 'stretch'}),
    ],
    l4Motes: [
      sprite('JadeMote1', 'glowTight', [280, 310, 14, 14], '#D8F8F0', .78),
      sprite('JadeMote2', 'glowTight', [620, 268, 13, 13], '#FFE8AC', .74),
      sprite('JadeMote3', 'twinkle', [910, 326, 14, 14], '#D2F2EA', .72),
    ],
  };
}

// Act 3: Abyssal Starlit Spire — transcendent cosmic indigo cathedral with astrolabe rings & starlight beams.
function act3SceneSpec() {
  const altarX = 592;
  // Relocated floating stone steps tucked deep behind central-left void (clears Lumine at x=240..395!)
  const steps = [[422, 392, 62], [446, 356, 56], [470, 322, 50], [494, 290, 44]];
  return {
    l1SkyBase: [rect('BeyondAbyssSky', left, 0, paintWidth, sceneHeight, '#100E24')],
    l1SkyGlows: [
      sprite('VoidZenithFade', 'fogFall', [left, 0, paintWidth, 250], '#070514', .82, {mode: 'stretch'}),
      sprite('NebulaHorizonBand', 'fogRise', [left, 185, paintWidth, 258], '#362A64', .62, {mode: 'stretch'}),
      sprite('CelestialDomeGlow', 'glowWide', [270, 56, 660, 405], '#7362CE', .34),
    ],
    l1FarShapes: [
      // Fractured giant celestial astrolabe ring arcs + distant void spires
      poly('RingArcUpperWest', [[396, 152], [498, 98], [516, 116], [416, 168]], '#322B56'),
      line('RingArcUpperWestEdge', [[398, 152], [498, 99]], '#A59BE0', 2, .45),
      poly('RingArcUpperEast', [[714, 96], [826, 140], [810, 156], [702, 114]], '#302954'),
      line('RingArcUpperEastEdge', [[714, 97], [824, 141]], '#A59BE0', 2, .42),
      poly('RingArcLowerWest', [[318, 232], [362, 178], [380, 192], [336, 246]], '#2B254A'),
      poly('RingArcLowerEast', [[852, 178], [902, 228], [884, 244], [836, 192]], '#2A2448'),
      poly('FarCenterAbyssSpire', [[520, 412], [556, 186], [592, 162], [628, 212], [620, 416]], '#272144'),
      poly('FarAbyssHorizonRidge', [[220, 438], [344, 372], [486, 394], [648, 356], [834, 392], [1072, 438]], '#2B2548'),
      rect('TiltedMonolithWest', 384, 152, 34, 206, '#312A52', 1, 9),
      line('TiltedMonolithWestEdge', [[401, 154], [372, 352]], '#9288CC', 2, .38),
      rect('TiltedMonolithEast', 762, 148, 34, 206, '#2F2850', 1, -9),
      line('TiltedMonolithEastEdge', [[779, 148], [808, 344]], '#9288CC', 2, .36),
    ],
    l1Mist: [
      sprite('NebulaCloudLeft', 'glowWide', [40, 242, 740, 215], '#524296', .24),
      sprite('NebulaCloudRight', 'glowWide', [500, 250, 760, 210], '#493D8E', .22),
      sprite('VoidHorizonFog', 'fogRise', [left, 322, paintWidth, 122], '#42357A', .38, {mode: 'stretch'}),
    ],
    l1Accents: [
      // 4 crisp starfield glints strictly in upper sky (y=68..156, clear of enemy intents)
      sprite('StarGlint1', 'twinkle', [284, 96, 18, 18], '#E2DCFF', .72),
      sprite('StarGlint2', 'twinkle', [486, 74, 16, 16], '#FFECB0', .66),
      sprite('StarGlint3', 'twinkle', [690, 78, 18, 18], '#DCD8FF', .70),
      sprite('StarGlint4', 'twinkle', [946, 94, 14, 14], '#ECE4FF', .58),
    ],
    l2MidShapes: [
      // Monumental fractured obsidian-violet flanking pillars with glowing amethyst & gold inlays
      poly('WestAbyssFlank', [[left, 0], [82, 0], [56, 200], [80, 440], [left, 440]], '#231D3A'),
      poly('WestBrokenPillar', [[70, 438], [76, 86], [130, 66], [182, 106], [178, 438]], '#383052'),
      poly('WestPillarLitFace', [[138, 436], [142, 84], [180, 108], [176, 436]], '#514672'),
      line('WestPillarInlay', [[152, 120], [150, 404]], '#B2A4F0', 3, .62),
      line('WestPillarGoldTrim', [[124, 166], [122, 376]], '#E0C082', 2, .52),
      rect('WestPillarPlinth', 56, 418, 144, 21, '#2E2744'),
      poly('WestFracturedArch', [[166, 132], [336, 102], [418, 120], [390, 158], [170, 174]], '#42395E'),
      line('WestArchInlay', [[180, 146], [330, 122], [396, 136]], '#DEC084', 2, .52),
      poly('EastAbyssFlank', [[1208, 0], [right, 0], [right, 440], [1196, 440], [1226, 216]], '#221C38'),
      poly('EastOuterPillar', [[1116, 438], [1120, 62], [1176, 38], [1224, 76], [1220, 438]], '#383052'),
      poly('EastOuterLitFace', [[1118, 436], [1122, 66], [1158, 52], [1154, 436]], '#514672'),
      line('EastOuterInlay', [[1142, 94], [1140, 404]], '#B2A4F0', 3, .60),
      poly('EastHangingArchShard', [[918, 122], [1082, 104], [1102, 140], [938, 154]], '#443B60'),
      line('EastArchGoldLine', [[938, 136], [1074, 122]], '#DEC084', 2, .50),
      rect('EastPillarPlinth', 1094, 418, 148, 21, '#2D2742'),
      // Relocated muted floating steps clear of hero silhouette
      ...steps.flatMap(([x, y, w], index) => [
        rect('FloatingStep' + index, x, y, w, 10, '#3D355B'),
        rect('FloatingStepTrim' + index, x + 4, y + 1, w - 8, 2, '#9A8EE0', .42),
      ]),
      // Central Star-Altar Spire & Twin Rune Steles
      rect('CenterAltarDais', altarX - 118, 416, 236, 22, '#322B4A'),
      rect('CenterAltarStep', altarX - 78, 401, 156, 15, '#423960'),
      poly('LeftRuneStele', [[altarX - 134, 418], [altarX - 126, 298], [altarX - 104, 278], [altarX - 82, 302], [altarX - 88, 418]], '#3D3558'),
      poly('RightRuneStele', [[altarX + 86, 418], [altarX + 92, 286], [altarX + 114, 266], [altarX + 138, 290], [altarX + 132, 418]], '#3B3356'),
      line('LeftSteleRune', [[altarX - 116, 326], [altarX - 104, 308], [altarX - 94, 328], [altarX - 106, 356]], '#B4A4F8', 2, .68),
      line('RightSteleRune', [[altarX + 102, 316], [altarX + 114, 298], [altarX + 126, 318], [altarX + 114, 346]], '#E6C886', 2, .66),
      poly('AltarKeystone', [[altarX - 22, 384], [altarX - 28, 308], [altarX, 274], [altarX + 28, 308], [altarX + 22, 384]], '#504672'),
      poly('AltarKeystoneFace', [[altarX - 4, 380], [altarX - 8, 312], [altarX + 6, 292], [altarX + 18, 378]], '#685C92'),
      line('AltarSigilOuter', [[altarX - 15, 334], [altarX, 312], [altarX + 15, 334], [altarX, 358], [altarX - 15, 334]], '#ECCD88', 2, .86),
      rect('AltarSigilCore', altarX - 4, 330, 8, 8, '#EAE4FF', .90, 45),
      rect('AltarGoldBand', altarX - 52, 407, 104, 3, '#E2C482', .66),
    ],
    l2FocalGlow: [
      sprite('AltarCelestialGlow', 'glowWide', [altarX - 146, 218, 292, 228], '#9280EE', .40), // 155 Ambient #1
      sprite('LeftSteleGlow', 'glow', [altarX - 174, 256, 142, 142], '#A68CF4', .32),          // 156 Ambient #2
      sprite('RightSteleGlow', 'glow', [altarX + 44, 246, 142, 142], '#E8C47C', .30),          // 157
      sprite('AltarStarburst', 'sparkle', [altarX - 50, 298, 100, 58], '#ECE4FF', .42),        // 158
    ],
    l2LightRay: [
      sprite('StarlightRayMain', 'glowWide', [496, -12, 198, 555], '#B8AAFC', .17, {rotation: -14}), // 159 Ambient #3
      sprite('StarlightRaySec', 'glowWide', [760, -4, 162, 520], '#8496F4', .12, {rotation: 16}),    // 160
      sprite('CosmicDustShaft', 'glowWide', [524, 42, 220, 450], '#8E7EE0', .10, {rotation: -13}),   // 161 (silky feathered!)
      sprite('HeroStarRimRay', 'glowWide', [244, 16, 146, 495], '#ACBAFE', .12, {rotation: -18}),    // 162
    ],
    l2MoodLight: [
      undefined,
      undefined,
      undefined,
      sprite('AltarFloorFlare', 'glow', [altarX - 110, 384, 220, 76], '#9886F0', .26),               // 166
    ],
    l3Floor: arenaFloorShapes(436, ['#383254', '#504772', '#423B60', '#332D4C', '#2E2846', '#1B1730', '#6B6092']),
    l3FloorFx: [
      sprite('RearWallAO', 'fogFall', [left, 434, paintWidth, 46], '#0D0A1E', .64, {mode: 'stretch'}),
      sprite('ArenaLightPool', 'glowWide', [145, 422, 990, 178], '#8F82EA', .28),
      sprite('LeftRuneFloorPool', 'glow', [72, 432, 250, 96], '#786AD2', .19),
      sprite('RightRuneFloorPool', 'glow', [964, 432, 250, 96], '#CCA870', .16),
      sprite('HeroContactShadow', 'glow', [254, 482, 126, 24], '#0B0818', .54),
      sprite('RearFloorMist', 'glowWide', [180, 402, 920, 78], '#60509E', .15),
    ],
    l4FgShapes: foregroundFramingShapes('#100D1E', '#0B0818'),
    l4FrameFx: [
      sprite('NearDepth', 'fogRise', [left, 535, paintWidth, 197], '#0B0918', .90, {mode: 'stretch'}),
      sprite('AbyssCanopy', 'fogFall', [left, 0, paintWidth, 136], '#090716', .86, {mode: 'stretch'}),
      sprite('StageVignette', 'vignette', [left, 0, paintWidth, sceneHeight], '#070514', .36),
      sprite('LeftRimFrame', 'fadeRight', [left, 0, 560, sceneHeight], '#0C091C', .42, {mode: 'stretch'}),
      sprite('RightRimFrame', 'fadeLeft', [1120, 0, 560, sceneHeight], '#0C091C', .42, {mode: 'stretch'}),
    ],
    l4Motes: [
      sprite('StarMote1', 'twinkle', [256, 336, 16, 16], '#E2DAFF', .84),
      sprite('StarMote2', 'glowTight', [604, 286, 14, 14], '#F8DC96', .78),
      sprite('StarMote3', 'twinkle', [936, 318, 15, 15], '#D2CAFF', .80),
    ],
  };
}

function packFourLayerScene(spec, theme, label) {
  const slots = new Array(totalSlotCount).fill(undefined);
  for (const [key, range] of Object.entries(SLOT_RANGES)) {
    const entries = spec[key] ?? [];
    let cursor = 0;
    for (const entry of entries) {
      if (entry === undefined) {
        cursor++;
        continue;
      }
      const emitted = emitChapterShape(entry, theme);
      for (const img of emitted) {
        if (cursor >= range.count) {
          throw Error(`${label} overflowed ${key} (${range.count} slots) at ${img.name}`);
        }
        if (isBasicShape(img) !== range.basic) {
          throw Error(`${label} ${key} renderer family mismatch at ${img.name} (image=${img.image})`);
        }
        slots[range.start + cursor++] = img;
      }
    }
  }
  return slots;
}

function paintRow(image) {
  if (!image) return false;
  const [x, y] = image.position;
  const [r, g, b] = hexToRgb(image.colour);
  const [px, py] = image.pivot ?? [.5, .5];
  const [sx, sy] = image.scale ?? [1, 1];
  const row = [image.image, rounded(x), rounded(y), ...image.size.map(rounded),
    px, py, sx, sy, rounded(image.rotation ?? 0), image.fill ? 1 : 0,
    r, g, b, Math.round((image.opacity ?? 1) * 255)];
  if (!isBasicShape(image) && image.imageType === 'basic') row.push(0);
  return row;
}

function paintRows(slots) {
  return slots.map(paintRow);
}

// Normal / Elite / Boss mood overrides for the 6 dedicated stretch mood slots:
// [163: enemyRim, 164: bossSpotlight, 165: horizonBand, 245: vignette, 246: leftRim, 247: rightRim]
function buildMoodData(actSlots, theme) {
  const actSpecs = {
    1: {
      elite: [
        sprite('EliteEnemyRim', 'glowWide', [560, 152, 640, 390], '#E43A2E', .32),
        sprite('EliteTensionHalo', 'glowWide', [360, 128, 560, 360], '#C8522E', .18),
        sprite('EliteHorizonRim', 'fadeLine', [-160, 412, 1600, 46], '#EC5236', .24, {mode: 'stretch'}),
        sprite('EliteVignette', 'vignette', [left, 0, paintWidth, sceneHeight], '#28070B', .52),
        sprite('EliteLeftRim', 'fadeRight', [left, 0, 600, sceneHeight], '#22070B', .54, {mode: 'stretch'}),
        sprite('EliteRightRim', 'fadeLeft', [1030, 0, 650, sceneHeight], '#440B10', .62, {mode: 'stretch'}),
      ],
      boss: [
        sprite('BossEnemyRim', 'glowWide', [520, 110, 740, 450], '#F87228', .40),
        sprite('BossSpotlight', 'glowWide', [225, 58, 830, 500], '#FFD080', .34),
        sprite('BossHorizonRim', 'fadeLine', [-260, 404, 1800, 64], '#FF9444', .34, {mode: 'stretch'}),
        sprite('BossVignette', 'vignette', [left, 0, paintWidth, sceneHeight], '#1C0508', .62),
        sprite('BossLeftRim', 'fadeRight', [left, 0, 620, sceneHeight], '#1D0609', .60, {mode: 'stretch'}),
        sprite('BossRightRim', 'fadeLeft', [1010, 0, 670, sceneHeight], '#42100B', .66, {mode: 'stretch'}),
      ],
    },
    2: {
      elite: [
        sprite('EliteEnemyRim', 'glowWide', [560, 152, 640, 390], '#26C8B0', .30),
        sprite('EliteTensionHalo', 'glowWide', [360, 128, 560, 360], '#40A69E', .18),
        sprite('EliteHorizonRim', 'fadeLine', [-160, 404, 1600, 46], '#50D2BE', .24, {mode: 'stretch'}),
        sprite('EliteVignette', 'vignette', [left, 0, paintWidth, sceneHeight], '#051E24', .52),
        sprite('EliteLeftRim', 'fadeRight', [left, 0, 600, sceneHeight], '#061B22', .54, {mode: 'stretch'}),
        sprite('EliteRightRim', 'fadeLeft', [1030, 0, 650, sceneHeight], '#08363A', .62, {mode: 'stretch'}),
      ],
      boss: [
        sprite('BossEnemyRim', 'glowWide', [520, 110, 740, 450], '#F2C654', .36),
        sprite('BossSpotlight', 'glowWide', [225, 58, 830, 500], '#AAF0DC', .34),
        sprite('BossHorizonRim', 'fadeLine', [-260, 398, 1800, 64], '#E8CE76', .34, {mode: 'stretch'}),
        sprite('BossVignette', 'vignette', [left, 0, paintWidth, sceneHeight], '#04141A', .62),
        sprite('BossLeftRim', 'fadeRight', [left, 0, 620, sceneHeight], '#05161D', .60, {mode: 'stretch'}),
        sprite('BossRightRim', 'fadeLeft', [1010, 0, 670, sceneHeight], '#14302E', .64, {mode: 'stretch'}),
      ],
    },
    3: {
      elite: [
        sprite('EliteEnemyRim', 'glowWide', [560, 152, 640, 390], '#B452F8', .34),
        sprite('EliteTensionHalo', 'glowWide', [360, 128, 560, 360], '#8056DC', .20),
        sprite('EliteHorizonRim', 'fadeLine', [-160, 412, 1600, 46], '#BE70FF', .26, {mode: 'stretch'}),
        sprite('EliteVignette', 'vignette', [left, 0, paintWidth, sceneHeight], '#1A0630', .52),
        sprite('EliteLeftRim', 'fadeRight', [left, 0, 600, sceneHeight], '#150628', .54, {mode: 'stretch'}),
        sprite('EliteRightRim', 'fadeLeft', [1030, 0, 650, sceneHeight], '#320C54', .62, {mode: 'stretch'}),
      ],
      boss: [
        sprite('BossEnemyRim', 'glowWide', [520, 110, 740, 450], '#C494FF', .40),
        sprite('BossSpotlight', 'glowWide', [225, 58, 830, 500], '#DDD0FF', .34),
        sprite('BossHorizonRim', 'fadeLine', [-260, 404, 1800, 64], '#F0C87A', .34, {mode: 'stretch'}),
        sprite('BossVignette', 'vignette', [left, 0, paintWidth, sceneHeight], '#0E0424', .62),
        sprite('BossLeftRim', 'fadeRight', [left, 0, 620, sceneHeight], '#0E0422', .60, {mode: 'stretch'}),
        sprite('BossRightRim', 'fadeLeft', [1010, 0, 670, sceneHeight], '#2E0E56', .66, {mode: 'stretch'}),
      ],
    },
  };

  const emitMood = list => list.map(entry => entry ? paintRow(emitChapterShape(entry, theme)[0]) : false);
  const moods = [];
  for (const act of [1, 2, 3]) {
    const baseSlots = actSlots[act - 1];
    const normalRows = MOOD_SLOT_INDICES.map(slot1 => paintRow(baseSlots[slot1 - 1]));
    moods.push({
      normal: normalRows,
      elite: emitMood(actSpecs[act].elite),
      boss: emitMood(actSpecs[act].boss),
    });
  }
  return {slots: [...MOOD_SLOT_INDICES], acts: moods};
}

// Deterministic ambient micro-motion specs for the 3 shimmer slots + 3 drifting mote slots.
// Native Y-up coordinates inside chapterBattleScene (scene.position = [0, 22]).
function buildAmbientData(actSlots) {
  const shimmerProfiles = {
    1: [
      {ampA: 22, omega: 1.75, phase: 0.0}, // 155 Obelisk amber pulse
      {ampA: 32, omega: 3.40, phase: 1.1}, // 156 West brazier flame flicker
      {ampA: 12, omega: 1.10, phase: 2.3}, // 159 Cavern sunbeam dust shimmer
    ],
    2: [
      {ampA: 16, omega: 1.40, phase: 0.4}, // 155 Water gate jade mist breath
      {ampA: 26, omega: 2.65, phase: 1.7}, // 156 West hanging lantern warm pulse
      {ampA: 12, omega: 0.95, phase: 2.8}, // 159 Moonlight diagonal ray shimmer
    ],
    3: [
      {ampA: 24, omega: 1.85, phase: 0.2}, // 155 Star-Altar cosmic pulse
      {ampA: 20, omega: 2.35, phase: 1.4}, // 156 Left rune stele pulse
      {ampA: 13, omega: 1.15, phase: 2.5}, // 159 Celestial starlight ray shimmer
    ],
  };
  const moteMotion = {
    1: [
      {x0: -456, y0: -52,  dx: 28,  dy: 210, ampX: 18, waves: 1.4, speed: 0.145, phase: 0.18}, // Rising warm ember above West brazier
      {x0: -64,  y0: -68,  dx: -22, dy: 230, ampX: 22, waves: 1.2, speed: 0.125, phase: 0.48}, // Rising golden ember near Obelisk
      {x0: 468,  y0: -56,  dx: -26, dy: 210, ampX: 18, waves: 1.5, speed: 0.138, phase: 0.76}, // Rising warm ember above East brazier
    ],
    2: [
      {x0: -410, y0: -24,  dx: 190, dy: 82,  ampX: 14, waves: 1.1, speed: 0.105, phase: 0.18}, // Evening breeze mote left
      {x0: -75,  y0: -10,  dx: 205, dy: 72,  ampX: 16, waves: 1.0, speed: 0.095, phase: 0.52}, // Moonlit mist speck center
      {x0: 215,  y0: -20,  dx: 185, dy: 76,  ampX: 14, waves: 1.2, speed: 0.112, phase: 0.80}, // Breeze mote right
    ],
    3: [
      {x0: -400, y0: -78,  dx: 20,  dy: 235, ampX: 16, waves: 1.3, speed: 0.120, phase: 0.20}, // Ascending starlight left
      {x0: -48,  y0: -72,  dx: -16, dy: 245, ampX: 18, waves: 1.1, speed: 0.110, phase: 0.54}, // Ascending celestial mote center
      {x0: 325,  y0: -76,  dx: -22, dy: 225, ampX: 16, waves: 1.4, speed: 0.130, phase: 0.82}, // Ascending starlight right
    ],
  };

  const acts = [1, 2, 3].map(act => {
    const slots = actSlots[act - 1];
    const shimmers = AMBIENT_SHIMMER_SLOTS.map((slot1, i) => {
      const img = slots[slot1 - 1];
      const [r, g, b] = hexToRgb(img.colour);
      const baseA = Math.round((img.opacity ?? 1) * 255);
      const p = shimmerProfiles[act][i];
      return [slot1, r, g, b, baseA, p.ampA, p.omega, p.phase];
    });
    const motes = AMBIENT_MOTE_SLOTS.map((slot1, i) => {
      const img = slots[slot1 - 1];
      const [r, g, b] = hexToRgb(img.colour);
      const baseA = Math.round((img.opacity ?? 1) * 255);
      const m = moteMotion[act][i];
      return [slot1, r, g, b, baseA, m.x0, m.y0, m.dx, m.dy, m.ampX, m.waves, m.speed, m.phase];
    });
    return {shimmers, motes};
  });
  return {
    shimmerSlots: [...AMBIENT_SHIMMER_SLOTS],
    moteSlots: [...AMBIENT_MOTE_SLOTS],
    acts,
  };
}

function collectorPaintSlots(gallery, theme) {
  const throne = collectorThrone(theme);
  // Place Collector throne into the unused basic slots at the end of Layer 3 floor
  // so its footing sits cleanly on top of ContinuousStone and below floor FX/vignette.
  const floorRange = SLOT_RANGES.l3Floor;
  const slots = [...gallery];
  const freeIndices = [];
  for (let i = floorRange.start; i < floorRange.start + floorRange.count; i++) {
    if (!slots[i]) freeIndices.push(i);
  }
  if (freeIndices.length < throne.length) {
    throw Error(`Collector throne (${throne.length} slots) exceeds spare Layer 3 floor slots (${freeIndices.length})`);
  }
  for (let i = 0; i < throne.length; i++) {
    const piece = throne[i];
    if (!isBasicShape(piece)) throw Error('Collector throne renderer family differs');
    slots[freeIndices[i]] = piece;
  }
  return slots;
}

// Fit an additional chapter scene monotonically into an existing shared slot
// pool by renderer family (basic shape vs stretch), leaving gaps undefined so
// runtime hides them without allocating new controls or converting slot types.
export function fitSceneToSlots(paintSlots, sceneImages) {
  const fitted = new Array(paintSlots.length).fill(undefined);
  let slotIndex = 0;
  for (let imageIndex = 0; imageIndex < sceneImages.length; imageIndex++) {
    const image = sceneImages[imageIndex];
    const basic = isBasicShape(image);
    while (slotIndex < paintSlots.length) {
      const pair = paintSlots[slotIndex];
      const slotImage = Array.isArray(pair) ? (pair[0] ?? pair[1]) : pair;
      if (isBasicShape(slotImage) === basic) break;
      slotIndex++;
    }
    if (slotIndex >= paintSlots.length) {
      throw Error(`Chapter scene image ${imageIndex} (${image.name}) cannot fit existing ${paintSlots.length}-slot pool`);
    }
    fitted[slotIndex++] = image;
  }
  return fitted;
}

function fallbackTemplateImage(index, theme) {
  for (const range of Object.values(SLOT_RANGES)) {
    if (index >= range.start && index < range.start + range.count) {
      if (range.basic) {
        return {name: 'UnusedBasic' + (index + 1), kind: 'image', position: [0, 0], size: [1, 1], image: theme.image.rect, colour: '#000000', opacity: 0};
      }
      return {name: 'UnusedGallery' + (index + 1), kind: 'image', position: [0, 0], size: [1, 1], image: theme.image.glowWide, imageType: 'basic', colour: '#000000', opacity: 0};
    }
  }
  throw Error('Slot index out of 250-slot bounds: ' + index);
}

export function chapterBattleScenes(theme) {
  const actOne = packFourLayerScene(act1SceneSpec(), theme, 'Act1');
  const gallery = packFourLayerScene(act2SceneSpec(), theme, 'Act2');
  const actThree = packFourLayerScene(act3SceneSpec(), theme, 'Act3');
  const collector = collectorPaintSlots(gallery, theme);

  const slotCount = totalSlotCount;
  const batchCount = Math.ceil(slotCount / batchSize);
  if (slotCount + batchCount + 1 > backgroundCapacity) {
    throw Error('Chapter scene exceeds existing background control budget');
  }

  // Act I Normal is authored at build time and requires zero runtime setter burst at
  // startup. All 250 slots are pre-typed once (214 Basic + 36 Gallery); other acts
  // and encounter moods reuse these exact slots without converting renderer families.
  const batches = Array.from({length: batchCount}, (_, batch) => ({
    name: 'paintBatch' + (batch + 1), kind: 'container', position: [0, 0], size: [paintWidth, sceneHeight],
    children: Array.from({length: Math.min(batchSize, slotCount - batch * batchSize)}, (_, offset) => {
      const index = batch * batchSize + offset;
      const image = actOne[index] ?? gallery[index] ?? actThree[index] ?? fallbackTemplateImage(index, theme);
      const imageType = !isBasicShape(image) ? {imageType: image.imageType === 'basic' ? 'basic' : 'stretch'} : {};
      return {...image, ...imageType, name: 'paintSlot' + (index + 1), visible: !!actOne[index]};
    }),
  }));

  const scene = {
    name: chapterBattleSceneHost, kind: 'container',
    position: [0, 22], size: [paintWidth, sceneHeight],
    children: batches,
  };

  // Use a 1-indexed Lua array ([false, false, act3]) so toLua emits integer
  // keys (data.actRows[3]) rather than string keys (data.actRows["3"]).
  return {
    scene,
    rows: [actOne, gallery, collector].map(paintRows),
    actRows: [false, false, paintRows(actThree)],
    moods: buildMoodData([actOne, gallery, actThree], theme),
    ambient: buildAmbientData([actOne, gallery, actThree]),
    slotCount,
    batchSize,
  };
}

export function applyChapterBattleScene(layout, chapterScenes, theme) {
  const stage = find(layout, 'stage') ?? layout;
  const battle = find(stage, 'battlePanel') ?? stage;
  if (!find(battle, 'endTurn') || find(battle, chapterBattleSceneHost))
    throw Error('Chapter scene requires an unused battle host');
  find(battle, 'notice').position = [...theme.layout.battleNotice.position];
  battle.children = [structuredClone(chapterScenes.scene),
    ...children(battle).filter(node => node.name !== 'lowpolyScene')];
}

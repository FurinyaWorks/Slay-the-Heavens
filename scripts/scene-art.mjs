// Self-contained procedural 2D scene & portrait geometry helpers for Project Reborn.
// Generates Acts 1-3 chapter battle scene paint rows (shared slot pool) and expands
// the owner-approved 1600-facet Lumine selection background. Zero legacy script imports.

import { sixFireSanctuary } from './scene-hexaghost.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import registry from '../data/presentation/official_asset_registry.json' with { type: 'json' };

const paintWidth = 2080;
const sceneHeight = 720;
const left = -400;
const right = 1680;
const batchSize = 60;
const backgroundCapacity = 261;
const nativeSceneEdgeBleed = 0.45;
const revealGroupSize = 60;

export const lumineSelectionPath = 'experiments/lumine-native-fit/fit-hybrid-final/budget-1600.json';

// ---------------------------------------------------------------------------
// Polygon Triangulation & Native Miliastra Shape Adapter
// ---------------------------------------------------------------------------
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function triangulate(points, earSelection = 'first') {
  const polygon = points.filter((point, index) =>
    Math.abs(cross(points[(index + points.length - 1) % points.length], point, points[(index + 1) % points.length])) > 1e-7,
  );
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
      const indices = [
        remaining[(i + remaining.length - 1) % remaining.length],
        remaining[i],
        remaining[(i + 1) % remaining.length],
      ];
      const [a, b, c] = indices.map(index => polygon[index]);
      if (cross(a, b, c) <= 1e-7) continue;
      const coincident = p => [a, b, c].some(v => p[0] === v[0] && p[1] === v[1]);
      const contains = remaining.some(index =>
        !indices.includes(index)
        && !coincident(polygon[index])
        && cross(a, b, polygon[index]) >= -1e-7
        && cross(b, c, polygon[index]) >= -1e-7
        && cross(c, a, polygon[index]) >= -1e-7,
      );
      if (contains) continue;
      const squared = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
      const quality = cross(a, b, c) / (squared(a, b) + squared(b, c) + squared(c, a));
      if (!selected || quality > selected.quality) selected = { i, vertices: [a, b, c], quality };
      if (earSelection === 'first') break;
    }
    if (!selected) throw Error('Scene has invalid polygon geometry');
    result.push(selected.vertices);
    remaining.splice(selected.i, 1);
  }
  if (remaining.length === 3) result.push(remaining.map(index => polygon[index]));
  return result;
}

function tone(hex) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) * 0.9);
  const luma = rgb[0] * 0.213 + rgb[1] * 0.715 + rgb[2] * 0.072;
  return '#' + rgb.map(c => Math.round(luma + (c - luma) * 0.65).toString(16).padStart(2, '0')).join('');
}

const nativePoint = ([x, y]) => [x - 640, 338 - y];

function polygonTone(hex, alpha) {
  const sky = '#516371';
  return tone('#' + [1, 3, 5].map(i =>
    Math.round(parseInt(hex.slice(i, i + 2), 16) * alpha + parseInt(sky.slice(i, i + 2), 16) * (1 - alpha))
      .toString(16).padStart(2, '0'),
  ).join(''));
}

export function nativeShape(shape, theme, { edgeBleed = nativeSceneEdgeBleed, earSelection = 'first' } = {}) {
  const picture = (name, box, image, extra = {}) => ({
    name,
    kind: 'image',
    position: nativePoint([box[0] + box[2] / 2, box[1] + box[3] / 2]),
    size: box.slice(2),
    image,
    colour: tone(shape.colour),
    opacity: shape.opacity,
    ...extra,
  });
  if (shape.type === 'stamp') return [picture(shape.name, shape.box, shape.image, { colour: shape.colour, rotation: shape.rotation })];
  if (shape.type === 'rect') return [picture(shape.name, shape.box, theme.image.rect)];
  if (shape.type === 'fade') return [picture(shape.name, shape.box, 106095, { rotation: shape.direction === 'top' ? 180 : 0 })];
  if (shape.type === 'ellipse' || shape.type === 'vignette') {
    return [picture(shape.name, shape.box, shape.type === 'ellipse' ? theme.image.glowWide : theme.image.vignette)];
  }
  if (shape.type === 'line') {
    return shape.points.slice(1).map((p, index) => {
      const a = shape.points[index];
      const dx = p[0] - a[0];
      const dy = p[1] - a[1];
      const length = Math.hypot(dx, dy);
      return picture(
        shape.name + index,
        [(p[0] + a[0] - length) / 2, (p[1] + a[1] - shape.width) / 2, length, shape.width],
        theme.image.rect,
        { rotation: -Math.atan2(dy, dx) * 180 / Math.PI },
      );
    });
  }
  const images = [];
  const half = (foot, end, a) => {
    const ux = end[0] - foot[0];
    const uy = end[1] - foot[1];
    const width = Math.hypot(ux, uy);
    const height = Math.hypot(a[0] - foot[0], a[1] - foot[1]);
    if (width < 1e-7 || height < 1e-7) return;
    const sign = Math.sign(ux * (a[1] - foot[1]) - uy * (a[0] - foot[0]));
    const pad = edgeBleed;
    const origin = [foot[0] - ux / width * pad + uy / width * sign * pad, foot[1] - uy / width * pad - ux / width * sign * pad];
    images.push({
      name: shape.name + 'Tri' + images.length,
      kind: 'image',
      position: origin,
      size: [(width + pad * 3) * 2, height + pad * 3],
      image: 100003,
      colour: polygonTone(shape.colour, shape.opacity),
      opacity: 1,
      pivot: [0.5, 0],
      rotation: Math.atan2(uy, ux) * 180 / Math.PI,
      scale: [1, sign],
      fill: { shape: 'horizontal', from: 'right', amount: 0.5 },
    });
  };
  for (const vertices of triangulate(shape.points, earSelection)) {
    const sides = vertices.map((a, i) => ({
      i,
      length: Math.hypot(a[0] - vertices[(i + 1) % 3][0], a[1] - vertices[(i + 1) % 3][1]),
    }));
    const edge = sides.sort((a, b) => b.length - a.length)[0].i;
    const [b, c, a] = [vertices[edge], vertices[(edge + 1) % 3], vertices[(edge + 2) % 3]].map(nativePoint);
    const dx = c[0] - b[0];
    const dy = c[1] - b[1];
    const t = ((a[0] - b[0]) * dx + (a[1] - b[1]) * dy) / (dx * dx + dy * dy);
    const foot = [b[0] + dx * t, b[1] + dy * t];
    const start = images.length;
    for (const end of [b, c]) half(foot, end, a);
    if (images.length === start + 2) {
      const centre = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
      const face = [a, b, c].map(([x, y]) => [
        x + edgeBleed * Math.sign(x - centre[0]), y + edgeBleed * Math.sign(y - centre[1]),
      ]);
      images[start].face = face;
      images[start + 1].face = face;
    }
  }
  return images;
}

// ---------------------------------------------------------------------------
// Acts 1-3 Chapter Battle Scene Geometry
// ---------------------------------------------------------------------------
const rect = (name, x, y, w, h, colour, opacity = 1) => ({ name, type: 'rect', box: [x, y, w, h], colour, opacity });
const poly = (name, points, colour) => ({ name, type: 'polygon', points, colour, opacity: 1 });
const line = (name, points, colour, width = 2, opacity = 1) => ({ name, type: 'line', points, colour, width, opacity });
const light = (name, box, colour, opacity) => ({ name, type: 'ellipse', box, colour, opacity });
const fade = (name, box, colour, direction) => ({ name, type: 'fade', box, colour, direction, opacity: 1 });

function foregroundEdges() {
  return [
    fade('NearDepth', [left, 535, paintWidth, 197], '#172025', 'bottom'),
    poly('WestNearDebris', [[left, 681], [-140, 653], [42, 671], [133, 720], [left, 720]], '#202027'),
    poly('EastNearDebris', [[1142, 720], [1240, 666], [1413, 656], [right, 676], [right, 720]], '#202027'),
  ];
}

function floor(rear, palette) {
  const [colour, face, seam, chips, lip, nearFace] = palette;
  const vanishingX = 670;
  const radialLines = [-390, -38, 156, 420, 960, 1254, 1536, 1840].map((x, index) =>
    line('Depth' + index, [[vanishingX + (x - vanishingX) * 0.27, rear + 4], [x, 721]], seam, 2, 0.3),
  );
  const floorJoints = [rear + 23, 506, 547, 624].map((y, index) => {
    if (index === 1) {
      return line('PavingJoint1', [[left, 519], [237, 502], [431, 499], [1000, 504], [right, 511]], seam, 2, 0.34);
    }
    const offset = [480, 758, 543, 867][index];
    return line('PavingJoint' + index, [[left, y + 10], [300, y - 3], [offset, y + 1], [1000, y - 4], [right, y + 5]], seam, 2, 0.34);
  });
  return [
    rect('ContinuousStone', left, rear, paintWidth, sceneHeight - rear + 12, colour),
    rect('RaisedRearEdge', left, rear, paintWidth, 8, lip),
    poly('WestLargePaving', [[209, 504], [252, 483], [350, 478], [411, 499]], nearFace),
    poly('EastLargePaving', [[952, 573], [1250, 585], [1465, 658], [1032, 650]], face),
    poly('FrontBrokenPaving', [[295, 694], [492, 649], [588, 704], [565, 720], [220, 720]], face),
    ...radialLines,
    ...floorJoints,
    line('WestBreak', [[114, 576], [152, 555], [142, 541], [177, 519]], chips, 2, 0.48),
    line('EastBreak', [[1103, 527], [1058, 541], [1068, 566], [1008, 590]], chips, 2, 0.45),
    ...foregroundEdges(),
  ];
}

function galleryFloor() {
  const rear = 426;
  const seam = '#111B24';
  const rearCourse = [[left, 460], [210, 451], [632, 449], [1060, 452], [right, 459]];
  const standingCourse = [[left, 514], [305, 495], [596, 484], [1139, 493], [right, 513]];
  const midCourse = [[left, 567], [274, 547], [618, 531], [1027, 547], [right, 578]];
  const frontCourse = [[left, 645], [223, 621], [658, 598], [1108, 618], [right, 647]];
  const runningJoints = [
    [[154, 426], [210, 451]], [[675, 426], [632, 449]], [[1060, 452], [1139, 493]],
    [[484, 450], [419, 491]], [[305, 495], [274, 547]],
  ];
  return [
    rect('ContinuousStone', left, rear, paintWidth, sceneHeight - rear + 12, '#273644'),
    rect('RaisedRearEdge', left, rear, paintWidth, 8, '#192531'),
    poly('WestLargePaving', [[210, 451], [484, 450], [419, 491], [305, 495]], '#202F3D'),
    poly('EastLargePaving', [rearCourse[2], rearCourse[3], standingCourse[3], standingCourse[2]], '#2F3F4D'),
    ...runningJoints.map((points, index) => line('Depth' + index, points, seam, 3, 0.78)),
    ...[rearCourse, standingCourse, midCourse, frontCourse].map((points, index) => line('PavingJoint' + index, points, seam, 3, 0.78)),
    line('WestBreak', [[67, 507], [153, 502], [179, 522], [216, 548]], '#526575', 2, 0.28),
    line('EastBreak', [[1156, 497], [1205, 499], [1254, 529], [1325, 560]], '#526575', 2, 0.28),
    { name: 'NearDepth', type: 'stamp', box: [left, 522, paintWidth, 214], image: 106095, colour: '#0B121B', rotation: 0, opacity: 0.96 },
  ];
}

function rainForestRuins() {
  const foliage = registry.image.assets;
  const stamps = (name, rows) => rows.map(([x, y, w, h, rot, tint, asset, opacity = 1], i) => ({
    type: 'stamp', name: name + i, box: [x, y, w, h], rotation: rot,
    colour: tint, image: foliage[asset].id, opacity,
  }));
  const fx = (name, x, y, w, h, image, colour, opacity = 1, rotation = 0) => ({
    type: 'stamp', name, box: [x, y, w, h], rotation, image, colour, opacity,
  });
  const crowns = [
    [-108,-9,207,142,167], [22,-28,163,132,154], [112,-34,174,106,190],
    [234,-38,127,86,143], [331,-42,118,81,173], [872,-38,140,81,201],
    [979,-15,130,89,156], [1067,-9,162,112,185], [1162,10,145,116,149],
    [1254,4,170,129,176], [1382,-20,174,127,202],
  ];
  const understory = [
    [-96,333,153,106,-10], [13,348,122,91,17], [99,341,134,103,-23],
    [196,364,100,76,13], [302,374,100,70,-19], [401,380,96,69,22],
    [504,378,101,73,-13], [649,377,99,73,18], [755,370,103,76,-23],
    [902,354,121,90,-20], [1031,348,140,100,15], [1168,346,145,104,-16],
  ];
  const glow = (name, x, y, w, h, angle, colour, opacity) => ({
    type: 'stamp', name, box: [x,y,w,h], rotation: angle, image: 106057, colour, opacity,
  });
  const fireflies = [
    [168, 305], [255, 255], [375, 358], [555, 295], [792, 342], [915, 272], [1078, 325],
  ];
  return [
    ['Depth', [
      rect('RainSky', left, 0, paintWidth, sceneHeight, '#0A1913'),
      fx('CanopyTopShade', left, 0, paintWidth, 240, 106095, '#07130E', 0.92, 180),
      glow('WestDeepCorner', -160, -55, 580, 500, 0, '#07150F', 0.88),
      glow('EastDeepCorner', 860, -55, 580, 500, 0, '#07150F', 0.88),
      glow('CloudBreak', 220, 42, 880, 390, 0, '#5A7963', 0.56),
      glow('DistantMist', 260, 195, 820, 235, 0, '#759479', 0.42),
      // Soft atmospheric diagonal misty sunbeams breaking through the canopy onto the central clearing.
      glow('SunShaftSoft0', 265, -20, 175, 510, -20, '#D4E494', 0.24),
      fx('SunBeamCore0', 320, -30, 86, 485, 106094, '#E8F2B4', 0.14, -20),
      glow('SunShaftSoft1', 465, -30, 165, 500, -18, '#CDE092', 0.20),
      fx('SunBeamCore1', 518, -35, 72, 475, 106094, '#DFECAC', 0.12, -18),
      glow('CanopyShaftGlow', 300, 55, 450, 360, -16, '#D2E294', 0.18),
      ...[[85,382,215,-65],[365,386,452,-59],[684,388,799,-50],[976,378,1096,-45]].map(
        ([x,base,tip,top], i) => line('FarTrunk' + i,[[x,base],[tip,top]],'#192E23',14+i*2,0.38)),
      ...stamps('DistantBrush', [[-227,222,568,206,-12],[75,259,467,195,7],[367,293,316,155,-21],
        [625,295,327,152,17],[875,248,520,201,-17],[1154,234,458,200,13]]
        .map((row,i) => [...row,i%2 ? '#1A3122' : '#213B29',i%2 ? 'wheat' : 'leafSprig'])),
      glow('HorizonMist', -120, 342, 1520, 118, 0, '#5E7C66', 0.28),
    ]],
    ['Ruins', [
      // Keep the broken stones below the mist window. Branches and moss interrupt their straight edges.
      poly('MossStone', [[124,421],[174,287],[209,237],[268,244],[258,413]], '#263829'),
      poly('ShelteredFace', [[214,250],[268,244],[258,413],[213,395]], '#182A20'),
      poly('FallenGate', [[826,425],[839,336],[871,286],[923,271],[943,418]], '#253727'),
      line('StoneLedge', [[841,337],[868,316],[925,311]], '#6D8556',5,0.72),
      ...stamps('StoneMoss', [[155,236,119,29,8,'#5C7E46','cluster'],[169,265,55,55,-27,'#395835','leafSprig'],
        [850,278,87,27,13,'#587A44','cluster'],[895,292,51,36,-19,'#466439','leafSprig']]),
      ...stamps('Bramble', understory.map((row,i) => [...row,i%3 === 0 ? '#112418' : '#1C3420',i%3 === 1 ? 'wheat' : 'leafSprig'])),
      poly('WestOak', [[-120,437],[-21,341],[42,227],[67,139],[51,28],[80,-24],
        [112,-18],[87,65],[109,145],[81,242],[43,340],[55,415]], '#15251A'),
      line('WestCrownFork', [[78,180],[124,134],[184,99],[218,46]], '#192B1D',13),
      line('WestTwig', [[126,133],[167,130],[203,107]], '#263A24',5),
      line('WestBark', [[-8,346],[56,227],[79,150]], '#687844',5,0.70),
      poly('EastOak', [[964,430],[1015,354],[1085,303],[1146,201],[1202,104],[1220,0],[1257,-10],
        [1237,125],[1192,212],[1130,325],[1064,382],[1033,429]], '#14241A'),
      line('EastFork', [[1148,211],[1086,155],[1014,124],[969,82]], '#182A1E',16),
      line('EastTwig', [[1079,152],[1072,102],[1049,67]], '#243B25',7),
      line('EastBark', [[1066,359],[1110,310],[1169,207]], '#657442',6,0.68),
      ...stamps('Crown', crowns.map((row,i) => [...row,i%2 ? '#1B311E' : '#102116',i%3 === 1 ? 'wheat' : 'leafSprig'])),
      ...stamps('BranchLeaf', [[40,67,127,63,140,'#2E4728','wheat'],[157,58,111,60,138,'#3A522D','wheat'],
        [195,55,85,43,176,'#344C2A','leafSprig'],[958,66,90,51,153,'#324B2D','wheat'],
        [1044,95,90,48,203,'#1F3822','leafSprig'],[1173,100,96,62,177,'#1B3320','leafSprig']]),
    ]],
    ['Clearing', [
      rect('DampEarth', left, 421, paintWidth, 318, '#213117'),
      glow('HorizonSeamBlend', left, 394, paintWidth, 62, 0, '#1B2E17', 0.86),
      glow('SoftBank', 140, 390, 960, 138, 0, '#627B52', 0.30),
      // Layered mossy ferns & grass tufts soften the y=421 ground seam across the entire clearing.
      ...stamps('BankMoss', [
        [-80,392,235,52,-4,'#2C4624','leafSprig'], [120,398,175,44,4,'#39542A','lily'],
        [280,400,170,38,-3,'#355029','cluster'], [435,402,165,36,3,'#304B27','leafSprig'],
        [585,404,175,34,-2,'#34502A','lily'], [745,400,175,36,4,'#38532A','cluster'],
        [910,396,185,42,-3,'#2E4926','leafSprig'], [1095,390,235,50,3,'#253E21','lily'],
      ]),
      // Dappled warm sunlit clearing pools & reflective rain puddles grounding the combat line.
      glow('WestSunPool', 205, 444, 330, 72, -2, '#BDD274', 0.28),
      glow('MidSunPool', 485, 456, 365, 76, 2, '#B2C86E', 0.25),
      glow('EastSunPool', 830, 450, 310, 64, -1, '#9EB872', 0.20),
      glow('WestPuddle', 45, 484, 295, 19, 2, '#84B09A', 0.44),
      fx('WestPuddleGlint', 110, 491, 165, 3, 106091, '#D8ECD6', 0.56, 1),
      glow('OpenPuddle', 425, 535, 325, 22, -2, '#8CAE8B', 0.42),
      fx('OpenPuddleGlint', 498, 543, 178, 3, 106091, '#DCECC8', 0.54, -2),
      glow('EastPuddle', 870, 503, 265, 16, 1, '#8EB098', 0.40),
      fx('EastPuddleGlint', 925, 509, 132, 3, 106091, '#D0E6CE', 0.50, 1),
      ...stamps('WetStones', [[46,486,184,14,2,'#465C36','cluster'],[339,561,141,17,-3,'#384E2C','stone'],
        [483,533,236,13,-2,'#50663E','cluster'],[784,591,125,21,3,'#3F5531','stone'],
        [924,503,181,12,1,'#526840','cluster'],[1141,467,121,17,-3,'#374E2B','stone']]),
      // STS2-style dark foreground framing & silhouetted foliage tufts along the bottom edge.
      fx('NearShade', left, 532, paintWidth, 206, 106095, '#07110B', 0.96, 0),
      glow('WestForeCorner', -140, 536, 470, 236, 0, '#060E09', 0.92),
      glow('EastForeCorner', 950, 536, 470, 236, 0, '#060E09', 0.92),
      ...stamps('ForeFoliage', [
        [-65,568,205,148,-12,'#0A180F','leafSprig'], [55,606,165,118,14,'#0E1F13','lily'],
        [195,640,150,98,-16,'#0B1A10','leafSprig'], [935,638,155,100,15,'#0B1A10','leafSprig'],
        [1070,602,175,124,-14,'#0E1F13','lily'], [1185,565,205,148,12,'#0A180F','leafSprig'],
      ]),
      // Subtle bioluminescent golden-chartreuse firefly/spore glow motes.
      ...fireflies.flatMap(([x, y], i) => [
        glow('FireflyHalo' + i, x - 18, y - 18, 36, 36, 0, '#C8F068', 0.36 + (i % 2) * 0.08),
        fx('FireflyCore' + i, x - 5, y - 5, 10, 10, 104003, '#F2FFA8', 0.88, i * 25),
      ]),
    ]],
  ];
}

function jadeAqueductGallery() {
  const stamp = (name, box, image, colour, opacity = 1, rotation = 0) => ({ name, type: 'stamp', box, image, colour, opacity, rotation });
  // The span follows a stone arch from spring line to spring line.
  const arch = (name, x, spring, span, rise, width, colour, steps) => {
    const points = Array.from({length:steps + 1}, (_, index) => {
      const angle = Math.PI * index / steps;
      return [x + span * (1 - Math.cos(angle)) / 2, spring - rise * Math.sin(angle)];
    });
    return line(name, points, colour, width);
  };
  const farArches = Array.from({length:7}, (_, i) => {
    const x = 157 + 118*i, y = 321 - 4*i;
    return [
      rect('DistantPier'+i, x, y-5, 12, 86+i*2, '#2F4656'),
      arch('DistantSpan'+i,x+6,y,118,46,10,'#3D5666',4),
    ];
  }).flat();
  const pier = (name,x) => [
    rect(name+'Base',x-24,397,92,26,'#1E2D3B'),
    rect(name+'Heel',x-17,389,78,10,'#4D606E'),
    rect(name+'Body',x,148,48,241,'#22313F'),
    rect(name+'Flute',x+9,148,6,241,'#475C6B'),
    rect(name+'Edge',x+44,144,15,247,'#141F2A'),
    rect(name+'Capital',x-13,134,83,16,'#3B4D5C'),
    rect(name+'Cornice',x-21,125,99,9,'#6E808C'),
    line(name+'Bracket',[[x+11,126],[x-6,103]],'#2B3B49',14),
    line(name+'Arm',[[x+33,126],[x+56,100]],'#354756',14),
  ];
  const beacon = (name,x,y) => [
    stamp(name+'Aura',[x-115,y-102,230,224],106057,'#E68E32',0.48),
    stamp(name+'Glow',[x-56,y-52,112,116],106057,'#FFD06B',0.80),
    rect(name+'Cord',x-1,y-44,2,43,'#1A2129'),
    rect(name+'Cap',x-11,y-4,22,4,'#3B3228'),
    stamp(name+'Glass',[x-7,y,14,24],100001,'#F7B84E',0.95),
    stamp(name+'Flame',[x-11,y-2,22,28],104003,'#FFF8D4',0.98),
    rect(name+'Foot',x-9,y+23,18,4,'#3D342A'),
  ];
  return [
    ['Depth', [
      stamp('OpenSky',[left,0,paintWidth,sceneHeight],100001,'#263F52'),
      stamp('TwilightZenith',[left,0,paintWidth,245],106095,'#152436',0.86,180),
      stamp('DuskHorizon',[110,128,1100,275],106057,'#DDA86A',0.80),
      stamp('DuskApricotCore',[340,188,640,178],106057,'#F2C482',0.58),
      stamp('LunarHaloOuter',[515,24,268,248],106057,'#F5D8A0',0.44),
      stamp('LunarHaloInner',[578,82,142,134],106057,'#FFF1C8',0.58),
      stamp('RisingSun',[621,118,56,56],100002,'#FFF4D4',0.96),
      poly('WestRidge',[[left,381],[140,278],[373,222],[610,308],[858,386]],'#33495A'),
      poly('EastRidge',[[484,388],[720,302],[970,245],[1180,264],[right,332],[right,418]],'#2B4052'),
      stamp('Canal',[left,346,paintWidth,67],100001,'#1D3C4A'),
      stamp('WaterReflectionOuter',[315,343,660,58],106057,'#E6A856',0.74),
      stamp('WaterReflection',[462,347,368,45],106057,'#FFE29C',0.90),
      ...[[501,352,118],[634,351,84],[572,361,136],[476,369,72],[642,374,98],
          [568,381,164],[708,387,92]].map(([x,y,w],i) =>
        stamp('CanalRipple'+i,[x,y,w,3+i%2],106091,i%3 ? '#B6D4E0' : '#FFE8A8',0.78)),
      ...farArches,
      line('AqueductCourse',[[142,272],[1004,243]],'#354C5C',13),
      line('AqueductTop',[[137,265],[1005,236]],'#B8A07E',3),
      rect('PumpHouse',936,178,48,62,'#324755'),
      rect('PumpHouseSunFace',936,178,10,62,'#B89970'),
      poly('PumpRoof',[[921,180],[949,162],[977,161],[999,180]],'#243644'),
      line('Vent',[[953,197],[953,212]],'#C7B287',3),
    ]],
    ['Gallery', [
      stamp('LeftAbutment',[left,0,500,414],100001,'#182430'),
      stamp('RightAbutment',[1199,0,481,414],100001,'#192531'),
      stamp('VaultShadow',[left,0,paintWidth,48],100001,'#141F2A'),
      // Long barrel vault frames the open river view; side spans continue beyond the two piers.
      arch('MainArch',118,140,1028,208,38,'#1F2D3B',8),
      arch('MouldedEdge',118,149,1028,205,6,'#7E909E',8),
      line('WestArch',[[0,19],[88,75],[121,153]],'#233240',24),
      line('EastArch',[[1144,154],[1177,76],[1280,17]],'#253442',23),
      ...pier('WestPier',100), ...pier('EastPier',1120),
      stamp('WestPierWarmWash',[92,188,96,192],106057,'#F2A84E',0.38),
      stamp('EastPierWarmWash',[1092,174,96,192],106057,'#F2A84E',0.38),
      ...beacon('WestLantern',155,209), ...beacon('EastLantern',1131,195),
      stamp('Parapet',[left,398,paintWidth,26],100001,'#1E2C3A'),
      rect('ParapetLip',left,394,paintWidth,5,'#738796'),
    ]],
    ['Paving', [
      ...galleryFloor(),
      // Cast pier shadows, warm lantern pools & wet paving highlights ground the combat plane.
      stamp('WestPierShadow',[-40,428,245,86],106057,'#0B131C',0.58,12),
      stamp('EastPierShadow',[1065,428,255,88],106057,'#0B131C',0.58,-12),
      stamp('WestLanternPool',[30,425,350,128],106057,'#EAA64D',0.38),
      stamp('EastLanternPool',[930,425,350,128],106057,'#EAA64D',0.34),
      stamp('WestLanternGlint',[112,462,135,3],106091,'#FFD88A',0.58),
      stamp('EastLanternGlint',[1025,460,130,3],106091,'#FFD88A',0.54),
      line('PavingBevelWest',[[210,453],[480,452]],'#8D9BA3',3,0.58),
      line('PavingBevelNear',[[604,487],[1121,496]],'#8F9CA3',3,0.52),
      line('PavingBevelEast',[[665,600],[1098,619]],'#687C88',3,0.40),
      stamp('RakingLight',[275,442,670,78],106057,'#DDA962',0.34,-6),
      stamp('CoolStoneShade',[860,488,510,200],106057,'#0E1B26',0.38),
      stamp('WestCornerVignette',[-130,520,390,230],106057,'#080E16',0.78),
      stamp('EastCornerVignette',[1020,520,390,230],106057,'#080E16',0.78),
      line('SillLight',[[120,428],[742,427]],'#96A2A8',2,0.55),
    ]],
  ];
}

function beyondCelestialRuins() {
  // The astrolabe hangs above a fractured causeway, seen through the nearer
  // arch. The fight stays on the broad unlit stone apron below the horizon.
  const stamp = (name, box, image, colour, opacity = 1, rotation = 0) =>
    ({ name, type: 'stamp', box, image, colour, opacity, rotation });
  const stars = [[75,96],[134,143],[195,87],[226,167],[264,121],[352,78],[411,140],
    [450,102],[485,166],[536,93],[588,62],[730,97],[824,60],[878,130],[938,91],
    [991,150],[1091,77],[1134,132],[1258,104]];
  const orbit = (name, rx, ry, tilt, start, end, colour, width) => {
    const phi = tilt * Math.PI / 180;
    const points = Array.from({length: 9}, (_, i) => {
      const angle = (start + (end - start) * i / 8) * Math.PI / 180;
      const x = rx * Math.cos(angle), y = ry * Math.sin(angle);
      return [663 + x * Math.cos(phi) - y * Math.sin(phi), 172 + x * Math.sin(phi) + y * Math.cos(phi)];
    });
    return line(name, points, colour, width);
  };
  const island = (name, x, y, w, h, top, rock, shade) => [
    // Split the ledge into a fractured, light-catching shelf, a striated
    // face and the much darker hanging columns underneath the overhang.
    stamp(name + 'HangingColumns',[x+w*.14,y+h*.22,w*.68,h*.85],106041,shade,.94,180),
    poly(name + 'Bedrock', [[x,y],[x+w,y],[x+w*.74,y+h*.44],[x+w*.51,y+h*.92],[x+w*.19,y+h*.57]], shade),
    poly(name + 'SunlitFace', [[x,y],[x+w*.54,y+1],[x+w*.41,y+h*.39],
      [x+w*.22,y+h*.53],[x+w*.12,y+h*.26]],rock),
    stamp(name + 'RivenStone',[x+w*.22,y+2,w*.53,h*.38],106040,top,.36),
    poly(name + 'Crown', [[x-3,y],[x+w*.55,y-14],[x+w,y-1],[x+w*.66,y+6],[x+w*.21,y+8]],top),
    ...[[.06,.15,.17], [.29,.061,.23], [.61,.10,.13], [.77,.13,.19]].map(([px,sy,sw],i)=>
      stamp(name+'Rubble'+i,[x+w*px,y-h*sy-7,w*sw,h*(.18+i%2*.1)],105071,top,.92,i%2?8:-5)),
    line(name + 'Vein',[[x+w*.13,y+5],[x+w*.28,y+9]],top,2.4,.74),
  ];
  return [
    ['Firmament', [
      rect('Night',left,0,paintWidth,720,'#171B37'),
      light('MilkyWay',[119,-104,1125,564],'#8984B0',.54),
      light('GlacialHorizon',[left,182,paintWidth,331],'#75B1C8',.62),
      light('SunDust',[496,51,339,246],'#E1B68A',.52),
      ...stars.filter((_,i)=>i%2===0).map(([x,y],i)=>stamp('Star'+i,[x,y,i%4===0?7:3,i%4===0?7:3],100005,'#D8DDDE',.72)),
      stamp('MeridianBack',[556,142,214,60],106030,'#9B9288',.76,38),
      stamp('EclipseHalo',[623,132,80,80],106056,'#F0C79A',.72),
      stamp('Moon',[630,139,66,66],100002,'#FFDA9F'),
      stamp('Umbra',[636,136,63,63],100002,'#414054'),
      orbit('Ecliptic',116,34,17,8,154,'#E2C294',2.6),

      stamp('WanderingStar',[731,188,11,11],100004,'#F7DBA2'),
    ]],
    ['Islands', [
      ...[[-85,242,407,70],[371,222,299,44],[744,262,452,74],[1070,207,319,53]].map(([x,y,w,h],i)=>
        stamp('VapourBank'+i,[x,y,w,h],105210,'#819BAA',.20)),
      ...island('FarIsle',158,245,147,58,'#858D9D','#67768D','#505E78'),
      ...island('SunkenSeat',462,315,292,100,'#949AA5','#6C7789','#485572'),
      ...[482,528,567,679].flatMap((x,i)=>[
        rect('DistantColonnade'+i,x,271-i%2*7,7,38+i%2*7,'#828A99'),
        rect('DistantCapital'+i,x-3,268-i%2*7,12,4,'#B1B1B5'),
      ]),
      line('FallenLintel',[[478,268],[550,259]],'#ADB0BB',7),
      stamp('ColonnadeFacade',[552,270,58,42],106040,'#909BA7',.77),
      stamp('BrokenFacadeBlocks',[547,289,43,20],105071,'#BFC0B7',.92),
      line('TempleLowerStep',[[540,313],[654,310]],'#B1AFA7',4),
      ...island('EastLanding',905,315,399,122,'#8F94A0','#596378','#39445C'),
      // An interrupted raised causeway descends from the west foreground.
      // Its broken, much nearer abutment cuts across the distant island.
      poly('CausewayWall',[[left,360],[202,321],[344,308],[315,331],[190,351],[left,413]],'#495366'),
      poly('CausewayDeck',[[left,340],[191,315],[353,302],[344,309],[202,324],[left,366]],'#83858E'),
      stamp('CollapsedBridgeLip',[262,287,83,31],105071,'#A7A7A6',.96,-7),
      stamp('CollapsedBridgeStone',[224,301,51,24],105071,'#BABCB8',.92),
      stamp('CausewayFracture',[145,319,163,31],106040,'#BAC1BC',.29,6),
      line('CausewayVein',[[left,377],[197,334],[315,319]],'#737D88',3,.82),
      ...[39,92,140,190,244,297].map((x,i)=>
        line('DeckSlab'+i,[[x,319+(195-x)*.085],[x+16,328+(195-x)*.095]],'#454C60',2,.87)),
      poly('BridgeSupport',[[65,351],[102,347],[97,427],[59,425]],'#3B4256'),
      stamp('PierStone',[67,350,22,72],106040,'#888891',.48),
      light('AbyssBreath',[158,312,941,210],'#B8CFD8',.37),
    ]],
    ['Observatory', [
      poly('WestPylon',[[left,0],[112,0],[151,47],[128,229],[98,424],[left,433]],'#282B43'),
      poly('WestPylonFacet',[[111,0],[151,47],[128,229],[99,414]],'#545369'),
      poly('WestBrokenBeam',[[76,0],[368,0],[299,47],[160,79],[124,112]],'#3F4058'),
      stamp('WestSplitStone',[90,104,31,220],106040,'#8C8290',.48,-5),
      line('WestGilt',[[117,91],[162,64],[305,33]],'#97886F',3,.81),
      poly('EastBrokenBeam',[[1002,0],[right,0],[right,97],[1202,103],[1153,70],[1081,54]],'#34364D'),
      poly('EastPier',[[1191,47],[1244,54],[1263,425],[1180,425]],'#3B3D52'),
      poly('EastPierFace',[[1191,47],[1204,62],[1202,420],[1180,425]],'#676477'),
      stamp('EastSplitStone',[1194,102,31,247],106040,'#83788A',.37),
      line('EastGilt',[[1077,43],[1175,65],[1207,98]],'#968872',3,.76),
      rect('DistantParapet',left,419,paintWidth,12,'#484758'),
      stamp('WestFootingDebris',[33,398,131,25],105071,'#82848A',.86),
      stamp('EastFootingDebris',[1122,399,113,25],105071,'#727787',.86),
      line('Coping',[[left,418],[right,418]],'#9D9BA3',2,.74),
    ]],
    ['Apron', [
      rect('StoneApron',left,431,paintWidth,294,'#4D5064'),
      light('StoneReflectedLight',[182,407,934,146],'#B4BAC4',.33),
      ...[-660,-218,211,578,1032,1500,1900].map((x,i)=>
        line('RecedingJoint'+i,[[633+(x-633)*.19,431],[x,720]],'#30344C',2.5,.64)),
      ...[445,465,502,568,675].map((y,i)=>line('SlabCourse'+i,[[left,y+2],[right,y]],'#393C54',2+i*.45,.66)),
      line('GiltThreshold',[[left,507],[right,505]],'#C1AD8D',2,.47),
      line('NearFracture',[[970,577],[1003,560],[986,556],[1025,537]],'#242B40',3,.72),
      fade('ForegroundShadow',[left,562,paintWidth,176],'#22253B','bottom'),
    ]],
  ];
}

function collectorCourtyard(theme) {
  const assets = registry.image.assets;
  const stamp = (name, box, image, colour, rotation = 0, opacity = 1) =>
    ({ name, type: 'stamp', box, image, colour, rotation, opacity });
  const embers = [
    [206, 224], [292, 260], [358, 198], [438, 294], [496, 220], [166, 356], [392, 368],
  ];
  // A moonlit storm break above the right parapet contrasts with the roaring left furnace.
  // The return walls, dark obsidian flagstones and cast shadows share the gate's vanishing point.
  const shapes = [
    stamp('NightSky',[left,0,paintWidth,720],100001,'#182438'),
    stamp('StormBreak',[745,-62,700,275],106057,'#4B678F',0,0.72),
    stamp('StormVioletMist',[845,-25,520,205],106057,'#6C689E',0,0.46),
    stamp('FarCloud0',[850,-24,395,135],assets.cluster.id,'#5C6E90',-5,0.32),
    stamp('FarCloud1',[1030,14,365,126],assets.cluster.id,'#465878',6,0.28),
    ...[[left,797,23],[797,912,63],[912,1027,97],[1027,1138,122],[1138,right,148]]
      .map(([x,end,y],i) => stamp('Parapet'+i,[x,y,end-x,456-y],100001,'#222D37')),
    stamp('WallTopShade',[left,0,paintWidth,160],106095,'#0D131A',180,0.74),
    stamp('WallDamp',[left,135,paintWidth,290],106095,'#111820',0,0.86),
    stamp('BattlementMoonRim',[790,55,440,125],106057,'#688CB5',-12,0.20),
    ...[[803,65,98],[924,98,91],[1035,122,84]].map(([x,y,w],i) => rect('CutLip'+i,x,y,w,3,'#8CA8C2',0.88)),
    // An off-centre passage opens onto the roaring furnace hearth.
    poly('FurnaceVault',[[150,416],[150,235],[192,174],[284,114],[361,145],[438,218],[438,416]],'#10171E'),
    line('VaultIntrados',[[151,235],[192,174],[284,114],[361,145],[437,216]],'#966F54',5,0.80),
    poly('InnerReturn',[[154,237],[192,180],[284,118],[242,181],[203,247],[203,414],[154,414]],'#1E262E'),
    rect('FurnaceBackWall',202,257,226,126,'#2B2527'),
    stamp('FurnaceWallShade',[202,260,226,118],106095,'#14191F',0,0.82),
    poly('InnerArcade',[[204,270],[204,246],[252,194],[297,178],[356,206],[405,255],[392,263],[346,220],[297,195],[259,207]],'#363234'),
    rect('InnerPier',388,258,17,123,'#1C232A'),
    rect('WestFurnaceOpening',227,278,42,76,'#13171C'),
    // Roaring multi-layered amber-crimson furnace hearth & cel-shaded flame tongues.
    stamp('FurnaceWashOuter',[42,118,398,342],106057,'#C4421A',0,0.48),
    stamp('BrazierWallGlow',[138,192,240,205],106057,'#F28228',0,0.72),
    stamp('BrazierCoreGlow',[198,254,112,106],106057,'#FFD26E',0,0.88),
    rect('IronBowlStand',252,327,7,29,'#181C20'),
    poly('CopperBowl',[[235,319],[275,319],[266,332],[245,332]],'#7A4B2E'),
    stamp('FlameHalo',[220,254,72,78],106057,'#FF7A24',0,0.76),
    stamp('FlameBodyOuter',[238,272,34,48],100003,'#FF701F',0,0.92),
    stamp('FlameBodyInner',[244,282,22,38],100003,'#FFE07A',0,0.96),
    stamp('FlameLeft',[234,274,24,48],assets.pointFlash.id,'#FF9638',-14,0.88),
    stamp('FlameRight',[253,278,22,44],assets.pointFlash.id,'#FF862A',15,0.86),
    stamp('FurnaceFlame',[241,264,30,58],assets.pointFlash.id,'#FFF2B2',0,1.0),
    ...[[216,354,167],[200,367,197],[183,386,233]].map(([x,y,w],i) =>
      rect('FurnaceStep'+i,x,y,w,6+i,['#7A5E49','#635043','#4E443E'][i])),
    stamp('StairFireSpill',[168,344,244,60],106057,'#F08B36',0,0.54),
    // The far-right vaulted bay holds the dark iron portcullis with eerie emerald rim backlight behind the Collector.
    poly('PrisonVault',[[864,413],[864,227],[907,161],[958,138],[1020,173],[1055,234],[1055,413]],'#121A22'),
    line('PrisonRib',[[864,226],[907,161],[958,138],[1020,173]],'#5E768A',6,0.78),
    stamp('PrisonFog',[832,162,276,262],106057,'#327A74',0,0.44),
    stamp('CollectorRimMist',[886,222,174,186],106057,'#5BA89E',0,0.30),
    ...[[904,230,122],[937,200,151],[971,201,151],[1003,220,132]].map(([x,y,h],i) =>
      rect('Grille'+i,x,y,5,h,'#0F161D',0.92)),
    line('GrilleBrace',[[895,258],[1013,258]],'#17212A',6),
    // Subtle mineral stains & mortar detail across the dark obsidian masonry.
    ...[[451,172,92,27],[474,260,67,22],[774,206,76,32],[1069,308,96,24]].map((box,i) =>
      stamp('MineralStain'+i,box,106041,'#6D7D8C',i%2 ? 6 : -9,0.14)),
    ...[[464,233],[1064,260]].map(([x,y],i) =>
      line('MortarJoint'+i,[[x,y-16],[x,y],[x+59,y]],'#121A22',2,0.72)),
    poly('WestPier',[[left,0],[150,0],[123,113],[123,414],[left,466]],'#141B22'),
    poly('WestPierLitFace',[[103,118],[126,89],[123,414],[103,423]],'#2F3B46'),
    poly('BrokenArchSoffit',[[left,0],[427,0],[246,56],[115,138],[left,102]],'#0E141B'),
    line('MasonryImpost',[[53,205],[102,207],[126,197]],'#5D6D78',7,0.76),
    poly('EastButtress',[[1171,219],[right,68],[right,469],[1171,423]],'#1C252E'),
    line('ButtressCap',[[1171,219],[right,68]],'#71879C',9),
    // Royal crimson forked tapestry banner with cast shadow, deep fold shading & burnished gold chevrons.
    stamp('BannerShadow',[554,116,208,282],106057,'#090D12',0,0.76),
    rect('HangingRod',511,102,274,7,'#171E24'),
    stamp('RodFinialL',[505,100,11,11],100002,'#C8A25A',0,0.92),
    stamp('RodFinialR',[780,100,11,11],100002,'#C8A25A',0,0.92),
    poly('ForkedBanner',[[548,110],[746,110],[744,376],[651,300],[552,389]],'#7C1D2E'),
    poly('BannerTurn',[[548,110],[578,110],[572,346],[552,389]],'#3A121C'),
    stamp('ClothVelvet',[555,112,182,165],106095,'#6E1B2B',180,0.56),
    line('BannerRimR',[[743,112],[741,372]],'#A84254',3,0.68),
    ...[182,219].map((y,i) => line('GiltChevron'+i,[[590,y+46],[651,y],[715,y+45]],'#E5C070',11,0.95)),
    // Dark wet obsidian-slate courtyard floor with glowing furnace reflections & foreground dungeon framing.
    stamp('RearDais',[left,408,paintWidth,30],100001,'#172028'),
    rect('LitNosing',left,409,paintWidth,4,'#5E6F7A'),
    stamp('SlateCourt',[left,438,paintWidth,302],100001,'#212B35'),
    stamp('WetBasalt',[left,434,paintWidth,220],106095,'#111821',0,0.88),
    ...[[466,477],[514,536],[596,634]].map(([a,b],i) =>
      line('SlabCourse'+i,[[left,b],[640,a],[right,b]],'#0E151C',2+i*.6,0.92)),
    ...[[135,467,50,520],[405,520,330,599],[931,523,1010,605],[1100,472,1187,528]].map(([x,y,u,v],i) =>
      line('SlabEnd'+i,[[x,y],[u,v]],'#0E151C',2.5,0.88)),
    poly('ArchShadow',[[left,438],[110,430],[389,482],[left,463]],'#111820'),
    poly('BastionShadow',[[1170,427],[right,462],[1040,449]],'#111820'),
    stamp('FurnaceFloorOuter',[48,424,412,126],106057,'#D96224',0,0.46),
    stamp('FurnaceReflection',[112,434,254,78],106057,'#F5A84A',0,0.62),
    ...[[148,450,156],[178,462,98],[168,478,66],[212,492,48]].map(([x,y,w],i) =>
      stamp('WetGold'+i,[x,y,w,2+(i%2)],106091,i%2 ? '#FFE096' : '#FFB85C',0,0.74-i*.10)),
    stamp('CollectorFloorGlow',[822,434,315,86],106057,'#2E706C',0,0.26),
    stamp('BrokenMasonry',[52,385,69,51],assets.stone.id,'#424E57'),
    stamp('ForegroundShade',[left,534,paintWidth,206],106095,'#090D13',0,0.96),
    stamp('WestForeCorner',[-130,520,390,240],106057,'#080B10',0,0.88),
    stamp('EastForeCorner',[1020,520,390,240],106057,'#080B10',0,0.88),
    // Floating golden furnace embers drifting across the dark arena.
    ...embers.flatMap(([x, y], i) => [
      stamp('EmberHalo'+i,[x-14,y-14,28,28],106057,'#F27D24',0,0.40+(i%2)*0.10),
      stamp('EmberCore'+i,[x-4,y-4,8,8],assets.pointFlash.id,'#FFE58F',i*22,0.90),
    ]),
  ];
  return paintRows(compactFaces(shapes.flatMap(shape => nativeShape(shape, theme, {earSelection:'balanced'}))));
}

const group = (name, children) => ({ name, kind: 'container', position: [0, 0], size: [paintWidth, sceneHeight], children });
const childrenOf = node => node.controls ?? node.children ?? [];
const imagesOf = node => (node.kind === 'image' ? [node] : childrenOf(node).flatMap(imagesOf));
const rounded = value => Math.round(value * 1000) / 1000;

function candidateBattleScene(act, theme) {
  const authored = act === 1 ? rainForestRuins()
    : act === 2 ? jadeAqueductGallery()
      : act === 3 ? beyondCelestialRuins() : null;
  if (!authored) throw Error('Expected act 1, 2 or 3');
  const layers = authored.map(([name, shapes]) => {
    const imgs = shapes.flatMap(shape => nativeShape(shape, theme, { earSelection: 'balanced' }));
    const kids = imgs.length <= 60 ? imgs : Array.from(
      { length: Math.ceil(imgs.length / 60) },
      (_, index) => group('Batch' + index, imgs.slice(index * 60, (index + 1) * 60)),
    );
    return group(name, kids);
  });
  return { ...group('CandidateBattleScene', layers), position: [0, 22] };
}

// A single native triangle can represent this facet when one projected axis
// makes its base perpendicular to its altitude. Otherwise retain both half-images.
function projectedFace(vertices) {
  for (let i = 0; i < 3; i++) {
    const [tip, left, right] = [0, 1, 2].map(j => vertices[(i + j) % 3]);
    const mid = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
    const [ux, uy] = [right[0] - left[0], right[1] - left[1]];
    const [vx, vy] = [tip[0] - mid[0], tip[1] - mid[1]];
    for (const axis of ['x', 'y']) {
      const ratio = axis === 'x' ? -(uy * vy) / (ux * vx) : -(ux * vx) / (uy * vy);
      const k = Math.abs(ux * vx + uy * vy) < 1e-8 ? 1 : Math.sqrt(ratio);
      if (!(k >= 0.035 && k <= 1.000001)) continue;
      const fx = axis === 'y' ? k : 1, fy = axis === 'x' ? k : 1;
      const theta = Math.atan2(uy / fy, ux / fx);
      const height = -vx * Math.sin(theta) / fx + vy * Math.cos(theta) / fy;
      const width = Math.hypot(ux / fx, uy / fy);
      if (Math.max(width, Math.abs(height)) > 4096) continue;
      const angle = Math.acos(Math.min(1, k)) * 180 / Math.PI;
      return {
        position: [(mid[0] + tip[0]) / 2, (mid[1] + tip[1]) / 2],
        size: [width, Math.abs(height)], rotation: theta * 180 / Math.PI + (height < 0 ? 180 : 0),
        rx: axis === 'x' ? angle : 0, ry: axis === 'y' ? angle : 0,
      };
    }
  }
  return null;
}

// The catalogue brush has a smooth right-hand curve. Its transparent image is
// clipped at x=.57. Two native triangles per layer continue the measured outer
// and inner contours from that cut into a shared zero-width tip.
export function slashBladeFaces() {
  const faces = [];
  const originalHeight = 212, centreX = 148;
  const point = (x, y) => [x - centreX, originalHeight / 2 - y];
  for (const [width, height, left, top, tipOffset, colour] of [
    [225, 212, 0, 0, 0, '#90E4F0'], [184.5, 207.76, 33, 2, 2, '#F2FFF4'],
  ]) {
    const position = point(left + width / 2, top + height / 2);
    faces.push({position, size:[width,height], rotation:0, rx:0, ry:0,
      image:registry.image.assets.bladeBrush.id, fill:{shape:'horizontal', from:'right', amount:0.43}, colour});
    const cut = left + width * 0.57 + 0.35;
    const tip = (tx, ty, firstY, lastY) => {
      const vertices = [point(tx + tipOffset, ty), point(cut, top + firstY * height / originalHeight),
        point(cut, top + lastY * height / originalHeight)];
      const face = projectedFace(vertices);
      if (!face) throw new Error('Cannot project knife point into one native triangle');
      faces.push({ ...face, image:100003, colour });
    };
    tip(69, 13 + tipOffset / 2, 29, 60);
    tip(75, 197 - tipOffset / 2, 164, 182);
  }
  return faces;
}

function compactFaces(slots) {
  const images = slots.filter(Boolean);
  const result = [];
  for (let i = 0; i < images.length; i++) {
    const image = images[i];
    if (image.face && image.face === images[i + 1]?.face) {
      const placement = projectedFace(image.face);
      if (placement) {
        result.push({ ...image, ...placement, fill: undefined, pivot: undefined, scale: undefined });
        i++;
        continue;
      }
    }
    result.push(image);
  }
  return result;
}

function paintRows(slots) {
  return slots.map(image => {
    if (!image) return false;
    const [x, y] = image.position;
    const [r, g, b] = image.colour.slice(1).match(/../g).map(value => parseInt(value, 16));
    const [px, py] = image.pivot ?? [0.5, 0.5];
    const [sx, sy] = image.scale ?? [1, 1];
    return [
      image.image, rounded(x), rounded(y), ...image.size.map(rounded),
      px, py, sx, sy, rounded(image.rotation ?? 0), image.fill ? 1 : 0,
      r, g, b, Math.round((image.opacity ?? 1) * 255), rounded(image.rx ?? 0), rounded(image.ry ?? 0),
    ];
  });
}

// Each page owns its active scene; the retired shared pool would allocate blank
// slots and couple changes in one chapter to the geometry of another.
export function chapterBattleScenes(theme) {
  const rows = [1, 2, 3].map(act => paintRows(compactFaces(imagesOf(candidateBattleScene(act, theme)))));
  const slotCount = Math.max(...rows.map(act => act.length));
  if (slotCount + Math.ceil(slotCount / batchSize) + 1 > backgroundCapacity) {
    throw Error('Chapter scene exceeds existing background control budget');
  }
  const hexaghost = paintRows(compactFaces(sixFireSanctuary().flatMap(shape => nativeShape(shape, theme, { earSelection: 'balanced' }))));
  if (hexaghost.length > 250) throw Error('Hexaghost sanctuary exceeds its background budget: ' + hexaghost.length);
  return { rows, slotCount: Math.max(slotCount, hexaghost.length), batchSize, collector: collectorCourtyard(theme), hexaghost };
}

// ---------------------------------------------------------------------------
// Owner-Approved 1600-Facet Lumine Selection Background
// ---------------------------------------------------------------------------
export function lumineSelectionBackground(root = process.cwd()) {
  const bytes = readFileSync(join(root, lumineSelectionPath));
  const pack = JSON.parse(bytes);
  const jsonSha256 = createHash('sha256').update(bytes).digest('hex');
  if (jsonSha256 !== '6cfbdd774300b85addd63beb9a0ec208ac779afc9b9a033014f8633c86243a62') {
    throw Error('Approved selection facets changed');
  }
  if (pack.sourceSha256 !== '29c47e50581951d1f3cf509eb39b1a73bf8d6ae4934a5b0606a3c76f9857c050' || pack.budget !== 1600) {
    throw Error('Unexpected approved selection background');
  }
  const k = 1280 / pack.width;
  const ky = 720 / pack.height;
  const revealWithNext = Array(Math.ceil(pack.budget / revealGroupSize)).fill(false);
  let count = 0;
  const images = pack.shapes.flatMap((shape, i) => {
    if (shape.type === 'nativeTriangle') {
      const p = shape.placement;
      count++;
      return [{ image: 100003, colour: shape.colour, position: [p.cx * k - 640, p.cy * ky - 360], size: [p.w * k, p.h * k], rotation: p.rz, rx: p.rx, ry: p.ry }];
    }
    const scaled = {
      ...shape,
      name: 'facet' + i,
      opacity: 1,
      ...(shape.box ? { box: shape.box.map((v, idx) => v * (idx % 2 ? ky : k)) } : { points: shape.points.map(([x, y]) => [x * k, y * ky]) }),
    };
    const parts = nativeShape(scaled, { image: { rect: 100001 } });
    for (let row = count + 1; row < count + parts.length; row++) {
      if (row % revealGroupSize === 0) revealWithNext[row / revealGroupSize - 1] = true;
    }
    count += parts.length;
    return parts.map(n => ({ ...n, colour: shape.colour, position: [n.position[0], n.position[1] + 22] }));
  });
  if (images.length !== 1600) throw Error('Approved background must remain exactly 1600 primitives');
  const rows = images.map(n => [
    n.image, ...n.position, ...n.size, ...(n.pivot ?? [0.5, 0.5]), 0.5, 0.5, 0.5, 0.5, ...(n.scale ?? [1, 1]), n.rotation ?? 0,
    ...[1, 3, 5].map(i => parseInt(n.colour.slice(i, i + 2), 16)), 255, n.rx ?? 0, n.ry ?? 0, n.fill ? 1 : 0,
  ]);
  return {
    width: 1280,
    height: 720,
    count: rows.length,
    rows,
    revealWithNext,
    jsonSha256,
    sourceSha256: pack.sourceSha256,
  };
}

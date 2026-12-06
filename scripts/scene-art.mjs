// Self-contained procedural 2D scene & portrait geometry helpers for Project Reborn.
// Generates Acts 1-3 chapter battle scene paint rows (shared slot pool) and expands
// the owner-approved 1600-facet Lumine selection background. Zero legacy script imports.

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
  const seam = '#343D39';
  const rearCourse = [[left, 460], [210, 451], [632, 449], [1060, 452], [right, 459]];
  const standingCourse = [[left, 514], [305, 495], [596, 484], [1139, 493], [right, 513]];
  const midCourse = [[left, 567], [274, 547], [618, 531], [1027, 547], [right, 578]];
  const frontCourse = [[left, 645], [223, 621], [658, 598], [1108, 618], [right, 647]];
  const runningJoints = [
    [[154, 426], [210, 451]], [[675, 426], [632, 449]], [[1060, 452], [1139, 493]],
    [[484, 450], [419, 491]], [[305, 495], [274, 547]], [[596, 484], [618, 531]],
    [[801, 538], [854, 607]], [[1027, 547], [1108, 618]],
  ];
  return [
    rect('ContinuousStone', left, rear, paintWidth, sceneHeight - rear + 12, '#515955'),
    rect('RaisedRearEdge', left, rear, paintWidth, 8, '#4D5550'),
    poly('WestLargePaving', [[210, 451], [484, 450], [419, 491], [305, 495]], '#4C554F'),
    poly('EastLargePaving', [rearCourse[2], rearCourse[3], standingCourse[3], standingCourse[2]], '#575F58'),
    poly('FrontBrokenPaving', [[305, 495], [596, 484], [618, 531], [443, 539], [274, 547]], '#555B50'),
    ...runningJoints.map((points, index) => line('Depth' + index, points, seam, 2, 0.53)),
    ...[rearCourse, standingCourse, midCourse, frontCourse].map((points, index) => line('PavingJoint' + index, points, seam, 2, 0.53)),
    line('WestBreak', [[67, 507], [153, 502], [179, 522], [216, 548]], '#788173', 2, 0.23),
    line('EastBreak', [[1156, 497], [1205, 499], [1254, 529], [1325, 560]], '#788173', 2, 0.23),
    ...foregroundEdges(),
  ];
}

function rainForestRuins() {
  const foliage = registry.image.assets;
  const stamps = (name, rows) => rows.map(([x, y, w, h, rot, tint, asset], i) => ({
    type: 'stamp', name: name + i, box: [x, y, w, h], rotation: rot,
    colour: tint, image: foliage[asset].id, opacity: 1,
  }));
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
  return [
    ['Depth', [
      rect('RainSky', left, 0, paintWidth, sceneHeight, '#14382A'),
      light('CloudBreak', [50,-76,1045,429], '#B2BFA0', 0.53),
      light('DistantMist', [317,92,990,210], '#A1C5B2', 0.31),
      ...[[164,-45,179,350,14],[321,-49,58,317,13],[513,-56,111,281,15]].map(
        ([x,y,w,h,angle], i) => glow('FilteredSun' + i,x,y,w,h,-angle,'#B6C799',0.15-i*0.025)),
      ...[[85,376,215,-65],[365,381,452,-59],[684,385,799,-50],[976,373,1096,-45]].map(
        ([x,base,tip,top], i) => line('FarTrunk' + i,[[x,base],[tip,top]],'#415C4E',7+i,0.38)),
      ...stamps('DistantBrush', [[-227,222,568,206,-12],[75,259,467,195,7],[367,293,316,155,-21],
        [625,295,327,152,17],[875,248,520,201,-17],[1154,234,458,200,13]]
        .map((row,i) => [...row,i%2 ? '#284431' : '#304C38',i%2 ? 'wheat' : 'leafSprig'])),
    ]],
    ['Ruins', [
      // Keep the broken stones below the mist window. Branches and moss interrupt their straight edges.
      poly('MossStone', [[124,421],[174,287],[209,237],[268,244],[258,413]], '#344633'),
      poly('ShelteredFace', [[214,250],[268,244],[258,413],[213,395]], '#263C2E'),
      poly('FallenGate', [[826,425],[839,336],[871,286],[923,271],[943,418]], '#344632'),
      line('StoneLedge', [[841,337],[868,316],[925,311]], '#677954',5,0.65),
      ...stamps('StoneMoss', [[155,236,119,29,8,'#5A7648','cluster'],[169,265,55,55,-27,'#3E5C3C','leafSprig'],
        [850,278,87,27,13,'#557445','cluster'],[895,292,51,36,-19,'#49663B','leafSprig']]),
      ...stamps('Bramble', understory.map((row,i) => [...row,i%3 === 0 ? '#1B3223' : '#28412B',i%3 === 1 ? 'wheat' : 'leafSprig'])),
      poly('WestOak', [[-120,437],[-21,341],[42,227],[67,139],[51,28],[80,-24],
        [112,-18],[87,65],[109,145],[81,242],[43,340],[55,415]], '#243929'),
      line('WestCrownFork', [[78,180],[124,134],[184,99],[218,46]], '#293D2A',13),
      line('WestTwig', [[126,133],[167,130],[203,107]], '#364C31',5),
      line('WestBark', [[-8,346],[56,227],[79,150]], '#56623A',5,0.64),
      poly('EastOak', [[964,430],[1015,354],[1085,303],[1146,201],[1202,104],[1220,0],[1257,-10],
        [1237,125],[1192,212],[1130,325],[1064,382],[1033,429]], '#233729'),
      line('EastFork', [[1148,211],[1086,155],[1014,124],[969,82]], '#293C2C',16),
      line('EastTwig', [[1079,152],[1072,102],[1049,67]], '#354D33',7),
      line('EastBark', [[1066,359],[1110,310],[1169,207]], '#55603B',6,0.62),
      ...stamps('Crown', crowns.map((row,i) => [...row,i%2 ? '#2C432A' : '#1F3527',i%3 === 1 ? 'wheat' : 'leafSprig'])),
      ...stamps('BranchLeaf', [[40,67,127,63,140,'#3D5533','wheat'],[157,58,111,60,138,'#455A36','wheat'],
        [195,55,85,43,176,'#405634','leafSprig'],[958,66,90,51,153,'#415A39','wheat'],
        [1044,95,90,48,203,'#2E482E','leafSprig'],[1173,100,96,62,177,'#2B452E','leafSprig']]),
    ]],
    ['Clearing', [
      rect('DampEarth', left, 421, paintWidth, 318, '#354923'),
      light('SoftBank', [-116,386,1450,157], '#87904D', 0.33),
      ...stamps('BankMoss', [[-71,399,226,42,-3,'#4A6535','cluster'],[135,408,141,29,1,'#526837','wheat'],
        [301,411,128,27,4,'#465F33','cluster'],[529,413,151,22,-3,'#405A31','wheat'],
        [777,410,161,23,4,'#4C6536','cluster'],[1108,396,225,40,-4,'#40592E','wheat']]),
      glow('WestPuddle',28,482,313,17,3,'#91AF94',0.46),
      glow('OpenPuddle',414,539,333,22,-2,'#9AAE83',0.45),
      glow('EastPuddle',872,506,267,15,1,'#9CB693',0.45),
      ...stamps('WetStones', [[46,486,184,14,2,'#62754C','cluster'],[339,561,141,17,-3,'#51683F','stone'],
        [483,533,236,13,-2,'#70805B','cluster'],[784,591,125,21,3,'#596E45','stone'],
        [924,503,181,12,1,'#74835C','cluster'],[1141,467,121,17,-3,'#526A40','stone']]),
      fade('NearShade', [left,567,paintWidth,169], '#1D2F1E','bottom'),
    ]],
  ];
}

function jadeAqueductGallery() {
  const ribs = [-120, 102, 411, 764, 1195, 1451];
  const windows = [[226, 311], [292, 292], [531, 282], [592, 259], [659, 265],
    [861, 310], [918, 282], [980, 313], [1091, 299], [1332, 284]];
  return [
    ['Depth', [
      rect('OpaqueSky', left, 0, paintWidth, sceneHeight, '#24353E'),
      rect('DistantMist', left, 106, paintWidth, 325, '#405660'),
      light('MistBasin', [319, 88, 750, 430], '#71877D', 0.25),
      poly('UpperRidge', [[left, 326], [-88, 248], [134, 281], [316, 207], [465, 273], [647, 224], [821, 248], [1062, 224], [1315, 296], [right, 257], [right, 425], [left, 425]], '#405B64'),
      poly('LowerRidge', [[left, 385], [-115, 346], [276, 338], [476, 375], [691, 317], [897, 374], [1190, 344], [1408, 381], [right, 347], [right, 426], [left, 426]], '#385057'),
      ...windows.flatMap(([x, y], index) => {
        const low = index % 2 === 0;
        return [
          rect('FarCivicHall' + index, x - 17, y, 33, 423 - y, low ? '#43545A' : '#4C5C5D'),
          line('FarHallEave' + index, [[x - 23, y + 1], [x, y - 8], [x + 24, y + 1]], '#526868', 4),
          rect('FarLamp' + index, x - 2, y + 14, 5, 11, '#AC9067', 0.67),
        ];
      }),
    ]],
    ['Gallery', [
      rect('Vault', left, 0, paintWidth, 110, '#29333B'),
      poly('LowSweptEave', [[left, 74], [-185, 98], [198, 81], [465, 86], [639, 100], [842, 87], [1133, 82], [1432, 96], [right, 73], [right, 110], [1428, 132], [1133, 115], [848, 121], [638, 135], [455, 121], [196, 114], [-181, 133], [left, 112]], '#39464A'),
      rect('DistantStoneRail', left, 392, paintWidth, 29, '#36454C'),
      rect('DistantStoneCap', left, 388, paintWidth, 6, '#61716F', 0.7),
      ...ribs.flatMap((x, index) => [
        poly('JadeRib' + index, [[x - 18, 89], [x + 32, 105], [x + 21, 416], [x - 22, 426]], '#3E4144'),
        rect('CopperInlay' + index, x - 9, 114, 5, 295, '#82765E', 0.45),
        rect('RibCapital' + index, x - 31, 107, 71, 12, '#585247'),
        rect('RibStoneShoe' + index, x - 30, 415, 64, 11, '#5A5248'),
      ]),
      poly('WaterGateRoof', [[578, 354], [606, 342], [650, 339], [677, 345], [705, 355], [679, 357], [627, 352]], '#4D5759'),
      line('GateRidge', [[581, 353], [622, 342], [650, 339], [705, 354]], '#7D7D69', 2, 0.6),
      rect('CentralWaterGate', 601, 353, 79, 39, '#303E45'),
      rect('CopperGateBar', 604, 381, 72, 4, '#766C58', 0.5),
      ...[130, 241, 353, 469, 812, 964, 1063, 1141].map((x, index) => line('RailMasonry' + index, [[x, 396], [x - 5, 408], [x + 3, 416]], '#546164', 2, 0.65)),
      fade('UnderVault', [left, 0, paintWidth, 148], '#202932', 'top'),
    ]],
    ['Paving', galleryFloor()],
  ];
}

function beyondCelestialRuins() {
  const steps = [[234, 386, 78], [278, 354, 72], [326, 322, 68], [374, 290, 62], [420, 260, 56]];
  return [
    ['Depth', [
      rect('BeyondAbyssSky', left, 0, paintWidth, sceneHeight, '#1E1C2E'),
      rect('BeyondHorizonBand', left, 92, paintWidth, 354, '#2A2640'),
      light('CelestialDomeGlow', [386, 54, 520, 396], '#736D9E', 0.24),
      poly('RingArcUpperWest', [[432, 146], [516, 102], [534, 118], [452, 160]], '#3A3554'),
      line('RingArcUpperWestEdge', [[434, 147], [516, 103]], '#8D84B0', 2, 0.28),
      poly('RingArcUpperEast', [[744, 98], [842, 134], [826, 150], [732, 115]], '#383352'),
      line('RingArcUpperEastEdge', [[744, 99], [840, 135]], '#8D84B0', 2, 0.26),
      poly('RingArcLowerWest', [[346, 224], [386, 174], [404, 188], [366, 238]], '#342F4D'),
      poly('RingArcLowerEast', [[878, 172], [924, 218], [906, 234], [862, 186]], '#332E4B'),
      poly('FarWestFloatingCliff', [[146, 228], [244, 194], [344, 218], [312, 286], [176, 304]], '#2E2A45'),
      poly('FarCenterAbyssSpire', [[506, 404], [546, 198], [588, 176], [622, 226], [610, 412]], '#322D4B'),
      poly('FarEastFloatingCliff', [[776, 224], [886, 196], [998, 226], [964, 316], [802, 326]], '#2F2B46'),
      poly('FarEastCliffShade', [[802, 326], [964, 316], [938, 356], [826, 360]], '#242038'),
      poly('FarAbyssHorizonRidge', [[248, 438], [342, 376], [472, 394], [648, 362], [818, 392], [1068, 438]], '#342F4C'),
      poly('TiltedMonolithWest', [[374, 352], [408, 146], [446, 154], [416, 360]], '#3B3556'),
      line('TiltedMonolithWestEdge', [[410, 150], [380, 346]], '#847BA8', 2, 0.3),
      poly('TiltedMonolithEast', [[716, 148], [752, 138], [786, 344], [748, 352]], '#393353'),
      line('TiltedMonolithEastEdge', [[749, 142], [780, 340]], '#847BA8', 2, 0.28),
      poly('FloatingShardWest', [[296, 144], [326, 128], [342, 158], [312, 174]], '#3F395C'),
      poly('FloatingShardEast', [[844, 108], [872, 92], [890, 118], [860, 136]], '#3D3759'),
    ]],
    ['Ruins', [
      poly('WestAbyssFlank', [[left, 0], [92, 0], [64, 198], [86, 440], [left, 440]], '#2F2940'),
      poly('WestBrokenPillar', [[78, 438], [84, 88], [136, 68], [188, 106], [184, 438]], '#423B54'),
      poly('WestPillarLitFace', [[144, 436], [148, 86], [186, 108], [182, 436]], '#554C6B'),
      line('WestPillarInlay', [[156, 124], [154, 404]], '#9B8FB8', 2, 0.42),
      line('WestPillarGoldTrim', [[132, 168], [130, 376]], '#BBA47A', 2, 0.36),
      rect('WestPillarPlinth', 62, 418, 144, 21, '#39324A'),
      poly('WestFracturedArch', [[172, 134], [342, 106], [428, 124], [398, 164], [176, 178]], '#4B4362'),
      poly('WestArchUnderside', [[176, 178], [398, 164], [386, 180], [178, 192]], '#302A42'),
      line('WestArchInlay', [[186, 150], [336, 126], [402, 140]], '#BBA47A', 2, 0.38),
      poly('EastAbyssFlank', [[1204, 0], [right, 0], [right, 440], [1192, 440], [1224, 216]], '#2E283E'),
      poly('EastOuterPillar', [[1114, 438], [1118, 62], [1174, 38], [1222, 76], [1218, 438]], '#423B54'),
      poly('EastOuterLitFace', [[1116, 436], [1120, 66], [1156, 52], [1152, 436]], '#554C6B'),
      line('EastOuterInlay', [[1144, 96], [1142, 404]], '#9B8FB8', 2, 0.4),
      poly('EastInnerStump', [[998, 438], [1004, 266], [1046, 248], [1078, 274], [1074, 438]], '#48405D'),
      poly('EastInnerStumpCap', [[1004, 266], [1046, 248], [1078, 274], [1040, 286]], '#5C5374'),
      poly('EastHangingArchShard', [[902, 126], [1074, 108], [1096, 146], [924, 160]], '#4D4564'),
      line('EastArchGoldLine', [[924, 140], [1068, 126]], '#BBA47A', 2, 0.36),
      rect('EastPillarPlinth', 984, 418, 250, 21, '#383249'),
      ...steps.flatMap(([x, y, w], index) => [
        rect('FloatingStep' + index, x, y, w, 12, '#4E4665'),
        rect('FloatingStepShade' + index, x + 4, y + 12, w - 8, 6, '#2D283E'),
        ...(index < 3 ? [line('FloatingStepTrim' + index, [[x + 4, y + 2], [x + w - 4, y + 2]], '#9B8FB8', 2, 0.34)] : []),
      ]),
      rect('CenterAltarDais', 516, 415, 248, 24, '#3E3751'),
      rect('CenterAltarStep', 556, 401, 168, 15, '#4D4563'),
      poly('LeftRuneStele', [[478, 418], [486, 294], [510, 274], [534, 298], [528, 418]], '#453E59'),
      poly('RightRuneStele', [[746, 418], [752, 280], [778, 260], [804, 286], [798, 418]], '#433C56'),
      line('LeftSteleRune', [[498, 322], [510, 306], [520, 324], [508, 352]], '#9B8FB8', 2, 0.44),
      line('RightSteleRune', [[764, 312], [776, 294], [788, 314], [776, 342]], '#BBA47A', 2, 0.42),
      light('AltarCelestialGlow', [544, 274, 192, 168], '#9B8FB8', 0.22),
      poly('AltarKeystone', [[620, 384], [614, 312], [640, 282], [666, 312], [660, 384]], '#554C6B'),
      poly('AltarKeystoneFace', [[638, 380], [634, 314], [648, 298], [656, 378]], '#685E80'),
      line('AltarSigilOuter', [[626, 336], [640, 316], [654, 336], [640, 358], [626, 336]], '#BBA47A', 2, 0.56),
      line('AltarSigilCore', [[634, 336], [640, 326], [646, 336]], '#9B8FB8', 2, 0.54),
      rect('AltarRim', 574, 396, 132, 6, '#6B6282'),
      rect('AltarGoldBand', 588, 407, 104, 3, '#BBA47A', 0.48),
      fade('AbyssCanopy', [left, 0, paintWidth, 148], '#171526', 'top'),
    ]],
    ['Paving', floor(437, ['#474157', '#524B63', '#2B2738', '#6B6380', '#5C5470', '#3E394D'])],
  ];
}

function collectorCourtyard(theme) {
  const shapes = [
    rect('Storm', left, 0, paintWidth, 720, '#36384C'),
    light('DistantStorm', [652,-23,775,281], '#8F88A7', 0.50),
    poly('BrokenCurtain', [[left,0],[832,0],[842,76],[915,85],[926,123],[1007,129],
      [1018,151],[1109,145],[1122,166],[1202,160],[1216,175],[right,136],[right,458],[left,458]], '#4C5961'),
    light('WallMist', [99,17,1024,358], '#A4ABB0', 0.29),
    ...[[860,80,54],[907,120,95],[997,148,108],[1092,161,82],[1199,172,74]].map(([x,y,w],i) =>
      rect('Fracture'+i,x,y,w,5,'#89908C',0.62)),
    poly('ArchPillar', [[71,0],[181,0],[178,60],[162,108],[165,410],[93,415],[92,121]], '#3A4143'),
    poly('ArchSweep', [[left,0],[457,0],[327,66],[191,120],[152,167],[141,83],[70,123],[left,53]], '#30373C'),
    rect('PillarBand',81,250,98,17,'#4B514C'),
    line('RearWallCourse', [[left,287],[248,287],[536,283],[812,286],[1098,280],[right,277]], '#4F5B60', 3, 0.62),
    ...[-205,11,1156,1371].flatMap((x,k) => [
      ...[0,1,2,3,4,5].map((j) => {
        const px=x+j*17, skew=(j-2)*4;
        return line('Palisade'+k+'Post'+j,[[px+skew,285+(j%3)*9],[px+4,440]], '#34363B', 6);
      }),
      ...[346,395].map(y => line('Palisade'+k+'Rail'+y,[[x-10,y+5],[x+108,y]], '#50443F', 5)),
    ]),
    ...[217,1116].flatMap((x,i) => [
      rect('SconceFoot'+i,x-5,267,10,50,'#32393B'),
      line('SconceBowl'+i,[[x-16,229],[x-8,262],[x+8,262],[x+15,229]],'#363A3A',6),
      rect('SconceCap'+i,x-16,228,32,5,'#5C5A51'),
    ]),
    rect('StandardRod',515,111,269,8,'#404649'),
    rect('BannerBody',552,116,194,201,'#603B48'),
    poly('WestFork',[[552,303],[658,303],[559,403]],'#5A3441'),
    poly('EastFork',[[639,303],[746,303],[742,387]],'#482D39'),
    rect('BannerFold',552,116,10,199,'#50323E'),
    rect('BannerHem',733,118,11,203,'#4A313D'),
    ...[193,230].flatMap((y,i) => [
      line('ChevronWest'+i,[[589,y+44],[650,y]],'#A59A72',12),
      line('ChevronEast'+i,[[650,y],[715,y+44]],'#928666',12),
    ]),
    rect('BattlementBase',left,413,paintWidth,25,'#4B565B'),
    rect('FoundationLip',left,414,paintWidth,4,'#74807B'),
    rect('CourtPaving',left,438,paintWidth,300,'#505963'),
    ...[487,543,615,685].map((y,i) => line('SlabCourse'+i,[[left,y+4],[641,y-3],[right,y+3]],'#34434B',3,0.79)),
    ...[[46,484,116,545],[197,543,300,619],[451,487,481,541],[705,550,715,616],
      [1051,485,993,543],[1121,616,1038,684],[1284,544,1170,614]].map(([x,y,x2,y2],i) =>
      line('SlabSeam'+i,[[x,y],[x2,y2]],'#39444C',3)),
    ...[[-105,468,294],[170,538,187],[443,481,98],[218,633,252],[785,586,120],[994,537,140],[1184,473,171]]
      .map(([x,y,w],i) => light('PavingMoss'+i,[x,y,w,18+i%3*7],'#879458',0.34)),
    fade('CourtShade',[left,565,paintWidth,182],'#272D39','bottom'),
  ];
  return paintRows(compactFaces(shapes.flatMap(shape => nativeShape(shape, theme, {earSelection:'balanced'}))));
}

function collectorThrone(theme) {
  const shapes = [
    poly('CollectorThroneFooting', [[913, 483], [944, 460], [1068, 459], [1119, 485]], '#303A37'),
    poly('CollectorThronePillar', [[945, 287], [1053, 287], [1063, 470], [940, 473]], '#495044'),
    poly('CollectorThroneWestRoot', [[955, 330], [951, 460], [916, 483]], '#5C624F'),
    poly('CollectorThroneEastRoot', [[1044, 316], [1065, 471], [1113, 484]], '#3A4240'),
    poly('CollectorThroneSeat', [[928, 283], [947, 270], [1051, 270], [1071, 283]], '#79725B'),
    rect('CollectorThroneSeatLip', 928, 283, 143, 11, '#505847'),
    line('CollectorThroneInlay', [[939, 287], [1061, 287]], '#9F8559', 2, 0.85),
  ];
  return shapes.flatMap(shape => nativeShape(shape, theme, { earSelection: 'balanced' }));
}

const group = (name, children) => ({ name, kind: 'container', position: [0, 0], size: [paintWidth, sceneHeight], children });
const childrenOf = node => node.controls ?? node.children ?? [];
const imagesOf = node => (node.kind === 'image' ? [node] : childrenOf(node).flatMap(imagesOf));
const isBasicShape = image => image.image >= 100001 && image.image <= 100006;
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

function collectorPaintSlots(gallery, theme) {
  const throne = collectorThrone(theme);
  let next = 0;
  const slots = gallery.map(image => {
    if (next === throne.length || !image || !/^(WestBreak|EastBreak|WestNearDebris|EastNearDebris)/.test(image.name)) return image;
    const piece = throne[next++];
    if (isBasicShape(piece) !== isBasicShape(image)) throw Error('Collector throne renderer family differs');
    return piece;
  });
  if (next !== throne.length) throw Error('Collector throne exceeds the gallery decoration slots');
  return slots;
}

// Each page owns its active scene; the retired shared pool would allocate blank
// slots and couple changes in one chapter to the geometry of another.
export function chapterBattleScenes(theme) {
  const first = imagesOf(candidateBattleScene(1, theme));
  const gallery = imagesOf(candidateBattleScene(2, theme));
  const rows = [first, gallery, collectorPaintSlots(gallery, theme)].map(compactFaces).map(paintRows);
  const slotCount = Math.max(...rows.map(act => act.length));
  if (slotCount + Math.ceil(slotCount / batchSize) + 1 > backgroundCapacity) {
    throw Error('Chapter scene exceeds existing background control budget');
  }
  return { rows, slotCount, batchSize, collector: collectorCourtyard(theme) };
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

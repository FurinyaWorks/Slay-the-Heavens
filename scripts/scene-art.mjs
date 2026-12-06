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
  const seam = '#243B3C';
  const rearCourse = [[left, 460], [210, 451], [632, 449], [1060, 452], [right, 459]];
  const standingCourse = [[left, 514], [305, 495], [596, 484], [1139, 493], [right, 513]];
  const midCourse = [[left, 567], [274, 547], [618, 531], [1027, 547], [right, 578]];
  const frontCourse = [[left, 645], [223, 621], [658, 598], [1108, 618], [right, 647]];
  const runningJoints = [
    [[154, 426], [210, 451]], [[675, 426], [632, 449]], [[1060, 452], [1139, 493]],
    [[484, 450], [419, 491]], [[305, 495], [274, 547]],
  ];
  return [
    rect('ContinuousStone', left, rear, paintWidth, sceneHeight - rear + 12, '#57615B'),
    rect('RaisedRearEdge', left, rear, paintWidth, 8, '#4D5550'),
    poly('WestLargePaving', [[210, 451], [484, 450], [419, 491], [305, 495]], '#485752'),
    poly('EastLargePaving', [rearCourse[2], rearCourse[3], standingCourse[3], standingCourse[2]], '#6B7264'),
    ...runningJoints.map((points, index) => line('Depth' + index, points, seam, 3, 0.68)),
    ...[rearCourse, standingCourse, midCourse, frontCourse].map((points, index) => line('PavingJoint' + index, points, seam, 3, 0.68)),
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
  const stamp = (name, box, image, colour, opacity = 1) => ({name, type:'stamp', box, image, colour, opacity, rotation:0});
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
      rect('DistantPier'+i, x, y-5, 12, 86+i*2, '#527777'),
      arch('DistantSpan'+i,x+6,y,118,46,10,'#638582',5),
    ];
  }).flat();
  const pier = (name,x) => [
    rect(name+'Base',x-24,397,92,26,'#465657'),
    rect(name+'Heel',x-17,389,78,10,'#777F6C'),
    rect(name+'Body',x,148,48,241,'#495957'),
    rect(name+'Flute',x+9,148,6,241,'#68756A'),
    rect(name+'Edge',x+44,144,15,247,'#354748'),
    rect(name+'Capital',x-13,134,83,16,'#68736B'),
    rect(name+'Cornice',x-21,125,99,9,'#96927A'),
    line(name+'Bracket',[[x+11,126],[x-6,103]],'#596A65',14),
    line(name+'Arm',[[x+33,126],[x+56,100]],'#66756C',14),
  ];
  const beacon = (name,x,y) => [
    stamp(name+'Glow',[x-47,y-45,94,97],106057,'#D9A85A',0.57),
    rect(name+'Cord',x-1,y-44,2,43,'#393D36'),
    rect(name+'Cap',x-11,y-4,22,4,'#564B39'),
    rect(name+'Glass',x-7,y,14,24,'#DDA866'),
    rect(name+'Light',x-3,y+1,5,20,'#FBE2A2'),
    rect(name+'Foot',x-9,y+23,18,4,'#584C3D'),
  ];
  return [
    ['Depth', [
      rect('OpenSky',left,0,paintWidth,sceneHeight,'#36595D'),
      light('MorningLight',[280,-232,1100,678],'#F2C996',0.82),
      light('WaterHaze',[30,200,1390,258],'#8CB5A7',0.67),
      stamp('RisingSun',[621,118,56,56],100002,'#E9D5A4',0.70),
      poly('WestRidge',[[left,381],[82,274],[201,302],[373,220],[549,315],[674,292],[858,386]],'#778C83'),
      poly('EastRidge',[[484,388],[676,298],[828,326],[970,245],[1124,274],[1374,222],[right,332],[right,418]],'#718B84'),
      stamp('Canal',[left,346,paintWidth,67],100001,'#416F70'),
      stamp('WaterReflection',[380,345,536,51],106057,'#E0CB8D',0.86),
      ...[[501,352,113],[636,351,79],[578,361,129],[478,369,62],[647,374,93],
          [573,381,159],[704,387,88],[822,364,96],[263,373,72]].map(([x,y,w],i) =>
        stamp('CanalRipple'+i,[x,y,w,3+i%2],106091,i%3 ? '#B8D3BE' : '#ECD69B',0.69)),
      ...farArches,
      line('AqueductCourse',[[142,272],[1004,243]],'#617D76',13),
      line('AqueductTop',[[137,265],[1005,236]],'#9AA994',3),
      rect('PumpHouse',936,178,48,62,'#647E75'),
      rect('PumpHouseSunFace',936,178,10,62,'#958C70'),
      poly('PumpRoof',[[921,180],[949,162],[977,161],[999,180]],'#52706B'),
      line('Vent',[[953,197],[953,212]],'#A6AC89',3),
    ]],
    ['Gallery', [
      rect('LeftAbutment',left,0,500,414,'#2C4141'),
      rect('RightAbutment',1199,0,481,414,'#304442'),
      rect('VaultShadow',left,0,paintWidth,45,'#304443'),
      // Long barrel vault frames the open river view; side spans continue beyond the two piers.
      arch('MainArch',118,140,1028,208,38,'#3A504D',10),
      arch('MouldedEdge',118,149,1028,205,6,'#8C8D74',10),
      line('WestArch',[[0,19],[88,75],[121,153]],'#465A53',24),
      line('EastArch',[[1144,154],[1177,76],[1280,17]],'#4A5B52',23),
      ...pier('WestPier',100), ...pier('EastPier',1120),
      ...beacon('WestLantern',155,209), ...beacon('EastLantern',1131,195),
      rect('Parapet',left,398,paintWidth,24,'#435654'),
      rect('ParapetLip',left,394,paintWidth,5,'#8F9680'),
    ]],
    ['Paving', [
      ...galleryFloor(),
      // Thin lit bevels belong to individual stones, and follow the same floor perspective as their dark joints.
      line('PavingBevelWest',[[210,453],[480,452]],'#A09C80',3,0.66),
      line('PavingBevelNear',[[604,487],[1121,496]],'#A7A182',3,0.58),
      line('PavingBevelEast',[[665,600],[1098,619]],'#8C9983',3,0.44),
      {...stamp('RakingLight',[242,441,712,83],106057,'#C8AD72',0.54),rotation:-8},
      light('WarmFlagstones',[222,421,753,154],'#AA9D78',0.38),
      light('CoolStoneShade',[875,485,499,200],'#203E46',0.30),
      line('SillLight',[[120,428],[742,427]],'#9F9A7B',2,0.65),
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
      stamp('PierStone',[67,350,22,72],106048,'#888891',.48),
      light('AbyssBreath',[158,312,941,210],'#B8CFD8',.37),
    ]],
    ['Observatory', [
      poly('WestPylon',[[left,0],[112,0],[151,47],[128,229],[98,424],[left,433]],'#282B43'),
      poly('WestPylonFacet',[[111,0],[151,47],[128,229],[99,414]],'#545369'),
      poly('WestBrokenBeam',[[76,0],[368,0],[299,47],[160,79],[124,112]],'#3F4058'),
      stamp('WestSplitStone',[90,104,31,220],106048,'#8C8290',.48,-5),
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
  // A cold break in the upper-right parapet lights the projecting stone edges.
  // The return walls, flagstones and cast shadows share the gate's vanishing point.
  const shapes = [
    rect('NightSky',left,0,paintWidth,720,'#43465F'),
    light('StormBreak',[762,-68,689,273],'#AC99BD',0.53),
    stamp('FarCloud',[918,-27,423,143],assets.cluster.id,'#707484',0,0.16),
    ...[[left,797,23],[797,912,63],[912,1027,97],[1027,1138,122],[1138,right,148]]
      .map(([x,end,y],i) => rect('Parapet'+i,x,y,end-x,456-y,'#64716F')),
    fade('WallDamp',[left,106,paintWidth,319],'#263B41','bottom'),
    ...[[803,65,98],[924,98,91],[1035,122,84]].map(([x,y,w],i) => rect('CutLip'+i,x,y,w,3,'#A3A69A',0.78)),
    // An off-centre passage opens onto the furnace court. Its second arcade,
    // warm inlet and ascending treads are all behind the front arch.
    poly('FurnaceVault',[[150,416],[150,235],[192,174],[284,114],[361,145],[438,218],[438,416]],'#25383E'),
    line('VaultIntrados',[[151,235],[192,174],[284,114],[361,145],[437,216]],'#87928B',5,0.71),
    poly('InnerReturn',[[154,237],[192,180],[284,118],[242,181],[203,247],[203,414],[154,414]],'#37484A'),
    rect('FurnaceBackWall',202,257,226,126,'#525451'),
    fade('FurnaceWallShade',[202,260,226,118],'#303C41','bottom'),
    poly('InnerArcade',[[204,270],[204,246],[252,194],[297,178],[356,206],[405,255],[392,263],[346,220],[297,195],[259,207]],'#5D6961'),
    rect('InnerPier',388,258,17,123,'#394649'),
    rect('WestFurnaceOpening',227,278,42,76,'#2A3339'),
    light('BrazierWallGlow',[198,240,160,133],'#EC965E',0.73),
    rect('IronBowlStand',253,327,5,29,'#292E30'),
    poly('CopperBowl',[[241,321],[270,321],[263,331],[250,332]],'#805E46'),
    stamp('FurnaceFlame',[247,291,18,33],assets.pointFlash.id,'#FFD991',0,0.94),
    ...[[216,354,167],[200,367,197],[183,386,233]].map(([x,y,w],i) =>
      rect('FurnaceStep'+i,x,y,w,6+i,'#828074')),
    // The far-right vaulted bay contains a prison grille, shaded by the return wall.
    poly('PrisonVault',[[864,413],[864,227],[907,161],[958,138],[1020,173],[1055,234],[1055,413]],'#31434A'),
    line('PrisonRib',[[864,226],[907,161],[958,138],[1020,173]],'#85918B',6,0.72),
    light('PrisonFog',[884,206,160,181],'#6B8789',0.42),
    ...[[904,230,122],[937,200,151],[971,201,151],[1003,220,132]].map(([x,y,h],i) =>
      rect('Grille'+i,x,y,5,h,'#26373C',0.85)),
    line('GrilleBrace',[[895,258],[1013,258]],'#334345',6),
    // Faded mortar and irregular mineral stains carry detail at the edge of the stage.
    ...[[451,172,92,27],[474,260,67,22],[774,206,76,32],[1069,308,96,24]].map((box,i) =>
      stamp('MineralStain'+i,box,106041,'#A8B2A1',i%2 ? 6 : -9,0.12)),
    ...[[464,233],[1064,260]].map(([x,y],i) =>
      line('MortarJoint'+i,[[x,y-16],[x,y],[x+59,y]],'#34474A',2,0.60)),
    poly('WestPier',[[left,0],[150,0],[123,113],[123,414],[left,466]],'#2A393D'),
    poly('WestPierLitFace',[[103,118],[126,89],[123,414],[103,423]],'#59645D'),
    poly('BrokenArchSoffit',[[left,0],[427,0],[246,56],[115,138],[left,102]],'#242D32'),
    line('MasonryImpost',[[53,205],[102,207],[126,197]],'#78847A',7,0.76),
    poly('EastButtress',[[1171,219],[right,68],[right,469],[1171,423]],'#425050'),
    line('ButtressCap',[[1171,219],[right,68]],'#859087',9),
    rect('HangingRod',511,102,274,7,'#30383C'),
    poly('ForkedBanner',[[548,110],[746,110],[744,376],[651,300],[552,389]],'#753B4C'),
    poly('BannerTurn',[[548,110],[576,110],[570,346],[552,389]],'#522F3E'),
    fade('ClothWeathering',[557,109,177,122],'#925160','top'),
    ...[182,219].map((y,i) => line('GiltChevron'+i,[[590,y+46],[651,y],[715,y+45]],'#B6A37B',11,0.88)),
    rect('RearDais',left,408,paintWidth,30,'#344345'),
    rect('LitNosing',left,409,paintWidth,4,'#818C81'),
    rect('SlateCourt',left,438,paintWidth,302,'#516267'),
    fade('WetBasalt',[left,434,paintWidth,216],'#34424D','bottom'),
    ...[[466,477],[514,536],[596,634]].map(([a,b],i) =>
      line('SlabCourse'+i,[[left,b],[640,a],[right,b]],'#334249',2+i*.6,0.9)),
    ...[[135,467,50,520],[405,520,330,599],[931,523,1010,605],[1100,472,1187,528]].map(([x,y,u,v],i) =>
      line('SlabEnd'+i,[[x,y],[u,v]],'#34434A',2.5,0.85)),
    poly('ArchShadow',[[left,438],[110,430],[389,482],[left,463]],'#37464A'),
    poly('BastionShadow',[[1170,427],[right,462],[1040,449]],'#35454B'),
    light('FurnaceReflection',[99,436,262,70],'#CF9765',0.62),
    ...[[157,451,146],[184,462,85],[176,478,54]].map(([x,y,w],i) =>
      stamp('WetGold'+i,[x,y,w,2+i],106091,'#DBA774',0,0.65-i*.10)),
    stamp('BrokenMasonry',[52,385,69,51],assets.stone.id,'#737A70'),
    fade('ForegroundShade',[left,568,paintWidth,179],'#29363D','bottom'),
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

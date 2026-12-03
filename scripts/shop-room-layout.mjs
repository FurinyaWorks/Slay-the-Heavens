import { nativeControls } from './native-ui-theme.mjs';
import { shopMerchantTarget } from './cinematic-ui-layout.mjs';
import { polygon } from './v25-node-layout.mjs';

const group = (name, children, position = [0, 0], size = [1280, 720]) =>
  ({ name, kind: 'container', size, position, children });
const art = (name, x, y, w, h, image, colour, extra) =>
  ({ name, kind: 'image', position: [x, y], size: [w, h], image, colour, ...extra });
const rect = (name, x, y, w, h, colour, extra) => art(name, x, y, w, h, 100001, colour, extra);
const oval = (name, x, y, w, h, colour, extra) => art(name, x, y, w, h, 100002, colour, extra);
const slope = (name, points, colour) => polygon(name, points.map(([x, y]) => [x + 640, 360 - y]), colour);

function line(name, x1, y1, x2, y2, width, colour) {
  const dx = x2 - x1, dy = y2 - y1;
  return rect(name, (x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(dx, dy), width, colour,
    { rotation: Math.atan2(dy, dx) * 180 / Math.PI });
}

function stoneFloor(image) {
  const courses = [-83, -109, -147, -197, -264, -357];
  return group('stoneFloor', [
    rect('slate', 0, -221, 1280, 278, '#394747'),
    art('depth', 0, -222, 1280, 276, 106095, '#151E20', { opacity: .55 }),
    rect('terraceEdge', 0, -77, 1280, 12, '#81745F'),
    ...courses.slice(0, -1).flatMap((y, row) => [
      rect(`course${row}`, 0, y, 1280, 1 + row * .5, '#263236'),
      ...[-.76, -.26, .27, .69].map((offset, col) => {
        const x = offset * 625 + (row % 2) * 42;
        return line(`joint${row}_${col}`, x, y, x + offset * (10 + row * 16), courses[row + 1], 1 + row * .35, '#2A3539');
      }),
    ]),
    art('stallLight', 200, -193, 665, 257, image.glowWide, '#D8A155', { opacity: .26 }),
  ]);
}

function column(x, i) {
  return group(`column${i}`, [
    rect('stone', 0, 121, 65, 375, '#3A3936'),
    rect('litFace', -13, 121, 34, 375, i % 2 ? '#665347' : '#54473E'),
    rect('bevel', -30, 121, 5, 375, '#907255', { opacity: .62 }),
    rect('capital', 0, 288, 84, 24, '#594A42'),
    rect('plinth', 0, -64, 90, 16, '#4E4942'),
    rect('foot', 0, -74, 100, 6, '#302B2A'),
  ], [x, 0]);
}

function lantern(image, x, y, name) {
  return group(name, [
    art('halo', 0, 0, 185, 210, image.glow, '#F6A958', { opacity: .58 }),
    rect('hanger', 0, 37, 2, 44, '#B88751'),
    oval('shade', 0, 0, 42, 32, '#A94D36'),
    oval('paper', 0, 0, 30, 29, '#F2AF5A'),
    rect('rib', 0, 0, 3, 29, '#FCD793'),
    rect('tassel', 0, -19, 3, 13, '#BF6643'),
  ], [x, y]);
}

function seatedVendor(x, y, image) {
  const vendorSize = [188, 196];
  const travelPack = group('travelPack', [
    oval('packShadow', 50, -34, 52, 20, '#162925', { opacity: .65 }),
    oval('packBody', 48, -16, 46, 54, '#5A3A29', { rotation: 11 }),
    art('packDepth', 51, -20, 44, 48, 106095, '#2A1813', { rotation: 11, opacity: .48 }),
    oval('packRoll', 44, 10, 40, 15, '#9E7B4C', { rotation: -14 }),
    line('packRollCord', 36, 15, 42, 4, 2, '#5E3D26'),
    line('packStrap', 34, -2, 60, -28, 4, '#362118'),
    rect('packBuckle', 47, -15, 7, 7, '#D8B46A', { rotation: -45 }),
    rect('packCharm', 65, -26, 4, 15, '#B74B38', { rotation: 8 }),
  ], [0, 0], vendorSize);

  const sideLantern = group('sideLantern', [
    line('poleShaft', -46, -44, -62, 18, 3, '#5E402B'),
    line('poleHook', -62, 18, -56, 13, 3, '#7C583B'),
    art('lanternHalo', -58, -8, 106, 106, image.glow, '#F7B554', { opacity: .52 }),
    rect('lanternCord', -58, 9, 2, 10, '#A87A45'),
    oval('lanternCap', -58, 4, 19, 6, '#4B3328'),
    oval('lanternBody', -58, -9, 23, 27, '#EA9B42'),
    oval('lanternCore', -58, -8, 12, 17, '#FFE9A8', { opacity: .92 }),
    rect('lanternRib', -58, -9, 2, 24, '#8A4829'),
    oval('lanternBase', -58, -22, 17, 5, '#4B3328'),
    rect('lanternTassel', -58, -30, 3, 12, '#BE4B37'),
  ], [0, 0], vendorSize);

  const seatAndLegs = group('seatAndLegs', [
    oval('cushionRim', 1, -46, 118, 30, '#B99257'),
    oval('cushionSeat', 1, -44, 108, 25, '#964538'),
    oval('cushionLight', -12, -40, 56, 11, '#B8624D', { opacity: .55 }),
    oval('foldedLeftLeg', -25, -35, 80, 35, '#1F4145', { rotation: -22 }),
    oval('leftKneeLight', -32, -29, 44, 14, '#366867', { rotation: -22, opacity: .65 }),
    oval('foldedRightLeg', 29, -37, 82, 32, '#2A5354', { rotation: 18 }),
    oval('farBoot', 35, -51, 31, 14, '#2A2323', { rotation: 7 }),
    oval('nearBoot', -23, -51, 34, 13, '#44352D', { rotation: -11 }),
    oval('nearBootTrim', -33, -49, 12, 5, '#9E8156', { rotation: -11 }),
  ], [0, 0], vendorSize);

  const robe = group('robe', [
    slope('coatShadow', [[-40, 30], [27, 33], [46, -27], [18, -39], [-46, -27]], '#1D4241'),
    slope('coat', [[-37, 29], [24, 32], [43, -25], [17, -37], [-43, -25]], '#2F6562'),
    slope('coatLight', [[-34, 26], [-5, 28], [-12, -22], [-41, -25]], '#49877A'),
    ...[[ -14, 12 ], [ -16, -2 ], [ -18, -16 ]].map(([dx, dy], i) =>
      art(`coatDamask${i}`, dx, dy, 10, 10, image.diamond, '#A58E5A', { opacity: .42 })),
    oval('farSleeve', 34, 2, 26, 56, '#214D4B', { rotation: 20 }),
    rect('farCuff', 29, -18, 22, 6, '#B89259', { rotation: 20 }),
    oval('nearSleeve', -37, 1, 29, 55, '#3E7D74', { rotation: -28 }),
    rect('nearCuff', -29, -17, 24, 6, '#D3AE6E', { rotation: -28 }),
    slope('underRobe', [[-20, 29], [14, 30], [4, 7], [-9, 12]], '#DECAA0'),
    line('collarOuter', -25, 28, 10, 6, 9, '#D8B16D'),
    line('collarInner', 18, 30, 5, 6, 7, '#643C2E'),
    line('lapelGold', -22, 26, 9, 7, 2, '#F0D594'),
    line('sash', -29, -19, 28, -24, 9, '#9C4838'),
    line('sashGold', -28, -18, 27, -23, 2, '#DFBC73'),
    rect('jadeCord', -2, -27, 3, 12, '#B04133'),
    oval('jadePendant', -2, -35, 13, 13, '#5AA88D'),
    oval('jadeInner', -2, -35, 6, 6, '#A3E4C6'),
    oval('jadeBead', -2, -26, 5, 5, '#E9C878'),
    oval('farHand', 26, -20, 17, 13, '#BD8760', { rotation: 13 }),
    oval('nearHand', -23, -18, 19, 13, '#F1BC88', { rotation: -15 }),
  ], [0, 0], vendorSize);

  const head = group('head', [
    rect('neck', -7, 28, 14, 12, '#BC855E'),
    oval('hairBack', -3, 44, 48, 54, '#2D211D'),
    oval('hairRim', 8, 46, 18, 34, '#5E473C', { rotation: -8, opacity: .62 }),
    oval('faceShadow', -9, 41, 36, 42, '#BF8961'),
    oval('face', -11, 42, 34, 40, '#E3AE82'),
    oval('cheekLight', -19, 39, 14, 16, '#F5CBA0', { opacity: .48 }),
    oval('nose', -26, 40, 9, 8, '#EEBF90'),
    rect('eyeNear', -22, 43, 6, 2, '#3A2520', { rotation: -12 }),
    rect('eyeFar', -12, 44, 5, 2, '#3A2520', { rotation: 8 }),
    rect('browNear', -21, 47, 8, 2, '#4E3129', { rotation: 11 }),
    rect('browFar', -12, 48, 6, 2, '#4E3129', { rotation: -6 }),
    oval('mustache', -17, 33, 18, 6, '#5A4539', { rotation: -5 }),
    oval('beard', -10, 27, 27, 17, '#5F4B3E', { rotation: -6 }),
    oval('beardHighlight', -14, 27, 14, 8, '#937F6C', { rotation: -6, opacity: .68 }),
  ], [0, 0], vendorSize);

  const douli = group('douli', [
    oval('hatCastShadow', -9, 51, 50, 11, '#261A16', { rotation: 6, opacity: .52 }),
    oval('hatBrim', -6, 56, 98, 15, '#5D3C28', { rotation: 6 }),
    art('strawCrown', -5, 72, 84, 39, 100003, '#C79650', { rotation: 6 }),
    slope('strawCrownLit', [[-7, 90], [-42, 57], [-11, 58]], '#E2B66E'),
    slope('strawCrownShade', [[-7, 90], [-11, 58], [34, 62]], '#9A6D39'),
    oval('hatWeaveUpper', -6, 75, 42, 6, '#7E542E', { rotation: 6, opacity: .55 }),
    oval('hatWeaveMid', -6, 67, 66, 7, '#7A512D', { rotation: 6, opacity: .5 }),
    oval('hatWeaveLight', -7, 63, 78, 5, '#EED394', { rotation: 6, opacity: .48 }),
    oval('hatRim', -6, 60, 96, 8, '#EBC57B', { rotation: 6 }),
    oval('hatFinial', -7, 89, 14, 7, '#6D4728', { rotation: 6 }),
  ], [0, 0], vendorSize);

  return group('vendor', [
    oval('contactShadow', 2, -52, 166, 28, '#132623', { opacity: .82 }),
    art('warmGlow', -18, -10, 164, 150, image.glow, '#F3AE52', { opacity: .22 }),
    travelPack,
    sideLantern,
    seatAndLegs,
    robe,
    head,
    douli,
  ], [x, y], vendorSize);
}

export function shopRoom(theme) {
  const { image, icon } = theme;
  const [x, y] = shopMerchantTarget;
  const { text } = nativeControls(theme);
  return { ...group('shopRoom', [
    rect('sky', 0, 122, 1280, 390, '#182D39'),
    art('mist', -97, 117, 1080, 360, image.glowWide, '#496777', { opacity: .6 }),
    ...[[-470, 105, 325, 299], [-260, 134, 294, 333], [22, 91, 342, 250], [343, 136, 325, 343]]
      .map(([sx, sy, sw, sh], i) => art(`karst${i}`, sx, sy, sw, sh, 100003, i % 2 ? '#304755' : '#243C48', { rotation: i % 2 ? 7 : -5 })),
    rect('distantWall', 0, -37, 1280, 70, '#1E3038'),
    ...[-386, 121, 391].map((p, i) => group(`distantPavilion${i}`, [
      rect('house', 0, -28, 66, 74, '#28343B'),
      art('roof', 0, 15, 114, 35, 100003, '#192B33'),
      rect('window', -10, -19, 12, 18, '#C09A65', { opacity: .66 }),
    ], [p, i % 2 ? 13 : 43])),
    stoneFloor(image),
    ...[-563, -331, -60, 530].map(column),
    rect('overheadBeam', 0, 309, 1280, 23, '#312B2B'),
    rect('beamEdge', 0, 297, 1280, 3, '#635044'),
    lantern(image, -474, 168, 'westLantern'), lantern(image, 443, 156, 'eastLantern'),
    oval('rugShadow', 194, -224, 489, 69, '#273835', { opacity: .72 }),
    slope('rugHem', [[20, -158], [357, -156], [433, -242], [-38, -245]], '#AA8D57'),
    slope('jadeRug', [[23, -160], [354, -158], [424, -237], [-30, -240]], '#416C63'),
    ...[33, 68, 340, 374].map((sx, i) => art(`weave${i}`, sx, -226, 17, 6, image.diamond, '#D2AB6F', { opacity: .8 })),
    art('travelCoffer', 52, -185, 79, 62, image.coffer, '#D0AE79'),
    art('rolledParchment', 104, -208, 39, 27, image.scroll, '#E3C891', { rotation: -14 }),
    art('sealedJar', 324, -185, 40, 52, icon.potion.energy_potion, '#E8C887'),
    art('foldedCards', 373, -211, 36, 34, icon.deck.id ?? icon.deck, '#DDD3A8', { rotation: 14 }),
    seatedVendor(x, y, image),
    rect('actionPlate', x, -250, 146, 40, '#243C39'),
    rect('actionRule', x, -230, 146, 2, '#B99E65'),
    text('shopPrompt', [x, -250, 140, 40], '查看商品', 17, '#F6E4B4'),
  ]), visible: false };
}

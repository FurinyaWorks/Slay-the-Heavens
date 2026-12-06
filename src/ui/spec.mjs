import { slashBladeFaces } from '../../scripts/scene-art.mjs';
import cp1Geometry from '../../data/presentation/cp1-frame-geometry.json' with { type: 'json' };

// Single-Pass Declarative UI Layout & Template Spec for Project Reborn.
// Emits an ultra-thin static shell (S <= 12) plus dynamic page, overlay, card,
// monster, VFX, and 2D-art primitive templates validated against Miliastra rules.

const VALID_KINDS = new Set(['container', 'image', 'text', 'cursorArea', 'presetButton', 'animation']);
const HEX6 = /^#[0-9a-fA-F]{6}$/;

function isNativeRectMask(control) {
  return control?.kind === 'image'
    && control.mask === true
    && control.image === 100001
    && control.opacity === 0;
}

export function assertNativeUiCapacity(layout) {
  const checkNode = (control, path) => {
    if (control.opacity !== undefined && control.kind !== 'image') {
      throw new Error(`${path}: opacity requires an image control`);
    }
    if (control.image !== undefined && (!Number.isSafeInteger(control.image) || control.image < 0)) {
      throw new Error(`${path}: image requires a resolved numeric resource ID`);
    }
    for (const [key, value] of [
      ['colour', control.colour],
      ['text.colour', control.text?.colour],
      ['text.background', control.text?.background],
      ['text.outlineColour', control.text?.outlineColour],
    ]) {
      if (value !== undefined && !HEX6.test(value)) {
        throw new Error(`${path}: ${key} requires six RGB digits (#rrggbb); use its separate opacity field`);
      }
    }
    for (const key of ['fontSize', 'minFontSize']) {
      const value = control.text?.[key];
      if (value !== undefined && (!Number.isInteger(value) || value < 14)) {
        throw new Error(`${path}: text.${key} must be an integer at least 14, got ${value}`);
      }
    }
  };
  const visit = (controls, path) => {
    if (controls.length > 60) {
      throw new Error(`${path}: ${controls.length} direct children exceeds the platform limit of 60`);
    }
    for (const control of controls) {
      const childPath = `${path}/${control.name}`;
      checkNode(control, childPath);
      if (control.children?.length && control.kind !== 'container' && control.kind !== 'presetButton' && !isNativeRectMask(control)) {
        throw new Error(`${childPath}: only a container, presetButton or transparent rectangular image mask may hold child controls`);
      }
      visit(control.children ?? [], childPath);
    }
  };
  checkNode(layout, layout.name ?? 'native UI');
  visit(layout.controls ?? layout.children ?? [], layout.name ?? 'native UI');
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function splitHex(colour) {
  if (typeof colour === 'string' && /^#[0-9a-fA-F]{8}$/.test(colour)) {
    return {
      colour: colour.slice(0, 7).toUpperCase(),
      opacity: round2(parseInt(colour.slice(7), 16) / 255),
    };
  }
  return { colour: String(colour ?? '#FFFFFF').toUpperCase() };
}

function iconId(entry, fallback = 100001) {
  if (Number.isSafeInteger(entry) && entry >= 0) return entry;
  if (entry && typeof entry === 'object' && Number.isSafeInteger(entry.id) && entry.id >= 0) {
    return entry.id;
  }
  return fallback;
}

function img(name, x, y, w, h, imageId, colour = '#FFFFFF', extra = {}) {
  const tone = splitHex(colour);
  const node = {
    name,
    kind: 'image',
    position: [round2(x), round2(y)],
    size: [round2(w), round2(h)],
    image: iconId(imageId, 100001),
    colour: tone.colour,
    ...extra,
  };
  if (tone.opacity !== undefined && node.opacity === undefined) {
    node.opacity = tone.opacity;
  }
  return node;
}

function rect(name, x, y, w, h, colour, extra = {}) {
  return img(name, x, y, w, h, 100001, colour, extra);
}

function txt(name, x, y, w, h, content = '', fontSize = 20, colour = '#ECE6DA', extra = {}) {
  const size = Math.max(14, Math.round(fontSize));
  const tone = splitHex(colour);
  const { align = 'centre', valign = 'middle', outline, outlineColour, background, ...rest } = extra;
  // In a native textbox a complete line needs 1.2 em plus the inset (0.25 em + 4).
  // Keep the intended maximum for long descriptions and the 14 px readability floor.
  const minimum = 14;
  const height = Math.max(h, Math.ceil(1.45 * minimum + 4));
  const textSpec = {
    content,
    fontSize: size,
    minFontSize: minimum,
    colour: tone.colour,
    align,
    valign,
    autoSize: true,
  };
  if (background) {
    textSpec.background = splitHex(background).colour;
  }
  if (outline) {
    textSpec.outline = true;
    textSpec.outlineColour = splitHex(outlineColour ?? '#1A1618').colour;
  }
  return {
    name,
    kind: 'text',
    position: [round2(x), round2(y)],
    size: [round2(w), round2(height)],
    text: textSpec,
    ...rest,
  };
}

function hit(name, x, y, w, h, extra = {}) {
  return {
    name,
    kind: 'cursorArea',
    position: [round2(x), round2(y)],
    size: [round2(w), round2(h)],
    ...extra,
  };
}

function box(name, x, y, w, h, children = [], extra = {}) {
  return {
    name,
    kind: 'container',
    position: [round2(x), round2(y)],
    size: [round2(w), round2(h)],
    children,
    ...extra,
  };
}

// Lightweight 5-node button (root + border + plate + label + hit).
function compactButton(name, x, y, w, h, label, {
  bg = '#272A36',
  border = '#8E7448',
  ink = '#F5D79A',
  fontSize = 22,
  visible = true,
} = {}) {
  const node = box(name, x, y, w, h, [
    rect('border', 0, 0, w, h, border),
    rect('plate', 0, 0, w - 4, h - 4, bg),
    txt('label', 0, 0, w - 16, h - 8, label, fontSize, ink),
    hit('hit', 0, 0, w, h),
  ]);
  if (!visible) node.visible = false;
  return node;
}

// Ultra-lean 3-node button (root + styled text label + hit) for lightweight overlays.
function leanButton(name, x, y, w, h, label, {
  bg = '#272A36',
  ink = '#F5D79A',
  fontSize = 18,
  visible = true,
} = {}) {
  const node = box(name, x, y, w, h, [
    txt('label', 0, 0, w, h, label, fontSize, ink, { background: bg }),
    hit('hit', 0, 0, w, h),
  ]);
  if (!visible) node.visible = false;
  return node;
}

function topBarTemplate(prefix, { includeMap = true, includePotions = false } = {}, theme) {
  const c = theme.color;
  const ic = theme.icon;
  const children = [
    rect('bg', 0, 0, 1280, 56, '#13141B', { opacity: 0.92 }),
    rect('rule', 0, -28, 1280, 2, c.goldDim),
    txt('heroName', -535, 0, 170, 32, '旅行者', 20, c.goldBright, { align: 'left' }),
    img('hpIcon', -418, 0, 24, 24, ic.hp ?? 105067, c.hp),
    txt('hpText', -355, 0, 100, 30, '80/80', 20, c.topPanelHp ?? c.hp, { align: 'left' }),
    img('goldIcon', -268, 0, 24, 24, ic.gold ?? 105077, c.topPanelGold ?? c.gold),
    txt('goldText', -210, 0, 88, 30, '99', 20, c.topPanelGold ?? c.gold, { align: 'left' }),
    txt('floorText', 105, 0, 180, 30, '第 1 幕 · 1 层', 18, c.textDim),
  ];

  // 3 potion slots with direct state projection (no duplicate overlay tree).
  if (includePotions) {
    for (let i = 1; i <= 3; i++) {
      const px = -115 + (i - 1) * 44;
      children.push(
        box(`potionSlot${i}`, px, 0, 38, 38, [
          rect('border', 0, 0, 38, 38, c.goldDim),
          img('icon', 0, 0, 28, 28, ic.potion?.default ?? 105048, c.textDim, { opacity: 0.45 }),
          hit('hit', 0, 0, 42, 42),
        ]),
      );
    }
  }

  // Right utility cluster: Deck, Relics, optional Map, Pause.
  children.push(
    box('btnRelics', 350, 0, 96, 38, [
      rect('plate', 0, 0, 96, 38, c.panelRaised),
      txt('label', 0, 0, 88, 30, '遗物 1', 16, c.goldBright),
      hit('hit', 0, 0, 96, 42),
    ]),
    box('btnDeck', 456, 0, 96, 38, [
      rect('plate', 0, 0, 96, 38, c.panelRaised),
      txt('label', 0, 0, 88, 30, '牌组 10', 16, c.text),
      hit('hit', 0, 0, 96, 42),
    ]),
  );

  if (includeMap) {
    children.push(
      box('btnMap', 546, 0, 68, 38, [
        rect('plate', 0, 0, 68, 38, c.panelRaised),
        txt('label', 0, 0, 60, 30, '地图', 16, c.text),
        hit('hit', 0, 0, 68, 42),
      ]),
    );
  }

  children.push(
    box('btnPause', 612, 0, 48, 38, [
      rect('plate', 0, 0, 48, 38, c.panelRaised),
      txt('label', 0, 0, 40, 30, '菜单', 16, c.gold),
      hit('hit', 0, 0, 52, 42),
    ]),
  );

  return box(prefix, 0, 332, 1280, 56, children);
}

// ---------------------------------------------------------------------------
// Static Root Layout (S <= 12, ZERO statically mounted pages)
// ---------------------------------------------------------------------------
function buildStaticLayout(theme) {
  const c = theme.color;
  const [bw, bh] = theme.canvas.base;
  const bleed = theme.canvas.mobileBleedX ?? 400;
  return {
    name: 'SlayTheAbyss',
    script: 'platform/entry',
    showCursor: true,
    blockKeys: true,
    blockCursor: true,
    controls: [
      {
        name: 'canvasBackdrop',
        kind: 'image',
        anchor: { min: [0, 0], max: [1, 1] },
        position: [0, 0],
        size: [bleed, 0],
        image: 100001,
        colour: splitHex(c.backdrop).colour,
      },
      // Empty dynamic page/overlay mount root: ZERO statically mounted pages!
      box('stage', 0, 0, bw, bh, []),
      // Screen-space cover. The stage and its pages can be retired independently.
      box('pageReveal', 0, 0, 0, 0, [
        rect('veil', 0, 0, 0, 0, '#07060B', { anchor: { min: [0, 0], max: [1, 1] } }),
        img('halo', 0, 0, 38, 38, theme.image.glow ?? 106056, '#8B6BDF'),
        rect('crystal', 0, 0, 10, 10, '#AB8CEC', { rotation: 45 }),
        rect('facet', 1, 2, 5, 5, '#F4E9FF', { rotation: 45 }),
        rect('spark', 10, 8, 2, 2, '#D4B5FF', { rotation: 45 }),
        txt('retry', 0, -32, 320, 34, '画面载入失败 · 点击重试', 16, c.text, { visible: false }),
        hit('blocker', 0, 0, 0, 0, { anchor: { min: [0, 0], max: [1, 1] }, focusable: false }),
      ], { anchor: { min: [0, 0], max: [1, 1] }, visible: false }),
    ],
  };
}

// ---------------------------------------------------------------------------
// Dynamic Page Templates
// ---------------------------------------------------------------------------
function buildPageMenu(theme, { saveEnabled }) {
  const c = theme.color;
  const [bw, bh] = theme.canvas.base;
  return box('PageMenu', 0, 0, bw, bh, [
    // Dynamic mounts for TitleBackground and TitleLogo compiled art slots.
    box('titleBackgroundHost', 0, 0, bw, bh, []),
    rect('titleVeil', 0, 0, bw, bh, c.backdrop, { opacity: 0.28 }),
    box('titleLogoHost', 0, 150, 836, 220, []),
    txt('tagline', 0, 20, 640, 36, '尖塔攀登 · 岩境初启', 22, c.goldBright, { outline: true }),
    compactButton('btnStart', -430, -135, 250, 52, '开始新旅途', {
      bg: c.geo, border: c.goldBright, ink: c.textOnLight, fontSize: 24,
    }),
    compactButton('btnContinue', -430, -72, 250, 52, '继续本局', {
      bg: c.panelRaised, border: c.gold, ink: c.goldBright, fontSize: 22, visible: Boolean(saveEnabled),
    }),
    compactButton('btnQuit', -430, -198, 250, 52, '退出游戏', {
      bg: c.panelSunken, border: c.goldDim, ink: c.text, fontSize: 22,
    }),
    txt('versionText', 540, -334, 180, 26, 'Reborn v1', 14, c.textDim, { align: 'right' }),
  ]);
}

function buildPageCharSelect(theme, { ineffaCharacter }) {
  const c = theme.color;
  const [bw, bh] = theme.canvas.base;

  // The measured reference puts the roster at bottom centre and actions at the two edges.
  function portraitSlot(name, art, label, x, selected) {
    return box(name, x, 0, 72, 92, [
      rect('border', 0, 0, 72, 92, selected ? c.goldBright : '#443842'),
      rect('plate', 0, 0, 66, 86, '#241A24'),
      box(art, 0, 8, 64, 64, [], { scale: [0.68, 0.68, 1] }),
      txt('name', 0, -31, 64, 25, label, 14, c.text),
      hit('hit', 0, 0, 72, 92),
    ]);
  }
  function edgeAction(name, x, label, color) {
    return box(name, x, -267, 124, 52, [
      rect('border', 0, 0, 124, 52, color),
      rect('topEdge', 0, 25, 124, 2, '#D1B384'),
      txt('label', 0, 0, 112, 42, label, 22, '#FFF2DD'),
      hit('hit', 0, 0, 124, 52),
    ]);
  }
  const roster = [portraitSlot('slotLumine', 'slotIconLumine', '岩旅', ineffaCharacter ? -42 : 0, true)];
  if (ineffaCharacter) roster.push(portraitSlot('slotIneffa', 'slotIconIneffa', '伊涅芙', 42, false));

  return box('PageCharSelect', 0, 0, bw, bh, [
    rect('worldBase', 0, 0, 2560, bh, '#301D1E'),
    img('worldMist', 140, 90, 1250, 980, 106095, '#84603F', { rotation: 50, opacity: 0.82 }),
    img('worldShard', 360, -40, 850, 940, 100003, '#58404A', { rotation: -34 }),
    img('worldRim', 480, 40, 560, 870, 100003, '#735A60', { rotation: -32 }),
    img('emberSweep', -100, -186, 920, 180, 100003, '#C96C26', { rotation: 18 }),
    img('emberStreak', 75, 80, 760, 82, 100003, '#713522', { rotation: 36 }),
    img('emberTip', 438, 283, 655, 95, 100003, '#653323', { rotation: 32 }),
    box('selectionArtHost', 0, 0, bw, bh, []),
    img('leftScrim', -560, 0, 1120, 1250, 106095, '#221A23', { rotation: -90 }),
    img('lowerScrim', 0, -320, bw, 260, 106095, '#1A1020', { opacity: 0.8 }),

    box('detailPanel', -334, 0, 496, 284, [
      rect('border', 0, 0, 496, 284, '#221A23'),
      rect('identityRule', -245, 0, 4, 284, '#B48F5B'),
      txt('charName', 0, 95, 420, 52, '荧 · 岩旅行者', 32, '#F0D797', { align: 'left' }),
      txt('charRole', 0, 55, 420, 32, '铁甲战魂体系 · 三幕攀登', 18, '#D8C3AF', { align: 'left' }),
      img('hpIcon', -200, 18, 20, 20, theme.icon.hp, c.hp),
      txt('hpValue', -127, 18, 110, 30, '生命 80', 18, c.text, { align: 'left' }),
      img('goldIcon', -30, 18, 20, 20, theme.icon.gold, c.gold),
      txt('goldValue', 40, 18, 104, 30, '金币 99', 18, c.text, { align: 'left' }),
      txt('charLore', 0, -27, 420, 48, '以磐岩与烈焰之势直面高塔。', 17, c.text, { align: 'left' }),
      box('relicBox', 0, -93, 420, 70, [
        img('icon', -190, 0, 38, 38, 105071, c.gold),
        txt('relicName', 28, 15, 358, 30, '初始遗物 · 燃烧之血', 18, '#EAC991', { align: 'left' }),
        txt('relicDesc', 28, -16, 358, 30, '每场战斗结束时回复 6 点生命。', 15, c.text, { align: 'left' }),
      ]),
    ]),
    box('ascensionBar', -334, -169, 496, 42, [
      rect('bg', 0, 0, 496, 42, '#322932'),
      leanButton('btnToggle', -181, 0, 100, 36, '进阶模式', { bg: '#322932', fontSize: 16 }),
      leanButton('btnDec', -91, 0, 44, 36, '−', { bg: '#322932', fontSize: 20 }),
      txt('levelText', -29, 0, 78, 32, 'A0 / 14', 17, c.goldBright),
      leanButton('btnInc', 36, 0, 44, 36, '+', { bg: '#322932', fontSize: 20 }),
      txt('descText', 145, 0, 156, 30, '标准难度', 15, c.textDim, { align: 'right' }),
    ]),
    box('seedBar', -334, -213, 496, 42, [
      rect('bg', 0, 0, 496, 42, '#282029'),
      txt('seedLabel', -179, 0, 102, 30, '随机种子', 15, c.textDim, { align: 'left' }),
      txt('seedValue', -20, 0, 196, 32, 'AUTO', 17, c.text, { align: 'left' }),
      leanButton('btnReroll', 175, 0, 110, 36, '刷新种子', { bg: '#382D35', fontSize: 15 }),
    ]),
    box('rosterBar', 0, -266, 174, 96, roster),
    edgeAction('btnBack', -558, '返回', '#5A2B39'),
    edgeAction('btnConfirm', 558, '启程', '#334D56'),
  ]);
}

function buildPageMap(theme) {
  const c = theme.color;
  const [bw, bh] = theme.canvas.base;
  return box('PageMap', 0, 0, bw, bh, [
    rect('mapBg', 0, 0, bw, bh, c.mapCanvas?.backdrop ?? '#0D0708'),
    rect('mapField', 0, -28, 920, 620, c.mapCanvas?.field ?? '#2A1013', { opacity: 0.72 }),
    // Act header & boss indicator bar.
    box('actHeader', -460, 260, 280, 64, [
      rect('bg', 0, 0, 280, 64, c.panelSunken, { opacity: 0.88 }),
      txt('actTitle', 0, 14, 260, 28, '第一幕 · 塔底', 20, c.goldBright, { align: 'left' }),
      txt('bossLabel', -40, -14, 180, 22, '首领：守护者', 14, c.textDim, { align: 'left' }),
      txt('floorProgress', 90, -14, 84, 22, '0 / 15 层', 14, c.gold, { align: 'right' }),
    ]),
    // Dynamic pooled edges, nodes, and boss emblem (0 baked nodes at rest).
    box('mapViewport', 0, -28, 900, 600, [
      box('edgeLayer', 0, 0, 900, 600, []),
      box('nodeLayer', 0, 0, 900, 600, []),
      box('bossNodeHost', 0, 250, 160, 96, []),
    ]),
    // Legend card on the right.
    box('legendPanel', 540, 40, 168, 300, [
      rect('border', 0, 0, 168, 300, c.goldDim),
      rect('plate', 0, 0, 162, 294, c.panelSunken, { opacity: 0.92 }),
      txt('title', 0, 122, 148, 28, '图例', 18, c.goldBright),
      txt('legendRows', 0, -16, 144, 232, '战斗 / 精英\n休息营地\n神秘商店\n未知事件\n宝箱 / 首领', 15, c.textDim, { align: 'left' }),
    ]),
    compactButton('btnScrollUp', 540, -152, 140, 40, '向上滚动', {
      bg: c.panelRaised, border: c.goldDim, ink: c.text, fontSize: 16,
    }),
    compactButton('btnScrollDown', 540, -204, 140, 40, '向下滚动', {
      bg: c.panelRaised, border: c.goldDim, ink: c.text, fontSize: 16,
    }),
    compactButton('btnReturn', 540, -296, 152, 46, '返回当前', {
      bg: c.panelRaised, border: c.gold, ink: c.goldBright, fontSize: 18, visible: false,
    }),
    topBarTemplate('topBar', { includeMap: false, includePotions: true }, theme),
  ]);
}

function buildMapNode(theme) {
  const c = theme.color;
  return box('MapNode', 0, 0, 48, 48, [
    img('currentHalo', 0, 0, 54, 54, 100006, c.goldBright, { opacity: 0.85, visible: false, raycastTarget: false }),
    img('ring', 0, 0, 46, 46, 100006, c.node?.reachable ?? '#ECE6DA', { visible: false, raycastTarget: false }),
    img('plate', 0, 0, 38, 38, 100002, c.panelRaised),
    img('icon', 0, 0, 26, 26, theme.icon.node?.combat ?? 102001, c.text),
    img('visitedMark', 0, 0, 40, 40, 100006, c.gold, { opacity: 0.72, visible: false, raycastTarget: false }),
    img('lockOverlay', 0, 0, 38, 38, 100002, '#0D0E14', { opacity: 0.56, visible: false, raycastTarget: false }),
    txt('badge', 0, -28, 56, 20, '', 14, c.goldBright, { visible: false }),
    hit('hit', 0, 0, 52, 52),
  ]);
}

function buildMapEdge() {
  return rect('MapEdge', 0, 0, 40, 3, '#77707A', { opacity: 0.78, raycastTarget: false });
}

// ---------------------------------------------------------------------------
// PageBattle (~110-115 controls, pruned combat HUD)
// ZERO reward UI inside battle, ZERO hidden legacy compat nodes, ZERO 44-node dormant VFX!
// ---------------------------------------------------------------------------
// Faceted native plate used for the energy gem and the clipped-corner end-turn key.
function hexPlate(name, w, h, tip, colour) {
  return [
    rect(name + 'Body', 0, 0, w - tip * 2, h, colour),
    img(name + 'Left', -(w - tip) / 2, 0, h, tip, 100003, colour, { rotation: 90 }),
    img(name + 'Right', (w - tip) / 2, 0, h, tip, 100003, colour, { rotation: -90 }),
  ];
}

function combatTopBar(theme) {
  const ic = theme.icon;
  const ink = { outline: true, outlineColour: '#221C23' };
  return box('topBar', 0, 333, 1280, 54, [
    rect('bg', 0, 0, 1280, 54, '#467388'),
    rect('rule', 0, -26, 1280, 2, '#20313A'),
    box('btnBack', -604, 0, 62, 50, [
      txt('arrow', 0, 0, 54, 54, '⬅', 34, '#ECDDB6', ink),
      hit('hit', 0, 0, 62, 50),
    ]),
    img('hpIcon', -543, 0, 33, 33, ic.hp, '#DE5C68'),
    txt('hpText', -477, 0, 92, 38, '', 21, '#F68C8C', { ...ink, align: 'left' }),
    img('goldIcon', -406, 0, 34, 34, ic.gold),
    txt('goldText', -353, 0, 62, 38, '', 21, '#F5D682', { ...ink, align: 'left' }),
    rect('rackRim', -243, 0, 146, 46, '#162735'),
    rect('rackWell', -243, 0, 142, 42, '#314352'),
    ...[1, 2, 3].map((i) => box(`potionSlot${i}`, -289 + (i - 1) * 45, 0, 44, 42, [
      img('icon', 0, 0, 39, 39, ic.potion.skill_potion),
      hit('hit', 0, 0, 44, 42),
    ])),
    // Stage information occupies the parchment position; the hero name is on the actor.
    txt('floorText', 404, 0, 122, 32, '', 15, '#F4E4BC', ink),
    box('btnDeck', 529, 0, 93, 50, [
      img('cards', -20, 0, 40, 40, ic.deck),
      txt('label', 14, 0, 48, 36, '', 20, '#F6E4BF', ink),
      hit('hit', 0, 0, 93, 50),
    ]),
    box('btnPause', 607, 0, 54, 50, [
      img('edge', 0, 0, 40, 40, ic.settings, '#1C2E35'),
      img('gear', 0, 0, 33, 33, ic.settings, '#AFC0BF'),
      hit('hit', 0, 0, 54, 50),
    ]),
    box('btnRelics', -480, -50, 308, 43, [
      ...Array.from({ length: 7 }, (_, i) => img('relic' + (i + 1), -138 + i * 43, 0, 36, 36,
        100001, '#FFFFFF', { visible: false })),
      txt('overflow', 145, 0, 56, 30, '', 16, '#F5E1AA', { ...ink, visible: false }),
      hit('hit', -138, 0, 42, 43),
    ]),
  ]);
}

function combatPile(name, x, direction, colour) {
  const edge = '#AEBCB3';
  return box(name, x, -314, 60, 60, [
    rect('back', -5, -3, 37, 47, '#596761'),
    rect('rim', 0, 1, 38, 49, edge),
    rect('face', 0, 1, 33, 44, colour),
    txt('arrow', 0, 2, 40, 42, direction, 28, '#E2ECE2'),
    txt('count', 17, -21, 25, 25, '0', 15, '#F9F2CD', { background: colour, outline: true }),
    hit('hit', 0, 0, 66, 68),
  ]);
}

function buildPageBattle(theme, { ineffaCharacter }) {
  const c = theme.color;
  const ic = theme.icon;
  const [bw, bh] = theme.canvas.base;

  const heroChildren = [
    img('groundShadow', 0, -94, 177, 23, 106057, '#080A0F', { opacity: 0.48 }),
    box('heroArtHost', 0, 13, 210, 192, [], { scale: [1.72, 1.72] }),
    txt('heroName', 0, -144, 176, 22, '旅行者', 14, c.gold, { visible: false }),
    rect('hpTrack', 0, -101, 157, 14, '#25242A'),
    rect('hpFill', 0, -101, 151, 8, '#D75D65', { mask: true, fill: { shape: 'horizontal', from: 'left', amount: 1 } }),
    rect('hpGhost', 0, -98, 151, 2, '#F4B196', { mask: true, fill: { shape: 'horizontal', from: 'left', amount: 1 } }),
    txt('hpText', 0, -101, 158, 26, '80/80', 18, '#FFF7E5', { outline: true, outlineColour: '#201D21' }),
    img('blockBadge', -82, -101, 30, 30, ic.block ?? 102014, c.block, { visible: false }),
    txt('blockText', -82, -101, 30, 24, '0', 16, c.textOnLight, { visible: false }),
    box('heroPowers', 0, -130, 210, 36, []),
    hit('heroHit', 0, 0, 168, 200),
  ];

  // Orb arc host mounted ONLY when ineffaCharacter=true.
  if (ineffaCharacter) {
    heroChildren.push(box('orbArcHost', -55, 157, 196, 74, []));
  }

  return box('PageBattle', 0, 0, bw, bh, [
    // Dynamic chapter battle scene mount (250 slots instantiated on enter, destroyed on leave).
    box('sceneHost', 0, 0, bw, bh, []),
    combatTopBar(theme),
    // Hero anchor + stats + dynamic portrait & power containers.
    box('heroAnchor', -276, -48, 220, 260, heroChildren),
    // Dynamic enemy host (MonsterSlot instances spawned per encounter).
    box('enemyLayer', 240, -48, 660, 320, []),
    // Dynamic hand layer (BattleCardTierA/B/C instances spawned per hand).
    box('handLayer', 0, -290, 1120, 240, []),
    // Empty active-only VFX host (ZERO dormant VFX controls at rest!).
    box('vfxLayer', 0, 0, bw, bh, [], { raycastTarget: false }),
    box('readoutLayer', 0, 0, bw, bh, [], { raycastTarget: false }),
    // Aim targeting arrow host (active only during drag/target).
    box('aimArrowHost', 0, 0, bw, bh, [], { visible: false, raycastTarget: false }),

    box('energyOrb', -532, -236, 62, 57, [
      ...hexPlate('rim', 62, 55, 15, '#351A2B'),
      ...hexPlate('ruby', 57, 50, 14, '#A62E5E'),
      rect('glint', -2, 20, 25, 3, '#F1819F'),
      txt('text', 0, 0, 60, 40, '3/3', 23, '#FFF2DE', { outline: true, outlineColour: '#65223D' }),
      hit('hit', 0, 0, 68, 62),
    ]),
    combatPile('drawPile', -598, '➜', '#50746B'),
    combatPile('discardPile', 600, '↩', '#445F70'),

    // Exhaust pile (bottom-right, above discard, shown when count > 0).
    box('exhaustPile', 600, -198, 56, 56, [
      rect('plate', 0, 0, 52, 52, c.panelSunken),
      txt('count', 0, 0, 48, 26, '0', 16, c.debuff),
      hit('hit', 0, 0, 60, 60),
    ], { visible: false }),

    // End Turn button.
    box('endTurnBtn', 504, -252, 150, 46, [
      ...hexPlate('outline', 150, 38, 9, '#BABDA6'),
      ...hexPlate('face', 144, 32, 8, '#304A54'),
      txt('label', 0, 0, 124, 32, '结束回合', 17, '#F9F0D6', { outline: true }),
      hit('hit', 0, 0, 150, 48),
    ]),

    // Lightweight turn notice banner (3 nodes, hidden at rest).
    box('turnBanner', 0, 212, 460, 60, [
      rect('bg', 0, 0, 460, 56, c.panelSunken, { opacity: 0.88 }),
      txt('title', 0, 6, 440, 32, '玩家回合', 24, c.goldBright),
      txt('subtitle', 0, -18, 440, 22, '', 14, c.textDim),
    ], { visible: false, raycastTarget: false }),
  ]);
}

// ---------------------------------------------------------------------------
// PageNode (Unified room shell for Reward / Shop / Camp / Event / Treasure)
// ---------------------------------------------------------------------------
function buildPageNode(theme) {
  const c = theme.color;
  const ic = theme.icon;
  const [bw, bh] = theme.canvas.base;

  const rewardRow = (name, y, icon, label) => box(name, 0, y, 520, 44, [
    rect('plate', 0, 0, 520, 44, c.panelRaised),
    img('icon', -232, 0, 28, 28, icon, c.gold),
    txt('label', 16, 0, 448, 30, label, 18, c.text, { align: 'left' }),
    hit('hit', 0, 0, 520, 44),
  ], { visible: false });

  const campOption = (name, x, icon, label, desc, visible = true) => box(name, x, 0, 210, 148, [
    rect('plate', 0, 0, 210, 148, c.panelRaised),
    img('icon', 0, 38, 42, 42, icon, c.goldBright),
    txt('label', 0, -8, 194, 28, label, 20, c.goldBright),
    txt('desc', 0, -44, 194, 38, desc, 14, c.textDim),
    hit('hit', 0, 0, 210, 148),
  ], visible ? {} : { visible: false });

  return box('PageNode', 0, 0, bw, bh, [
    rect('bg', 0, 0, bw, bh, c.backdrop),
    box('roomSceneryHost', -310, -20, 420, 420, []),
    box('contentPanel', 180, -24, 760, 540, [
      rect('border', 0, 0, 760, 540, c.goldDim),
      rect('plate', 0, 0, 754, 534, c.panel, { opacity: 0.96 }),
      txt('roomBadge', -260, 236, 180, 28, '房间', 16, c.gold, { align: 'left' }),
      txt('roomTitle', 0, 200, 700, 40, '', 28, c.goldBright, { align: 'left' }),
      rect('headerRule', 0, 174, 700, 2, c.line),
      txt('roomBody', 0, 114, 700, 96, '', 18, c.text, { align: 'left', valign: 'top' }),
      // Generic dynamic choice/card hosts (shared by Settlement / fallback modes).
      box('choiceListHost', 0, -68, 700, 220, []),
      box('cardGridHost', 0, -68, 700, 220, [], { visible: false }),
      // Dedicated Reward room host (Gold / Potion / Relic / Card rows + 3-card reward pick).
      box('rewardHost', 0, -68, 700, 224, [
        rewardRow('goldRow', 80, ic.gold ?? 105077, '获得金币'),
        rewardRow('potionRow', 28, ic.potion?.default ?? 105048, '获得药水'),
        rewardRow('relicRow', -24, 105071, '获得遗物'),
        rewardRow('cardRow', -76, ic.drawPile ?? 105046, '选择一张卡牌'),
        box('rewardCardsHost', 0, 0, 700, 224, [], { visible: false }),
      ], { visible: false }),
      // Dedicated Shop room host (cards, relics, potions + Card Removal Service button).
      box('shopHost', 0, -56, 700, 248, [
        box('shopCardsHost', 0, 58, 700, 124, []),
        box('shopRelicsHost', -180, -56, 320, 92, []),
        box('shopPotionsHost', 86, -56, 192, 92, []),
        box('btnPurge', 268, -56, 148, 86, [
          rect('plate', 0, 0, 148, 86, c.panelRaised),
          txt('label', 0, 16, 136, 26, '移除卡牌', 16, c.goldBright),
          txt('priceText', 0, -18, 136, 24, '75 金币', 15, c.topPanelGold ?? c.gold),
          hit('hit', 0, 0, 148, 86),
        ]),
      ], { visible: false }),
      // Dedicated Campfire room host (Rest, Smith, optional relic action: Dig / Lift / Toke).
      box('campHost', 0, -62, 700, 210, [
        campOption('btnRest', -226, ic.hp ?? 105067, '休息', '回复 30% 最大生命'),
        campOption('btnSmith', 0, ic.cardArt?.attack ?? 102001, '锻造', '升级牌组中 1 张牌'),
        campOption('btnSpecial', 226, 105071, '特殊行动', '', false),
      ], { visible: false }),
      // Dedicated Event room host (dynamic NodeRowSlot choices + outcome text).
      box('eventHost', 0, -68, 700, 220, [
        box('eventChoicesHost', 0, 12, 700, 184, []),
        txt('eventOutcomeText', 0, -96, 700, 28, '', 15, c.gold, { align: 'left', visible: false }),
      ], { visible: false }),
      // Dedicated Treasure room host (chest emblem, open action, loot rows).
      box('treasureHost', 0, -62, 700, 216, [
        img('chestPlate', -210, 8, 120, 120, 105071, c.goldBright),
        compactButton('btnOpenChest', 40, 24, 220, 52, '开启宝箱', {
          bg: c.geo, border: c.goldBright, ink: c.textOnLight, fontSize: 22,
        }),
        box('treasureLootHost', 40, -56, 400, 96, [], { visible: false }),
      ], { visible: false }),
      txt('statusText', 0, -200, 700, 28, '', 16, c.textDim),
      compactButton('btnSkip', -150, -238, 168, 44, '跳过', {
        bg: c.panelRaised, border: c.line, ink: c.textDim, fontSize: 18, visible: false,
      }),
      compactButton('btnProceed', 150, -238, 184, 44, '继续前进', {
        bg: c.geo, border: c.goldBright, ink: c.textOnLight, fontSize: 20,
      }),
    ]),
    topBarTemplate('topBar', { includeMap: true, includePotions: true }, theme),
  ]);
}

// ---------------------------------------------------------------------------
// PageDeck (Paginated deck browser with sort & upgrade preview, destroyed on close)
// ---------------------------------------------------------------------------
function buildPageDeck(theme) {
  const c = theme.color;
  const [bw, bh] = theme.canvas.base;
  return box('PageDeck', 0, 0, bw, bh, [
    rect('backdrop', 0, 0, bw, bh, c.backdrop, { opacity: 0.86 }),
    hit('dismissHit', 0, 0, bw, bh, { focusable: false }),
    rect('panelBorder', 0, 0, 1100, 620, c.goldDim),
    rect('panelPlate', 0, 0, 1094, 614, c.panel),
    txt('title', -340, 272, 260, 36, '牌组一览', 26, c.goldBright, { align: 'left' }),
    // Sort buttons bar (Obtained / Type / Cost / Rarity) + Upgrade preview toggle.
    box('sortBar', -36, 272, 420, 36, [
      leanButton('btnSortObtained', -156, 0, 88, 32, '入手序', { bg: c.panelRaised, ink: c.goldBright, fontSize: 15 }),
      leanButton('btnSortType', -56, 0, 88, 32, '类型', { bg: c.panelSunken, ink: c.text, fontSize: 15 }),
      leanButton('btnSortCost', 44, 0, 88, 32, '费用', { bg: c.panelSunken, ink: c.text, fontSize: 15 }),
      leanButton('btnSortRarity', 144, 0, 88, 32, '稀有度', { bg: c.panelSunken, ink: c.text, fontSize: 15 }),
    ]),
    leanButton('btnUpgradeToggle', 240, 272, 112, 32, '预览升级', {
      bg: c.panelRaised, ink: c.positive ?? '#7EE081', fontSize: 15,
    }),
    txt('countText', 356, 272, 108, 32, '共 10 张', 16, c.textDim, { align: 'right' }),
    box('gridHost', 0, 12, 1020, 448, []),
    txt('emptyText', 0, 12, 360, 36, '当前无卡牌', 20, c.textDim, { visible: false }),
    // Upgrade before/after side-by-side preview modal inside PageDeck.
    box('upgradePreviewPanel', 0, 12, 640, 360, [
      rect('bg', 0, 0, 640, 360, c.panelSunken, { opacity: 0.96 }),
      txt('title', 0, 148, 580, 32, '卡牌升级预览', 22, c.goldBright),
      box('beforeCardHost', -156, -6, 180, 232, []),
      txt('arrowText', 0, -6, 64, 44, '→', 32, c.goldBright),
      box('afterCardHost', 156, -6, 180, 232, []),
      leanButton('btnClosePreview', 0, -148, 140, 36, '关闭预览', {
        bg: c.panelRaised, ink: c.text, fontSize: 16,
      }),
    ], { visible: false }),
    compactButton('btnPrev', -180, -264, 124, 42, '上一页', {
      bg: c.panelRaised, border: c.goldDim, ink: c.text, fontSize: 18,
    }),
    txt('pageText', 0, -264, 140, 32, '1 / 1', 18, c.goldBright),
    compactButton('btnNext', 180, -264, 124, 42, '下一页', {
      bg: c.panelRaised, border: c.goldDim, ink: c.text, fontSize: 18,
    }),
    compactButton('btnClose', 462, 272, 112, 38, '关闭', {
      bg: c.panelRaised, border: c.gold, ink: c.goldBright, fontSize: 18,
    }),
  ]);
}

// ---------------------------------------------------------------------------
// Lightweight Overlays (Pause = 30 controls <= 30 budget; NEVER mounts Title art!)
// Includes BGM/SFX toggles & Quality Tier A/B/C settings controls.
// ---------------------------------------------------------------------------
function buildOverlayPause(theme) {
  const c = theme.color;
  const [bw, bh] = theme.canvas.base;
  return box('OverlayPause', 0, 0, bw, bh, [
    rect('veil', 0, 0, bw, bh, c.backdrop, { opacity: 0.78 }),
    hit('blocker', 0, 0, bw, bh, { focusable: false }),
    rect('border', 0, 0, 440, 420, c.gold),
    rect('plate', 0, 0, 434, 414, c.panel),
    txt('title', 0, 168, 380, 38, '游戏暂停', 26, c.goldBright),
    leanButton('btnResume', 0, 108, 320, 46, '继续游戏', {
      bg: c.geo, ink: c.textOnLight, fontSize: 22,
    }),
    // Audio settings row (BGM & SFX independent toggles).
    leanButton('btnBgm', -84, 46, 152, 42, '音乐：开启', {
      bg: c.panelRaised, ink: c.text, fontSize: 17,
    }),
    leanButton('btnSfx', 84, 46, 152, 42, '音效：开启', {
      bg: c.panelRaised, ink: c.text, fontSize: 17,
    }),
    // Visual quality tier selector row (Tier A / B / C).
    leanButton('btnTierA', -110, -14, 98, 40, '画质 A', {
      bg: c.panelRaised, ink: c.goldBright, fontSize: 16,
    }),
    leanButton('btnTierB', 0, -14, 98, 40, '画质 B', {
      bg: c.panelSunken, ink: c.text, fontSize: 16,
    }),
    leanButton('btnTierC', 110, -14, 98, 40, '画质 C', {
      bg: c.panelSunken, ink: c.text, fontSize: 16,
    }),
    leanButton('btnAbandon', 0, -82, 320, 44, '放弃本局', {
      bg: '#592A2B', ink: '#FFF6E2', fontSize: 20,
    }),
    leanButton('btnTitle', 0, -142, 320, 44, '返回标题', {
      bg: c.panelSunken, ink: c.textDim, fontSize: 18,
    }),
  ]);
}

function buildOverlayExit(theme) {
  const c = theme.color;
  const [bw, bh] = theme.canvas.base;
  return box('OverlayExit', 0, 0, bw, bh, [
    rect('veil', 0, 0, bw, bh, c.backdrop, { opacity: 0.82 }),
    hit('blocker', 0, 0, bw, bh, { focusable: false }),
    rect('border', 0, 0, 480, 240, c.gold),
    rect('plate', 0, 0, 474, 234, c.panel),
    txt('title', 0, 74, 420, 36, '确认离开？', 26, c.goldBright),
    txt('message', 0, 16, 420, 52, '未结算的进度将会终止，确认继续吗？', 18, c.text),
    compactButton('btnCancel', -108, -68, 168, 46, '取消', {
      bg: c.panelRaised, border: c.goldDim, ink: c.text, fontSize: 20,
    }),
    compactButton('btnConfirm', 108, -68, 168, 46, '确认', {
      bg: '#8C3739', border: '#BCA348', ink: '#FFF6E2', fontSize: 20,
    }),
  ]);
}

function buildOverlayChoice(theme) {
  const c = theme.color;
  const [bw, bh] = theme.canvas.base;
  return box('OverlayChoice', 0, 0, bw, bh, [
    rect('veil', 0, 0, bw, bh, c.backdrop, { opacity: 0.84 }),
    hit('blocker', 0, 0, bw, bh, { focusable: false }),
    rect('border', 0, 0, 980, 560, c.gold),
    rect('plate', 0, 0, 974, 554, c.panel),
    txt('title', 0, 242, 900, 38, '选择卡牌', 26, c.goldBright),
    txt('hint', 0, 206, 900, 28, '请选择目标卡牌后确认', 16, c.textDim),
    box('choiceGridHost', 0, 14, 920, 340, []),
    txt('status', 0, -184, 900, 28, '', 16, c.text),
    compactButton('btnCancel', -140, -234, 176, 46, '取消', {
      bg: c.panelRaised, border: c.line, ink: c.textDim, fontSize: 20,
    }),
    compactButton('btnConfirm', 140, -234, 176, 46, '确认选择', {
      bg: c.geo, border: c.goldBright, ink: c.textOnLight, fontSize: 20,
    }),
  ]);
}

function buildOverlayRelics(theme) {
  const c = theme.color;
  const [bw, bh] = theme.canvas.base;
  return box('OverlayRelics', 0, 0, bw, bh, [
    rect('veil', 0, 0, bw, bh, c.backdrop, { opacity: 0.82 }),
    hit('blocker', 0, 0, bw, bh, { focusable: false }),
    rect('border', 0, 0, 860, 540, c.gold),
    rect('plate', 0, 0, 854, 534, c.panel),
    txt('title', -240, 232, 320, 36, '已持有遗物', 26, c.goldBright, { align: 'left' }),
    txt('countText', 130, 232, 180, 30, '共 1 件', 17, c.textDim, { align: 'right' }),
    box('relicGridHost', 0, 74, 780, 244, []),
    txt('emptyText', 0, 74, 320, 32, '尚未获得遗物', 18, c.textDim, { visible: false }),
    leanButton('btnPrevPage', -120, -68, 96, 30, '上一页', { bg: c.panelRaised, ink: c.text, fontSize: 15, visible: false }),
    txt('pageText', 0, -68, 96, 26, '1 / 1', 15, c.goldBright, { visible: false }),
    leanButton('btnNextPage', 120, -68, 96, 30, '下一页', { bg: c.panelRaised, ink: c.text, fontSize: 15, visible: false }),
    rect('detailDivider', 0, -96, 780, 2, c.line),
    rect('detailBg', 0, -176, 780, 140, c.panelSunken),
    img('detailIcon', -338, -168, 52, 52, 105071, c.gold),
    txt('detailName', -40, -126, 480, 30, '', 20, c.goldBright, { align: 'left' }),
    txt('detailCounter', 206, -126, 110, 26, '', 15, c.gold, { align: 'right', visible: false }),
    txt('detailRarity', 324, -126, 120, 26, '', 15, c.textDim, { align: 'right' }),
    txt('detailDesc', 36, -172, 668, 56, '', 16, c.text, { align: 'left', valign: 'top' }),
    txt('detailFlavor', 36, -222, 668, 28, '', 14, c.textDim, { align: 'left' }),
    compactButton('btnClose', 340, 232, 112, 38, '关闭', {
      bg: c.panelRaised, border: c.gold, ink: c.goldBright, fontSize: 18,
    }),
  ]);
}

// ---------------------------------------------------------------------------
// CP1 Clean Card Frame Templates (Tier A / Tier B / Tier C)
// Full visual hierarchy without redundant empty paint containers!
// ---------------------------------------------------------------------------
// Positions, native image IDs and paint order come from the approved CP1 material
// geometry. A typed face only instantiates the well and rails it actually uses.
// The focus state reuses CP1's tinted soft-edge and corner textures.
function cp1FocusRim(theme) {
  const colour = theme.officialAssets.battleCardChrome.ready;
  const edge = (name, x, y, w, h) => img(name, x, y, w, h, 106056, colour, { raycastTarget: false });
  return box('CardFocusRim', 0, 0, 150, 210, [
    edge('left', -75, 0, 6, 198), edge('right', 75, 0, 6, 198),
    edge('top', 0, 105, 138, 6), edge('bottom', 0, -105, 138, 6),
    ...[-1, 1].flatMap(x => [-1, 1].map(y =>
      img('corner' + x + '_' + y, x * 66, y * 96, 24, 24, 106057, colour, { raycastTarget: false }))),
  ]);
}

function cp1Card(theme, tier, type = 'attack', foot = false) {
  const geometry = cp1Geometry[tier];
  const ref = theme.officialAssets.stsCardReference;
  const paint = { ...ref.character, ...ref.rarity.common, portrait: theme.officialAssets.battleArtWells[type],
    costRim: ref.cost.rim, costFace: theme.color.geo, costLight: ref.cost.light };
  let serial = 0;
  function shapes(rows) {
    return rows.map(([role, x, y, w, h, image = 100001, rotation = 0, sx = 1, sy = 1, half]) =>
      img('cp1_' + role + '_' + (++serial), x, y, w, h, image, paint[role], {
        raycastTarget: false,
        ...(rotation ? { rotation } : {}),
        ...(sx !== 1 || sy !== 1 ? { scale: [sx, sy] } : {}),
        ...(half ? { pivot: [0.5, 0], fill: { shape: 'horizontal', from: 'right', amount: 0.5 } } : {}),
      }));
  }
  if (foot) return box('BattleCardFootTier' + tier, 0, 0, 150, 210, shapes(geometry.foot));
  const suffix = type === 'attack' ? '' : type === 'skill' ? 'Skill' : 'Power';
  const text = (name, x, y, w, h, value, size, color, outline = true) =>
    txt(name, x, y, w, h, value, size, color, { outline, outlineColour: ref.text.outline });
  return box('BattleCardTier' + tier + suffix, 0, 0, 150, 210, [
    rect('readyRim', 0, 0, 150.5, 210.5, theme.officialAssets.battleCardChrome.ready, { visible: false, raycastTarget: false, opacity: 0.72 }),
    ...shapes(geometry.body), ...shapes(geometry[type + 'Well']),
    box('artHost', 0, 37.5, 120, 82, []),
    // Read-only shop and pile cards share Tier C without a separately owned art tree.
    ...(tier === 'C' ? [img('artFallback', 0, 37.5, 48, 48, theme.icon.cardArt?.[type] ?? 102001, ref.portraitInk)] : []),
    ...shapes(geometry[type + 'Frame']), ...shapes(geometry.front),
    text('titleText', 0, 86.5, 122, 30, '', 14, ref.rarity.common.ink),
    text('typeText', 1.25, -8.75, 42, 28, '', 14, ref.text.type, false),
    text('descText', 0, -57.5, 120, 76, '', 14, ref.text.body),
    rect('blockedVeil', 0, 0, 146, 206, '#0F1117', { opacity: 0.55, visible: false }),
    ...shapes([['costRim', -66.916, 94.91, 33.297, 33.216, 100002],
      ['costFace', -66.916, 94.91, 29, 29, 100002], ['costLight', -66.916, 94.91, 22, 22, 100002]]),
    text('costText', -66.5, 95, 34, 36, '1', 18, ref.cost.ink),
    img('upgradePip', 61, 87, 9, 9, 100004, theme.color.positive, { visible: false }),
    hit('hit', 0, 0, 150, 210),
  ]);
}

// ---------------------------------------------------------------------------
// MonsterSlot (~14 controls) & PowerChip (4 child controls)
// ---------------------------------------------------------------------------
function buildMonsterSlot(theme) {
  const c = theme.color;
  const ic = theme.icon;
  return box('MonsterSlot', 0, 0, 168, 220, [
    img('groundShadow', 0, -82, 161, 20, 106057, '#080A0F', { opacity: 0.45 }),
    box('artHost', 0, 0, 128, 128, [], { scale: [1.78, 1.78] }),
    txt('name', 0, -148, 170, 23, '', 16, '#FAF0D7', { visible: false, outline: true }),
    rect('hpTrack', 0, -99, 151, 14, '#25242A'),
    rect('hpFill', 0, -99, 145, 8, '#D75D65', { mask: true, fill: { shape: 'horizontal', from: 'left', amount: 1 } }),
    rect('hpGhost', 0, -96, 145, 2, '#F4B196', { mask: true, fill: { shape: 'horizontal', from: 'left', amount: 1 } }),
    txt('hpText', 0, -99, 154, 26, '', 18, '#FFF7E5', { outline: true, outlineColour: '#201D21' }),
    img('blockBadge', -80, -99, 28, 28, ic.block ?? 102014, c.block, { visible: false }),
    txt('blockText', -80, -99, 28, 22, '', 14, c.textOnLight, { visible: false }),
    box('intentIcon', -20, 104, 39, 40, [
      img('mark', 0, 0, 32, 32, ic.intent?.unknown ?? 102031, c.text),
      rect('blade', 0, 0, 8, 24, '#FF596E', { visible: false }),
      rect('guard', -4, -7, 18, 5, '#FFA5A4', { visible: false }),
    ]),
    txt('intentValue', 18, 104, 56, 28, '', 20, c.text, { align: 'left', outline: true }),
    box('powerContainer', 0, -127, 156, 30, []),
    hit('hit', 0, 0, 152, 180),
  ], { blockCursor: true });
}

function buildPowerChip(theme) {
  const c = theme.color;
  return box('PowerChip', 0, 0, 28, 28, [
    rect('bg', 0, 0, 28, 28, c.panelSunken),
    img('icon', 0, 0, 22, 22, theme.icon.status?.strength ?? 102001, c.buff),
    txt('stack', 8, -8, 24, 18, '', 14, c.text, { align: 'right', outline: true }),
    hit('hit', 0, 0, 36, 36),
  ]);
}

// ---------------------------------------------------------------------------
// Dynamic Node / Shop / Relic Item Templates (instantiated on demand only)
// ---------------------------------------------------------------------------
function buildNodeRowSlot(theme) {
  const c = theme.color;
  return box('NodeRowSlot', 0, 0, 640, 44, [
    rect('plate', 0, 0, 640, 44, c.panelRaised),
    img('icon', -292, 0, 26, 26, 105071, c.gold),
    txt('label', -40, 0, 460, 28, '', 17, c.text, { align: 'left' }),
    txt('sublabel', 246, 0, 128, 26, '', 14, c.gold, { align: 'right' }),
    hit('hit', 0, 0, 640, 44),
  ]);
}

function buildShopItemSlot(theme) {
  const c = theme.color;
  return box('ShopItemSlot', 0, 0, 96, 86, [
    rect('plate', 0, 0, 96, 86, c.panelRaised),
    img('icon', 0, 16, 36, 36, 105071, c.gold),
    txt('name', 0, -10, 90, 20, '', 14, c.text),
    txt('priceText', 0, -30, 90, 20, '50', 14, c.topPanelGold ?? c.gold),
    rect('soldVeil', 0, 0, 96, 86, '#0F1117', { opacity: 0.65, visible: false, raycastTarget: false }),
    hit('hit', 0, 0, 96, 86),
  ]);
}

function buildRelicChip(theme) {
  const c = theme.color;
  return box('RelicChip', 0, 0, 56, 56, [
    rect('border', 0, 0, 56, 56, c.goldDim),
    rect('plate', 0, 0, 52, 52, c.panelRaised),
    img('icon', 0, 0, 38, 38, 105071, c.gold),
    txt('counter', 16, -16, 28, 18, '', 14, c.text, { align: 'right', outline: true, visible: false }),
    hit('hit', 0, 0, 56, 56),
  ]);
}

// ---------------------------------------------------------------------------
// Active-only Dynamic VFX Templates (0 controls at rest!)
// ---------------------------------------------------------------------------
function buildVfxTemplates(impactAnimationId, theme) {
  return [
    box('ForestRain', 0, 0, 1280, 720, [
      ...[0, 1].map(depth => box('band' + depth, 0, 0, 1280, 720,
        (depth ? [-401, 81, 481] : [-538, 234]).flatMap((x, i) => [-1, 0, 1].map(copy =>
          rect('drop' + i + '_' + (copy + 1), x + depth * 111 - copy * 81,
            296 - (i * 79 + depth * 51) % 270 + copy * 270, depth ? 1.5 : 1,
            (depth ? 24 : 12) + (i * 7) % 11, depth ? '#D0DECE' : '#A6C6B2',
            { rotation: 17, opacity: depth ? 0.47 : 0.28, raycastTarget: false })
        )), { raycastTarget: false })),
    ], { raycastTarget: false }),
    ...[false, true].map(compact => box(compact ? 'VfxBiteCompact' : 'VfxBite', 0, 0, 141, 128, [-1, 1].map(side =>
      box(side > 0 ? 'upper' : 'lower', 0, side * 42, 140, 41, [
        img('gum', 0, side * 12, 131, 29, 100002, '#D66732', { raycastTarget: false }),
        ...(compact ? [-3, 3] : [-3, -2, -1, 0, 1, 2, 3]).map((n, i) => {
          const end = Math.abs(n) === 3;
          return img('fang' + i, n * 18.3, -side * (end ? 5 : 0), compact ? 30 : (end ? 21 : 15),
            compact ? 43 : (end ? 38 : 22), end ? 100003 : 100002, '#FFF0C9',
            { rotation: (side > 0 && end ? 180 : 0) + n * side * 4, raycastTarget: false });
        }),
      ], { raycastTarget: false })
    ), { raycastTarget: false })),
    box('VfxCrescent', 0, 0, 124, 180,
      slashBladeFaces().map(({ position, size, rotation, colour, image, fill }, i) =>
        img('facet' + (i + 1), ...position, ...size, image, colour, {
          rotation, ...(fill ? { fill } : {}), raycastTarget: false,
        })), { raycastTarget: false }),
    box('VfxCardMaterial', 0, 0, 120, 120, [1, 2, 3].map(i =>
      img('ink' + i, 0, 0, 1, 1, 100001, '#FFFFFF', { raycastTarget: false })), { raycastTarget: false }),
    box('VfxEnemyAttack', 0, 0, 128, 128, ['trail', 'edge', 'core'].map(name =>
      img(name, 0, 0, 1, 1, 100001, '#FFFFFF', { raycastTarget: false })
    ), { raycastTarget: false }),
    box('VfxHeavy', 0, 0, 140, 96, [
      img('shock', 0, -31, 126, 28, 100006, '#E5BB73', { raycastTarget: false }),
      ...[-1, 0, 1].flatMap((n, i) => [
        img('stone' + i, n * 30, -7, 34, 68 - Math.abs(n) * 15, 100003, '#A06441', { rotation: -n * 22, raycastTarget: false }),
        img('facet' + i, n * 30 - 3, -4, 12, 59 - Math.abs(n) * 15, 100003, '#FAD994', { rotation: -n * 22, raycastTarget: false }),
      ]),
    ], { raycastTarget: false }),
    box('VfxGuard', 0, 0, 132, 126, [
      img('shell', 0, 0, 129, 124, theme.icon.status.dexterity, '#638090', { opacity: 0.58, raycastTarget: false }),
      img('rim', 0, 0, 129, 124, theme.icon.intent.defend, '#B5DAE9', { opacity: 0.52, raycastTarget: false }),
      txt('caption', 48, 33, 48, 21, '护盾', 14, '#E1F3FA', { outline: true, raycastTarget: false }),
    ], { raycastTarget: false }),
    ...['Left', 'Right'].map(side =>
      img('VfxGuardBreak' + side, 0, 0, 74, 76, 102014, '#BDE8F2', {
        fill: { shape: 'horizontal', from: side.toLowerCase(), amount: 0.5 }, raycastTarget: false,
      })),
    box('VfxImpact', 0, 0, 96, 96, impactAnimationId === undefined ? [
      img('glow', 0, 0, 156, 21, 106091, '#9ADCEA', { opacity: 0.66, raycastTarget: false }),
      img('edge', 2, 0, 142, 8, 100004, '#FFF8D7', { raycastTarget: false }),
      img('spark', 16, 0, 31, 29, 104003, '#FFFADF', { raycastTarget: false }),
    ] : [{
      name: 'impactClip', kind: 'animation', position: [0, 0], size: [96, 96],
      animationId: impactAnimationId, layer: 'AboveAllControls', playSoundEffect: false,
      raycastTarget: false,
    }], { raycastTarget: false }),
    box('VfxAoe', 0, 0, 280, 56, [
      rect('band', 0, 0, 240, 12, '#FFF6E2', { raycastTarget: false }),
      img('glow', 0, 0, 280, 52, 106095, '#E9A93B', { raycastTarget: false }),
    ], { raycastTarget: false }),
    img('VfxShard', 0, 0, 14, 20, 100003, '#F5D79A', { raycastTarget: false }),
    txt('VfxNumber', 0, 0, 128, 44, '', 25, '#FFF7DF', {
      outline: true,
      outlineColour: '#221820',
      raycastTarget: false,
    }),
  ];
}

// ---------------------------------------------------------------------------
// Standard Miliastra 2D Art Primitive Instantiation Templates
// ---------------------------------------------------------------------------
function buildArtPrimitiveTemplates() {
  return [
    img('ArtPrimitiveRect', 0, 0, 1, 1, 100001, '#FFFFFF', { visible: false, raycastTarget: false }),
    img('ArtPrimitiveCircle', 0, 0, 1, 1, 100002, '#FFFFFF', { visible: false, raycastTarget: false }),
    img('ArtPrimitiveTriangle', 0, 0, 1, 1, 100003, '#FFFFFF', { visible: false, raycastTarget: false }),
    img('ArtSceneHalfTriangle', 0, 0, 1, 1, 100003, '#FFFFFF', {
      pivot: [0.5, 0], fill: { shape: 'horizontal', from: 'right', amount: 0.5 },
      visible: false, raycastTarget: false,
    }),
    box('ArtGroup60', 0, 0, 128, 128, [], { visible: false, raycastTarget: false }),
  ];
}

// ---------------------------------------------------------------------------
// Tree Counting & Strict Validation
// ---------------------------------------------------------------------------
export function countControls(node) {
  let count = 0;
  let maxDirectChildren = 0;
  function visit(list) {
    if (list.length > maxDirectChildren) maxDirectChildren = list.length;
    for (const child of list) {
      count++;
      if (child.children?.length) visit(child.children);
    }
  }
  if (Array.isArray(node.controls)) {
    visit(node.controls);
  } else {
    visit([node]);
  }
  return { count, maxDirectChildren };
}

export function validateUiTree(tree, label = tree.name ?? 'UI') {
  const errors = [];

  function checkControl(control, path) {
    if (!control || typeof control !== 'object') {
      errors.push(`${path}: control must be an object`);
      return;
    }
    if (typeof control.name !== 'string' || !control.name.length) {
      errors.push(`${path}: missing control name`);
    }
    if (!VALID_KINDS.has(control.kind)) {
      errors.push(`${path}: invalid kind '${control.kind}'`);
    }
    if (control.opacity !== undefined) {
      if (control.kind !== 'image') {
        errors.push(`${path}: opacity is only valid on image controls`);
      } else if (typeof control.opacity !== 'number' || !Number.isFinite(control.opacity) || control.opacity < 0 || control.opacity > 1) {
        errors.push(`${path}: opacity must be finite in [0, 1], got ${control.opacity}`);
      }
    }
    if (control.kind === 'animation' && (!Number.isSafeInteger(control.animationId) || control.animationId <= 0 ||
        !['AboveAllControls', 'BelowAllControls'].includes(control.layer) || typeof control.playSoundEffect !== 'boolean')) {
      errors.push(`${path}: ordinary UI animation requires numeric ID, global layer and explicit sound setting`);
    }
    if (control.kind === 'image') {
      if (!Number.isSafeInteger(control.image) || control.image < 0) {
        errors.push(`${path}: image control requires non-negative integer resource ID, got ${control.image}`);
      }
    }
    for (const [field, val] of [
      ['colour', control.colour],
      ['text.colour', control.text?.colour],
      ['text.background', control.text?.background],
      ['text.outlineColour', control.text?.outlineColour],
    ]) {
      if (val !== undefined && (typeof val !== 'string' || !HEX6.test(val))) {
        errors.push(`${path}: ${field} must be #rrggbb, got ${JSON.stringify(val)}`);
      }
    }
    if (control.kind === 'text') {
      if (!control.text || typeof control.text !== 'object') {
        errors.push(`${path}: text control missing text payload`);
      } else {
        for (const k of ['fontSize', 'minFontSize']) {
          const v = control.text[k];
          if (v !== undefined && (!Number.isInteger(v) || v < 14)) {
            errors.push(`${path}: text.${k} must be integer >= 14, got ${v}`);
          }
        }
        if (control.text.fontSize === undefined) {
          errors.push(`${path}: text.fontSize is required`);
        }
      }
    }
    if (control.children?.length && control.kind !== 'container' && control.kind !== 'presetButton') {
      errors.push(`${path}: kind '${control.kind}' cannot hold children`);
    }
  }

  function visitList(list, path) {
    if (list.length > 60) {
      errors.push(`${path}: ${list.length} direct children exceeds platform limit of 60`);
    }
    const seen = new Set();
    for (const child of list) {
      const childPath = `${path}/${child?.name ?? '?'}`;
      if (seen.has(child.name)) {
        errors.push(`${childPath}: duplicate sibling name`);
      }
      seen.add(child.name);
      checkControl(child, childPath);
      if (child.children?.length) visitList(child.children, childPath);
    }
  }

  if (Array.isArray(tree.controls)) {
    visitList(tree.controls, label);
  } else {
    checkControl(tree, label);
    if (tree.children?.length) visitList(tree.children, label);
  }

  if (errors.length) {
    throw new Error(`UI validation failed for ${label}:\n  - ${errors.join('\n  - ')}`);
  }
}

export function buildUiSpec({ theme, ineffaCharacter = false, saveEnabled = false, impactAnimationId }) {
  const layout = buildStaticLayout(theme);
  const templates = [
    buildPageMenu(theme, { saveEnabled }),
    buildPageCharSelect(theme, { ineffaCharacter }),
    buildPageMap(theme),
    buildMapNode(theme),
    buildMapEdge(),
    buildPageBattle(theme, { ineffaCharacter }),
    buildPageNode(theme),
    buildPageDeck(theme),
    buildOverlayPause(theme),
    buildOverlayExit(theme),
    buildOverlayChoice(theme),
    buildOverlayRelics(theme),
    ...['A', 'B', 'C'].map(tier => cp1Card(theme, tier)),
    buildMonsterSlot(theme),
    buildPowerChip(theme),
    buildNodeRowSlot(theme),
    buildShopItemSlot(theme),
    buildRelicChip(theme),
    ...buildVfxTemplates(impactAnimationId, theme),
    ...buildArtPrimitiveTemplates(),
    cp1FocusRim(theme),
    ...['A', 'B', 'C'].flatMap(tier => [cp1Card(theme, tier, 'skill'), cp1Card(theme, tier, 'power'), cp1Card(theme, tier, 'attack', true)]),
    box('BattleStatusPager', 0, 0, 59, 30, [
      txt('label', 0, 0, 59, 28, '', 14, '#F4DEAD', { outline: true, outlineColour: '#211E22' }),
      hit('hit', 0, 0, 59, 32),
    ]),
    img('BattleStatusChip', 0, 0, 25, 25, theme.icon.status.strength, '#FFFFFF', { raycastTarget: false }),
    txt('BattleStatusStack', 0, 0, 22, 18, '', 14, '#FFF5DE',
      { align: 'right', outline: true, outlineColour: '#211E22', raycastTarget: false }),

  ];

  // Validate root layout and every template strictly (both Reborn schema & repo assertNativeUiCapacity).
  validateUiTree(layout, 'game-ui.json');
  assertNativeUiCapacity(layout);
  const templateNames = new Set();
  const byTemplate = {};
  const templatePrefabIds = {};
  let T = 0;
  let maxDirectChildren = 0;

  const rootCounts = countControls(layout);
  const S = rootCounts.count;
  maxDirectChildren = Math.max(maxDirectChildren, rootCounts.maxDirectChildren);

  if (S > 12) {
    throw new Error(`Static shell budget exceeded: S=${S} > 12`);
  }

  for (let i = 0; i < templates.length; i++) {
    const tpl = templates[i];
    if (templateNames.has(tpl.name)) {
      throw new Error(`Duplicate template name: ${tpl.name}`);
    }
    templateNames.add(tpl.name);
    templatePrefabIds[tpl.name] = 10001 + i;
    validateUiTree(tpl, `template:${tpl.name}`);
    assertNativeUiCapacity(tpl);
    const c = countControls(tpl);
    byTemplate[tpl.name] = c.count;
    T += c.count;
    maxDirectChildren = Math.max(maxDirectChildren, c.maxDirectChildren);
  }

  // Canonical definition-time total: D === S + T.
  const D = S + T;

  // Separate dynamic combat HUD control estimate:
  // PageBattle + 10 hand cards (5 TierA + 5 TierB) + 4 MonsterSlots + 16 PowerChips
  // + active burst VFX (2 VfxImpact + 1 VfxAoe + 6 VfxShard + 4 VfxNumber).
  const estimatedCombatHudControls =
    byTemplate.PageBattle +
    5 * byTemplate.BattleCardTierA +
    5 * byTemplate.BattleCardTierB +
    4 * byTemplate.MonsterSlot +
    16 * (byTemplate.BattleStatusChip + byTemplate.BattleStatusStack) + 4 +
    2 * byTemplate.VfxImpact +
    1 * byTemplate.VfxAoe +
    6 * byTemplate.VfxShard +
    4 * byTemplate.VfxNumber;

  const stats = {
    S,
    T,
    D,
    estimatedCombatHudControls,
    maxDirectChildren,
    templateCount: templates.length,
    byTemplate,
  };

  return { layout, templates, templatePrefabIds, stats };
}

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
  const { align = 'centre', valign = 'middle', outline, outlineColour, background, minFontSize = 14, autoSize = true, ...rest } = extra;
  // In a native textbox a complete line needs 1.2 em plus the inset (0.25 em + 4).
  // Keep the intended maximum for long descriptions and the 14 px readability floor.
  const minimum = Math.max(14, Math.round(minFontSize));
  const height = Math.max(h, Math.ceil(1.45 * minimum + 4));
  const textSpec = {
    content,
    fontSize: size,
    minFontSize: minimum,
    colour: tone.colour,
    align,
    valign,
    autoSize,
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
// PageBattle (pruned, commercial-grade combat HUD)
// ZERO reward UI inside battle, ZERO hidden legacy compat nodes, ZERO 44-node dormant VFX!
// ---------------------------------------------------------------------------
function combatTopBar(theme) {
  const ic = theme.icon;
  const ink = { outline: true, outlineColour: '#0E171F' };
  return box('topBar', 0, 333, 1280, 54, [
    img('shadow', 0, -38, 1280, 22, 106095, '#081016', { rotation: 180, opacity: 0.52, raycastTarget: false }),
    rect('bg', 0, 0, 1280, 54, '#364B58', { opacity: 0.96 }),
    rect('rule', 0, -26, 1280, 2, '#1A2630'),
    // STS2 top-left character class crest (replaces browser back arrow; exit/SL lives in Settings gear).
    box('classCrest', -604, 0, 44, 44, [
      rect('rim', 0, 0, 24, 24, '#18242D', { rotation: 45, raycastTarget: false }),
      img('glyph', 0, 0, 22, 22, 102005, '#F5D072', { raycastTarget: false }),
    ]),
    img('hpIcon', -543, 0, 32, 32, ic.hp, '#FF5C6A'),
    txt('hpText', -477, 0, 96, 38, '', 21, '#FF808B', { ...ink, align: 'left' }),
    img('goldIcon', -404, 0, 32, 32, ic.gold),
    txt('goldText', -351, 0, 66, 38, '', 21, '#FFD866', { ...ink, align: 'left' }),
    rect('rackRim', -243, 0, 148, 44, '#151F27'),
    rect('rackWell', -243, 0, 144, 40, '#22313B'),
    ...[1, 2, 3].map((i) => box(`potionSlot${i}`, -289 + (i - 1) * 45, 0, 44, 40, [
      img('icon', 0, 0, 38, 38, ic.potion.skill_potion),
      hit('hit', 0, 0, 44, 42),
    ])),
    // STS2 iconic 3-step ascending stone staircase icon immediately after potion rack.
    rect('floorStepBase', -135, -10.5, 23, 2, '#152028', { raycastTarget: false }),
    rect('floorStep1', -142, -6, 7, 8, '#D2E0E3', { raycastTarget: false }),
    rect('floorStep2', -135, -3, 7, 14, '#DCE9EC', { raycastTarget: false }),
    rect('floorStep3', -128, 0, 7, 20, '#E7F1F3', { raycastTarget: false }),
    txt('floorText', -34, 0, 160, 34, '', 19, '#EEF5F7', { ...ink, align: 'left' }),
    // STS2 top-right trio: Map Scroll -> Unified Tilted Deck Card -> Settings Gear.
    box('btnMap', 458, 0, 52, 48, [
      img('scroll', 0, 0, 28, 32, 107253, '#DEC9A0', { raycastTarget: false }),
      img('pin', 0, 0, 16, 16, ic.map ?? 100128, '#26323D', { raycastTarget: false }),
      hit('hit', 0, 0, 52, 48),
    ]),
    box('btnDeck', 532, 0, 78, 48, [
      rect('cardRim', -12, 0, 24, 32, '#1C2630', { rotation: -8, raycastTarget: false }),
      rect('cardFace', -12, 0, 20, 28, '#EFE6D5', { rotation: -8, raycastTarget: false }),
      img('cardMark', -12, 0, 11, 15, 100004, '#C8393E', { rotation: -8, raycastTarget: false }),
      txt('label', 18, 0, 44, 36, '', 20, '#FFF6E5', ink),
      hit('hit', 0, 0, 78, 48),
    ]),
    box('btnPause', 607, 0, 54, 50, [
      img('edge', 0, 0, 38, 38, ic.settings, '#101A22'),
      img('gear', 0, 0, 32, 32, ic.settings, '#D8E4EC'),
      hit('hit', 0, 0, 54, 50),
    ]),
    box('btnRelics', -480, -50, 308, 43, [
      img('relic1', -138, 0, 36, 36, 100001, '#FFFFFF', { visible: false, raycastTarget: false }),
      hit('hit', -138, 0, 42, 43),
    ]),
  ]);
}

function combatPile(name, x, { tilt, shadowShift, shadowColour, borderColour, faceColour, emblemSprite, emblemSize, emblemColour, badgeX }) {
  return box(name, x, -308, 66, 70, [
    rect('shadow', shadowShift, -1, 42, 56, shadowColour, { rotation: tilt * 1.75, opacity: 0.78, raycastTarget: false }),
    rect('border', 0, 2, 44, 58, borderColour, { rotation: tilt, raycastTarget: false }),
    rect('face', 0, 2, 40, 54, faceColour, { rotation: tilt, raycastTarget: false }),
    img('emblem', 0, 2, emblemSize[0], emblemSize[1], emblemSprite, emblemColour, { rotation: tilt, raycastTarget: false }),
    img('badgeRim', badgeX, -20, 27, 27, 100002, '#1A0A0D', { raycastTarget: false }),
    img('badge', badgeX, -20, 23, 23, 100002, '#C9343C', { raycastTarget: false }),
    txt('count', badgeX, -20, 32, 26, '0', 15, '#FFFFFF', { outline: true, outlineColour: '#1A0A0C' }),
    hit('hit', 0, 0, 68, 70),
  ]);
}

function buildPageBattle(theme, { ineffaCharacter }) {
  const ic = theme.icon;
  const [bw, bh] = theme.canvas.base;

  const heroChildren = [
    img('groundShadow', 0, -90, 154, 28, 106057, '#05090C', { opacity: 0.68, raycastTarget: false }),
    box('heroArtHost', 0, 13, 210, 192, [], { scale: [1.72, 1.72] }),
    rect('hpTrack', 0, -101, 158, 18, '#12151D'),
    rect('hpFill', 0, -101, 154, 14, '#D94452', { mask: true, fill: { shape: 'horizontal', from: 'left', amount: 1 } }),
    rect('hpGhost', 0, -95.5, 154, 3, '#F8A6A8', { mask: true, fill: { shape: 'horizontal', from: 'left', amount: 1 } }),
    txt('hpText', 0, -101, 158, 25, '80/80', 14, '#FFF9F2', { outline: true, outlineColour: '#100C0E' }),
    box('heroPowers', 0, -132, 210, 36, []),
    hit('heroHit', 0, 0, 168, 200),
  ];

  // Orb arc host mounted ONLY when ineffaCharacter=true.
  if (ineffaCharacter) {
    heroChildren.push(box('orbArcHost', -55, 157, 196, 74, []));
  }

  return box('PageBattle', 0, 0, bw, bh, [
    // Dynamic chapter battle scene mount (instantiated on enter, destroyed on leave).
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

    // 96x96 7-Element Native Energy Orb (13 controls; Geo pointed-top hex default, switches cleanly across all 7 elements).
    box('energyOrb', -538, -222, 96, 96, [
      img('aura', 0, 0, 128, 128, 106057, '#F0A428', { opacity: 0.36, raycastTarget: false }),
      rect('rimA', 0, 0, 83.2, 48.6, '#CA8220', { raycastTarget: false }),
      img('rimB', 0, 36, 83.2, 24, 100003, '#F5C85E', { raycastTarget: false }),
      img('rimC', 0, -36, 83.2, 24, 100003, '#8C4C10', { rotation: 180, raycastTarget: false }),
      rect('rimD', 0, 0, 24.8, 111, '#8E70CC', { visible: false, rotation: -45, raycastTarget: false }),
      rect('coreA', 0, 0, 73, 42.8, '#DA8010', { raycastTarget: false }),
      img('coreB', 0, 31.6, 73, 21.1, 100003, '#FFD44F', { raycastTarget: false }),
      img('coreC', 0, -31.6, 73, 21.1, 100003, '#A65008', { rotation: 180, raycastTarget: false }),
      img('innerCore', 0, -1, 54, 54, 100002, '#BF660A', { opacity: 0.78, raycastTarget: false }),
      img('accentA', -18, 25, 34, 12, 100003, '#FFF2A8', { rotation: 30, opacity: 0.88, raycastTarget: false }),
      txt('text', 0, 0, 84, 50, '3/3', 30, '#FFFFFF', { outline: true, outlineColour: '#140D05' }),
      hit('hit', 0, 0, 96, 96),
    ]),

    // Authentic STS2 tilted mini card-stack Draw & Discard piles (no boxy outer frame).
    combatPile('drawPile', -596, {
      tilt: -9, shadowShift: -3, shadowColour: '#141B24',
      borderColour: '#252D38', faceColour: '#EFE6D5',
      emblemSprite: 100004, emblemSize: [22, 30], emblemColour: '#C8393E',
      badgeX: 19,
    }),
    combatPile('discardPile', 598, {
      tilt: 9, shadowShift: 3, shadowColour: '#121822',
      borderColour: '#1D2D46', faceColour: '#4873B2',
      emblemSprite: ic.intent?.debuff ?? 102045, emblemSize: [28, 28], emblemColour: '#9AD2FA',
      badgeX: -19,
    }),

    // Exhaust pile is lazy-mounted via BattleExhaustPile ONLY when exhaustCount > 0 (-5 dormant controls).

    // Authentic STS2 chamfered hexagonal slate-teal End Turn plaque with champagne-gold rim.
    box('endTurnBtn', 524, -224, 176, 54, [
      img('aura', 0, 0, 198, 72, 106056, '#C6B586', { opacity: 0.16, raycastTarget: false }),
      rect('rimMid', 0, 0, 140, 50, '#C6B586', { raycastTarget: false }),
      img('rimL', -77.5, 0, 50, 16, 100003, '#C6B586', { rotation: 90, raycastTarget: false }),
      img('rimR', 77.5, 0, 50, 16, 100003, '#C6B586', { rotation: -90, raycastTarget: false }),
      rect('faceMid', 0, 0, 137, 44, '#273844', { raycastTarget: false }),
      img('faceL', -74.9, 0, 44, 14, 100003, '#273844', { rotation: 90, raycastTarget: false }),
      img('faceR', 74.9, 0, 44, 14, 100003, '#273844', { rotation: -90, raycastTarget: false }),
      txt('label', 0, 0, 148, 36, '结束回合', 20, '#FFFFFF', { outline: true, outlineColour: '#0E161D' }),
      hit('hit', 0, 0, 176, 54),
    ]),
  ]);
}

// ---------------------------------------------------------------------------
// PageNode (Unified room shell for Reward / Shop / Camp / Event / Treasure)
// ---------------------------------------------------------------------------
function buildPageNode(theme) {
  const c = theme.color;
  const [bw, bh] = theme.canvas.base;

  return box('PageNode', 0, 0, bw, bh, [
    rect('bg', 0, 0, bw, bh, c.backdrop),
    box('contentPanel', 180, -24, 760, 540, [
      rect('border', 0, 0, 760, 540, c.goldDim),
      rect('plate', 0, 0, 754, 534, c.panel, { opacity: 0.96 }),
      txt('roomBadge', -260, 236, 180, 28, '房间', 16, c.gold, { align: 'left' }),
      txt('roomTitle', 0, 200, 700, 40, '', 28, c.goldBright, { align: 'left' }),
      rect('headerRule', 0, 174, 700, 2, c.line),
      txt('roomBody', 0, 114, 700, 96, '', 18, c.text, { align: 'left', valign: 'top' }),
      box('choiceListHost', 0, 0, 700, 342, []),
      box('cardGridHost', 0, 0, 1110, 220, [], { visible: false }),
      txt('statusText', 0, -200, 700, 28, '', 16, c.textDim),
      compactButton('btnSkip', -150, -238, 168, 44, '跳过', {
        bg: c.panelRaised, border: c.line, ink: c.textDim, fontSize: 18, visible: false,
      }),
      compactButton('btnProceed', 150, -238, 184, 44, '继续前进', {
        bg: c.geo, border: c.goldBright, ink: c.textOnLight, fontSize: 20,
      }),
    ]),
    topBarTemplate('topBar', { includeMap: false, includePotions: true }, theme),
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
    txt('choiceText', -390, -264, 260, 35, '', 16, c.text, { align: 'left', visible: false }),
    leanButton('btnConfirmChoice', 386, -264, 154, 42, '确认选择', {
      bg: c.geo, ink: c.textOnLight, fontSize: 17, visible: false,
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
    leanButton('btnPrevPage', -120, -126, 96, 36, '上一页', { bg: c.panelRaised, ink: c.text, fontSize: 16 }),
    txt('pageText', 0, -126, 96, 32, '1 / 1', 16, c.goldBright),
    leanButton('btnNextPage', 120, -126, 96, 36, '下一页', { bg: c.panelRaised, ink: c.text, fontSize: 16 }),
    txt('status', 0, -175, 900, 32, '', 16, c.text),
    compactButton('btnCancel', -140, -234, 176, 46, '跳过', {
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
  const colour = '#4AF2FF';
  const edge = (name, x, y, w, h) => img(name, x, y, w, h, 106056, colour, { opacity: 0.94, raycastTarget: false });
  return box('CardFocusRim', 0, 0, 150, 210, [
    edge('left', -79, 0, 18, 214), edge('right', 79, 0, 18, 214),
    edge('top', 0, 109, 154, 18), edge('bottom', 0, -109, 154, 18),
    ...[-1, 1].flatMap(x => [-1, 1].map(y =>
      img('corner' + x + '_' + y, x * 72, y * 101, 34, 34, 106057, colour, { opacity: 0.88, raycastTarget: false }))),
  ]);
}

function cp1Card(theme, tier, type = 'attack', foot = false) {
  const geometry = cp1Geometry[tier];
  const ref = theme.officialAssets.stsCardReference;
  const defaultBackdropKey = type === 'attack' ? 'attack' : type === 'power' ? 'power_buff' : 'block';
  const defaultBackdrop = ref.cardBackdrops?.[defaultBackdropKey];
  const paint = {
    ...ref.character,
    ...ref.rarity.common,
    portrait: defaultBackdrop?.well ?? theme.officialAssets.battleArtWells[type],
    portraitGlow: defaultBackdrop?.glow ?? '#8C3220',
    costRim: ref.cost.rim,
    costFace: theme.color.geo,
    costLight: ref.cost.light,
  };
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
  const portraitGlow = type === 'power'
    ? img('cp1_portraitGlow_0', 0.75, 46.75, 118, 98, 106057, paint.portraitGlow, { opacity: 0.36, raycastTarget: false })
    : img('cp1_portraitGlow_0', 0.5, 38, 108, 72, 106057, paint.portraitGlow, { opacity: 0.40, raycastTarget: false });
  return box('BattleCardTier' + tier + suffix, 0, 0, 150, 210, [
    img('readyRim', 0, 0, 196, 256, 106056, '#38F2FF', { visible: false, raycastTarget: false, opacity: 0.96 }),
    ...shapes(geometry.body), ...shapes(geometry[type + 'Well']),
    portraitGlow,
    box('artHost', 0, 37.5, 120, 82, []),
    // Read-only shop and pile cards share Tier C without a separately owned art tree.
    ...(tier === 'C' ? [img('artFallback', 0, 37.5, 48, 48, theme.icon.cardArt?.[type] ?? 102001, ref.portraitInk)] : []),
    ...shapes(geometry[type + 'Frame']), ...shapes(geometry.front),
    txt('titleText', 0, 86.5, 122, 30, '', 14, '#FFFBF0', { outline: true, outlineColour: '#141210' }),
    text('typeText', 1.25, -8.75, 42, 28, '', 14, ref.text.type, false),
    text('descText', 0, -57.5, 120, 76, '', 14, ref.text.body),
    // 36x36 7-element native cost emblem with 2-3px dark outer drop-shadow (Geo hex default; switches cleanly per card element).
    // blockedVeil & upgradePip are lazy-mounted ONLY when unplayable/upgraded (-20 dormant controls on 10-card hands).
    img('cp1_costShadow_0', -66.916, 94.11, 43, 43, 106057, '#090C12', { opacity: 0.68, raycastTarget: false }),
    rect('cp1_costRimA_0', -66.916, 94.91, 31.2, 18.4, '#CA8220', { raycastTarget: false }),
    img('cp1_costRimB_0', -66.916, 108.41, 31.2, 9, 100003, '#F5C85E', { raycastTarget: false }),
    img('cp1_costRimC_0', -66.916, 81.41, 31.2, 9, 100003, '#8C4C10', { rotation: 180, raycastTarget: false }),
    img('cp1_costRimD_0', -66.916, 105.51, 26.2, 8.2, 100003, '#FFD44F', { raycastTarget: false }),
    img('cp1_costCore_0', -66.916, 93.91, 25.5, 25.5, 100002, '#BF660A', { raycastTarget: false }),
    txt('costText', -66.916, 94.5, 34, 36, '1', 18, '#FFFFFF', { outline: true, outlineColour: '#120C08' }),
    hit('hit', 0, 0, 150, 210),
  ]);
}

// ---------------------------------------------------------------------------
// MonsterSlot (~14 controls; block badge & hybrid intent secondary mounted on demand) & PowerChip
// ---------------------------------------------------------------------------
function buildMonsterSlot(theme) {
  const ic = theme.icon;
  return box('MonsterSlot', 0, 0, 168, 220, [
    img('groundShadow', 0, -84, 164, 30, 106057, '#05090C', { opacity: 0.68, raycastTarget: false }),
    box('artHost', 0, 0, 128, 128, [], { scale: [1.78, 1.78] }),
    txt('name', 0, -114, 170, 25, '', 14, '#EDE7D8', { visible: true, outline: true, outlineColour: '#10141A' }),
    rect('hpTrack', 0, -96, 152, 18, '#12151D'),
    rect('hpFill', 0, -96, 148, 14, '#D94452', { mask: true, fill: { shape: 'horizontal', from: 'left', amount: 1 } }),
    rect('hpGhost', 0, -90.5, 148, 3, '#F8A6A8', { mask: true, fill: { shape: 'horizontal', from: 'left', amount: 1 } }),
    txt('hpText', 0, -96, 154, 25, '', 14, '#FFF9F2', { outline: true, outlineColour: '#100C0E' }),
    img('intentHalo', 0, 114, 56, 56, ic.intent?.halo ?? 106055, '#05080F', { opacity: 0.48, raycastTarget: false }),
    img('intentMark', 0, 114, 42, 42, ic.intent?.unknown ?? 109029, '#FFFFFF', { raycastTarget: false }),
    txt('intentValue', 26, 97, 96, 38, '', 20, '#FFFDF8', {
      align: 'left',
      minFontSize: 16,
      autoSize: false,
      outline: true,
      outlineColour: '#0E1218',
      raycastTarget: false,
    }),
    hit('intentHit', 0, 110, 96, 58),
    box('powerContainer', 0, -135, 156, 30, []),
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

function buildBattleDetail(theme) {
  const c = theme.color;
  return box('BattleDetail', 0, 198, 408, 168, [
    rect('border', 0, 0, 408, 168, c.goldDim),
    rect('plate', 0, 0, 404, 164, c.panel),
    txt('title', -25, 59, 324, 32, '', 21, c.goldBright, { align: 'left', raycastTarget: false }),
    txt('body', 0, 5, 374, 68, '', 17, c.text, { align: 'left', valign: 'top', raycastTarget: false }),
    leanButton('btnClose', 170, 58, 43, 38, '×', { bg: c.panelRaised, ink: c.text, fontSize: 24 }),
  ], { blockCursor: true });
}

// ---------------------------------------------------------------------------
// Dynamic Node / Shop / Relic Item Templates (instantiated on demand only)
// ---------------------------------------------------------------------------
function buildNodeRowSlot(theme) {
  const c = theme.color;
  return box('NodeRowSlot', 0, 0, 344, 44, [
    rect('plate', 0, 0, 344, 44, c.panelRaised),
    img('icon', -149, 0, 24, 24, theme.icon.info, c.goldBright, { raycastTarget: false }),
    txt('label', 8, 0, 270, 38, '', 17, c.text, { align: 'left', raycastTarget: false }),
    txt('sublabel', 115, 0, 88, 32, '', 14, c.gold, { align: 'right', raycastTarget: false }),
    hit('hit', 0, 0, 344, 44),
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
    box('VfxCardAsh', 0, 0, 160, 220, [
      // Five soft radial plumes (106057 glowWide) + two rising ash/ember flecks = 8 controls total (zero budget growth).
      ...[1, 2, 3, 4, 5].map(i => img('puff' + i, 0, 0, 1, 1, 106057, '#1D1928', { visible: false, raycastTarget: false })),
      img('grit1', 0, 0, 7, 20, 100004, '#181422', { visible: false, raycastTarget: false }),
      img('grit2', 0, 0, 24, 24, 104003, '#C4B8DC', { visible: false, raycastTarget: false }),
    ], { raycastTarget: false }),
    box('VfxHeavy', 0, 0, 140, 96, [
      img('shock', 0, -31, 126, 28, 100006, '#E5BB73', { raycastTarget: false }),
      ...[-1, 0, 1].flatMap((n, i) => [
        img('stone' + i, n * 30, -7, 34, 68 - Math.abs(n) * 15, 100003, '#A06441', { rotation: -n * 22, raycastTarget: false }),
        img('facet' + i, n * 30 - 3, -4, 12, 59 - Math.abs(n) * 15, 100003, '#FAD994', { rotation: -n * 22, raycastTarget: false }),
      ]),
    ], { raycastTarget: false }),
    box('VfxGuard', 0, 0, 132, 126, [
      img('shell', 0, 0, 129, 124, theme.icon.status.dexterity, '#638090', { opacity: 0.58, raycastTarget: false }),
      img('rim', 0, 0, 129, 124, 102036, '#B5DAE9', { opacity: 0.52, raycastTarget: false }),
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
    buildBattleDetail(theme),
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
    img('BattleStatusChip', 0, 0, 24, 24, theme.icon.status.strength, '#FFFFFF', { raycastTarget: false }),
    hit('BattleStatusHit', 0, 0, 30, 25),
    txt('BattleStatusStack', 0, 0, 28, 25, '', 14, '#FFF6E5',
      { align: 'right', outline: true, outlineColour: '#120E14', raycastTarget: false }),
    box('BattleBlockBadge', 0, 0, 34, 34, [
      img('badge', 0, 0, 32, 34, 102036, '#76C8FA', { raycastTarget: false }),
      txt('text', 0, 1.5, 34, 25, '0', 15, '#FFFFFF', { outline: true, outlineColour: '#0B1F30', raycastTarget: false }),
    ], { raycastTarget: false }),
    box('BattleExhaustPile', 604, -168, 46, 38, [
      rect('rim', 0, 0, 44, 36, '#A88BC0', { raycastTarget: false }),
      rect('plate', 0, 0, 40, 32, '#5A3B6E', { raycastTarget: false }),
      txt('count', 0, 0, 38, 28, '0', 16, '#FFFFFF', { outline: true, outlineColour: '#1B0D26' }),
      hit('hit', 0, 0, 52, 44),
    ]),
    txt('BattleRelicsOverflow', 145, 0, 56, 30, '', 16, '#FFE299', {
      outline: true, outlineColour: '#0E161E', raycastTarget: false,
    }),
    img('CardUpgradePip', 61, 87, 9, 9, 100004, theme.color.positive, { raycastTarget: false }),
    rect('CardBlockedVeil', 0, 0, 146, 206, '#0F1117', { opacity: 0.55, raycastTarget: false }),
    leanButton('btnUse', -116, -56, 138, 38, '使用药水', { bg: theme.color.geo, ink: theme.color.textOnLight, fontSize: 16 }),
    leanButton('btnDiscard', 33, -56, 138, 38, '丢弃药水', { bg: theme.color.panelRaised, ink: theme.color.text, fontSize: 16 }),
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

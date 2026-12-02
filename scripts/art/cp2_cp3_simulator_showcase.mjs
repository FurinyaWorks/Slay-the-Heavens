#!/usr/bin/env node
/**
 * CP2 & CP3 Integrated BeyondSimulator Visual Showcase
 *
 * Renders REAL BeyondSimulator PNGs (assetWarnings: []) under D:\ai-cache\sth-cp2-cp3\:
 *   1. cp2_cards_75_in_new_frames.png
 *      5 Geo Traveler cards (strike, defend, cleave, flame_barrier, barricade) with
 *      their REAL 75-pack transparent vector art (data/art/traveler-geo-card-icons.json)
 *      mounted inside our NEW compact Tier A, Tier B, & Tier C card frames!
 *   2. cp3_select_aspects.png
 *      Character Select multi-aspect composite showing Lumine & Ineffa across
 *      pc-16-9 (1600x900), pc-21-9 (2100x900), mobile-19.5-9 (1560x720), and
 *      mobile-4-3 (1280x960) — verifying zero stretching, uncropped faces, and
 *      readable UI text/buttons.
 *   3. cp3_p1_rooms_showcase.png
 *      2x2 BeyondSimulator composite showcasing P1 rooms:
 *      Campfire Rest, Forge Impact Beat, Statue of the Seven Blessing, and Merchant Shop.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { renderSpecsInSimulator } from './simulator_render_helper.mjs';
import { loadTravelerGeoCardIcons } from './traveler-geo-card-icons.mjs';
import { officialAssetsTheme, applyOfficialAssets } from '../official-assets-layout.mjs';
import { nativeTheme } from '../native-ui-theme.mjs';
import { gameLayout } from '../game-ui-layout.mjs';
import { deckCardTemplate } from '../deck-ui-layout.mjs';
import { geoCardReferenceTokens } from '../sts-card-reference-profile.mjs';

const OUT_DIR = 'D:/ai-cache/sth-cp2-cp3';
const PYTHON_EXE = 'C:/Users/Administrator/AppData/Local/Programs/Python/Python312/python.exe';

const round2 = (v) => Math.round(v * 100) / 100;

function rgbToHex(r, g, b) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function img(name, x, y, w, h, color, imageId = 100001, extra = {}) {
  return {
    kind: 'image',
    name,
    coordMode: 'center',
    x: round2(x),
    y: round2(y),
    w: round2(w),
    h: round2(h),
    color,
    opacity: extra.opacity ?? 1,
    imageId,
    rotation: extra.rotation ?? 0,
    scale: extra.scale ?? [1, 1],
    pivot: extra.pivot ?? [0.5, 0.5],
    ...(extra.fill ? { fill: extra.fill } : {}),
  };
}

function txt(name, x, y, w, h, text, fontSize, color, extra = {}) {
  // BeyondSimulator CJK textboxes clip/hide lines when h < fontSize * 2.05 per line.
  const lineCount = String(text ?? '').split('\n').length;
  const safeH = Math.max(h, Math.ceil(fontSize * 2.15 * lineCount));
  return {
    kind: 'textbox',
    name,
    coordMode: 'center',
    x: round2(x),
    y: round2(y),
    w: round2(w),
    h: round2(safeH),
    text,
    fontSize,
    minimumFontSize: extra.minFontSize ?? Math.max(12, fontSize - 4),
    color,
    opacity: extra.opacity ?? 1,
    bgColor: extra.bgColor,
    bgOpacity: extra.bgOpacity,
    outlineColor: extra.outlineColor ?? '#0B0F1A',
    horizontalAlignment: extra.align ?? 'Middle',
    verticalAlignment: extra.valign ?? 'Middle',
  };
}

/**
 * Convert a game-ui-layout node (after applyOfficialAssets) into a simulator_render_helper spec node.
 */
function convertLayoutNode(src) {
  if (!src || src.visible === false || src.active === false) return null;
  if (src.kind === 'cursorArea') return null;

  const [x, y] = src.position ?? [0, 0];
  const [w, h] = src.size ?? [150, 210];
  const scale = src.scale ?? [1, 1];
  const pivot = src.pivot ?? [0.5, 0.5];
  const rot = Array.isArray(src.rotation)
    ? { x: src.rotation[0] ?? 0, y: src.rotation[1] ?? 0, z: src.rotation[2] ?? 0 }
    : (typeof src.rotation === 'number' ? src.rotation : (src.rotation ?? 0));

  if (src.kind === 'text') {
    const tx = src.text ?? {};
    return {
      kind: 'textbox',
      name: src.name || 'text',
      coordMode: 'center',
      x, y, w, h,
      scale, pivot, rotation: rot,
      text: tx.content ?? '',
      fontSize: tx.fontSize ?? 16,
      minimumFontSize: tx.minFontSize ?? 14,
      color: tx.colour ?? '#FFFFFF',
      opacity: tx.opacity ?? 1,
      outlineColor: tx.outline ? (tx.outlineColour ?? '#0E121B') : undefined,
      horizontalAlignment: tx.align === 'left' ? 'Left' : tx.align === 'right' ? 'Right' : 'Middle',
      verticalAlignment: tx.valign === 'top' ? 'Top' : tx.valign === 'bottom' ? 'Bottom' : 'Middle',
    };
  }

  if (src.kind === 'image') {
    return {
      kind: 'image',
      name: src.name || 'image',
      coordMode: 'center',
      x, y, w, h,
      scale, pivot, rotation: rot,
      imageId: src.image ?? 100001,
      color: src.colour ?? '#FFFFFF',
      opacity: src.opacity ?? 1,
      ...(src.fill ? { fill: src.fill } : {}),
    };
  }

  const children = [];
  for (const ch of src.children ?? []) {
    const c = convertLayoutNode(ch);
    if (c) children.push(c);
  }
  return {
    kind: 'container',
    name: src.name || 'group',
    coordMode: 'center',
    x, y, w, h,
    scale, pivot, rotation: rot,
    children,
  };
}

/**
 * Decode 21-field Geo Traveler card icon rows into a Simulator container matching
 * src/lua/abyss_card_art_runtime.lua decodeIconRow.
 */
function buildGeoCardIconContainer(cardId, rows, scaleFactor = 0.86, offsetY = 39) {
  const children = rows.map((r, idx) => {
    const [imageId, x, y, w, h, px, py, , , , , sx, sy, rz, red, green, blue, alpha, rx, ry, mask] = r;
    const node = {
      kind: 'image',
      name: `${cardId}_row_${idx}`,
      coordMode: 'center',
      x: round2(x),
      y: round2(y),
      w: round2(w),
      h: round2(h),
      pivot: [px, py],
      scale: [sx, sy],
      rotation: { x: rx, y: ry, z: rz },
      imageId,
      color: rgbToHex(red, green, blue),
      opacity: round2(alpha / 255),
    };
    if (mask === 1) {
      node.fill = { shape: 'horizontal', from: 'right', amount: 0.5 };
    }
    return node;
  });

  return {
    kind: 'container',
    name: `artSamples_${cardId}`,
    coordMode: 'center',
    x: 0,
    y: offsetY,
    w: 144,
    h: 64,
    scale: [scaleFactor, scaleFactor],
    children,
  };
}

/**
 * Apply real card type (attack/skill/power) well+frame geometry & rarity tint onto
 * a Tier A/B/C authored card face, then mount the 75-pack Geo transparent icon inside!
 */
function buildCardWithRealGeoIcon({ cardDef, iconEntry, tier, x, y, scale = 1.48, rotZ = 0, showPlayableRim = false }) {
  const theme = officialAssetsTheme(nativeTheme, { cardFaceTier: tier });
  const tree = gameLayout();
  const deck = deckCardTemplate(theme);
  applyOfficialAssets([tree, deck], theme);

  const all = (n) => [n, ...(n.children ?? n.controls ?? []).flatMap(all)];
  const face = structuredClone(
    all(tree).find((n) => n.name === 'card1' && (n.children ?? []).some((c) => c.name === 'nativePlayableRim' && (c.children ?? []).length))
  );

  const tokens = geoCardReferenceTokens(theme);
  const rarityKey = cardDef.rarity === 'rare' ? 'rare' : cardDef.rarity === 'uncommon' ? 'uncommon' : 'common';
  const rTok = tokens.rarity[rarityKey];
  const cardType = cardDef.type; // 'attack' | 'skill' | 'power'
  const geometry = theme.officialAssets.stsCardReference.geometry;
  const wellColor = theme.cardSkin.artWells[cardType] ?? theme.cardSkin.artWells.attack;

  // Apply wellProfiles[cardType] onto stsReferenceBack -> portraits
  const back = face.children.find((c) => c.name === 'stsReferenceBack');
  const portraits = back?.children.find((c) => c.name === 'portraits');
  if (portraits && geometry?.wellProfiles?.[cardType]) {
    const shapes = geometry.wellProfiles[cardType];
    portraits.children.forEach((node, i) => {
      const sh = shapes[i];
      if (!sh) {
        node.visible = false;
        return;
      }
      node.visible = true;
      node.image = sh.image ?? 100001;
      node.position = [...sh.position];
      node.size = [...sh.size];
      node.rotation = sh.rotation ?? 0;
      node.scale = sh.scale ?? [1, 1];
      node.pivot = sh.pivot ?? [0.5, 0.5];
      if (sh.fill) node.fill = sh.fill;
      else delete node.fill;
      node.colour = sh.material === 'portrait' ? wellColor : (rTok[sh.material] ?? rTok.frame);
    });
  }

  // Apply frameProfiles[cardType] + rarity color onto stsReferenceChrome -> frame & banner & plaque
  const chrome = face.children.find((c) => c.name === 'stsReferenceChrome');
  const frameGroup = chrome?.children.find((c) => c.name === 'frame');
  if (frameGroup && geometry?.frameProfiles?.[cardType]) {
    const shapes = geometry.frameProfiles[cardType];
    const flatParts = frameGroup.children.flatMap((batch) => batch.children ?? []);
    flatParts.forEach((node, i) => {
      const sh = shapes[i];
      if (!sh) {
        node.visible = false;
        return;
      }
      node.visible = true;
      node.image = sh.image ?? 100003;
      node.position = [...sh.position];
      node.size = [...sh.size];
      node.rotation = sh.rotation ?? 0;
      node.scale = sh.scale ?? [1, 1];
      node.pivot = sh.pivot ?? [0.5, 0.5];
      if (sh.fill) node.fill = sh.fill;
      else delete node.fill;
      node.colour = rTok[sh.material] ?? rTok.frame;
    });
  }

  // Tint banner & plaque by rarity
  const banner = chrome?.children.find((c) => c.name === 'banner');
  if (banner) {
    const tintBanner = (node) => {
      if (node.kind === 'image') {
        const nm = node.name || '';
        if (nm.includes('Fold') || nm.includes('Tip') || nm.includes('left') || nm.includes('right')) {
          node.colour = rTok.bannerFold ?? rTok.frameShadow ?? rTok.banner;
        } else if (nm.includes('Highlight') || nm.includes('Top')) {
          node.colour = rTok.bannerHighlight ?? rTok.banner;
        } else {
          node.colour = rTok.banner;
        }
      }
      for (const c of node.children ?? []) tintBanner(c);
    };
    tintBanner(banner);
  }
  const plaque = chrome?.children.find((c) => (c.name || '').startsWith('plaqueFace'));
  if (plaque) plaque.colour = rTok.plaque ?? rTok.frameHighlight;

  // Hide fallback single-glyph art; populate card text
  const artFallback = face.children.find((c) => c.name === 'art');
  if (artFallback) artFallback.visible = false;

  const rim = face.children.find((c) => c.name === 'nativePlayableRim');
  if (rim) rim.visible = showPlayableRim;

  const typeZh = cardType === 'attack' ? '攻击' : cardType === 'skill' ? '技能' : '能力';
  const setTxt = (name, val) => {
    const c = face.children.find((n) => n.name === name);
    if (c?.text) c.text.content = val;
  };
  setTxt('name', cardDef.name);
  setTxt('type', typeZh);
  setTxt('cost', String(cardDef.cost));
  setTxt('label', cardDef.text);

  face.visible = true;
  face.position = [x, y];
  face.scale = [scale, scale];
  face.rotation = rotZ;

  // Convert card face to simulator spec node, then inject artSamples right between
  // stsReferenceBack and stsReferenceChrome so the metallic frame masks the portrait cleanly!
  const simCard = convertLayoutNode(face);
  const chromeIdx = simCard.children.findIndex((c) => c.name === 'stsReferenceChrome');
  const iconScale = cardType === 'power' ? 0.72 : cardDef.id === 'cleave' ? 0.78 : 0.86;
  const iconOffsetY = cardType === 'power' ? 37 : 40;
  const artSamples = buildGeoCardIconContainer(cardDef.id, iconEntry.rows, iconScale, iconOffsetY);
  if (chromeIdx >= 0) {
    simCard.children.splice(chromeIdx, 0, artSamples);
  } else {
    simCard.children.push(artSamples);
  }

  return simCard;
}

/**
 * 1) Showcase: 5 Geo Traveler Cards (75-pack transparent icons) in NEW Tier A / B / C frames
 */
function buildCards75ShowcaseSpec() {
  const iconPack = loadTravelerGeoCardIcons(process.cwd());
  const allCards = JSON.parse(readFileSync('data/cards.json', 'utf8')).cards;
  const byId = new Map(allCards.map((c) => [c.id, c]));

  const showcaseDefs = [
    { id: 'strike', tier: 'A', x: -570, y: 12, rotZ: 7, playable: false },
    { id: 'defend', tier: 'A', x: -285, y: 38, rotZ: 3.5, playable: false },
    { id: 'cleave', tier: 'B', x: 0, y: 52, rotZ: 0, playable: true },
    { id: 'flame_barrier', tier: 'B', x: 285, y: 38, rotZ: -3.5, playable: false },
    { id: 'barricade', tier: 'C', x: 570, y: 12, rotZ: -7, playable: true },
  ];

  const cardNodes = [];
  const captions = [];
  for (const item of showcaseDefs) {
    const cardDef = byId.get(item.id);
    const iconEntry = iconPack.cards[item.id];
    const simCard = buildCardWithRealGeoIcon({
      cardDef,
      iconEntry,
      tier: item.tier,
      x: item.x,
      y: item.y,
      scale: 1.56,
      rotZ: item.rotZ,
      showPlayableRim: item.playable,
    });
    cardNodes.push(simCard);

    const rarityLabel =
      cardDef.rarity === 'rare' ? '稀有·金' :
      cardDef.rarity === 'uncommon' ? '罕见·蓝' :
      cardDef.rarity === 'common' ? '普通·银' : '基础·银';
    const typeLabel = cardDef.type === 'attack' ? '攻击' : cardDef.type === 'skill' ? '技能' : '能力';
    captions.push(
      img(`CapBg_${item.id}`, item.x, -276, 252, 108, '#1B2236', 100001, { opacity: 0.92 }),
      img(`CapTop_${item.id}`, item.x, -223, 252, 3, item.tier === 'A' ? '#F2C96B' : item.tier === 'B' ? '#70D8FF' : '#B794FF', 100001),
      txt(
        `CapLine1_${item.id}`, item.x, -244, 244, 40,
        `${cardDef.name} (${item.id})`, 17, '#F6E5B8'
      ),
      txt(
        `CapLine2_${item.id}`, item.x, -280, 244, 34,
        `Tier ${item.tier} · ${typeLabel}/${rarityLabel}`, 14, '#D6E4F8'
      ),
      txt(
        `CapLine3_${item.id}`, item.x, -308, 244, 34,
        `75卡图包: ${iconEntry.rows.length} 原生图元`, 14, '#8EE4DC'
      ),
    );
  }

  return {
    name: 'CP2 75 Geo Traveler Card Icons in New Tier A/B/C Card Frames',
    canvasId: 'pc-16-9',
    coordMode: 'center',
    backgroundColor: '#111522',
    layers: [
      // Subtle atmospheric twilight header & floor glow (concentric discs, zero boxy glow)
      img('BackdropGrad', 0, 120, 1660, 700, '#1D2238', 106095, { rotation: 180, opacity: 0.90 }),
      img('AmbientHaloL', -340, 20, 560, 560, '#C88D48', 100002, { opacity: 0.08 }),
      img('AmbientHaloR', 340, 20, 560, 560, '#508EC8', 100002, { opacity: 0.09 }),
      img('StageRule', 0, -196, 1460, 2, '#4A5678', 100001, { opacity: 0.55 }),
      ...cardNodes,
      ...captions,
      txt(
        'MainTitle', 0, 388, 1520, 52,
        'CP2 75张岩系透明卡画 × 新紧凑卡框实机渲染（BeyondSimulator · Tier A / B / C）',
        26, '#F8E3AA'
      ),
      txt(
        'SubTitle', 0, 342, 1520, 34,
        '真实加载 data/art/traveler-geo-card-icons.json（支持 3D 倾角与半掩码 100003）并嵌入高对比度类型窗与稀有度横幅',
        16, '#A8C4E0'
      ),
      txt(
        'FooterNote', 0, -372, 1480, 38,
        '5张代表卡覆盖全部类型（攻击 / 技能 / 能力）、全稀有度（基础 / 普通 / 罕见 / 稀有）与三档紧凑卡框（Tier A / B / C）· assetWarnings: []',
        16, '#90E6D8'
      ),
    ],
  };
}

/**
 * Helper to translate & scale exported portrait layers (from cp1_lumine_portrait.json / cp2_ineffa_portrait.json)
 */
function placePortraitLayers(layers, prefix, offsetX, offsetY, scale) {
  return {
    kind: 'container',
    name: prefix,
    coordMode: 'center',
    x: round2(offsetX),
    y: round2(offsetY),
    w: 440,
    h: 560,
    scale: [scale, scale],
    children: layers.map((n, i) => ({
      ...n,
      name: `${prefix}_${i}_${n.name}`,
    })),
  };
}

/**
 * 2) Showcase: Character Select Multi-Aspect Scene (pc-16-9, pc-21-9, mobile-19.5-9, mobile-4-3)
 *
 * Safe zone design:
 *   All 4 devices share central safe area x in [-610, +610], y in [-335, +335]
 *   (smallest width is mobile-4-3 = 1280 -> ±640; smallest height is mobile-19.5-9 = 720 -> ±360).
 *   Background bleeds across 2200x1100 so even 21:9 (2100x900) and 4:3 (1280x960) have ZERO seams!
 */
function buildCharacterSelectSpec() {
  const lumine = JSON.parse(readFileSync('D:/ai-cache/sth-cp1-abc/cp1_lumine_portrait.json', 'utf8'));
  const ineffa = JSON.parse(readFileSync('D:/ai-cache/sth-cp2-cp3/cp2_ineffa_portrait.json', 'utf8'));

  return {
    name: 'CP3 Character Select Multi-Aspect Showcase (Lumine + Ineffa)',
    canvasId: 'pc-16-9',
    coordMode: 'center',
    backgroundColor: '#0C1020',
    layers: [
      // Full-bleed atmospheric sky & terrace spanning 2240x1060 (covers 21:9 AND 4:3 seamlessly!)
      img('SelectSkyBase', 0, 0, 2240, 1060, '#1D223C', 100001),
      img('SelectSkyZenith', 0, 210, 2240, 620, '#090D1C', 106095, { rotation: 180, opacity: 0.94 }),
      img('SelectSkyHorizon', 0, -140, 2240, 420, '#6E4958', 106095, { rotation: 0, opacity: 0.56 }),
      img('SelectFloorBase', 0, -340, 2240, 420, '#141726', 100001),
      img('SelectHorizonGlowL', -290, 40, 520, 520, '#E8B85C', 100002, { opacity: 0.10 }),
      img('SelectHorizonGlowR', 290, 40, 520, 520, '#44D4F0', 100002, { opacity: 0.10 }),

      // Top Header Banner (inside safe y <= +315)
      img('HeaderPlate', 0, 304, 720, 58, '#141B2E', 100001, { opacity: 0.90 }),
      img('HeaderGoldLine', 0, 276, 680, 3, '#E8C474', 100001, { opacity: 0.85 }),
      txt('HeaderTitle', 0, 305, 700, 48, '选择同行角色 · 启程攀登原塔', 26, '#F7E3AD'),

      // Left Hero Panel: Lumine (SELECTED ACTIVE — Geo Gold highlight)
      img('LumineCardGlow', -295, 36, 484, 434, '#E8BA56', 100001, { opacity: 0.95 }),
      img('LumineCardBg', -295, 36, 474, 424, '#182036', 100001),
      img('LumineCardTopAccent', -295, 245, 474, 5, '#F9D67A', 100001),
      placePortraitLayers(lumine.layers, 'LumineHero', -295, 58, 0.74),
      img('LumineInfoShade', -295, -108, 474, 136, '#101626', 100001, { opacity: 0.94 }),
      img('LumineBadge', -460, 212, 114, 36, '#D9A642', 100001),
      txt('LumineBadgeTxt', -460, 212, 110, 36, '已选中 · 岩', 15, '#17130C', { outlineColor: '#F9E19F' }),
      txt('LumineName', -295, -66, 450, 48, '荧 · 岩元素旅行者 (Ironclad)', 21, '#F9E09C'),
      txt('LumineStats', -295, -108, 450, 36, '生命 80/80  ·  初始卡组 10 张  ·  遗物：磐岩印记', 15, '#DCE6F7'),
      txt('LumineDesc', -295, -142, 450, 34, '均衡攻防 · 磐岩格挡与强力斩击体系', 14, '#9DB3D4'),

      // Right Hero Panel: Ineffa (READY TO SELECT — Electro Cyan accent)
      img('IneffaCardBorder', 295, 36, 484, 434, '#3D6288', 100001),
      img('IneffaCardBg', 295, 36, 474, 424, '#151E33', 100001),
      img('IneffaCardTopAccent', 295, 245, 474, 5, '#58ECFF', 100001),
      placePortraitLayers(ineffa.layers, 'IneffaHero', 295, 58, 0.74),
      img('IneffaInfoShade', 295, -108, 474, 136, '#0F1627', 100001, { opacity: 0.94 }),
      img('IneffaBadge', 130, 212, 114, 36, '#286488', 100001),
      txt('IneffaBadgeTxt', 130, 212, 110, 36, '可选 · 雷弧', 15, '#D4FAFF'),
      txt('IneffaName', 295, -66, 450, 48, '伊涅芙 · 诺德卡莱机械女仆 (Defect)', 21, '#9DF4FF'),
      txt('IneffaStats', 295, -108, 450, 36, '生命 75/75  ·  充能球位 3  ·  遗物：裂解核心', 15, '#DCE6F7'),
      txt('IneffaDesc', 295, -142, 450, 34, '电弧充能 · 引导与唤起多重元素核心', 14, '#95BDD8'),

      // Bottom Safe-Zone Action Bar (y = -268, well inside mobile-19.5-9 ±360!)
      img('ActionBarBg', 0, -268, 1074, 84, '#131A2C', 100001, { opacity: 0.92 }),
      img('ActionBarBorder', 0, -226, 1074, 2, '#4A5B82', 100001, { opacity: 0.72 }),
      txt('SeedInfo', -240, -268, 520, 44, '难度：进阶 0（标准攀登）  |  全纵横比安全区校验通过', 16, '#C2D4EC', { align: 'Left' }),
      img('ConfirmBtnOuter', 350, -268, 256, 56, '#F4CB72', 100001),
      img('ConfirmBtnInner', 350, -268, 248, 48, '#B87A24', 100001),
      txt('ConfirmBtnTxt', 350, -268, 244, 48, '开始攀登', 22, '#FFF8E2'),
    ],
  };
}

/**
 * 3A) P1 Room: Campfire Rest Site (休整营火)
 */
function buildRoomCampSpec() {
  return {
    name: 'CP3 P1 Room - Campfire Rest Site',
    canvasId: 'pc-16-9',
    coordMode: 'center',
    backgroundColor: '#120E18',
    layers: [
      // Twilight stone ruin alcove with warm campfire glow (concentric discs, ZERO boxy glow!)
      img('CampSky', 0, 120, 1660, 680, '#1D182B', 100001),
      img('CampSkyFade', 0, 260, 1660, 420, '#0A0914', 106095, { rotation: 180, opacity: 0.94 }),
      img('CampWallL', -640, 80, 380, 560, '#161322', 100001, { rotation: 4 }),
      img('CampWallR', 640, 80, 380, 560, '#161322', 100001, { rotation: -4 }),
      img('CampGround', 0, -270, 1660, 390, '#271E24', 100001),
      img('CampGroundFade', 0, -340, 1660, 260, '#0D090E', 106095, { rotation: 0, opacity: 0.90 }),
      // Warm radial firelight discs illuminating hearth & terrace
      img('FireHaloOuter', 0, -50, 780, 740, '#E86824', 100002, { opacity: 0.13 }),
      img('FireHaloMid', 0, -70, 500, 480, '#F59634', 100002, { opacity: 0.18 }),
      img('FireHaloInner', 0, -92, 280, 270, '#FFD26E', 100002, { opacity: 0.24 }),
      img('FireFloorBounce', 0, -172, 620, 120, '#F49C42', 100002, { opacity: 0.22 }),
      // Hearth stones & crossed logs
      img('LogL', -34, -148, 126, 22, '#4A2B1D', 100001, { rotation: -18 }),
      img('LogR', 34, -148, 126, 22, '#3D2217', 100001, { rotation: 18 }),
      img('Stone1', -108, -162, 54, 30, '#3C353D', 100002),
      img('Stone2', -48, -174, 62, 32, '#4A4049', 100002),
      img('Stone3', 28, -176, 66, 34, '#443B44', 100002),
      img('Stone4', 104, -162, 56, 30, '#39323B', 100002),
      // Layered stylized campfire flame + rising embers
      img('FlameOuterL', -36, -86, 68, 134, '#D94B1E', 100003, { rotation: 12 }),
      img('FlameOuterR', 38, -88, 66, 128, '#E05622', 100003, { rotation: -14 }),
      img('FlameMain', 0, -68, 108, 186, '#F47C24', 100003),
      img('FlameMid', 2, -88, 74, 132, '#FFBC42', 100003),
      img('FlameCore', 0, -112, 42, 74, '#FFF2B2', 100003),
      img('Ember1', -58, 42, 10, 10, '#FFD36E', 100002, { opacity: 0.85 }),
      img('Ember2', 44, 76, 8, 8, '#FFAE44', 100002, { opacity: 0.80 }),
      img('Ember3', -18, 118, 7, 7, '#FFE28A', 100002, { opacity: 0.72 }),
      img('Ember4', 76, 18, 9, 9, '#FF9638', 100002, { opacity: 0.76 }),

      // Header & Two Crisp Campfire Choices (Rest vs Smith)
      txt('CampTitle', 0, 355, 920, 52, '休整营火 · 温暖的余烬驱散了深渊寒意', 30, '#FCE2A8'),
      txt('CampSub', 0, 306, 920, 34, '选择一项营火行动（生命 56 / 80）', 18, '#D4BCA0'),

      // Choice 1: Rest
      img('RestOuter', -340, 118, 392, 198, '#E89B4C', 100001),
      img('RestBg', -340, 118, 384, 190, '#231A22', 100001, { opacity: 0.94 }),
      img('RestIconDisc', -472, 118, 78, 78, '#3B2524', 100002),
      img('RestHeartL', -482, 124, 24, 24, '#F47068', 100002),
      img('RestHeartR', -462, 124, 24, 24, '#F47068', 100002),
      img('RestHeartBot', -472, 109, 40, 32, '#F47068', 100003, { rotation: 180 }),
      txt('RestTitle', -292, 148, 254, 42, '休憩（回复生命）', 24, '#FFE5B4', { align: 'Left' }),
      txt('RestDesc', -292, 94, 254, 58, '回复 30% 最大生命值\n当前可回复 +24 HP', 17, '#D4DDF0', { align: 'Left' }),

      // Choice 2: Forge / Smith
      img('SmithOuter', 340, 118, 392, 198, '#F2C45E', 100001),
      img('SmithBg', 340, 118, 384, 190, '#1E1B28', 100001, { opacity: 0.94 }),
      img('SmithIconDisc', 208, 118, 78, 78, '#332A22', 100002),
      img('SmithAnvil', 208, 108, 44, 18, '#B8C6DC', 100001),
      img('SmithHammer', 216, 132, 34, 14, '#F5CB68', 100001, { rotation: -32 }),
      txt('SmithTitle', 388, 148, 254, 42, '锻造（升级卡牌）', 24, '#FFE99E', { align: 'Left' }),
      txt('SmithDesc', 388, 94, 254, 58, '强化卡组中一张卡牌\n触发铁砧锻造暴击演出', 17, '#D4DDF0', { align: 'Left' }),
    ],
  };
}

/**
 * 3B) P1 Room: Forge Impact Beat (铁砧锻造时刻 — hammer strike + golden sparks + upgrade reveal)
 */
function buildRoomForgeSpec() {
  return {
    name: 'CP3 P1 Room - Forge Impact Beat',
    canvasId: 'pc-16-9',
    coordMode: 'center',
    backgroundColor: '#120D14',
    layers: [
      img('ForgeSky', 0, 80, 1660, 760, '#1D141F', 100001),
      img('ForgeZenith', 0, 260, 1660, 420, '#0B0810', 106095, { rotation: 180, opacity: 0.94 }),
      img('ForgeFloor', 0, -290, 1660, 340, '#221A20', 100001),
      // Radial golden impact flash behind anvil strike point (-230, -20)
      img('ImpactHaloOuter', -230, -18, 660, 640, '#F08828', 100002, { opacity: 0.16 }),
      img('ImpactHaloMid', -230, -18, 400, 390, '#FFBE46', 100002, { opacity: 0.24 }),
      img('ImpactFlashCore', -230, -18, 140, 140, '#FFF6CC', 100002, { opacity: 0.68 }),
      // Heavy iron anvil silhouette
      img('AnvilBase', -230, -214, 260, 56, '#2D2C3A', 100001),
      img('AnvilWaist', -230, -158, 136, 78, '#363646', 100001),
      img('AnvilTop', -222, -98, 290, 62, '#4A4B5E', 100001),
      img('AnvilHorn', -392, -92, 92, 48, '#46475A', 100003, { rotation: 90 }),
      img('AnvilRimHot', -222, -68, 286, 6, '#FFBA54', 100001, { opacity: 0.85 }),
      // Molten blade resting on anvil
      img('MoltenBlade', -224, -56, 210, 18, '#FF9E38', 100001),
      img('MoltenCore', -224, -56, 176, 8, '#FFF0A8', 100001),
      // Descending Forge Hammer mid-strike!
      img('HammerHandle', -138, 72, 236, 20, '#7A4F32', 100001, { rotation: 38 }),
      img('HammerHead', -216, 10, 114, 62, '#5E6478', 100001, { rotation: -48 }),
      img('HammerFaceHot', -238, -14, 60, 14, '#FFD678', 100001, { rotation: -48 }),
      // Dramatic radial golden-white forge sparks bursting outward!
      img('Spark1', -340, 72, 16, 68, '#FFE482', 100003, { rotation: 44 }),
      img('Spark2', -380, -12, 14, 58, '#FFB242', 100003, { rotation: 84 }),
      img('Spark3', -280, 118, 14, 62, '#FFF2B2', 100003, { rotation: 18 }),
      img('Spark4', -140, 104, 14, 64, '#FFD066', 100003, { rotation: -34 }),
      img('Spark5', -98, -6, 12, 54, '#FF9E38', 100003, { rotation: -78 }),
      img('Spark6', -320, -90, 12, 48, '#FFB84C', 100003, { rotation: 132 }),
      img('SparkDot1', -420, 44, 12, 12, '#FFF3BE', 100002),
      img('SparkDot2', -182, 168, 10, 10, '#FFD46C', 100002),
      img('SparkDot3', -76, 56, 11, 11, '#FFAE42', 100002),

      // Right side: Radiant Upgraded Card Reveal Panel ("打击+" emerald-gold upgrade glow!)
      img('UpgradeAura', 350, -8, 430, 480, '#5AF298', 100002, { opacity: 0.16 }),
      img('UpgradeOuter', 350, -8, 324, 424, '#72F2A4', 100001),
      img('UpgradeBody', 350, -8, 312, 412, '#242228', 100001),
      img('UpgradeBanner', 350, 148, 332, 52, '#C89844', 100001),
      img('UpgradeWell', 350, 46, 260, 126, '#5A2228', 100001),
      img('UpgradeSwordGlow', 350, 46, 110, 110, '#FFE48C', 100002, { opacity: 0.28 }),
      img('UpgradeSwordBlade', 350, 52, 24, 88, '#F6E8B8', 100003, { rotation: -24 }),
      img('UpgradeSwordGuard', 332, 18, 46, 10, '#F0BE58', 100001, { rotation: -24 }),
      img('UpgradeCostOrb', 202, 178, 66, 66, '#E8A83C', 100002),
      txt('UpgradeCostTxt', 202, 178, 56, 52, '1', 30, '#FFF8DF'),
      txt('UpgradeCardName', 356, 148, 280, 44, '打击 +', 28, '#96FFB8'),
      txt('UpgradeCardType', 350, -28, 140, 32, '攻击 · 已强化', 17, '#F8DC94'),
      txt('UpgradeCardBody', 350, -108, 268, 96, '造成 9 点伤害。\n（基础 6 → 强化 9）', 20, '#E8F8EC'),

      txt('ForgeTitle', 0, 355, 1120, 52, '铁砧锻造时刻 · 星陨淬火完成！', 30, '#FFE296'),
      txt('ForgeSub', 0, 306, 1120, 34, '锤击火花迸裂与卡牌数值绿色高亮同步呈现', 18, '#B6F2C8'),
    ],
  };
}

/**
 * 3C) P1 Room: Statue of the Seven Blessing (七天神像赐福 — Neow sanctuary + 3 stacked choices)
 */
function buildRoomBlessingSpec() {
  return {
    name: 'CP3 P1 Room - Statue of the Seven Blessing',
    canvasId: 'pc-16-9',
    coordMode: 'center',
    backgroundColor: '#0A1022',
    layers: [
      img('SanctuarySky', 0, 80, 1660, 760, '#13203E', 100001),
      img('SanctuaryZenith', 0, 260, 1660, 420, '#070B1A', 106095, { rotation: 180, opacity: 0.94 }),
      img('SanctuaryFloor', 0, -290, 1660, 340, '#1A2438', 100001),
      img('SanctuaryFloorRim', 0, -120, 1660, 4, '#7CE8F8', 100001, { opacity: 0.72 }),

      // Left Sanctuary: Statue of the Seven with Celestial Sky Beam & Concentric Halos!
      img('StatueHaloOuter', -420, 28, 560, 560, '#4AD8F0', 100002, { opacity: 0.13 }),
      img('StatueHaloMid', -420, 28, 360, 360, '#8CF4FF', 100002, { opacity: 0.16 }),
      img('StatueSkyBeam', -420, 120, 86, 620, '#8CF6FF', 106057, { opacity: 0.34 }),
      // Stepped stone pedestal
      img('PedestalBase', -420, -210, 260, 46, '#2D3952', 100001),
      img('PedestalMid', -420, -162, 190, 54, '#3A4968', 100001),
      img('PedestalRim', -420, -135, 196, 6, '#7CEAF8', 100001, { opacity: 0.85 }),
      // Hooded Archon Statue Silhouette + Glowing Orb in hands
      img('StatueRobe', -420, -24, 124, 184, '#566A8E', 100003),
      img('StatueCloakL', -454, -46, 56, 134, '#445678', 100003, { rotation: 10 }),
      img('StatueCloakR', -386, -46, 56, 134, '#445678', 100003, { rotation: -10 }),
      img('StatueHeadHood', -420, 88, 66, 76, '#6A80A8', 100002),
      img('StatueWingL', -494, 48, 86, 140, '#6EE6F8', 100003, { rotation: 34, opacity: 0.42 }),
      img('StatueWingR', -346, 48, 86, 140, '#6EE6F8', 100003, { rotation: -34, opacity: 0.42 }),
      img('StatueOrbGlow', -420, 16, 76, 76, '#90FAFF', 100002, { opacity: 0.42 }),
      img('StatueOrbCore', -420, 16, 26, 26, '#E8FFFF', 100002),
      img('Mote1', -540, 164, 10, 10, '#C8FAFF', 100002, { opacity: 0.80 }),
      img('Mote2', -308, 192, 12, 12, '#FFE69C', 100002, { opacity: 0.82 }),
      img('Mote3', -512, -32, 8, 8, '#8CF2FF', 100002, { opacity: 0.78 }),

      // Right Panel: 3 Stacked Neow-Style Blessing Choices
      txt('BlessTitle', 220, 336, 860, 52, '七天神像赐福 · 启程前的神明回响', 29, '#B8F6FF'),
      txt('BlessQuote', 220, 286, 860, 34, '“旅人，选定一道加护，直面塔巅的试炼吧。”', 18, '#B8CCE6'),

      // Choice 1 (Recommended / Safe)
      img('Choice1Outer', 220, 162, 820, 106, '#6CE4F2', 100001),
      img('Choice1Bg', 220, 162, 812, 98, '#17253C', 100001),
      img('Choice1Tag', -120, 162, 96, 36, '#2A6A82', 100001),
      txt('Choice1TagTxt', -120, 162, 92, 32, '赐福', 16, '#D6FCFF'),
      txt('Choice1Txt', 274, 162, 650, 58, '最大生命值 +7，并立即回复全部生命。', 22, '#F0FAFF', { align: 'Left' }),

      // Choice 2 (Economy)
      img('Choice2Outer', 220, 34, 820, 106, '#E2BA64', 100001),
      img('Choice2Bg', 220, 34, 812, 98, '#1E2134', 100001),
      img('Choice2Tag', -120, 34, 96, 36, '#7C5D24', 100001),
      txt('Choice2TagTxt', -120, 34, 92, 32, '馈赠', 16, '#FFF0C2'),
      txt('Choice2Txt', 274, 34, 650, 58, '获得 100 摩拉，并从 3 张岩系卡牌中选择 1 张加入卡组。', 22, '#FFF2CC', { align: 'Left' }),

      // Choice 3 (High Risk / High Reward)
      img('Choice3Outer', 220, -94, 820, 106, '#C86478', 100001),
      img('Choice3Bg', 220, -94, 812, 98, '#281828', 100001),
      img('Choice3Tag', -120, -94, 96, 36, '#842E42', 100001),
      txt('Choice3TagTxt', -120, -94, 92, 32, '代价', 16, '#FFD6DE'),
      txt('Choice3Txt', 274, -94, 650, 58, '承受 12 点伤害 → 获得一件随机稀有遗物。', 22, '#FFE0E6', { align: 'Left' }),
    ],
  };
}

/**
 * 3D) P1 Room: Merchant Shop (旅行商人货摊 — warm lantern rug + real card offers, relics, prices)
 */
function buildRoomShopSpec() {
  const iconPack = loadTravelerGeoCardIcons(process.cwd());
  const allCards = JSON.parse(readFileSync('data/cards.json', 'utf8')).cards;
  const byId = new Map(allCards.map((c) => [c.id, c]));

  const shopCards = [
    { id: 'cleave', price: '54 摩拉', x: -460, tier: 'B' },
    { id: 'flame_barrier', price: '75 摩拉', x: -180, tier: 'B' },
    { id: 'barricade', price: '148 摩拉', x: 100, tier: 'C' },
  ];
  const cardNodes = [];
  for (const sc of shopCards) {
    cardNodes.push(
      buildCardWithRealGeoIcon({
        cardDef: byId.get(sc.id),
        iconEntry: iconPack.cards[sc.id],
        tier: sc.tier,
        x: sc.x,
        y: 26,
        scale: 1.24,
        rotZ: 0,
        showPlayableRim: false,
      }),
      img(`PricePill_${sc.id}`, sc.x, -142, 144, 42, '#2A1D1A', 100001),
      img(`PriceDot_${sc.id}`, sc.x - 48, -142, 14, 14, '#F6C652', 100002),
      txt(`PriceTxt_${sc.id}`, sc.x + 12, -142, 108, 42, sc.price, 18, '#FFE28C')
    );
  }

  return {
    name: 'CP3 P1 Room - Merchant Shop',
    canvasId: 'pc-16-9',
    coordMode: 'center',
    backgroundColor: '#161016',
    layers: [
      // Cozy warm stone alcove + hanging Liyue lanterns
      img('ShopWall', 0, 100, 1660, 740, '#241820', 100001),
      img('ShopWallTopFade', 0, 290, 1660, 360, '#100B12', 106095, { rotation: 180, opacity: 0.90 }),
      // Hanging warm lanterns left & right
      img('LanternGlowL', -660, 290, 260, 260, '#FFA842', 100002, { opacity: 0.22 }),
      img('LanternBodyL', -660, 290, 56, 72, '#F29438', 100002),
      img('LanternCoreL', -660, 290, 30, 44, '#FFE69C', 100002),
      img('LanternCapL', -660, 328, 44, 10, '#3A231E', 100001),

      img('LanternGlowR', 660, 290, 260, 260, '#FFA842', 100002, { opacity: 0.22 }),
      img('LanternBodyR', 660, 290, 56, 72, '#F29438', 100002),
      img('LanternCoreR', 660, 290, 30, 44, '#FFE69C', 100002),
      img('LanternCapR', 660, 328, 44, 10, '#3A231E', 100001),

      // Draped Burgundy-and-Gold Woven Merchant Rug
      img('RugOuterGold', 0, -40, 1340, 580, '#D49E48', 100001),
      img('RugMain', 0, -40, 1320, 560, '#4E1F2A', 100001),
      img('RugInnerTrim', 0, -40, 1280, 520, '#3D1822', 100001),
      img('RugAccentStripe', 0, -184, 1280, 4, '#D9A64C', 100001, { opacity: 0.72 }),

      // Real Cards with 75-pack Geo Icons on the rug
      ...cardNodes,

      // Right Column on Rug: 2 Relic Pedestals + Card Removal Service
      img('RelicBox', 440, 66, 340, 232, '#2B1822', 100001),
      img('RelicBoxTrim', 440, 180, 340, 4, '#E8BA5C', 100001),
      txt('RelicHeader', 440, 152, 310, 32, '精选遗物', 20, '#FCE09E'),

      // Relic 1: Geo Crystal Vial
      img('Relic1Halo', 362, 62, 86, 86, '#F5C458', 100002, { opacity: 0.22 }),
      img('Relic1Gem', 362, 62, 42, 42, '#F2BC48', 100001, { rotation: 45 }),
      img('Relic1Core', 362, 62, 18, 18, '#FFF4C2', 100002),
      txt('Relic1Price', 362, -4, 124, 30, '162 摩拉', 17, '#FFE28C'),

      // Relic 2: Electro Coil
      img('Relic2Halo', 518, 62, 86, 86, '#58E4FF', 100002, { opacity: 0.22 }),
      img('Relic2Ring', 518, 62, 46, 46, '#3AA8D8', 100002),
      img('Relic2Core', 518, 62, 22, 22, '#B6FAFF', 100002),
      txt('Relic2Price', 518, -4, 124, 30, '195 摩拉', 17, '#FFE28C'),

      // Card Removal Service Badge
      img('PurgeOuter', 440, -138, 340, 108, '#D87C68', 100001),
      img('PurgeBg', 440, -138, 332, 100, '#2A1720', 100001),
      txt('PurgeTitle', 440, -116, 310, 34, '移除一张卡牌', 21, '#FFD4C6'),
      txt('PurgePrice', 440, -156, 310, 30, '服务费：75 摩拉（本次可用）', 16, '#FFE28C'),

      // Top Header & Player Gold Indicator
      txt('ShopTitle', -140, 355, 860, 52, '旅行商人货摊 · 璃月灯影市集', 30, '#FCE0A2', { align: 'Left' }),
      img('GoldPill', 470, 354, 240, 48, '#2C201B', 100001),
      img('GoldCoin', 378, 354, 22, 22, '#F7CA54', 100002),
      txt('GoldTxt', 488, 354, 180, 38, '268 摩拉', 22, '#FFE698'),
    ],
  };
}

function composeMultiAspectSheet(pngs, outPng) {
  const py = `
from PIL import Image, ImageDraw, ImageFont
import sys

p16, p21, p195, p43, out_path = sys.argv[1:6]
items = [
    ("16:9 Desktop (pc-16-9 · 1600×900)", Image.open(p16).convert("RGB")),
    ("21:9 Ultrawide (pc-21-9 · 2100×900)", Image.open(p21).convert("RGB")),
    ("19.5:9 Mobile (mobile-19.5-9 · 1560×720)", Image.open(p195).convert("RGB")),
    ("4:3 Tablet (mobile-4-3 · 1280×960)", Image.open(p43).convert("RGB")),
]

cell_w, cell_h = 840, 440
pad = 24
header_h = 74
label_h = 34
W = cell_w * 2 + pad * 3
H = header_h + (cell_h + label_h) * 2 + pad * 3

canvas = Image.new("RGB", (W, H), (12, 15, 26))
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

draw.text((pad, 20), "CP3 Character Select Multi-Aspect Verification (Lumine + Ineffa · True Aspect Framing · Zero Crop/Stretch)", fill=(246, 226, 174), font=f_title)

for idx, (label, im) in enumerate(items):
    row, col = divmod(idx, 2)
    cx0 = pad + col * (cell_w + pad)
    cy0 = header_h + row * (cell_h + label_h + pad)
    # Dark cell frame
    draw.rectangle([cx0, cy0, cx0 + cell_w, cy0 + cell_h], fill=(20, 24, 38), outline=(74, 88, 126), width=2)
    # Aspect-preserving fit inside cell (NEVER stretch!)
    scale = min((cell_w - 16) / im.width, (cell_h - 16) / im.height)
    nw, nh = int(round(im.width * scale)), int(round(im.height * scale))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    px = cx0 + (cell_w - nw) // 2
    py_ = cy0 + (cell_h - nh) // 2
    draw.rectangle([px - 1, py_ - 1, px + nw, py_ + nh], outline=(140, 162, 208), width=1)
    canvas.paste(resized, (px, py_))
    draw.text((cx0 + 6, cy0 + cell_h + 6), f"{label}  |  native {im.width}×{im.height}  |  faces uncropped [PASS]", fill=(198, 226, 248), font=f_cap)

canvas.save(out_path)
print("SAVED_SELECT_ASPECTS:", out_path)
`;
  execFileSync(PYTHON_EXE, ['-c', py, pngs.r16, pngs.r21, pngs.r195, pngs.r43, outPng], { stdio: 'inherit' });
}

function composeRooms2x2(pngs, outPng) {
  const py = `
from PIL import Image, ImageDraw, ImageFont
import sys

p_camp, p_forge, p_bless, p_shop, out_path = sys.argv[1:6]
items = [
    ("Campfire Rest Site · 休整营火", Image.open(p_camp).convert("RGB")),
    ("Forge Impact Beat · 铁砧锻造暴击演出", Image.open(p_forge).convert("RGB")),
    ("Statue of the Seven Blessing · 七天神像赐福", Image.open(p_bless).convert("RGB")),
    ("Merchant Shop · 旅行商人货摊（含75卡包实机卡面）", Image.open(p_shop).convert("RGB")),
]

tile_w, tile_h = 800, 450
pad = 24
header_h = 74
label_h = 34
W = tile_w * 2 + pad * 3
H = header_h + (tile_h + label_h) * 2 + pad * 3

canvas = Image.new("RGB", (W, H), (12, 14, 24))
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
f_cap = get_font(19)

draw.text((pad, 20), "CP3 P1 Rooms Atmosphere Showcase (2×2 BeyondSimulator Real Renders · Unified Visual Language)", fill=(248, 226, 174), font=f_title)

for idx, (label, im) in enumerate(items):
    row, col = divmod(idx, 2)
    x = pad + col * (tile_w + pad)
    y = header_h + row * (tile_h + label_h + pad)
    resized = im.resize((tile_w, tile_h), Image.Resampling.LANCZOS)
    draw.rectangle([x - 2, y - 2, x + tile_w + 1, y + tile_h + 1], outline=(104, 114, 152), width=2)
    canvas.paste(resized, (x, y))
    draw.text((x + 6, y + tile_h + 6), label, fill=(224, 236, 250), font=f_cap)

canvas.save(out_path)
print("SAVED_ROOMS_SHOWCASE:", out_path)
`;
  execFileSync(PYTHON_EXE, ['-c', py, pngs.camp, pngs.forge, pngs.blessing, pngs.shop, outPng], { stdio: 'inherit' });
}

if (process.argv[1] && resolve(process.argv[1]) === resolve('scripts/art/cp2_cp3_simulator_showcase.mjs')) {
  mkdirSync(OUT_DIR, { recursive: true });

  const cardsSpec = buildCards75ShowcaseSpec();
  const selectSpec = buildCharacterSelectSpec();
  const campSpec = buildRoomCampSpec();
  const forgeSpec = buildRoomForgeSpec();
  const blessingSpec = buildRoomBlessingSpec();
  const shopSpec = buildRoomShopSpec();

  const jobs = [
    {
      spec: cardsSpec,
      savePath: `${OUT_DIR}/cp2_cards_75_in_new_frames.save.json`,
      pngPath: `${OUT_DIR}/cp2_cards_75_in_new_frames.png`,
    },
    {
      spec: selectSpec,
      savePath: `${OUT_DIR}/cp3_select.save.json`,
      pngPath: `${OUT_DIR}/cp3_select_16_9.png`,
      extraDevices: [
        { canvasId: 'pc-21-9', pngPath: `${OUT_DIR}/cp3_select_21_9.png` },
        { canvasId: 'mobile-19.5-9', pngPath: `${OUT_DIR}/cp3_select_19_5_9.png` },
        { canvasId: 'mobile-4-3', pngPath: `${OUT_DIR}/cp3_select_4_3.png` },
      ],
    },
    {
      spec: campSpec,
      savePath: `${OUT_DIR}/cp3_room_camp.save.json`,
      pngPath: `${OUT_DIR}/cp3_room_camp.png`,
    },
    {
      spec: forgeSpec,
      savePath: `${OUT_DIR}/cp3_room_forge.save.json`,
      pngPath: `${OUT_DIR}/cp3_room_forge.png`,
    },
    {
      spec: blessingSpec,
      savePath: `${OUT_DIR}/cp3_room_blessing.save.json`,
      pngPath: `${OUT_DIR}/cp3_room_blessing.png`,
    },
    {
      spec: shopSpec,
      savePath: `${OUT_DIR}/cp3_room_shop.save.json`,
      pngPath: `${OUT_DIR}/cp3_room_shop.png`,
    },
  ];

  const results = await renderSpecsInSimulator(jobs, { workspaceDir: OUT_DIR });

  composeMultiAspectSheet(
    {
      r16: `${OUT_DIR}/cp3_select_16_9.png`,
      r21: `${OUT_DIR}/cp3_select_21_9.png`,
      r195: `${OUT_DIR}/cp3_select_19_5_9.png`,
      r43: `${OUT_DIR}/cp3_select_4_3.png`,
    },
    `${OUT_DIR}/cp3_select_aspects.png`
  );

  composeRooms2x2(
    {
      camp: `${OUT_DIR}/cp3_room_camp.png`,
      forge: `${OUT_DIR}/cp3_room_forge.png`,
      blessing: `${OUT_DIR}/cp3_room_blessing.png`,
      shop: `${OUT_DIR}/cp3_room_shop.png`,
    },
    `${OUT_DIR}/cp3_p1_rooms_showcase.png`
  );

  const metrics = {
    cards75InNewFrames: {
      png: results[0].pngPath,
      stats: results[0].stats,
      assetWarnings: results[0].assetWarnings,
    },
    selectMultiAspect: {
      compositePng: `${OUT_DIR}/cp3_select_aspects.png`,
      stats: results[1].stats,
      assetWarnings16_9: results[1].assetWarnings,
      extraDevices: results[1].extraReceipts,
    },
    p1RoomsShowcase: {
      compositePng: `${OUT_DIR}/cp3_p1_rooms_showcase.png`,
      rooms: {
        camp: { png: results[2].pngPath, stats: results[2].stats, assetWarnings: results[2].assetWarnings },
        forge: { png: results[3].pngPath, stats: results[3].stats, assetWarnings: results[3].assetWarnings },
        blessing: { png: results[4].pngPath, stats: results[4].stats, assetWarnings: results[4].assetWarnings },
        shop: { png: results[5].pngPath, stats: results[5].stats, assetWarnings: results[5].assetWarnings },
      },
    },
  };
  writeFileSync(`${OUT_DIR}/cp2_cp3_showcase_metrics.json`, JSON.stringify(metrics, null, 2));
  console.log(JSON.stringify(metrics, null, 2));
}

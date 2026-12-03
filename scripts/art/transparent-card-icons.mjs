// Authoritative 75-card transparent foreground Traveler Geo (Ironclad) native icons
// recovered from FurinyaDev/Slay-the-Heavens-Fork-A@70141cebad49493c956143157ed869de987097e1
// (experiments/traveler-card-icons-a/), compiled directly to 120x82 native coordinates,
// plus generalized multi-character pack validation and aggregation (e.g. Defect/Ineffa).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const transparentCardIconsPath = 'art/cards/traveler-geo-transparent/native-icons-120x82.json';
export const defectTransparentCardIconsPath = 'art/cards/defect-ineffa-transparent/native-icons-120x82.json';
export const transparentCardIconsProfile = 'transparent-icons-120x82-v1';
export const transparentCardIconsCanvas = Object.freeze([120, 82]);
export const transparentCardIconsSourceRepo = 'FurinyaDev/Slay-the-Heavens-Fork-A';
export const transparentCardIconsSourceCommit = '70141cebad49493c956143157ed869de987097e1';
const maxControlsPerCard = 60;
const isSha256 = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isNonEmptyString = value => typeof value === 'string' && value.trim().length > 0;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

const defectStarterCards = Object.freeze([
  ['strike_blue', 'attack'],
  ['defend_blue', 'skill'],
  ['zap', 'skill'],
  ['dualcast', 'skill'],
]);

function projectedVertices(row) {
  const [image, x, y, w, h, p, q, , , , , sx, sy, z, , , , , rx, ry, masked] = row;
  const rad = Math.PI / 180;
  const A = rx * rad, B = ry * rad, C = z * rad;
  const ax = Math.cos(A), bx = Math.sin(A);
  const ay = Math.cos(B), by = Math.sin(B);
  const az = Math.cos(C), bz = Math.sin(C);
  const m = ay * az + by * bx * bz, n = -ay * bz + by * bx * az, o = ax * bz, p2 = ax * az;
  const pts = masked
    ? [[w / 2, 0], [w, 0], [w / 2, h]]
    : image === 100003
      ? [[0, 0], [w, 0], [w / 2, h]]
      : [[0, 0], [w, 0], [w, h], [0, h]];
  return pts.map(([a, b]) => {
    const ux = (a - p * w) * sx, uy = (b - q * h) * sy;
    return [x + m * ux + n * uy, y + o * ux + p2 * uy];
  });
}

function validateRow(row, id, index, halfW, halfH) {
  const at = `${id}[${index}]`;
  if (!Array.isArray(row) || row.length !== 21 || !row.every(n => typeof n === 'number' && Number.isFinite(n))) {
    throw Error('Malformed transparent icon native row: ' + at);
  }
  const [image, , , w, h, px, py, ax0, ay0, ax1, ay1, sx, sy, rz, r, g, b, a, rx, ry, masked] = row;
  if (![100001, 100002, 100003].includes(image)) throw Error('Unsupported transparent icon image ID: ' + at);
  if (w <= 0.02 || h <= 0.02 || w > 200 || h > 160) throw Error('Out-of-bounds transparent icon primitive size: ' + at);
  if ([px, py, ax0, ay0, ax1, ay1].some(v => v < 0 || v > 1)) throw Error('Invalid transparent icon anchor/pivot: ' + at);
  if (![-1, 1].includes(sx) || ![-1, 1].includes(sy)) throw Error('Invalid transparent icon scale: ' + at);
  if (Math.abs(rz) > 180 || Math.abs(rx) > 78 || Math.abs(ry) > 78 || rx * ry !== 0) {
    throw Error('Invalid transparent icon single-axis rotation: ' + at);
  }
  if ([r, g, b, a].some(v => !Number.isInteger(v) || v < 0 || v > 255) || a < 245) {
    throw Error('Invalid transparent icon RGBA: ' + at);
  }
  if ((masked !== 0 && masked !== 1) || (masked === 1 && image !== 100003)) {
    throw Error('Invalid transparent icon half-triangle mask: ' + at);
  }
  // Transparent foregrounds must never embed an opaque full-canvas backing plate.
  if (image === 100001 && w >= halfW * 1.9 && h >= halfH * 1.9) {
    throw Error('Opaque backing plate is forbidden in transparent card icons: ' + at);
  }
  for (const [vx, vy] of projectedVertices(row)) {
    if (Math.abs(vx) > halfW + 0.002 || Math.abs(vy) > halfH + 0.002) {
      throw Error(`Projected transparent icon vertex leaves ${halfW * 2}x${halfH * 2} canvas: ${at}`);
    }
  }
}

export function expectedTravelerGeoCardRoster(root = process.cwd()) {
  const data = JSON.parse(readFileSync(join(root, 'data/cards.json'), 'utf8'));
  const byId = new Map(data.cards.map(card => [card.id, card]));
  const ordered = [
    ...new Set([
      ...data.starter_deck.cards,
      ...data.sourcePools.src.common,
      ...data.sourcePools.src.uncommon,
      ...data.sourcePools.src.rare,
    ]),
  ];
  if (ordered.length !== 75) throw Error('Expected exactly 75 playable Traveler Geo cards');
  return Object.fromEntries(ordered.map(id => {
    const card = byId.get(id);
    if (!card || !['attack', 'skill', 'power'].includes(card.type)) {
      throw Error('Invalid Traveler Geo playable card in roster: ' + id);
    }
    return [id, card.type];
  }));
}

export function expectedDefectCardRoster(root = process.cwd()) {
  const source = readFileSync(join(root, 'src/lua/abyss_class_card_pools.lua'), 'utf8').replaceAll('\r\n', '\n');
  const match = source.match(/\bdefect\s*=\s*\{([\s\S]*?)\n\s*\},/);
  if (!match) throw Error('Missing defect pool in src/lua/abyss_class_card_pools.lua');
  const entries = new Map();
  for (const [id, type] of defectStarterCards) entries.set(id, type);
  let poolCount = 0;
  for (const rawLine of match[1].split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('--')) continue;
    const row = line.match(/^\{"([a-z0-9_]+)","[^"]+","[^"]+","(common|uncommon|rare)","(attack|skill|power)",(true|false)\},?$/);
    if (!row) throw Error('Malformed defect pool row in abyss_class_card_pools.lua: ' + line);
    const [, id, , type] = row;
    if (entries.has(id)) throw Error('Duplicate Defect card ID in roster: ' + id);
    entries.set(id, type);
    poolCount++;
  }
  if (poolCount !== 71 || entries.size !== 75) {
    throw Error(`Expected 71 Defect pool cards + 4 starter cards = 75, got ${poolCount} pool / ${entries.size} total`);
  }
  const travelerRoster = expectedTravelerGeoCardRoster(root);
  for (const id of entries.keys()) {
    if (Object.hasOwn(travelerRoster, id)) {
      throw Error('Defect card roster collides with Traveler Geo card ID: ' + id);
    }
  }
  return Object.fromEntries(entries);
}

export function validateTransparentCardIconsPack(pack, expectedTypes, options = {}) {
  if (!pack || typeof pack !== 'object' || Array.isArray(pack)) throw Error('Invalid transparent card icons pack');
  const provenance = options.provenance ?? options;
  const expectedRepo = provenance.sourceRepo !== undefined ? provenance.sourceRepo : transparentCardIconsSourceRepo;
  const expectedCommit = provenance.sourceCommit !== undefined ? provenance.sourceCommit : transparentCardIconsSourceCommit;
  const expectedIds = Object.keys(expectedTypes).sort();
  const expectedCount = expectedIds.length;
  const rosterLabel = options.rosterLabel ?? `${expectedCount} Traveler Geo cards`;
  const repoMatches = expectedRepo === null ? isNonEmptyString(pack.sourceRepo) : pack.sourceRepo === expectedRepo;
  const commitMatches = expectedCommit === null ? isNonEmptyString(pack.sourceCommit) : pack.sourceCommit === expectedCommit;
  if (pack.schemaVersion !== 1 || pack.renderProfile !== transparentCardIconsProfile
    || !repoMatches || !commitMatches
    || !Array.isArray(pack.canvas) || pack.canvas[0] !== 120 || pack.canvas[1] !== 82
    || pack.transparentForeground !== true || pack.cardCount !== expectedCount
    || !pack.cards || typeof pack.cards !== 'object' || Array.isArray(pack.cards)) {
    throw Error('Transparent card icons pack header mismatch');
  }
  const actualIds = Object.keys(pack.cards).sort();
  if (JSON.stringify(actualIds) !== JSON.stringify(expectedIds)) {
    throw Error(`Transparent card icons ID inventory differs from the ${rosterLabel}`);
  }
  const [halfW, halfH] = [pack.canvas[0] / 2, pack.canvas[1] / 2];
  const seenGeometry = new Set();
  let maxShapes = 0, totalShapes = 0, totalMasked = 0;
  for (const id of expectedIds) {
    const entry = pack.cards[id];
    if (!entry || typeof entry !== 'object' || entry.cardId !== id || entry.type !== expectedTypes[id]
      || !isSha256(entry.sourceAssetSha256) || !isSha256(entry.geometrySha256)
      || !Array.isArray(entry.rows) || entry.rows.length < 1 || entry.rows.length > maxControlsPerCard) {
      throw Error('Invalid transparent card icon entry: ' + id);
    }
    let masked = 0;
    for (const [i, row] of entry.rows.entries()) {
      validateRow(row, id, i, halfW, halfH);
      masked += row[20];
    }
    if (entry.maskedCount !== masked) throw Error('Transparent card icon maskedCount mismatch: ' + id);
    const actualGeometrySha = sha256(JSON.stringify(entry.rows));
    if (entry.geometrySha256 !== actualGeometrySha) throw Error('Transparent card icon geometry hash mismatch: ' + id);
    if (seenGeometry.has(actualGeometrySha)) throw Error('Duplicate transparent card icon geometry: ' + id);
    seenGeometry.add(actualGeometrySha);
    maxShapes = Math.max(maxShapes, entry.rows.length);
    totalShapes += entry.rows.length;
    totalMasked += masked;
  }
  return { pack, maxShapes, totalShapes, totalMasked };
}

export function loadTransparentCardIconsPack(root = process.cwd()) {
  const bytes = readFileSync(join(root, transparentCardIconsPath), 'utf8').replaceAll('\r\n', '\n');
  const pack = JSON.parse(bytes);
  const expectedTypes = expectedTravelerGeoCardRoster(root);
  const summary = validateTransparentCardIconsPack(pack, expectedTypes);
  return { ...summary, sha256: sha256(bytes), bytes: Buffer.byteLength(bytes, 'utf8') };
}

export function loadDefectTransparentCardIconsPack(root = process.cwd(), { provenance } = {}) {
  const bytes = readFileSync(join(root, defectTransparentCardIconsPath), 'utf8').replaceAll('\r\n', '\n');
  const pack = JSON.parse(bytes);
  const expectedTypes = expectedDefectCardRoster(root);
  const summary = validateTransparentCardIconsPack(pack, expectedTypes, {
    provenance: provenance ?? { sourceRepo: null, sourceCommit: null },
    rosterLabel: '75 Defect cards',
  });
  return { ...summary, sha256: sha256(bytes), bytes: Buffer.byteLength(bytes, 'utf8') };
}

export function transparentCardIconSourceInputs({ root = process.cwd(), includeDefect = false } = {}) {
  const inputs = [transparentCardIconsPath];
  if (includeDefect && existsSync(join(root, defectTransparentCardIconsPath))) {
    inputs.push(defectTransparentCardIconsPath);
  }
  return inputs;
}

function toRuntimeAsset(id, entry) {
  return {
    cardId: id,
    runtime: true,
    renderProfile: transparentCardIconsProfile,
    canvas: [...transparentCardIconsCanvas],
    transparentForeground: true,
    sourceAssetSha256: entry.sourceAssetSha256,
    geometrySha256: entry.geometrySha256,
    count: entry.rows.length,
    maskedCount: entry.maskedCount,
    rows: entry.rows,
  };
}

export function prepareTransparentCardIconAssets({ root = process.cwd(), includeDefect = false, defectProvenance } = {}) {
  const packs = [loadTransparentCardIconsPack(root).pack];
  if (includeDefect && existsSync(join(root, defectTransparentCardIconsPath))) {
    packs.push(loadDefectTransparentCardIconsPack(root, { provenance: defectProvenance }).pack);
  }
  const assets = {};
  const seenGeometry = new Set();
  for (const pack of packs) {
    for (const id of Object.keys(pack.cards).sort()) {
      const entry = pack.cards[id];
      if (Object.hasOwn(assets, id)) {
        throw Error('Cross-pack duplicate transparent card icon ID: ' + id);
      }
      if (seenGeometry.has(entry.geometrySha256)) {
        throw Error('Cross-pack duplicate transparent card icon geometry: ' + id);
      }
      seenGeometry.add(entry.geometrySha256);
      assets[id] = toRuntimeAsset(id, entry);
    }
  }
  return assets;
}

export function transparentCardIconsRuntimeInventory({ assetCount = 75, maxShapes = 59 } = {}) {
  const maxGroupsPerPool = Math.ceil(maxShapes / 60);
  return {
    renderProfile: transparentCardIconsProfile,
    canvas: [...transparentCardIconsCanvas],
    transparentForeground: true,
    assetCount,
    maxLivePools: 10,
    maxShapesPerPool: maxShapes,
    maxGroupsPerPool,
    peakDynamicControls: 10 * (maxShapes + maxGroupsPerPool),
    maxCreatesPerUpdate: 64,
    measurement: 'offline-allocation-bound-not-official-load',
    officialImport: 'not_run',
    devices: 'not_run',
  };
}

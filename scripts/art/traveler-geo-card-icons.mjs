// Validated production loader for the 75 Owner-approved Geo Traveler transparent card icons.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

export const travelerGeoCardIconsPath = 'data/art/traveler-geo-card-icons.json';
export const approvedGeoCardAnchors = Object.freeze({
  barricade: Object.freeze({sourceAssetSha256: '109adea28844b6d7198563d8e6a9906a8c0de29a4b884a3f4f9be221090a3ce5', iconCount: 51, maskedCount: 8}),
  cleave: Object.freeze({sourceAssetSha256: 'd5517056df543cc5b79db6d7a47fb0261d82680e20e2013d649e7c65b557c49f', iconCount: 59, maskedCount: 22}),
  defend: Object.freeze({sourceAssetSha256: '337ee862ca3ee18eaf351a2704eadf90e8b60277952fee92ca80b9f337a34a6a', iconCount: 49, maskedCount: 2}),
  flame_barrier: Object.freeze({sourceAssetSha256: 'd804655549ee4af40a302c03e4a31d1efef10afb72582e9c0e3d06ffc3bb2280', iconCount: 54, maskedCount: 2}),
  shrug_it_off: Object.freeze({sourceAssetSha256: 'af6cd34fc2b18ce5cc3baf83fa5dc6bbea76b4414698792de28dd313f0026440', iconCount: 48, maskedCount: 4}),
  strike: Object.freeze({sourceAssetSha256: 'a076963c0b30d3d57772e163d79942a6019eba0fe76fd13651e0d6b74f3dedaf', iconCount: 35, maskedCount: 2}),
});

const allowedImages = new Set([100001, 100002, 100003]);
const shaPattern = /^[a-f0-9]{64}$/;

function validateRow(row, id) {
  if (!Array.isArray(row) || row.length !== 21 || row.some(v => typeof v !== 'number' || !Number.isFinite(v)))
    throw Error(`Invalid Geo card icon row: ${id}`);
  const [image, , , w, h, px, py, ax1, ay1, ax2, ay2, sx, sy, rz, r, g, b, a, rx, ry, mask] = row;
  if (!allowedImages.has(image) || !(w > 0.02 && h > 0.02 && w <= 200 && h <= 160))
    throw Error(`Invalid Geo card icon geometry: ${id}`);
  if ([px, py, ax1, ay1, ax2, ay2].some(v => v < 0 || v > 1) || ![1, -1].includes(sx) || ![1, -1].includes(sy))
    throw Error(`Invalid Geo card icon transform: ${id}`);
  if (rz < -180 || rz > 180 || Math.abs(rx) > 78 || Math.abs(ry) > 78 || rx * ry !== 0)
    throw Error(`Invalid Geo card icon rotation: ${id}`);
  if ([r, g, b, a].some(v => !Number.isInteger(v) || v < 0 || v > 255) || a <= 0)
    throw Error(`Invalid Geo card icon colour: ${id}`);
  if ((mask !== 0 && mask !== 1) || (mask === 1 && image !== 100003))
    throw Error(`Invalid Geo card icon mask: ${id}`);
}

export function validateTravelerGeoCardIcons(pack, expectedCards) {
  if (pack?.schemaVersion !== 1 || pack.renderProfile !== 'geo-icon-v1'
    || JSON.stringify(pack.canvas) !== '[144,64]' || pack.cardCount !== expectedCards.length)
    throw Error('Invalid Geo Traveler card icon pack header');
  const expectedById = new Map(expectedCards.map(card => [card.id, card]));
  const ids = Object.keys(pack.cards ?? {}).sort();
  if (JSON.stringify(ids) !== JSON.stringify([...expectedById.keys()].sort()))
    throw Error('Geo Traveler card icon inventory mismatch');
  let total = 0, maskedTotal = 0, max = 0, min = Infinity;
  for (const id of ids) {
    const entry = pack.cards[id], expected = expectedById.get(id);
    if (entry?.id !== id || entry.type !== expected.type || !shaPattern.test(entry.sourceAssetSha256 ?? '')
      || !Array.isArray(entry.rows) || entry.rows.length < 1 || entry.rows.length > 60)
      throw Error(`Invalid Geo Traveler card icon entry: ${id}`);
    let masked = 0;
    for (const row of entry.rows) {
      validateRow(row, id);
      if (row[20] === 1) masked++;
    }
    if (entry.usesMask !== (masked > 0)) throw Error(`Geo Traveler card icon usesMask mismatch: ${id}`);
    const anchor = approvedGeoCardAnchors[id];
    if (anchor && (entry.sourceAssetSha256 !== anchor.sourceAssetSha256
      || entry.rows.length !== anchor.iconCount || masked !== anchor.maskedCount))
      throw Error(`Approved Geo card anchor mismatch: ${id}`);
    total += entry.rows.length;
    maskedTotal += masked;
    max = Math.max(max, entry.rows.length);
    min = Math.min(min, entry.rows.length);
  }
  if (pack.totalControls !== total || pack.maskedControls !== maskedTotal
    || pack.maxControlsPerCard !== max || pack.minControlsPerCard !== min)
    throw Error('Geo Traveler card icon summary metrics mismatch');
  return pack;
}

export function loadTravelerGeoCardIcons(root = process.cwd()) {
  const expectedCards = JSON.parse(readFileSync(join(root, 'data/cards.json'), 'utf8')).cards
    .filter(card => !['status', 'curse'].includes(card.type));
  if (expectedCards.length !== 75) throw Error('Expected 75 Geo Traveler profession cards');
  const pack = JSON.parse(readFileSync(join(root, travelerGeoCardIconsPath), 'utf8'));
  return validateTravelerGeoCardIcons(pack, expectedCards);
}

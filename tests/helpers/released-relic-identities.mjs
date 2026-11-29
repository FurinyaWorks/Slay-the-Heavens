import assert from 'node:assert/strict';

// Exact #949/55d6396c source labels; frozen independent vectors stay unchanged.
const renamed = new Map([['Gambling Chip', 'Tactical Badge'], ['SlaversCollar', 'ArenaCollar']]);
export const currentRelicId = id => renamed.get(id) ?? id;
export const currentRelicIds = ids => ids.map(currentRelicId);

export function preReleasedClassRelicCatalog(source) {
  let prior = source.replaceAll('\r\n', '\n');
  for (const [before, current] of renamed) {
    const token = JSON.stringify(current);
    // One queue value and one gate key in each of the three class catalogs.
    assert.equal(prior.split(token).length, 7, `exact released class relic count: ${current}`);
    assert(!prior.includes(JSON.stringify(before)), `retired class relic identity: ${before}`);
    prior = prior.replaceAll(token, JSON.stringify(before));
  }
  return prior;
}

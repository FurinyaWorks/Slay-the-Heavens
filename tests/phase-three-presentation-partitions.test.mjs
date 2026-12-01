import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('raw presentation slices cover the entire four-class matrix and are discovered by the raw runner', () => {
  const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  const p = JSON.parse(read('tests/fixtures/phase-three-presentation-partitions.json'));
  const discovered = readdirSync('tests/lua').filter(file => file.endsWith('.lua')).sort().map(file => `tests/lua/${file}`);
  const covered = [];
  for (const [index, part] of p.slices.entries()) {
    assert(discovered.includes(part.path), 'the ordinary raw Lua runner must discover every slice');
    if (index) assert.equal(read(part.path), `assert(loadfile('${p.entry}'))(${part.first},${part.last})\n`);
    covered.push(...Array.from({ length: part.last - part.first + 1 }, (_, i) => part.first + i));
  }
  assert.deepEqual(covered, Array.from({ length: 12 }, (_, i) => i + 1));
});

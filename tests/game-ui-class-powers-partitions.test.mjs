import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(path,'utf8').replaceAll('\r\n','\n');
const partitions = JSON.parse(read('tests/fixtures/game-ui-class-powers-partitions.json'));

test('class power raw partitions cover every matrix case once and are discovered by the raw runner', () => {
  const rawFiles = readdirSync('tests/lua').filter(name => name.endsWith('.lua'));
  const covered = [];
  for (const [index, part] of partitions.slices.entries()) {
    assert.ok(rawFiles.includes(part.path.replace('tests/lua/', '')), 'the raw runner discovers every partition');
    if (index) assert.equal(read(part.path), `assert(loadfile("${partitions.entry}"))(${part.first},${part.last})\n`);
    for (let group = part.first; group <= part.last; group++) covered.push(group);
  }
  assert.deepEqual(covered, Array.from({ length: 30 }, (_, index) => index + 1));
  const runner = read('scripts/test-lua.mjs');
  assert.match(runner, /readdirSync\('tests\/lua'\)/);
  assert.match(runner, /filter\(file => file\.endsWith\('\.lua'\)\)/);
});

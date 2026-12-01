import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runLua } from '../scripts/test-lua.mjs';

test('all 12 source-input groups execute across the three card-input slice fixtures', () => {
  const seen = [];
  for (const [file, first, last] of [['card_input_port.lua', 1, 6], ['card_input_port_slice_2.lua', 7, 10],
    ['card_input_port_slice_3.lua', 11, 12]]) {
    assert.equal(readFileSync(`tests/lua/${file}`, 'utf8').trim(),
      `dofile('tests/lua/support/card_input_port_cases.lua')(${first},${last})`);
    const result = runLua(`tests/lua/${file}`, { timeout: 30000 });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const actual = [...result.stdout.matchAll(/^PASS source card input (.+)$/gm)].map(match => match[1]);
    assert.equal(actual.length, last - first + 1);
    seen.push(...actual);
  }
  assert.equal(seen.length, 12);
});

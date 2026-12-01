import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { shardLuaScripts } from '../scripts/test-lua.mjs';

const semanticFile = 'tests/lua/phase_four_presentation.lua';
const renderFile = 'tests/lua/phase_four_presentation_render.lua';

test('phase-four presentation keeps both fixtures discovered and scheduled once', () => {
  const discovered = readdirSync('tests/lua').filter(file => file.endsWith('.lua')).map(file => 'tests/lua/' + file);
  for (const file of [semanticFile, renderFile]) assert.ok(discovered.includes(file), 'missing discovered fixture: ' + file);
  const shards = Array.from({ length: 4 }, (_, i) => shardLuaScripts(discovered, (i + 1) + '/4')).flat();
  for (const file of [semanticFile, renderFile]) assert.equal(shards.filter(path => path === file).length, 1);
});

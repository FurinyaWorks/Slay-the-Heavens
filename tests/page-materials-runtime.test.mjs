import test from 'node:test';
import assert from 'node:assert/strict';
import {checkArchitecture} from '../scripts/check-architecture.mjs';
import {candidateScriptFiles, stagedPageMaterialModules} from '../scripts/native-candidate-scripts.mjs';
import {runLua} from '../scripts/test-lua.mjs';

const cases = {
  title: 'title publication, page switching and engine teardown dispatch',
  scenery: 'room scenery retires the departing page before mounting the next',
  cards: 'node cards reuse, replace and recycle the correct native roots',
  power: 'power tips trim the displayed prefix and recover an attached allocation failure',
  rewards: 'reward states and relic shapes mount, recycle and retire together',
  disabled: 'disabled binding preserves authored art without allocating native controls',
};

for (const [caseName, description] of Object.entries(cases)) {
  test(description, () => {
    const result = runLua('tests/lua/page_materials_runtime.lua', {caseName});
    assert.equal(result.status, 0, result.stderr || result.stdout);
  });
}

test('staged page materials stay outside the native package until callers are wired', () => {
  const staged = new Set(stagedPageMaterialModules);
  const {edges, nodes} = checkArchitecture();
  for (const name of staged) assert.ok(nodes.includes(name), name);
  assert.deepEqual(edges.filter(({from, to}) => staged.has(to) && !staged.has(from)), []);
  assert.deepEqual(candidateScriptFiles('src/lua', 'build/lua', []).filter(({name}) => staged.has(name)), []);
});

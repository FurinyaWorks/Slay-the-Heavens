import test from 'node:test';
import assert from 'node:assert/strict';
import {auditCardQualityBinding} from '../scripts/audit-native-candidate.mjs';
import {toLua} from '../scripts/build-lua-data.mjs';
import * as quality from '../scripts/card-quality-templates.mjs';

test('audit expects the packaged quality-off bytes, never the generated placeholder', () => {
  const readTemplate = () => assert.fail('disabled quality should not read templates');
  const expected = auditCardQualityBinding({}, {quality, toLua, readTemplate});
  assert.equal(expected.source, 'return {["enabled"]=false,["tiers"]=false}\n');
  assert.notEqual(expected.source, quality.cardQualityBindingSource());
  assert.deepEqual(expected.runtimeTemplates, []);
});

function enabledFixture() {
  const browserQuality = Object.fromEntries(['A', 'B', 'C'].map(tier =>
    [tier, Array.from({length: 5}, (_, n) => ({name: n === 0 ? 'SharedFrame' : 'Browser' + tier + n, role: 'part' + n}))]));
  const names = [...new Set([...quality.qualityNames, ...Object.values(browserQuality).flat().map(({name}) => name)])];
  const templates = [...names, 'UnrelatedTemplate'].map(name => ({name, children: [{}]}));
  const readbacks = templates.map((template, n) => ({template, templateIndex: 1470123400 + n}));
  const templateIndices = Object.fromEntries(readbacks.slice(0, -1).map(({template, templateIndex}) => [template.name, templateIndex]));
  const receipt = {cardQuality: {templateIndices}};
  const options = {
    quality, toLua, templates, browserQuality, readbacks: readbacks.slice(-1),
    readTemplate: name => readbacks.find(row => row.template.name === name),
  };
  return {receipt, options, names, readbacks};
}

test('audit reconstructs the exact enabled binding using pinned slots and read-back material IDs', () => {
  const {receipt, options, names, readbacks} = enabledFixture();
  const {source, runtimeTemplates} = auditCardQualityBinding(receipt, options);
  const {templateIndices} = receipt.cardQuality;
  const occupied = readbacks.map(({templateIndex}) => templateIndex);
  const tiers = quality.bindCardQuality(templateIndices, occupied, options.templates);
  const browser = quality.bindBrowserQuality(options.browserQuality, templateIndices, occupied, options.templates);
  assert.equal(source, 'return ' + toLua({enabled: true, tiers, browser}) + '\n');
  assert.deepEqual(runtimeTemplates.map(({template}) => template.name), names);
});

test('audit rejects missing, forged, extra, and aliased quality bindings', () => {
  const name = quality.qualityNames[0];
  for (const corrupt of [
    ({receipt}) => { delete receipt.cardQuality.templateIndices[name]; },
    ({receipt}) => { receipt.cardQuality.templateIndices[name] += 1; },
    ({receipt}) => { receipt.cardQuality.templateIndices.UnrelatedTemplate = 1470123440; },
    ({receipt}) => { receipt.cardQuality = null; },
    ({options}) => { options.readTemplate = () => undefined; },
    ({options, readbacks}) => { options.readbacks[0].templateIndex = readbacks[0].templateIndex; },
  ]) {
    const fixture = enabledFixture();
    corrupt(fixture);
    assert.throws(() => auditCardQualityBinding(fixture.receipt, fixture.options), /inventory|readback|aliased/);
  }
});

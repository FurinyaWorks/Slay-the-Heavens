// Single-Track Build, DAG, Capacity, Exclusion & Packing Verification Suite.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { compileReborn, runExclusionAudit } from '../scripts/compile.mjs';
import { checkDag } from '../scripts/check-dag.mjs';
import { packRebornLua } from '../scripts/pack-lua.mjs';
import { buildRebornBundle } from '../scripts/build-bundle.mjs';
import { assertNativeUiCapacity } from '../src/ui/spec.mjs';
import { auditGuidance } from '../scripts/check-agent-guidance.mjs';

const ROOT = resolve(import.meta.dirname, '..');

test('default bundle build (ineffa-character=false): content, UI capacity, DAG, packing & exclusion', () => {
  const receipt = buildRebornBundle({ ineffaCharacter: false, saveEnabled: false, outDir: 'build/reborn' });

  assert.equal(receipt.profile.ineffaCharacter, false);
  assert.equal(receipt.content.cards, 132);
  assert.deepEqual(receipt.content.cardsByClass, { ironclad: 75, colorless: 39, status: 5, curse: 13 });
  assert.equal(receipt.content.enemies, 60);
  assert.equal(receipt.content.refinedArtMonsters, 42);
  assert.equal(receipt.content.relics, 150);
  assert.equal(receipt.content.potions, 33);
  assert.equal(receipt.content.events, 49);
  assert.equal(receipt.content.achievements, 16);
  assert.equal(receipt.content.acts, 3);

  assert.ok(receipt.ui.S <= 12, `Static shell S=${receipt.ui.S} exceeds 12`);
  assert.ok(receipt.ui.maxDirectChildren <= 60, `maxDirectChildren=${receipt.ui.maxDirectChildren} exceeds 60`);
  assert.equal(receipt.ui.assertNativeUiCapacity, 'PASS');

  assert.equal(receipt.dagCheck.ok, true);
  assert.equal(receipt.dagCheck.cycles, 0);
  assert.equal(receipt.dagCheck.violations, 0);

  assert.equal(receipt.exclusionAudit.passed, true);
  assert.equal(receipt.lua.moduleCount, 39);
  assert.ok(!existsSync(join(ROOT, 'build/reborn/bundle/lua/platform/mock_host.lua')), 'mock_host.lua must be excluded from bundle');

  // Re-verify emitted UI JSONs directly with assertNativeUiCapacity
  const gameUi = JSON.parse(readFileSync(join(ROOT, 'build/reborn/bundle/game-ui.json'), 'utf8'));
  const templates = JSON.parse(readFileSync(join(ROOT, 'build/reborn/bundle/game-ui-templates.json'), 'utf8'));
  assertNativeUiCapacity(gameUi);
  for (const tpl of templates) assertNativeUiCapacity(tpl);
});

test('dual bundle build (ineffa-character=true): enables Ineffa cards/relics/potions/art cleanly', () => {
  const receipt = buildRebornBundle({ ineffaCharacter: true, saveEnabled: false, outDir: 'build/reborn/ineffa' });

  assert.equal(receipt.profile.ineffaCharacter, true);
  assert.equal(receipt.content.cards, 207);
  assert.deepEqual(receipt.content.cardsByClass, { ironclad: 75, colorless: 39, status: 5, curse: 13, defect: 75 });
  assert.equal(receipt.content.relics, 159);
  assert.equal(receipt.content.potions, 36);
  assert.equal(receipt.content.achievements, 19);
  assert.equal(receipt.art.ineffaBattle133, 499);
  assert.equal(receipt.art.ineffaSelection, 1121);
  assert.equal(receipt.art.ineffaSlot, 84);

  assert.equal(receipt.dagCheck.ok, true);
  assert.equal(receipt.dagCheck.cycles, 0);
  assert.equal(receipt.exclusionAudit.passed, true);
});

test('exclusion audit rejects deferred leakage (negative test)', () => {
  assert.throws(
    () => runExclusionAudit([{ relPath: 'lua/content/data_cards.lua', content: 'return { silent = true }' }], { ineffaCharacter: true }),
    /Deferred feature leakage/,
  );
  assert.throws(
    () => runExclusionAudit([{ relPath: 'lua/content/data_cards.lua', content: 'return { cracked_core = true }' }], { ineffaCharacter: false }),
    /Deferred feature leakage/,
  );
});

test('DAG checker detects upward layer violation, cycle, deferred require, and forbidden deferred tokens (negative test)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'reborn-dag-neg-'));
  try {
    mkdirSync(join(dir, 'domain'), { recursive: true });
    mkdirSync(join(dir, 'ui'), { recursive: true });
    mkdirSync(join(dir, 'content'), { recursive: true });

    writeFileSync(join(dir, 'domain', 'a.lua'), [
      'local b = require("domain.b")',
      'local view = require("ui.bad")',
      'local function lazy() return require("domain.b") end',
      'local watcher = 1',
      'return { b = b, view = view, lazy = lazy, watcher = watcher }',
    ].join('\n'));
    writeFileSync(join(dir, 'domain', 'b.lua'), 'local a = require("domain.a")\nreturn { a = a }\n');
    writeFileSync(join(dir, 'ui', 'bad.lua'), 'return {}\n');

    const report = checkDag({ srcDir: dir, contentDir: join(dir, 'content') });
    assert.equal(report.ok, false);
    assert.ok(report.cycles.length >= 1, 'must detect cycle a <-> b');
    assert.ok(report.errors.some(e => e.includes('upward layer violation')), 'must detect domain -> ui upward violation');
    assert.ok(report.errors.some(e => e.includes('deferred require()')), 'must detect require() inside function');
    assert.ok(report.errors.some(e => e.includes("forbidden deferred identifier 'watcher'")), 'must detect deferred identifier');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('assertNativeUiCapacity rejects >60 direct children and fontSize < 14 (negative test)', () => {
  const tooMany = {
    name: 'bad',
    kind: 'container',
    children: Array.from({ length: 61 }, (_, i) => ({ name: `c${i}`, kind: 'image', image: 100001 })),
  };
  assert.throws(() => assertNativeUiCapacity(tooMany), /exceeds the platform limit of 60/);

  const tinyFont = {
    name: 'badFont',
    kind: 'container',
    children: [{ name: 't', kind: 'text', text: { content: 'x', fontSize: 12 } }],
  };
  assert.throws(() => assertNativeUiCapacity(tinyFont), /at least 14/);
});

test('packRebornLua minifies and preserves Lua 5.3 token identity while excluding mock_host.lua', () => {
  const tmpOut = mkdtempSync(join(tmpdir(), 'reborn-pack-'));
  try {
    const report = packRebornLua({
      srcDir: resolve(ROOT, 'src/lua'),
      contentDir: resolve(ROOT, 'build/reborn/lua/content'),
      outDir: tmpOut,
    });
    assert.equal(report.moduleCount, 39);
    assert.ok(report.packedBytes < report.rawBytes);
    assert.ok(!existsSync(join(tmpOut, 'platform/mock_host.lua')));
  } finally {
    rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('agent guidance audit stays clean with untouched AGENTS.md', () => {
  const result = auditGuidance(ROOT);
  assert.deepEqual(result.errors, []);
});

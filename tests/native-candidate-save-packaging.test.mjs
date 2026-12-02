import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { candidateScriptFiles } from '../scripts/native-candidate-scripts.mjs';
import { releaseBuildArgs } from '../scripts/release-notes.mjs';

const saveModules = ['abyss_run_codec', 'abyss_save_store', 'abyss_save_wire'];
const normalModules = ['abyss_theme', 'abyss_ui'];

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'abyss-save-packaging-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'src'), generated = join(root, 'build');
  mkdirSync(source);
  mkdirSync(generated);
  for (const name of ['abyss_ui', ...saveModules]) writeFileSync(join(source, name + '.lua'), 'return {}');
  writeFileSync(join(generated, 'abyss_theme.lua'), 'return {}');
  return { source, generated };
}

test('formal release omits the opt-in save modules and keeps shared modules', t => {
  const { source, generated } = fixture(t);
  const { options } = releaseBuildArgs(['base.gil', '--release-candidate']);
  const names = candidateScriptFiles(source, generated, ['abyss_theme'], options).map(row => row.name);
  assert.deepEqual(names, normalModules);
});

test('development and diagnostic candidates retain the opt-in save modules', t => {
  const { source, generated } = fixture(t);
  const { options } = releaseBuildArgs(['base.gil']);
  const expected = [...normalModules, ...saveModules].sort();
  assert.deepEqual(candidateScriptFiles(source, generated, ['abyss_theme'], options).map(row => row.name).sort(), expected);
  assert.deepEqual(candidateScriptFiles(source, generated, ['abyss_theme']).map(row => row.name).sort(), expected);
});

test('generated inputs cannot reintroduce a save module in a formal release', t => {
  const { source, generated } = fixture(t);
  rmSync(join(source, 'abyss_save_store.lua'));
  writeFileSync(join(generated, 'abyss_save_store.lua'), 'return {}');
  assert(candidateScriptFiles(source, generated, ['abyss_save_store']).some(row => row.name === 'abyss_save_store'));
  assert.throws(() => candidateScriptFiles(source, generated, ['abyss_save_store'], {releaseCandidate:true}),
    /Development save module cannot be generated for release: abyss_save_store/);
});

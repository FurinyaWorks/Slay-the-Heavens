import test from 'node:test';
import assert from 'node:assert/strict';
import { runLua } from '../scripts/test-lua.mjs';

test('title checks save admission, restores host bindings, and keeps a single discard owner', () => {
  const result = runLua('tests/lua/title_save_resume.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^TITLE_SAVE_RESUME_STORE_OBSERVER_PASS$/m);
  assert.match(result.stdout, /^TITLE_SAVE_RESUME_ADMISSION_PASS$/m);
  assert.match(result.stdout, /^TITLE_SAVE_RESUME_HISTORY_PASS$/m);
  assert.match(result.stdout, /^TITLE_SAVE_RESUME_SEED_PASS$/m);
});

test('discard keeps foreign, rejected and unowned bytes and clears an owned checkpoint once', () => {
  const result = runLua('tests/lua/title_save_ownership.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^TITLE_SAVE_OWNERSHIP_PASS$/m);
});

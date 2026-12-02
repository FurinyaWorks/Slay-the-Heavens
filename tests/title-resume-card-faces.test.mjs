import test from 'node:test';
import assert from 'node:assert/strict';
import { runLua } from '../scripts/test-lua.mjs';

test('title resume renders the real deck card face for Geo and Defect at A0 and A14', () => {
  const result = runLua('tests/lua/title_resume_card_faces.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  for (const id of ['geo-a0', 'defect-a0', 'geo-a14', 'defect-a14']) {
    assert.ok(result.stdout.split(/\r?\n/).includes('TITLE_RESUME_CARD_FACE_PASS ' + id));
  }
});

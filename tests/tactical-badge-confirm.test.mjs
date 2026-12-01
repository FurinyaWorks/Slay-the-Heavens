import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';

test('Tactical Badge chooseCard uid==0 confirm, actionQueue resume, discard and rollback contracts hold', () => {
    const result = runLua('tests/lua/tactical_badge_confirm.lua');
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /TACTICAL_BADGE_CONFIRM_PASS 7/);
});

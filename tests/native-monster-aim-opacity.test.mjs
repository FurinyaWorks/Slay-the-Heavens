import assert from 'node:assert/strict';
import test from 'node:test';
import {monsterEnabledLua} from './helpers/monster-enabled-ui.mjs';

const runLua=monsterEnabledLua();

test('enemy portraits compose aim, source opacity, and feedback across actor lifecycles',()=>{
 const result=runLua('tests/lua/support/native_monster_aim_opacity.lua');
 for (const line of result.stdout.split('\n').filter(line=>line.startsWith('DIM '))) console.log(line);
 assert.equal(result.status,0,result.stderr);
 assert.match(result.stdout,/MONSTER_AIM_OPACITY_PASS/);
});

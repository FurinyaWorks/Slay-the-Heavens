#!/usr/bin/env node
// Runs tests/domain/domain_suite.lua in isolated Fengari Lua 5.3 states against BOTH:
//   1. Default build:    ineffa-character=false (build/reborn/lua)
//   2. Dual-class build: ineffa-character=true  (build/reborn/ineffa/lua)

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const { lua, lauxlib, lualib, to_luastring } = require('fengari');

const ROOT = resolve(import.meta.dirname, '..', '..');
const SUITE_PATH = resolve(import.meta.dirname, 'domain_suite.lua');
const SUITE_SRC = readFileSync(SUITE_PATH, 'utf8');

function runVariant({ variant, contentDir, expectedMinPassed }) {
  if (!existsSync(contentDir)) {
    throw new Error(`Missing compiled content at ${contentDir}. Run npm run build:bundle first.`);
  }
  const t0 = performance.now();
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);

  const luaPath = `${contentDir.replaceAll('\\', '/')}/?.lua;${resolve(ROOT, 'src/lua').replaceAll('\\', '/')}/?.lua`;
  const setup = `package.path = ${JSON.stringify(luaPath)} .. ";" .. package.path\n`;

  const lines = [];
  lua.lua_pushjsfunction(L, state => {
    const n = lua.lua_gettop(state);
    const parts = [];
    for (let i = 1; i <= n; i++) {
      parts.push(lua.lua_tojsstring(state, i) ?? String(lua.lua_type(state, i)));
    }
    lines.push(parts.join('\t'));
    return 0;
  });
  lua.lua_setglobal(L, to_luastring('print'));

  const status = lauxlib.luaL_dostring(L, to_luastring(setup + SUITE_SRC));
  const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;
  if (status !== 0) {
    const err = lua.lua_tojsstring(L, -1);
    throw new Error(`[domain:${variant}] Lua error: ${err}\n${lines.join('\n')}`);
  }

  const summaryLine = lines.find(l => l.startsWith('RESULT:'));
  const m = /passed=(\d+)\s+failed=(\d+)/.exec(summaryLine ?? '');
  if (!m) {
    throw new Error(`[domain:${variant}] Missing RESULT line:\n${lines.join('\n')}`);
  }
  const passed = Number(m[1]);
  const failed = Number(m[2]);
  if (failed !== 0 || passed < expectedMinPassed) {
    throw new Error(`[domain:${variant}] Expected 0 failures and >=${expectedMinPassed} passed, got passed=${passed} failed=${failed}\n${lines.join('\n')}`);
  }
  console.log(`[reborn:domain] PASS (${variant}) | assertions=${passed}/${passed} | ${elapsedMs}ms`);
  return { variant, passed, failed, elapsedMs };
}

const r1 = runVariant({
  variant: 'default',
  contentDir: resolve(ROOT, 'build/reborn/lua'),
  expectedMinPassed: 344,
});
const r2 = runVariant({
  variant: 'dual',
  contentDir: resolve(ROOT, 'build/reborn/ineffa/lua'),
  expectedMinPassed: 353,
});
console.log(`[reborn:domain] ALL DOMAIN SUITES PASSED | total=${r1.passed + r2.passed}/${r1.passed + r2.passed} (default=${r1.passed}, dual=${r2.passed})`);

#!/usr/bin/env node
// Full-Product Paired Host Gate Runner for Project Reborn.
// Runs reborn/tools/full_host_suite.lua in isolated Fengari Lua 5.3 states against BOTH:
//   1. Default build:    ineffa-character=false (build/reborn)
//   2. Dual-class build: ineffa-character=true  (build/reborn/ineffa)
// Also validates DAG (check-dag.mjs) and packed Lua sizes (pack-lua.mjs) for both variants.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { checkDag } from '../../scripts/check-dag.mjs';
import { packRebornLua } from '../../scripts/pack-lua.mjs';

const require = createRequire(import.meta.url);
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');

const ROOT = resolve(import.meta.dirname, '..', '..');
const SUITE_PATH = resolve(import.meta.dirname, 'full_host_suite.lua');

const BASELINE = {
  combatTurn: { nativeCalls: 4433, propertyWrites: 12281, requireCalls: 1243 },
  idle300: { nativeCalls: 1500, propertyWrites: 6900, requireCalls: 900 },
};

function runSuiteVariant({ variant, contentDir, expectIneffa }) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);

  const tStart = performance.now();
  lua.lua_pushjsfunction(L, state => {
    lua.lua_pushnumber(state, performance.now() - tStart);
    return 1;
  });
  lua.lua_setglobal(L, to_luastring('REBORN_NOW_MS'));

  lua.lua_pushstring(L, to_luastring(variant));
  lua.lua_setglobal(L, to_luastring('REBORN_VARIANT'));

  lua.lua_pushboolean(L, expectIneffa);
  lua.lua_setglobal(L, to_luastring('REBORN_EXPECT_INEFFA'));

  const lines = [];
  lua.lua_pushjsfunction(L, state => {
    const n = lua.lua_gettop(state);
    const parts = [];
    for (let i = 1; i <= n; i++) {
      lauxlib.luaL_tolstring(state, i);
      parts.push(to_jsstring(lua.lua_tostring(state, -1)));
      lua.lua_pop(state, 1);
    }
    lines.push(parts.join('\t'));
    return 0;
  });
  lua.lua_setglobal(L, to_luastring('print'));

  const luaPath = `${contentDir.replaceAll('\\', '/')}/?.lua;${resolve(ROOT, 'src/lua').replaceAll('\\', '/')}/?.lua`;
  const setupCode = `package.path = ${JSON.stringify(luaPath)}`;
  if (lauxlib.luaL_dostring(L, to_luastring(setupCode)) !== lua.LUA_OK) {
    throw new Error(`Failed to set package.path: ${to_jsstring(lua.lua_tostring(L, -1))}`);
  }

  const suiteCode = readFileSync(SUITE_PATH, 'utf8');
  const status = lauxlib.luaL_dostring(L, to_luastring(suiteCode));
  if (status !== lua.LUA_OK) {
    const err = to_jsstring(lua.lua_tostring(L, -1));
    throw new Error(`[${variant}] Full host suite failed:\n${err}\n--- stdout ---\n${lines.join('\n')}`);
  }

  const joined = lines.join('\n');
  const beginMarker = 'FULL_HOST_GATE_JSON_BEGIN\n';
  const endMarker = '\nFULL_HOST_GATE_JSON_END';
  const start = joined.indexOf(beginMarker);
  const end = joined.indexOf(endMarker);
  if (start === -1 || end === -1 || end <= start) {
    throw new Error(`[${variant}] Missing FULL_HOST_GATE_JSON markers:\n${joined}`);
  }
  return JSON.parse(joined.slice(start + beginMarker.length, end));
}

function pctDelta(val, base) {
  if (!base) return 'N/A';
  const pct = ((val - base) / base) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

function printVariantReport(r, dag, pack) {
  console.log(`\n==================== [FULL PRODUCT: ${r.variant.toUpperCase()}] ineffa=${r.ineffaEnabled} ====================`);
  console.log(
    `Definition: S=${r.definition.S} | T=${r.definition.T} | D=S+T=${r.definition.D} | templates=${r.definition.templateCount}`,
  );
  console.log(
    `DAG Check:  ${dag.ok ? 'PASS' : 'FAIL'} (modules=${dag.moduleCount}, edges=${dag.edgeCount}, cycles=${dag.cycles.length}, violations=${dag.errors.length})`,
  );
  console.log(
    `Packed Lua: ${pack.moduleCount} modules | raw=${pack.rawBytes} B (${(pack.rawBytes / 1024).toFixed(1)} KB) -> packed=${pack.packedBytes} B (${(pack.packedBytes / 1024).toFixed(1)} KB) | saved=${pack.savingsPct}%`,
  );

  console.log('\n-- Core Screens --');
  const cb = r.coldBootTitle;
  console.log(
    `  Cold Boot + Title : live=${cb.live} peak=${cb.peak} | native=${cb.nativeCalls} writes=${cb.propertyWrites} req=${cb.requireCalls} (loads=${cb.moduleLoads}) | ${cb.wallMs}ms`,
  );
  const csg = r.pages.charSelectGeo;
  console.log(
    `  CharSelect (Geo)  : live=${csg.live} peak=${csg.peak} | native=${csg.nativeCalls} writes=${csg.propertyWrites} req=${csg.requireCalls} | ${csg.wallMs}ms`,
  );
  const csi = r.pages.charSelectIneffa;
  if (csi.rejected) {
    console.log(`  CharSelect (Inef) : REJECTED (${csi.reason})`);
  } else {
    console.log(
      `  CharSelect (Inef) : live=${csi.live} peak=${csi.peak} | native=${csi.nativeCalls} writes=${csi.propertyWrites} req=${csi.requireCalls} | ${csi.wallMs}ms`,
    );
  }
  const mp = r.pages.mapAct1;
  console.log(
    `  PageMap (Act 1)   : live=${mp.live} peak=${mp.peak} | native=${mp.nativeCalls} writes=${mp.propertyWrites} req=${mp.requireCalls}`,
  );
  const bs = r.pages.battleStandard;
  console.log(
    `  PageBattle (std)  : live=${bs.live} peak=${bs.peak} | native=${bs.nativeCalls} writes=${bs.propertyWrites} req=${bs.requireCalls}`,
  );

  console.log('\n-- High-Pressure Combat (10-Card Hand, 3 Enemies, Tiers A/B/C, Live Switch + OOM Rollback) --');
  for (const [k, hp] of Object.entries(r.highPressure)) {
    console.log(
      `  ${k.padEnd(20)} | TierA L=${hp.tierA.live} (w/VFX=${hp.tierA.liveWithVfx}, P=${hp.tierA.peak}) | TierB L=${hp.tierB.live} (P=${hp.tierB.peak}) | TierC L=${hp.tierC.live} (P=${hp.tierC.peak}) | A-rt=${hp.roundtripA} | rollbackL=${hp.rollbackRestoredLive}`,
    );
  }

  console.log('\n-- Paired Benchmarks (vs Baseline) --');
  const ct = r.benchmarks.combatTurn;
  console.log(
    `  combat-turn : native=${ct.nativeCalls} (${pctDelta(ct.nativeCalls, BASELINE.combatTurn.nativeCalls)} vs 4,433) | writes=${ct.propertyWrites} (${pctDelta(ct.propertyWrites, BASELINE.combatTurn.propertyWrites)} vs 12,281) | req=${ct.requireCalls} (${pctDelta(ct.requireCalls, BASELINE.combatTurn.requireCalls)} vs 1,243) | ${ct.wallMs}ms`,
  );
  const id = r.benchmarks.idle300;
  console.log(
    `  idle-300    : native=${id.nativeCalls} (${pctDelta(id.nativeCalls, BASELINE.idle300.nativeCalls)} vs 1,500) | writes=${id.propertyWrites} (${pctDelta(id.propertyWrites, BASELINE.idle300.propertyWrites)} vs 6,900) | req=${id.requireCalls} (${pctDelta(id.requireCalls, BASELINE.idle300.requireCalls)} vs 900) | ${id.wallMs}ms`,
  );

  console.log('\n-- Full Room Flow (PageNode) & Overlays --');
  const rm = r.rooms;
  console.log(
    `  Rewards  : peak=${rm.rewards.peak} | goldAfter=${rm.rewards.goldAfter}, relics=${rm.rewards.relicsAfter}, deck=${rm.rewards.deckAfter}`,
  );
  console.log(
    `  Shop     : peak=${rm.shop.peak} | goldAfter=${rm.shop.goldAfter}, relics=${rm.shop.relicsAfter}, deck=${rm.shop.deckAfter}`,
  );
  console.log(
    `  Campfire : peak=${rm.camp.peak} | restHP=${rm.camp.hpBeforeRest}->${rm.camp.hpAfterRest}, smithed=${rm.camp.smithedCardId}`,
  );
  console.log(
    `  Event    : peak=${rm.event.peak} | Treasure: peak=${rm.treasure.peak} (relicsAfter=${rm.treasure.relicsAfter})`,
  );
  const ov = r.overlays;
  console.log(
    `  Deck Browser  : pre=${ov.deckBrowser.preLive} -> open=${ov.deckBrowser.openLive} (+${ov.deckBrowser.deltaControls}) -> close=${ov.deckBrowser.postCloseLive} (ZERO retention)`,
  );
  console.log(
    `  Relic Gallery : pre=${ov.relicGallery.preLive} -> open=${ov.relicGallery.openLive} (+${ov.relicGallery.deltaControls}) -> close=${ov.relicGallery.postCloseLive} (owned=${ov.relicGallery.ownedRelics}, ZERO retention)`,
  );
  console.log(
    `  Pause+Settings: pre=${ov.pauseAndSettings.preLive} -> open=${ov.pauseAndSettings.openLive} (+${ov.pauseAndSettings.deltaControls}) -> close=${ov.pauseAndSettings.postCloseLive} (ZERO Title mount, ZERO retention)`,
  );

  console.log('\n-- Acts 1->2->3 & BGM Track Matrix --');
  const ab = r.actsAndBgm;
  console.log(
    `  Act 2 Map live=${ab.act2MapLive} | Act 3 Map live=${ab.act3MapLive} | Victory signal=${ab.victorySignal} | BGM transitions=${ab.totalBgmCalls}`,
  );
  console.log(`  BGM Track IDs : ${JSON.stringify(ab.bgmTracks)}`);

  console.log('\n-- Lifecycle & Contract Assertions --');
  const lc = r.lifecycle;
  console.log(
    `  Deferred CharSelect->Battle : confirmDestroyRetries=${lc.deferredCharSelectUnload.confirmDestroyRetries}, ticks=${lc.deferredCharSelectUnload.ticks}, char_select_after=${lc.deferredCharSelectUnload.charSelectOwnedAfter}, PageBattle=${lc.deferredCharSelectUnload.pageBattleOwnedAfter}`,
  );
  console.log(
    `  saveEnabled=false Exit      : signal=${lc.saveOffExit.immediateSignal}, idempotent=${lc.saveOffExit.idempotentStatus}, retryRecovered=${lc.saveOffExit.retryRecoveredState}`,
  );
  console.log(
    `  saveEnabled=true  Exit      : asyncAck=${lc.saveOnContract.asyncAckSettled}, failErr=${lc.saveOnContract.failureError}, timeoutErr=${lc.saveOnContract.timeoutError}, retryAfterTimeout=${lc.saveOnContract.retryAfterTimeoutSettled}`,
  );
  console.log(
    `  OnDestroy + Teardown        : afterOnDestroy=${lc.reenterAndDestroy.liveAfterOnDestroy} (leakedDynamic=${lc.reenterAndDestroy.leakedDynamicControls}), endingLive=${lc.reenterAndDestroy.endingLiveAfterRootDestroy}, overallPeak=${lc.reenterAndDestroy.overallPeak} (${lc.reenterAndDestroy.overallPeakPhase}), maxDirectChildren=${lc.reenterAndDestroy.maxDirectChildrenSeen}`,
  );
  console.log(
    `  Assertions                  : ${r.assertions.passed}/${r.assertions.total} PASS`,
  );
}

const variants = [
  {
    variant: 'default',
    contentDir: resolve(ROOT, 'build/reborn/lua'),
    dagContentDir: resolve(ROOT, 'build/reborn/lua/content'),
    packOutDir: resolve(ROOT, 'build/reborn/packed'),
    expectIneffa: false,
  },
  {
    variant: 'dual',
    contentDir: resolve(ROOT, 'build/reborn/ineffa/lua'),
    dagContentDir: resolve(ROOT, 'build/reborn/ineffa/lua/content'),
    packOutDir: resolve(ROOT, 'build/reborn/ineffa/packed'),
    expectIneffa: true,
  },
];

for (const v of variants) {
  const dag = checkDag({ contentDir: v.dagContentDir });
  if (!dag.ok) {
    throw new Error(`[${v.variant}] DAG check failed:\n${dag.errors.join('\n')}`);
  }
  const pack = packRebornLua({ contentDir: v.dagContentDir, outDir: v.packOutDir, ineffaCharacter: v.expectIneffa });
  const suite = runSuiteVariant(v);
  printVariantReport(suite, dag, pack);
}

console.log('\n[reborn:full-host-gate] ALL FULL-PRODUCT GATES PASSED (default + dual)');

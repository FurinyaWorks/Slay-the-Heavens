#!/usr/bin/env node
// Project Reborn Golden Replay Semantic Parity Verifier.
// Replays all 6 golden replay scenarios on reborn/lua/domain/ + compiled build/reborn[/ineffa]/lua/content/
// via Fengari and deep-compares EVERY checkpoint against tests/fixtures/golden-replays/*.json.

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const luaScript = resolve(__dirname, 'run_phase1.lua');
const fixtureDir = resolve(repoRoot, 'tests/fixtures/golden-replays');

const SCENARIO_ORDER = [
  'geo_high_pressure_10card',
  'geo_status_exhaust_chain',
  'geo_multiphase_boss',
  'ineffa_orbs_high_pressure',
  'act1_map_and_run_start',
  'geo_combat_loss_and_exit',
];

const FORBIDDEN_PROJECTION_KEYS = new Set([
  'uid',
  'uuid',
  'deckUid',
  'serial',
  'token',
  'generation',
  'nextUid',
  'choiceSerial',
  'combatGeneration',
]);

function assertCleanProjection(obj, path = 'root') {
  if (obj === null || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      assertCleanProjection(obj[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    if (FORBIDDEN_PROJECTION_KEYS.has(k)) {
      throw new Error(`Forbidden internal key "${k}" leaked into projection at ${path}`);
    }
    assertCleanProjection(v, `${path}.${k}`);
  }
}

function luaString(value) {
  return `"${String(value)
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"')
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r')
    .replaceAll('\t', '\\t')}"`;
}

function toLuaLiteral(val) {
  if (val === null || val === undefined) return 'nil';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'string') return luaString(val);
  if (Array.isArray(val)) {
    return `{${val.map(toLuaLiteral).join(',')}}`;
  }
  const entries = Object.entries(val).map(([k, v]) => `[${luaString(k)}]=${toLuaLiteral(v)}`);
  return `{${entries.join(',')}}`;
}

function firstDiff(expected, actual, path = '') {
  if (Object.is(expected, actual)) return null;
  if (expected === null || actual === null || typeof expected !== 'object' || typeof actual !== 'object') {
    return { path: path || '(root)', expected, actual };
  }
  const expArr = Array.isArray(expected);
  const actArr = Array.isArray(actual);
  if (expArr !== actArr) {
    return { path: path || '(root)', expected, actual };
  }
  if (expArr) {
    const len = Math.max(expected.length, actual.length);
    for (let i = 0; i < len; i++) {
      if (i >= expected.length) {
        return { path: `${path}[${i}]`, expected: undefined, actual: actual[i] };
      }
      if (i >= actual.length) {
        return { path: `${path}[${i}]`, expected: expected[i], actual: undefined };
      }
      const d = firstDiff(expected[i], actual[i], `${path}[${i}]`);
      if (d) return d;
    }
    return null;
  }
  const keys = Array.from(new Set([...Object.keys(expected), ...Object.keys(actual)])).sort();
  for (const k of keys) {
    const nextPath = path ? `${path}.${k}` : k;
    if (!(k in expected)) {
      return { path: nextPath, expected: undefined, actual: actual[k] };
    }
    if (!(k in actual)) {
      return { path: nextPath, expected: expected[k], actual: undefined };
    }
    const d = firstDiff(expected[k], actual[k], nextPath);
    if (d) return d;
  }
  return null;
}

function runRebornLua(contentBuildDir, scenarioInputs) {
  const cli = require.resolve('fengari-node-cli/src/lua-cli.js');
  const luaPath = `./src/lua/?.lua;./${contentBuildDir}/?.lua;./tests/replays/?.lua;;`;
  const tempIn = join(tmpdir(), `reborn-verify-input-${randomUUID()}.lua`);
  const tempOut = join(tmpdir(), `reborn-verify-out-${randomUUID()}.txt`);
  let outFd;
  try {
    writeFileSync(tempIn, `return ${toLuaLiteral({ scenarios: scenarioInputs })}\n`, 'utf8');
    outFd = openSync(tempOut, 'w');
    const code = `REBORN_INPUT_FILE=${luaString(tempIn)}; dofile(${luaString(luaScript)})`;
    const result = spawnSync(process.execPath, [cli, '-e', code], {
      cwd: repoRoot,
      encoding: 'utf8',
      timeout: 60_000,
      stdio: ['ignore', outFd, 'pipe'],
      env: {
        ...process.env,
        LUA_PATH: luaPath,
        LUA_PATH_5_3: luaPath,
        LUA_INIT: '',
        LUA_INIT_5_3: '',
      },
    });
    closeSync(outFd);
    outFd = undefined;
    if (result.error) throw result.error;
    const stdout = readFileSync(tempOut, 'utf8');
    if (result.status !== 0) {
      const details = [stdout.slice(0, 1500), result.stderr].filter(Boolean).join('\n');
      throw new Error(`Fengari (${contentBuildDir}) exited with status ${result.status}:\n${details}`);
    }
    const beginMarker = 'REBORN_REPLAY_JSON_BEGIN\n';
    const endMarker = '\nREBORN_REPLAY_JSON_END';
    const start = stdout.indexOf(beginMarker);
    const end = stdout.indexOf(endMarker);
    if (start === -1 || end === -1 || end <= start) {
      throw new Error(`Missing REBORN_REPLAY_JSON markers in Lua stdout:\n${stdout.slice(0, 500)}`);
    }
    return JSON.parse(stdout.slice(start + beginMarker.length, end));
  } finally {
    if (outFd !== undefined) {
      try { closeSync(outFd); } catch { /* ignore */ }
    }
    try { unlinkSync(tempIn); } catch { /* ignore */ }
    try { unlinkSync(tempOut); } catch { /* ignore */ }
  }
}

function extractInputSpec(fixture) {
  if (fixture.kind === 'combat') {
    return {
      scenario: fixture.scenario,
      kind: fixture.kind,
      setup: fixture.setup,
      commands: fixture.commands.map((s) => s.command),
    };
  }
  if (fixture.kind === 'combat_loss_and_exit') {
    return {
      scenario: fixture.scenario,
      kind: fixture.kind,
      defeat: {
        setup: fixture.defeat.setup,
        commands: fixture.defeat.commands.map((s) => s.command),
      },
      voluntaryExit: {
        setup: fixture.voluntaryExit.setup,
        commands: fixture.voluntaryExit.commands.map((s) => s.command),
      },
    };
  }
  if (fixture.kind === 'run_and_map') {
    return {
      scenario: fixture.scenario,
      kind: fixture.kind,
      seeds: fixture.seeds.map((s) => ({
        seed: s.seed,
        character: s.character,
        chosenNodeId: s.firstStep.chosenNodeId,
      })),
    };
  }
  throw new Error(`Unsupported scenario kind: ${fixture.kind}`);
}

function fmtVal(v) {
  const s = JSON.stringify(v);
  if (s === undefined) return 'undefined';
  return s.length > 200 ? `${s.slice(0, 197)}...` : s;
}

function verifyCombatBlock(expBlock, actBlock, label) {
  assertCleanProjection(actBlock.initial, `${label}.initial`);
  let totalCommands = expBlock.commands.length;
  let passedCommands = 0;
  let totalCheckpoints = 1 + totalCommands;
  let passedCheckpoints = 0;
  let firstMismatch = null;

  const setupDiff = firstDiff(expBlock.setup, actBlock.setup, `${label}.setup`);
  if (setupDiff && !firstMismatch) firstMismatch = setupDiff;

  const initDiff = firstDiff(expBlock.initial, actBlock.initial, `${label}.initial`);
  if (!initDiff) {
    passedCheckpoints++;
  } else if (!firstMismatch) {
    firstMismatch = initDiff;
  }

  for (let i = 0; i < totalCommands; i++) {
    const expStep = expBlock.commands[i];
    const actStep = actBlock.commands[i];
    if (actStep && actStep.after) {
      assertCleanProjection(actStep.after, `${label}.commands[${i}].after`);
    }
    const stepDiff = firstDiff(expStep, actStep, `${label}.commands[${i}]`);
    if (!stepDiff) {
      passedCommands++;
      passedCheckpoints++;
    } else if (!firstMismatch) {
      firstMismatch = stepDiff;
    }
  }

  if (expBlock.settlement) {
    const settleDiff = firstDiff(expBlock.settlement, actBlock.settlement, `${label}.settlement`);
    if (settleDiff && !firstMismatch) {
      firstMismatch = settleDiff;
    }
  }

  return { totalCommands, passedCommands, totalCheckpoints, passedCheckpoints, firstMismatch };
}

function verifyScenario(expected, actual) {
  if (expected.kind === 'combat') {
    const r = verifyCombatBlock(expected, actual, expected.scenario);
    return {
      scenario: expected.scenario,
      ok: r.firstMismatch === null && r.passedCheckpoints === r.totalCheckpoints && r.passedCommands === r.totalCommands,
      ...r,
    };
  }
  if (expected.kind === 'combat_loss_and_exit') {
    const d = verifyCombatBlock(expected.defeat, actual.defeat, `${expected.scenario}.defeat`);
    const v = verifyCombatBlock(expected.voluntaryExit, actual.voluntaryExit, `${expected.scenario}.voluntaryExit`);
    const firstMismatch = d.firstMismatch || v.firstMismatch;
    const totalCommands = d.totalCommands + v.totalCommands;
    const passedCommands = d.passedCommands + v.passedCommands;
    const totalCheckpoints = d.totalCheckpoints + v.totalCheckpoints;
    const passedCheckpoints = d.passedCheckpoints + v.passedCheckpoints;
    return {
      scenario: expected.scenario,
      ok: firstMismatch === null && passedCheckpoints === totalCheckpoints && passedCommands === totalCommands,
      totalCommands,
      passedCommands,
      totalCheckpoints,
      passedCheckpoints,
      firstMismatch,
    };
  }
  if (expected.kind === 'run_and_map') {
    const totalCommands = expected.seeds.length;
    let passedCommands = 0;
    const totalCheckpoints = expected.seeds.length * 2;
    let passedCheckpoints = 0;
    let firstMismatch = null;
    for (let i = 0; i < expected.seeds.length; i++) {
      const es = expected.seeds[i];
      const as = actual.seeds[i];
      const cp1Exp = { seed: es.seed, runSeed: es.runSeed, character: es.character, rngProbe: es.rngProbe, runStart: es.runStart, map: es.map };
      const cp1Act = { seed: as?.seed, runSeed: as?.runSeed, character: as?.character, rngProbe: as?.rngProbe, runStart: as?.runStart, map: as?.map };
      const d1 = firstDiff(cp1Exp, cp1Act, `${expected.scenario}.seeds[${i}]`);
      if (!d1) passedCheckpoints++;
      else if (!firstMismatch) firstMismatch = d1;

      const d2 = firstDiff(es.firstStep, as?.firstStep, `${expected.scenario}.seeds[${i}].firstStep`);
      if (!d2) {
        passedCheckpoints++;
        passedCommands++;
      } else if (!firstMismatch) {
        firstMismatch = d2;
      }
    }
    return {
      scenario: expected.scenario,
      ok: firstMismatch === null && passedCheckpoints === totalCheckpoints && passedCommands === totalCommands,
      totalCommands,
      passedCommands,
      totalCheckpoints,
      passedCheckpoints,
      firstMismatch,
    };
  }
  throw new Error(`Unsupported scenario kind: ${expected.kind}`);
}

// Ensure compiled builds exist
const defaultBuild = 'build/reborn/lua';
const ineffaBuild = 'build/reborn/ineffa/lua';
for (const dir of [defaultBuild, ineffaBuild]) {
  if (!existsSync(resolve(repoRoot, dir, 'content/data_cards.lua'))) {
    throw new Error(`Missing compiled Reborn content at ${dir}. Run node scripts/compile.mjs first.`);
  }
}

// Load all 6 fixtures
const fixtures = SCENARIO_ORDER.map((name) => {
  const file = join(fixtureDir, `${name}.json`);
  if (!existsSync(file)) throw new Error(`Missing golden fixture: ${file}`);
  return JSON.parse(readFileSync(file, 'utf8'));
});

// Partition into default-build (ironclad) and ineffa-build (defect) runs
const defaultInputs = [];
const ineffaInputs = [];

for (const fix of fixtures) {
  const inp = extractInputSpec(fix);
  if (fix.kind === 'combat') {
    if ((fix.setup.character || 'ironclad') === 'defect') {
      ineffaInputs.push(inp);
    } else {
      defaultInputs.push(inp);
    }
  } else if (fix.kind === 'combat_loss_and_exit') {
    defaultInputs.push(inp);
  } else if (fix.kind === 'run_and_map') {
    defaultInputs.push({
      ...inp,
      seeds: inp.seeds.filter((s) => s.character !== 'defect'),
    });
    ineffaInputs.push({
      ...inp,
      seeds: inp.seeds.filter((s) => s.character === 'defect'),
    });
  }
}

const defaultResult = runRebornLua(defaultBuild, defaultInputs);
const ineffaResult = runRebornLua(ineffaBuild, ineffaInputs);

const actualByScenario = new Map();
for (const sc of defaultResult.scenarios) {
  actualByScenario.set(sc.scenario, sc);
}
for (const sc of ineffaResult.scenarios) {
  if (sc.kind === 'run_and_map' && actualByScenario.has(sc.scenario)) {
    const existing = actualByScenario.get(sc.scenario);
    existing.seeds = [...existing.seeds, ...sc.seeds];
  } else {
    actualByScenario.set(sc.scenario, sc);
  }
}

let passScenarios = 0;
let sumPassedCmd = 0;
let sumTotalCmd = 0;
let sumPassedCp = 0;
let sumTotalCp = 0;

for (const fix of fixtures) {
  const actual = actualByScenario.get(fix.scenario);
  if (!actual) throw new Error(`Missing Reborn output for scenario ${fix.scenario}`);
  // Re-order run_and_map seeds to match fixture order
  if (fix.kind === 'run_and_map') {
    actual.seeds = fix.seeds.map((es) => actual.seeds.find((as) => as.seed === es.seed && as.character === es.character));
  }
  const r = verifyScenario(fix, actual);
  sumPassedCmd += r.passedCommands;
  sumTotalCmd += r.totalCommands;
  sumPassedCp += r.passedCheckpoints;
  sumTotalCp += r.totalCheckpoints;
  if (r.ok) {
    passScenarios++;
    console.log(
      `[PASS] ${r.scenario.padEnd(28)} commands=${String(r.passedCommands).padStart(2)}/${String(r.totalCommands).padStart(2)} checkpoints=${String(r.passedCheckpoints).padStart(2)}/${String(r.totalCheckpoints).padStart(2)}`
    );
  } else {
    console.log(
      `[FAIL] ${r.scenario.padEnd(28)} commands=${String(r.passedCommands).padStart(2)}/${String(r.totalCommands).padStart(2)} checkpoints=${String(r.passedCheckpoints).padStart(2)}/${String(r.totalCheckpoints).padStart(2)}`
    );
    if (r.firstMismatch) {
      console.log(`       first-diff path: ${r.firstMismatch.path}`);
      console.log(`       expected:        ${fmtVal(r.firstMismatch.expected)}`);
      console.log(`       actual:          ${fmtVal(r.firstMismatch.actual)}`);
    }
  }
}

console.log(
  `\nSummary: ${passScenarios}/${fixtures.length} scenarios, ${sumPassedCmd}/${sumTotalCmd} commands, ${sumPassedCp}/${sumTotalCp} checkpoints`
);

if (passScenarios !== fixtures.length || sumPassedCmd !== sumTotalCmd || sumPassedCp !== sumTotalCp) {
  process.exit(1);
}

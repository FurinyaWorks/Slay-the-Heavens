#!/usr/bin/env node
// Project Reborn Phase 2 Golden Replay Semantic Parity Verifier.
// Replays all 5 Phase 2 golden replay scenarios (272 commands / 281 checkpoints)
// on reborn/lua/domain/ + compiled build/reborn[/ineffa]/lua/content/ via Fengari
// and deep-compares EVERY SINGLE checkpoint against tests/fixtures/golden-replays-p2/*.json.

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const luaScript = resolve(__dirname, 'run_phase2.lua');
const fixtureDir = resolve(repoRoot, 'tests/fixtures/golden-replays-p2');

const SCENARIO_ORDER = [
  'act2_combat_multiphase',
  'act3_combat_and_relics',
  'run_rooms_flow',
  'run_events_and_acts',
  'ineffa_full_flow',
];

const FORBIDDEN_PROJECTION_KEYS = new Set([
  'uid',
  'uuid',
  'deckUid',
  'nextDeckUid',
  'serial',
  'token',
  'generation',
  'nextUid',
  'choiceSerial',
  'combatGeneration',
  'roomGeneration',
  'mapSignature',
  'sourceSignature',
  'obtainedCardUid',
  'upgradedUid',
  'upgradedUids',
  'selectionUids',
  'selectedUids',
  'removedUid',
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
  if (scenarioInputs.length === 0) return { scenarios: [] };
  const cli = require.resolve('fengari-node-cli/src/lua-cli.js');
  const luaPath = `./src/lua/?.lua;./${contentBuildDir}/?.lua;./tests/replays/?.lua;;`;
  const tempIn = join(tmpdir(), `reborn-p2-verify-input-${randomUUID()}.lua`);
  const tempOut = join(tmpdir(), `reborn-p2-verify-out-${randomUUID()}.txt`);
  let outFd;
  try {
    writeFileSync(tempIn, `return ${toLuaLiteral({ scenarios: scenarioInputs })}\n`, 'utf8');
    outFd = openSync(tempOut, 'w');
    const code = `REBORN_INPUT_FILE=${luaString(tempIn)}; dofile(${luaString(luaScript)})`;
    const result = spawnSync(process.execPath, [cli, '-e', code], {
      cwd: repoRoot,
      encoding: 'utf8',
      timeout: 120_000,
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
      const details = [stdout.slice(0, 2000), result.stderr].filter(Boolean).join('\n');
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
  if (fixture.kind === 'run_rooms' || fixture.kind === 'ineffa_full_flow') {
    return {
      scenario: fixture.scenario,
      kind: fixture.kind,
      setup: fixture.setup,
      commands: fixture.commands.map((s) => s.command),
    };
  }
  if (fixture.kind === 'run_events_and_acts') {
    return {
      scenario: fixture.scenario,
      kind: fixture.kind,
      neow: {
        setup: fixture.neow.setup,
        commands: fixture.neow.commands.map((s) => s.command),
      },
      events: fixture.events.map((ev) => ({
        act: ev.act,
        eventId: ev.eventId,
        setup: ev.setup,
        commands: ev.commands.map((s) => s.command),
      })),
      actProgression: {
        setup: fixture.actProgression.setup,
        commands: fixture.actProgression.commands.map((s) => s.command),
      },
    };
  }
  throw new Error(`Unsupported scenario kind: ${fixture.kind}`);
}

function fmtVal(v) {
  const s = JSON.stringify(v);
  if (s === undefined) return 'undefined';
  return s.length > 260 ? `${s.slice(0, 257)}...` : s;
}

function verifyCommandBlock(expBlock, actBlock, label) {
  assertCleanProjection(actBlock.initial, `${label}.initial`);
  const totalCommands = expBlock.commands.length;
  let passedCommands = 0;
  const totalCheckpoints = 1 + totalCommands;
  let passedCheckpoints = 0;
  let firstMismatch = null;

  if (expBlock.setup !== undefined) {
    const setupDiff = firstDiff(expBlock.setup, actBlock.setup, `${label}.setup`);
    if (setupDiff && !firstMismatch) firstMismatch = setupDiff;
  }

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

  return { totalCommands, passedCommands, totalCheckpoints, passedCheckpoints, firstMismatch };
}

function verifyScenario(expected, actual) {
  assertCleanProjection(actual, expected.scenario);

  if (expected.kind === 'combat') {
    const r = verifyCommandBlock(expected, actual, expected.scenario);
    return {
      scenario: expected.scenario,
      ok: r.firstMismatch === null && r.passedCheckpoints === r.totalCheckpoints && r.passedCommands === r.totalCommands,
      ...r,
    };
  }

  if (expected.kind === 'run_rooms' || expected.kind === 'ineffa_full_flow') {
    const r = verifyCommandBlock(expected, actual, expected.scenario);
    let firstMismatch = r.firstMismatch;
    const mapDiff = firstDiff(expected.mapSummary, actual.mapSummary, `${expected.scenario}.mapSummary`);
    if (mapDiff && !firstMismatch) firstMismatch = mapDiff;
    return {
      scenario: expected.scenario,
      ok: firstMismatch === null && r.passedCheckpoints === r.totalCheckpoints && r.passedCommands === r.totalCommands,
      totalCommands: r.totalCommands,
      passedCommands: r.passedCommands,
      totalCheckpoints: r.totalCheckpoints,
      passedCheckpoints: r.passedCheckpoints,
      firstMismatch,
    };
  }

  if (expected.kind === 'run_events_and_acts') {
    let totalCommands = 0;
    let passedCommands = 0;
    let totalCheckpoints = 0;
    let passedCheckpoints = 0;
    let firstMismatch = null;

    const addBlock = (expB, actB, label) => {
      const r = verifyCommandBlock(expB, actB, label);
      totalCommands += r.totalCommands;
      passedCommands += r.passedCommands;
      totalCheckpoints += r.totalCheckpoints;
      passedCheckpoints += r.passedCheckpoints;
      if (r.firstMismatch && !firstMismatch) firstMismatch = r.firstMismatch;
    };

    addBlock(expected.neow, actual.neow, `${expected.scenario}.neow`);

    for (let i = 0; i < expected.events.length; i++) {
      const expEv = expected.events[i];
      const actEv = actual.events[i];
      const metaDiff = firstDiff(
        { act: expEv.act, eventId: expEv.eventId },
        { act: actEv?.act, eventId: actEv?.eventId },
        `${expected.scenario}.events[${i}]`
      );
      if (metaDiff && !firstMismatch) firstMismatch = metaDiff;
      addBlock(expEv, actEv, `${expected.scenario}.events[${i}](${expEv.eventId})`);
    }

    const apExp = expected.actProgression;
    const apAct = actual.actProgression;
    const offersDiff = firstDiff(apExp.bossRelicOffers, apAct?.bossRelicOffers, `${expected.scenario}.actProgression.bossRelicOffers`);
    if (offersDiff && !firstMismatch) firstMismatch = offersDiff;
    const actsDiff = firstDiff(apExp.acts, apAct?.acts, `${expected.scenario}.actProgression.acts`);
    if (actsDiff && !firstMismatch) firstMismatch = actsDiff;
    addBlock(apExp, apAct, `${expected.scenario}.actProgression`);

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

const defaultBuild = 'build/reborn/lua';
const ineffaBuild = 'build/reborn/ineffa/lua';
for (const dir of [defaultBuild, ineffaBuild]) {
  if (!existsSync(resolve(repoRoot, dir, 'content/data_cards.lua'))) {
    throw new Error(`Missing compiled Reborn content at ${dir}. Run node scripts/compile.mjs first.`);
  }
}

const filterArg = process.argv.find((a) => a.startsWith('--scenario='));
const selectedScenarios = filterArg
  ? [filterArg.slice('--scenario='.length)]
  : SCENARIO_ORDER;

const fixtures = selectedScenarios.map((name) => {
  const file = join(fixtureDir, `${name}.json`);
  if (!existsSync(file)) throw new Error(`Missing golden fixture: ${file}`);
  return JSON.parse(readFileSync(file, 'utf8'));
});

const defaultInputs = [];
const ineffaInputs = [];

for (const fix of fixtures) {
  const inp = extractInputSpec(fix);
  const charId = fix.setup?.character || fix.actProgression?.setup?.character || 'ironclad';
  if (charId === 'defect' || fix.kind === 'ineffa_full_flow') {
    ineffaInputs.push(inp);
  } else {
    defaultInputs.push(inp);
  }
}

const defaultResult = runRebornLua(defaultBuild, defaultInputs);
const ineffaResult = runRebornLua(ineffaBuild, ineffaInputs);

const actualByScenario = new Map();
for (const sc of defaultResult.scenarios) {
  actualByScenario.set(sc.scenario, sc);
}
for (const sc of ineffaResult.scenarios) {
  actualByScenario.set(sc.scenario, sc);
}

let passScenarios = 0;
let sumPassedCmd = 0;
let sumTotalCmd = 0;
let sumPassedCp = 0;
let sumTotalCp = 0;

for (const fix of fixtures) {
  const actual = actualByScenario.get(fix.scenario);
  if (!actual) throw new Error(`Missing Reborn output for scenario ${fix.scenario}`);
  const r = verifyScenario(fix, actual);
  sumPassedCmd += r.passedCommands;
  sumTotalCmd += r.totalCommands;
  sumPassedCp += r.passedCheckpoints;
  sumTotalCp += r.totalCheckpoints;
  if (r.ok) {
    passScenarios++;
    console.log(
      `[PASS] ${r.scenario.padEnd(24)} commands=${String(r.passedCommands).padStart(3)}/${String(r.totalCommands).padStart(3)} checkpoints=${String(r.passedCheckpoints).padStart(3)}/${String(r.totalCheckpoints).padStart(3)}`
    );
  } else {
    console.log(
      `[FAIL] ${r.scenario.padEnd(24)} commands=${String(r.passedCommands).padStart(3)}/${String(r.totalCommands).padStart(3)} checkpoints=${String(r.passedCheckpoints).padStart(3)}/${String(r.totalCheckpoints).padStart(3)}`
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

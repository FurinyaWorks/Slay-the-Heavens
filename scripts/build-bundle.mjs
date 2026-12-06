#!/usr/bin/env node
// Complete Miliastra Candidate Bundle Assembler for Project Reborn.
// Orchestrates compile.mjs -> assertNativeUiCapacity -> check-dag.mjs -> pack-lua.mjs,
// assembles a ready-to-import candidate bundle under <out>/bundle/, verifies deferred
// exclusion and SHA-256 integrity of every artifact, and emits bundle-receipt.json.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

import { compileReborn, runExclusionAudit } from './compile.mjs';
import { checkDag } from './check-dag.mjs';
import { packRebornLua } from './pack-lua.mjs';
import { assertNativeUiCapacity } from '../src/ui/spec.mjs';

const ROOT = resolve(import.meta.dirname, '..');

const sfxCandidateIds = Object.freeze([
  40305, 40309, 40313, 40317, 40221, 40224, 51044, 51049, 20092, 20109, 20117, 20139,
]);

const nativeBgmSignals = Object.freeze(Object.fromEntries(
  ['map', 'battle', 'elite', 'boss', 'victory', 'defeat', 'stop'].map(cue => [cue, `ABYSS_BGM_${cue.toUpperCase()}`]),
));

function loadNativeBgmConfig() {
  return JSON.parse(readFileSync(join(ROOT, 'data/presentation/native_bgm.json'), 'utf8'));
}

function settlementGraphSource({ id, name } = {}) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new TypeError('settlement graph id must be a positive safe integer from scene_add_graph');
  if (typeof name !== 'string' || !name.trim()) throw new TypeError('settlement graph name is required');
  return `/// <reference types="genshin-ts" />
import { g } from 'genshin-ts/runtime/core'
import { SettlementStatus } from 'genshin-ts/definitions/enum'

g.server({id:${id},name:${JSON.stringify(name)},variables:{settlementRequested:false}})
.onSignal('ABYSS_WIN',(evt,f)=>{
  if(f.get('settlementRequested'))return;
  f.set('settlementRequested',true);
  for(const player of f.getListOfPlayerEntitiesOnTheField())f.setPlayerSettlementSuccessStatus(player,SettlementStatus.Victory);
  f.printString('ABYSS_SETTLEMENT_VICTORY');
  f.settleStage();
})
.onSignal('ABYSS_LOSE',(evt,f)=>{
  if(f.get('settlementRequested'))return;
  f.set('settlementRequested',true);
  for(const player of f.getListOfPlayerEntitiesOnTheField())f.setPlayerSettlementSuccessStatus(player,SettlementStatus.Defeat);
  f.printString('ABYSS_SETTLEMENT_DEFEAT');
  f.settleStage();
})
`;
}

function nativeBgmGraphSource({ id, name, config = loadNativeBgmConfig() } = {}) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new TypeError('BGM graph id must come from scene_add_graph');
  if (typeof name !== 'string' || !name.trim()) throw new TypeError('BGM graph name is required');
  const handlers = Object.entries(nativeBgmSignals).map(([cue, signal], index) => {
    const track = config.cues?.[cue];
    if (cue !== 'stop' && (!track || !Number.isSafeInteger(track.id) || track.id <= 0
      || !Number.isFinite(track.seconds) || track.seconds <= 0 || !Number.isInteger(track.volume)
      || track.volume < 0 || track.volume > 100 || typeof track.loop !== 'boolean')) {
      throw new TypeError(`Invalid native BGM candidate: ${cue}`);
    }
    const operation = cue === 'stop' ? 'f.startPausePlayerBackgroundMusic(player,false);'
      : `f.modifyPlayerBackgroundMusic(player,${track.id}n,0,${track.seconds},${track.volume}n,${track.loop},0,1,true);f.startPausePlayerBackgroundMusic(player,true);`;
    return `.onSignal('${signal}',(evt,f)=>{
  if(f.get('currentCue')===${index}n)return;
  for(const player of f.getListOfPlayerEntitiesOnTheField()){${operation}}
  f.set('currentCue',${index}n);
  f.printString('ABYSS_BGM_APPLIED ${cue}${track ? ` id=${track.id}` : ''}');
})`;
  });
  return `/// <reference types="genshin-ts" />
import { g } from 'genshin-ts/runtime/core'

g.server({id:${id},name:${JSON.stringify(name)},variables:{currentCue:-1n}})
${handlers.join('\n')}
`;
}

const BASELINE_GIL_STANDARD_MB = 14.45;
const BASELINE_GIL_FULL_ART_MB = 14.97;
const MB = 1024 * 1024;
const DEFAULT_BASELINE_LUA_BYTES = 4603593;
const DEFAULT_BASELINE_UI_JSON_BYTES = 1854830 + 54528;

// ---------------------------------------------------------------------------
// CLI Argument Parsing
// ---------------------------------------------------------------------------
function parseBool(value, flag) {
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  throw new Error(`Invalid boolean for ${flag}: ${value}`);
}

export function parseBundleArgs(argv = process.argv.slice(2)) {
  const opts = {
    ineffaCharacter: false,
    nativeImpact: false,
    saveEnabled: false,
    outDir: null,
  };
  for (const arg of argv) {
    if (arg.startsWith('--feature=native-impact=')) {
      opts.nativeImpact = parseBool(arg.slice('--feature=native-impact='.length), arg);
    } else if (arg.startsWith('--feature=ineffa-character=')) {
      opts.ineffaCharacter = parseBool(arg.split('=')[2], arg);
    } else if (arg.startsWith('--ineffa-character=')) {
      opts.ineffaCharacter = parseBool(arg.split('=')[1], arg);
    } else if (arg.startsWith('--save-enabled=')) {
      opts.saveEnabled = parseBool(arg.split('=')[1], arg);
    } else if (arg.startsWith('--out=')) {
      const val = arg.slice('--out='.length).trim();
      if (!val) throw new Error('Missing value for --out=');
      opts.outDir = val;
    } else {
      throw new Error(`Unknown CLI flag: ${arg}`);
    }
  }
  if (!opts.outDir) {
    opts.outDir = opts.ineffaCharacter ? 'build/reborn/ineffa' : 'build/reborn';
  }
  return opts;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function sha256(bufOrStr) {
  return createHash('sha256').update(bufOrStr).digest('hex');
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function walkFiles(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc);
    else if (entry.isFile()) acc.push(full);
  }
  return acc.sort();
}

function isDisallowedBundleLua(relPath, { ineffaCharacter = false } = {}) {
  const norm = relPath.replace(/\\/g, '/');
  if (norm === 'platform/mock_host.lua' || norm.endsWith('/mock_host.lua')) return true;
  if (!ineffaCharacter && (norm === 'domain/orbs.lua' || norm.endsWith('/orbs.lua'))) return true;
  if (/(^|\/)(test_.*|.*_test|phase\d+_.*|run_.*)\.lua$/.test(norm)) return true;
  return false;
}

function loadBaselinePayloadMetrics() {
  const dailyPath = join(ROOT, 'build', 'platform-load-daily.json');
  if (existsSync(dailyPath)) {
    try {
      const raw = JSON.parse(readFileSync(dailyPath, 'utf8'));
      const luaBytes = Number(raw.luaBytes);
      const uiJsonBytes = Number(raw.layoutJsonBytes) + Number(raw.templateJsonBytes);
      if (Number.isFinite(luaBytes) && luaBytes > 0 && Number.isFinite(uiJsonBytes) && uiJsonBytes > 0) {
        return {
          source: 'build/platform-load-daily.json',
          sourceCommit: raw.sourceCommit ?? null,
          baselineLuaBytes: luaBytes,
          baselineLayoutJsonBytes: Number(raw.layoutJsonBytes),
          baselineTemplateJsonBytes: Number(raw.templateJsonBytes),
          baselineUiJsonBytes: uiJsonBytes,
          baselineModuleCount: Array.isArray(raw.modules) ? raw.modules.length : null,
          baselineStaticControls: raw.controls ?? null,
        };
      }
    } catch {
      // Fallback to recorded baseline constants if daily file is unreadable.
    }
  }
  return {
    source: 'recorded-baseline-constants',
    sourceCommit: null,
    baselineLuaBytes: DEFAULT_BASELINE_LUA_BYTES,
    baselineLayoutJsonBytes: 1854830,
    baselineTemplateJsonBytes: 54528,
    baselineUiJsonBytes: DEFAULT_BASELINE_UI_JSON_BYTES,
    baselineModuleCount: 403,
    baselineStaticControls: 16120,
  };
}

// ---------------------------------------------------------------------------
// Server Graph & BGM Manifest Builders
// ---------------------------------------------------------------------------
function buildSettlementGraphArtifact() {
  const graphName = '_GSTS_ABYSS_SETTLEMENT';
  const placeholderGraphId = 1;
  const source = settlementGraphSource({ id: placeholderGraphId, name: graphName });
  return {
    schemaVersion: 1,
    graphName,
    graphKind: 'server',
    placeholderGraphId,
    graphIdAllocationNote:
      'Replace placeholderGraphId with the actual positive integer returned by Miliastra MCP scene_add_graph during live .gil import.',
    variables: {
      settlementRequested: false,
    },
    signals: [
      {
        name: 'ABYSS_WIN',
        settlementStatus: 'Victory',
        logMessage: 'ABYSS_SETTLEMENT_VICTORY',
        idempotentGuard: 'settlementRequested',
      },
      {
        name: 'ABYSS_LOSE',
        settlementStatus: 'Defeat',
        logMessage: 'ABYSS_SETTLEMENT_DEFEAT',
        idempotentGuard: 'settlementRequested',
      },
    ],
    sourceGenerator: 'scripts/build-bundle.mjs',
    genshinTsSource: source,
  };
}

function buildBgmManifestArtifact() {
  const bgmConfig = loadNativeBgmConfig();
  const graphName = '_GSTS_ABYSS_BGM';
  const placeholderGraphId = 2;
  const bgmGraphSource = nativeBgmGraphSource({
    id: placeholderGraphId,
    name: graphName,
    config: bgmConfig,
  });

  const tracks = Object.entries(bgmConfig.cues ?? {}).map(([cue, track]) => ({
    cue,
    signal: nativeBgmSignals[cue],
    id: track.id,
    title: track.title,
    seconds: track.seconds,
    volume: track.volume,
    loop: track.loop,
    audition: track.audition ?? null,
  }));

  return {
    schemaVersion: 1,
    status: bgmConfig.status ?? 'PARTIALLY_USER_AUDITIONED',
    catalogSource: bgmConfig.catalogSource ?? null,
    catalogObservedAt: bgmConfig.catalogObservedAt ?? null,
    bgmGraph: {
      graphName,
      graphKind: 'server',
      placeholderGraphId,
      graphIdAllocationNote:
        'Replace placeholderGraphId with the actual positive integer returned by Miliastra MCP scene_add_graph during live .gil import.',
      signals: nativeBgmSignals,
      tracks,
      sourceGenerator: 'scripts/build-bundle.mjs',
      genshinTsSource: bgmGraphSource,
    },
    sfx: {
      signal: 'SFX_LISTEN',
      parameters: [
        { name: 'soundId', type: 'integer' },
        { name: 'volume', type: 'integer' },
      ],
      candidateSoundIds: [...new Set([...sfxCandidateIds, ...Object.keys(
        JSON.parse(readFileSync(join(ROOT, 'data/presentation/official_asset_registry.json'), 'utf8')).sound.assets,
      ).map(Number)])],
      sourceGenerator: 'scripts/build-bundle.mjs',
    },
  };
}

// ---------------------------------------------------------------------------
// Main Bundle Builder
// ---------------------------------------------------------------------------
export function buildRebornBundle(options = {}) {
  const tTotal0 = performance.now();
  const ineffaCharacter = options.ineffaCharacter === true;
  const saveEnabled = options.saveEnabled === true;
  const nativeImpact = options.nativeImpact === true;
  const outDir = resolve(ROOT, options.outDir ?? (ineffaCharacter ? 'build/reborn/ineffa' : 'build/reborn'));
  const contentDir = join(outDir, 'lua', 'content');
  const uiDir = join(outDir, 'ui');
  const packedDir = join(outDir, 'packed');
  const bundleDir = join(outDir, 'bundle');
  const bundleLuaDir = join(bundleDir, 'lua');

  // 1. Compile content + declarative UI
  const tCompile0 = performance.now();
  const manifest = compileReborn({ ineffaCharacter, saveEnabled, nativeImpact, outDir });
  const compileMs = round2(performance.now() - tCompile0);

  // Verify emitted UI JSONs directly against repo assertNativeUiCapacity
  const gameUiRaw = readFileSync(join(uiDir, 'game-ui.json'), 'utf8');
  const gameUiTemplatesRaw = readFileSync(join(uiDir, 'game-ui-templates.json'), 'utf8');
  const gameUiParsed = JSON.parse(gameUiRaw);
  const gameUiTemplatesParsed = JSON.parse(gameUiTemplatesRaw);
  assertNativeUiCapacity(gameUiParsed);
  for (const tpl of gameUiTemplatesParsed) {
    assertNativeUiCapacity(tpl);
  }

  // 2. Enforce strict unidirectional layer DAG & zero deferred tokens
  const tDag0 = performance.now();
  const dagReport = checkDag({
    srcDir: resolve(ROOT, 'src', 'lua'),
    contentDir,
  });
  const dagMs = round2(performance.now() - tDag0);
  if (!dagReport.ok) {
    throw new Error(`DAG check failed (${dagReport.errors.length} violations):\n  - ${dagReport.errors.join('\n  - ')}`);
  }

  // 3. Pack & minify production Lua modules (excludes platform/mock_host.lua, tests, and domain/orbs.lua when ineffa=false)
  const tPack0 = performance.now();
  rmSync(packedDir, { recursive: true, force: true });
  const packReport = packRebornLua({
    srcDir: resolve(ROOT, 'src', 'lua'),
    contentDir,
    outDir: packedDir,
    ineffaCharacter,
  });
  const packMs = round2(performance.now() - tPack0);

  // 4. Assemble clean ready-to-import Miliastra bundle under <out>/bundle/
  const tBundle0 = performance.now();
  rmSync(bundleDir, { recursive: true, force: true });
  mkdirSync(bundleLuaDir, { recursive: true });

  const packedLuaFiles = walkFiles(packedDir).filter(f => f.endsWith('.lua'));
  const allBundleFilesToAudit = [];
  let copiedLuaCount = 0;

  for (const srcFile of packedLuaFiles) {
    const rel = relative(packedDir, srcFile).replace(/\\/g, '/');
    if (isDisallowedBundleLua(rel, { ineffaCharacter })) {
      throw new Error(`Disallowed dev/test/flag-excluded Lua file found in packed output: ${rel}`);
    }
    const dest = join(bundleLuaDir, rel);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(srcFile, dest);
    copiedLuaCount++;

    const text = readFileSync(dest, 'utf8');
    allBundleFilesToAudit.push({ relPath: `bundle/lua/${rel}`, content: text });
  }

  if (copiedLuaCount !== packReport.moduleCount) {
    throw new Error(`Packed Lua count mismatch: copied ${copiedLuaCount}, expected ${packReport.moduleCount}`);
  }

  // Verify the packed production bundle itself satisfies strict DAG + 0 unresolved requires!
  const packedDagReport = checkDag({
    srcDir: bundleLuaDir,
    contentDir: null,
  });
  if (!packedDagReport.ok) {
    throw new Error(
      `Packed bundle DAG check failed (${packedDagReport.errors.length} violations):\n  - ${packedDagReport.errors.join('\n  - ')}`,
    );
  }

  // Emit UI JSONs into bundle root
  writeFileSync(join(bundleDir, 'game-ui.json'), gameUiRaw, 'utf8');
  writeFileSync(join(bundleDir, 'game-ui-templates.json'), gameUiTemplatesRaw, 'utf8');
  allBundleFilesToAudit.push(
    { relPath: 'bundle/game-ui.json', content: gameUiRaw },
    { relPath: 'bundle/game-ui-templates.json', content: gameUiTemplatesRaw },
  );

  // Emit settlement-graph.json & bgm-manifest.json
  const settlementGraph = buildSettlementGraphArtifact();
  const settlementJson = JSON.stringify(settlementGraph, null, 2) + '\n';
  writeFileSync(join(bundleDir, 'settlement-graph.json'), settlementJson, 'utf8');
  allBundleFilesToAudit.push({ relPath: 'bundle/settlement-graph.json', content: settlementJson });

  const bgmManifest = buildBgmManifestArtifact();
  const bgmJson = JSON.stringify(bgmManifest, null, 2) + '\n';
  writeFileSync(join(bundleDir, 'bgm-manifest.json'), bgmJson, 'utf8');
  allBundleFilesToAudit.push({ relPath: 'bundle/bgm-manifest.json', content: bgmJson });

  // Strict full-bundle exclusion audit across EVERY file in bundle/ (ZERO skipped files!).
  const fullBundleAudit = runExclusionAudit(allBundleFilesToAudit, { ineffaCharacter });

  // Hash every artifact inside <out>/bundle/
  const artifacts = [];
  let bundleTotalBytes = 0;
  for (const file of walkFiles(bundleDir)) {
    const rel = relative(bundleDir, file).replace(/\\/g, '/');
    const buf = readFileSync(file);
    bundleTotalBytes += buf.byteLength;
    artifacts.push({
      path: rel,
      bytes: buf.byteLength,
      sha256: sha256(buf),
    });
  }

  const totalUiJsonBytes = manifest.ui.gameUiJsonBytes + manifest.ui.gameUiTemplatesJsonBytes;
  const baseline = loadBaselinePayloadMetrics();
  const luaByteSavings = baseline.baselineLuaBytes - packReport.packedBytes;
  const uiJsonByteSavings = baseline.baselineUiJsonBytes - totalUiJsonBytes;
  const totalPayloadByteSavings = luaByteSavings + uiJsonByteSavings;

  const baseStandardGilBytes = Math.round(BASELINE_GIL_STANDARD_MB * MB);
  const baseFullArtGilBytes = Math.round(BASELINE_GIL_FULL_ART_MB * MB);
  const estStandardGilBytes = Math.max(0, baseStandardGilBytes - totalPayloadByteSavings);
  const estFullArtGilBytes = Math.max(0, baseFullArtGilBytes - totalPayloadByteSavings);

  const bundleMs = round2(performance.now() - tBundle0);
  const totalMs = round2(performance.now() - tTotal0);

  const excludedPatterns = [
    'platform/mock_host.lua',
    ...(ineffaCharacter ? [] : ['domain/orbs.lua']),
    '*_test.lua',
    'test_*.lua',
    'phase*_*.lua',
    'run_*.lua',
  ];

  const receipt = {
    schemaVersion: 1,
    builder: 'scripts/build-bundle.mjs',
    profile: {
      nativeImpact,
      ineffaCharacter,
      saveEnabled,
      maxAscension: 14,
      maxAct: 3,
      outDir: relative(ROOT, outDir).replace(/\\/g, '/'),
      bundleDir: relative(ROOT, bundleDir).replace(/\\/g, '/'),
    },
    gilBinaryStatus: 'UNKNOWN / NOT RUN (no Miliastra MCP / base .gil in Linux VM)',
    ui: {
      S: manifest.ui.S,
      T: manifest.ui.T,
      D: manifest.ui.D,
      estimatedCombatHudControls: manifest.ui.estimatedCombatHudControls,
      maxDirectChildren: manifest.ui.maxDirectChildren,
      templateCount: manifest.ui.templateCount,
      templatePrefabIds: manifest.ui.templatePrefabIds,
      assertNativeUiCapacity: 'PASS',
      gameUiJsonBytes: manifest.ui.gameUiJsonBytes,
      gameUiTemplatesJsonBytes: manifest.ui.gameUiTemplatesJsonBytes,
      totalUiJsonBytes,
      byTemplate: manifest.ui.byTemplate,
    },
    content: manifest.content,
    art: manifest.art,
    lua: {
      moduleCount: packReport.moduleCount,
      excludedPatterns,
      rawBytes: packReport.rawBytes,
      packedBytes: packReport.packedBytes,
      savedBytes: packReport.savedBytes,
      savingsPct: packReport.savingsPct,
    },
    graphs: {
      settlementGraph: {
        name: settlementGraph.graphName,
        signals: settlementGraph.signals.map(s => s.name),
      },
      bgmGraph: {
        name: bgmManifest.bgmGraph.graphName,
        signals: Object.values(bgmManifest.bgmGraph.signals),
        trackCount: bgmManifest.bgmGraph.tracks.length,
        sfxCandidateCount: bgmManifest.sfx.candidateSoundIds.length,
      },
    },
    dagCheck: {
      ok: dagReport.ok && packedDagReport.ok,
      moduleCount: dagReport.moduleCount,
      edgeCount: dagReport.edgeCount,
      byLayer: dagReport.byLayer,
      cycles: dagReport.cycles.length + packedDagReport.cycles.length,
      violations: dagReport.errors.length + packedDagReport.errors.length,
      packedBundleModules: packedDagReport.moduleCount,
      packedBundleEdges: packedDagReport.edgeCount,
    },
    exclusionAudit: {
      passed: true,
      compileAudit: manifest.exclusionAudit,
      fullBundleAudit,
    },
    estimatedGilDelta: {
      note: 'Offline byte-delta estimate ONLY (baseline GIL minus exact packed Lua & UI JSON byte savings). Actual .gil binary size is UNKNOWN / NOT RUN until live Miliastra MCP import.',
      baselinePayloadSource: baseline.source,
      baselineSourceCommit: baseline.sourceCommit,
      baselineLuaBytes: baseline.baselineLuaBytes,
      baselineUiJsonBytes: baseline.baselineUiJsonBytes,
      baselineTotalPayloadBytes: baseline.baselineLuaBytes + baseline.baselineUiJsonBytes,
      rebornPackedLuaBytes: packReport.packedBytes,
      rebornUiJsonBytes: totalUiJsonBytes,
      rebornTotalPayloadBytes: packReport.packedBytes + totalUiJsonBytes,
      luaByteSavings,
      uiJsonByteSavings,
      totalPayloadByteSavings,
      totalPayloadSavingsMB: round2(totalPayloadByteSavings / MB),
      baselineStandardGilMB: BASELINE_GIL_STANDARD_MB,
      estimatedStandardGilMB: round2(estStandardGilBytes / MB),
      estimatedStandardGilDeltaMB: round2((estStandardGilBytes - baseStandardGilBytes) / MB),
      baselineFullArtGilMB: BASELINE_GIL_FULL_ART_MB,
      estimatedFullArtGilMB: round2(estFullArtGilBytes / MB),
      estimatedFullArtGilDeltaMB: round2((estFullArtGilBytes - baseFullArtGilBytes) / MB),
    },
    bundleSummary: {
      artifactCount: artifacts.length,
      totalBytes: bundleTotalBytes,
      totalKB: round2(bundleTotalBytes / 1024),
    },
    artifacts,
    timingsMs: {
      compileMs,
      dagMs,
      packMs,
      bundleMs,
      totalMs,
    },
  };

  const receiptJson = JSON.stringify(receipt, null, 2) + '\n';
  writeFileSync(join(bundleDir, 'bundle-receipt.json'), receiptJson, 'utf8');

  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const opts = parseBundleArgs();
    const receipt = buildRebornBundle(opts);
    console.log(
      `[reborn:build-bundle] OK in ${receipt.timingsMs.totalMs}ms ` +
      `(compile=${receipt.timingsMs.compileMs}ms, dag=${receipt.timingsMs.dagMs}ms, pack=${receipt.timingsMs.packMs}ms, bundle=${receipt.timingsMs.bundleMs}ms) | ` +
      `profile(ineffa=${receipt.profile.ineffaCharacter}, save=${receipt.profile.saveEnabled}) -> ${receipt.profile.bundleDir} | ` +
      `cards=${receipt.content.cards} ${JSON.stringify(receipt.content.cardsByClass)} | ` +
      `enemies=${receipt.content.enemies} (refinedArt=${receipt.content.refinedArtMonsters}) relics=${receipt.content.relics} potions=${receipt.content.potions} events=${receipt.content.events} ach=${receipt.content.achievements} | ` +
      `UI S=${receipt.ui.S} T=${receipt.ui.T} D=${receipt.ui.D} maxChildren=${receipt.ui.maxDirectChildren} assertNativeUiCapacity=${receipt.ui.assertNativeUiCapacity} | ` +
      `Lua=${receipt.lua.moduleCount} mods (${(receipt.lua.rawBytes / 1024).toFixed(1)} KB -> ${(receipt.lua.packedBytes / 1024).toFixed(1)} KB, -${receipt.lua.savingsPct}%) | ` +
      `UI JSON=${(receipt.ui.totalUiJsonBytes / 1024).toFixed(1)} KB | ` +
      `Bundle=${receipt.bundleSummary.artifactCount} files (${receipt.bundleSummary.totalKB} KB) | ` +
      `EstGIL=${receipt.estimatedGilDelta.estimatedStandardGilMB}MB/${receipt.estimatedGilDelta.estimatedFullArtGilMB}MB (delta ${receipt.estimatedGilDelta.estimatedStandardGilDeltaMB}MB; ${receipt.gilBinaryStatus})`,
    );
  } catch (err) {
    console.error(`[reborn:build-bundle] FAILED: ${err.message}`);
    process.exitCode = 1;
  }
}

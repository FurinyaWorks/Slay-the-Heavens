#!/usr/bin/env node
// Single-Pass Content & Declarative UI Compiler for Project Reborn.
// Reads Pure JSON SSOT (data/ + art/ + reborn/data/, zero Git LFS PNG reads, zero
// legacy src/lua/ or Fengari runtime dependencies), strips all deferred content
// (Silent, Watcher, Original V4, Act 4/Heart, A15-A20, and Defect/Ineffa when
// --feature=ineffa-character=false), and emits 8 clean Lua content modules plus
// Miliastra UI JSONs and a verified manifest.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { buildUiSpec } from '../src/ui/spec.mjs';
import { chapterBattleScenes, slashBladeFaces } from './scene-art.mjs';

const require = createRequire(import.meta.url);
const luaparse = require('luaparse');

const ROOT = resolve(import.meta.dirname, '..');

// ---------------------------------------------------------------------------
// CLI Flag Parsing
// ---------------------------------------------------------------------------
export function parseArgs(argv = process.argv.slice(2)) {
  const opts = {
    ineffaCharacter: false,
    nativeImpact: false,
    saveEnabled: false,
    outDir: 'build/reborn',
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
  return opts;
}

function parseBool(value, flag) {
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  throw new Error(`Invalid boolean for ${flag}: ${value}`);
}

// ---------------------------------------------------------------------------
// Deterministic Lua Serializer (Lua 5.3 validated)
// ---------------------------------------------------------------------------
const LUA_KEYWORDS = new Set([
  'and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function',
  'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return',
  'then', 'true', 'until', 'while',
]);

export function luaString(value) {
  if (!value.isWellFormed()) throw new TypeError('Lua strings require well-formed Unicode');
  const bytes = Buffer.from(value, 'utf8');
  let out = '"';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 32 && b <= 126 && b !== 34 && b !== 92) {
      out += String.fromCharCode(b);
    } else {
      out += '\\' + String(b).padStart(3, '0');
    }
  }
  return out + '"';
}

function luaKey(key) {
  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && !LUA_KEYWORDS.has(key)) {
    return key;
  }
  return `[${luaString(key)}]`;
}

export function toLua(value) {
  if (value === null || value === undefined) return 'nil';
  if (typeof value === 'string') return luaString(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError(`Non-finite Lua number: ${value}`);
    const rounded = Object.is(value, -0) ? 0 : value;
    return String(rounded);
  }
  if (Array.isArray(value)) {
    return '{' + value.map(toLua).join(',') + '}';
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value).filter(k => value[k] !== undefined).sort();
    return '{' + keys.map(k => `${luaKey(k)}=${toLua(value[k])}`).join(',') + '}';
  }
  throw new TypeError(`Unsupported Lua value type: ${typeof value}`);
}

function readJson(relPath) {
  const full = join(ROOT, relPath);
  const raw = readFileSync(full, 'utf8').replace(/^\uFEFF/, '');
  return JSON.parse(raw);
}

function sha256(bufOrStr) {
  return createHash('sha256').update(bufOrStr).digest('hex');
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function hexToRgb(hex) {
  const clean = String(hex ?? '#FFFFFF').replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

// ---------------------------------------------------------------------------
// Deferred Exclusion Constants
// ---------------------------------------------------------------------------
const SILENT_RELIC_IDS = new Set([
  'snake_skull', 'ring_of_the_snake', 'ring_of_the_serpent', 'ninja_scroll',
  'paper_crane', 'tough_bandage', 'tough_bandages', 'the_specimen',
  'tingsha', 'twisted_funnel', 'wrist_blade', 'hovering_kite',
]);
const WATCHER_RELIC_IDS = new Set([
  'damaru', 'pure_water', 'holy_water', 'yang', 'duality', 'teardrop_locket',
  'cloak_clasp', 'golden_eye', 'melange', 'violet_lotus',
]);
const DEFECT_RELIC_IDS = new Set([
  'cracked_core', 'data_disk', 'symbiotic_virus', 'gold_plated_cables',
  'emotion_chip', 'runic_capacitor', 'inserter', 'frozen_core', 'nuclear_battery',
]);

const SILENT_POTION_IDS = new Set(['poison_potion', 'cunning_potion', 'ghost_in_a_jar']);
const WATCHER_POTION_IDS = new Set(['bottled_miracle', 'stance_potion', 'ambrosia']);
const DEFECT_POTION_IDS = new Set(['focus_potion', 'potion_of_capacity', 'essence_of_darkness']);

// ---------------------------------------------------------------------------
// Pure JSON SSOT Extension Loader (reborn/data/*.json — ZERO src/lua/ or Fengari)
// Loads canonical extended cards (Colorless 39, Ineffa/Defect 75, Status/Curse
// additions), Act 1-3 enemies & encounters, and extended statuses/relic/potions.
// ---------------------------------------------------------------------------
function loadPureJsonSsotExt({ ineffaCharacter }) {
  const cardsExt = readJson('data/reborn/authorized_cards_ext.json');
  const enemiesExt = readJson('data/reborn/authorized_enemies_ext.json');
  const rulesExt = readJson('data/reborn/authorized_rules_ext.json');

  return {
    statusAdditions: cardsExt.statusAdditions ?? [],
    curseAdditions: cardsExt.curseAdditions ?? [],
    colorlessCards: cardsExt.colorlessCards ?? [],
    colorlessPools: cardsExt.colorlessPools ?? {},
    defectCards: ineffaCharacter ? (cardsExt.defectCards ?? []) : [],
    defectPools: ineffaCharacter ? (cardsExt.defectPools ?? null) : null,
    defectCardTextZh: ineffaCharacter ? (cardsExt.defectCardTextZh ?? {}) : {},
    defectStarterDeck: ineffaCharacter ? (cardsExt.defectStarterDeck ?? []) : [],
    act1Bosses: enemiesExt.act1Bosses ?? [],
    act2Enemies: enemiesExt.act2Enemies ?? [],
    act3Enemies: enemiesExt.act3Enemies ?? [],
    extraEncounters: enemiesExt.extraEncounters ?? [],
    extraStatuses: rulesExt.extraStatuses ?? [],
    defectStatuses: ineffaCharacter ? (rulesExt.defectStatuses ?? []) : [],
    defectStarterRelic: ineffaCharacter ? rulesExt.defectStarterRelic : null,
    defectClassPotions: ineffaCharacter ? (rulesExt.defectClassPotions ?? []) : [],
  };
}

function inferCardTarget(card) {
  if (card.target) return card.target;
  const effects = card.effects ?? [];
  if (effects.some(e => e.op === 'damageAll' || e.op === 'blizzardDamage' || e.op === 'applyStatusAll')) {
    return 'ALL_ENEMY';
  }
  if (card.type === 'attack') {
    if (effects.some(e => e.op === 'randomEngineAttack' || e.op === 'thunderStrike')) return 'ALL_ENEMY';
    return 'ENEMY';
  }
  return 'SELF';
}

const VALID_BACKDROPS = new Set([
  'attack', 'block', 'poison', 'fire_sac', 'void_ctrl', 'energy_buff',
  'power_block', 'power_offense', 'power_buff', 'power_electro', 'power_void',
]);

const BACKDROP_OVERRIDES = {
  // Attacks tied explicitly to Block/Frost, Fire/HP-Loss, Lightning/Plasma, or Dark/Psychic
  body_slam: 'block',
  iron_wave: 'block',
  cold_snap: 'block',
  blizzard: 'block',
  hemokinesis: 'fire_sac',
  blood_for_blood: 'fire_sac',
  searing_blow: 'fire_sac',
  immolate: 'fire_sac',
  fiend_fire: 'fire_sac',
  ball_lightning: 'energy_buff',
  thunder_strike: 'energy_buff',
  meteor_strike: 'energy_buff',
  doom_and_gloom: 'void_ctrl',
  mind_blast: 'void_ctrl',

  // Skills with distinct semantic archetypes
  flame_barrier: 'block',
  rage: 'block',
  second_wind: 'block',
  entrench: 'block',
  coolheaded: 'block',
  genetic_algorithm: 'block',
  chill: 'block',
  hologram: 'void_ctrl',
  burning_pact: 'fire_sac',
  infernal_blade: 'fire_sac',
  overclock: 'fire_sac',
  the_bomb: 'fire_sac',
  jax: 'fire_sac',
  dual_wield: 'energy_buff',
  dualcast: 'energy_buff',
  multi_cast: 'energy_buff',
  rainbow: 'energy_buff',
  recycle: 'energy_buff',
  fission: 'energy_buff',
  amplify: 'energy_buff',
  apotheosis: 'energy_buff',
  enlightenment: 'energy_buff',
  panacea: 'energy_buff',
  bandage_up: 'energy_buff',
  transmutation: 'energy_buff',
  recursion: 'energy_buff',
  chaos: 'energy_buff',
  tempest: 'energy_buff',

  // Powers (all 32 mapped to ultra-dark well + function-colored halo rim)
  barricade: 'power_block',
  metallicize: 'power_block',
  feel_no_pain: 'power_block',
  juggernaut: 'power_block',
  buffer: 'power_block',
  combust: 'power_offense',
  fire_breathing: 'power_offense',
  rupture: 'power_offense',
  berserk: 'power_offense',
  brutality: 'power_offense',
  demon_form: 'power_offense',
  sadistic_nature: 'power_offense',
  panache: 'power_offense',
  inflame: 'power_buff',
  evolve: 'power_buff',
  defragment: 'power_buff',
  capacitor: 'power_buff',
  biased_cognition: 'power_buff',
  loop: 'power_buff',
  heat_sinks: 'power_buff',
  creative_ai: 'power_buff',
  hello_world: 'power_buff',
  machine_learning: 'power_buff',
  self_repair: 'power_buff',
  magnetism: 'power_buff',
  electrodynamics: 'power_electro',
  storm: 'power_electro',
  static_discharge: 'power_electro',
  dark_embrace: 'power_void',
  corruption: 'power_void',
  mayhem: 'power_void',
  echo_form: 'power_void',

  // Status & Curse semantic hues
  burn: 'fire_sac',
  wound: 'fire_sac',
  pain: 'fire_sac',
  injury: 'fire_sac',
  slimed: 'poison',
  parasite: 'poison',
};

function classifyCardBackdrop(card) {
  if (BACKDROP_OVERRIDES[card.id]) return BACKDROP_OVERRIDES[card.id];
  if (card.type === 'attack') return 'attack';
  if (card.type === 'status' || card.type === 'curse') return 'void_ctrl';
  const effects = card.effects ?? [];
  if (card.type === 'power') {
    if (effects.some(e => e.op === 'block' || e.status === 'barricade' || e.status === 'metallicize' || e.status === 'buffer')) {
      return 'power_block';
    }
    if (effects.some(e => e.orb === 'lightning' || e.status === 'electrodynamics' || e.status === 'storm')) {
      return 'power_electro';
    }
    if (effects.some(e => e.op === 'loseHp' || e.status === 'combust' || e.status === 'fire_breathing' || e.status === 'demon_form')) {
      return 'power_offense';
    }
    if (effects.some(e => e.status === 'dark_embrace' || e.status === 'corruption' || e.status === 'echo_form')) {
      return 'power_void';
    }
    return 'power_buff';
  }
  // Skills: HP-loss/Sacrifice -> Block/Frost -> Energy/Buff/Lightning/Plasma -> Void/Control
  if (effects.some(e => e.op === 'loseHp')) return 'fire_sac';
  if (effects.some(e =>
    e.op === 'block' || e.op === 'xBlock' || e.op === 'stackBlock' || e.op === 'autoShields' || e.op === 'doubleBlock'
    || (e.op === 'channelOrb' && e.orb === 'frost')
  )) {
    return 'block';
  }
  if (effects.some(e =>
    e.op === 'energy' || e.op === 'doubleEnergy' || e.op === 'aggregateEnergy' || e.op === 'heal'
    || e.op === 'gainTemporaryStrength' || e.op === 'doubleStrength' || e.op === 'spotWeakness' || e.op === 'gainFocus'
    || (e.op === 'channelOrb' && (e.orb === 'lightning' || e.orb === 'plasma'))
    || (e.op === 'gainStatus' && (e.status === 'double_tap' || e.status === 'strength' || e.status === 'dexterity' || e.status === 'artifact'))
  )) {
    return 'energy_buff';
  }
  return 'void_ctrl';
}

// ---------------------------------------------------------------------------
// Content Compilers
// ---------------------------------------------------------------------------
function compileCards({ ineffaCharacter, ext }) {
  // Localised card text ships as templates ("{effects.0.value}"); bake the numbers in at build time so
  // no raw placeholder ever reaches the player. Upgraded text resolves against the upgrade-merged card.
  const fillCardTemplate = (template, card) => (typeof template !== 'string' ? template
    : template.replace(/\{([\w.]+)\}/g, (token, path) => {
      const value = path.split('.').reduce((node, key) => (node == null ? undefined : node[key]), card);
      if (value == null || typeof value === 'object') throw new Error(`card '${card.id}' text placeholder ${token} is unresolved`);
      return String(value);
    }));
  const raw = readJson('data/cards.json');
  const zh = readJson('data/presentation/traveler.zh-CN.json');
  const zhCards = zh.cards ?? {};

  const byId = {};
  const byClass = {
    ironclad: [],
    colorless: [],
    status: [],
    curse: [],
  };

  // 1. Geo Traveler (75) + Status (4) + Curse (12) from data/cards.json
  for (const card of raw.cards) {
    const loc = zhCards[card.id];
    const cls =
      card.type === 'status' ? 'status'
        : card.type === 'curse' ? 'curse'
          : card.color === 'colorless' ? 'colorless'
            : 'ironclad';
    const merged = {
      ...card,
      class: cls,
      name: loc?.name ?? card.name,
      text: fillCardTemplate(loc?.textTemplate ?? card.text, card),
      upgradeText: fillCardTemplate(loc?.upgradeTextTemplate ?? card.upgradeText, { ...card, ...(card.upgrade ?? {}) }),
    };
    // Preserve STS1 Burn upgrade metadata (Burn -> Burn+: 2 -> 4 damage).
    if (merged.id === 'burn') {
      merged.sourceId = merged.sourceId ?? 'Burn';
      merged.burnDamage = merged.burnDamage ?? 2;
      merged.upgrade = { ...(merged.upgrade ?? {}), burnDamage: 4 };
      // Burn+ deals burnDamage (4); its shared {endTurnDamage} template must describe that, not the base 2.
      merged.upgradeText = fillCardTemplate(loc?.upgradeTextTemplate ?? card.upgradeText,
        { ...card, endTurnDamage: merged.upgrade.burnDamage });
    }
    byId[merged.id] = merged;
    byClass[cls].push(merged.id);
  }

  // 2. Status additions (Void — Act 3 Awakened One & Ineffa Turbo)
  for (const card of ext.statusAdditions) {
    if (!byId[card.id]) {
      byId[card.id] = { ...card, class: 'status' };
      byClass.status.push(card.id);
    }
  }

  // 3. Curse additions (Ascender's Bane — A10-A14)
  for (const card of ext.curseAdditions) {
    if (!byId[card.id]) {
      byId[card.id] = { ...card, class: 'curse' };
      byClass.curse.push(card.id);
    }
  }

  // 4. All 39 Colorless cards (35 pool + 4 special) from Pure JSON SSOT
  for (const card of ext.colorlessCards) {
    if (byId[card.id]) continue;
    const merged = {
      ...card,
      class: 'colorless',
      color: 'colorless',
      target: inferCardTarget(card),
    };
    byId[merged.id] = merged;
    byClass.colorless.push(merged.id);
  }

  const starterDecks = {
    ironclad: [...(raw.starter_deck?.cards ?? raw.starter_deck ?? [])],
  };

  const pools = {
    ...(raw.sourcePools ?? {}),
    ...(ext.colorlessPools ?? {}),
  };

  // 5. All 75 Ineffa (Defect) cards ONLY when ineffaCharacter=true
  if (ineffaCharacter) {
    byClass.defect = [];
    for (const card of ext.defectCards) {
      const enrich = ext.defectCardTextZh[card.id];
      const merged = {
        ...card,
        class: 'defect',
        color: 'blue',
        target: enrich?.target ?? inferCardTarget(card),
        text: card.text ?? enrich?.text ?? '',
        upgradeText: card.upgradeText ?? enrich?.upgradeText,
      };
      byId[merged.id] = merged;
      byClass.defect.push(merged.id);
    }
    starterDecks.defect = [...ext.defectStarterDeck];
    if (ext.defectPools) {
      pools.defect = ext.defectPools;
    }
  }

  // Attach deterministic semantic backdrop to every compiled card (strictly feature-flag pruned).
  for (const card of Object.values(byId)) {
    const backdrop = classifyCardBackdrop(card);
    if (!VALID_BACKDROPS.has(backdrop)) {
      throw new Error(`Invalid semantic backdrop '${backdrop}' for card '${card.id}'`);
    }
    card.backdrop = backdrop;
  }

  // Strict content audit invariants
  if (byClass.ironclad.length !== 75) {
    throw new Error(`Expected 75 Geo Traveler (ironclad) cards, got ${byClass.ironclad.length}`);
  }
  if (byClass.colorless.length !== 39) {
    throw new Error(`Expected 39 Colorless cards, got ${byClass.colorless.length}`);
  }
  if (byClass.status.length !== 5) {
    throw new Error(`Expected 5 Status cards, got ${byClass.status.length}`);
  }
  if (byClass.curse.length !== 13) {
    throw new Error(`Expected 13 Curse cards, got ${byClass.curse.length}`);
  }
  if (ineffaCharacter && byClass.defect.length !== 75) {
    throw new Error(`Expected 75 Ineffa (defect) cards, got ${byClass.defect.length}`);
  }

  return {
    byId,
    byClass,
    starterDecks,
    pools,
  };
}

function compileEnemies({ acts234, ext }) {
  const raw = readJson('data/enemies.json');
  const refinedArt = readJson('data/release/refined-monster-art.json');

  const byId = {};
  const byAct = { act1: [], act2: [], act3: [] };

  const addEnemy = (enemy, act) => {
    if (!byId[enemy.id]) {
      byId[enemy.id] = { ...enemy, act };
      byAct[`act${act}`].push(enemy.id);
    }
  };

  // Act 1 enemies (23 from data/enemies.json + 2 bosses from reborn/data/authorized_enemies_ext.json = 25)
  for (const enemy of raw.enemies) {
    addEnemy(enemy, enemy.act ?? 1);
  }
  for (const boss of ext.act1Bosses) {
    addEnemy(boss, 1);
  }

  // Act 2 enemies (17 from reborn/data/authorized_enemies_ext.json)
  for (const enemy of ext.act2Enemies) {
    addEnemy(enemy, 2);
  }

  // Act 3 enemies (18 from reborn/data/authorized_enemies_ext.json)
  for (const enemy of ext.act3Enemies) {
    addEnemy(enemy, 3);
  }

  // Attach refined monster art slot counts and verify ALL 42 refined monsters have real stats (zero stubs!).
  for (const asset of refinedArt.assets) {
    const entry = byId[asset.enemyId];
    if (!entry || !entry.hp || !Array.isArray(entry.intents)) {
      throw new Error(`Refined monster '${asset.enemyId}' is missing real enemy stats/intents`);
    }
    entry.artSlots = asset.slots?.length ?? 0;
  }

  const encounters = {};
  const act1Weak = [];
  const act1Hard = [];
  const act1Elite = [];
  const act1Boss = [];
  for (const enc of raw.encounters) {
    encounters[enc.id] = { ...enc, act: 1 };
    if (enc.tier === 'elite') act1Elite.push(enc.id);
    else if (enc.tier === 'boss') act1Boss.push(enc.id);
    else if (enc.pool === 'weak' || enc.tier === 'easy') act1Weak.push(enc.id);
    else act1Hard.push(enc.id);
  }

  // Add resolved Act 1 bosses (Hexaghost, Slime Boss) + Act 2 & Act 3 encounters
  for (const enc of ext.extraEncounters) {
    if (!encounters[enc.id]) {
      encounters[enc.id] = enc;
      if (enc.act === 1 && enc.tier === 'boss' && !act1Boss.includes(enc.id)) {
        act1Boss.push(enc.id);
      }
    }
  }

  // Acts 2 & 3 ONLY — strictly exclude Act 4 (TheEnding / CorruptHeart)!
  const pools = {
    act1: { weak: act1Weak, hard: act1Hard, elite: act1Elite, bosses: act1Boss },
  };
  for (const actEntry of acts234.acts) {
    if (actEntry.act !== 2 && actEntry.act !== 3) continue; // Strictly exclude Act 4!
    pools[`act${actEntry.act}`] = {
      id: actEntry.id,
      name: actEntry.name,
      weak: actEntry.weak ?? [],
      hard: actEntry.hard ?? [],
      elite: actEntry.elite ?? [],
      bosses: actEntry.bosses ?? [],
    };
  }

  const attackStyles = readJson('data/presentation/enemy-attacks.json');
  const departures = readJson('data/presentation/enemy-departures.json');
  for (const [motion, ids] of Object.entries(departures)) {
    if (!['flatten', 'dissolve'].includes(motion)) throw new Error(`Invalid enemy departure motion: ${motion}`);
    for (const id of ids) {
      if (!byId[id] || byId[id].departure) throw new Error(`Invalid enemy departure assignment: ${id}`);
      byId[id].departure = motion;
    }
  }
  for (const [enemyId, enemy] of Object.entries(byId)) {
    const styles = attackStyles[enemyId];
    if (!styles) throw new Error(`Missing attack presentation for ${enemyId}`);
    const attacks = new Set(enemy.intents.filter(intent =>
      intent.effects?.some(effect => ['damage', 'enemyVampireDamage'].includes(effect.op)) ||
      (enemyId === 'exploder' && intent.id === 'wait') // The armed fuse deals its damage in AI.afterAction.
    ).map(intent => intent.id));
    for (const id of new Set([...attacks, ...Object.keys(styles)])) {
      if (attacks.has(id) !== Boolean(styles[id])) throw new Error(`Attack presentation mismatch: ${enemyId}.${id}`);
    }
  }
  return { byId, byAct, encounters, pools, attackStyles, refinedArtMonsterCount: refinedArt.assets.length };
}

function compileRelics({ ineffaCharacter, ext }) {
  const raw = readJson('data/relics.json');
  const baseQueues = readJson('data/catalogs/sts1-relic-queues.json');
  const classQueues = readJson('data/catalogs/sts1-class-relic-queues.json');

  const excludedSourceIds = new Set([
    ...Object.values(classQueues.silent?.queues ?? {}).flat(),
    ...Object.values(classQueues.watcher?.queues ?? {}).flat(),
  ]);
  const baseSourceSet = new Set(Object.values(baseQueues.queues ?? {}).flat());
  // Keep shared relics that appear in baseQueues; only exclude class-exclusive Silent/Watcher sourceIds.
  for (const id of baseSourceSet) excludedSourceIds.delete(id);

  const defectSourceIds = new Set(
    Object.values(classQueues.defect?.queues ?? {}).flat().filter(id => !baseSourceSet.has(id)),
  );

  const byId = {};
  const byRarity = {};

  for (const relic of raw.relics) {
    if (SILENT_RELIC_IDS.has(relic.id) || WATCHER_RELIC_IDS.has(relic.id)) continue;
    if (relic.sourceId && excludedSourceIds.has(relic.sourceId)) continue;
    const isDefect = DEFECT_RELIC_IDS.has(relic.id) || (relic.sourceId && defectSourceIds.has(relic.sourceId));
    if (isDefect && !ineffaCharacter) continue;

    const entry = {
      ...relic,
      class: isDefect ? 'defect' : (relic.id === 'burning_blood' || relic.id === 'black_blood' ? 'ironclad' : 'shared'),
    };
    byId[entry.id] = entry;
    const rar = entry.rarity ?? 'special';
    if (!byRarity[rar]) byRarity[rar] = [];
    byRarity[rar].push(entry.id);
  }

  if (ineffaCharacter && ext.defectStarterRelic && !byId.cracked_core) {
    byId.cracked_core = ext.defectStarterRelic;
    if (!byRarity.starter) byRarity.starter = [];
    byRarity.starter.push('cracked_core');
  }

  const expectedRelics = ineffaCharacter ? 159 : 150;
  if (Object.keys(byId).length !== expectedRelics) {
    throw new Error(`Expected ${expectedRelics} relics, got ${Object.keys(byId).length}`);
  }

  const queues = {
    ironclad: baseQueues.queues,
  };
  if (ineffaCharacter && classQueues.defect?.queues) {
    queues.defect = classQueues.defect.queues;
  }

  return { byId, byRarity, queues };
}

function compilePotions({ ineffaCharacter, ext }) {
  const raw = readJson('data/potions.json');
  const byId = {};
  const byClass = { shared: [], ironclad: [] };
  const ironcladOnly = new Set(['blood_potion', 'elixir', 'heart_of_iron']);

  for (const potion of raw.potions) {
    if (SILENT_POTION_IDS.has(potion.id) || WATCHER_POTION_IDS.has(potion.id)) continue;
    if (DEFECT_POTION_IDS.has(potion.id) && !ineffaCharacter) continue;

    const cls = ironcladOnly.has(potion.id)
      ? 'ironclad'
      : DEFECT_POTION_IDS.has(potion.id) ? 'defect' : 'shared';
    byId[potion.id] = { ...potion, class: cls };
    if (!byClass[cls]) byClass[cls] = [];
    byClass[cls].push(potion.id);
  }

  if (ineffaCharacter) {
    if (!byClass.defect) byClass.defect = [];
    for (const p of ext.defectClassPotions) {
      if (!byId[p.id]) {
        byId[p.id] = p;
        byClass.defect.push(p.id);
      }
    }
  }

  const expectedPotions = ineffaCharacter ? 36 : 33;
  if (Object.keys(byId).length !== expectedPotions) {
    throw new Error(`Expected ${expectedPotions} potions, got ${Object.keys(byId).length}`);
  }

  return { byId, byClass, pool: Object.keys(byId).sort() };
}

function compileEvents() {
  const launch = readJson('data/release/launch-content.json');
  const rules = readJson('data/rules.json');
  const narrative = readJson('data/presentation/narrative.zh-CN.json');
  const copy = narrative.eventCopy ?? {};

  const byId = {};
  const byAct = { act1: [], act2: [], act3: [], shared: [] };

  for (const ev of launch.events ?? []) {
    // Exclude any hypothetical Act 4 / deferred event
    if (/heart|act4|ending/i.test(ev.id)) continue;
    const entry = {
      id: ev.id,
      originalId: ev.originalId ?? ev.id,
      act: ev.act,
      choices: ev.choices ?? [],
      eligibility: ev.eligibility ?? 'always',
      poolMode: ev.poolMode ?? 'standard',
      copy: copy[ev.id],
      params: rules.events?.[ev.id],
    };
    byId[ev.id] = entry;
    if (ev.act === 1 || ev.poolMode === 'restricted-seven') {
      byAct.act1.push(ev.id);
    } else if (ev.act === 2) {
      byAct.act2.push(ev.id);
    } else if (ev.act === 3) {
      byAct.act3.push(ev.id);
    } else {
      byAct.shared.push(ev.id);
    }
  }

  if (Object.keys(byId).length !== 49) {
    throw new Error(`Expected 49 Act 1-3 events, got ${Object.keys(byId).length}`);
  }

  return {
    byId,
    byAct,
    poolMode: rules.events?.poolMode ?? 'restricted-seven',
  };
}

function cleanThemeForFlags(rawTheme, { ineffaCharacter }) {
  const theme = structuredClone(rawTheme);
  const forbiddenRelics = new Set([
    ...SILENT_RELIC_IDS,
    ...WATCHER_RELIC_IDS,
    ...(ineffaCharacter ? [] : [...DEFECT_RELIC_IDS]),
  ]);
  const forbiddenPotions = new Set([
    ...SILENT_POTION_IDS,
    ...WATCHER_POTION_IDS,
    ...(ineffaCharacter ? [] : [...DEFECT_POTION_IDS]),
  ]);

  const forbiddenStatuses = new Set([
    // Silent-exclusive status icons (always excluded)
    'after_image', 'thousand_cuts', 'envenom', 'accuracy', 'infinite_blades',
    'noxious_fumes', 'blur', 'choked', 'burst', 'corpse_explosion', 'nightmare',
    'phantasmal', 'tools_of_the_trade', 'well_laid_plans', 'wraith_form', 'poison',
    // Watcher-exclusive status icons (always excluded)
    'battle_hymn', 'collect', 'energy_down', 'like_water', 'study', 'block_return',
    'wrath_next_turn', 'mark', 'rushdown', 'mental_fortress', 'nirvana', 'mantra',
    'devotion', 'deva_form', 'double_damage', 'end_turn_death', 'establishment',
    'foresight', 'free_attack', 'master_reality', 'omega', 'wave_of_the_hand',
    // Defect/Ineffa-exclusive status icons (excluded when ineffaCharacter=false)
    ...(ineffaCharacter ? [] : [
      'focus', 'bias', 'lock_on', 'energized_blue', 'heat_sinks', 'storm',
      'loop', 'electrodynamics', 'amplify', 'creative_ai', 'echo_form',
      'equilibrium', 'hello_world', 'machine_learning', 'rebound',
      'self_repair', 'static_discharge',
    ]),
  ]);

  const stripKeys = (obj, keySet) => {
    if (!obj || typeof obj !== 'object') return;
    for (const key of Object.keys(obj)) {
      if (keySet.has(key)) delete obj[key];
    }
  };

  stripKeys(theme.officialAssets?.battleRelicIcons, forbiddenRelics);
  stripKeys(theme.icon?.relic, forbiddenRelics);
  stripKeys(theme.icon?.potion, forbiddenPotions);
  stripKeys(theme.icon?.potionTint, forbiddenPotions);
  stripKeys(theme.icon?.status, forbiddenStatuses);

  // Keep only active characters in heroSlots and characterPortraits (strictly exclude Silent/Watcher/Raiden/etc.).
  const allowedChars = new Set(ineffaCharacter ? ['traveler', 'ironclad', 'menu', 'battle', 'select', 'ineffa', 'defect'] : ['traveler', 'ironclad', 'menu', 'battle', 'select']);
  const filterCharMap = obj => {
    if (!obj || typeof obj !== 'object') return undefined;
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      const low = k.toLowerCase();
      if (low === 'silent' || low === 'watcher' || low === 'raiden' || low === 'scaramouche') continue;
      if (!ineffaCharacter && (low === 'ineffa' || low === 'defect')) continue;
      if (allowedChars.has(low)) {
        if (v && typeof v === 'object' && !Number.isSafeInteger(v.id)) {
          out[k] = filterCharMap(v);
        } else {
          out[k] = v;
        }
      }
    }
    return out;
  };
  if (theme.icon?.heroSlots) {
    const hs = {};
    for (const [slotKey, slotVal] of Object.entries(theme.icon.heroSlots)) {
      hs[slotKey] = slotVal && typeof slotVal === 'object' && Number.isSafeInteger(slotVal.id)
        ? slotVal
        : filterCharMap(slotVal);
    }
    theme.icon.heroSlots = hs;
  }
  if (theme.icon?.characterPortraits) {
    theme.icon.characterPortraits = filterCharMap(theme.icon.characterPortraits);
  }

  const classProfiles = theme.officialAssets?.stsCardReference?.classProfiles;
  if (classProfiles && !ineffaCharacter) {
    delete classProfiles.ineffa;
  }
  return theme;
}

function compileRules({ ineffaCharacter, saveEnabled, cleanedTheme, acts234, ext }) {
  const rules = readJson('data/rules.json');
  const statusesRaw = readJson('data/statuses.json');
  const achievementsRaw = readJson('data/achievements.json');
  const narrative = readJson('data/presentation/narrative.zh-CN.json');
  const bgm = readJson('data/presentation/native_bgm.json');

  const achievements = achievementsRaw.filter(a => {
    const cls = (a.classFilter ?? '').toLowerCase();
    if (cls === 'silent' || cls === 'watcher') return false;
    if (cls === 'defect' && !ineffaCharacter) return false;
    return true;
  });

  const expectedAchievements = ineffaCharacter ? 19 : 16;
  if (achievements.length !== expectedAchievements) {
    throw new Error(`Expected ${expectedAchievements} achievements, got ${achievements.length}`);
  }

  // Merge base statuses + colorless + Act 2-3 (+ Defect statuses ONLY when ineffaCharacter=true)
  const statusMap = new Map();
  for (const s of (statusesRaw.statuses ?? statusesRaw)) {
    if (s?.id) statusMap.set(s.id, s);
  }
  for (const s of ext.extraStatuses) {
    if (s?.id && !statusMap.has(s.id)) statusMap.set(s.id, s);
  }
  if (ineffaCharacter) {
    for (const s of ext.defectStatuses) {
      if (s?.id && !statusMap.has(s.id)) statusMap.set(s.id, s);
    }
  }
  const mergedStatuses = [...statusMap.values()];

  // Acts 1-3 ONLY (Act 4 strictly excluded).
  const acts = [
    {
      act: 1,
      id: 'Exordium',
      name: '塔底',
      floorStart: 1,
      floorEnd: 17,
      generatedRows: rules.map?.generatedRows ?? 15,
      treasureFloor: rules.map?.treasureFloor ?? 9,
      campFloor: rules.map?.restFloor ?? 15,
      bossFloor: rules.map?.bossFloor ?? 16,
    },
    ...acts234.acts
      .filter(a => a.act === 2 || a.act === 3)
      .map(a => ({
        act: a.act,
        id: a.id,
        name: a.name,
        floorStart: a.floorStart,
        floorEnd: a.floorEnd,
        generatedRows: a.generatedRows,
        treasureFloor: a.treasureFloor,
        campFloor: a.campFloor,
        bossFloor: a.bossFloor,
        upgradedCardChanceA0: a.upgradedCardChanceA0,
      })),
  ];

  // Compact runtime theme tokens (strip prose notes & unreferenced debug blobs).
  const official = cleanedTheme.officialAssets;
  const reference = official.stsCardReference;
  // Card frame palette SSOT: matte element/class bodies + metal rarity trims, keyed by cp1 role names.
  const cardFramesRaw = readJson('data/presentation/card-frames.json');
  const hexPattern = /^#[0-9A-F]{6}$/;
  const frameBodies = {};
  for (const [key, b] of Object.entries(cardFramesRaw.bodies)) {
    for (const role of ['outer', 'body', 'bevel', 'shade']) {
      if (!hexPattern.test(b[role] ?? '')) throw new Error(`card-frames.json bodies.${key}.${role} must be #RRGGBB`);
    }
    frameBodies[key] = { outer: b.outer, body: b.body, bevel: b.bevel, shade: b.shade, artWell: b.artWell ?? b.shade };
  }
  const frameRarities = {};
  // WCAG relative luminance; the banner carries the white title text, so it must stay >= 4.5:1 against white.
  const luminance = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const [key, r] of Object.entries(cardFramesRaw.rarities)) {
    for (const tone of ['main', 'highlight', 'fold', 'banner', 'bannerFold']) {
      if (!hexPattern.test(r[tone] ?? '')) throw new Error(`card-frames.json rarities.${key}.${tone} must be #RRGGBB`);
    }
    if (1.05 / (luminance(r.banner) + 0.05) < 4.5) {
      throw new Error(`card-frames.json rarities.${key}.banner is too light for white title text (< 4.5:1)`);
    }
    frameRarities[key] = { frame: r.main, banner: r.banner, frameHighlight: r.highlight, bannerHighlight: r.highlight,
      plaque: r.highlight, frameShadow: r.fold, bannerFold: r.bannerFold };
  }
  for (const [alias, target] of Object.entries(cardFramesRaw.rarityAliases ?? {})) {
    if (!frameRarities[target]) throw new Error(`card-frames.json rarity alias '${alias}' -> unknown '${target}'`);
    frameRarities[alias] = frameRarities[target];
  }
  const classBodies = { ...(cardFramesRaw.classBodies ?? {}) };
  // Character overrides (e.g. Ineffa's steel-blue nameplate) outrank element bodies but never colorless/status/curse.
  const overrideClassBodies = {};
  const characterBodies = {};
  for (const [charId, o] of Object.entries(cardFramesRaw.characterOverrides ?? {})) {
    if (charId === 'ineffa' && !ineffaCharacter) continue;
    for (const role of ['outer', 'body', 'bevel', 'shade']) {
      if (!hexPattern.test(o[role] ?? '')) throw new Error(`card-frames.json characterOverrides.${charId}.${role} must be #RRGGBB`);
    }
    const key = `character:${charId}`;
    frameBodies[key] = { outer: o.outer, body: o.body, bevel: o.bevel, shade: o.shade, artWell: o.artWell ?? o.shade };
    characterBodies[charId] = key;
    for (const cls of o.classes ?? []) overrideClassBodies[cls] = key;
  }
  for (const key of [...Object.values(classBodies), cardFramesRaw.fallbackBody]) {
    if (!frameBodies[key]) throw new Error(`card-frames.json references unknown body '${key}'`);
  }
  if (!frameRarities[cardFramesRaw.fallbackRarity]) throw new Error('card-frames.json fallbackRarity is unknown');
  const energyCoresRaw = readJson('data/presentation/energy-cores.json');
  for (const elKey of energyCoresRaw.order ?? Object.keys(energyCoresRaw.elements ?? {})) {
    const spec = energyCoresRaw.elements?.[elKey];
    if (!spec?.assetPath || !existsSync(join(ROOT, spec.assetPath))) {
      throw new Error(`Missing energy core asset for '${elKey}': ${spec?.assetPath}`);
    }
  }
  const characterToElement = { ...(energyCoresRaw.bindings?.characterToElement ?? {}) };
  const classToElement = { ...(energyCoresRaw.bindings?.classToElement ?? {}) };
  if (!ineffaCharacter) {
    delete characterToElement.ineffa;
    delete classToElement.defect;
    delete classToElement.blue;
  }
  const energyCores = {
    sizes: energyCoresRaw.sizes,
    cardShadow: energyCoresRaw.cardShadow,
    depletedSpec: energyCoresRaw.depletedSpec,
    inlineIcon: energyCoresRaw.inlineIcon,
    bindings: {
      defaultElement: energyCoresRaw.bindings?.defaultElement ?? 'geo',
      characterToElement,
      classToElement,
    },
    order: energyCoresRaw.order,
    elements: energyCoresRaw.elements,
  };
  for (const elKey of energyCoresRaw.order ?? []) {
    if (!frameBodies[elKey]) throw new Error(`card-frames.json is missing a body for element '${elKey}'`);
  }

  const compactTheme = {
    cardFrame: { bodies: frameBodies, rarities: frameRarities, classBodies, overrideClassBodies, characterBodies,
      fallbackBody: cardFramesRaw.fallbackBody, fallbackRarity: cardFramesRaw.fallbackRarity, backdrops: reference.cardBackdrops },
    energyCores,
    canvas: cleanedTheme.canvas,
    color: cleanedTheme.color,
    font: cleanedTheme.font,
    space: cleanedTheme.space,
    image: cleanedTheme.image,
    icon: cleanedTheme.icon,
    layout: {
      card: cleanedTheme.layout?.card,
      hand: cleanedTheme.layout?.hand,
      hpBar: cleanedTheme.layout?.hpBar,
      enemyRow: cleanedTheme.layout?.enemyRow,
      topBar: cleanedTheme.layout?.topBar,
    },
    officialAssets: {
      refinedBattlePlacement: cleanedTheme.officialAssets?.refinedBattlePlacement,
      battleCardBodyMaterials: cleanedTheme.officialAssets?.battleCardBodyMaterials,
      battleBannerByRarity: cleanedTheme.officialAssets?.battleBannerByRarity,
      battleRelicIcons: cleanedTheme.officialAssets?.battleRelicIcons,
      classProfiles: cleanedTheme.officialAssets?.stsCardReference?.classProfiles,
    },
  };

  return {
    features: {
      ineffaCharacter,
      saveEnabled,
      maxAscension: 14,
      maxAct: 3,
      characters: ineffaCharacter ? ['ironclad', 'defect'] : ['ironclad'],
    },
    rules,
    statuses: mergedStatuses,
    achievements,
    theme: compactTheme,
    strings: {
      locale: narrative.locale,
      title: narrative.title,
      role: narrative.role,
      flow: narrative.flow,
      merchant: narrative.merchant,
      combatIntros: narrative.combatIntros,
    },
    bgm: bgm.cues ?? bgm,
    acts,
  };
}

// ---------------------------------------------------------------------------
// Art Primitives Compiler (REAL repo art JSONs only, ZERO PNG reads!)
// Compact primitive tuple: {shapeCode, x, y, w, h, rot, r, g, b, a}
// where shapeCode: 1=rect(100001), 2=circle(100002), 3=triangle(100003)
// ---------------------------------------------------------------------------
function shapeCode(imageId) {
  if (imageId === 100002) return 2;
  if (imageId === 100003) return 3;
  return 1;
}

// Optional transform columns follow RGBA: scaleY, image override, rotationX/Y, scaleX.
// Trim default suffixes to keep the production bundle small.
function artTransform(sx = 1, sy = 1, rx = 0, ry = 0, image = 0) {
  const values = [sy, image, +rx.toFixed(4), +ry.toFixed(4), sx];
  const defaults = [1, 0, 0, 0, 1];
  while (values.length && values.at(-1) === defaults[values.length - 1]) values.pop();
  return values;
}

function compactStandardRow(r) {
  // Standard native row: [img, x, y, w, h, px, py, ax1, ay1, ax2, ay2, sx, sy, rot, R, G, B, A, ...]
  return [
    r[20] === 1 ? 4 : shapeCode(r[0]),
    round2(r[1]), round2(r[2]),
    round2(r[3]), round2(r[4]),
    round2(r[13] ?? 0),
    r[14] ?? 255, r[15] ?? 255, r[16] ?? 255, r[17] ?? 255,
    ...artTransform(r[11], r[12], r[18], r[19]),
  ];
}

function compactShapeToRow(shape, canvasW, canvasH) {
  const [r, g, b] = hexToRgb(shape.colour);
  const a = Math.round((shape.opacity ?? 1) * 255);
  if (shape.type === 'rect' && Array.isArray(shape.box)) {
    const [x, y, w, h] = shape.box;
    return [1, round2(x + w / 2 - canvasW / 2), round2(canvasH / 2 - (y + h / 2)), round2(w), round2(h), 0, r, g, b, a];
  }
  if (shape.type === 'polygon' && Array.isArray(shape.points) && shape.points.length) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [px, py] of shape.points) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const w = Math.max(1, maxX - minX);
    const h = Math.max(1, maxY - minY);
    return [3, round2((minX + maxX) / 2 - canvasW / 2), round2(canvasH / 2 - (minY + maxY) / 2), round2(w), round2(h), 0, r, g, b, a];
  }
  return [1, 0, 0, 1, 1, 0, r, g, b, a];
}

function compactCardIconPack(relPath) {
  const raw = readJson(relPath);
  const out = {};
  let totalPrimitives = 0;
  let maxPerCard = 0;
  for (const [cardId, card] of Object.entries(raw.cards ?? {})) {
    const rows = (card.rows ?? []).map(compactStandardRow);
    totalPrimitives += rows.length;
    if (rows.length > maxPerCard) maxPerCard = rows.length;
    out[cardId] = {
      count: rows.length,
      rows,
    };
  }
  return {
    cardCount: Object.keys(out).length,
    totalPrimitives,
    maxPerCard,
    canvas: raw.canvas ?? [120, 82],
    cards: out,
  };
}

function compileArt({ ineffaCharacter, rawTheme, enemies }) {
  // 1. Lumine (Traveler-Geo) real art JSONs
  const lumineSelectionRaw = readJson('art/characters/traveler-geo/portraits/battle133/lumine-native-v1.json');
  const lumineBattleRaw = readJson('art/characters/traveler-geo/portraits/battle133/battle-stage-fit.json');
  const selBudgetRaw = readJson('art/performance/selection-budget-v1.json');
  const lumineIdleRaw = readJson('art/characters/traveler-geo/idle-approved-v1/native-idle-210.json');

  const lumine = {
    selection: {
      width: lumineSelectionRaw.width,
      height: lumineSelectionRaw.height,
      count: lumineSelectionRaw.count,
      batchSize: 60,
      rows: lumineSelectionRaw.rows.map(compactStandardRow),
    },
    battle133: {
      width: lumineBattleRaw.width,
      height: lumineBattleRaw.height,
      count: lumineBattleRaw.count,
      batchSize: 60,
      rows: lumineBattleRaw.rows.map(compactStandardRow),
    },
    slot: {
      width: selBudgetRaw.assets.avatar96.width,
      height: selBudgetRaw.assets.avatar96.width,
      count: selBudgetRaw.assets.avatar96.count,
      batchSize: 60,
      rows: selBudgetRaw.assets.avatar96.rows.map(compactStandardRow),
    },
    idleApprovedMeta: {
      width: lumineIdleRaw.width,
      height: lumineIdleRaw.height,
      count: lumineIdleRaw.count,
      bands: lumineIdleRaw.bands?.length ?? 0,
      period: lumineIdleRaw.period ?? 2.2,
      renderProfile: lumineIdleRaw.renderProfile,
    },
  };

  // 2. All 42 refined monsters + compile-time per-enemy intentBaseY (0 runtime loops)
  const refinedRaw = readJson('data/release/refined-monster-art.json');
  const monsters = {};
  const monsterIntentY = {};
  const INTENT_Y_OVERRIDES = { hexaghost: 142 };
  const isDegenerateAxis = deg => Math.abs(Math.abs(deg || 0) - 90) < 5;
  const resolveIntentY = (enemyId, solidTop) => {
    if (INTENT_Y_OVERRIDES[enemyId] !== undefined) return INTENT_Y_OVERRIDES[enemyId];
    if (enemyId === 'collector') {
      return Math.max(128, Math.min(154, Math.floor(Math.max(solidTop, 118) + 26 + 0.5)));
    }
    return Math.max(104, Math.min(166, Math.floor(solidTop + 26 + 0.5)));
  };
  let monsterTotalPrimitives = 0;
  let monsterMaxPrimitives = 0;
  for (const asset of refinedRaw.assets) {
    const scale = asset.enemyId === 'collector' ? 2.08 : 1.78;
    let solidTop = -Infinity;
    const rows = (asset.slots ?? []).map(slot => {
      const rotX = Array.isArray(slot.rotation) ? (slot.rotation[0] ?? 0) : 0;
      const rotY = Array.isArray(slot.rotation) ? (slot.rotation[1] ?? 0) : 0;
      const rotZ = Array.isArray(slot.rotation) ? (slot.rotation[2] ?? 0) : (slot.rotation ?? 0);
      const alpha = slot.colour?.[3] ?? 255;
      const w = Math.abs((slot.size?.[0] ?? 0) * (slot.scale?.[0] ?? 1));
      const h = Math.abs((slot.size?.[1] ?? 0) * (slot.scale?.[1] ?? 1));
      if (alpha > 0 && !isDegenerateAxis(rotX) && !isDegenerateAxis(rotY) && Math.min(w, h) >= 4 && Math.max(w, h) <= 250) {
        const rad = (rotZ * Math.PI) / 180;
        const halfH = (w * Math.abs(Math.sin(rad)) + h * Math.abs(Math.cos(rad))) / 2;
        const top = ((slot.position?.[1] ?? 0) + halfH) * scale;
        if (top > solidTop) solidTop = top;
      }
      return [
        shapeCode(slot.image),
        round2(slot.position?.[0] ?? 0),
        round2(slot.position?.[1] ?? 0),
        round2(slot.size?.[0] ?? 1),
        round2(slot.size?.[1] ?? 1),
        round2(rotZ),
        slot.colour?.[0] ?? 255,
        slot.colour?.[1] ?? 255,
        slot.colour?.[2] ?? 255,
        alpha,
        ...artTransform(slot.scale?.[0], slot.scale?.[1], rotX, rotY),
      ];
    });
    monsterTotalPrimitives += rows.length;
    if (rows.length > monsterMaxPrimitives) monsterMaxPrimitives = rows.length;
    monsters[asset.enemyId] = {
      count: rows.length,
      batchSize: 60,
      rows,
    };
    monsterIntentY[asset.enemyId] = resolveIntentY(asset.enemyId, Number.isFinite(solidTop) ? solidTop : 88);
  }

  // Some production enemies have only the small native silhouette. Compile
  // just the missing IDs; detailed art stays authoritative where it exists.
  const lowcost = readJson('data/presentation/lowcost-enemy-art.json');
  for (const [id, enemy] of Object.entries(enemies)) {
    if (monsters[id]) continue;
    const shapes = lowcost.assets[id]?.shapes;
    if (!shapes?.length || shapes.length > lowcost.capacity) throw new Error(`Missing or oversized native art for ${id}`);
    const scale = id === 'collector' ? 2.08 : 1.78;
    let solidTop = -Infinity;
    const rows = shapes.map(({ image, x, y, w, h, rotation, colour }) => {
      if (![100001, 100002, 100003].includes(image) || !(w > 0 && h > 0) || !/^#[0-9a-f]{6}$/i.test(colour)) {
        throw new Error(`Invalid native shape in ${id}`);
      }
      const rotZ = rotation ?? 0;
      if (Math.min(w, h) >= 4 && Math.max(w, h) <= 250) {
        const rad = (rotZ * Math.PI) / 180;
        const halfH = (w * Math.abs(Math.sin(rad)) + h * Math.abs(Math.cos(rad))) / 2;
        const top = (y + halfH) * scale;
        if (top > solidTop) solidTop = top;
      }
      const rgb = [1, 3, 5].map(start => parseInt(colour.slice(start, start + 2), 16));
      return [shapeCode(image), x, y, w, h, rotZ, ...rgb, 255];
    });
    monsters[id] = { count: rows.length, batchSize: 60, rows };
    monsterIntentY[id] = resolveIntentY(id, Number.isFinite(solidTop) ? solidTop : 88);
    enemy.artSlots = rows.length;
    monsterTotalPrimitives += rows.length;
    monsterMaxPrimitives = Math.max(monsterMaxPrimitives, rows.length);
  }

  // 3. Card icons (Traveler always; Defect ONLY when ineffaCharacter=true)
  const travelerCardIcons = compactCardIconPack('art/cards/traveler-geo-transparent/native-icons-120x82.json');
  const cardIcons = {
    traveler: travelerCardIcons,
  };

  // 4. Chapter battle scenes (Acts 1, 2, 3)
  const chapterRaw = chapterBattleScenes(rawTheme);
  const compactScene = actSlots => actSlots.map(slot => (slot === false ? false : [
    slot[10] ? 4 : shapeCode(slot[0]),
    round2(slot[1]), round2(slot[2]),
    round2(slot[3]), round2(slot[4]),
    round2(slot[9] ?? 0),
    slot[11] ?? 255, slot[12] ?? 255, slot[13] ?? 255, slot[14] ?? 255,
    ...(slot[15] || slot[16] ? [1, 0, slot[15], slot[16]] :
      slot[10] ? [slot[8]] : slot[0] > 100006 ? [1, slot[0]] : []),
  ]));
  const chapterBattleScene = {
    slotCount: chapterRaw.slotCount,
    batchSize: chapterRaw.batchSize,
    acts: chapterRaw.rows.map(compactScene),
    collector: compactScene(chapterRaw.collector),
    hexaghost: compactScene(chapterRaw.hexaghost),
  };

  // 5. Title art (background + logo)
  const titleBgRaw = readJson('data/presentation/native-menu-sts1.json');
  const titleLogoRaw = readJson('data/presentation/native-menu-sts1-logo.json');
  const titleArt = {
    background: {
      width: titleBgRaw.width,
      height: titleBgRaw.height,
      count: titleBgRaw.shapes.length,
      batchSize: 60,
      rows: titleBgRaw.shapes.map(s => compactShapeToRow(s, titleBgRaw.width, titleBgRaw.height)),
    },
    logo: {
      width: titleLogoRaw.width,
      height: titleLogoRaw.height,
      count: titleLogoRaw.shapes.length,
      batchSize: 60,
      rows: titleLogoRaw.shapes.map(s => compactShapeToRow(s, titleLogoRaw.width, titleLogoRaw.height)),
    },
  };

  const summary = {
    lumineBattle133: lumine.battle133.count,
    lumineSelection: lumine.selection.count,
    lumineSlot: lumine.slot.count,
    lumineIdleApproved: lumine.idleApprovedMeta.count,
    monsterCount: Object.keys(monsters).length,
    monsterTotalPrimitives,
    monsterMaxPrimitives,
    travelerCardIconsCount: travelerCardIcons.cardCount,
    travelerCardIconsPrimitives: travelerCardIcons.totalPrimitives,
    chapterBattleSceneSlots: chapterBattleScene.slotCount,
    titleBackgroundPrimitives: titleArt.background.count,
    titleLogoPrimitives: titleArt.logo.count,
  };

  const fallbackInk = hexToRgb(rawTheme.officialAssets.stsCardReference.portraitInk);
  const cardFallback = Object.fromEntries(['attack', 'skill', 'power'].map(kind => [
    kind, { count: 1, rows: [[1, 0, 0, 48, 48, 0, ...fallbackInk, 255, 1, rawTheme.icon.cardArt[kind]]] },
  ]));
  const art = {
    cardFallback,
    rowFormat: 'shapeCode(1=rect,2=circle,3=tri,4=rightHalfTri),x,y,w,h,rotZ,r,g,b,a[,scaleY,image,rotX,rotY,scaleX]',
    maxDirectChildrenPerGroup: 60,
    lumine,
    monsters,
    monsterIntentY,
    cardIcons,
    chapterBattleScene,
    slashBladeAxes: slashBladeFaces().map(({ rx, ry, rotation }) => [round2(rx), round2(ry), round2(rotation)]),
    titleArt,
    summary,
  };

  // 6. Ineffa art & Defect card icons ONLY when ineffaCharacter=true!
  if (ineffaCharacter) {
    const ineffaBattleRaw = readJson('art/characters/defect-ineffa/battle133/battle-stage-fit.json');
    const ineffaSelectRaw = readJson('art/characters/defect-ineffa/selection/ineffa-selection-fg.json');
    const ineffaSlotRaw = readJson('art/characters/defect-ineffa/slot/ineffa-slot-icon.json');
    const defectCardIcons = compactCardIconPack('art/cards/defect-ineffa-transparent/native-icons-120x82.json');

    art.ineffa = {
      battle133: {
        width: ineffaBattleRaw.width,
        height: ineffaBattleRaw.height,
        count: ineffaBattleRaw.count,
        batchSize: 60,
        rows: ineffaBattleRaw.rows.map(compactStandardRow),
      },
      selection: {
        width: ineffaSelectRaw.width,
        height: ineffaSelectRaw.height,
        count: ineffaSelectRaw.count,
        batchSize: 60,
        rows: ineffaSelectRaw.rows.map(compactStandardRow),
      },
      slot: {
        width: ineffaSlotRaw.width,
        height: ineffaSlotRaw.height,
        count: ineffaSlotRaw.count,
        batchSize: 60,
        rows: ineffaSlotRaw.rows.map(compactStandardRow),
      },
    };
    art.cardIcons.defect = defectCardIcons;
    summary.ineffaBattle133 = art.ineffa.battle133.count;
    summary.ineffaSelection = art.ineffa.selection.count;
    summary.ineffaSlot = art.ineffa.slot.count;
    summary.defectCardIconsCount = defectCardIcons.cardCount;
    summary.defectCardIconsPrimitives = defectCardIcons.totalPrimitives;
  }

  return art;
}

// ---------------------------------------------------------------------------
// Exclusion Audit (Zero Deferred Leakage Proof)
// ---------------------------------------------------------------------------
const ALWAYS_FORBIDDEN = [
  /\bsilent\b/i,
  /\bwatcher\b/i,
  /\boriginal_v4\b/i,
  /\bcorrupt_heart\b/i,
  /\bact4\b/i,
  /\btheending\b/i,
  /\bscaramouche\b/i,
  /\braiden\b/i,
  /\bsnake_skull\b/i,
  /\bdamaru\b/i,
  /\bpoison_potion\b/i,
];

const INEFFA_DISABLED_FORBIDDEN = [
  /\bineffa\b/i,
  /\bdefect\b/i,
  /\bcracked_core\b/i,
  /\bdata_disk\b/i,
  /\bsymbiotic_virus\b/i,
  /\bgold_plated_cables\b/i,
  /\bemotion_chip\b/i,
  /\brunic_capacitor\b/i,
  /\binserter\b/i,
  /\bfrozen_core\b/i,
  /\bnuclear_battery\b/i,
  /\bfocus_potion\b/i,
  /\bdualcast\b/i,
  /\bstrike_blue\b/i,
  /\bdefend_blue\b/i,
  /\bmeteor_strike\b/i,
  /\bhyperbeam\b/i,
  /\belectrodynamics\b/i,
  /\ball_for_one\b/i,
  /\becho_form\b/i,
  /\bbiased_cognition\b/i,
  /\bcreative_ai\b/i,
  /\bdefectFinal\b/,
  /\benergized_blue\b/i,
  /\block_on\b/i,
  /\borbArcHost\b/,
  /\bslotIneffa\b/,
];

export function runExclusionAudit(emittedFiles, { ineffaCharacter }) {
  const violations = [];
  for (const { relPath, content } of emittedFiles) {
    for (const pattern of ALWAYS_FORBIDDEN) {
      if (pattern.test(content)) {
        violations.push(`${relPath} matched always-forbidden pattern ${pattern}`);
      }
    }
    if (!ineffaCharacter) {
      // data_rules.lua has the boolean feature flag key `ineffaCharacter=false`;
      // packed runtime scripts may also reference feature-flag branches or comments stripped before audit.
      const scrubbed = relPath.endsWith('data_rules.lua')
        ? content.replace(/\bineffaCharacter=false\b/g, '')
        : content;
      for (const pattern of INEFFA_DISABLED_FORBIDDEN) {
        if (pattern.test(scrubbed)) {
          violations.push(`${relPath} matched ineffa-disabled pattern ${pattern}`);
        }
      }
    }
  }
  if (violations.length) {
    throw new Error(`Deferred feature leakage detected!\n  - ${violations.join('\n  - ')}`);
  }
  return {
    passed: true,
    alwaysExcludedChecked: ALWAYS_FORBIDDEN.map(r => r.source),
    ineffaFlagExcluded: !ineffaCharacter,
    ineffaPatternsChecked: ineffaCharacter ? [] : INEFFA_DISABLED_FORBIDDEN.map(r => r.source),
    filesAudited: emittedFiles.length,
  };
}

// ---------------------------------------------------------------------------
// Main Single-Pass Compiler Entry
// ---------------------------------------------------------------------------
export function compileReborn(options = {}) {
  const t0 = performance.now();
  const ineffaCharacter = options.ineffaCharacter === true;
  const saveEnabled = options.saveEnabled === true;
  const nativeImpact = options.nativeImpact === true;
  const outDir = resolve(ROOT, options.outDir ?? 'build/reborn');
  const contentDir = join(outDir, 'lua', 'content');
  const uiDir = join(outDir, 'ui');

  mkdirSync(contentDir, { recursive: true });
  mkdirSync(uiDir, { recursive: true });

  const rawTheme = readJson('data/presentation/ui_theme.json');
  const cleanedTheme = cleanThemeForFlags(rawTheme, { ineffaCharacter });
  const acts234 = readJson('data/catalogs/sts1-acts234.json');
  const ext = loadPureJsonSsotExt({ ineffaCharacter });

  // 1. Build UI spec & validate strictly (including repo assertNativeUiCapacity)
  const registry = readJson('data/presentation/official_asset_registry.json');
  const impactAnimationId = nativeImpact ? registry.uiAnimation.assets.impact.id : undefined;
  const uiSpec = buildUiSpec({ theme: cleanedTheme, ineffaCharacter, saveEnabled, impactAnimationId });

  // 2. Compile all content modules
  const dataCards = compileCards({ ineffaCharacter, ext });
  const dataEnemies = compileEnemies({ acts234, ext });
  const dataRelics = compileRelics({ ineffaCharacter, ext });
  const dataPotions = compilePotions({ ineffaCharacter, ext });
  const dataEvents = compileEvents();
  const dataRules = compileRules({ ineffaCharacter, saveEnabled, cleanedTheme, acts234, ext });
  dataRules.groundStrikeImages = Object.fromEntries(
    ['impactBrush', 'pointFlash', 'groundCrack', 'cluster', 'stone']
      .map(key => [key, registry.image.assets[key].id]),
  );
  const intentRegistryKeys = {
    halo: 'intentHalo',
    attackT1: 'intentAttackT1',
    attackT2: 'intentAttackT2',
    attackT3: 'intentAttackT3',
    attackT4: 'intentAttackT4',
    attackT5: 'intentAttackT5',
    attackT6: 'intentAttackT6',
    defend: 'intentDefend',
    buff: 'intentBuff',
    debuff: 'intentDebuff',
    strongDebuff: 'intentStrongDebuff',
    defendBuff: 'intentDefendBuff',
    unknown: 'intentUnknown',
    stunned: 'intentStunned',
    escape: 'intentEscape',
    split: 'intentSplit',
    charge: 'intentCharge',
    heal: 'intentHeal',
  };
  for (const [themeKey, regKey] of Object.entries(intentRegistryKeys)) {
    const regId = registry.image.assets[regKey]?.id;
    if (cleanedTheme.icon.intent?.[themeKey] !== regId) {
      throw new Error(`Intent image catalog mismatch for ${themeKey}: theme=${cleanedTheme.icon.intent?.[themeKey]} registry=${regId}`);
    }
  }
  dataRules.sound = {};
  for (const [id, entry] of Object.entries(registry.sound.assets)) {
    if (cleanedTheme.sound[entry.use] !== Number(id)) throw new Error(`Sound catalog mismatch for ${entry.use}`);
    dataRules.sound[entry.use] = Number(id);
  }
  const dataArt = compileArt({ ineffaCharacter, rawTheme, enemies: dataEnemies.byId });

  const luaModules = [
    ['data_cards.lua', dataCards],
    ['data_enemies.lua', dataEnemies],
    ['data_relics.lua', dataRelics],
    ['data_potions.lua', dataPotions],
    ['data_events.lua', dataEvents],
    ['data_rules.lua', dataRules],
    ['data_art.lua', dataArt],
    ['ui_spec.lua', {
      layout: uiSpec.layout,
      templates: uiSpec.templates,
      templatePrefabIds: uiSpec.templatePrefabIds,
      stats: uiSpec.stats,
    }],
  ];

  const emittedFiles = [];
  const luaStats = {};
  let totalLuaBytes = 0;

  for (const [fileName, payload] of luaModules) {
    const header = `-- Generated by scripts/compile.mjs (ineffaCharacter=${ineffaCharacter}, saveEnabled=${saveEnabled}). Do not edit.\n`;
    const source = `${header}return ${toLua(payload)}\n`;
    // Verify Lua 5.3 syntax on every generated module!
    luaparse.parse(Buffer.from(source, 'utf8').toString('latin1'), {
      luaVersion: '5.3',
      encodingMode: 'pseudo-latin1',
    });
    const outPath = join(contentDir, fileName);
    writeFileSync(outPath, source, 'utf8');
    const bytes = Buffer.byteLength(source, 'utf8');
    totalLuaBytes += bytes;
    luaStats[fileName] = { bytes, sha256: sha256(source) };
    emittedFiles.push({ relPath: `lua/content/${fileName}`, content: source });
  }

  // 3. Emit UI JSON files
  const layoutJson = JSON.stringify(uiSpec.layout, null, 2) + '\n';
  const templatesJson = JSON.stringify(uiSpec.templates, null, 2) + '\n';
  writeFileSync(join(uiDir, 'game-ui.json'), layoutJson, 'utf8');
  writeFileSync(join(uiDir, 'game-ui-templates.json'), templatesJson, 'utf8');
  emittedFiles.push(
    { relPath: 'ui/game-ui.json', content: layoutJson },
    { relPath: 'ui/game-ui-templates.json', content: templatesJson },
  );

  // 4. Run exclusion audit BEFORE writing final manifest
  const exclusionAudit = runExclusionAudit(emittedFiles, { ineffaCharacter });

  const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;

  const cardsByClass = Object.fromEntries(
    Object.entries(dataCards.byClass).map(([k, list]) => [k, list.length]),
  );
  const enemiesByAct = Object.fromEntries(
    Object.entries(dataEnemies.byAct).map(([k, list]) => [k, list.length]),
  );

  const manifest = {
    schemaVersion: 1,
    compiler: 'scripts/compile.mjs',
    features: {
      nativeImpact,
      ineffaCharacter,
      saveEnabled,
      maxAscension: 14,
      maxAct: 3,
    },
    ui: {
      S: uiSpec.stats.S,
      T: uiSpec.stats.T,
      D: uiSpec.stats.D,
      estimatedCombatHudControls: uiSpec.stats.estimatedCombatHudControls,
      maxDirectChildren: uiSpec.stats.maxDirectChildren,
      templateCount: uiSpec.stats.templateCount,
      templatePrefabIds: uiSpec.templatePrefabIds,
      byTemplate: uiSpec.stats.byTemplate,
      gameUiJsonBytes: Buffer.byteLength(layoutJson, 'utf8'),
      gameUiTemplatesJsonBytes: Buffer.byteLength(templatesJson, 'utf8'),
    },
    content: {
      cards: Object.keys(dataCards.byId).length,
      cardsByClass,
      enemies: Object.keys(dataEnemies.byId).length,
      enemiesByAct,
      refinedArtMonsters: dataEnemies.refinedArtMonsterCount,
      encounters: Object.keys(dataEnemies.encounters).length,
      relics: Object.keys(dataRelics.byId).length,
      potions: Object.keys(dataPotions.byId).length,
      events: Object.keys(dataEvents.byId).length,
      achievements: dataRules.achievements.length,
      statuses: dataRules.statuses.length,
      acts: dataRules.acts.length,
    },
    art: dataArt.summary,
    lua: {
      moduleCount: luaModules.length,
      totalBytes: totalLuaBytes,
      modules: luaStats,
    },
    exclusionAudit,
    compileTimeMs: elapsedMs,
  };

  const manifestJson = JSON.stringify(manifest, null, 2) + '\n';
  writeFileSync(join(outDir, 'manifest.json'), manifestJson, 'utf8');

  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const opts = parseArgs();
    const manifest = compileReborn(opts);
    console.log(
      `[reborn:compile] OK in ${manifest.compileTimeMs}ms | ` +
      `flags(ineffa=${manifest.features.ineffaCharacter}, save=${manifest.features.saveEnabled}) | ` +
      `cards=${manifest.content.cards} (${JSON.stringify(manifest.content.cardsByClass)}) | ` +
      `enemies=${manifest.content.enemies} (refinedArt=${manifest.content.refinedArtMonsters}) relics=${manifest.content.relics} potions=${manifest.content.potions} events=${manifest.content.events} ach=${manifest.content.achievements} | ` +
      `UI S=${manifest.ui.S} T=${manifest.ui.T} D=${manifest.ui.D} maxChildren=${manifest.ui.maxDirectChildren} templates=${manifest.ui.templateCount} | ` +
      `Lua=${manifest.lua.moduleCount} modules (${(manifest.lua.totalBytes / 1024).toFixed(1)} KB) | ` +
      `UI JSON=${((manifest.ui.gameUiJsonBytes + manifest.ui.gameUiTemplatesJsonBytes) / 1024).toFixed(1)} KB | ` +
      `exclusionAudit=PASS`,
    );
  } catch (err) {
    console.error(`[reborn:compile] FAILED: ${err.message}`);
    process.exitCode = 1;
  }
}

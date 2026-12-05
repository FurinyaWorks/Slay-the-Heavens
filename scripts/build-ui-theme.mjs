import { mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { toLua } from './build-lua-data.mjs';
import { contentFiles, loadContent } from './validate-data.mjs';

// Id ranges of the platform picture library (image_catalog of the miliastra MCP, photographed 2026-10-13).
export const imageRanges = [
  [100001, 100006], [100101, 100213], [101001, 101080], [102001, 102052], [103001, 103148], [104001, 104010],
  [105001, 105317], [106001, 106096], [107001, 107402], [108001, 108020], [109001, 109075], [110001, 110053],
  [111001, 111139], [112001, 112077], [113001, 113002]];
// Official Public/UIVfx catalog ranges (strictly separate from 3D EffectPlayer IDs).
export const uiVfxRanges = {
  ui: [10001001, 10001160],
  screen: [10002001, 10002037],
};
const assetStatuses = new Set(['oss_verified', 'sim_verified', 'native_unverified']);
const assetCategories = new Set(['static_image', 'audio_2d', 'ui_vfx', 'fullscreen_vfx']);
const uiVfxLayers = new Set(['AboveAllControls', 'BelowAllControls']);
const colourPattern = /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/;

export function colourToLua(hex) {
  const value = (index) => parseInt(hex.slice(index, index + 2), 16);
  return { r: value(1), g: value(3), b: value(5), a: hex.length === 9 ? value(7) : 255 };
}

const isImage = id => Number.isInteger(id) && imageRanges.some(([low, high]) => id >= low && id <= high);
const isUiVfx = (id, scope) => {
  const range = uiVfxRanges[scope];
  return Boolean(range) && Number.isInteger(id) && id >= range[0] && id <= range[1];
};
const iconId = entry => (entry !== null && typeof entry === 'object' ? entry.id : entry);

function walk(value, path, visit) {
  visit(value, path);
  if (value !== null && typeof value === 'object') for (const [key, child] of Object.entries(value)) walk(child, `${path}.${key}`, visit);
}

function requireIcons(errors, table, ids, label) {
  for (const id of ids) if (!isImage(iconId(table?.[id]))) errors.push(`icon.${label} has no picture for ${id}`);
}

// Formal colorless families are registered after base content loading. Bomb
// instance IDs deliberately resolve to one family; different powers must not.
const colorlessStatusFamilies=['shackled','panache','no_block','intangible','magnetism','mayhem','sadistic_nature','colorless_bomb'];
function requireDistinctStatusIcons(errors,icons,ids){
  const seen=new Map();
  for(const name of new Set(ids)){
    const picture=iconId(icons?.[name]);if(!isImage(picture))continue;
    if(seen.has(picture))errors.push(`icon.status.${name} shares picture ${picture} with ${seen.get(picture)}`);
    else seen.set(picture,name);
  }
}
export function validateTheme(theme, content) {
  const errors = [];
  walk(theme.color, 'color', (value, path) => {
    if (typeof value === 'string' && !colourPattern.test(value)) errors.push(`${path} is not #RRGGBB or #RRGGBBAA`);
  });
  for (const [name, size] of Object.entries(theme.font)) {
    if (!Number.isInteger(size) || size < theme.font.minimum) errors.push(`font.${name} is below the readable minimum`);
  }
  walk({ image: theme.image, icon: theme.icon }, 'theme', (value, path) => {
    if (/^theme\.icon\.cardPortraits\.[^.]+\.size(?:\.|$)/.test(path)) return;
    if (typeof value === 'number' && !path.endsWith('.id') && !isImage(value)) errors.push(`${path} is not in the picture library`);
    if (value !== null && typeof value === 'object' && 'id' in value && !isImage(value.id)) errors.push(`${path}.id is not in the picture library`);
  });
  for (const [id, entry] of Object.entries(theme.icon.cardPortraits ?? {})) {
    if (entry?.size !== undefined && (!Array.isArray(entry.size) || entry.size.length !== 2 ||
        !entry.size.every(value => Number.isFinite(value) && value > 0)))
      errors.push(`icon.cardPortraits.${id}.size must contain two positive finite source dimensions`);
  }
  const [width, height] = theme.canvas.base;
  for (const [device, [w, h]] of Object.entries(theme.canvas.devices)) {
    if (Math.min(w / width, h / height) < 1) errors.push(`canvas.${device} is smaller than the base canvas`);
  }
  requireIcons(errors, theme.icon.enemy, content.enemies.enemies.map(enemy => enemy.id), 'enemy');
  const statuses=[...content.statuses.statuses.map(status=>status.id),...colorlessStatusFamilies];
  requireIcons(errors,theme.icon.status,statuses,'status');
  requireDistinctStatusIcons(errors,theme.icon.status,statuses);
  requireIcons(errors, theme.icon.potion, content.potions.potions.map(potion => potion.id), 'potion');
  requireIcons(errors, theme.icon.relic, content.relics.relics.map(relic => relic.id), 'relic');
  requireIcons(errors, theme.icon.node, content.rules.map.nodeTypes, 'node');
  for (const id of ['player_action', ...content.enemies.enemies.map(enemy => `action_${enemy.id}`)]) {
    if (!Number.isSafeInteger(theme.sound?.[id]) || theme.sound[id] <= 0) errors.push(`sound.${id} has no actor action sound`);
  }
  for (const [key, id] of Object.entries(theme.sound ?? {})) {
    if (!Number.isSafeInteger(id) || id <= 0) errors.push(`sound.${key} must be a positive safe integer`);
  }
  for (const [key, entry] of Object.entries(theme.uiVfx ?? {})) {
    const scope = entry?.scope;
    const expectedCategory = scope === 'screen' ? 'fullscreen_vfx' : 'ui_vfx';
    const expectedLayerPolicy = scope === 'screen' ? 'fullscreen_no_layer' : 'above_all_or_below_all';
    if (!isUiVfx(entry?.id, scope)) errors.push(`uiVfx.${key} id/scope is outside Public/UIVfx ranges`);
    if (entry?.category !== expectedCategory) errors.push(`uiVfx.${key}.category must be ${expectedCategory}`);
    if (entry?.layerPolicy !== expectedLayerPolicy) errors.push(`uiVfx.${key}.layerPolicy must be ${expectedLayerPolicy}`);
    if (scope === 'ui' && !uiVfxLayers.has(entry?.defaultLayer)) errors.push(`uiVfx.${key}.defaultLayer must be AboveAllControls or BelowAllControls`);
    if (scope === 'screen' && entry?.defaultLayer !== null && entry?.defaultLayer !== undefined) errors.push(`uiVfx.${key} fullscreen control must not set defaultLayer`);
    if (!Array.isArray(entry?.size) || entry.size.length !== 2 || !entry.size.every(v => Number.isInteger(v) && v > 0)) errors.push(`uiVfx.${key}.size must be two positive integers`);
    if (typeof entry?.isLoop !== 'boolean' || typeof entry?.hasAudio !== 'boolean') errors.push(`uiVfx.${key} requires boolean isLoop and hasAudio`);
    if (typeof entry?.officialName !== 'string' || !entry.officialName.trim()) errors.push(`uiVfx.${key} requires officialName`);
    if (typeof entry?.semanticUsage !== 'string' || !entry.semanticUsage.trim()) errors.push(`uiVfx.${key} requires semanticUsage`);
    if (!assetStatuses.has(entry?.status)) errors.push(`uiVfx.${key}.status is invalid`);
  }
  const registryTargets = [
    ['images', theme.image, 'static_image'],
    ['sounds', theme.sound, 'audio_2d'],
    ['orbIcons', theme.icon?.orb, 'static_image'],
  ];
  for (const [section, target, expectedCategory] of registryTargets) {
    for (const [key, meta] of Object.entries(theme.assetRegistry?.[section] ?? {})) {
      if (meta?.id !== target?.[key]) errors.push(`assetRegistry.${section}.${key}.id disagrees with theme target`);
      if (meta?.category !== expectedCategory || !assetCategories.has(meta?.category)) errors.push(`assetRegistry.${section}.${key}.category must be ${expectedCategory}`);
      if (!assetStatuses.has(meta?.status)) errors.push(`assetRegistry.${section}.${key}.status is invalid`);
      if (typeof meta?.officialName !== 'string' || !meta.officialName.trim()) errors.push(`assetRegistry.${section}.${key} requires officialName`);
      if (typeof meta?.semanticUsage !== 'string' || !meta.semanticUsage.trim()) errors.push(`assetRegistry.${section}.${key} requires semanticUsage`);
    }
  }
  return errors;
}

// Colours become 0-255 tables because the client API's Color() takes 0-255, not 0-1.
function convertColours(value) {
  if (typeof value === 'string' && colourPattern.test(value)) return colourToLua(value);
  if (Array.isArray(value)) return value.map(convertColours);
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convertColours(v)]));
  return value;
}

function rejectInputOutputAlias(themeFile, dataDirectory, output) {
  let outputStat;
  let outputRealPath;
  try {
    // Keep symlink/.. traversal semantics identical to writeFileSync(output).
    outputStat = statSync(output, { bigint: true });
    outputRealPath = realpathSync.native(output);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  // Match the paths actually read: raw themeFile, resolved content-table paths.
  const inputs = [themeFile, ...contentFiles.map(file => resolve(dataDirectory, `${file}.json`))];
  for (const input of inputs) {
    const inputPath = resolve(input);
    const inputStat = statSync(input, { bigint: true });
    if (outputRealPath === realpathSync.native(input) ||
        (outputStat && outputStat.dev === inputStat.dev && outputStat.ino === inputStat.ino)) {
      throw new Error(`Output must not overwrite an input file: ${inputPath}`);
    }
  }
}

export function buildUiTheme(themeFile = 'data/presentation/ui_theme.json', dataDirectory = 'data', output = 'build/lua/abyss_theme.lua') {
  const theme = JSON.parse(readFileSync(themeFile, 'utf8').replace(/^﻿/, ''));
  const errors = validateTheme(theme, loadContent(dataDirectory));
  if (errors.length) throw new Error(errors.join('\n'));
  rejectInputOutputAlias(themeFile, dataDirectory, output);
  const { note, assetRegistry: _assetRegistry, ...runtime } = theme;
  // Keep authoring references in JSON. The client only consumes layout values.
  if (runtime.officialAssets?.rewardRows) {
    const { catalogSources, ...officialAssets } = runtime.officialAssets;
    const { reference, ...rewardRows } = officialAssets.rewardRows;
    runtime.officialAssets = { ...officialAssets, rewardRows };
  }
  if (runtime.uiVfx) {
    runtime.uiVfx = Object.fromEntries(Object.entries(runtime.uiVfx).map(([key, entry]) => [key, {
      id: entry.id,
      scope: entry.scope,
      category: entry.category,
      layerPolicy: entry.layerPolicy,
      ...(entry.defaultLayer ? { defaultLayer: entry.defaultLayer } : {}),
      size: entry.size,
      isLoop: entry.isLoop,
      hasAudio: entry.hasAudio,
      playSoundEffect: entry.playSoundEffect === true,
      status: entry.status,
    }]));
  }
  runtime.icon = { ...runtime.icon, status: Object.fromEntries(
    Object.entries(runtime.icon.status).map(([key, value]) => [key, iconId(value)])) };
  const source = `-- Generated from data/presentation/ui_theme.json (Presentation Asset Registry SSOT). Do not edit.\nreturn ${toLua(convertColours(runtime))}\n`;
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, source, 'utf8');
  return source;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length > 5) throw new Error('Usage: node scripts/build-ui-theme.mjs [theme-file] [data-directory] [output-file]');
    buildUiTheme(...process.argv.slice(2));
    console.log('UI theme Lua module built.');
  } catch (error) { console.error(`UI theme build failed: ${error.message}`); process.exitCode = 1; }
}

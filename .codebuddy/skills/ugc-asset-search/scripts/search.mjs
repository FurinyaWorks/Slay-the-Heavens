#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const OSS_BASE = 'https://oss.xiaomol444.xyz/ugc-tool-data';
const DEFAULT_CACHE_DIR = process.env.UGC_ASSET_CACHE_DIR || join(homedir(), '.cache', 'ugc-asset-search-v1', 'oss-catalogs');
const ALL_CATALOGS = ['sound', 'uivfx', 'image', 'bgm', 'effect'];

const CATALOG_FILES = {
  sound: [
    'SoundEffectPlayer/data.json',
    'SoundEffectPlayer/i18n/zh-cn.json',
    'SoundEffectPlayer/i18n/en-us.json',
  ],
  uivfx: [
    'Public/UIVfx/data.json',
    'Public/UIVfx/i18n/zh-cn.json',
    'Public/UIVfx/i18n/en-us.json',
  ],
  image: [
    'Public/CustomUIImage/data.json',
    'ClientUIAnimationEditor/i18n/zh-cn.json',
    'ClientUIAnimationEditor/i18n/en-us.json',
  ],
  bgm: [
    'BgmPlayer/data.json',
    'BgmPlayer/i18n/zh-cn.json',
    'BgmPlayer/i18n/en-us.json',
  ],
  effect: [
    'EffectPlayer/data.json',
    'EffectPlayer/i18n/zh-cn.json',
    'EffectPlayer/i18n/en-us.json',
  ],
};

const FALLBACK_IMAGE_RANGES = [
  [100001, 100006], [100101, 100213], [101001, 101080], [102001, 102052], [103001, 103148],
  [104001, 104010], [105001, 105317], [106001, 106096], [107001, 107402], [108001, 108020],
  [109001, 109075], [110001, 110053], [111001, 111139], [112001, 112077], [113001, 113002],
];

async function loadImageRanges() {
  try {
    const themeBuilder = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../scripts/build-ui-theme.mjs');
    const mod = await import(pathToFileURL(themeBuilder).href);
    if (Array.isArray(mod.imageRanges)) return mod.imageRanges;
  } catch { /* standalone invocation outside repo */ }
  return FALLBACK_IMAGE_RANGES;
}

function inRanges(id, ranges) {
  return Number.isInteger(id) && ranges.some(([lo, hi]) => id >= lo && id <= hi);
}

function parseArgs(argv) {
  const [command = 'help', ...rest] = argv;
  const opts = { _: [] };
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i];
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq !== -1) {
        opts[token.slice(2, eq)] = token.slice(eq + 1);
      } else {
        const key = token.slice(2);
        const next = rest[i + 1];
        if (next === undefined || next.startsWith('--')) opts[key] = true;
        else { opts[key] = next; i++; }
      }
    } else {
      opts._.push(token);
    }
  }
  return { command, opts };
}

function readJsonOptional(file) {
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, 'utf8'));
}

async function fetchToCache(relPath, cacheDir) {
  const url = `${OSS_BASE}/${relPath}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  const text = await res.text();
  JSON.parse(text);
  const dest = join(cacheDir, relPath);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, text, 'utf8');
  return { path: relPath, bytes: Buffer.byteLength(text) };
}

export async function syncCatalogs(catalogs = ALL_CATALOGS, cacheDir = DEFAULT_CACHE_DIR) {
  const synced = [];
  for (const cat of catalogs) {
    const files = CATALOG_FILES[cat];
    if (!files) throw new Error(`Unknown catalog: ${cat}`);
    for (const rel of files) synced.push(await fetchToCache(rel, cacheDir));
  }
  return { cacheDir, catalogs, files: synced };
}

function resolveCatalogFile(relPath, cacheDir, offline) {
  const file = join(cacheDir, relPath);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  if (offline) throw new Error(`Missing cached file ${relPath} in ${cacheDir}. Run 'sync' first.`);
  return null;
}

async function ensureCatalog(cat, cacheDir, offline) {
  const files = CATALOG_FILES[cat];
  if (!files) throw new Error(`Unknown catalog: ${cat}`);
  const loaded = [];
  for (const rel of files) {
    let data = resolveCatalogFile(rel, cacheDir, offline);
    if (!data) {
      await fetchToCache(rel, cacheDir);
      data = resolveCatalogFile(rel, cacheDir, true);
    }
    loaded.push(data);
  }
  return loaded;
}

function parseBool(v) {
  if (v === undefined) return undefined;
  if (v === true || v === 'true' || v === '1') return true;
  if (v === false || v === 'false' || v === '0') return false;
  throw new Error(`Invalid boolean flag value: ${v}`);
}

function normalizeText(value) {
  return String(value ?? '').toLowerCase();
}

function scoreMatch(haystack, terms) {
  if (!terms.length) return 1;
  const text = normalizeText(haystack);
  let score = 0;
  for (const term of terms) {
    if (!text.includes(term)) return 0;
    score += text === term ? 10 : text.startsWith(term) ? 5 : 2;
  }
  return score;
}

async function loadCatalogRecords(cat, cacheDir, offline, imageRanges) {
  if (cat === 'sound') {
    const [data, zh, en] = await ensureCatalog('sound', cacheDir, offline);
    const catMap = new Map((data.category ?? []).map(c => [c.id, { zh: zh[c.nameI18nKey] ?? '', en: en[c.nameI18nKey] ?? '' }]));
    return (data.data ?? []).map(row => {
      const id = Number(row.id);
      const nameZh = zh[row.nameI18nKey] ?? '';
      const nameEn = en[row.nameI18nKey] ?? '';
      const c = catMap.get(row.category) ?? { zh: '', en: '' };
      return {
        catalog: 'sound',
        key: `sound:${id}`,
        id,
        category: row.category,
        categoryName: c.zh || c.en || String(row.category),
        nameZh,
        nameEn,
        duration: Number(row.duration),
        giVersion: row.giVersion,
        api: 'game.PlayAudio2D(id)',
        previewUrl: `${OSS_BASE}/SoundEffectPlayer/${row.path}`,
        searchText: `${id} ${nameZh} ${nameEn} ${c.zh} ${c.en}`,
      };
    });
  }
  if (cat === 'uivfx') {
    const [data, zh, en] = await ensureCatalog('uivfx', cacheDir, offline);
    const tagMap = new Map((data.tags ?? []).map(t => [t.id, `${zh[t.nameI18nKey] ?? ''} ${en[t.nameI18nKey] ?? ''}`.trim()]));
    return (data.data ?? []).map(row => {
      const id = Number(row.id);
      const nameZh = zh[row.nameI18nKey] ?? '';
      const nameEn = en[row.nameI18nKey] ?? '';
      const tags = (row.tagList ?? []).map(tid => tagMap.get(tid)).filter(Boolean);
      const isScreen = row.scope === 'screen';
      return {
        catalog: 'uivfx',
        key: `uivfx:${id}`,
        id,
        scope: row.scope,
        registryCategory: isScreen ? 'fullscreen_vfx' : 'ui_vfx',
        layerPolicy: isScreen ? 'fullscreen_no_layer' : 'above_all_or_below_all',
        category: row.category,
        nameZh,
        nameEn,
        size: [row.width, row.height],
        isLoop: Boolean(row.isLoop),
        hasAudio: Boolean(row.hasAudio),
        tags,
        giVersion: row.giVersion,
        control: isScreen ? 'FullscreenUIAnimationControl' : 'UIAnimationControl',
        iconUrl: `${OSS_BASE}/Public/UIVfx${row.icon}`,
        previewUrl: `${OSS_BASE}/Public/UIVfx${row.path}`,
        searchText: `${id} ${row.scope} ${nameZh} ${nameEn} ${tags.join(' ')}`,
      };
    });
  }
  if (cat === 'image') {
    const [data, zh, en] = await ensureCatalog('image', cacheDir, offline);
    const catByImage = new Map();
    for (const [catId, group] of Object.entries(data.category ?? {})) {
      for (const imgId of group.images ?? []) catByImage.set(Number(imgId), Number(catId));
    }
    return Object.values(data.imageData ?? {}).map(row => {
      const id = Number(row.id);
      const category = catByImage.get(id) ?? null;
      const catZh = category != null ? (zh[String(category)] ?? '') : '';
      const catEn = category != null ? (en[String(category)] ?? '') : '';
      return {
        catalog: 'image',
        key: `image:${id}`,
        id,
        category,
        categoryNameZh: catZh,
        categoryNameEn: catEn,
        giVersion: row.giVersion,
        inImageRanges: inRanges(id, imageRanges),
        spriteUrl: `${OSS_BASE}/Public/CustomUIImage/${row.img}`,
        borderUrl: `${OSS_BASE}/Public/CustomUIImage/${row.border}`,
        api: 'control:SetImage(Enum.ImageSource.StaticReference, id)',
        searchText: `${id} cat:${category ?? ''} ${catZh} ${catEn} ${row.giVersion ?? ''}`,
      };
    });
  }
  if (cat === 'bgm') {
    const [data, zh, en] = await ensureCatalog('bgm', cacheDir, offline);
    return (data.musicData ?? []).map(row => {
      const id = Number(row.id);
      const nameZh = zh[`bgmPlayer.data.${id}`] ?? row.name ?? '';
      const nameEn = en[`bgmPlayer.data.${id}`] ?? row.name ?? '';
      const albumZh = zh[`bgmPlayer.album.${row.album_id}`] ?? row.album ?? '';
      return {
        catalog: 'bgm',
        key: `bgm:${id}`,
        id,
        category: row.category,
        nameZh,
        nameEn,
        rawName: row.name,
        album: albumZh,
        duration: Number(row.time),
        giVersion: row.giVersion,
        api: 'modifyPlayerBackgroundMusic (Server Graph)',
        searchText: `${id} ${row.name ?? ''} ${nameZh} ${nameEn} ${albumZh} ${row.album ?? ''}`,
      };
    });
  }
  if (cat === 'effect') {
    const [data, zh, en] = await ensureCatalog('effect', cacheDir, offline);
    return Object.values(data.effectData ?? {}).map(row => {
      const id = Number(row.id);
      const nameZh = zh[row.title] ?? row.sourceTitle ?? '';
      const nameEn = en[row.title] ?? '';
      return {
        catalog: 'effect',
        key: `effect:${id}`,
        id,
        nameZh,
        nameEn,
        duration: Number(row.duration),
        isLoop: Boolean(row.isLoop),
        hasAudio: Boolean(row.hasAudio),
        giVersion: row.giVersion,
        warning: '3D_WORLD_ONLY_NOT_FOR_UI',
        api: '3D World Effect (DO NOT pass to UIAnimationControl)',
        searchText: `${id} ${nameZh} ${nameEn} ${row.sourceTitle ?? ''}`,
      };
    });
  }
  throw new Error(`Unsupported catalog: ${cat}`);
}

export async function searchAssets({
  catalog = 'all',
  query = '',
  scope,
  category,
  loop,
  audio,
  inRangesOnly,
  limit = 15,
  offline = false,
  cacheDir = DEFAULT_CACHE_DIR,
} = {}) {
  const imageRanges = await loadImageRanges();
  const catalogs = catalog === 'all' ? ALL_CATALOGS : catalog.split(',').map(s => s.trim()).filter(Boolean);
  const terms = normalizeText(query).split(/\s+/).filter(Boolean);
  const catFilter = category !== undefined ? Number(category) : undefined;
  const results = [];
  for (const cat of catalogs) {
    const records = await loadCatalogRecords(cat, cacheDir, offline, imageRanges);
    for (const rec of records) {
      if (scope && rec.scope !== scope) continue;
      if (catFilter !== undefined && rec.category !== catFilter) continue;
      if (loop !== undefined && rec.isLoop !== loop) continue;
      if (audio !== undefined && rec.hasAudio !== audio) continue;
      if (inRangesOnly === true && rec.catalog === 'image' && !rec.inImageRanges) continue;
      const exactId = terms.length === 1 && /^\d+$/.test(terms[0]) && String(rec.id) === terms[0];
      const score = exactId ? 100 : scoreMatch(rec.searchText, terms);
      if (score <= 0) continue;
      const { searchText: _drop, ...clean } = rec;
      results.push({ score, ...clean });
    }
  }
  results.sort((a, b) => b.score - a.score || a.id - b.id);
  const max = Math.max(1, Math.min(200, Number(limit) || 15));
  return {
    query,
    catalogs,
    totalMatches: results.length,
    results: results.slice(0, max).map(({ score: _s, ...item }) => item),
  };
}

export async function getAssetDetails(ids, { offline = false, cacheDir = DEFAULT_CACHE_DIR } = {}) {
  const imageRanges = await loadImageRanges();
  const parsed = ids.map(raw => {
    const match = /^(sound|uivfx|image|bgm|effect):(\d+)$/.exec(String(raw).trim());
    if (!match) throw new Error(`Invalid asset key '${raw}'. Expected <sound|uivfx|image|bgm|effect>:<numericId>`);
    return { raw, catalog: match[1], id: Number(match[2]) };
  });
  const byCat = new Map();
  for (const cat of new Set(parsed.map(p => p.catalog))) {
    const recs = await loadCatalogRecords(cat, cacheDir, offline, imageRanges);
    byCat.set(cat, new Map(recs.map(r => [r.id, r])));
  }
  return {
    items: parsed.map(({ raw, catalog, id }) => {
      const hit = byCat.get(catalog)?.get(id);
      if (!hit) return { key: raw, catalog, id, found: false, error: 'NOT_FOUND_IN_OFFICIAL_CATALOG' };
      const { searchText: _drop, ...clean } = hit;
      return { found: true, ...clean };
    }),
  };
}

function collectNumericIds(value, path, out, skipPattern) {
  if (skipPattern && skipPattern.test(path)) return;
  if (typeof value === 'number' && Number.isInteger(value)) {
    out.push({ path, id: value });
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) collectNumericIds(v, `${path}.${k}`, out, skipPattern);
  }
}

export async function verifyThemeRegistry(themePath = 'data/presentation/ui_theme.json', { offline = false, cacheDir = DEFAULT_CACHE_DIR } = {}) {
  const theme = JSON.parse(readFileSync(themePath, 'utf8').replace(/^\uFEFF/, ''));
  const imageRanges = await loadImageRanges();
  const [soundRecs, imageRecs, uivfxRecs] = await Promise.all([
    loadCatalogRecords('sound', cacheDir, offline, imageRanges),
    loadCatalogRecords('image', cacheDir, offline, imageRanges),
    loadCatalogRecords('uivfx', cacheDir, offline, imageRanges),
  ]);
  const soundMap = new Map(soundRecs.map(r => [r.id, r]));
  const imageMap = new Map(imageRecs.map(r => [r.id, r]));
  const uivfxMap = new Map(uivfxRecs.map(r => [r.id, r]));

  const errors = [];
  const soundEntries = Object.entries(theme.sound ?? {});
  for (const [key, id] of soundEntries) {
    if (!soundMap.has(id)) errors.push(`sound.${key}: ${id} not found in SoundEffectPlayer`);
  }

  const imageEntries = [];
  collectNumericIds(theme.image, 'image', imageEntries);
  collectNumericIds(theme.icon, 'icon', imageEntries, /^icon\.cardPortraits\.[^.]+\.size(?:\.|$)/);
  for (const { path, id } of imageEntries) {
    if (!imageMap.has(id)) errors.push(`${path}: ${id} not found in Public/CustomUIImage`);
    else if (!inRanges(id, imageRanges)) errors.push(`${path}: ${id} outside build-ui-theme imageRanges`);
  }

  const uivfxEntries = Object.entries(theme.uiVfx ?? {});
  for (const [key, entry] of uivfxEntries) {
    const rec = uivfxMap.get(entry?.id);
    if (!rec) errors.push(`uiVfx.${key}: ${entry?.id} not found in Public/UIVfx`);
    else if (rec.scope !== entry.scope) errors.push(`uiVfx.${key}: scope '${entry.scope}' != official '${rec.scope}'`);
    else if (rec.isLoop !== entry.isLoop) errors.push(`uiVfx.${key}: isLoop '${entry.isLoop}' != official '${rec.isLoop}'`);
    else if (rec.hasAudio !== entry.hasAudio) errors.push(`uiVfx.${key}: hasAudio '${entry.hasAudio}' != official '${rec.hasAudio}'`);
  }

  return {
    themePath,
    checked: {
      sounds: soundEntries.length,
      imagesAndIcons: imageEntries.length,
      uiVfx: uivfxEntries.length,
    },
    missingCount: errors.length,
    errors,
  };
}

async function readStdinJson() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : null;
}

async function main() {
  const { command, opts } = parseArgs(process.argv.slice(2));
  const cacheDir = opts['cache-dir'] ? resolve(opts['cache-dir']) : DEFAULT_CACHE_DIR;
  const offline = opts.offline === true;

  if (command === 'sync') {
    const cats = !opts.catalog || opts.catalog === 'all'
      ? ALL_CATALOGS
      : String(opts.catalog).split(',').map(s => s.trim()).filter(Boolean);
    const out = await syncCatalogs(cats, cacheDir);
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  if (command === 'search') {
    const inputPayload = opts.input ? JSON.parse(readFileSync(resolve(opts.input), 'utf8')) : (opts.stdin ? await readStdinJson() : null);
    if (inputPayload && Array.isArray(inputPayload.queries)) {
      const batch = [];
      for (const q of inputPayload.queries) {
        batch.push(await searchAssets({ ...q, offline, cacheDir }));
      }
      console.log(JSON.stringify({ results: batch }, null, 2));
      return;
    }
    const params = inputPayload ?? {
      catalog: opts.catalog ?? 'all',
      query: opts.query ?? opts._.join(' '),
      scope: opts.scope,
      category: opts.category,
      loop: parseBool(opts.loop),
      audio: parseBool(opts.audio),
      inRangesOnly: parseBool(opts['in-ranges']),
      limit: opts.limit ? Number(opts.limit) : 15,
    };
    const out = await searchAssets({ ...params, offline, cacheDir });
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  if (command === 'details') {
    const inputPayload = opts.input ? JSON.parse(readFileSync(resolve(opts.input), 'utf8')) : (opts.stdin ? await readStdinJson() : null);
    const rawIds = inputPayload?.ids
      ?? String(opts.id ?? opts.ids ?? opts._.join(',')).split(',').map(s => s.trim()).filter(Boolean);
    if (!rawIds.length) throw new Error('Specify --id <catalog:id>[,<catalog:id>...] or pass --stdin / --input <file>');
    const out = await getAssetDetails(rawIds, { offline, cacheDir });
    console.log(JSON.stringify(out, null, 2));
    if (out.items.some(item => !item.found)) process.exitCode = 2;
    return;
  }

  if (command === 'verify-theme') {
    const out = await verifyThemeRegistry(opts.theme ?? 'data/presentation/ui_theme.json', { offline, cacheDir });
    console.log(JSON.stringify(out, null, 2));
    if (out.errors.length) process.exitCode = 1;
    return;
  }

  console.log([
    'Usage: node .codebuddy/skills/ugc-asset-search/scripts/search.mjs <command> [options]',
    'Commands:',
    '  sync         [--catalog all|sound|uivfx|image|bgm|effect] [--cache-dir DIR]',
    '  search       [--catalog ...] [--query TEXT] [--scope ui|screen] [--category N] [--loop true|false] [--audio true|false] [--limit N] [--offline] [--cache-dir DIR]',
    '  details      --id <catalog:id>[,...] [--offline] [--cache-dir DIR]',
    '  verify-theme [--theme data/presentation/ui_theme.json] [--offline] [--cache-dir DIR]',
  ].join('\n'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(err => {
    console.error(`ugc-asset-search error: ${err.message}`);
    process.exitCode = 1;
  });
}

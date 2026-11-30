import { appendFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { prepareReviewedAssets, prepareRuntimePreviews, needsRuntimePreviews } from './ci-reviewed-lfs.mjs';
import {prepareMediaAssets} from './ci-media-lfs.mjs';

const plan = JSON.parse(readFileSync('ci-impact.json', 'utf8'));
if (plan.mode !== 'fast' || plan.sha !== process.env.GITHUB_SHA) throw new Error('Invalid impact plan identity');
const files = [...plan.js, ...plan.lua];
if (new Set(files).size !== files.length || files.some(p => !/^tests\/(?:[^/]+\.test\.mjs|lua\/[^/]+\.lua)$/.test(p))) throw new Error('Invalid test paths');
const exactSha = value => /^[a-f0-9]{40}$/.test(value ?? '');
if (process.platform === 'linux' && process.env.GITHUB_STEP_SUMMARY && exactSha(plan.sha)) {
  try {
    summarizeEngineering(plan, process.env.GITHUB_STEP_SUMMARY);
  } catch (error) {
    console.warn(`Fast engineering summary unavailable: ${error.message}`);
  }
}
prepareMediaAssets();
function run(args) {
  const r = spawnSync(process.execPath, args, { stdio: 'inherit', windowsHide: true });
  if (r.error || r.status !== 0) throw r.error ?? new Error(`Failed ${JSON.stringify(args)}: ${r.status ?? r.signal}`);
}
if (plan.js.includes('tests/reviewed-traveler-geo-assets.test.mjs')) prepareReviewedAssets();
prepareRuntimePreviews({ needed: needsRuntimePreviews(plan.js) });
if (files.length) {
  for (const script of ['build-lua-data', 'build-ui', 'map-ui-layout']) run([`scripts/${script}.mjs`]);
  if (plan.js.length) run(['--test', '--test-concurrency=1', ...plan.js]);
  for (const file of plan.lua) run(['scripts/test-lua.mjs', file]);
}
console.log(`Complete affected set passed: ${plan.js.length} JS, ${plan.lua.length} Lua. ${plan.reason}`);

function ratchetSummary(base, head) {
  let report;
  try { report = JSON.parse(readFileSync('build/quality-ratchet.json', 'utf8')); }
  catch { return 'unknown'; }
  if (report?.schemaVersion !== 1 || report.base !== base || report.head !== head
    || !['pass', 'blocked'].includes(report.status) || !Array.isArray(report.changedLua)) return 'unknown';

  const sccSizes = sizes => Array.isArray(sizes) && sizes.every(n => Number.isSafeInteger(n) && n > 0)
    ? JSON.stringify(sizes) : 'unknown';
  return `${report.status}，涉及 ${report.changedLua.length} Lua。SCC ${sccSizes(report.sccBefore)} → ${sccSizes(report.sccAfter)}。`;
}

function directorySummary(base, head) {
  const started = performance.now();
  if (exactSha(base)) {
    const result = spawnSync(process.execPath, ['scripts/quality-architecture-metrics.mjs', '--directories', base, head],
      { encoding: 'utf8', timeout: 15000, windowsHide: true });
    if (!result.error && !result.signal && [0, 1].includes(result.status)) {
      try { return JSON.parse(result.stdout); } catch {}
    }
  }
  return { status: 'unknown', durationMs: Math.round(performance.now() - started) };
}

function summarizeEngineering(plan, summaryFile) {
  const structure = directorySummary(plan.base, plan.sha);
  const estimate = value => Number.isSafeInteger(value) && value >= 0 ? `${value} ms` : 'unknown';
  const escapePath = path => path.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('|', '&#124;').replace(/[\r\n]+/g, ' ');
  const lines = [
    '', '### Fast 工程测量', '',
    `- BASE \`${exactSha(plan.base) ? plan.base : 'unknown'}\`，HEAD \`${plan.sha}\`。`,
    `- 选测 ${plan.js.length} JS、${plan.lua.length} Lua。Linux 估算 ${estimate(plan.estimateByPlatformMs?.linux)}，Windows 估算 ${estimate(plan.estimateByPlatformMs?.win32)}。`,
    `- 增量 CC/LOC/SCC 棘轮 ${ratchetSummary(plan.base, plan.sha)}`,
    '- 生产 Lua 覆盖率和 CRAP unknown。',
    `- 目录测量 ${structure.status}，耗时 ${structure.durationMs} ms。`,
  ];
  if (structure.changed?.length) {
    lines.push('', '| 目录 | 宽度（前 → 后） | 直属文件（前 → 后） | 下级深度（前 → 后） |', '| --- | --- | --- | --- |');
    for (const { path, before, after } of structure.changed) {
      const pair = key => `${before?.[key] ?? 0} → ${after?.[key] ?? 0}`;
      lines.push(`| ${escapePath(path)} | ${pair('width')} | ${pair('directFiles')} | ${pair('maxDepthBelow')} |`);
    }
  } else if (structure.status === 'measured') {
    lines.push('', '目录统计无变化。');
  }
  appendFileSync(summaryFile, lines.join('\n') + '\n');
}

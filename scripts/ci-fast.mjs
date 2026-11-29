import { appendFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { prepareReviewedAssets, prepareRuntimePreviews, needsRuntimePreviews } from './ci-reviewed-lfs.mjs';
import {prepareMediaAssets} from './ci-media-lfs.mjs';

const plan = JSON.parse(readFileSync('ci-impact.json', 'utf8'));
if (plan.mode !== 'fast' || plan.sha !== process.env.GITHUB_SHA) throw new Error('Invalid impact plan identity');
const files = [...plan.js, ...plan.lua];
if (new Set(files).size !== files.length || files.some(p => !/^tests\/(?:[^/]+\.test\.mjs|lua\/[^/]+\.lua)$/.test(p))) throw new Error('Invalid test paths');
if (process.platform === 'linux' && process.env.GITHUB_STEP_SUMMARY && /^[a-f0-9]{40}$/.test(plan.base ?? '')) {
  const { compareTrackedDirectories } = await import('./quality-architecture-metrics.mjs');
  const structure = compareTrackedDirectories(plan.base, plan.sha);
  const counts = { js: plan.js.length, lua: plan.lua.length, estimateByPlatformMs: plan.estimateByPlatformMs };
  const lines = structure.changed?.map(({ path, before, after }) =>
    [path.replaceAll('|', '\\|').replaceAll('\n', ' '), before?.width ?? 0, after?.width ?? 0,
      before?.directFiles ?? 0, after?.directFiles ?? 0, before?.maxDepthBelow ?? 0, after?.maxDepthBelow ?? 0]);
  const summary = `\n### Fast 工程测量\n\n` +
    `目录测量 ${structure.status}，耗时 ${structure.durationMs} ms。BASE \`${structure.base}\`，HEAD \`${structure.head}\`。\n\n` +
    `既有选测估算 \`${JSON.stringify(counts)}\`。\n\n` +
    (lines?.length ? ['| 目录 | 原宽度 | 现宽度 | 原直属文件 | 现直属文件 | 原下级深度 | 现下级深度 |',
      '| --- | --- | --- | --- | --- | --- | --- |', ...lines.map(row => `| ${row.join(' | ')} |`)].join('\n') :
      structure.error ? `测量失败 ${structure.error}` : '目录统计无变化。');
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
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

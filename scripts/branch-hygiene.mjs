#!/usr/bin/env node
// Read-only branch lifecycle audit. Never deletes branches or changes PRs.
import { mkdir, writeFile, appendFile, readFile } from 'node:fs/promises';
import { readBacklogRecords } from './backlog-closeout.mjs';
import { auditHistory } from './branch-hygiene-history.mjs';
import { addBranchAge, branchInventory, inventoryForkIds, needsBranchAge } from './branch-hygiene-inventory.mjs';
import { projectRepositoryId, projectRepositoryMatches } from './repository-identity.mjs';
const token = process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY || 'FurinyaWorks/Slay-the-Heavens';
if (!token) throw new Error('GITHUB_TOKEN is required');
const root = 'https://api.github.com';
const headers = {
  Accept: 'application/vnd.github+json',
  Authorization: 'Bearer ' + token,
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'branch-hygiene-audit'
};
async function request(path) {
  const res = await fetch(root + path, { headers });
  if (!res.ok) throw new Error('GitHub ' + res.status + ': ' + path);
  return res.json();
}
const api = (path, repository = repo) => request('/repos/' + repository + path);
async function paged(path, updatedSince, repository = repo) {
  const all = [];
  for (let page = 1; page <= 30; page++) {
    const data = await api(path + (path.includes('?') ? '&' : '?') +
      'per_page=100&page=' + page, repository);
    if (!Array.isArray(data)) throw new Error('Expected paginated array');
    const recent = updatedSince ? data.filter(row => row.updated_at >= updatedSince) : data;
    all.push(...recent);
    if (data.length < 100 || recent.length < data.length) return all;
  }
  throw new Error('GitHub API pagination exceeded 30 pages: ' + path);
}
// Keep file-page requests bounded and share each result across source PRs.
let inFlight = 0;
const waiting = [];
async function loadFiles(number) {
  if (inFlight < 6) inFlight++;
  else await new Promise(resolve => waiting.push(resolve));
  try {
    return await paged('/pulls/' + number + '/files');
  } finally {
    const next = waiting.shift();
    if (next) next();
    else inFlight--;
  }
}

async function releaseBackflow() {
  let prs;
  if (process.env.GITHUB_EVENT_NAME === 'pull_request_target') {
    const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
    const source = event.pull_request;
    if (event.action !== 'closed' || source?.merged !== true ||
        !Number.isSafeInteger(source.number) || source.number < 1 ||
        !source.base?.ref?.startsWith('release/') || !/^[a-f0-9]{40}$/.test(source.merge_commit_sha ?? '')) {
      throw new Error('Expected a merged Release pull request');
    }
    const pr = await api('/pulls/' + source.number);
    if (pr.number !== source.number || !pr.merged_at || pr.merge_commit_sha !== source.merge_commit_sha ||
        pr.base.ref !== source.base.ref || pr.base.repo.full_name !== repo) throw new Error('Release merge identity changed');
    prs = [pr];
  } else {
    // Scheduled runs come from the default branch, including when a frozen
    // Release branch still has the older workflow with no close-event trigger.
    const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const closed = await paged('/pulls?state=closed&sort=updated&direction=desc', since);
    prs = closed.filter(pr => pr.merged_at >= since && pr.base.ref.startsWith('release/'));
  }

  const develop = await api('/branches/develop');
  const developSha = develop.commit.sha;
  const [open, { tree, truncated }] = prs.length ? await Promise.all([
    paged('/pulls?state=open&base=develop'), api('/git/trees/' + developSha + '?recursive=1')
  ]) : [[], {tree: []}];
  const developTree = truncated ? null : new Map(tree.filter(row => row.type !== 'tree').map(row => [row.path, row.sha]));
  const results = await auditHistory({ repo, branches: [], prs: [...prs, ...open], comments: [],
    tasks: [], developTree, loadFiles });
  const releases = results.map(({pr, base, release_merge, production_paths, different_develop_paths,
    linked_develop_prs, review, errors}) => ({pr, base, release_merge, production_paths, different_develop_paths,
    linked_develop_prs, review, errors}));
  const report = { develop_sha: developSha, releases };
  const link = number => '[#' + number + '](https://github.com/' + repo + '/pull/' + number + ')';
  const markdown = ['# Release 回流核对', '', 'Develop 比较 SHA `' + developSha + '`', '',
    ...results.flatMap(result => {
      const pending = result.review.includes('release-backflow-review') || result.review.includes('file-comparison-unavailable');
      if (pending) console.warn('::warning title=Release backflow needs review::Merged Release PR #' + result.pr);
      return ['## Release ' + link(result.pr) + ' · 合入 SHA `' + result.release_merge + '`', '',
        '已关联开放的 develop PR：' + (result.linked_develop_prs.map(row => link(row.pr)).join('、') || '无'),
        '待核对生产路径：' + (result.different_develop_paths?.length ?? '未知'),
        pending ? '请本轮接续小修复，并在 develop PR 正文注明 Release 来源。其余路径登记未接续原因。'
          : '本次 Release 生产路径与 develop 当前内容相同。', ''];
    }), ...(results.length ? [] : ['过去 48 小时没有 Release PR 合入。', ''])].join('\n');

  await mkdir('build', { recursive: true });
  await writeFile('build/branch-hygiene.json', JSON.stringify(report, null, 2) + '\n');
  await writeFile('build/branch-hygiene.md', markdown);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);
}

if (['pull_request_target', 'schedule'].includes(process.env.GITHUB_EVENT_NAME)) {
  await releaseBackflow();
  process.exit(0);
}

const options = new Set(process.argv.slice(2));
const dynamicOptions = [...options].filter(option => option.startsWith('--dynamic-wip-limit='));
const dynamicLimit = dynamicOptions.length ? Number(dynamicOptions[0].split('=')[1]) : null;
if (dynamicOptions.length > 1 || (dynamicLimit !== null &&
    (!/^--dynamic-wip-limit=\d+$/.test(dynamicOptions[0]) || !Number.isSafeInteger(dynamicLimit))) ||
    [...options].some(option => !['--three-repos', '--branches-only', ...dynamicOptions].includes(option))) {
  throw new Error('Usage: node scripts/branch-hygiene.mjs [--three-repos] [--branches-only] [--dynamic-wip-limit=N]');
}
const branchesOnly = options.has('--branches-only');
const main = { full_name: repo };
let repositories = [main];
if (options.has('--three-repos')) {
  const forkIds = Object.values(inventoryForkIds);
  repositories = await Promise.all([projectRepositoryId, ...forkIds].map(id => request('/repositories/' + id)));
  const [origin, ...forks] = repositories;
  if (!projectRepositoryMatches(origin, origin.full_name) || origin.full_name !== repo ||
      forks.some((fork, i) => fork.id !== forkIds[i] ||
        fork.fork !== true || fork.parent?.id !== projectRepositoryId)) {
    throw new Error('Three-repository branch inventory identity mismatch');
  }
}
const [snapshots, comments] = await Promise.all([
  Promise.all(repositories.map(async repository => {
    const name = repository.full_name;
    const [branches, prs] = await Promise.all([
      paged('/branches', undefined, name), paged('/pulls?state=all&sort=updated&direction=desc', undefined, name)
    ]);
    return { repo: name, id: repository.id, defaultBranch: repository.default_branch, branches, prs,
      deleteBranchOnMerge: repository.delete_branch_on_merge ?? null };
  })),
  branchesOnly ? [] : paged('/issues/comments')
]);
const [{ branches, prs }] = snapshots;
const developSha = branches.find(branch => branch.name === 'develop')?.commit.sha;
if (!developSha) throw new Error('Missing develop inventory snapshot');
const { tree, truncated } = branchesOnly ? { tree: [], truncated: null }
  : await api('/git/trees/' + developSha + '?recursive=1');
const developTree = truncated ? null : new Map(tree.filter(row => row.type !== 'tree').map(row => [row.path, row.sha]));

const history = branchesOnly ? [] : auditHistory({
  repo, branches, prs, comments, tasks: readBacklogRecords(process.cwd()), developTree, loadFiles
});
const { rows, wip } = branchInventory(snapshots, repo, dynamicLimit);
const ageCandidates = rows.filter(needsBranchAge);
const measuredAt = Date.now();
const commits = new Map();
function loadCommit(row) {
  const key = row.repository + ':' + row.sha;
  if (!commits.has(key)) commits.set(key, api('/commits/' + row.sha, row.repository).catch(() => null));
  return commits.get(key);
}
let cursor = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (cursor < ageCandidates.length) {
    const row = ageCandidates[cursor++];
    const commit = await loadCommit(row);
    const date = commit?.commit?.committer?.date || commit?.commit?.author?.date;
    addBranchAge(row, date, measuredAt);
  }
}));
rows.sort((a, b) => a.category.localeCompare(b.category) ||
  (b.age_days ?? -1) - (a.age_days ?? -1) || a.repository.localeCompare(b.repository) || a.branch.localeCompare(b.branch));
const counts = {};
for (const row of rows) counts[row.category] = (counts[row.category] || 0) + 1;
const handoffs = await history;
const attention = {};
for (const row of handoffs) for (const reason of row.review) attention[reason] = (attention[reason] ?? 0) + 1;
const branchAnomalies = rows.filter(row => row.anomaly);
const summary = {
  generated_at: new Date(measuredAt).toISOString(), repository: repo, total: rows.length,
  repositories: snapshots.map(({ repo, branches, prs, deleteBranchOnMerge }) => ({
    repository: repo, total: branches.length, develop_sha: branches.find(row => row.name === 'develop')?.commit.sha ?? null,
    prs_open: prs.filter(pr => pr.state === 'open').length, delete_branch_on_merge: deleteBranchOnMerge
  })),
  prs_open: snapshots.reduce((total, snapshot) => total + snapshot.prs.filter(pr => pr.state === 'open').length, 0),
  counts, wip, branch_anomalies: branchAnomalies.length, history_audited: !branchesOnly,
  develop_sha: developSha, develop_tree_truncated: truncated === null ? null : Boolean(truncated),
  closed_unmerged_prs: branchesOnly ? null : handoffs.filter(row => !row.release_merge).length,
  merged_release_prs: branchesOnly ? null : handoffs.filter(row => row.release_merge).length, attention,
  warning: 'AUDIT ONLY: no-PR, age, and different SHA do not prove safe deletion'
};
await mkdir('build', { recursive: true });
await writeFile('build/branch-hygiene.json',
  JSON.stringify({ summary, branches: rows, branch_anomalies: branchAnomalies, handoffs }, null, 2) + '\n');
const esc = value => String(value ?? '-').replaceAll('|', '\\|').replaceAll('\n', ' ');
const lines = [
  '# Branch lifecycle inventory', '',
  'Generated: ' + summary.generated_at,
  'Total: **' + rows.length + '**; open PRs: **' + summary.prs_open + '**.',
  ...summary.repositories.map(row => '- ' + row.repository + ': ' + row.total + ' branches, ' + row.prs_open +
    ' open PRs, native head deletion ' + (row.delete_branch_on_merge ?? 'unknown')),
  '',
  'Main ordinary branches associated with open develop PRs: **' +
    wip.main_develop_open_pr_branches + '/' + wip.main_develop_cap + '**.',
  'Distinct sources associated with open develop PRs: **' + wip.develop_open_pr_sources + '**. ' +
    'Unresolved refs in this inventory: **' + wip.unresolved_develop_refs +
    '** (main: **' + wip.unresolved_main_develop_refs + '**).',
  'Open develop PRs with heads absent from inventory: **' + wip.unobserved_develop_open_prs.length + '**.',
  'Effective develop WIP limit: **' + (wip.effective_develop_limit ?? 'dynamic capacity not supplied') + '**.',
  wip.pause_new_nonurgent ? 'Pause new non-urgent develop work.' :
    'Reconcile unresolved refs and pending acceptance in Backlog before allocating capacity.',
  '', '## Category counts', '',
  '| Category | Count |', '| --- | ---: |',
  ...Object.entries(counts).sort((a, b) => b[1] - a[1])
    .map(([key, val]) => '| ' + key + ' | ' + val + ' |'),
  '', '## Ownership and closeout review queue', '',
  'Do not delete based on this list alone. Preserve experiments and unique evidence.', '',
  '| Repository | Branch | HEAD | PR | Last activity | Age (days) | Reason |',
  '| --- | --- | --- | --- | --- | ---: | --- |',
  ...branchAnomalies.map(row => '| ' + esc(row.repository) + ' | ' + esc(row.branch) + ' | ' + row.sha.slice(0, 12) +
    ' | ' + (row.pr ? '[#' + row.pr + '](https://github.com/' + row.pr_repository + '/pull/' + row.pr + ')' : '-') +
    ' | ' + esc(row.last_activity?.slice(0, 10)) + ' | ' + esc(row.age_days) + ' | ' + row.anomaly + ' |'),
  ...(branchesOnly ? [] : ['', '## PR handoff review', '',
  'Develop SHA: `' + developSha + '`. Closed without merge: **' + summary.closed_unmerged_prs +
    '**. Merged into Release: **' + summary.merged_release_prs + '**.', '',
  'Related PRs and file snapshots are review leads. Verify remaining behavior and record the actual disposition in the existing PR or Backlog task.', '',
  '| Source PR | Base | Head branch | Backlog | Related develop PRs | Findings |',
  '| --- | --- | --- | --- | --- | --- |',
  ...handoffs.filter(row => row.review.length).map(row => '| [#' + row.pr + '](https://github.com/' + repo + '/pull/' + row.pr + ') | ' +
    esc(row.base) + ' | ' + esc(row.head_state) + ' | ' + esc(row.backlog.map(task => task.id).join(', ') || '-') +
    ' | ' + esc(row.linked_develop_prs.map(pr => '#' + pr.pr).join(', ') || '-') + ' | ' + esc(row.review.join(', ')) + ' |'),
  '', 'The JSON inventory includes fixed source SHAs, closeout receipts and compared paths.',
  'Reconcile Backlog, successor scope, integration SHA manifests and actual diff before closing or deleting a source.'])
];
const markdown = lines.join('\n') + '\n';
await writeFile('build/branch-hygiene.md', markdown);
if (process.env.GITHUB_STEP_SUMMARY)
  await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);
console.log(JSON.stringify(summary, null, 2));
if ((counts['no-pr'] || 0) > 10) console.warn(
  'WARNING: over 10 untracked work branches; ownership triage required.');

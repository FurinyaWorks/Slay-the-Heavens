import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export function attachFullCoverageRun(report, request) {
  const run = { ...request, fixtureScope: 'all-raw', platform: 'win32' };
  const trend = { status: 'unknown', reason: 'No authenticated baseline coverage report was supplied' };
  if (report.status === 'measured' && (report.identity?.revision !== run.revision
      || report.shards?.variant !== `github-${run.run}-${run.attempt}-${run.pool}`
      || report.shards?.producer?.platform !== run.platform || report.suite?.selection !== run.fixtureScope)) {
    return { mode: 'report-only', status: 'unknown', run, trend, errors: ['Full coverage producer or fixture scope differs from this run'] };
  }
  return { ...report, run, trend };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { GITHUB_SHA: revision, GITHUB_RUN_ID: run, GITHUB_RUN_ATTEMPT: attempt, WINDOWS_POOL: pool } = process.env;
  const file = 'build/lua-coverage.json';
  const result = attachFullCoverageRun(JSON.parse(readFileSync(file, 'utf8')), { revision, run, attempt, pool });
  writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
}

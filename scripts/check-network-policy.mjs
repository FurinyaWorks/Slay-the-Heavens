import { readFileSync, readdirSync, lstatSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Fresh hosted checkout only: this is compressed on-disk payload, not network
// traffic. The workflow proves an empty starting database and retains fetch packs.
export function checkHostedCheckout({cwd = process.cwd(), sha = process.env.GITHUB_SHA,
  summary = process.env.GITHUB_STEP_SUMMARY, log = console.log} = {}) {
  if (!/^[a-fA-F0-9]{40}$/.test(sha ?? '')) throw new Error('Invalid hosted checkout SHA');
  if (execFileSync('git', ['rev-parse', 'HEAD'], {cwd, encoding: 'utf8', timeout: 30000}).trim() !== sha)
    throw new Error('Hosted checkout revision mismatch');
  const directory = join(cwd, '.git/objects/pack');
  const packs = readdirSync(directory).filter(name => name.endsWith('.pack'));
  if (!packs.length) throw new Error('Hosted checkout has no retained Git pack');
  let bytes = 0;
  for (const name of packs) {
    const file = lstatSync(join(directory, name));
    if (!file.isFile()) throw new Error('Hosted Git pack is not a regular file');
    bytes += file.size;
  }
  if (!Number.isSafeInteger(bytes)) throw new Error('Hosted Git pack size is not a safe integer');
  const message = `Hosted checkout Git pack payload: ${bytes} bytes`;
  log(message);
  if (!summary) throw new Error('Hosted checkout summary destination is missing');
  appendFileSync(summary, message + '\n');
  if (bytes > 128 * 1024 ** 2) throw new Error('Hosted checkout exceeded 128 MiB; investigate before retrying');
  if (bytes > 32 * 1024 ** 2) log('::warning::Hosted checkout received over 32 MiB; check whether this is an expected first download');
  return bytes;
}

export function checkNetworkPolicy(text) {
  const check = (text + '\n  end-of-workflow:\n').match(/\n  rules:\r?\n([\s\S]*?)(?=\r?\n  [\w-]+:)/)?.[1];
  if (!check) return ['Quality/rules missing'];
  const errors = [];
  const steps = check.split(/\r?\n(?=      - )/);
  const step = name => {
    const matches = steps.filter(value => value.startsWith(`      - name: ${name}\n`) || value.startsWith(`      - name: ${name}\r\n`));
    if (matches.length !== 1) { errors.push(`Missing or duplicate checkout step: ${name}`); return ''; }
    return matches[0];
  };
  const preparation = step('Record execution environment and check free workspace space');
  const hosted = step('Check out exact revision on a fresh hosted VM');
  const guard = step('Check hosted checkout Git pack payload');
  const comparison = step('Prepare exact non-media comparison blobs');
  const condition = (value, expected) => {
    const conditions = [...value.matchAll(/^        if: (.*)\r?$/gm)];
    return conditions.length === 1 && conditions[0][1].trim() === expected;
  };
  if (!condition(hosted, "runner.environment == 'github-hosted'") || !condition(guard, "runner.environment == 'github-hosted'"))
    errors.push('Hosted checkout and pack guard must share the reachable hosted condition');
  if (/^        if:/m.test(preparation) || [preparation, hosted, comparison, guard].some(value => /^        continue-on-error:/m.test(value)))
    errors.push('Checkout safeguards must not be conditional or continue on error');
  if (!preparation.split(/\r?\n/).includes('          EXECUTION_ENVIRONMENT: ${{ runner.environment }}'))
    errors.push('Hosted empty-database guard must bind the real runner environment');
  if (!preparation.includes("          if ($env:EXECUTION_ENVIRONMENT -eq 'github-hosted' -and (Test-Path -LiteralPath '.git')) { throw 'Hosted checkout must start without a Git database' }"))
    errors.push('Hosted checkout must prove an empty starting Git database');
  for (const required of ["          GIT_CONFIG_COUNT: '1'", '          GIT_CONFIG_KEY_0: fetch.unpackLimit', "          GIT_CONFIG_VALUE_0: '1'",
    "          GIT_LFS_SKIP_SMUDGE: '1'", '          ref: ${{ github.sha }}', '          fetch-depth: 2', '          filter: blob:none', '          persist-credentials: false'])
    if (!hosted.split(/\r?\n/).includes(required)) errors.push(`Missing hosted checkout safeguard: ${required.trim()}`);
  if (!/^        run: node scripts\/check-network-policy\.mjs --hosted-checkout\r?$/m.test(guard))
    errors.push('Hosted checkout must execute the pack guard');
  if(!condition(comparison,"runner.environment == 'github-hosted'")||
    !/^        run: node scripts\/ci-comparison-blobs\.mjs\r?$/m.test(comparison)||
    !comparison.includes('CI_COMPARISON_TOKEN: ${{ github.token }}')||
    !(steps.indexOf(hosted)<steps.indexOf(comparison)&&steps.indexOf(comparison)<steps.indexOf(guard)))
    errors.push('Every non-media comparison input must be prepared before the unchanged pack guard');
  if(!check.includes('node scripts/ci-whitespace.mjs $env:BASE_SHA $env:GITHUB_SHA'))errors.push('Complete authenticated text/pointer whitespace comparison is missing');
  if (!(steps.indexOf(preparation) < steps.indexOf(hosted)
    && steps.indexOf(hosted) < steps.indexOf(guard) && steps.indexOf(guard) < steps.findIndex(value => value.includes('uses: actions/setup-node@'))))
    errors.push('Hosted pack guard must follow checkout and precede dependency setup');
  if (/git remote remove origin|actions\/cache(?:@|\/)/.test(check)) errors.push('Hosted CI must avoid remote dependency cache downloads');
  if (!check.includes('npm run check:network')) errors.push('Missing CI download safeguard: npm run check:network');
  // Fast planning/execution also installs dependencies. Apply the same bounded
  // download contract to every job, rather than only the original rules job.
  const installs = text.match(/npm ci[^\r\n]*/g) || [];
  if (!installs.length || installs.some(line => ['--prefer-offline', '--no-audit', '--fetch-retries=0', '--fetch-timeout=30000'].some(flag => !line.includes(flag)))) errors.push('npm CI downloads must prefer cache and use bounded retries/timeouts');
  return errors;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv[2] === '--hosted-checkout') {
    try { checkHostedCheckout(); } catch (error) { console.error(error.message); process.exitCode = 1; }
  } else {
  const errors = checkNetworkPolicy(readFileSync(new URL('../.github/workflows/quality.yml', import.meta.url), 'utf8'));
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  else console.log('CI download safeguards verified: reachable hosted Git pack guard, bounded npm retries');
  }
}

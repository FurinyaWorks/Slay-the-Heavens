import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync, lstatSync, realpathSync } from 'node:fs';
import { join, resolve, relative, isAbsolute, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { addBranchAge, branchInventory, needsBranchAge } from '../scripts/branch-hygiene-inventory.mjs';
import { inspectRepository, measureBuilds, requiredBuildOutputs } from '../scripts/repository-costs.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function fixture(t, payload = Buffer.from('verified asset bytes')) {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'abyss-repo-cost-test-')));
  // All child Git calls, including inspectRepository, inherit only fixture configuration.
  const inheritedGit = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.startsWith('GIT_')));
  for (const key of Object.keys(inheritedGit)) delete process.env[key];
  const globalConfig = join(root, '.git/empty-global-config');
  process.env.GIT_CONFIG_GLOBAL = globalConfig;
  process.env.GIT_CONFIG_NOSYSTEM = '1';
  t.after(() => {
    for (const key of Object.keys(process.env)) if (key.startsWith('GIT_')) delete process.env[key];
    Object.assign(process.env, inheritedGit);
  });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  git('init', '-q'); git('config', 'core.autocrlf', 'false');
  git('config', 'user.email', 'cost-test@example.invalid'); git('config', 'user.name', 'Cost test');
  const oid = hash(payload);
  const pointer = `version https://git-lfs.github.com/spec/v1\noid sha256:${oid}\nsize ${payload.length}\n`;
  const spacedName = process.platform === 'win32' ? 'with space name.txt' : 'with space\tname.txt';
  for (const [path, bytes] of [['first.txt', 'same'], [spacedName, 'same'], ['asset.bin', pointer], ['copy.bin', pointer]]) writeFileSync(join(root, path), bytes);
  git('add', '.'); git('commit', '-qm', 'fixture');
  return { root, git, payload, oid, pointer };
}

test('distinguishes repeated checkout bytes from unique Git blobs and LFS objects', t => {
  const { root, git, payload, pointer } = fixture(t);
  const result = inspectRepository(root);
  assert.equal(result.source.commit, git('rev-parse', 'HEAD'));
  assert.equal(result.git.blobPaths, 4);
  assert.equal(result.git.uniqueBlobs, 2);
  assert.equal(result.git.checkoutBlobBytes, 8 + 2 * Buffer.byteLength(pointer));
  assert.equal(result.git.uniqueBlobBytes, 4 + Buffer.byteLength(pointer));
  assert.equal(result.lfs.pointerPaths, 2);
  assert.equal(result.lfs.uniqueObjects, 1);
  assert.equal(result.lfs.uniquePayloadBytes, payload.length);
  assert.equal(result.lfs.logicalCheckoutPayloadBytes, 2 * payload.length);
  assert.equal(result.lfs.verifiedWorktreeBytes, 0);
  assert.equal(result.lfs.readableUniqueBytes, 0);
  assert.equal(result.checkout.logicalBytesWithAllLfs, 8 + 2 * payload.length);
  assert.equal(result.checkout.measuredNetworkTransferBytes, null);
  assert.equal(result.officialCandidateBytes, null);
  assert.equal(result.source.trackedChanges, false);
});

test('authenticates materialized bytes and counts a shared OID once', t => {
  const { root, payload } = fixture(t);
  writeFileSync(join(root, 'asset.bin'), payload);
  const result = inspectRepository(root);
  assert.equal(result.lfs.readableUniqueBytes, payload.length);
  assert.equal(result.lfs.verifiedWorktreeBytes, payload.length);
  assert.equal(result.lfs.paths.find(x => x.path === 'asset.bin').worktree, 'verified');
  assert.equal(result.lfs.paths.find(x => x.path === 'copy.bin').worktree, 'pointer');
  assert.equal(result.source.trackedChanges, true);
});

test('recognizes intact LFS pointers whose byte length equals the payload size', t => {
  const { root, oid, payload, pointer } = fixture(t, Buffer.alloc(128, 42));
  assert.equal(Buffer.byteLength(pointer), payload.length);
  const object = join(root, '.git/lfs/objects', oid.slice(0, 2), oid.slice(2, 4), oid);
  mkdirSync(join(object, '..'), { recursive: true }); writeFileSync(object, pointer);
  const result = inspectRepository(root);
  assert.equal(result.lfs.paths.find(x => x.path === 'asset.bin').worktree, 'pointer');
  assert.equal(result.lfs.paths.find(x => x.path === 'copy.bin').worktree, 'pointer');
  assert.equal(result.lfs.objects[0].cache, 'pointer');
  assert.equal(result.lfs.verifiedWorktreeBytes, 0);
  assert.equal(result.lfs.readableUniqueBytes, 0);
});

test('authenticates real payload bytes even when they form a valid LFS pointer', t => {
  const payload = Buffer.from(`version https://git-lfs.github.com/spec/v1\noid sha256:${hash(Buffer.alloc(128, 42))}\nsize 128\n`);
  const { root, oid, pointer } = fixture(t, payload);
  assert.equal(payload.length, Buffer.byteLength(pointer));
  writeFileSync(join(root, 'asset.bin'), payload);
  const object = join(root, '.git/lfs/objects', oid.slice(0, 2), oid.slice(2, 4), oid);
  mkdirSync(join(object, '..'), { recursive: true }); writeFileSync(object, payload);
  const result = inspectRepository(root);
  assert.equal(result.lfs.paths.find(x => x.path === 'asset.bin').worktree, 'verified');
  assert.equal(result.lfs.objects[0].cache, 'verified');
  assert.equal(result.lfs.verifiedWorktreeBytes, payload.length);
  assert.equal(result.lfs.readableUniqueBytes, payload.length);
});

for (const [name, replacement] of [
  ['a mismatched declared size', ({ pointer, payload }) => pointer.replace(`size ${payload.length}`, `size ${payload.length + 1}`)],
  ['a mismatched OID', ({ pointer, oid }) => pointer.replace(oid, '0'.repeat(64))],
  ['malformed pointer syntax', ({ pointer, payload }) => pointer.replace(`size ${payload.length}`, `size 0${payload.length}`)],
]) {
  test(`reports ${name} as corrupt in the worktree and cache`, t => {
    const data = fixture(t), { root, oid } = data;
    const bytes = replacement(data);
    writeFileSync(join(root, 'asset.bin'), bytes);
    const object = join(root, '.git/lfs/objects', oid.slice(0, 2), oid.slice(2, 4), oid);
    mkdirSync(join(object, '..'), { recursive: true }); writeFileSync(object, bytes);
    const result = inspectRepository(root);
    assert.equal(result.lfs.paths.find(x => x.path === 'asset.bin').worktree, 'corrupt');
    assert.equal(result.lfs.objects[0].cache, 'corrupt');
    assert.equal(result.lfs.verifiedWorktreeBytes, 0);
    assert.equal(result.lfs.readableUniqueBytes, 0);
  });
}

test('reports corrupt, missing and cached objects without any network transfer', t => {
  const { root, oid, payload } = fixture(t);
  writeFileSync(join(root, 'asset.bin'), Buffer.alloc(payload.length, 1));
  rmSync(join(root, 'copy.bin'));
  const object = join(root, '.git/lfs/objects', oid.slice(0, 2), oid.slice(2, 4), oid);
  mkdirSync(join(object, '..'), { recursive: true }); writeFileSync(object, payload);
  const result = inspectRepository(root);
  assert.equal(result.lfs.paths.find(x => x.path === 'asset.bin').worktree, 'corrupt');
  assert.equal(result.lfs.paths.find(x => x.path === 'copy.bin').worktree, 'missing');
  assert.equal(result.lfs.objects[0].cache, 'verified');
  assert.equal(result.lfs.readableUniqueBytes, payload.length);
});

// The installed Git LFS implementation is the storage-path oracle; clean is local-only.
function containedCachePath(root, path) {
  const inside = candidate => {
    const rel = relative(root, candidate);
    assert.ok(rel && rel !== '..' && !rel.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) && !isAbsolute(rel),
      `Cache mutation escapes fixture: ${candidate}`);
  };
  path = resolve(path); inside(path);
  let ancestor = path;
  while (!lstatSync(ancestor, { throwIfNoEntry: false })) ancestor = dirname(ancestor);
  const actualAncestor = realpathSync.native(ancestor);
  if (actualAncestor !== root) inside(actualAncestor);
  return path;
}
test('LFS mutation guard canonicalizes existing paths and rejects sibling and junction escapes', t => {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'abyss-lfs-guard-')));
  const external = realpathSync.native(mkdtempSync(join(tmpdir(), 'abyss-lfs-guard-external-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  t.after(() => rmSync(external, { recursive: true, force: true }));
  assert.equal(containedCachePath(root, join(root, 'new/cache')), join(root, 'new/cache'));
  assert.throws(() => containedCachePath(root, root), /escapes fixture/);
  assert.throws(() => containedCachePath(root, root + '-sibling/cache'), /escapes fixture/);
  const link = join(root, 'alias');
  symlinkSync(external, link, process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => containedCachePath(root, join(link, 'new/cache')), /escapes fixture/);
});
const hasGitLfs = spawnSync('git', ['lfs', 'version'], { stdio: 'ignore' }).status === 0;
const actualGitLfsNames = [];
for (const linked of [false, true]) {
  for (const storage of ['default', 'empty', 'relative', 'absolute', 'worktree override']) {
    if (!linked && storage === 'worktree override') continue;
    const name = `authenticates actual Git LFS ${storage} storage in ${linked ? 'linked' : 'ordinary'} worktree`;
    actualGitLfsNames.push(name);
    test(name,
      { skip: !hasGitLfs && 'git-lfs is not installed' }, t => {
        const { root, git, oid, payload, pointer } = fixture(t);
        const cwd = linked ? join(root, 'linked') : root;
        if (linked) git('worktree', 'add', '--detach', cwd, 'HEAD');
        const run = (args, input) => execFileSync('git', args, { cwd, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
        if (storage === 'empty') git('config', 'lfs.storage', '');
        if (storage === 'relative') git('config', 'lfs.storage', '../relative cache');
        if (storage === 'absolute') git('config', 'lfs.storage', join(root, 'absolute cache'));
        if (storage === 'worktree override') {
          git('config', 'lfs.storage', join(root, 'unused common cache'));
          git('config', 'extensions.worktreeConfig', 'true');
          run(['config', '--worktree', 'lfs.storage', 'worktree cache']);
        }
        const media = run(['lfs', 'env']).split('\n').find(line => line.startsWith('LocalMediaDir=')).slice('LocalMediaDir='.length);
        const safe = path => containedCachePath(root, path);
        safe(media); safe(dirname(media));
        const object = safe(join(media, oid.slice(0, 2), oid.slice(2, 4), oid));
        assert.equal(run(['lfs', 'clean', '--', 'asset.bin'], payload), pointer.trim());
        assert.deepEqual(readFileSync(object), payload);
        // Invoke below the checkout root too: Git tree paths remain root-relative.
        const nested = join(cwd, 'nested'); mkdirSync(nested);
        function check(state, bytes) {
          for (const directory of [cwd, nested]) {
            const report = inspectRepository(directory);
            assert.equal(report.lfs.objects[0].cache, state);
            assert.equal(report.lfs.readableUniqueBytes, bytes);
            assert.equal(report.lfs.verifiedWorktreeBytes, 0);
            assert.ok(report.lfs.paths.every(item => item.worktree === 'pointer'));
          }
        }
        check('verified', payload.length);
        writeFileSync(safe(object), Buffer.alloc(payload.length, 1)); check('corrupt', 0);
        writeFileSync(safe(object), Buffer.concat([payload, Buffer.from('extra')])); check('corrupt', 0);
        writeFileSync(safe(object), pointer); check('pointer', 0);
        rmSync(safe(object));
        // Correct bytes at the old/worktree-private or unconfigured path are not evidence.
        const decoy = resolve(cwd, run(['rev-parse', '--git-path', `lfs/objects/${oid.slice(0, 2)}/${oid.slice(2, 4)}/${oid}`]));
        if (resolve(decoy) !== resolve(object)) {
          mkdirSync(safe(join(decoy, '..')), { recursive: true }); writeFileSync(safe(decoy), payload);
        }
        check('missing', 0);
        if (process.platform !== 'win32') {
          const target = join(root, 'outside-payload'); writeFileSync(safe(target), payload);
          symlinkSync(safe(target), safe(object)); check('symlink', 0); rmSync(safe(object));
          const external = join(root, 'outside-objects');
          mkdirSync(safe(join(external, oid.slice(0, 2), oid.slice(2, 4))), { recursive: true });
          writeFileSync(safe(join(external, oid.slice(0, 2), oid.slice(2, 4), oid)), payload);
          rmSync(safe(media), { recursive: true }); symlinkSync(safe(external), safe(media)); check('symlink', 0);
        }
      });
  }
}

test('LFS fixtures preserve caches named by inherited global and command configuration',
  { skip: !hasGitLfs && 'git-lfs is not installed' }, t => {
    const external = realpathSync.native(mkdtempSync(join(tmpdir(), 'abyss-lfs-external-test-')));
    t.after(() => rmSync(external, { recursive: true, force: true }));
    const payload = Buffer.from('verified asset bytes'), oid = hash(payload);
    const media = join(external, 'shared/objects');
    const object = join(media, oid.slice(0, 2), oid.slice(2, 4), oid);
    mkdirSync(dirname(object), { recursive: true }); writeFileSync(object, payload);
    const sentinel = join(media, 'sentinel'); writeFileSync(sentinel, 'keep shared cache');
    const config = join(external, 'global-config');
    execFileSync('git', ['config', '--file', config, 'lfs.storage', join(external, 'shared')]);
    const childEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('NODE_TEST_') && !key.startsWith('GIT_')));
    assert.equal(actualGitLfsNames.length, 9);
    for (const commandConfig of [{}, { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'lfs.storage', GIT_CONFIG_VALUE_0: join(external, 'shared') }]) {
      // Retain all nine cases per inherited configuration and the original child deadline.
      // Three-case children fit Windows Git startup cost without retrying or skipping cases.
      for (let i = 0; i < actualGitLfsNames.length; i += 3) {
        const names = actualGitLfsNames.slice(i, i + 3);
        const pattern = `^(?:${names.join('|')})$`;
        const output = execFileSync(process.execPath, ['--test', '--test-reporter=spec', `--test-name-pattern=${pattern}`, 'tests/repository-costs.test.mjs'], {
          cwd: resolve(import.meta.dirname, '..'), timeout: 30000, stdio: 'pipe', encoding: 'utf8',
          env: { ...childEnv, GIT_CONFIG_GLOBAL: config, GIT_CONFIG_SYSTEM: config, ...commandConfig },
        });
        assert.match(output, /pass 3(?:\s|$)/);
        assert.deepEqual(readFileSync(object), payload);
        assert.equal(readFileSync(sentinel, 'utf8'), 'keep shared cache');
      }
    }
    assert.throws(() => containedCachePath(join(external, 'fixture'), media), /escapes fixture/);
  });

test('does not follow a replacement worktree symlink to classify an LFS asset', t => {
  if (process.platform === 'win32') return t.skip('symlink privilege is not assumed on Windows');
  const { root, payload } = fixture(t);
  writeFileSync(join(root, 'outside.bin'), payload); rmSync(join(root, 'asset.bin'));
  symlinkSync('outside.bin', join(root, 'asset.bin'));
  const result = inspectRepository(root);
  assert.equal(result.lfs.paths.find(x => x.path === 'asset.bin').worktree, 'symlink');
  assert.equal(result.lfs.readableUniqueBytes, 0);
});

test('does not follow a replacement LFS parent directory symlink', t => {
  if (process.platform === 'win32') return t.skip('symlink privilege is not assumed on Windows');
  const { root, git, payload, pointer } = fixture(t);
  mkdirSync(join(root, 'nested')); writeFileSync(join(root, 'nested/asset.bin'), pointer);
  git('add', '.'); git('commit', '-qm', 'nested asset');
  mkdirSync(join(root, 'other')); writeFileSync(join(root, 'other/asset.bin'), payload);
  rmSync(join(root, 'nested'), { recursive: true }); symlinkSync('other', join(root, 'nested'));
  const result = inspectRepository(root);
  assert.equal(result.lfs.paths.find(x => x.path === 'nested/asset.bin').worktree, 'symlink');
  assert.equal(result.lfs.readableUniqueBytes, 0);
});

test('rejects malformed pointers rather than quietly treating them as ordinary text', t => {
  const { root, git, pointer } = fixture(t);
  writeFileSync(join(root, 'asset.bin'), pointer.replace(/size \d+/, 'size 9007199254740992'));
  git('add', '.'); git('commit', '-qm', 'bad pointer');
  assert.throws(() => inspectRepository(root), /Invalid LFS pointer/);
});

test('rejects two declared sizes for the same OID', t => {
  const { root, git, pointer, payload } = fixture(t);
  writeFileSync(join(root, 'asset.bin'), pointer.replace(`size ${payload.length}`, `size ${payload.length + 1}`));
  git('add', '.'); git('commit', '-qm', 'inconsistent pointer');
  assert.throws(() => inspectRepository(root), /Conflicting LFS sizes/);
});

test('reads small binary Git blobs without UTF-8 conversion or false pointer detection', t => {
  const { root, git } = fixture(t);
  writeFileSync(join(root, 'binary.bin'), Buffer.from([0xff, 0xfe, 0x00, 0x80]));
  git('add', '.'); git('commit', '-qm', 'binary blob');
  const result = inspectRepository(root);
  assert.equal(result.git.blobPaths, 5);
  assert.equal(result.lfs.pointerPaths, 2);
});

function buildFixture(t) {
  const result = fixture(t);
  writeFileSync(join(result.root, '.gitignore'), 'build/\n');
  mkdirSync(join(result.root, 'scripts'));
  for (const [name, index, output] of [['build-lua-data.mjs', 3, 'data.lua'], ['build-ui.mjs', 2, 'ui.lua'], ['build-ui-theme.mjs', 4, 'theme.lua']]) {
    const uiOutputs = requiredBuildOutputs.filter(path => !['abyss_data.lua', 'abyss_theme.lua'].includes(path));
    const body = `import {mkdirSync,writeFileSync} from 'node:fs'; import {dirname,join} from 'node:path'; const arg=process.argv[${index}]; const out=${index === 2 ? `join(arg, '${output}')` : 'arg'}; mkdirSync(dirname(out),{recursive:true}); writeFileSync(out,'stable ${name}');` + (index === 2 ? `for(const file of ${JSON.stringify(uiOutputs)})writeFileSync(join(arg,file),'stable UI');` : '');
    writeFileSync(join(result.root, 'scripts', name), body);
  }
  result.git('add', '.'); result.git('commit', '-qm', 'builders');
  return result;
}

test('measures fresh-output and repeated-output builds with identical byte receipts', t => {
  const { root } = buildFixture(t);
  const report = measureBuilds(root, { rounds: 2 });
  assert.equal(report.status, 'passed');
  assert.equal(report.pairs.length, 2);
  assert.match(report.coldDefinition, /OS.*not/i);
  for (const pair of report.pairs) {
    assert.equal(pair.cold.steps.length, 3);
    assert.equal(pair.warm.steps.length, 3);
    assert.equal(pair.identicalOutputs, true);
    assert.equal(pair.matchesBaseline, true);
    assert.deepEqual(pair.cold.outputs, report.pairs[0].cold.outputs);
    assert.ok(pair.cold.wallMs > 0);
    assert.deepEqual(pair.cold.outputs, pair.warm.outputs);
  }
  assert.equal(report.summary.cold.count, 2);
  assert.equal(report.summary.warm.count, 2);
  assert.ok(report.summary.cold.p95Ms >= report.summary.cold.p50Ms);
});

test('records a failed build, stops the pair and never calls it a successful sample', t => {
  const { root } = buildFixture(t);
  writeFileSync(join(root, 'scripts/build-ui.mjs'), 'process.stderr.write("intentional build failure");process.exit(7);');
  const report = measureBuilds(root, { rounds: 2 });
  assert.equal(report.status, 'failed');
  assert.equal(report.pairs.length, 1);
  assert.equal(report.pairs[0].cold.steps[1].exitCode, 7);
  assert.match(report.pairs[0].cold.steps[1].stderr, /intentional build failure/);
  assert.equal(report.pairs[0].warm, null);
  assert.equal(report.summary, null);
});

test('rejects cold/warm output drift instead of reporting a performance comparison', t => {
  const { root } = buildFixture(t);
  const script = join(root, 'scripts/build-ui.mjs');
  writeFileSync(script, readFileSync(script, 'utf8') + `writeFileSync(join(process.argv[2],'ui.lua'),String(Date.now()));`);
  const report = measureBuilds(root, { rounds: 1 });
  assert.equal(report.pairs[0].cold.status, 'passed');
  assert.equal(report.pairs[0].warm.status, 'passed');
  assert.equal(report.status, 'failed');
  assert.equal(report.pairs[0].identicalOutputs, false);
  assert.equal(report.summary, null);
});

test('rejects cross-round output drift even when each cold/warm pair agrees', t => {
  const { root } = buildFixture(t);
  const script = join(root, 'scripts/build-ui.mjs');
  writeFileSync(script, readFileSync(script, 'utf8') + `writeFileSync(join(process.argv[2],'ui.lua'),process.argv[2].split(/[\\\\/]/).at(-1));`);
  const report = measureBuilds(root, { rounds: 2 });
  assert.equal(report.pairs.length, 2);
  for (const pair of report.pairs) {
    assert.equal(pair.cold.status, 'passed');
    assert.equal(pair.warm.status, 'passed');
    assert.equal(pair.identicalOutputs, true);
    assert.deepEqual(pair.cold.outputs, pair.warm.outputs);
    assert.equal(pair.cold.outputs.find(file => file.path === 'ui.lua').sha256, hash(`pair-${pair.round}`));
  }
  assert.notDeepEqual(report.pairs[0].cold.outputs, report.pairs[1].cold.outputs);
  assert.equal(report.source.inputDigest, report.finalInputDigest);
  assert.equal(report.status, 'failed');
  assert.equal(report.summary, null);
  assert.equal(report.pairs[0].matchesBaseline, true);
  assert.equal(report.pairs[1].matchesBaseline, false);
});

test('does not accept zero, fractional or excessive measurement rounds', t => {
  const { root } = buildFixture(t);
  for (const rounds of [0, -1, 1.5, 11]) assert.throws(() => measureBuilds(root, { rounds }), /rounds/);
});

test('rejects source changes during paired builds even if generated bytes remain equal', t => {
  const { root } = buildFixture(t);
  const script = join(root, 'scripts/build-ui.mjs');
  writeFileSync(script, readFileSync(script, 'utf8') + `writeFileSync('first.txt','changed input');`);
  const report = measureBuilds(root, { rounds: 1 });
  assert.equal(report.pairs[0].identicalOutputs, true);
  assert.notEqual(report.source.inputDigest, report.finalInputDigest);
  assert.equal(report.status, 'failed');
  assert.equal(report.summary, null);
});

test('rejects successful commands that produce no files', t => {
  const { root } = buildFixture(t);
  for (const name of ['build-lua-data.mjs', 'build-ui.mjs', 'build-ui-theme.mjs']) writeFileSync(join(root, 'scripts', name), '');
  const report = measureBuilds(root, { rounds: 1 });
  assert.equal(report.status, 'failed');
  assert.equal(report.summary, null);
});

test('rejects a symlink build directory before writing any output', t => {
  if (process.platform === 'win32') return t.skip('symlink privilege is not assumed on Windows');
  const { root } = buildFixture(t);
  mkdirSync(join(root, 'elsewhere')); symlinkSync('elsewhere', join(root, 'build'));
  assert.throws(() => measureBuilds(root, { rounds: 1 }), /symlink/);
});

const main = 'FurinyaWorks/Slay-the-Heavens';
const forkA = 'FurinyaDev/Slay-the-Heavens-Fork-A';
const forkB = 'v5g95m7t8m-max/Slay-the-Heavens-Fork-B';
const sha = 'a'.repeat(40);
const next = 'b'.repeat(40);
const branch = (name, head = sha, protect = false) => ({ name, commit: { sha: head }, protected: protect });
const ref = (repo, name, head = sha) => ({ ref: name, repo: { full_name: repo }, sha: head });
const pr = (number, head, base, extra = {}) => ({ number, head, base, state: 'open', ...extra });
const snapshot = (repo, branches, prs = [], defaultBranch = 'develop') =>
  ({ repo, id: { [main]: 1429751262, [forkA]: 1460097312, [forkB]: 1460133275 }[repo], branches, prs, defaultBranch });

test('cross-repository PR heads and bases stay protected even if one moves or has a namesake', () => {
  const snapshots = [
    snapshot(main, [branch('develop'), branch('fix/native-base'), branch('fix/source')], [
      pr(1, ref(forkA, 'fix/source'), ref(main, 'fix/native-base')),
      pr(2, ref(forkB, 'fix/from-b'), ref(main, 'develop')),
      pr(3, ref(forkA, 'fix/source', next), ref(main, 'develop'))
    ]),
    snapshot(forkA, [branch('primary'), branch('fix/source', next)], [], 'primary'),
    snapshot(forkB, [branch('fix/from-b'), branch('fix/ruleset', sha, true)])
  ];
  const { rows } = branchInventory(snapshots, main);
  const byRef = rows.find.bind(rows);
  assert.equal(byRef(r => r.repository === main && r.branch === 'fix/source').category, 'no-pr');
  assert.equal(byRef(r => r.branch === 'fix/native-base').category, 'open-pr-base');
  assert.deepEqual(byRef(r => r.branch === 'fix/native-base').open_pr_bases, [{ repository: main, number: 1 }]);
  assert.equal(byRef(r => r.repository === forkA && r.branch === 'fix/source').category, 'open-develop-pr');
  assert.equal(byRef(r => r.repository === forkA && r.branch === 'fix/source').open_pr_heads.length, 2);
  assert.equal(byRef(r => r.branch === 'primary').category, 'protected');
  assert.equal(byRef(r => r.branch === 'fix/ruleset').category, 'protected');
});

test('WIP counts distinct task branches at one SHA and deduplicates exact fork copies', () => {
  const ordinary = Array.from({ length: 15 }, (_, index) => 'fix/' + index);
  const snapshots = [
    snapshot(main, [...ordinary.map(name => branch(name)), branch('release/v2'), branch('release-please--automated')], [
      ...ordinary.map((name, index) => pr(index + 1, ref(main, name), ref(main, 'develop'))),
      pr(16, ref(main, 'release/v2'), ref(main, 'develop')),
      pr(17, ref(main, 'release-please--automated'), ref(main, 'develop'))
    ]),
    snapshot(forkA, [branch('fix/0'), branch('fix/1'), branch('fix/2', next)], [
      pr(1, ref(forkA, 'fix/0'), ref(forkA, 'develop'))
    ])
  ];
  const { rows, wip } = branchInventory(snapshots, main);
  assert.equal(wip.main_develop_open_pr_branches, 15);
  assert.equal(wip.develop_open_pr_sources, 15);
  assert.equal(wip.duplicate_open_pr_refs, 1);
  assert.equal(wip.matching_fork_refs, 1);
  assert.equal(wip.pause_new_nonurgent, true);
  assert.equal(rows.find(r => r.repository === forkA && r.branch === 'fix/1').category, 'duplicate-open-pr-ref');
  assert.equal(rows.find(r => r.repository === forkA && r.branch === 'fix/2').category, 'no-pr');
});

test('a pinned Fork source links a different HEAD but a shared HEAD alone is ambiguous', () => {
  const target = ref(main, 'develop');
  const body = `[Fork A 来源](https://github.com/${forkA}/commit/${sha})`;
  const { rows, wip } = branchInventory([
    snapshot(main, [branch('fix/renamed', next), branch('fix/unrelated', next)], [
      pr(1, ref(main, 'fix/renamed', next), target, { body }),
      pr(2, ref(main, 'fix/unrelated', next), target, { body: '<!--' + body + '-->' })
    ]),
    snapshot(forkA, [branch('fix/original')], [pr(3, ref(forkA, 'fix/original'), ref(forkA, 'develop'))]),
    snapshot(forkB, [branch('ci/full/fix/renamed', next), branch('fix/unrelated')])
  ], main, 2);
  assert.equal(wip.main_develop_open_pr_branches, 2);
  assert.equal(wip.develop_open_pr_sources, 2);
  assert.equal(wip.duplicate_open_pr_refs, 1);
  assert.equal(wip.effective_develop_limit, 2);
  assert.equal(wip.pause_new_nonurgent, true);
  assert.equal(wip.unresolved_develop_refs, 1);
  const renamed = rows.find(row => row.branch === 'fix/renamed');
  const original = rows.find(row => row.branch === 'fix/original');
  assert.equal(renamed.develop_slice, original.develop_slice);
  assert.notEqual(renamed.develop_slice, rows.find(row => row.branch === 'fix/unrelated' &&
    row.repository === main).develop_slice);
  assert.equal(rows.find(row => row.branch === 'ci/full/fix/renamed').category, 'duplicate-open-pr-ref');
  assert.equal(rows.find(row => row.repository === forkB && row.branch === 'fix/unrelated').category, 'no-pr');

  const ambiguous = branchInventory([
    snapshot(main, [branch('fix/renamed', next)], [pr(1, ref(main, 'fix/renamed', next), target, { body })]),
    snapshot(forkA, [branch('fix/original'), branch('fix/other')], [
      pr(3, ref(forkA, 'fix/original'), ref(forkA, 'develop'))
    ])
  ], main, 25);
  assert.equal(ambiguous.wip.develop_open_pr_sources, 2);
  assert.equal(ambiguous.wip.effective_develop_limit, 15);
  assert.equal(ambiguous.wip.pause_new_nonurgent, false);
});

const fromA = `[Fork A 来源](https://github.com/${forkA}/commit/${sha})`;
const fromB = `[Fork B 来源](https://github.com/${forkB}/commit/${next})`;
for (const [name, body] of [
  ['integration PR keeps its independently open source slices distinct', fromA + ' ' + fromB],
  ['mismatched Fork role cannot claim another open slice', fromA.replace('Fork A', 'Fork B')]
]) {
  test(name, () => {
    const target = ref(main, 'develop');
    const { rows, wip } = branchInventory([
      snapshot(main, [branch('ci/integration', 'c'.repeat(40))], [
        pr(1, ref(main, 'ci/integration', 'c'.repeat(40)), target, { body })
      ]),
      snapshot(forkA, [branch('feat/source-a')], [pr(1, ref(forkA, 'feat/source-a'), ref(forkA, 'develop'))]),
      snapshot(forkB, [branch('feat/source-b', next)], [pr(1, ref(forkB, 'feat/source-b', next), ref(forkB, 'develop'))])
    ], main, 2);
    assert.equal(wip.develop_open_pr_sources, 3, body);
    assert.equal(wip.pause_new_nonurgent, true, body);
    assert.equal(new Set(rows.map(row => row.develop_slice)).size, 3, body);
  });
}

test('a develop PR from a fourth repository contributes WIP without inventing a main ref', () => {
  const external = 'contributor/elsewhere';
  const target = ref(main, 'develop');
  const head = ref(external, 'fix/external');
  const { wip } = branchInventory([snapshot(main, [branch('develop')], [
    pr(61, head, target), pr(62, head, target)
  ])], main, 1);
  assert.equal(wip.develop_open_pr_sources, 1);
  assert.equal(wip.main_develop_open_pr_branches, 0);
  assert.equal(wip.pause_new_nonurgent, true);
  assert.deepEqual(wip.unobserved_develop_open_prs.map(row => row.number), [61, 62]);
});

test('unobserved head identities keep different or unknown commits independent', () => {
  const external = 'contributor/elsewhere';
  const target = ref(main, 'develop');
  const head = ref(external, 'fix/external');
  for (const [first, second] of [[sha, next], [null, null], ['invalid', 'invalid']]) {
    const { wip } = branchInventory([snapshot(main, [branch('develop')], [
      pr(61, { ...head, sha: first }, target), pr(62, { ...head, sha: second }, target)
    ])], main, 2);
    assert.equal(wip.develop_open_pr_sources, 2);
    assert.equal(wip.main_develop_open_pr_branches, 0);
    assert.equal(wip.pause_new_nonurgent, true);
  }
});

test('a moved ref stays protected without claiming the stale PR or another fork as the same slice', () => {
  const target = ref(main, 'develop');
  const { rows, wip } = branchInventory([
    snapshot(main, [branch('fix/moved', next)], [
      pr(71, ref(main, 'fix/moved'), target),
      pr(72, ref(forkA, 'fix/moved', next), target)
    ]),
    snapshot(forkA, [branch('fix/moved', next)]),
    snapshot(forkB, [branch('fix/moved', next)])
  ], main, 2);
  const [moved, exact, mirror] = rows;
  assert.equal(moved.category, 'open-develop-pr');
  assert.equal(needsBranchAge(moved), false);
  assert.equal(moved.develop_slice, null);
  assert.notEqual(exact.develop_slice, null);
  assert.equal(mirror.develop_slice, exact.develop_slice);
  assert.equal(wip.develop_open_pr_sources, 2);
  assert.equal(wip.main_develop_open_pr_branches, 1);
  assert.equal(wip.unresolved_main_develop_refs, 1);
  assert.equal(wip.pause_new_nonurgent, true);
  assert.deepEqual(wip.unobserved_develop_open_prs.map(row => row.number), [71]);
});

test('unknown PR or inventory hashes remain separate without unprotecting an open head', () => {
  const target = ref(main, 'develop');
  for (const [observed, recorded] of [[sha, null], [null, sha], [null, null]]) {
    const { rows: [row], wip } = branchInventory([snapshot(main, [branch('fix/unknown', observed)], [
      pr(71, ref(main, 'fix/unknown', recorded), target),
      pr(72, ref(main, 'fix/unknown', recorded === null ? null : next), target)
    ])], main, 2);
    assert.equal(row.category, 'open-develop-pr');
    assert.equal(needsBranchAge(row), false);
    assert.equal(row.develop_slice, null);
    assert.equal(wip.main_develop_open_pr_branches, 1);
    assert.equal(wip.develop_open_pr_sources, 2);
    assert.deepEqual(wip.unobserved_develop_open_prs.map(row => row.number), [71, 72]);
  }
});

test('a pinned same-repository commit does not join independent open branches', () => {
  const target = ref(forkA, 'develop');
  const { rows, wip } = branchInventory([
    snapshot(main, [branch('develop')]),
    snapshot(forkA, [branch('fix/original'), branch('fix/follow-on', next)], [
      pr(1, ref(forkA, 'fix/original'), target),
      pr(2, ref(forkA, 'fix/follow-on', next), target, { body: fromA })
    ])
  ], main, 2);
  assert.equal(wip.develop_open_pr_sources, 2);
  assert.equal(wip.pause_new_nonurgent, true);
  assert.equal(new Set(rows.filter(row => row.develop_slice).map(row => row.develop_slice)).size, 2);
});

test('a review theme in an ordinary branch name does not exempt it from WIP', () => {
  const target = ref(main, 'develop');
  const work = 'fix/review-presentation-regression';
  const frozen = 'experiment/review-presentation/approved';
  const { rows, wip } = branchInventory([snapshot(main, [branch(work), branch(frozen)], [
    pr(1, ref(main, work), target), pr(2, ref(main, frozen), target)
  ])], main, 1);
  assert.equal(rows.find(row => row.branch === work).category, 'open-develop-pr');
  assert.equal(rows.find(row => row.branch === frozen).category, 'frozen-experiment');
  assert.equal(wip.main_develop_open_pr_branches, 1);
  assert.equal(wip.pause_new_nonurgent, true);
});

test('a later update to an older closed PR keeps a shared HEAD active', () => {
  const head = ref(main, 'fix/closed-twice');
  const target = ref(main, 'develop');
  const now = Date.parse('2026-11-30T12:00:00Z');
  const { rows: [row] } = branchInventory([snapshot(main, [branch(head.ref)], [
    pr(1, head, target, { state: 'closed', closed_at: '2026-11-01T12:00:00Z', updated_at: '2026-11-29T12:00:00Z' }),
    pr(2, head, target, { state: 'closed', closed_at: '2026-11-03T12:00:00Z', updated_at: '2026-11-03T12:00:00Z' }),
    pr(3, ref(main, head.ref, next), target, { state: 'closed', updated_at: '2026-11-30T12:00:00Z' })
  ])], main);
  addBranchAge(row, '2026-11-01T12:00:00Z', now);
  assert.equal(row.pr, 2);
  assert.equal(row.last_activity, '2026-11-29T12:00:00.000Z');
  assert.equal(row.age_days, 1);
  assert.equal(row.anomaly, null);
});

test('protected refs take precedence over PR activity and age anomalies', () => {
  const { rows, wip } = branchInventory([snapshot(main, [
    branch('archive/approved'), branch('handoff/in-progress'), branch('fix/child'), branch('fix/base')
  ], [
    pr(1, ref(main, 'archive/approved'), ref(main, 'develop')),
    pr(2, ref(main, 'handoff/in-progress'), ref(main, 'develop')),
    pr(3, ref(main, 'fix/child'), ref(main, 'fix/base'))
  ])], main);
  assert.deepEqual(Object.fromEntries(rows.map(row => [row.branch, row.category])), {
    'archive/approved': 'archive', 'handoff/in-progress': 'handoff',
    'fix/child': 'open-other-pr', 'fix/base': 'open-pr-base'
  });
  assert.equal(rows.some(needsBranchAge), false);
  assert.equal(wip.develop_open_pr_sources, 0);
  assert.equal(wip.effective_develop_limit, null);
});

test('fork-sourced work with exact main refs occupies main capacity even across protection', () => {
  const names = Array.from({ length: 15 }, (_, index) => 'fix/' + index);
  const { rows, wip } = branchInventory([
    snapshot(main, names.map((name, i) => branch(name, sha, i === 0)),
      [...names.map((name, i) => pr(i + 1, ref(forkA, name), ref(main, 'develop'))),
        pr(16, ref(main, names[2]), ref(main, 'develop'), { state: 'closed', closed_at: '2026-11-01T00:00:00Z' })]),
    snapshot(forkA, names.map((name, i) => branch(name, sha, i === 1)))
  ], main);
  assert.equal(wip.main_develop_open_pr_branches, 15);
  assert.equal(wip.develop_open_pr_sources, 15);
  assert.equal(wip.matching_main_refs, 15);
  assert.equal(wip.unresolved_main_develop_refs, 0);
  assert.equal(wip.pause_new_nonurgent, true);
  assert.equal(rows.find(r => r.repository === main && r.branch === names[0]).category, 'protected');
  assert.equal(rows.find(r => r.repository === forkA && r.branch === names[1]).category, 'protected');
  const previouslyClosed = rows.find(r => r.repository === main && r.branch === names[2]);
  assert.equal(previouslyClosed.category, 'duplicate-open-pr-ref');
  assert.equal(previouslyClosed.pr, 16);
  assert.equal(needsBranchAge(previouslyClosed), false);
});

test('activity dates flag stale branches precisely and preserve changed or unknown identities', () => {
  const now = Date.parse('2026-11-29T12:00:00Z');
  const old = '2026-11-01T00:00:00Z';
  const target = ref(main, 'develop');
  const closed = { state: 'closed', closed_at: old, updated_at: old };
  const { rows } = branchInventory([snapshot(main, [
    branch('old'), branch('boundary'), branch('unknown'), branch('reused', next),
    branch('closed'), branch('recent-comment'), branch('closed-boundary')
  ], [
    pr(1, ref(main, 'reused'), target, closed), pr(2, ref(main, 'closed'), target, closed),
    pr(3, ref(main, 'recent-comment'), target, { ...closed, updated_at: '2026-11-27T00:00:00Z' }),
    pr(4, ref(main, 'closed-boundary'), target, { ...closed, updated_at: '2026-11-15T12:00:00Z' })
  ])], main);
  for (const row of rows.filter(needsBranchAge)) {
    addBranchAge(row, { boundary: '2026-11-22T12:00:00Z', unknown: 'invalid' }[row.branch] ?? old, now);
  }
  assert.deepEqual(Object.fromEntries(rows.map(row => [row.branch, row.anomaly])), {
    old: 'no-pr-over-7-days', boundary: null, unknown: 'activity-unknown',
    reused: 'head-changed-since-pr', closed: 'closed-pr-over-14-days', 'recent-comment': null, 'closed-boundary': null
  });
  assert.equal(rows.find(row => row.branch === 'unknown').age_days, null);
  assert.equal(rows.find(row => row.branch === 'recent-comment').age_days, 2);
});

test('daily inventory resolves the three repository IDs without scanning Release history', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'branch-hygiene-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const repositories = [
    { id: 1429751262, full_name: main, default_branch: 'develop', delete_branch_on_merge: true },
    { id: 1460097312, full_name: forkA, default_branch: 'develop', delete_branch_on_merge: false },
    { id: 1460133275, full_name: forkB, default_branch: 'develop' }
  ];
  const integrated = 'c'.repeat(40);
  const links = `[Fork A 来源](https://github.com/${forkA}/commit/${sha}) [Fork B 来源](https://github.com/${forkB}/commit/${next})`;
  const target = ref(main, 'develop');
  const refs = [branch('ci/integration', integrated), branch('fix/source'), branch('fix/second', next)];
  const responses = Object.fromEntries(repositories.flatMap((repository, index) => {
    const root = '/repos/' + repository.full_name;
    const metadata = index ? { ...repository, fork: true, parent: { id: 1429751262 } } : repository;
    return [
      ['/repositories/' + repository.id, metadata],
      [root + '/branches?per_page=100&page=1', [branch('develop'), refs[index]]],
      [root + '/pulls?state=all&sort=updated&direction=desc&per_page=100&page=1',
        index ? [] : [
          pr(1, ref(forkA, 'fix/source'), target), pr(2, ref(forkB, 'fix/second', next), target),
          pr(3, ref(main, 'ci/integration', integrated), target, { body: links }),
          pr(4, ref('contributor/other', 'fix/external', integrated), target)]]
    ];
  }));
  const preload = join(cwd, 'mock.mjs');
  writeFileSync(preload, `const responses = ${JSON.stringify(responses)};
globalThis.fetch = async url => {
  const {pathname, search} = new URL(url);
  const key = pathname + search;
  if (!Object.hasOwn(responses, key)) throw Error('Unexpected request: ' + key);
  return {ok: true, json: async () => responses[key]};
};`);
  const cli = fileURLToPath(new URL('../scripts/branch-hygiene.mjs', import.meta.url));
  execFileSync(process.execPath, ['--import', preload, cli, '--three-repos', '--branches-only', '--dynamic-wip-limit=2'], {
    cwd, env: { ...process.env, GITHUB_TOKEN: 'test', GITHUB_REPOSITORY: main, GITHUB_EVENT_NAME: '' }
  });
  const report = JSON.parse(readFileSync(join(cwd, 'build/branch-hygiene.json'), 'utf8'));
  assert.equal(report.summary.history_audited, false);
  assert.deepEqual(report.summary.repositories.map(row => row.delete_branch_on_merge), [true, false, null]);
  assert.equal(report.summary.wip.develop_open_pr_sources, 4);
  assert.deepEqual(report.summary.wip.unobserved_develop_open_prs.map(row => row.number), [4]);
  assert.equal(report.summary.wip.effective_develop_limit, 2);
  assert.equal(report.summary.wip.pause_new_nonurgent, true);
  assert.equal(report.branches.find(row => row.branch === 'fix/source').pr_repository, main);
});

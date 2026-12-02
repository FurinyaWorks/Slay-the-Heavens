import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';

const workflow = readFileSync('.github/workflows/quality.yml', 'utf8').replaceAll('\r\n', '\n');
const job = (name, source = workflow) => source.match(new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  [\\w-]+:|(?![\\s\\S]))`, 'm'))[1];

test('current control jobs use the existing standard hosted pool after slim acquisition failures', () => {
  for (const name of ['impact', 'check', 'engineering-posix']) {
    assert.match(job(name), /^    runs-on: ubuntu-24\.04$/m);
    assert.match(job(name), new RegExp(`^    timeout-minutes: ${name === 'impact' ? 6 : 2}$`, 'm'));
  }
  assert.match(job('check'), /^    needs: \[impact, rules, fast, presentation, engineering-posix\]$/m);
  assert.match(job('engineering-posix'), /^    needs: \[impact, engineering-posix-shards, fast\]$/m);
  const licenses = readFileSync('.github/workflows/licenses.yml', 'utf8').replaceAll('\r\n', '\n');
  for (const name of ['inventory', 'independent-ai-review'])
    assert.match(job(name, licenses), /^    runs-on: ubuntu-24\.04$/m);
});

test('draft Quality is deferred, Ready and integration retain the real gates and deadlines', () => {
  const types = workflow.match(/^    types: \[([^\]]+)\]/m)[1].split(',').map(value => value.trim());
  for (const type of ['opened', 'synchronize', 'reopened', 'ready_for_review', 'converted_to_draft', 'labeled', 'unlabeled'])
    assert.ok(types.includes(type), type);
  assert.match(workflow, /^  cancel-in-progress: true$/m);
  for (const name of ['impact', 'check', 'engineering-posix']) {
    const condition = job(name).match(/^    if: (.+)$/m)?.[1];
    assert.ok(condition, name + ' must explicitly gate drafts');
    const expression = condition.replace(/^\$\{\{\s*|\s*\}\}$/g, '');
    const evaluate = compileFunction('return (' + expression + ');', ['github', 'cancelled']);
    for (const draft of [true, false]) {
      const github = {event_name: 'pull_request', ref: 'refs/pull/1/merge', event: {pull_request: {draft}}};
      assert.equal(evaluate(github, () => false), !draft, name + '/draft=' + draft);
      if (['check', 'engineering-posix'].includes(name))
        assert.equal(evaluate(github, () => true), false, name + '/cancelled');
    }
    for (const [event_name, ref] of [['push', 'refs/heads/master'], ['workflow_dispatch', 'refs/heads/develop']])
      assert.equal(evaluate({event_name, ref, event: {}}, () => false), true, name + '/' + event_name);
  }
  assert.match(job('presentation'), /^    if: \$\{\{ !cancelled\(\) && needs\.impact\.result == 'success' \}\}$/m);
  const fast = job('fast');
  assert.match(fast, /^        os: \[ubuntu-24\.04, windows-2025\]$/m);
  assert.match(fast, /^    timeout-minutes: \$\{\{ matrix\.os == 'windows-2025' && 45 \|\| 30 \}\}$/m);
  assert.match(job('rules'), /^    timeout-minutes: 180$/m);
  assert.match(job('engineering-posix-shards'), /^    timeout-minutes: 90$/m);
});

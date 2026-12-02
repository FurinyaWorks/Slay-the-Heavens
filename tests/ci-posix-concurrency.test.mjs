import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const current = readFileSync('.github/workflows/quality.yml','utf8').replaceAll('\r\n','\n');
const cap = '      max-parallel: 12\n';
const job = source => source.match(/^  engineering-posix-shards:\n[\s\S]*?(?=^  [\w-]+:|(?![\s\S]))/m)[0];

test('physical Quality workflow caps concurrent POSIX shards at twelve',()=>{
  assert.match(current,/  pull_request:\n    branches: \[master, 'release\/\*\*', 'hotfix\/\*\*'\]/);
  assert.match(current,/  push:\n    branches: \[master\]/);
  assert.equal((current.match(/^\s*max-parallel:/gm)??[]).length,1);
  assert.ok(job(current).includes('    strategy:\n      fail-fast: false\n'+cap+'      matrix:\n        shard: ${{ fromJSON(needs.impact.outputs.posix_shards) }}\n'));
  assert.ok(job(current).includes('    runs-on: ubuntu-24.04\n    timeout-minutes: 90\n'));
});

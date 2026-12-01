import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function assertCurrentWiring(source, packageSource) {
  source=source.replaceAll('\r\n','\n');
  const job=name=>(source+'\n  end-of-workflow:\n').match(new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  [\\w-]+:)`,'m'))?.[1];
  const upload='      - uses: actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02 # v4\n';
  const artifact=(guard,name)=>upload+`        if: ${guard}\n        with:\n          name: ${name}\n          path: build/platform-load-daily.json\n          retention-days: 7\n          if-no-files-found: warn\n`;
  const fast=job('fast');assert.ok(fast,'current fast job');
  assert.ok(fast.includes("      - run: npm run check:platform-load\n        if: steps.runtime.outputs.tests == 'true'\n"),'runtime-only fast platform gate');
  assert.ok(fast.includes(artifact("always() && steps.runtime.outputs.tests == 'true'",'platform-load-fast-${{ matrix.os }}')),'fast daily artifact retains its runtime guard');
  for(const [name,platform]of [['rules','windows'],['engineering-posix-shards','posix']]){
    const body=job(name);assert.ok(body,'current platform job: '+name);
    assert.ok(body.includes('      - name: Check production platform load\n        if: matrix.shard == 1\n        run: node scripts/platform-load.mjs daily\n'),'only first shard owns daily gate: '+name);
    assert.ok(body.includes(artifact('always() && matrix.shard == 1',`platform-load-${platform}-`+'${{ github.run_id }}-${{ github.run_attempt }}')),'first shard always uploads its own daily evidence: '+name);
    assert.equal((body.match(/run: node scripts\/platform-load\.mjs/g)||[]).length,1,'one unmodified platform gate: '+name);
  }
  assert.equal((source.match(/run: npm run check:platform-load/g)||[]).length,1,'one fast platform gate');
  const {scripts}=JSON.parse(packageSource);
  assert.equal(scripts['check:platform-load'],
    'npm run build:data && npm run build:ui && npm run check:release-text -- --generated=build/lua && node scripts/platform-load.mjs daily');
  assert.equal(scripts['verify:platform-load'],'node scripts/platform-load.mjs release');
  assert.equal(scripts['check:rules'].split(' && ').filter(command=>command==='npm run check:platform-load').length,1,'ordinary complete check retains daily platform acceptance');
  assert.equal(scripts.check,'npm run check:rules && npm run test:presentation');
}

test('current fast and Full platform gates retain their package commands, owners and daily artifacts',()=>{
  const source=readFileSync('.github/workflows/quality.yml','utf8'),currentPackage=readFileSync('package.json','utf8');
  assertCurrentWiring(source,currentPackage);
  assertCurrentWiring(source.replaceAll('\r\n','\n').replaceAll('\n','\r\n'),currentPackage);
  const normalized=source.replaceAll('\r\n','\n');
  for(const drift of [
    normalized.replace("      - run: npm run check:platform-load\n        if: steps.runtime.outputs.tests == 'true'\n",'      - run: npm run check:platform-load\n'),
    normalized.replace('if: matrix.shard == 1\n        run: node scripts/platform-load','if: matrix.shard == 2\n        run: node scripts/platform-load'),
    normalized.replace('if: always() && matrix.shard == 1\n        with:\n          name: platform-load-','if: matrix.shard == 1\n        with:\n          name: platform-load-'),
    normalized.replace('name: platform-load-posix-','name: platform-load-other-'),
  ]){assert.notEqual(drift,normalized,'current negative control changes real wiring');assert.throws(()=>assertCurrentWiring(drift,currentPackage));}
  const changed=JSON.parse(currentPackage);changed.scripts['check:platform-load']='node scripts/platform-load.mjs daily';
  assert.throws(()=>assertCurrentWiring(source,JSON.stringify(changed)));
  changed.scripts['check:platform-load']=JSON.parse(currentPackage).scripts['check:platform-load']
    .replace('npm run check:release-text -- --generated=build/lua && ','');
  assert.notEqual(changed.scripts['check:platform-load'],JSON.parse(currentPackage).scripts['check:platform-load']);
  assert.throws(()=>assertCurrentWiring(source,JSON.stringify(changed)));
  changed.scripts['check:platform-load']=JSON.parse(currentPackage).scripts['check:platform-load'];
  changed.scripts['check:rules']=changed.scripts['check:rules'].replace('npm run check:platform-load && ','');
  assert.throws(()=>assertCurrentWiring(source,JSON.stringify(changed)));
});

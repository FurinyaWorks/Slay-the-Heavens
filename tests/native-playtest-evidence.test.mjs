import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { sha256 } from '../scripts/evidence-files.mjs';
import { requireStartupEvidence } from '../scripts/native-playtest-evidence.mjs';
import { recordNativeStartup } from '../scripts/record-native-startup.mjs';

test('startup uses raw decoding and actual run request, not claimed metadata',()=>{
  const runDir=mkdtempSync(join(tmpdir(),'abyss-run-')),runId=runDir.split(/[\\/]/).at(-1);
  const mapPath=join(runDir,'candidate.gil'),file=join(runDir,'log.gia');
  writeFileSync(mapPath,'fixture candidate');
  const prints=[{clientScript:true,text:'ABYSS_BUILD fixture-build'},{clientScript:true,text:'ABYSS_UI ready'}];
  // Explicit JSON format test double. The production CLI injects MCP inspectDebugLog.
  const decodeLog=bytes=>({sourceHash:sha256(bytes),prints:JSON.parse(bytes),nextOffset:null});
  const save=rows=>writeFileSync(file,JSON.stringify(rows));save(prints);
  writeFileSync(join(runDir,'request.json'),JSON.stringify({runDir,mapPath,clientScriptLog:true}));
  const expected={runDir,runId,mapPath,buildId:'fixture-build',candidateHash:sha256(readFileSync(mapPath)),startedAt:0};
  const status={state:'succeeded',runId,runDir,steps:[{step:'log-subscribed',clientScripts:true}],log:{file,prints}};
  const check=(value=status,context=expected)=>requireStartupEvidence(value,context,{decodeLog,parserVersion:'fixture-json-v1'});
  try {
    assert.equal(check().status,'pass');
    assert.throws(()=>check({...status,steps:[]}),/subscription/);
    assert.throws(()=>check({...status,runId:'wrong'}),/another run/);
    assert.throws(()=>check(status,{...expected,candidateHash:'f'.repeat(64)}),/candidate/);
    assert.throws(()=>check(status,{...expected,startedAt:Date.now()+10000}),/Stale/);
    assert.throws(()=>check({...status,log:{...status.log,prints:[prints[1]]}}),/differ/);
    assert.throws(()=>check(status,{...expected,buildId:'old'}),/never reached ready/);
    save([]);assert.throws(()=>check(),/differ/);
    writeFileSync(file,'');assert.throws(()=>check(),/Empty/);
    const faults=[...prints,{clientScript:true,text:'ABYSS_UI failed startup: fixture'}];save(faults);
    assert.throws(()=>check({...status,log:{file,prints:faults}}),/runtime fault/);
    const client=text=>({clientScript:true,text});
    const build=client('ABYSS_BUILD fixture-build'),ready=client('ABYSS_UI ready');
    for(const [name,rows,accepted] of [
      ['another build cannot supply ready',[build,client('ABYSS_BUILD other-build'),ready],false],
      ['old success cannot certify a different final build',[...prints,client('ABYSS_BUILD other-build'),ready],false],
      ['old success cannot certify an incomplete restart',[...prints,build],false],
      ['old success cannot certify an incomplete different build',[...prints,client('ABYSS_BUILD other-build')],false],
      ['ready before build is insufficient',[ready,build],false],
      ['incomplete build marker invalidates old success',[...prints,client('ABYSS_BUILD')],false],
      ['malformed build identity cannot reuse old success',[...prints,client('ABYSS_BUILD\tfixture-build'),ready],false],
      ['latest matching restart reaches ready',[...prints,build,ready],true],
      ['latest expected build supersedes an earlier build',[client('ABYSS_BUILD other-build'),ready,build,ready],true],
      ['ordinary client output does not reset identity',[build,client('unrelated diagnostic'),ready],true],
      ['non-client build output cannot reset identity',[build,{clientScript:false,text:'ABYSS_BUILD other-build'},ready],true],
      ['non-client ready cannot certify a restart',[...prints,build,{clientScript:false,text:'ABYSS_UI ready'}],false],
    ]) {
      save(rows);
      const invoke=()=>check({...status,log:{file,prints:rows}});
      if(accepted)assert.equal(invoke().status,'pass',name);
      else assert.throws(invoke,/never reached ready/,name);
    }
    for(const clientScript of ['false',1]) {
      const nonClient=text=>({clientScript,text});
      for(const [rows,accepted] of [
        [[nonClient(build.text),nonClient(ready.text)],false],
        [[build,nonClient(ready.text)],false],
        [[build,nonClient('ABYSS_BUILD other-build'),ready],true],
        [[...prints,nonClient('ABYSS_UI failed fixture')],true],
      ]) {
        save(rows);
        const claims=rows.map(row=>({...row,clientScript:row.clientScript===true}));
        const invoke=()=>check({...status,log:{file,prints:claims}});
        if(accepted)assert.equal(invoke().status,'pass');
        else assert.throws(invoke,/never reached ready/);
      }
    }
    save(prints);assert.equal(check().status,'pass');
  } finally {rmSync(runDir,{recursive:true,force:true});}
});

const buildId = '85f48095-64d7-4cf5-9a71-26cd8bb87611';
const runId = '5e52a847-45ea-477b-b26c-d26b8810ccd1';
const prints = [
  { clientScript: true, text: `ABYSS_BUILD ${buildId}` },
  { clientScript: true, text: 'ABYSS_UI ready' },
];

function fixture(t) {
  const folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'abyss-hosted-startup-')));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const pack = Buffer.from('downloaded formal GIL');
  const candidateHash = sha256(pack);
  const candidateFile = join(folder, 'candidate.gil');
  const receiptFile = join(folder, 'candidate.json');
  const evidenceFile = join(folder, 'startup-evidence.json');
  const receipt = {
    receiptSchema: 'github-actions-gil-v1', sourceCommit: 'a'.repeat(40), sourceBranch: 'release/v2.2.0',
    release: { version: 'v2.2.0' }, sourceDirty: false, liveWriteEnabled: false, buildId, sha256: candidateHash,
    candidate: { path: 'candidate.gil', bytes: pack.length, sha256: candidateHash }, staticCheck: 'pass',
    moduleReadback: 'pass', bgmGraphReadback: { status: 'pass' },
  };
  writeFileSync(candidateFile, pack);
  writeFileSync(receiptFile, JSON.stringify(receipt));
  return { pack, candidateHash, candidateFile, receiptFile, evidenceFile, receipt };
}

function mockPlaytest({ onStart, onStatus } = {}) {
  const calls = [];
  const controller = { closed: false, calls };
  controller.connect = async workspace => {
    const runDir = join(workspace, 'playtests', runId);
    const log = join(runDir, 'official.gia');
    const result = { state: 'succeeded', runId, runDir, log: { file: log, prints },
      steps: [{ step: 'log-subscribed', clientScripts: true }] };
    return {
      parserVersion: 'fixture-json-v1', decodeLog(bytes) {
        return { sourceHash: sha256(bytes), prints: JSON.parse(bytes), nextOffset: null };
      },
      client: {
        async callTool(call) {
          calls.push(call);
          if (call.name === 'playtest_start') {
            mkdirSync(runDir, { recursive: true });
            writeFileSync(join(runDir, 'request.json'), JSON.stringify({ ...call.arguments, runDir }));
            return { structuredContent: onStart?.({ runId, runDir }) ?? { runId, runDir } };
          }
          assert.equal(call.name, 'playtest_status');
          if (calls.length === 2) return { structuredContent: { state: 'starting', runId } };
          if (calls.length === 3) return { structuredContent: { state: 'running', runId, runDir } };
          writeFileSync(log, JSON.stringify(prints));
          const collectedAt = new Date(Date.now() + 1000);
          utimesSync(log, collectedAt, collectedAt);
          return { structuredContent: onStatus?.(result) ?? result };
        },
        async close() { controller.closed = true; },
      },
    };
  };
  return controller;
}

test('formal GIL startup captures a new subscribed run without rewriting the archived candidate', async t => {
  const input = fixture(t);
  const tool = mockPlaytest();
  const result = await recordNativeStartup(input.candidateFile, input.candidateHash, tool);
  assert.deepEqual(tool.calls[0], { name: 'playtest_start', arguments: { mapPath: input.candidateFile,
    durationSeconds: 12, screenshotsAt: [2, 8], clientScriptLog: true, replaceSave: false } });
  assert.deepEqual(tool.calls.slice(1).map(call => call.arguments), Array.from({ length: 3 }, () =>
    ({ runId, waitSeconds: 15, includeScreenshots: false, maxPrints: 2000 })));
  assert.equal(result.evidenceFile, input.evidenceFile);
  const evidence = JSON.parse(readFileSync(input.evidenceFile, 'utf8'));
  assert.equal(evidence.status, 'pass');
  assert.equal(evidence.runId, runId);
  assert.equal(evidence.buildId, buildId);
  assert.equal(evidence.candidateHash, input.candidateHash);
  assert.equal(evidence.expected.mapPath, input.candidateFile);
  assert.equal(evidence.log.sha256, sha256(JSON.stringify(prints)));
  assert.deepEqual(readFileSync(input.candidateFile), input.pack);
  assert.deepEqual(JSON.parse(readFileSync(input.receiptFile, 'utf8')), input.receipt);
  assert.equal(tool.closed, true);
  await assert.rejects(recordNativeStartup(input.candidateFile, input.candidateHash, tool), /already exists/);
  assert.equal(tool.calls.length, 4);
});

test('wrong GIL digest and incomplete audio receipt are rejected before starting the client', async t => {
  const input = fixture(t);
  const connect = () => assert.fail('invalid input launched the client');
  await assert.rejects(recordNativeStartup(input.candidateFile, 'b'.repeat(64), { connect }), /must match/);
  writeFileSync(input.receiptFile, JSON.stringify({ ...input.receipt, bgmGraphReadback: null }));
  await assert.rejects(recordNativeStartup(input.candidateFile, input.candidateHash, { connect }), /must match/);
  assert.equal(existsSync(input.evidenceFile), false);
});

test('stale logs, foreign runs and changes to the GIL cannot produce passing startup evidence', async t => {
  for (const [name, setup, error] of [
    ['stale log', () => ({ onStatus(status) { utimesSync(status.log.file, new Date(0), new Date(0)); } }), /Stale log/],
    ['foreign status', () => ({ onStatus: status => ({ ...status, runId: buildId }) }), /another run/],
    ['foreign directory', () => ({ onStart: started => ({ ...started, runDir: tmpdir() }) }), /another root/],
    ['mutated candidate', input => ({ onStatus() { writeFileSync(input.candidateFile, 'changed'); } }), /expected candidate/],
  ]) {
    await t.test(name, async subtest => {
      const input = fixture(subtest);
      const tool = mockPlaytest(setup(input));
      await assert.rejects(recordNativeStartup(input.candidateFile, input.candidateHash, tool), error);
      assert.equal(existsSync(input.evidenceFile), false);
      assert.equal(tool.closed, true);
    });
  }
});

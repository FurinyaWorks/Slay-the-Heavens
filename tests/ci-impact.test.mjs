import {beforeForkPush} from './helpers/fork-preflight-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync } from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {qualityShardMatrices} from '../scripts/ci-quality-shape.mjs';
import { spawnSync } from 'node:child_process';
import { impact } from '../scripts/ci-impact.mjs';
const timing = { js: { win32: {}, linux: {} }, lua: {}, unknownJsMs: 1000, unknownLuaMs: 1000 };
const event = { eventName: 'pull_request', base: 'develop' };
const sources = { 'scripts/value.mjs': 'export const value=1;', 'tests/value.test.mjs': 'import {value} from "../scripts/value.mjs";' };
test('Full and prose routes do not read inputs for an unused test graph', () => {
  const read = () => assert.fail('unused source graph');
  for (const eventName of ['merge_group', 'push', 'workflow_dispatch'])
    assert.equal(impact(['scripts/value.mjs'], read, {...event, eventName}, timing).mode, 'full');
  assert.equal(impact(['scripts/ci-impact.mjs'], read, event, timing).mode, 'full');
  assert.equal(impact(['scripts/value.mjs'], read, {...event, forceFull: true}, timing).mode, 'full');
  assert.equal(impact(['docs/CI.md'], read, event, timing).mode, 'fast');
  assert.deepEqual(impact(['scripts/value.mjs'], () => sources, event, timing).js, ['tests/value.test.mjs']);
});

test('low-risk changes use Fast on develop, release and hotfix targets', () => {
  for (const base of ['develop', 'release/v2.2.0', 'hotfix/v2.1.2']) {
    assert.equal(impact(['scripts/value.mjs'], sources, {...event, base}, timing).mode, 'fast', base);
    assert.equal(impact(['.github/workflows/quality.yml'], sources, {...event, base}, timing).mode, 'full', base);
    assert.equal(impact(['scripts/value.mjs'], sources, {...event, base, forceFull: true}, timing).mode, 'full', base);
  }
  assert.equal(impact(['scripts/value.mjs'], sources, {...event, base: 'master'}, timing).mode, 'full');
});

test('complete mapped set is eligible; unknown, deleted, core and release changes require full', () => {
  const plan = impact(['scripts/value.mjs'], sources, event, timing);
  assert.equal(plan.mode, 'fast');
  assert.deepEqual(plan.js, ['tests/value.test.mjs']);
  for (const path of ['data/cards.json', 'src/lua/abyss_combat.lua', '.github/workflows/quality.yml', 'deleted.mjs', 'docs/design/UI_DESIGN.md'])
    assert.equal(impact([path], sources, event, timing).mode, 'full', path);
  for (const ev of [{ ...event, forceFull: true }, { ...event, base: 'master' }, { ...event, eventName: 'push' }, { ...event, eventName: 'workflow_dispatch' }])
    assert.equal(impact(['scripts/value.mjs'], sources, ev, timing).mode, 'full');
  assert.equal(impact([], sources, event, timing).mode, 'full');
  assert.equal(impact(['scripts/value.mjs'], sources, event, { ...timing, unknownJsMs: 180001 }).mode, 'fast');
});
test('prose allowlist cannot hide additional unmodelled changes', () => {
  assert.equal(impact(['docs/CI.md'], sources, event, timing).mode, 'fast');
  assert.equal(impact(['docs/CI.md', 'unknown'], sources, event, timing).mode, 'full');
});

test('develop engineering guidance can use the prose route without widening release scope', () => {
  const guidance = ['docs/AGENT_GUIDANCE.md', 'docs/TOOLCHAIN.md'];
  const noGraph = () => assert.fail('unused source graph');
  assert.deepEqual(impact(guidance, noGraph, event, timing), {
    mode: 'fast', reason: 'Prose only; governance gates still run', changed: guidance, js: [], lua: [],
  });
  for (const base of ['release/v2.2.0', 'hotfix/v2.1.2', 'master']) {
    assert.equal(impact(guidance, sources, { ...event, base }, timing).mode, 'full');
  }
  for (const path of ['docs/design/UI_DESIGN.md', 'docs/evidence/current.md', 'backlog/tasks/task.md']) {
    assert.equal(impact([...guidance, path], sources, event, timing).mode, 'full', path);
  }
});

test('admission control changes require Full even with proven tiny affected tests',()=>{
 for(const name of ['independent-ai-review','arm-auto-merge','verify-delivery','pr-quality-evidence','publish-pr-quality',
  'publish-full-quality','publish-merge-group','merge-queue-admission','merge-queue-policy',
  'ci-impact','ci-fast','ci-timeout-policy','write-ci-receipt','repository-identity']){
  const path=`scripts/${name}.mjs`,input={[path]:'export const value=1;',
   'tests/value.test.mjs':`import {value} from "../${path}";`};
  const selected=impact([path],input,event,timing);
  assert.equal(selected.mode,'full',path);assert.equal(selected.reason,'High risk or shared infrastructure');
 }
});

test('registered UI responsibilities share eligibility with their parent; unknown modules stay full', () => {
  const module = 'src/lua/abyss_battle_render_actors.lua';
  const input = { [module]: 'return {}', 'tests/lua/view.lua': 'require("abyss_battle_render_actors")' };
  const plan = impact([module], input, event, timing);
  assert.equal(plan.mode, 'fast');
  assert.deepEqual(plan.lua, ['tests/lua/view.lua']);
  for (const path of ['src/lua/abyss_new_unclassified.lua', 'src/lua/abyss_combat.lua', 'config/architecture.json'])
    assert.equal(impact([path], { ...input, [path]: 'return {}' }, event, timing).mode, 'full');
});
test('the feedback target and a lone slow file retain the complete affected set', () => {
  const input = {
    'scripts/value.mjs': 'export const value=1;',
    'tests/a.test.mjs': 'import "../scripts/value.mjs";',
    'tests/b.test.mjs': 'import "../scripts/value.mjs";',
    'tests/lua/check.lua': 'return true',
  };
  const weights = { ...timing, js: {
    win32: { 'tests/a.test.mjs': 120000, 'tests/b.test.mjs': 10000 },
    linux: { 'tests/a.test.mjs': 10000, 'tests/b.test.mjs': 120000 },
  }, lua: { 'tests/lua/check.lua': 50000 } };
  const changed = ['scripts/value.mjs', 'tests/lua/check.lua'];
  const plan = impact(changed, input, event, weights);
  assert.equal(plan.mode, 'fast', 'cross-platform slow files do not execute serially on one VM');
  assert.deepEqual(plan.js, ['tests/a.test.mjs', 'tests/b.test.mjs']);
  assert.deepEqual(plan.lua, ['tests/lua/check.lua']);
  assert.equal(plan.estimateMs, 180000);
  assert.equal(plan.exceedsFastTarget, false);
  assert.deepEqual(plan.estimateByPlatformMs, { win32: 180000, linux: 180000 });
  for (const platform of ['win32', 'linux']) {
    const over = structuredClone(weights);
    over.js[platform]['tests/a.test.mjs']++;
    const affected = impact(changed, input, event, over);
    assert.equal(affected.mode, 'fast', `${platform} cost cannot expand test scope`);
    assert.deepEqual(affected.js, plan.js);
    assert.deepEqual(affected.lua, plan.lua);
    assert.equal(affected.exceedsFastTarget, true);
    assert.equal(affected.estimateByPlatformMs[platform], 180001);
    assert.equal(affected.estimateMs, 180001);
  }
  for (const cost of [480001, 1200001, 2700001]) {
    const slower = structuredClone(weights);
    slower.lua['tests/lua/check.lua'] = cost;
    const affected = impact(changed, input, event, slower);
    assert.equal(affected.mode, 'fast');
    assert.deepEqual(affected.js, plan.js);
    assert.deepEqual(affected.lua, plan.lua);
    assert.equal(affected.exceedsFastTarget, true);
  }
  assert.equal(impact([...changed, 'unknown'], input, event, weights).mode, 'full');
  assert.equal(impact([...changed, 'src/lua/abyss_combat.lua'], input, event, weights).mode, 'full');
});

test('distributed measured work beyond a develop Fast job uses the existing Full matrix', () => {
  const input = {
    'scripts/value.mjs': 'export const value=1;',
    'tests/a.test.mjs': 'import "../scripts/value.mjs";',
    'tests/b.test.mjs': 'import "../scripts/value.mjs";',
    'tests/lua/check.lua': 'return true',
  };
  const changed = ['scripts/value.mjs', 'tests/lua/check.lua'];
  const weights = {
    js: {
      win32: { 'tests/a.test.mjs': 1_200_000, 'tests/b.test.mjs': 1_200_000 },
      linux: { 'tests/a.test.mjs': 900_001, 'tests/b.test.mjs': 900_000 },
    },
    lua: { 'tests/lua/check.lua': 900_001 },
    unknownJsMs: 1000,
    unknownLuaMs: 1000,
  };
  const plan = impact(changed, input, event, weights);
  assert.equal(plan.mode, 'full');
  assert.match(plan.reason, /serial Fast job/);
  assert.deepEqual(plan.affectedCounts, { js: 2, lua: 1 });
  assert.deepEqual(plan.measuredRemainderMs, { win32: 2_100_001, linux: 1_800_001 });
  assert.deepEqual(plan.js, []);
  assert.deepEqual(plan.lua, []);

  for (const file of Object.keys(weights.js.linux)) weights.js.linux[file] = 900_000;
  assert.equal(impact(changed, input, event, weights).mode, 'fast', 'equality does not trigger overflow');

  delete weights.js.linux['tests/a.test.mjs'];
  weights.unknownJsMs = 5_400_000;
  assert.equal(impact(changed, input, event, weights).mode, 'fast', 'unmeasured files cannot force Full');

  weights.js.win32['tests/b.test.mjs'] = 1_800_000;
  weights.js.win32['tests/a.test.mjs'] = 1_800_000;
  assert.equal(impact(changed, input, event, weights).mode, 'full', 'Windows alone can exceed its job ceiling');
  assert.equal(impact(changed, input, { ...event, base: 'release/v2.0.0' }, weights).mode, 'fast');

  const workflow = beforeForkPush('.github/workflows/quality.yml',readFileSync('.github/workflows/quality.yml', 'utf8')).replaceAll('\r\n', '\n');
  const fastJob = workflow.split('\n  fast:\n')[1].split('\n  rules:\n')[0];
  assert.match(fastJob, /timeout-minutes: \$\{\{ matrix\.os == 'windows-2025' && 45 \|\| 30 \}\}/);
});

test('actual required gate commands reject every missing, failed, cancelled or skipped selected execution', () => {
  const workflow = readFileSync('.github/workflows/quality.yml', 'utf8').replaceAll('\r\n', '\n');
  const shell = process.platform === 'win32' ? `${process.env.ProgramFiles}/Git/bin/bash.exe` : '/bin/bash';
  const push = "(github.event_name != 'push' || github.ref == 'refs/heads/develop' || github.ref == 'refs/heads/master' || (github.event.repository.id == 1460133275 && startsWith(github.ref, 'refs/heads/ci/full/')))";
  const ready = "(github.event_name != 'pull_request' || github.event.pull_request.draft == false)";
  const condition = ['${{ !cancelled()', push, ready + ' }}'].join(' && ');
  for (const [job, fullResult] of [['check', 'RULES_RESULT'], ['engineering-posix', 'ENGINEERING_RESULT']]) {
    const body = (workflow + '\n  end:\n').match(new RegExp(`^  ${job}:\\n([\\s\\S]*?)(?=^  [\\w-]+:)`, 'm'))[1];
    const command = body.match(/^        run: \|\n((?:^          .*\n|^\n)*)/m)[1].trim().replaceAll('${{ needs.impact.result }}', '$PLAN').replaceAll('${{ needs.impact.outputs.mode }}', '$MODE').replaceAll('${{ needs.fast.result }}', '$FAST');
    for (const mode of ['full', 'fast', '']) for (const result of ['success', 'failure', 'cancelled', 'skipped', '']) {
      const results = mode === 'full' ? { FAST: 'skipped', [fullResult]: result } : { FAST: result, [fullResult]: 'skipped' };
      const r = spawnSync(shell, ['-e', '-c', command], { env: { ...process.env, PLAN: 'success', MODE: mode, ...results }, encoding: 'utf8' });
      assert.ifError(r.error);
      assert.equal(r.status === 0, mode !== '' && result === 'success', `${job}/${mode}/${result}: ${r.stderr}`);
    }
    for (const status of ['failure', 'cancelled', 'skipped', '']) for (const mode of ['fast', 'full']) {
      const r = spawnSync(shell, ['-e', '-c', command], { env: { ...process.env, PLAN: status, MODE: mode, FAST: 'success', RULES_RESULT: 'success', ENGINEERING_RESULT: 'success' }, encoding: 'utf8' });
      assert.ifError(r.error);
      assert.notEqual(r.status, 0, `${job}/${mode} cannot accept ${status || 'missing'} plan`);
    }
    // A status function still runs the gate on failed/skipped dependencies;
    // cancellation must release obsolete runs instead of queuing a summary.
    assert.equal(body.match(/^    if: (.+)$/m)?.[1], condition);
  }
});

test('actual impact CLI routes Full Fast unknown and merge-group through the complete current matrices',()=>{
 const root=mkdtempSync(join(tmpdir(),'impact-posix16-')),cli=resolve('scripts/ci-impact.mjs');
 const git=(...args)=>{const result=spawnSync('git',args,{cwd:root,encoding:'utf8'});assert.ifError(result.error);assert.equal(result.status,0,result.stderr);return result.stdout.trim();};
 try{
  for(const dir of ['src/lua','scripts','tests','docs'])mkdirSync(join(root,dir),{recursive:true});
  writeFileSync(join(root,'scripts/ci-test-timings.json'),JSON.stringify(timing));
  writeFileSync(join(root,'docs/CI.md'),'initial\n');
  git('init','--quiet');git('add','.');git('-c','user.name=CI Fixture','-c','user.email=ci@example.invalid','commit','--quiet','-m','initial');
  const base=git('rev-parse','HEAD'),head='a'.repeat(40),ref='refs/heads/gh-readonly-queue/develop/pr-1-fixture';
  for(const scenario of [
   {name:'fast',file:'docs/CI.md',mode:'fast'},
   {name:'develop-prose',file:'docs/AGENT_GUIDANCE.md',mode:'fast'},
   {name:'full',file:'scripts/ci-quality-shape.mjs',mode:'full'},
   {name:'unknown',file:'unmapped-input',mode:'full'},
   {name:'merge-group',mode:'full',eventName:'merge_group'},
  ]){
   git('reset','--hard',base);git('clean','-fd');
   if(scenario.file){writeFileSync(join(root,scenario.file),'changed\n');git('add','.');git('-c','user.name=CI Fixture','-c','user.email=ci@example.invalid','commit','--quiet','-m',scenario.name);}
   // git does not retain empty directories. The real CLI still scans its three source roots.
   for(const dir of ['src/lua','scripts','tests'])mkdirSync(join(root,dir),{recursive:true});
   const eventPath=join(root,'event.json'),output=join(root,'output'),summary=join(root,'summary');
   const event=scenario.eventName?{action:'checks_requested',merge_group:{head_sha:head,base_sha:base,head_ref:ref,base_ref:'refs/heads/develop'}}:{pull_request:{base:{sha:base,ref:'develop'},head:{sha:head},labels:[]}};
   writeFileSync(eventPath,JSON.stringify(event));
   const env={...process.env,GITHUB_EVENT_PATH:eventPath,GITHUB_OUTPUT:output,GITHUB_STEP_SUMMARY:summary,GITHUB_EVENT_NAME:scenario.eventName??'pull_request',GITHUB_SHA:head,GITHUB_REF:ref,GITHUB_RUN_ID:'7',GITHUB_RUN_ATTEMPT:'1'};
   const actual=spawnSync(process.execPath,[cli],{cwd:root,env,encoding:'utf8'});assert.ifError(actual.error);assert.equal(actual.status,0,scenario.name+': '+actual.stderr);
   const plan=JSON.parse(readFileSync(join(root,'ci-impact.json'),'utf8'));assert.equal(plan.mode,scenario.mode);assert.equal(plan.sha,head);
   const emitted=Object.fromEntries(readFileSync(output,'utf8').trim().split('\n').map(line=>[line.slice(0,line.indexOf('=')),line.slice(line.indexOf('=')+1)]));
   assert.equal(emitted.mode,scenario.mode);assert.deepEqual(JSON.parse(emitted.windows_shards),qualityShardMatrices.windows);assert.deepEqual(JSON.parse(emitted.posix_shards),qualityShardMatrices.posix);
   assert.equal(JSON.parse(emitted.windows_shards).length,18);assert.equal(JSON.parse(emitted.posix_shards).length,16);
   if(scenario.eventName){
    writeFileSync(eventPath,JSON.stringify({...event,merge_group:{...event.merge_group,head_sha:'b'.repeat(40)}}));
    const denied=spawnSync(process.execPath,[cli],{cwd:root,env,encoding:'utf8'});assert.ifError(denied.error);assert.notEqual(denied.status,0);assert.match(denied.stderr,/Invalid native merge group identity/);
   }
  }
 }finally{rmSync(root,{recursive:true,force:true});}
});
import './helpers/release-ci.cases.mjs';

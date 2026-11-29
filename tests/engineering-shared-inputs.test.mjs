import test from 'node:test';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, symlinkSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { collectEngineeringInputs, collectQuality, qualitySnapshot } from '../scripts/check-engineering-quality.mjs';
import { runEngineering } from '../scripts/check-engineering.mjs';
import { architectureSources, discoverSources, measureSources } from '../scripts/lua-quality-metrics.mjs';
import { analyzeSources, checkArchitecture } from '../scripts/check-architecture.mjs';
import { collectArchitectureMetrics, compareTrackedDirectories, summarizeDependencies, summarizeDirectories } from '../scripts/quality-architecture-metrics.mjs';

test('each invocation collects fresh sources, architecture and both Luacheck passes exactly once',()=>{
  let revision=0;const calls=[];
  const dependencies={
    discover:()=>({'src/lua/a.lua':`return ${++revision}`}),
    policy:()=>({layers:{a:'core'}}),
    analyze:(sources,policy)=>{calls.push(['architecture',sources.a,policy.layers.a]);return {errors:[],edges:[],nodes:['a']};},
    lint:args=>{calls.push(['lint',args]);return {diagnostics:args.length?[{file:'src/lua/a.lua',line:1,column:1,code:'W561',message:'cyclomatic complexity of main chunk is too high (1 > 0)'}]:[],tool:{version:'1.2.0'}};},
    measure:(sources,diagnostics)=>{calls.push(['measure',sources['src/lua/a.lua'],diagnostics.length]);return measureSources(sources,diagnostics);},
  };
  const first=collectEngineeringInputs(dependencies),second=collectEngineeringInputs(dependencies);
  assert.equal(first.sources['src/lua/a.lua'],'return 1');
  assert.equal(second.sources['src/lua/a.lua'],'return 2');
  assert.deepEqual(first.measurements.errors,[]);assert.deepEqual(second.measurements.errors,[]);
  assert.notEqual(first.measurements,second.measurements);
  assert.equal(collectQuality(first).snapshot.modules,first.measurements.modules,'quality consumes the same measured AST/W561 collection');
  assert.deepEqual(calls,[['architecture','return 1','core'],['lint',[]],['lint',['--max-cyclomatic-complexity','0','--only','561']],['measure','return 1',1],
    ['architecture','return 2','core'],['lint',[]],['lint',['--max-cyclomatic-complexity','0','--only','561']],['measure','return 2',1]]);
});

test('combined entry shares the same in-memory inputs across all three existing gates',()=>{
  const shared={architecture:{errors:[]}},seen=[];
  runEngineering({collect:()=>shared,
    quality:(args,collect)=>{assert.deepEqual(args,[]);seen.push(collect());return {errors:[]};},
    architecture:report=>{assert.equal(report,shared.architecture);return report;},
    staticCheck:inputs=>{seen.push(inputs);return {errors:[]};},
  });
  assert.deepEqual(seen,[shared,shared]);
});

test('collection failures and existing gate failures propagate',()=>{
  assert.throws(()=>runEngineering({collect:()=>{throw Error('tool missing');},quality:(_args,collect)=>collect()}),/tool missing/);
  const gates={collect:()=>({architecture:{errors:[]}}),quality:(_args,collect)=>{collect();return {errors:[]};},architecture:()=>({errors:[]}),staticCheck:()=>({errors:[]})};
  for(const gate of ['quality','architecture','staticCheck']) {
    assert.throws(()=>runEngineering({...gates,[gate]:()=>{throw Error(`${gate} failed`);}}),new RegExp(`${gate} failed`));
    assert.throws(()=>runEngineering({...gates,[gate]:()=>({errors:[{message:`${gate} rejected`}]})}),new RegExp(`${gate} rejected`));
  }
});


test('a failed shared collection writes a fresh failed quality report',()=>{
  const directory=mkdtempSync(join(tmpdir(),'engineering-failure-')),cwd=process.cwd(),exitCode=process.exitCode;
  try {
    process.chdir(directory);
    assert.throws(()=>runEngineering({collect:()=>{throw Error('tool missing');}}),/tool missing/);
    const report=JSON.parse(readFileSync('build/engineering-quality.json','utf8'));
    assert.equal(report.status,'failed');
    assert.deepEqual(report.errors,[{message:'tool missing'}]);
    assert.equal(process.exitCode,1);
  }finally {process.chdir(cwd);process.exitCode=exitCode;rmSync(directory,{recursive:true,force:true});}
});
import { reviewNodeUiSize } from '../scripts/check-lua-static.mjs';
test('Node UI size reports are identical for independent and shared discovery orders',()=>{
  const sources={'src/lua/abyss_node_ui.lua':'return {}\n','src/lua/abyss_node_ui_input.lua':'local function input() end\nreturn {}\n'};
  assert.deepEqual(reviewNodeUiSize(sources),reviewNodeUiSize(Object.fromEntries(Object.entries(sources).reverse())));
});

function sourceTree(sources, policy, run) {
  const root=mkdtempSync(join(tmpdir(),'architecture-discovery-'));
  try {
    mkdirSync(join(root,'src/lua'),{recursive:true});
    mkdirSync(join(root,'config'));
    writeFileSync(join(root,'config/architecture.json'),JSON.stringify(policy));
    for(const [file,source] of Object.entries(sources)) {
      mkdirSync(dirname(join(root,'src/lua',file)),{recursive:true});
      writeFileSync(join(root,'src/lua',file),source);
    }
    run(root,()=>collectEngineeringInputs({discover:()=>discoverSources(root),policy:()=>policy,
      lint:()=>({diagnostics:[]}),measure:()=>({modules:[],errors:[]})}).architecture);
  } finally {rmSync(root,{recursive:true,force:true});}
}

test('standalone architecture and shared collection inspect the same recursive modules and source paths',()=>{
  const policy={layers:{main:'core','nested.helper':'core',ui:'ui'}};
  for(const [label,helper,pattern] of [
    ['valid','return {}',null],
    ['platform access','return game.GetPlayer()',/platform global/],
    ['syntax','local =',/Lua parse failed/],
    ['dynamic import','return require(name)',/dynamic require/],
    ['unknown import','return require("missing")',/unknown module/],
    ['forbidden layer','return require("ui")',/core cannot depend/],
    ['dependency cycle','return require("main")',/Dependency cycle/],
  ]) sourceTree({'main.lua':'return require("nested.helper")','nested/helper.lua':helper,'ui.lua':'return {}'},policy,(root,shared)=>{
    const report=checkArchitecture(root);
    assert.deepEqual(report,shared(),label);
    assert.deepEqual(report.nodes,['main','nested.helper','ui'],label);
    if(pattern)assert(report.errors.some(error=>pattern.test(error.message)),label);
    else assert.deepEqual(report.errors,[],label);
    if(pattern&&label!=='dependency cycle')assert(report.errors.some(error=>
      error.file==='src/lua/nested/helper.lua'&&pattern.test(error.message)),`${label}: actual source path`);
  });
  sourceTree({'nested/helper.lua':'return {}'},{layers:{}},(root,shared)=>{
    const report=checkArchitecture(root);
    assert.deepEqual(report,shared());
    assert.equal(report.errors[0].file,'src/lua/nested/helper.lua');
    assert.match(report.errors[0].message,/explicit classification/);
  });
});

test('both architecture entries reject empty scans and ambiguous Lua module identities',()=>{
  for(const [sources,pattern] of [
    [{},/No Lua sources discovered/],
    [{'nested/helper.lua':'return {}','nested.helper.lua':'return {}'},/Ambiguous Lua module identity: nested.helper/],
  ])sourceTree(sources,{layers:{'nested.helper':'core'}},(root,shared)=>{
    assert.throws(()=>checkArchitecture(root),pattern);
    assert.throws(shared,pattern);
  });
});

test('both architecture entries refuse linked source directories instead of silently omitting them',()=>{
  sourceTree({'main.lua':'return {}'},{layers:{main:'core'}},(root,shared)=>{
    const external=join(root,'external');mkdirSync(external);
    writeFileSync(join(external,'hidden.lua'),'return game.GetPlayer()');
    symlinkSync(external,join(root,'src/lua/linked'),'junction');
    assert.throws(()=>checkArchitecture(root),/Linked source entry is not supported/);
    assert.throws(shared,/Linked source entry is not supported/);
  });
});

test('nested source changes and dependency boundaries are freshly checked by both architecture entries',()=>{
  const policy={layers:{main:'core','nested.helper':'core'},dependencyBoundaries:[{
    id:'nested-leaf',from:['nested.helper'],forbiddenTargets:['main'],reason:'The helper is a leaf',
  }]};
  sourceTree({'main.lua':'return {}','nested/helper.lua':'return {}'},policy,(root,shared)=>{
    const first=checkArchitecture(root);assert.deepEqual(first,shared());assert.deepEqual(first.errors,[]);
    writeFileSync(join(root,'src/lua/nested/helper.lua'),'return require("main")');
    const changed=checkArchitecture(root);assert.deepEqual(changed,shared());
    assert.notEqual(first.sourceHashes['nested.helper'],changed.sourceHashes['nested.helper']);
    assert(changed.errors.some(error=>error.file==='src/lua/nested/helper.lua'&&/Dependency boundary/.test(error.message)));
  });
});

for(const entry of ['src','src/lua'])test(`both architecture entries reject a linked ${entry} scan root`,()=>{
  sourceTree({'main.lua':'return {}'},{layers:{main:'core'}},(root,shared)=>{
    const original=checkArchitecture(root);
    assert.deepEqual(original,shared());assert.deepEqual(original.errors,[]);
    const linked=join(root,entry),external=join(root,'external');
    renameSync(linked,external);
    symlinkSync(external,linked,'junction');
    assert.throws(()=>discoverSources(root),/Linked source entry is not supported/);
    assert.throws(()=>checkArchitecture(root),/Linked source entry is not supported/);
    assert.throws(shared,/Linked source entry is not supported/);
  });
});

test('selecting a repository through a directory alias still checks its real source entries',()=>{
  sourceTree({'main.lua':'return {}'},{layers:{main:'core'}},(root,shared)=>{
    const directory=mkdtempSync(join(tmpdir(),'architecture-root-alias-')),alias=join(directory,'repository');
    try {
      symlinkSync(root,alias,'junction');
      assert.deepEqual(checkArchitecture(alias),shared());
      assert.deepEqual(discoverSources(alias),discoverSources(root));
      const linked=join(root,'src/lua'),external=join(root,'external');
      renameSync(linked,external);symlinkSync(external,linked,'junction');
      assert.throws(()=>discoverSources(alias),/Linked source entry is not supported/);
      assert.throws(()=>checkArchitecture(alias),/Linked source entry is not supported/);
    }finally{rmSync(directory,{recursive:true,force:true});}
  });
});

function graphInputs(sources, layers) {
  const { byModule, sourcePaths } = architectureSources(sources);
  const architecture = analyzeSources(byModule, { layers }, { generated: '' }, sourcePaths);
  const snapshot = qualitySnapshot({ modules: [] }, architecture, []);
  return { architecture, sourcePaths, snapshot, dependencies: snapshot.dependencies, cycles: snapshot.cycles };
}

test('tracked directory widths count unique direct child entries and nested depth', () => {
  const rows = summarizeDirectories([
    'src/lua/main.lua', 'src/lua/nested/x.lua', 'src/lua/nested/y.lua',
    'tests/a.test.mjs', 'tests/lua/support/fixture.lua', 'tests/lua/case.lua', 'scripts/run.mjs',
  ]);
  assert.deepEqual(rows, [
    { path: 'scripts', depth: 1, directFiles: 1, maxDepthBelow: 0, directDirectories: 0, width: 1 },
    { path: 'src/lua', depth: 2, directFiles: 1, maxDepthBelow: 1, directDirectories: 1, width: 2 },
    { path: 'src/lua/nested', depth: 3, directFiles: 2, maxDepthBelow: 0, directDirectories: 0, width: 2 },
    { path: 'tests', depth: 1, directFiles: 1, maxDepthBelow: 2, directDirectories: 1, width: 2 },
    { path: 'tests/lua', depth: 2, directFiles: 1, maxDepthBelow: 1, directDirectories: 1, width: 2 },
    { path: 'tests/lua/support', depth: 3, directFiles: 1, maxDepthBelow: 0, directDirectories: 0, width: 1 },
  ]);
});

test('the same AST graph retains duplicate call sites in SCCs and counts each module pair once', () => {
  const sources = {
    'src/lua/abyss_actor.lua': 'return require("abyss_combat"), require("abyss_combat"), require("generated")',
    'src/lua/abyss_combat.lua': 'return require("abyss_actor"), require("abyss_run")',
    'src/lua/abyss_run.lua': 'return require("other")',
    'src/lua/other.lua': 'return {}',
  };
  const layers = { abyss_actor: 'core', abyss_combat: 'core', abyss_run: 'core', other: 'core', generated: 'core' };
  const inputs = graphInputs(sources, layers);
  const graph = summarizeDependencies(inputs);
  assert.equal(graph.status, 'partial');
  assert.equal(graph.uniqueEdges, 5);
  assert.equal(inputs.snapshot.cycles[0].edges.length, 3);
  assert.deepEqual(graph.cycles[0], { size: 2, members: ['abyss_actor', 'abyss_combat'], knownDomains: ['Combat'], unknownMembers: 0 });
  assert.deepEqual(graph.modules.map(m => [m.module, m.fanIn, m.fanOut]), [
    ['abyss_actor', 1, 2], ['abyss_combat', 1, 2], ['abyss_run', 1, 1], ['other', 1, 0],
  ]);
  assert.deepEqual(graph.domains.find(d => d.domain === 'Combat'), {
    domain: 'Combat', modules: 2, internalEdges: 2, crossDomainEdges: 1, unknownTargetEdges: 1,
    outgoing: 4, knownInternalRatio: 2 / 3, internalRatio: null,
  });
  assert.equal(graph.domains.find(d => d.domain === 'Session').internalRatio, null);
  assert.equal(graph.domains.find(d => d.domain === 'Catalog').knownInternalRatio, null);
});

test('complete domain ratios require a valid graph and an assigned target for every outgoing edge', () => {
  const layers = { abyss_actor: 'core', abyss_combat: 'core', abyss_run: 'core' };
  const sources = {
    'src/lua/abyss_actor.lua': 'return require("abyss_combat"), require("abyss_run")',
    'src/lua/abyss_combat.lua': 'return {}',
    'src/lua/abyss_run.lua': 'return {}',
  };
  const domain = () => summarizeDependencies(graphInputs(sources, layers));
  assert.equal(domain().status, 'measured');
  assert.equal(domain().domains.find(d => d.domain === 'Combat').internalRatio, 0.5);
  sources['src/lua/abyss_run.lua'] = 'local =';
  assert.equal(domain().status, 'partial');
  assert.equal(domain().domains.find(d => d.domain === 'Combat').internalRatio, null);
});

test('directory data comes from the named tree and modified or extra Lua cannot claim its identity', () => {
  const root = mkdtempSync(join(tmpdir(), 'sth-quality-architecture-'));
  const oldCwd = process.cwd();
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const write = (path, data) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), data);
  };
  const sources = { 'src/lua/a.lua': 'return {}\n' };
  const architecturePolicy = { layers: { a: 'core' } };
  try {
    git(['init', '-q', '--object-format=sha1']);
    write('src/lua/a.lua', sources['src/lua/a.lua']);
    write('config/architecture.json', JSON.stringify(architecturePolicy));
    write('tests/lua/a.lua', 'print("ok")\n');
    git(['add', '.']);
    git(['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'test tree']);
    const revision = git(['rev-parse', 'HEAD']).trim();
    write('tests/lua/untracked.lua', 'print("local")\n');
    process.chdir(root);
    const collect = (lua, policy = architecturePolicy) => collectArchitectureMetrics({
      revision, sources: lua, architecturePolicy: policy, ...graphInputs(lua, policy.layers),
    });
    const exact = collect(sources);
    assert.equal(exact.graphSourceRevision, revision);
    assert.equal(exact.directoryRevision, revision);
    assert.equal(exact.directories.find(row => row.path === 'tests/lua').directFiles, 1);
    assert.equal(collect({ 'src/lua/a.lua': 'return {}\r\n' }).graphSourceRevision, revision);
    for (const changed of [
      collect({ 'src/lua/a.lua': 'return 1\n' }),
      collect({ ...sources, 'src/lua/extra.lua': 'return {}' }),
      collect(sources, { layers: { a: 'ui' } }),
    ]) {
      assert.equal(changed.graphSourceRevision, null);
      assert.equal(changed.directoryRevision, revision);
      assert.match(changed.identityIssue, /differ from the Git tree/);
    }
    const nested = 'tests/lua/session/a.lua';
    mkdirSync(dirname(join(root, nested)), { recursive: true });
    git(['mv', 'tests/lua/a.lua', nested]);
    git(['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'test move']);
    const head = git(['rev-parse', 'HEAD']).trim();
    const delta = compareTrackedDirectories(revision, head);
    assert.equal(delta.status, 'measured');
    assert.deepEqual(delta.changed.map(({ path }) => path), ['tests', 'tests/lua', 'tests/lua/session']);
    const lua = delta.changed.find(row => row.path === 'tests/lua');
    assert.equal(lua.before.directFiles, 1);
    assert.equal(lua.after.directFiles, 0);
    assert.equal(lua.after.width, 1);
    assert.equal(delta.changed.at(-1).before, null);
    assert.deepEqual(compareTrackedDirectories(head, head).changed, []);
    assert.equal(compareTrackedDirectories('0'.repeat(40), head).status, 'unknown');
    if (process.platform === 'linux') {
      for (const file of ['ci-fast.mjs', 'quality-architecture-metrics.mjs']) {
        write(`scripts/${file}`, readFileSync(new URL(`../scripts/${file}`, import.meta.url)));
      }
      write('scripts/ci-media-lfs.mjs', 'export function prepareMediaAssets() {}');
      write('scripts/ci-reviewed-lfs.mjs', 'export function prepareReviewedAssets() {}\n'
        + 'export function prepareRuntimePreviews() {}\nexport function needsRuntimePreviews() { return false; }');
      write('ci-impact.json', JSON.stringify({ mode: 'fast', sha: head, base: revision, js: [], lua: [] }));
      execFileSync(process.execPath, ['scripts/ci-fast.mjs'], {
        cwd: root, env: { ...process.env, GITHUB_SHA: head, GITHUB_STEP_SUMMARY: join(root, 'summary.md') },
      });
      const summary = readFileSync(join(root, 'summary.md'), 'utf8');
      assert.match(summary, /Fast 工程测量/);
      assert.match(summary, /tests\/lua\/session/);
      assert.match(summary, new RegExp(revision));
      assert.match(summary, new RegExp(head));
    }
  } finally {
    process.chdir(oldCwd);
    rmSync(root, { recursive: true, force: true });
  }
});

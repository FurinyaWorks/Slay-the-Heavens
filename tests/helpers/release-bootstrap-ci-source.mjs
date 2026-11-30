import {beforeKnownMasterBackflowSource} from './master-backflow-source.mjs';
import {readStsDetailOwners} from './release-sts-detail-source.mjs';
import {assertCurrentJsInventory,assertCurrentLuaInventory,assertIntegrationSuccessorsCurrent,beforePreflightSource,exactReviewedBuildInput,beforeM05ShopCiSource,assertDevelopBackflowCurrent,authenticateDevelopBackflow,developBackflowOwns,readHistoricalPreflightInput} from './fork-preflight-source.mjs';
import {beforeCloseoutReviewedDeckBuild,beforeCloseoutRunHudBuild} from './closeout-current-backflow-source.mjs';
import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';
import {beforeInputRetirement} from './input-retirement-source.mjs';
import {beforeRunHudMapIcon,beforeRunHudDeckLabel} from './run-hud-successors.mjs';
// CI-only complete bootstrap continuation. No gameplay source or production projector.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
const hash=b=>createHash('sha256').update(b).digest('hex'),norm=s=>s.replaceAll('\r\n','\n');
const bytes=readFileSync(new URL('./release-bootstrap-ci-source.json.gz',import.meta.url));
assert.equal(hash(bytes),'868f4e717b4ebe7af6a77b8bf6239748629d6d11b6de6e15af9f0e668a3971d6','complete Release bootstrap CI continuation');
const packet=JSON.parse(gunzipSync(bytes));
assert.equal(packet.schemaVersion,1);assert.equal(packet.normalization,'LF');
assert.equal(packet.baseCommit,'36b9b157ee6f05b65eb9f1da7e2978647d36c210');
assert.equal(packet.bootstrapPredecessorCommit,'c2409ad750c15124b7b843c6bbfa5b222537cb75');
assert.equal(packet.currentCommit,packet.baseCommit);
assert.equal(packet.currentTreeCommitted,false,'auxiliary after bindings are a worktree capture, not claimed in bootstrap');
const bootstrap=['.github/workflows/licenses.yml','.github/workflows/quality.yml','.github/workflows/quick-feedback.yml'];
assert.deepEqual(Object.keys(packet.files).filter(p=>p.startsWith('.github/')).sort(),bootstrap);
assert.deepEqual(packet.currentInventory,packet.priorInventory,'bootstrap changes no test discovery');
for(const [path,row]of Object.entries(packet.files)){
 assert.equal(row.beforeCommit,bootstrap.includes(path)?packet.bootstrapPredecessorCommit:packet.baseCommit,'exact bootstrap CI predecessor: '+path);
 for(const binding of [row.before,row.current]){
  assert.equal(binding.source,norm(binding.source),path);assert.equal(hash(binding.source),binding.sha256,path);
  assert.equal(createHash('sha1').update(`blob ${Buffer.byteLength(binding.source)}\0`).update(binding.source).digest('hex'),binding.gitBlob,path);
 }
}
const freeze=v=>{if(v&&typeof v==='object'&&!Object.isFrozen(v)){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const releaseBootstrapCiPacket=freeze(packet);
function historicalSource(path,source){
 source=beforePreflightSource(path,source,'release-bootstrap');
 if(path==='.github/workflows/quick-feedback.yml'&&typeof source==='string'&&!source.includes('\r\r\n')&&['ec23dcec59adc0a6de7a1f1ba30304e6e6e3b0262fdc369b1fdb533b4f4c9800','7eb601d4859afe2aa6331608e544205d94a3c8fdd1d864c351fdc92cad24b5f9'].includes(hash(norm(source)))){
  const prior=norm(source).replace("      - name: Verify affected Release CI contracts explicitly\n        env:\n          BASE_SHA: ${{ github.event.pull_request.base.sha || inputs.base_sha }}\n        run: |\n          node --input-type=module <<'NODE'\n          import {execFileSync} from 'node:child_process';\n          const base=process.env.BASE_SHA;\n          if(!/^[0-9a-f]{40}$/.test(base||''))throw new Error('exact comparison base required');\n          const changed=execFileSync('git',['diff','--name-only','-z',base,'HEAD'],{encoding:'utf8'}).split('\\0');\n          const contracts=new Set(['.github/workflows/quick-feedback.yml','scripts/release-ci.mjs','tests/helpers/release-ci.cases.mjs','tests/helpers/release-bootstrap-ci-source.mjs']);\n          if(changed.some(path=>contracts.has(path))){\n            console.log('Executing affected Release CI contracts: ci-impact and ci-summary-runners');\n            execFileSync(process.execPath,['--test','tests/ci-impact.test.mjs','tests/ci-summary-runners.test.mjs'],{stdio:'inherit'});\n          }else console.log('No Release CI contract changes');\n          NODE\n",'').replace("    if: github.event_name == 'workflow_dispatch' || github.event.pull_request.draft == true\n",'');
  return hash(prior)===packet.files[path].current.sha256?prior:source;
 }

 if(path==='tests/ci-complete-calibration.test.mjs'&&typeof source==='string'&&hash(norm(source))==='12241fe7c9ba344aa6fc4179ae8178736fb2cd94d43332f315c8c2c4ecb72247')return packet.files[path].current.source;
 if(path!=='.github/workflows/quality.yml'||typeof source!=='string')return source;
 const eol=source.includes('\r\n')?'\r\n':'\n';
 const block=["      - name: Require frozen Release Full before publication",
  "        if: github.event_name == 'pull_request' && github.event.pull_request.base.ref == 'master' && startsWith(github.event.pull_request.head.ref, 'release/')",
  '        env:', '          GH_TOKEN: ${{ github.token }}', '        run: node scripts/release-ci.mjs verify-pr', ''].join(eol);
 const push='  push:'+eol+'    branches: [develop, master]'+eol;
 if(source.split(block).length!==2||source.split(push).length!==2)return source;
 const prior=source.replace(block,'').replace(push,'  push:'+eol+"    branches: [develop, master, 'release/**']"+eol);
 return hash(norm(prior))===packet.files[path].current.sha256?prior:source;
}
function checkedSource(path,source,before){
 const row=Object.hasOwn(packet.files,path)?packet.files[path]:null;
 if(before&&(!row||row.before.sha256!==before.sha256))return source;
 source=historicalSource(path,source);
 if(!row||typeof source!=='string'||source.includes('\r\r\n'))return source;
 if(before&&row.before.sha256!==before.sha256)return source;
 return hash(norm(source))===row.current.sha256?row.before.source:source;
}
export const releaseBootstrapCiCheckedSource=checkedSource;
export function releaseBootstrapCiSource(path,source,before){
 source=beforeKnownMasterBackflowSource(path,source);
 if(path==='tests/helpers/draft-quality-workflow.mjs'&&typeof source==='string'&&!source.includes('\r\r\n')&&hash(norm(source))==='357ad5c4d68378063b02cf75396f804c8c2b61d12a925595663a4b533948e4e6'){
  if(before&&before.sha256!=='5c3cc95c0371927db143c573c1500843b97ca8e138f67737aede03e558b1d986')return source;
  const prior=norm(source).replace("import {beforeReleaseFullGate} from './release-ci-workflow.mjs';\n",'').replace('  text = beforeReleaseFullGate(text);\n','');
  assert.equal(hash(prior),'5c3cc95c0371927db143c573c1500843b97ca8e138f67737aede03e558b1d986','complete pre-Release draft helper');
  return prior;
 }

 if(path==='tests/ci-impact.test.mjs'&&typeof source==='string'){
  const prior=norm(source).replace(/\nimport '\.\/helpers\/release-ci\.cases\.mjs';\n$/, '\n');
  if(hash(prior)==='bc325f953a1a8d6b44b24e7d7481e174386df3a5a102dc78581d19397dd0d602')source=prior;
 }
 if(path.startsWith('src/')||path==='config/architecture.json')return source;
 return checkedSource(path,source,before);
}
function guidanceBefore(path,source){
 if(path==='scripts/check-agent-guidance.mjs'&&typeof source==='string'&&!source.includes('\r\r\n')){
  const lf=norm(source),sha=hash(lf),sliceGuardSha='11be776ae6439e6da881571324707944475c5ef7e34ec482f8994dd47bd86af0';
  const anchorValidationSha='afe7bd73f6e26168e3241e249a77e457b020eabf55d1b35483a38ea18e6abcd6';
  if(sha===sliceGuardSha||sha===anchorValidationSha){
   const checker=sha===sliceGuardSha?lf:norm(readFileSync(new URL('../fixtures/guidance-checker-7a3d1bba.txt',import.meta.url),'utf8'));
   assert.equal(hash(checker),sliceGuardSha,'complete guidance checker before anchor validation');
   const prior=checker.replace("import { checkHostedSlice } from './check-pr-slice.mjs';\n",'')
    .replace('  else {\n    try { checkHostedSlice(); }\n    catch (error) { console.error(error.message); process.exitCode = 1; }\n  }\n','');
   if(hash(prior)!=='7e668ec2609dff8de73f0e39a048cd93780f4ad42d2ef2fb2f3a5be346532b18')throw Error('Invalid guidance receipt predecessor');
   return prior;
  }
 }
 return source;
}
function beforeRunHudDiskInput(path,source,read){
 source=beforeRunHudMapIcon(path,source);
 if(path!=='scripts/deck-ui-layout.mjs'&&path!=='tests/node-ui-layout.test.mjs')return source;
 const deck=path==='scripts/deck-ui-layout.mjs';
 const raw=source;
 if(!deck)source=beforeInputRetirement(path,beforeHotfixNodeDestroy(path,source));
 // Deck backflow authenticates the raw owner against its fresh reread before undoing the label.
 if(developBackflowOwns(path))assertDevelopBackflowCurrent(path,deck?beforeRunHudDeckLabel(source):source);
 // Authenticate the linked raw #1080 owners before reaching the frozen Deck view.
 const readOwner=readStsDetailOwners(owner=>{
  const live=read(owner,'utf8');
  if(deck||owner!==path)return live;
  assert.equal(live,raw,'fresh Run HUD node layout owner');
  return beforeInputRetirement(path,beforeHotfixNodeDestroy(path,live));
 });
 source=authenticateDevelopBackflow(path,source,readOwner);
 if(deck)return exactReviewedBuildInput(path,()=>beforeCloseoutReviewedDeckBuild(path,source));
 assert(!source.includes('\r\r\n'),'fresh Run HUD source: '+path);
 const lf=norm(source),hashBlob=s=>createHash('sha1').update(`blob ${Buffer.byteLength(s)}\0`).update(s).digest('hex');
 assert.equal(hash(lf),'60b7f711eb3b3939bace1e69a6293d30ac563769039d30937cb982e202693c31','fresh Run HUD source: '+path);
 assert.equal(hashBlob(lf),'3b01c5376f0e928de2e0cc560e16c163764dfe08','fresh Run HUD source blob: '+path);
 // Undo only the integrated coverage import and scrolling Forge assertions.
 let prior=lf;
 for(const [from,to] of [
  ["import './helpers/shop-dismiss.cases.mjs';\n",""],
  ["test('reward rows, Match board and the scrolling forge fit without hiding neighboring content',()=>{","test('source reward rows and the twelve-card smithing grid fit without hiding neighboring content',()=>{"],
  [" const scrolling=find(picker,'forgeScroll'),fit=find(picker,'forgeFit');\n assert.equal(scrolling.grid.columns,5);\n assert.equal(scrolling.grid.horizontal,false);\n assert.equal(scrolling.grid.scrollbar,true);\n assert.equal(fit.grid.scrollbar,false);\n assert.equal(scrolling.itemTemplate,fit.itemTemplate);\n const prompt=find(find(picker,'forgePrompt').children,'label');\n assert.equal(prompt.text.content,'选择一张卡牌升级');\n for(const footer of [prompt,find(panel.children,'back'),find(panel.children,'confirm')])\n  assert.ok(!overlaps(bounds(scrolling),bounds(footer)),scrolling.name+' / '+footer.name);\n\n"," for(const name of ['forgePrevious','forgeNext']){\n  const arrow=find(picker,name);\n  for(const c of [...grid,find(panel.children,'back'),find(panel.children,'confirm')])\n   assert.ok(!overlaps(bounds(arrow),bounds(c)),name+' overlaps '+c.name);\n }\n"],
 ]){
  assert.equal(prior.split(from).length,2,'exact node-layout test edit');
  prior=prior.replace(from,()=>to);
 }
 const original=beforeM05ShopCiSource(path,prior);
 assert.notEqual(original,prior,'exact M05 test bridge: '+path);
 return original;
}
export function releaseBootstrapCiRead(read=readFileSync){return(path,encoding)=>{
 const raw=readHistoricalPreflightInput(path,encoding,read),text=typeof raw==='string'?raw:raw.toString('utf8');
 const projected=releaseBootstrapCiSource(path,guidanceBefore(path,beforeRunHudDiskInput(path,text,read)));
 const prior=beforeCloseoutRunHudBuild(path,projected);
 return typeof raw==='string'?prior:prior===text?raw:Buffer.from(prior);
};}
export function releaseBootstrapWorkflowBefore(path,source){
 source=historicalSource(path,source);
 if(path==='.github/workflows/quality.yml'&&typeof source==='string'){
  const eol=source.includes('\r\n')?'\r\n':'\n';
  const block=["      - name: Require frozen Release Full before publication",
   "        if: github.event_name == 'pull_request' && github.event.pull_request.base.ref == 'master' && startsWith(github.event.pull_request.head.ref, 'release/')",
   '        env:', '          GH_TOKEN: ${{ github.token }}', '        run: node scripts/release-ci.mjs verify-pr', ''].join(eol);
  const push='  push:'+eol+'    branches: [develop, master]'+eol;
  if(source.split(block).length===2&&source.split(push).length===2)
   source=source.replace(block,'').replace(push,'  push:'+eol+"    branches: [develop, master, 'release/**']"+eol);
 }
 assert(bootstrap.includes(path),'explicit complete bootstrap workflow');
 const row=packet.files[path];
 assert.equal(typeof source,'string');assert(!source.includes('\r\r\n'));
 assert.equal(hash(norm(source)),row.current.sha256,'fresh complete Release bootstrap workflow: '+path);
 return row.before.source;
}
export function assertReleaseBootstrapRawInventory(paths,kind='js'){
 assert(['js','lua'].includes(kind));
 try{
  if(kind==='js')return assertCurrentJsInventory(paths,packet.currentInventory.js);
  assertCurrentLuaInventory(paths,packet.currentInventory.lua);
 }catch(error){throw new Error('complete Release bootstrap raw discovery inventory: '+error.message,{cause:error});}
}
export function assertReleaseBootstrapCiCurrent(read=readFileSync){
 read=assertIntegrationSuccessorsCurrent(read);
 for(const [path,row]of Object.entries(packet.files))
  assert.equal(hash(norm(historicalSource(path,read(path,'utf8')))),row.current.sha256,'fresh complete integration source: bootstrap '+path);
 for(const [path,sha]of Object.entries(packet.immutableArchives))
  assert.equal(hash(read(path)),sha,'retained complete immutable bootstrap predecessor: '+path);
 return read;
}

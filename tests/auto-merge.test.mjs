import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,mkdirSync,existsSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {runInNewContext} from 'node:vm';
import {projectRepositoryId} from '../scripts/repository-identity.mjs';
import {armAutoMerge,autoMergeErrors,collectEligibility,pauseAutoMerge,requestIndependentReview,signCloudReview} from '../scripts/arm-auto-merge.mjs';
import {independentReviewGate,independentReviewProofReady} from '../scripts/publish-pr-quality.mjs';
import {currentFastQualityJobs} from '../scripts/pr-quality-evidence.mjs';
import {currentFullQualityJobs} from '../scripts/verify-delivery.mjs';
const sha=c=>c.repeat(40);
import {INDEPENDENT_AI_REVIEW_MARKER as aiMarker,TRUSTED_REVIEW_COORDINATOR_IDS as aiCoordinators,
 parseIndependentAiReview,independentAiReportErrors,validateIndependentAiReview,collectIndependentAiReview,
 parseDependencies as parseAiDependencies} from '../scripts/independent-ai-review.mjs';
const aiRepo='FurinyaWorks/Slay-the-Heavens',aiRoleId=111138384;
const aiBody=report=>aiMarker+'\n'+JSON.stringify(report);
function aiFixture(){
 const repository={id:projectRepositoryId,full_name:aiRepo},user={id:aiRoleId,login:'FurinyaDev'};
 const pr={number:712,user:{id:111138384,login:'FurinyaDev'},state:'open',merged:false,draft:false,mergeable:true,body:'Summary\nDepends-on: none',
  head:{sha:sha('a'),repo:repository},base:{ref:'develop',sha:sha('b'),repo:repository},merge_commit_sha:sha('d')};
 const report={schemaVersion:1,kind:'independent-ai-review',repositoryId:projectRepositoryId,repositoryFullName:aiRepo,
  prNumber:712,reviewedHeadSha:sha('a'),reviewedBaseSha:sha('b'),reviewedTreeSha:sha('e'),conclusion:'pass',unresolved:[],
  reviewerAgent:'/root/reviewer',implementationAgents:['/root/implementer'],
  coordinator:{...user,verifiedActualSessions:true},
  provenance:{kind:'coordinator-verified-agent-session',reviewId:'/root/reviewer/review-712',sessionId:'actual-review-session'}};
 const reviews=[{id:100,commit_id:sha('a'),state:'COMMENTED',submitted_at:'2026-11-17T10:00:00Z',user,
  html_url:'https://github.com/'+aiRepo+'/pull/712#pullrequestreview-100',body:aiBody(report)}];
 return {repository,pr,baseSha:sha('b'),sourceCommit:{sha:sha('d'),tree:{sha:sha('e')},parents:[{sha:sha('b')},{sha:sha('a')}]},
  reviews,permissions:{[aiRoleId]:{permission:'admin',role_name:'admin',user}},dependencies:[],report};
}
function aiCheck(change=()=>{}){const f=aiFixture();change(f);f.reviews[0].body=aiBody(f.report);return validateIndependentAiReview(f);}
function aiApi(f=aiFixture(),alter=(_path,value)=>value){
 const calls=[],prefix='repos/'+aiRepo;let prReads=0,targetReads=0;
 const api=path=>{
  calls.push(path);let value;
  if(path==='repositories/'+projectRepositoryId)value=f.repository;
  else if(path===prefix+'/git/ref/heads/'+f.pr.base.ref){
   targetReads++;value={ref:'refs/heads/'+f.pr.base.ref,object:{type:'commit',sha:f.baseSha}};
  }else if(path===prefix+'/git/ref/heads/develop'&&f.controlBase){
   value={ref:'refs/heads/develop',object:{type:'commit',sha:f.controlBase}};
  }
  else if(path===prefix+'/pulls/712'){prReads++;value=f.pr;}
  else if(path===prefix+'/git/commits/'+f.pr.merge_commit_sha)value=f.sourceCommit;
  else if(path.startsWith(prefix+'/pulls/712/reviews?')){
   const page=Number(new URL('https://api.github.com/'+path).searchParams.get('page'));value=f.reviews.slice((page-1)*100,page*100);
  }else if(path===prefix+'/collaborators/FurinyaDev/permission')value=f.permissions[aiRoleId];
  else if(path===prefix+'/pulls/11')value=f.dependencies[0]?.pr;
  else if(path===prefix+'/compare/'+sha('f')+'...'+f.baseSha)value=f.dependencies[0]?.comparison;
  else throw Error('Unexpected API read: '+path);
  return alter(path,structuredClone(value),{prReads,targetReads,calls});
 };
 return {api,calls};
}
const aiCollect=(f=aiFixture(),alter)=>collectIndependentAiReview({prNumber:712,...aiApi(f,alter)});

test('local AI payload validation binds the actual tuple but cannot substitute for a server-signed Review',()=>{
 const f=aiFixture(),context={...f,coordinator:f.reviews[0].user};
 assert.deepEqual(independentAiReportErrors(f.report,context),[]);
 f.reviews=[];assert.equal(validateIndependentAiReview(f).conclusion,'fail');
 for(const change of [
  x=>{x.report={conclusion:'pass',unresolved:[]};},
  x=>{x.report.schemaVersion=2;},
  x=>{x.sourceCommit.tree.sha=sha('f');},
  x=>{x.sourceCommit.parents.reverse();},
  x=>{x.pr.base.sha=sha('c');},
  x=>{x.coordinator={id:99,login:'forged'};},
  x=>{x.coordinator.login='other';},
  x=>{x.report.coordinator.verifiedActualSessions=false;},
  x=>{x.report.reviewerAgent=x.report.implementationAgents[0];}
 ]){const x=structuredClone({...context,report:f.report});change(x);assert(independentAiReportErrors(x.report,x).length);}
 assert(independentAiReportErrors(null,context).length);
 assert(independentAiReportErrors(f.report).length);
});

test('independent AI gate accepts a trusted same-account COMMENTED report attesting a distinct real cloud AI session',()=>{
 const f=aiFixture(),result=validateIndependentAiReview(f);
 assert.equal(result.conclusion,'pass');assert.deepEqual(result.errors,[]);assert.equal(result.githubReviewId,100);
 assert.equal(result.reviewId,f.report.provenance.reviewId);assert.equal(result.tree,sha('e'));
 assert.equal(Object.hasOwn(result,'nativeApprovalReviewId'),false);
 assert.equal(f.pr.user.id,result.coordinator.id,'same GitHub author is allowed; AI sessions must still be distinct');
 assert.deepEqual(aiCoordinators,[111138384,337201427]);
 assert.equal(aiCheck(x=>{x.permissions[aiRoleId].permission='write';x.permissions[aiRoleId].role_name='maintain';}).conclusion,'pass');
 assert.equal(aiCheck(x=>{delete x.report.coordinator.verifiedActualSessions;x.report.provenance.coordinatorVerified=true;}).conclusion,'pass');
});

test('independent AI gate accepts COMMENTED or APPROVED reports without requiring a human or non-author Review',()=>{
 const f=aiFixture();assert.equal(validateIndependentAiReview(f).conclusion,'pass');
 assert(!f.reviews.some(review=>review.state==='APPROVED'));
 const approved=structuredClone(f);approved.pr.user.id=337201427;approved.reviews[0].state='APPROVED';assert.equal(validateIndependentAiReview(approved).conclusion,'pass');
 for(const patch of [{state:'DISMISSED'},{state:'CHANGES_REQUESTED'},{state:'PENDING'},{commit_id:sha('c')}]){
  const x=structuredClone(f);Object.assign(x.reviews[0],patch);assert.equal(validateIndependentAiReview(x).conclusion,'fail');
 }
});

test('independent AI gate never substitutes a PR body, artifact declaration or arbitrary review text for a signed report',()=>{
 const f=aiFixture();f.pr.body+='\n'+aiBody(f.report);f.artifact={report:f.report};f.reviews=[];
 assert.equal(validateIndependentAiReview(f).conclusion,'fail');
 for(const body of [JSON.stringify(f.report),'quoted report '+aiBody(f.report),'```json\n'+JSON.stringify(f.report)+'\n```'])
  assert.equal(parseIndependentAiReview(body),null);
 for(const body of [aiMarker+'\n{}',aiMarker+'\n'+JSON.stringify({...f.report,schemaVersion:2}),aiBody(f.report)+'\n{}'])
  assert.throws(()=>parseIndependentAiReview(body));
});

test('independent AI gate requires both the fixed coordinator user ID and current repository maintain/admin role',()=>{
 for(const change of [
  x=>{x.reviews[0].user={id:999,login:'FurinyaDev'};},
  x=>{x.permissions[aiRoleId].role_name='write';},
  x=>{x.permissions[aiRoleId].permission='read';},
  x=>{x.permissions[aiRoleId].user={id:999,login:'FurinyaDev'};},
  x=>{x.permissions[aiRoleId].user={id:aiRoleId,login:'impostor'};},
  x=>{x.report.coordinator.id=337201427;},x=>{x.report.coordinator.login='impostor';},
  x=>{delete x.permissions[aiRoleId];},
 ])assert.equal(aiCheck(change).conclusion,'fail');
});

test('independent AI gate binds the current merge combination, not merely a familiar HEAD or head tree',()=>{
 for(const change of [
  x=>{x.repository={...x.repository,id:1};},x=>{x.repository={...x.repository,full_name:'foreign/repo'};},
  x=>{x.pr.head={...x.pr.head,repo:{id:1,full_name:aiRepo}};},x=>{x.pr.base.ref='master';},
  x=>{x.pr.state='closed';},x=>{x.pr.draft=true;},x=>{x.pr.mergeable=null;},
  x=>{x.pr.base.sha=sha('c');},x=>{x.sourceCommit.sha=sha('c');},
  x=>{x.sourceCommit.parents.reverse();},x=>{x.sourceCommit.parents=[{sha:sha('b')}];},
  x=>{x.sourceCommit.parents={};},x=>{x.sourceCommit.parents=[null,null];},
  x=>{x.sourceCommit.tree.sha=sha('c');},x=>{x.sourceCommit.commit={tree:{sha:sha('c')}};},
  x=>{x.reviews[0].commit_id=sha('c');},x=>{x.reviews[0].state='DISMISSED';},
  x=>{x.report.repositoryId=1;},x=>{x.report.repositoryFullName='foreign/repo';},x=>{x.report.prNumber=713;},
  x=>{x.report.reviewedHeadSha=sha('c');},x=>{x.report.reviewedBaseSha=sha('c');},x=>{x.report.reviewedTreeSha=sha('c');},
 ])assert.equal(aiCheck(change).conclusion,'fail');
});

test('independent AI gate requires explicit verified session provenance and a reviewer outside the implementation agents',()=>{
 for(const change of [
  x=>{x.report.reviewerAgent='/root/implementer';},x=>{x.report.implementationAgents=[];},
  x=>{x.report.implementationAgents=['/root/implementer','/root/implementer'];},
  x=>{x.report.reviewerAgent='/root/reviewer ';},x=>{x.report.provenance.sessionId='';},
  x=>{delete x.report.coordinator.verifiedActualSessions;},x=>{x.report.provenance.reviewId='';},
  x=>{x.report.provenance.kind='artifact-self-assertion';},x=>{x.report.unresolved=['unfixed'];},
  x=>{x.report.conclusion='fail';},
 ])assert.equal(aiCheck(change).conclusion,'fail');
});

test('independent AI gate rejects later trusted change requests and later fail/malformed/stale reports without falling back',()=>{
 for(const patch of [
  {state:'CHANGES_REQUESTED',body:'Fix the transaction bug'},
  {state:'COMMENTED',body:aiBody({...aiFixture().report,conclusion:'fail',unresolved:['bug']})},
  {state:'COMMENTED',body:aiMarker+'\nnot JSON'},
  {state:'COMMENTED',body:aiBody({...aiFixture().report,reviewedBaseSha:sha('c')})},
  {state:'DISMISSED'},
 ]){
  const f=aiFixture();f.reviews.push({...f.reviews[0],id:101,submitted_at:'2026-11-17T10:01:00Z',...patch});
  assert.equal(validateIndependentAiReview(f).conclusion,'fail');
 }
 const f=aiFixture();f.reviews.push({...f.reviews[0],id:101,state:'CHANGES_REQUESTED',user:{id:999,login:'untrusted'},body:'No'});
 assert.equal(validateIndependentAiReview(f).conclusion,'pass');
 f.pr.user.id=337201427;
 f.reviews.push({...f.reviews[0],id:99,submitted_at:'2026-11-17T09:59:00Z',state:'CHANGES_REQUESTED',body:'Earlier issue'});
 assert.equal(validateIndependentAiReview(f).conclusion,'fail','COMMENTED metadata does not clear a real native change request');
 f.reviews.push({...f.reviews[0],id:102,submitted_at:'2026-11-17T10:02:00Z',state:'APPROVED',body:'Actually resolved the earlier native request'});
 assert.equal(validateIndependentAiReview(f).conclusion,'pass');
 const commentOnly=aiFixture();commentOnly.reviews.unshift({...commentOnly.reviews[0],id:99,
  submitted_at:'2026-11-17T09:59:00Z',body:aiBody({...commentOnly.report,conclusion:'fail',unresolved:['old AI finding']})});
 assert.equal(validateIndependentAiReview(commentOnly).conclusion,'pass','a new real AI pass can replace an older COMMENTED failure without human approval');
});

function aiDependency(f){
 f.pr.body='Depends-on: #11, #11';
 f.dependencies=[{number:11,comparedBaseSha:f.baseSha,pr:{number:11,merged:true,merge_commit_sha:sha('f'),base:{ref:'develop',repo:f.repository}},
  comparison:{status:'ahead',merge_base_commit:{sha:sha('f')}}}];return f;
}
test('independent AI gate preserves the existing complete Depends-on containment semantics',()=>{
 assert.deepEqual(parseAiDependencies('Depends-on: #11, #12 #11'),[11,12]);
 assert.deepEqual(parseAiDependencies('Depends-on: none'),[]);
 for(const body of ['', 'Depends-on: none\nDepends-on: #11','Depends-on: #0','Depends-on: external/11'])assert.throws(()=>parseAiDependencies(body));
 const f=aiDependency(aiFixture());assert.equal(validateIndependentAiReview(f).conclusion,'pass');
 for(const change of [
  x=>{x.dependencies=[];},x=>{x.dependencies[0].pr.merged=false;},x=>{x.dependencies[0].pr.base.ref='master';},
  x=>{x.dependencies[0].comparison.status='behind';},x=>{x.dependencies[0].comparison.merge_base_commit.sha=sha('c');},
  x=>{x.dependencies[0].comparedBaseSha=sha('c');},x=>{x.pr.body='Depends-on: #712';},
 ]){const x=aiDependency(aiFixture());change(x);assert.equal(validateIndependentAiReview(x).conclusion,'fail');}
});

test('independent AI gate collector reads actual merge parents/tree, all reviews, current roles and HEAD/BASE twice without Admin or writes',()=>{
 const f=aiDependency(aiFixture()),{api,calls}=aiApi(f);
 const result=collectIndependentAiReview({api,prNumber:712,expectedHeadSha:sha('a'),expectedBaseSha:sha('b'),expectedTreeSha:sha('e')});
 assert.equal(result.conclusion,'pass');assert.equal(result.observations.prAfter.merge_commit_sha,sha('d'));
 assert.equal(calls.filter(p=>p.endsWith('/pulls/712')).length,2);
 assert.equal(calls.filter(p=>p.endsWith('/git/ref/heads/develop')).length,2);
 assert(calls.some(p=>p.endsWith('/git/commits/'+sha('d'))));
 assert(calls.some(p=>p.includes('/collaborators/FurinyaDev/permission')));
 assert(!calls.some(p=>/rulesets|statuses|\/actions\/|\/admin/.test(p)));
});

test('independent AI gate collector detects HEAD/BASE/merge/dependency declaration movement during collection',()=>{
 for(const mutate of [x=>{x.head.sha=sha('c');},x=>{x.base.sha=sha('c');},x=>{x.merge_commit_sha=sha('c');},x=>{x.body='Depends-on: #11';}]){
  const result=aiCollect(aiFixture(),(path,value,count)=>{if(path.endsWith('/pulls/712')&&count.prReads===2)mutate(value);return value;});
  assert.equal(result.conclusion,'fail');assert.match(result.errors.join('\n'),/changed during collection/);
 }
 const moved=aiCollect(aiFixture(),(path,value,count)=>{if(path.endsWith('/git/ref/heads/develop')&&count.targetReads===2)value.object.sha=sha('c');return value;});
 assert.equal(moved.conclusion,'fail');
 for(const field of ['expectedHeadSha','expectedBaseSha','expectedTreeSha']){
  const {api}=aiApi();assert.equal(collectIndependentAiReview({api,prNumber:712,[field]:sha('c')}).conclusion,'fail');
 }
});

test('independent AI gate collector paginates to completion and observes a rejection beyond the first hundred reviews',()=>{
 const f=aiFixture(),valid=f.reviews[0];
 f.reviews=Array.from({length:99},(_,i)=>({...valid,id:i+1,user:{id:999,login:'untrusted'},body:'ordinary review'}));
 f.reviews.push(valid,{...valid,id:101,state:'CHANGES_REQUESTED',submitted_at:'2026-11-17T10:01:00Z',body:'later rejection'});
 const {api,calls}=aiApi(f),result=collectIndependentAiReview({api,prNumber:712});
 assert.equal(result.conclusion,'fail');assert(calls.some(p=>p.endsWith('page=2')));assert.match(result.errors.join('\n'),/trusted reviewer still requests changes/);
 f.reviews.pop();assert.equal(aiCollect(f).conclusion,'pass');
 const duplicate=aiCollect(f,(path,value)=>path.endsWith('page=2')?[valid]:value);
 assert.equal(duplicate.conclusion,'fail');assert.match(duplicate.errors.join('\n'),/duplicate/i);
});

test('independent AI gate collector fails closed on malformed pages, missing permission evidence, API failure or async adapters',()=>{
 for(const modify of [
  (path,value)=>path.includes('/reviews?')?{reviews:value}:value,
  (path,value)=>path.endsWith('/permission')?{}:value,
  (path,value)=>{if(path.endsWith('/permission'))throw Error('permission unavailable');return value;},
 ])assert.equal(aiCollect(aiFixture(),modify).conclusion,'fail');
 assert.equal(collectIndependentAiReview({api:()=>Promise.resolve({}),prNumber:712}).conclusion,'fail');
 const f=aiFixture();f.reviews.push({...f.reviews[0]});assert.equal(validateIndependentAiReview(f).conclusion,'fail');
 f.reviews=[{...f.reviews[0],submitted_at:'invalid timestamp'}];assert.equal(validateIndependentAiReview(f).conclusion,'fail');
});

test('version reviews bind the complete target ref as well as HEAD, BASE and merge tree',()=>{
 for(const baseRef of ['release/v2.3.0','hotfix/v2.3.1']){
  const f=aiDependency(aiFixture());
  f.pr.base.ref=baseRef;f.dependencies[0].pr.base.ref=baseRef;
  assert.equal(aiCollect(f).conclusion,'fail','a historical develop report cannot authorize a version branch');
  f.report.reviewedBaseRef=baseRef;f.reviews[0].body=aiBody(f.report);
  assert.equal(aiCollect(f).conclusion,'pass');
  const {api,calls}=aiApi(f),result=collectIndependentAiReview({api,prNumber:712,expectedBaseRef:'release/alternate'});
  assert.equal(result.conclusion,'fail');
  f.pr.base.ref=baseRef+'/alternate';f.dependencies[0].pr.base.ref=f.pr.base.ref;
  assert.equal(aiCollect(f).conclusion,'fail','retargeting to an identical commit requires a report for the new branch');
  assert(!calls.some(path=>path.includes('/git/ref/heads/')));
 }
});

function nativeFixture(){
 const f=aiFixture();f.repository.allow_auto_merge=true;f.repository.allow_squash_merge=true;f.repository.default_branch='develop';
 f.pr.node_id='PR_712';f.pr.head.ref='feat/native';f.pr.labels=[];f.pr.user=f.reviews[0].user;f.reviews[0].state='COMMENTED';
 f.ruleset={id:25870651,target:'branch',enforcement:'active',conditions:{ref_name:{include:['refs/heads/develop'],exclude:[]}},rules:[
  {type:'pull_request',parameters:{required_approving_review_count:0,dismiss_stale_reviews_on_push:false,require_code_owner_review:false,allowed_merge_methods:['squash'],required_review_thread_resolution:true}},
  {type:'required_linear_history'},
  {type:'required_status_checks',parameters:{strict_required_status_checks_policy:true,required_status_checks:['check','presentation','engineering-posix','inventory','independent-review','pr-quality'].map(context=>({context,integration_id:context==='independent-review'?null:15368}))}}]};
 f.run={id:7,run_attempt:1,head_sha:sha('a'),path:'.github/workflows/quality.yml',event:'pull_request',status:'completed',conclusion:'success',repository:{full_name:aiRepo},pull_requests:[{number:712}]};
 f.jobs=currentFullQualityJobs.map((name,i)=>({id:100+i,name,run_id:7,run_attempt:1,head_sha:sha('a'),status:'completed',conclusion:name==='fast'?'skipped':'success'}));
 f.checkout={schemaVersion:1,event:'pull_request',runId:7,attempt:1,head:sha('a'),base:sha('b'),tested:sha('d'),prNumber:712,parents:[sha('b'),sha('a')]};
 f.artifact={id:42,name:'quality-7-1-check',expired:false,workflow_run:{id:7,head_sha:sha('a')}};
 f.gateRun={head_branch:'develop',actor:{id:aiRoleId},triggering_actor:{id:aiRoleId},id:9,run_attempt:1,event:'workflow_dispatch',head_sha:sha('b'),status:'in_progress',path:'.github/workflows/licenses.yml',repository:f.repository};
 f.proofArtifact={id:99,name:'independent-review-712-'+sha('a').slice(0,12)+'-9-1',expired:false,workflow_run:{id:9,head_sha:sha('b')},digest:'sha256:'+ 'f'.repeat(64)};
 f.nativeSettings={databaseId:projectRepositoryId,nameWithOwner:aiRepo,autoMergeAllowed:true,squashMergeAllowed:true};
 const api=aiApi(f).api,calls=[];
 const query=(...args)=>{
  calls.push(args);const path=args.find(a=>typeof a==='string'&&((/^(repos|repositories)\//).test(a)||a==='user'));
  let value;
  if(args.includes('POST')){
   if(path?.endsWith('/dispatches')){f.dispatched=JSON.parse(readFileSync(args[args.indexOf('--input')+1],'utf8'));return '';}
   value={state:'success',context:args.find(arg=>arg.startsWith('context='))?.slice(8),creator:{id:41898282}};
  }else if(args[1]==='graphql'){
   if(args.some(a=>a.includes('enablePullRequestAutoMerge')))value={data:{enablePullRequestAutoMerge:{pullRequest:{number:712}}}};
   else if(args.some(a=>a.includes('autoMergeAllowed'))){
    assert(args.includes('owner=FurinyaWorks')&&args.includes('name=Slay-the-Heavens'));
    value={data:{repository:f.nativeSettings}};
   }
   else value={data:{node:{id:'PR_712',number:712,state:'OPEN',baseRefName:'develop',headRefOid:sha('a'),repository:{databaseId:projectRepositoryId,nameWithOwner:aiRepo},isInMergeQueue:false,mergeQueueEntry:null,isMergeQueueEnabled:true,autoMergeRequest:{mergeMethod:'SQUASH'},mergeQueue:{id:'QUEUE',configuration:{mergeMethod:'SQUASH',mergingStrategy:'ALLGREEN'}}}}};
  }else if(path==='user')value=f.reviews[0]?.user??{id:aiRoleId,login:'FurinyaDev'};
  else if(path?.endsWith('/rulesets/25870651'))value=f.ruleset;
  else if(path?.includes('/actions/workflows/quality.yml/runs?'))value=[{workflow_runs:[f.run]}];
  else if(path?.includes('/actions/runs/7/jobs?'))value=[{jobs:f.jobs}];
  else if(path?.endsWith('/commits/'+sha('d')))value={...f.sourceCommit,commit:{tree:f.sourceCommit.tree}};
  else if(path?.includes('/contents/.github/CODEOWNERS?'))value={type:'file',sha:sha('c'),content:Buffer.from('* @FurinyaDev @v5g95m7t8m-max\n').toString('base64')};
  else if(path?.endsWith('/git/trees/'+sha('b'))||path?.endsWith('/git/trees/'+sha('d')))value={truncated:false,tree:[{path:'.github',mode:'040000',type:'tree',sha:sha('e')}]};
  else if(path?.endsWith('/git/trees/'+sha('e')))value={truncated:false,tree:[{path:'CODEOWNERS',mode:'100644',type:'blob',sha:sha('c')}]};
  else if(path?.endsWith('/git/commits/'+f.baseSha))value={sha:f.baseSha,tree:{sha:sha('6')}};
  else if(path?.endsWith('/git/trees/'+sha('6')))value={sha:sha('6'),truncated:false,tree:[{path:'scripts',mode:'040000',type:'tree',sha:sha('9')}]};
  else if(path?.endsWith('/git/trees/'+sha('9')))value={sha:sha('9'),truncated:false,tree:[{path:'arm-auto-merge.mjs',mode:'100644',type:'blob',sha:sha('7')}]};
  else if(path?.endsWith('/actions/artifacts/99'))value=f.proofArtifact;
  else if(path?.endsWith('/actions/runs/9'))value=f.gateRun;
  else return JSON.stringify(api(path));
  return JSON.stringify(value);
 };
 return Object.assign(f,{query,calls,loadCheckout:()=>({checkout:f.checkout,checkoutArtifact:f.artifact})});
}
test('native merge dry-run requires actual Review and retained policy without Admin or status writes',()=>{
 const f=nativeFixture();assert.equal(armAutoMerge(aiRepo,712,100,f.query,{dryRun:true}).state,'eligible');
 assert(f.calls.every(args=>!args.includes('POST')&&args[1]!=='graphql'));
 assert.throws(()=>armAutoMerge(aiRepo,712,{reviewId:'local-pass'},f.query),/server-side Review/);
 for(const mutate of [f=>f.ruleset.rules[2].parameters.strict_required_status_checks_policy=false,f=>f.ruleset.rules[0].parameters.allowed_merge_methods=['merge'],f=>f.ruleset.rules[2].parameters.required_status_checks.pop(),f=>f.ruleset.bypass_actors=[{actor_id:1}]]){
  const bad=nativeFixture();mutate(bad);assert.throws(()=>armAutoMerge(aiRepo,712,100,bad.query));assert(!bad.calls.some(a=>a.includes('POST')));
 }
});
test('native merge accepts only the current administrator pull-request bypass',()=>{
 const admin={actor_id:5,actor_type:'RepositoryRole',bypass_mode:'pull_request'};
 const f=nativeFixture();f.ruleset.bypass_actors=[admin];
 assert.equal(armAutoMerge(aiRepo,712,100,f.query,{dryRun:true}).state,'eligible');
 for(const actors of [[{...admin,bypass_mode:'always'}],[{...admin,actor_id:4}],
  [{...admin,actor_type:'OrganizationAdmin'}],[admin,admin],null]){
  const denied=nativeFixture();denied.ruleset.bypass_actors=actors;
  assert.throws(()=>armAutoMerge(aiRepo,712,100,denied.query,{dryRun:true}),/bypass/);
  assert(!denied.calls.some(args=>args.includes('POST')));
 }
});
test('native enable dispatches the existing gate and records an intent rather than manufacturing preflight',()=>{
 const f=nativeFixture(),r=armAutoMerge(aiRepo,712,100,f.query);
 assert.equal(r.state,'auto-merge-requested');assert.equal(r.proof.schemaVersion,9);assert.equal(r.proof.nativeAuto.confirmed,true);assert.equal(r.proof.gateRef,'refs/heads/develop');
 assert.equal(f.dispatched.inputs.ai_review_mode,'publish');assert(!('fullPreflight' in r.proof));
 assert(!f.calls.some(a=>a.some(v=>typeof v==='string'&&v.includes('/statuses/'))));
 const shadow=nativeFixture();shadow.ruleset.rules[0].parameters.required_approving_review_count=0;assert.equal(armAutoMerge(aiRepo,712,100,shadow.query,{shadow:true}).state,'shadow-requested');assert(!shadow.calls.some(a=>a[1]==='graphql'));
 const broken=nativeFixture();broken.run.conclusion='failure';assert.throws(()=>armAutoMerge(aiRepo,712,100,broken.query),/formal Quality/);assert(!broken.calls.some(a=>a.includes('POST')));
});
function gateExecute(f,{mode='publish',release=false,mutateEnv=()=>{},saved,proofFile,readProof=true,eventBody={}}={}){
 const dir=mkdtempSync(join(tmpdir(),'native-gate-test-')),event=join(dir,'event.json');writeFileSync(event,JSON.stringify(eventBody));
 const file=proofFile??join(dir,'proof.json');if(saved)writeFileSync(file,JSON.stringify(saved));
 const env={GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_EVENT_PATH:event,GITHUB_REPOSITORY:aiRepo,GITHUB_REPOSITORY_ID:String(projectRepositoryId),GITHUB_SHA:sha('b'),GITHUB_REF:'refs/heads/develop',GITHUB_ACTOR_ID:String(aiRoleId),GITHUB_RUN_ID:'9',GITHUB_RUN_ATTEMPT:'1',AI_REVIEW_PR:'712',AI_REVIEW_HEAD:sha('a'),AI_REVIEW_MODE:mode,AI_REVIEW_ARTIFACT_ID:'99'};mutateEnv(env);
 try{const result=independentReviewGate(env,f.query,{release,loadCheckout:f.loadCheckout,proofFile:file});return {result,proof:readProof?JSON.parse(readFileSync(file,'utf8')):undefined};}finally{rmSync(dir,{recursive:true,force:true});}
}
test('proof handoff reflects real publish, shadow and superseded verifier outcomes',()=>{
 for(const mode of ['publish','shadow'])assert.equal(independentReviewProofReady(gateExecute(nativeFixture(),{mode}).result),true);
 const closed=nativeFixture();closed.pr.state='closed';
 const result=gateExecute(closed,{readProof:false}).result;
 assert.deepEqual(result,{state:'superseded'});assert.equal(independentReviewProofReady(result),false);
 assert(!closed.calls.some(a=>a.includes('POST')));
});
test('a requested review cannot release status with missing proof or a failed proof write',()=>{
 const missing=nativeFixture();assert.throws(()=>gateExecute(missing,{release:true}),/ENOENT/);
 assert(!missing.calls.some(a=>a.includes('POST')));
 const dir=mkdtempSync(join(tmpdir(),'blocked-proof-'));
 try{
  const file=join(dir,'not-a-directory');writeFileSync(file,'blocked');
  const failed=nativeFixture();assert.throws(()=>gateExecute(failed,{proofFile:join(file,'proof.json')}),/EEXIST|ENOTDIR/);
  assert(!failed.calls.some(a=>a.includes('POST')));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('CI native review gate uploads genuine preflight before releasing a truthful Required status',()=>{
 const f=nativeFixture(),prepared=gateExecute(f);assert.equal(prepared.result.state,'pr_passed');assert.equal(prepared.proof.preflight.schemaVersion,3);
 assert(!f.calls.some(a=>a.includes('POST')));
 const released=gateExecute(f,{release:true,saved:prepared.proof});assert.equal(released.result.state,'published');assert.equal(released.result.artifactId,99);
 assert(f.calls.some(a=>a.includes('POST')&&a.includes('context=independent-review')));
});
function versionFixture(baseRef='release/v2.3.0'){
 const f=nativeFixture();
 f.pr.base.ref=baseRef;f.report.reviewedBaseRef=baseRef;f.reviews[0].body=aiBody(f.report);
 f.run.pull_requests[0].base={ref:baseRef};
 f.controlBase=sha('6');
 f.gateRun.head_sha=f.controlBase;f.proofArtifact.workflow_run.head_sha=f.controlBase;
 f.ruleset.rules=f.ruleset.rules.filter(rule=>rule.type!=='merge_queue');
 return f;
}
test('independent review dispatches the protected control workflow without native queue or merge mutation',()=>{
 const f=versionFixture('hotfix/v2.3.1');
 assert.throws(()=>armAutoMerge(aiRepo,712,100,f.query,{dryRun:true}),/target develop/);
 f.calls.length=0;
 const result=requestIndependentReview(aiRepo,712,100,f.query,{shadow:true});
 assert.equal(result.baseRef,'hotfix/v2.3.1');assert.equal(result.gateRef,'refs/heads/develop');
 assert.equal(f.dispatched.ref,'develop');assert.equal(f.dispatched.inputs.ai_review_mode,'shadow');
 assert(f.calls.every(args=>args[1]!=='graphql'&&(!args.includes('POST')||args.some(arg=>arg.endsWith('/dispatches')))));
 const other=versionFixture(),query=other.query;
 assert.throws(()=>requestIndependentReview(aiRepo,712,100,(...args)=>args.at(-1)==='user'?JSON.stringify({id:2}):query(...args)),/signing coordinator/);
 assert(!other.calls.some(args=>args.includes('POST')));
});
test('version review status is channel-specific and only addresses the exact tested merge',()=>{
 for(const baseRef of ['release/v2.3.0','hotfix/v2.3.1']){
  const f=versionFixture(baseRef),mutateEnv=e=>{e.GITHUB_SHA=f.controlBase;};
  const {proof}=gateExecute(f,{mutateEnv});
  assert.equal(proof.preflight.baseRef,baseRef);assert.equal(proof.sourceObservations.controlRef.object.sha,f.controlBase);
  assert.equal(gateExecute(f,{mutateEnv,release:true,saved:proof}).result.state,'published');
  const writes=f.calls.filter(args=>args.includes('POST'));
  assert.equal(writes.length,1);assert(writes[0].includes('repos/'+aiRepo+'/statuses/'+sha('d')));
  assert(writes[0].includes('context=independent-review-'+baseRef.split('/')[0]));
  const untrusted=versionFixture(baseRef);
  assert.throws(()=>gateExecute(untrusted,{mutateEnv:e=>{e.GITHUB_REF='refs/heads/'+baseRef;}}),/protected develop source/);
  untrusted.gateRun.triggering_actor={id:5};
  assert.throws(()=>gateExecute(untrusted,{mutateEnv}),/signing coordinator/);
  assert(!untrusted.calls.some(args=>args.includes('POST')));
  const retargeted=versionFixture(baseRef);
  retargeted.run.pull_requests[0].base.ref=baseRef+'/alternate';
  assert.throws(()=>gateExecute(retargeted,{mutateEnv}),/Full run does not match the version target branch/);
  const callback=gateExecute(versionFixture(baseRef),{mutateEnv:e=>{e.GITHUB_EVENT_NAME='workflow_run';},readProof:false,
   eventBody:{workflow_run:{event:'pull_request',path:'.github/workflows/quality.yml',repository:{id:projectRepositoryId}}}});
  assert.equal(callback.result.state,'superseded');
 }
});
test('version review applies existing dual-platform Fast evidence to the actual target',()=>{
 const f=versionFixture('hotfix/v2.3.1');
 f.jobs=currentFastQualityJobs.map((name,i)=>({...f.jobs[i],name,
  conclusion:name.startsWith('needs.impact.outputs.mode')?'skipped':'success'}));
 f.artifact.name='quality-7-1-fast';
 const plan={mode:'fast',sha:f.checkout.tested,head:f.checkout.head,base:f.checkout.base,
  runId:7,attempt:1,reason:'affected UI',changed:['src/lua/abyss_ui.lua'],
  js:['tests/auto-merge.test.mjs'],lua:[]};
 f.loadCheckout=()=>({checkout:f.checkout,checkoutArtifact:f.artifact,plan});
 const mutateEnv=env=>{env.GITHUB_SHA=f.controlBase;};
 assert.equal(gateExecute(f,{mutateEnv}).proof.preflight.schemaVersion,7);
 f.jobs=f.jobs.filter(job=>job.name!=='fast (windows-2025)');
 assert.throws(()=>gateExecute(f,{mutateEnv}),/Exact formal test evidence failed/);
 assert(!f.calls.some(args=>args.includes('POST')));
});
test('hosted review gate verifies redacted repository settings before preparing and releasing proof',()=>{
 const f=nativeFixture();
 delete f.repository.allow_auto_merge;delete f.repository.allow_squash_merge;
 f.ruleset.bypass_actors=[{actor_id:5,actor_type:'RepositoryRole',bypass_mode:'pull_request'}];
 const prepared=gateExecute(f);
 assert.equal(prepared.result.state,'pr_passed');
 assert.equal(f.calls.filter(args=>args.some(arg=>arg.includes('autoMergeAllowed'))).length,2);
 const released=gateExecute(f,{release:true,saved:prepared.proof});
 assert.equal(released.result.state,'published');
 assert.equal(f.calls.filter(args=>args.some(arg=>arg.includes('autoMergeAllowed'))).length,4);
});
test('hosted review gate denies false or malformed settings and foreign or changed GraphQL answers',()=>{
 for(const field of ['allow_auto_merge','allow_squash_merge'])for(const invalid of [false,null,'true']){
  const f=nativeFixture();
  delete f.repository.allow_auto_merge;delete f.repository.allow_squash_merge;
  f.repository[field]=invalid;
  assert.throws(()=>gateExecute(f),/auto-merge and squash/);
  assert(!f.calls.some(args=>args[1]==='graphql'||args.includes('POST')));
 }
 for(const change of [settings=>{settings.autoMergeAllowed=false;},settings=>{delete settings.squashMergeAllowed;},
  settings=>{settings.databaseId=1;},settings=>{settings.nameWithOwner='other/repo';}]){
  const f=nativeFixture();
  delete f.repository.allow_auto_merge;delete f.repository.allow_squash_merge;
  change(f.nativeSettings);
  assert.throws(()=>gateExecute(f),/merge settings|auto-merge and squash/);
  assert(!f.calls.some(args=>args.includes('POST')));
 }
 const f=nativeFixture(),original=f.query;let reads=0;
 delete f.repository.allow_auto_merge;delete f.repository.allow_squash_merge;
 f.query=(...args)=>{
  if(args.some(arg=>arg.includes('autoMergeAllowed'))&&++reads===2)f.nativeSettings.squashMergeAllowed=false;
  return original(...args);
 };
 assert.throws(()=>gateExecute(f),/native admission changed/);
 assert(!f.calls.some(args=>args.includes('POST')));
});
test('shadow cannot publish and stale signed review, policy, CI, artifact or untrusted source fails closed',()=>{
 const shadow=nativeFixture(),s=gateExecute(shadow,{mode:'shadow'});assert.equal(s.result.state,'shadow_verified');
 gateExecute(shadow,{mode:'shadow',release:true,saved:s.proof});assert(!shadow.calls.some(a=>a.includes('POST')));
 for(const mutate of [f=>f.ruleset.rules[0].parameters.required_review_thread_resolution=false,f=>f.reviews[0].state='DISMISSED',f=>f.run.conclusion='failure',f=>f.jobs[0].conclusion='failure']){
  const f=nativeFixture();mutate(f);assert.throws(()=>gateExecute(f));assert(!f.calls.some(a=>a.includes('POST')));
 }
 const f=nativeFixture(),p=gateExecute(f).proof;f.proofArtifact.expired=true;assert.throws(()=>gateExecute(f,{release:true,saved:p}),/artifact/);assert(!f.calls.some(a=>a.includes('POST')));
 assert.throws(()=>gateExecute(nativeFixture(),{mutateEnv:e=>e.GITHUB_REF='refs/heads/untrusted'}),/actual develop BASE|foreign repository|trusted default|actual execution/);
});
test('gate-only workflow keeps Required inventory distinct and uses a separate concurrency group',()=>{
 const text=readFileSync(new URL('../.github/workflows/licenses.yml',import.meta.url),'utf8');
 assert.match(text,/license-audit-not-requested/);assert.match(text,/format\('ai-review-/);assert.match(text,/statuses: write/);
 assert(text.indexOf('--independent-review')<text.indexOf('id: proof'));assert(text.indexOf('id: proof')<text.indexOf('--release-independent-review'));
});

test('only the trusted develop controller or authenticated develop bootstrap can run the write-capable review job',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/licenses.yml',import.meta.url),'utf8').replaceAll('\r\n','\n');
 const job=workflow.split('  independent-ai-review:\n')[1];
 const condition=job.match(/^    if: >-\n([\s\S]*?)^    permissions:/m)[1];
 const group=workflow.match(/^  group: >-\n([\s\S]*?)^  cancel-in-progress:/m)[1];
 const evaluate=(expression,github,inputs)=>runInNewContext(expression.trim().slice(3,-2).trim(),{
  github,inputs,startsWith:(value,prefix)=>value.startsWith(prefix),format:(template,value)=>template.replace('{0}',value),
 });
 const main={repository_id:String(projectRepositoryId),ref:'refs/heads/develop',event_name:'workflow_dispatch',
  sha:sha('a'),actor_id:String(aiRoleId),actor:'FurinyaDev',triggering_actor:'FurinyaDev',run_id:41,event:{}};
 const inputs={ai_review_pr:'712',ai_review_head:main.sha,ai_review_bootstrap:false};
 const bootstrap={...inputs,ai_review_bootstrap:true};
 assert(evaluate(condition,main,inputs));
 assert.equal(evaluate(group,main,inputs),'ai-review-712');
 for(const ref of ['refs/heads/release/v2.3.0','refs/heads/hotfix/v2.3.1','refs/heads/master','refs/tags/rc','refs/heads/feature/installer']){
  const candidate={...main,ref};
  assert(!evaluate(condition,candidate,inputs),ref);
  assert.notEqual(evaluate(group,candidate,inputs),'ai-review-712');
  assert.equal(evaluate(condition,candidate,bootstrap),ref==='refs/heads/feature/installer');
 }
 const installer={...main,ref:'refs/heads/feature/installer'};
 for(const mutation of [{actor_id:'999'},{triggering_actor:'Other'},{sha:sha('b')},{repository_id:'999'}])
  assert(!evaluate(condition,{...installer,...mutation},bootstrap));
 assert(!evaluate(condition,main,bootstrap));
 for(const base of ['develop','release/v2.3.0','hotfix/v2.3.1','']){
  const github={...main,event_name:'workflow_run',run_id:42,event:{workflow_run:{
   event:'pull_request',conclusion:'success',pull_requests:[{number:712,base:{ref:base}}],
  }}};
  assert.equal(evaluate(condition,github,{ai_review_pr:''}),base==='develop');
  assert.equal(evaluate(group,github,{ai_review_pr:''}),base==='develop'?'ai-review-712':'ai-review-ignored-42');
 }
 assert(job.indexOf('Verify the native develop installation PR before checkout')<job.indexOf('uses: actions/checkout'));
 assert.match(job,/\.base\.ref == "develop" and \.base\.repo\.id == \$repo/);
 assert.match(job,/\.head\.ref == \$branch and \.head\.sha == \$head and \.head\.repo\.id == \$repo/);
 assert.match(job,/ref: \$\{\{ github\.sha \}\}/);
});

test('rerun proof names bind the immutable gate run and attempt without overwriting earlier evidence',()=>{
 const f=nativeFixture(),p=gateExecute(f).proof;
 f.proofArtifact.name=f.proofArtifact.name.replace('-9-1','-9-2');
 assert.throws(()=>gateExecute(f,{release:true,saved:p}),/artifact/);assert(!f.calls.some(a=>a.includes('POST')));
});
test('native mutation reply loss is recovered only by exact server-side auto/queue readback',()=>{
 const f=nativeFixture(),normal=f.query,records=[];
 f.query=(...args)=>{if(args[1]==='graphql'&&args.some(a=>a.includes('enablePullRequestAutoMerge')))throw Error('EOF after server commit');return normal(...args);};
 const result=armAutoMerge(aiRepo,712,100,f.query,{persist:r=>records.push(structuredClone(r))});
 assert.equal(result.proof.nativeAuto.confirmed,true);assert.equal(records[0].proof.nativeAuto.confirmed,false);assert.equal(records.at(-1).state,'auto-merge-requested');
 assert(!f.calls.some(a=>a.some(v=>typeof v==='string'&&v.includes('/statuses/'))));
});
test('activation readback failure or changed combination cancels native intent and preserves uncertainty',()=>{
 for(const scenario of ['readback-fails','head-changes','base-changes','cleanup-unreadable']){
  const f=nativeFixture(),normal=f.query,records=[];let enabled=false,failedOnce=false,disabled=false;
  f.query=(...args)=>{
   if(args[0]==='pr'){assert(args.includes('--disable-auto'));disabled=true;return '';}
   if(args[1]==='graphql'){
    if(args.some(a=>a.includes('enablePullRequestAutoMerge'))){enabled=true;if(scenario==='head-changes')f.pr.head.sha=sha('f');if(scenario==='base-changes')f.pr.base.sha=sha('f');}
    const parsed=JSON.parse(normal(...args));if(parsed.data?.node){parsed.data.node.headRefOid=f.pr.head.sha;if(disabled)parsed.data.node.autoMergeRequest=null;}return JSON.stringify(parsed);
   }
   if(enabled&&args.at(-1)==='repos/'+aiRepo+'/pulls/712'){
    if(scenario==='cleanup-unreadable'||scenario==='readback-fails'&&!failedOnce){failedOnce=true;throw Error('readback unavailable');}
    return JSON.stringify({...f.pr,auto_merge:disabled?null:{merge_method:'squash'}});
   }
   return normal(...args);
  };
  assert.throws(()=>armAutoMerge(aiRepo,712,100,f.query,{persist:r=>records.push(structuredClone(r))}),scenario==='cleanup-unreadable'?/cancellation uncertain/:/changed|unavailable/);
  assert.equal(records[0].state,'prepared');assert.equal(records.at(-1).state,'activation-failed');assert.equal(records.at(-1).proof.nativeAuto.confirmed,false);
  assert.equal(disabled,scenario!=='cleanup-unreadable');assert.equal(records.at(-1).cleanup.length,scenario==='cleanup-unreadable'?1:0);
 }
});

test('a hold added during artifact collection prevents the CI gate from releasing success',()=>{
 const f=nativeFixture(),load=f.loadCheckout;f.loadCheckout=()=>{const result=load();f.pr.labels=[{name:'hold'}];return result;};
 assert.throws(()=>gateExecute(f),/admission changed/);assert(!f.calls.some(a=>a.includes('POST')));
});

test('only each trusted actors latest active decisive review can request changes',()=>{
 const f=aiFixture(),other={id:337201427,login:'v5g95m7t8m-max'};
 f.permissions[other.id]={permission:'write',role_name:'maintain',user:other};
 f.reviews.push({...f.reviews[0],id:101,user:other,state:'CHANGES_REQUESTED',body:'Fix issue',submitted_at:'2026-11-17T10:01:00Z'});
 assert.equal(validateIndependentAiReview(f).conclusion,'fail');
 f.reviews.push({...f.reviews[1],id:102,state:'COMMENTED',body:'Discussion',submitted_at:'2026-11-17T10:02:00Z'});
 assert.equal(validateIndependentAiReview(f).conclusion,'fail');
 f.reviews.push({...f.reviews[1],id:103,state:'APPROVED',body:'Verified fix',submitted_at:'2026-11-17T10:03:00Z'});
 assert.equal(validateIndependentAiReview(f).conclusion,'pass');
 f.reviews.push({...f.reviews[1],id:104,state:'CHANGES_REQUESTED',submitted_at:'2026-11-17T10:04:00Z'});
 assert.equal(validateIndependentAiReview(f).conclusion,'fail');
});

test('the existing zero-approval ruleset accepts an actual same-account signed independent cloud review',()=>{
 const f=nativeFixture();assert.equal(f.pr.user.id,f.reviews[0].user.id);assert.equal(f.reviews[0].state,'COMMENTED');
 const prepared=gateExecute(f);assert.equal(prepared.result.state,'pr_passed');
 assert(!f.calls.some(a=>a.some(v=>typeof v==='string'&&(/CODEOWNERS|collaborators\?/).test(v))),'no new owner/reviewer infrastructure');
});
function bootstrapFixture(){
 const f=nativeFixture(),base='c2409ad750c15124b7b843c6bbfa5b222537cb75';
 f.gateRun.head_branch='feat/native';f.gateRun.head_sha=sha('a');
 f.baseSha=base;f.pr.base.sha=base;f.report.reviewedBaseSha=base;f.report.installBaseSha=base;f.sourceCommit.parents[0].sha=base;f.checkout.base=base;f.checkout.parents[0]=base;f.reviews[0].body=aiBody(f.report);
 return f;
}
const bootstrapEnv=e=>{e.AI_REVIEW_BOOTSTRAP='true';e.GITHUB_REF='refs/heads/feat/native';e.GITHUB_SHA=sha('a');};
test('gate installation requires an explicitly reviewed uninstalled BASE and actual signing dispatch actor',()=>{
 assert.equal(gateExecute(bootstrapFixture(),{mutateEnv:bootstrapEnv}).result.state,'pr_passed');
 for(const change of [
  f=>f.gateRun.actor.id=999,f=>f.gateRun.triggering_actor.id=999,
  f=>f.gateRun.actor.id=337201427,
 ]){const f=bootstrapFixture();change(f);assert.throws(()=>gateExecute(f,{mutateEnv:bootstrapEnv}),/coordinator dispatcher/);assert(!f.calls.some(a=>a.includes('POST')));}
 assert.throws(()=>gateExecute(nativeFixture(),{mutateEnv:bootstrapEnv}),/explicitly reviewed install BASE/);
 assert.throws(()=>gateExecute(bootstrapFixture(),{mutateEnv:e=>{bootstrapEnv(e);e.GITHUB_SHA=sha('f');}}),/actual execution/);
 assert.throws(()=>gateExecute(bootstrapFixture(),{mutateEnv:e=>{bootstrapEnv(e);e.GITHUB_ACTOR_ID='999';}}),/execution actor/);
});
test('ordinary proof publication executes current actual BASE code and never PR or stale default code',()=>{
 for(const envChange of [e=>e.GITHUB_SHA=sha('a'),e=>{e.GITHUB_REF='refs/heads/feat/native';e.GITHUB_SHA=sha('a');}]){
  const f=nativeFixture();assert.throws(()=>gateExecute(f,{mutateEnv:envChange}),/actual develop BASE|foreign repository|trusted default|actual execution/);assert(!f.calls.some(a=>a.includes('POST')));
 }
});

test('complete cloud reports are automatically signed as COMMENTED without another account or approval',()=>{
 const f=nativeFixture(),normal=f.query,report=structuredClone(f.report);report.provenance.reviewId+='-fresh';let posts=0;
 f.query=(...args)=>{
  const path=args.find(a=>typeof a==='string'&&a.startsWith('repos/'));
  if(args.includes('POST')&&path==='repos/'+aiRepo+'/pulls/712/reviews'){
   posts++;const input=JSON.parse(readFileSync(args[args.indexOf('--input')+1],'utf8'));
   assert.equal(input.event,'COMMENT');assert.equal(input.commit_id,f.pr.head.sha);
   const row={id:101,state:'COMMENTED',commit_id:input.commit_id,body:input.body,user:f.reviews[0].user,submitted_at:'2026-11-17T10:10:00Z'};f.reviews.push(row);return JSON.stringify(row);
  }return normal(...args);
 };
 const signed=signCloudReview(aiRepo,712,report,f.query);assert.equal(signed.githubReviewId,101);assert.equal(signed.reused,false);assert.equal(posts,1);
 assert.equal(armAutoMerge(aiRepo,712,signed,f.query,{dryRun:true}).state,'eligible');
 assert.equal(signCloudReview(aiRepo,712,report,f.query).reused,true);assert.equal(posts,1,'repeat command cannot repost the same opinion');
});
test('unsigned or mutated payloads cannot become eligible through dry-run or self-declared JSON',()=>{
 for(const change of [r=>delete r.provenance,r=>r.reviewedBaseSha=sha('f'),r=>r.coordinator.id=999,r=>r.reviewerAgent=r.implementationAgents[0]]){
  const f=nativeFixture(),report=structuredClone(f.report);change(report);assert.throws(()=>signCloudReview(aiRepo,712,report,f.query));assert(!f.calls.some(a=>a.includes('POST')));
 }
 const f=nativeFixture(),fresh=structuredClone(f.report);fresh.provenance.reviewId+='-fresh';assert.throws(()=>signCloudReview(aiRepo,712,fresh,f.query,{dryRun:true}),/not yet signed/);assert(!f.calls.some(a=>a.includes('POST')));
 const sameId=structuredClone(f.report);sameId.provenance.sessionId='different-session-with-old-review-id';assert.throws(()=>signCloudReview(aiRepo,712,sameId,f.query),/identity already/);assert(!f.calls.some(a=>a.includes('POST')));
});
test('reusing an old signed pass cannot repost it over a newer actual fail or dismissal',()=>{
 const f=nativeFixture();f.reviews.push({...f.reviews[0],id:101,submitted_at:'2026-11-17T10:10:00Z',body:aiBody({...f.report,conclusion:'fail',unresolved:['bug'],provenance:{...f.report.provenance,reviewId:'actual-later-review'}})});
 const signed=signCloudReview(aiRepo,712,f.report,f.query);assert.equal(signed.githubReviewId,100);assert.equal(signed.reused,true);
 assert.throws(()=>armAutoMerge(aiRepo,712,signed,f.query,{dryRun:true}));assert(!f.calls.some(a=>a.includes('POST')));
 const dismissed=nativeFixture();dismissed.reviews[0].state='DISMISSED';const old=signCloudReview(aiRepo,712,dismissed.report,dismissed.query);assert.equal(old.reused,true);assert.throws(()=>armAutoMerge(aiRepo,712,old,dismissed.query,{dryRun:true}));
});

test('pending formal CI uses the installed completion callback without a pointless early gate run',()=>{
 const f=nativeFixture();f.run.status='queued';f.run.conclusion=null;
 const result=armAutoMerge(aiRepo,712,100,f.query);assert.equal(result.state,'auto-merge-requested');assert.equal(result.proof.gateRef,'refs/heads/develop');
 assert(!f.calls.some(a=>a.includes('POST')),'no gate dispatch until CI completion');
 const shadow=nativeFixture();shadow.run.status='queued';shadow.run.conclusion=null;assert.throws(()=>armAutoMerge(aiRepo,712,100,shadow.query,{shadow:true}),/formal CI must finish/);assert(!shadow.calls.some(a=>a.includes('POST')));
 const bootstrap=nativeFixture();bootstrap.run.status='queued';bootstrap.run.conclusion=null;assert.throws(()=>armAutoMerge(aiRepo,712,100,bootstrap.query,{bootstrapRef:'feat/native'}),/formal CI must finish/);assert(!bootstrap.calls.some(a=>a.includes('POST')));
});

test('a legitimately advanced uninstalled BASE can be explicitly signed without changing CI code',()=>{
 const f=bootstrapFixture(),base=sha('f');f.baseSha=base;f.pr.base.sha=base;f.report.reviewedBaseSha=base;f.report.installBaseSha=base;f.sourceCommit.parents[0].sha=base;f.checkout.base=base;f.checkout.parents[0]=base;f.reviews[0].body=aiBody(f.report);
 const result=gateExecute(f,{mutateEnv:bootstrapEnv});assert.equal(result.result.state,'pr_passed');assert.equal(result.proof.base,base);assert.equal(result.proof.sourceObservations.installation.commit.sha,base);
});
test('producer cannot bootstrap an already installed BASE or infer absence from denied Git metadata',()=>{
 for(const broken of ['installed','denied']){
  const f=bootstrapFixture(),normal=f.query;
  f.query=(...args)=>{
   if(args.at(-1)==='repos/'+aiRepo+'/git/trees/'+sha('9')){
    if(broken==='denied')throw Error('HTTP 403 Git metadata denied');
    return JSON.stringify({sha:sha('9'),truncated:false,tree:[{path:'independent-ai-review.mjs',mode:'120000',type:'blob',sha:sha('7')}]});
   }return normal(...args);
  };
  assert.throws(()=>gateExecute(f,{mutateEnv:bootstrapEnv}),/already contains|403/);assert(!f.calls.some(a=>a.includes('POST')));
 }
});

test('proof handoff accepts only explicit verifier preparation results',()=>{
 for(const state of ['pr_passed','shadow_verified'])assert.equal(independentReviewProofReady({state}),true);
 for(const state of ['not-requested','superseded'])assert.equal(independentReviewProofReady({state}),false);
 for(const result of [undefined,null,{},true,{state:'success'},{state:'published'},{state:'failure'},{state:'shadow-no-status'}])
  assert.throws(()=>independentReviewProofReady(result),/Unexpected independent review preparation result/);
});

test('real workflow-run CLI returns a false handoff for missing PR, regardless of stale proof existence',()=>{
 const dir=mkdtempSync(join(tmpdir(),'review-handoff-'));
 try{
  const event=join(dir,'event.json'),output=join(dir,'output'),proof=join(dir,'build/native-ai-review-proof.json');
  writeFileSync(event,JSON.stringify({workflow_run:{event:'pull_request',conclusion:'success',pull_requests:[],head_sha:'0cc0668c747f6c8ac8f16943942a7ba62f0427cc'}}));
  for(const stale of [false,true]){
   if(stale){mkdirSync(join(dir,'build'));writeFileSync(proof,'not a verified proof');}
   writeFileSync(output,'');
   const run=spawnSync(process.execPath,[resolve('scripts/publish-pr-quality.mjs'),'--independent-review'],{
    cwd:dir,encoding:'utf8',env:{...process.env,GITHUB_EVENT_NAME:'workflow_run',GITHUB_EVENT_PATH:event,
     GITHUB_OUTPUT:output,AI_REVIEW_PR:'',AI_REVIEW_HEAD:'0cc0668c747f6c8ac8f16943942a7ba62f0427cc'}});
   assert.equal(run.status,0,run.stderr);assert.deepEqual(JSON.parse(run.stdout),{state:'not-requested'});
   assert.equal(readFileSync(output,'utf8'),'proof_ready=false\n');
   assert.equal(existsSync(proof),stale);
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('Licenses gates every proof consumer on verifier output and retains upload failure',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/licenses.yml',import.meta.url),'utf8').replaceAll('\r\n','\n');
 const gate=workflow.split('  independent-ai-review:\n')[1];
 const steps=gate.split(/^      - /m).slice(1);
 const verify=steps.find(step=>step.includes('run: node scripts/publish-pr-quality.mjs --independent-review'));
 assert.match(verify,/^        id: review$/m);
 const consumers=steps.filter(step=>/name: Name immutable proof|id: proof|--release-independent-review/.test(step));
 assert.equal(consumers.length,3);
 for(const step of consumers)assert.match(step,/^        if: steps\.review\.outputs\.proof_ready == 'true'$/m);
 const upload=consumers.find(step=>step.includes('id: proof'));
 assert.match(upload,/if-no-files-found: error/);assert.match(upload,/path: build\/native-ai-review-proof\.json/);
 assert(!/continue-on-error|hashFiles\(/.test(gate));
 assert.match(gate,/statuses: write/);assert.match(gate,/actions: read/);
});

test('direct squash auto-merge confirms waiting state without merge queue and rejects non-squash requests',()=>{
 const runWith=nodePatch=>{
  const dir=mkdtempSync(join(tmpdir(),'direct-squash-')),proof=join(dir,'proof.json');
  try{
   const f=nativeFixture(),baseQuery=f.query;
   const query=(...args)=>{
    if(args[0]==='pr'&&args[1]==='merge'&&args.includes('--disable-auto')){f.pr.auto_merge=null;return '';}
    if(args[1]==='graphql'&&!args.some(a=>a.includes('enablePullRequestAutoMerge')||a.includes('autoMergeAllowed'))){
     return JSON.stringify({data:{node:{id:'PR_712',number:712,state:'OPEN',baseRefName:'develop',headRefOid:sha('a'),
      repository:{databaseId:projectRepositoryId,nameWithOwner:aiRepo},isInMergeQueue:false,mergeQueueEntry:null,
      isMergeQueueEnabled:false,autoMergeRequest:{mergeMethod:'SQUASH'},mergeQueue:null,...nodePatch}}});
    }
    return baseQuery(...args);
   };
   return armAutoMerge(aiRepo,712,100,query,{proofPath:proof,loadCheckout:f.loadCheckout});
  }finally{rmSync(dir,{recursive:true,force:true});}
 };
 const waiting=runWith({});
 assert.equal(waiting.state,'auto-merge-requested');
 assert.deepEqual(waiting.proof.nativeAuto,{confirmed:true,state:'waiting',queueId:null,entryId:null});
 assert.throws(()=>runWith({autoMergeRequest:{mergeMethod:'MERGE'}}),/direct squash auto-merge/);
 assert.throws(()=>runWith({autoMergeRequest:null}),/direct squash auto-merge/);
});

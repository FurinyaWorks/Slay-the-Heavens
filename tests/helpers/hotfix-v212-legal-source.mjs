// Explicit historical evidence view; the live legal ledger is never changed or returned to Licenses.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const sha256=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const data=readFileSync(new URL('./hotfix-v212-legal-source.json.gz',import.meta.url));
assert.equal(sha256(data),'1bb6e3a914fef180347dbef838944ace544852bd9908e25bb04ec483fa7b756d','exact historical Hotfix legal evidence');
const {schemaVersion,base,manifest,current,steps,preflight}=JSON.parse(gunzipSync(data));
assert.equal(schemaVersion,1);
assert.equal(base,'9abb1f5075837d024dae5727600a03f401fee9be');
assert.equal(manifest,'docs/legal/assets.json');
assert.equal(steps.length,6);
assert(steps.every(step=>step.path===manifest));
const uniform=source=>{
 if(typeof source!=='string')return null;
 const lf=source.replaceAll('\r\n','\n');
 return !lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'))?lf:null;
};
const exact=(source,sha,gitBlob)=>source!==null&&sha256(source)===sha&&blob(source)===gitBlob;
function prior(path,source,edges){
 let lf=uniform(source);
 assert(lf!==null,'uniform Hotfix legal evidence: '+path);
 const crlf=source!==lf;
 for(const edge of edges){
  assert(exact(lf,edge.afterSha256,edge.afterBlob),'exact current Hotfix legal evidence: '+path);
  lf=restoreExactFixtureHunks(edge,path,lf);
  assert(exact(lf,edge.beforeSha256,edge.beforeBlob),'exact Hotfix legal predecessor: '+path);
 }
 return crlf?lf.replaceAll('\n','\r\n'):lf;
}
export function beforeHotfixLegalPreflightSource(path,source){
 return path===preflight.path&&exact(uniform(source),preflight.afterSha256,preflight.afterBlob)?
  prior(path,source,[preflight]):source;
}
export function hotfixLegalEvidenceSource(path,source,read){
 if(path!==manifest||!read)return source;
 const raw=read(path,'utf8'),lf=uniform(raw);
 assert(exact(lf,current.sha256,current.gitBlob),'fresh complete integration source: '+path);
 assert.equal(raw===lf,source===uniform(source),'same Hotfix legal ledger EOL on checkout projection');
 return prior(path,source,steps);
}

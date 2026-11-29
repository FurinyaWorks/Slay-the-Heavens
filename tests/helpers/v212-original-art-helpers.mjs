// Exact 98fef executable helpers for explicitly historical source contracts.
// The live public facades keep their own actual-current admission boundary.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {historicalInputPath} from './historical-baseline-inputs.mjs';
import {beforeV212Wiring,v212HistoricalProof,v212HistoricalRead} from './v212-historical-source.mjs';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const blob=bytes=>createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const live=path=>readFileSync(new URL('../../'+path,import.meta.url));
const manifests=[
 ['tests/fixtures/ready-art-original-helper-sources.json','077e865ca0c6624a9616149977a4cc3428b1cb1abdca33cd3ffe8748cb66bea9'],
 ['tests/fixtures/art-feature-original-helper-sources.json','2d6a8fa255c8a32fcd97a1bc9aad5e62ddf9426ff134263bf4f67773df5dc6a1'],
];
function textBytes(path,bytes){
 assert(Buffer.isBuffer(bytes),'original helper input requires bytes: '+path);
 if(!/\.(?:mjs|js|json|lua)$/.test(path))return bytes;
 const source=bytes.toString('utf8'),lf=source.replaceAll('\r\n','\n');
 assert(Buffer.from(source).equals(bytes),'complete original helper UTF-8: '+path);
 assert(source===lf||source===lf.replaceAll('\n','\r\n'),'complete original helper line endings: '+path);
 return Buffer.from(lf);
}
export function v212OriginalArtHelperSources(readSource=live){
 assert.equal(typeof readSource,'function','original helper raw reader');
 const checkpoint=v212HistoricalProof.historicalCheckpoints.originalArt98;
 assert.equal(checkpoint.commit,'98fef95d047652aa6a8880241ddff28ef320a484');
 const existing={};
 for(const [path,sha256]of manifests){
  const bytes=readSource(path);assert.equal(digest(bytes),sha256,'original helper manifest: '+path);
  const manifest=JSON.parse(bytes);assert.equal(manifest.sourceCommit,checkpoint.commit);
  for(const [file,binding]of Object.entries(manifest.files)){
   assert(!Object.hasOwn(existing,file),'unique original helper: '+file);existing[file]=binding;
  }
 }
 const read=v212HistoricalRead((path,encoding)=>{
  const bytes=readSource(path);assert(Buffer.isBuffer(bytes),'original helper input requires bytes: '+path);
  return encoding?bytes.toString(encoding):bytes;
 },undefined,'originalArt98');
 const sources={};
 for(const [path,binding]of Object.entries(checkpoint.helperInventory)){
  let content;const prior=existing[path];
  if(prior){
   assert.notEqual(Object.hasOwn(prior,'source'),Object.hasOwn(prior,'copyFrom'),'one original helper source: '+path);
   if(prior.source!==undefined)content=Buffer.from(prior.source);
   else{
    content=textBytes(path,readSource(prior.copyFrom));
    if(/\.(?:mjs|js|json|lua)$/.test(path))content=Buffer.from(beforeV212Wiring(prior.copyFrom,content.toString('utf8')));
   }
   assert.equal(digest(content),prior.sha256,'existing original helper complete bytes: '+path);
   assert.equal(blob(content),prior.gitBlob,'existing original helper Git blob: '+path);
  }else content=textBytes(path,read(path));
  assert.equal(digest(content),binding.sha256,'original checkpoint complete bytes: '+path);
  assert.equal(content.length,binding.bytes,'original checkpoint content size: '+path);
  assert.equal(blob(content),binding.gitBlob,'original checkpoint Git blob: '+path);
  sources[path]=content;
 }
 assert(Object.keys(existing).every(path=>Object.hasOwn(sources,path)),'complete reused 58-helper closure');
 return sources;
}
export function createV212OriginalArtHelpers(){
 const sources=v212OriginalArtHelperSources();
 const directory=mkdtempSync(join(tmpdir(),'v212-original-art-'));
 try{
  for(const [path,content]of Object.entries(sources)){
   const target=historicalInputPath(directory,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,content);
  }
  return Object.freeze({directory,module(name){
   assert(/^[a-z][a-z0-9-]+$/.test(name),'registered original helper name');
   const path='tests/helpers/'+name+'.mjs';assert(Object.hasOwn(sources,path),'registered original helper module');
   return import(pathToFileURL(historicalInputPath(directory,path)).href);
  },cleanup(){rmSync(directory,{recursive:true,force:true});}});
 }catch(error){rmSync(directory,{recursive:true,force:true});throw error;}
}

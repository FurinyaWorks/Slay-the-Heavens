import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import * as moduleApi from 'node:module';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

export function runNativeClientCheck(args,toolRoot) {
 return JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url),toolRoot,JSON.stringify(args)],
  {encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024,windowsHide:true}));
}

// checkClient uses only these script fields. Mount ownership comes from the
// interface trees, so enumerating every UI record once per module is redundant.
export function checkScripts({mapPath},{container,fields,one}) {
 const text=(data,id)=>fields(data).find(f=>f.id===id&&f.wire===2)?.data.toString('utf8')??'';
 return {scripts:fields(one(container(readFileSync(mapPath)),50)).filter(f=>f.id===1&&f.wire===2).map(f=>({
  name:text(f.data,2),file:text(f.data,3),source:text(f.data,5),
  variables:fields(f.data).filter(v=>v.id===7&&v.wire===2).map(v=>({name:text(v.data,2)})),
 }))};
}
const readerHeader=`export function getClientUi({mapPath,ui,template}){
  const file=resolve(mapPath),root=container(fs.readFileSync(file)),records=uiRecords(root),byId=new Map(records.map(r=>[r.id,r]));
  if((ui===undefined)===(template===undefined))fail('INVALID_ARGUMENT','Give ui (the name of a client interface) or template (the name of a template).');
  const scripts=clientScripts(root),templates=clientTemplates(records);`;

// Keep the pinned decoder, name lookup and malformed-template errors. Only
// the immutable input shared by every read is prepared outside the loop.
export function withBatchedClientTemplates(source) {
 if(source.split(readerHeader).length!==2)return null;
 return source.replace(readerHeader,`function clientUiSnapshot(mapPath){
  const file=resolve(mapPath),root=container(fs.readFileSync(file)),records=uiRecords(root),byId=new Map(records.map(r=>[r.id,r]));
  return {file,root,records,byId};
}
export function getClientUi(args){
  return readClientUi(args,clientUiSnapshot(args.mapPath));
}
export function readClientTemplates({mapPath,templateNames},project){
  if(!templateNames.length)return [];
  const snapshot=clientUiSnapshot(mapPath),{root,records}=snapshot;
  snapshot.metadata={scripts:clientScripts(root),templates:clientTemplates(records)};
  return templateNames.map(template=>project(readClientUi({template},snapshot).template));
}
function readClientUi({ui,template},{file,root,records,byId,metadata}){
  if((ui===undefined)===(template===undefined))fail('INVALID_ARGUMENT','Give ui (the name of a client interface) or template (the name of a template).');
  const {scripts,templates}=metadata??{scripts:clientScripts(root),templates:clientTemplates(records)};`);
}

async function loadLegacyClientTemplateReader(url) {
 const native=await import(url.href);
 return {...native,readClientTemplates:undefined};
}

export async function loadClientTemplateReader(sourcePath,hooksApi=moduleApi) {
 const url=pathToFileURL(sourcePath);
 // Earlier Node 22 releases and alternate tool sources use the original reader.
 if(typeof hooksApi.registerHooks!=='function')return loadLegacyClientTemplateReader(url);
 const original=readFileSync(sourcePath);
 const batched=withBatchedClientTemplates(original.toString('utf8'));
 if(!batched)return loadLegacyClientTemplateReader(url);
 url.searchParams.set('abyss-client-template-batch','1');
 const hooks=hooksApi.registerHooks({load(href,context,nextLoad){
  const loaded=nextLoad(href,context);
  if(href!==url.href)return loaded;
  if(loaded.format!=='module')throw Error('Native client template reader must be an ESM module');
  if(!Buffer.from(loaded.source).equals(original))throw Error('Native client template reader changed during isolated loading');
  return {...loaded,source:batched};
 }});
 try {
  return await import(url.href);
 } finally {
  hooks.deregister();
 }
}

export function checkNativeClient(args,{checkClient,listInterface,readClientTemplates,getClientUi,listComponents,listSignals,signalWords,wire}) {
 const tree=node=>({name:node.name,...(node.scripts?{scripts:node.scripts.map(s=>typeof s==='string'?s:s.name)}:{}),
  ...(node.children?{children:node.children.map(tree)}:{})});
 const digest=()=>createHash('sha256').update(readFileSync(args.mapPath)).digest('hex');
 const before=digest();
 const result=checkClient(args,{
  listClientScripts:a=>checkScripts(a,wire),listComponents,listSignals,signalWords,
  listInterface:a=>{
   const face=listInterface(a);
   const templateNames=(face.clientTemplates??[]).map(t=>t.name);
   const clientTemplateTrees=readClientTemplates ? readClientTemplates({...a,templateNames},tree)
    : templateNames.map(template=>tree(getClientUi({...a,template}).template));
   return {...face,clientTemplateTrees};
  },
 });
 assert.equal(digest(),before,'client check input changed during validation');
 return result;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 const toolRoot=process.argv[2],args=JSON.parse(process.argv[3]);
 const native=await loadClientTemplateReader(join(toolRoot,'src/scene-save.mjs'));
 const {checkClient}=await import(pathToFileURL(join(toolRoot,'src/client-check.mjs')));
 const wire=await import(pathToFileURL(join(toolRoot,'src/scene/wire.mjs')));
 process.stdout.write(JSON.stringify(checkNativeClient(args,{...native,wire,checkClient})));
}

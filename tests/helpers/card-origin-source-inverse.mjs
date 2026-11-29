import {preCompendiumSource} from './compendium-source-inverse.mjs';
// Test-only outer projection of the reviewed card-origin integration. Historical
// archives and their complete-byte guards remain unchanged.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {architectureSourceFormat} from './architecture-source-format.mjs';
import {beforeKnownMasterBackflowSource} from './master-backflow-source.mjs';
import {exactSourceMatches} from './source-fingerprint.mjs';
const hash=source=>createHash('sha256').update(source).digest('hex');
const readRaw=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const read=path=>readRaw(path).replaceAll('\r\n','\n');
const architecturePath='config/architecture.json';
const releaseArchitecture={
 sha256:'4a622b868cadc22316cb7396ed31178bbe32ca58e15cbf6596f53cca4c755bf9',
 gitBlob:'7e5927ec6626673d9c06023bf1999b4ded03723d',
};
const uniformLayout=source=>{
 const lf=source.replaceAll('\r\n','\n');
 return !lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'));
};
export function normalizeCardOriginReleaseArchitecture(path,source,readSource=readRaw){
 // Token-only layout is accepted for the primary input, never for a detached
 // linked owner. Hand canonical bytes to the existing exact release bridge.
 if(path!==architecturePath||typeof source!=='string'||!uniformLayout(source)||exactSourceMatches(source,releaseArchitecture))return source;
 try{
  const input=architectureSourceFormat(path,source);
  // Foreign token streams cannot authorize a read of this checkout.
  if(!input.tokensEqual||!exactSourceMatches(input.formatted,releaseArchitecture))return source;
  const live=readSource(path);
  if(typeof live!=='string'||!uniformLayout(live)||!exactSourceMatches(live,releaseArchitecture))return source;
  const canonical=architectureSourceFormat(path,live);
  return canonical.tokensEqual&&input.formatted===canonical.formatted?live:source;
 }catch{return source;}
}
export function preCardOriginSource(path,source){
 source=preCompendiumSource(path,normalizeCardOriginReleaseArchitecture(path,source));
 if(typeof source!=='string')return source;
 const normalized=source.replaceAll('\r\n','\n');
 let current=normalized,previous;
 if(path==='config/architecture.json'){
  try{
   const {formatted,tokensEqual}=architectureSourceFormat(path,normalized);
   if(!tokensEqual||hash(formatted)!=='7f0385acac614f8235eeb0775f3926d19e8c48df0003fe69211fb14c2d334ebb')return source;
  }catch{return source;}
  current=preCompendiumSource(path,read(path));
  if(hash(current)!=='8c6e10716cb4ba38d49f9164d6349e8eb2a80ca13b6c364f69181a056b7bfdbf')return source;
  let view=read('src/lua/abyss_card_origin_view.lua');
  // #921 removed the obsolete strike keyword renderer from the live view.
  if(hash(view)==='c2596aebf65b1c4d254dfcee00724eec9955afc6718e6b7317d8249933ceb51f'){
   view=view.replace('\nreturn M\n',"\nfunction M.keywords(definition)\n return definition.strikeTag and '打击类：带有打击标签，计入剑势如虹等效果。' or ''\nend\nreturn M\n");
  }
  assert.equal(hash(view),'10ffbb328bf0660568f0e79bf439c93a61a44f739c5f1078ffc82a89ee96a285','reviewed card origin view');
  previous=current.replace('    "abyss_card_origin": "core",\n    "abyss_card_origin_view": "ui",\n','');
  assert.equal(hash(previous),'640bb51f60c831ad2162de7907b5b7e6a241dfa6f50b15b8527234eb2da47b64','complete pre-card-origin architecture');
 }else if(path==='src/lua/abyss_nodes.lua'){
  // The accepted backflow already binds the exact live Nodes owner and its
  // predecessor. Compose that view before applying the older card-origin inverse.
  if(normalized.includes('\r')||source!==normalized&&source!==normalized.replaceAll('\n','\r\n'))return source;
  current=beforeKnownMasterBackflowSource(path,normalized);
  if(hash(current)!=='f685e7a59b57f66721e3c2f8143b99aa37efd05be77371bbda61fd6e4a4a4d9f')return source;
  previous=current.replace("    local before=require('abyss_card_origin').state(instance)\n",'')
   .replace("    require('abyss_card_origin').record(run,instance,before,'permanent_upgrade',{kind='camp'})\n",'');
  assert.equal(hash(previous),'7d9732ed7b574db7dc874c378cad49f11cd47839f8b8c6763a29dfa186b20637','complete pre-card-origin Nodes');
 }else return source;
 assert.equal(hash(read('src/lua/abyss_card_origin.lua')),'44f4891881c0f9c982930298620dd789d49f5d87347ca6782e088af916099d06','reviewed card origin owner');
 return previous;
}

// CI-only outer integration replay. The existing bootstrap, strict v2.0
// sourceSuccessors and legal admissions run on the original reader first.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {hotfixMetadataPriorRead} from './hotfix-v212-metadata-source.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

// Real version edge: 04ec07a1 (v1.0) -> b0505f57 (#792, v2.0).
// v2 stayed byte-identical at c52f1a60. The v1 bytes also equal the
// independently sealed 900527d9 metadata, not that branch's ancestry.
const owners={
 ".release-please-manifest.json": {
  "live": {
   "sha256": "c630fa6f454b840a3bb944858af201e6c1cc0948e36a46fa2a9f5c5e178dae86",
   "gitBlob": "25d36ffaa42425e4dbeac0caa183c017bf409f05"
  },
  "v2": {
   "sha256": "9e38a481f52b5af8537babca8f5d13d5a0ab72473e1deba2e1aeb71e05dcd5b9",
   "gitBlob": "895bf0e35e87e52e09aff04e9d35f554e99ae4b4"
  },
  "v1": {
   "sha256": "2ae8018fa540b531f79940118826b9846a44a8e9db05eab71caa9923fdd04c56",
   "gitBlob": "37fcefaab34b8e0029e32254fbe848f1e4f73009"
  }
 },
 "CHANGELOG.md": {
  "live": {
   "sha256": "b15bf7e79642320f4ca5139c7a98c4b6821e2839d6859afdaad7d6fa8e6f0098",
   "gitBlob": "f8b6f3d773bfadb986ac7d76e394e24df07777a8"
  },
  "v2": {
   "sha256": "50a35daf679051577ce4cc49709a6914ecd01378294ef76b06057541046808f8",
   "gitBlob": "54e7e117d33a7143abf182982acdf866392a9250"
  },
  "v1": {
   "sha256": "d1927943b4298416d94e692f443d46781d6be08bd0599351426a2312fcb742c0",
   "gitBlob": "06c5d2b659112994b3857a72302d171a434770c0"
  }
 },
 "package-lock.json": {
  "live": {
   "sha256": "f91cb0e36e6f62e87bb191222d07ca17c8b351023c77b058942d61d05943d7ac",
   "gitBlob": "77f1e424e13e2de1169a699b8d2c96528fa9884d"
  },
  "v2": {
   "sha256": "4324b6b6d38e7c8dc3d8d00a374663cf4eaf27e02f72ca4eebd51a63414c2436",
   "gitBlob": "7d16dba5458e565e4aeb82036011622c5689bee5"
  },
  "v1": {
   "sha256": "b3f3cbd334fee96bcebeb6645c909a9b64425d0d704fd179b4279b19e1cf2ed9",
   "gitBlob": "f2bcee681a601b6f5de35ae8417a238dd7e7ed76"
  }
 },
 "package.json": {
  "live": {
   "sha256": "b398dd1b001834f95188e172f8c960118f011010781323cb13b3478d7156a70a",
   "gitBlob": "59875c50c76c2c33d361811a9708df8dd905286c"
  },
  "v2": {
   "sha256": "f1b1fa527b0a019901c4aa48789a52df9efd31e00f7b4c0ca19057efc2fae15a",
   "gitBlob": "e806f335584a5ea916e4e035626044480bff7357"
  },
  "v1": {
   "sha256": "f1c69e02668db355081a7cd0b5d10ecfad65ea62489605fa148313f8faddee1e",
   "gitBlob": "bbed96e9b698f1dc98db930ecd192bc11cdf2e1c"
  }
 }
};

const integrated={
 "path": "tests/helpers/integrated-ci-source.mjs",
 "beforeSha256": "1a3378ecfda570694a0cc9e6300f2540b2cb6847b4fbbf003279e4d8b5a4dfeb",
 "beforeBlob": "c63a846d45ad8b31e2e756023c055873572382e6",
 "afterSha256": "ded2c7e0825c82eb82d3997c6d13da0594b1cbacfc6bb6007483f5f723e573db",
 "afterBlob": "c01637ad1b5dcb8fb3dad9f1ed0973a67ee645c5",
 "hunks": [
  {
   "at": 0,
   "before": "import {beforeCoopJsInventory,beforeShopEntryInventory,beforePreflightSource,preflightPriorRead} from './fork-preflight-source.mjs';",
   "after": "import {beforeCoopJsInventory,beforeShopEntryInventory,beforePreflightSource,preflightPriorRead} from './fork-preflight-source.mjs';\nimport {outerIntegratedMetadataPriorRead} from './hotfix-v212-outer-metadata-source.mjs';"
  },
  {
   "at": 93,
   "before": " read=preflightPriorRead(read);",
   "after": " read=outerIntegratedMetadataPriorRead(preflightPriorRead(read),readCurrent,integratedCiProof.files);"
  }
 ]
};

const paths=Object.keys(owners);
const hash=value=>createHash('sha256').update(value).digest('hex');
const blob=value=>createHash('sha1').update(`blob ${Buffer.byteLength(value)}\0`).update(value).digest('hex');
const uniform=value=>{
 if(typeof value!=='string')return null;
 const lf=value.replaceAll('\r\n','\n');
 return !lf.includes('\r')&&(value===lf||value===lf.replaceAll('\n','\r\n'))?lf:null;
};
const exact=(source,record)=>typeof source==='string'&&hash(source)===record.sha256&&blob(source)===record.gitBlob;

export function outerIntegratedMetadataPriorRead(read,rawRead,archive){
 const observed=new Map(paths.map(path=>[path,rawRead(path,'utf8')]));
 // Detached older callers still use the original complete guard. The raw
 // Hotfix lane was independently admitted before any use of this function.
 if(!paths.some(path=>exact(uniform(observed.get(path)),owners[path].live)))return read;
 const sealed=new Map();
 for(const path of paths){
  const record=owners[path],row=archive[path],lf=uniform(observed.get(path));
  assert(exact(lf,record.live),'fresh Hotfix outer metadata source: '+path);
  for(const bound of [row?.current,row?.views?.release]){
   assert(bound&&bound.sha256===record.v1.sha256&&bound.gitBlob===record.v1.gitBlob&&
     exact(bound.source,record.v1),'exact archived integration metadata: '+path);
  }
  sealed.set(path,row.current.source);
 }
 const reread=(path,encoding)=>{
  const source=rawRead(path,encoding);
  if(observed.has(path))assert.equal(source,observed.get(path),'Hotfix outer metadata changed during reread: '+path);
  return source;
 };
 const beforeV2=hotfixMetadataPriorRead(read,reread);
 return (path,encoding)=>{
  if(encoding!=='utf8'||!sealed.has(path))return read(path,encoding);
  for(const owner of paths)reread(owner,'utf8');
  const v2=beforeV2(path,'utf8'),lf=uniform(v2);
  assert(exact(lf,owners[path].v2),'exact #792 version successor: '+path);
  const prior=sealed.get(path);
  return v2===lf?prior:prior.replaceAll('\n','\r\n');
 };
}

export function beforeHotfixOuterMetadataIntegratedSource(path,source){
 if(path!==integrated.path)return source;
 const lf=uniform(source);
 if(!exact(lf,{sha256:integrated.afterSha256,gitBlob:integrated.afterBlob}))return source;
 const prior=restoreExactFixtureHunks(integrated,path,lf);
 assert.equal(blob(prior),integrated.beforeBlob,'exact pre-outer-metadata integration helper');
 return source===lf?prior:prior.replaceAll('\n','\r\n');
}

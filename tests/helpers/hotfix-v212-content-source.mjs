// Historical sourceSuccessors adapter for these five linked v2.1.2 owners only.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const bytes=readFileSync(new URL('./hotfix-v212-content-source.json.gz',import.meta.url));
const hash=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
assert.equal(hash(bytes),'4b497fc5f579176a58b0daeeffbfcfe5ad364513d9a346bc3ffc2b8bb791a81b','immutable v2.1.2 content source continuation');
const packet=JSON.parse(gunzipSync(bytes));
assert.equal(packet.schemaVersion,1);
assert.equal(packet.normalization,'LF');
assert.equal(packet.baselineCommit,'29cce469c22dd190c1a9dace391926c7cb9e5e47');
assert.equal(packet.baselineTree,'3ea8966abd53f0a4c2a523b4fdeb7a8ff571b84e');
assert.equal(packet.currentCommit,'9abb1f5075837d024dae5727600a03f401fee9be');
assert.equal(packet.currentTree,'64df261ff85c2733a32e4a0462a6baa7fac179b3');
const paths=[
 'tests/official-assets.test.mjs','tests/v25-portrait-profile.test.mjs','data/presentation/narrative.zh-CN.json',
 'tests/lore-v2.test.mjs','tests/watcher-actor-boundary.test.mjs',
];
assert.deepEqual(Object.keys(packet.files),paths,'exact linked content source paths');
for(const [path,row] of Object.entries(packet.files)){
 assert.equal(row.path,path);
 for(const digest of [row.beforeSha256,row.afterSha256])assert.match(digest,/^[0-9a-f]{64}$/);
 for(const digest of [row.beforeBlob,row.afterBlob])assert.match(digest,/^[0-9a-f]{40}$/);
 assert.notEqual(row.beforeSha256,row.afterSha256);
}

// Exact #1132 browser viewport/footer evidence in the live test. The current
// geometry assertions are not executed or rewritten by this read adapter.
const deckBrowserSuccessor=Object.freeze({
 "path": "tests/official-assets.test.mjs",
 "beforeSha256": "c26e7e514e5894208c16f4dceea918003fc7a24bc3bad7ccada6776602db66ad",
 "beforeBlob": "99f2e35ccd1149717801ce6e7ecf8bf5c9dd55b9",
 "afterSha256": "9a92ca3b7e83313abf1c169e30d833048194d157d061b97e5c4a4618d9eff3c5",
 "afterBlob": "76cefa90a5f320f245f4812b6801d6df772c4060",
 "hunks": [
  {
   "at": 252,
   "before": "   }",
   "after": "   }\n   if(path==='/SlayTheAbyss/deckPanel/pileGrid'){\n    assert.deepEqual(theme.layout.deckView.pileViewport,[0,-75.5,918,557],'approved official browser viewport');\n    const expected={...before,position:[0,-75.5],size:[918,557]};\n    for(const key of Object.keys(before))assert.deepEqual(node[key],expected[key],path+' approved browser '+key);\n    continue;\n   }\n   const footer=/^\\/SlayTheAbyss\\/deckPanel\\/(previous|next)$/.exec(path);\n   if(footer){\n    const frame=[footer[1]==='previous'?-330:330,-316,200,48];\n    assert.deepEqual(theme.layout.deckView.browser.footer[footer[1]],frame,'approved official browser footer');\n    const expected={...before,position:frame.slice(0,2),size:frame.slice(2)};\n    for(const key of Object.keys(before))assert.deepEqual(node[key],expected[key],path+' approved browser footer '+key);\n    continue;\n   }"
  }
 ]
});
const deckBrowserPrevious=packet.files[deckBrowserSuccessor.path];
assert.equal(deckBrowserSuccessor.beforeSha256,deckBrowserPrevious.afterSha256,'exact #1132 fixture cohort predecessor');
assert.equal(deckBrowserSuccessor.beforeBlob,deckBrowserPrevious.afterBlob,'exact #1132 fixture cohort predecessor blob');
const isDeckBrowserSuccessor=(path,source)=>path===deckBrowserSuccessor.path&&
 hash(source)===deckBrowserSuccessor.afterSha256&&blob(source)===deckBrowserSuccessor.afterBlob;

// #1147 reconciled the approved raven_adept lookup without changing lore text.
// Keep the live test intact; only the authenticated historical view reverses it.
const loreLookupSuccessor=Object.freeze({
 "path": "tests/lore-v2.test.mjs",
 "beforeSha256": "2291dec3b039b914d31e64b366fe9718913636b1095f60005becab39c1823fb8",
 "beforeBlob": "f242663a52c58bf7b3583cc96158f0f6196034fa",
 "afterSha256": "98ac012f7bf9474704b9cb48f4ad03464bcc18ac04f71e807788f2a6d34edc60",
 "afterBlob": "546a552f5374f4c6a29f7a6210bc48ce832400d9",
 "hunks": [
  {
   "at": 35,
   "before": "    eventCopy:{...support.eventCopy,living_wall:livingWallCopy}});",
   "after": "    eventCopy:{...support.eventCopy,living_wall:livingWallCopy}});\n  // #949 renamed only this lookup key; the archived paragraph stays verbatim.\n  assert.equal(typeof expected.combatIntros.cultist,'string');\n  assert.equal(Object.hasOwn(expected.combatIntros,'raven_adept'),false);\n  expected.combatIntros.raven_adept=expected.combatIntros.cultist;\n  delete expected.combatIntros.cultist;"
  }
 ]
});
const loreLookupPrevious=packet.files[loreLookupSuccessor.path];
assert.equal(loreLookupSuccessor.beforeSha256,loreLookupPrevious.afterSha256,'exact #1147 lore fixture predecessor');
assert.equal(loreLookupSuccessor.beforeBlob,loreLookupPrevious.afterBlob,'exact #1147 lore fixture predecessor blob');

function uniformLf(source){
 if(typeof source!=='string')return null;
 const lf=source.replaceAll('\r\n','\n');
 return !lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'))?lf:null;
}
function current(path,source){
 const lf=uniformLf(source),row=packet.files[path];
 const owner=path===loreLookupSuccessor.path?loreLookupSuccessor:row;
 assert(lf!==null&&(isDeckBrowserSuccessor(path,lf)||hash(lf)===owner.afterSha256&&blob(lf)===owner.afterBlob),
  'fresh linked v2.1.2 content source: '+path);
 return lf;
}

export function hotfixV212ContentPriorRead(read,rawRead,currentHotfix){
 assert.equal(typeof currentHotfix,'boolean','explicit v2.1.2 content source admission');
 if(!currentHotfix)return read;
 const sealed=new Map(paths.map(path=>[path,current(path,rawRead(path,'utf8'))]));
 return (path,encoding)=>{
  if(!sealed.has(path))return read(path,encoding);
  const source=read(path,encoding),lf=current(path,source);
  assert.equal(lf,sealed.get(path),'fresh linked v2.1.2 content source: '+path);
  // The linked owners must still be current, not only the one being projected.
  for(const [owner,expected] of sealed)
   assert.equal(current(owner,rawRead(owner,'utf8')),expected,'fresh linked v2.1.2 raw content source: '+owner);
  const row=packet.files[path];
  const successor=path===loreLookupSuccessor.path?loreLookupSuccessor:
   isDeckBrowserSuccessor(path,lf)?deckBrowserSuccessor:null;
  const fixture=successor?restoreExactFixtureHunks(successor,path,lf):lf;
  assert.equal(blob(fixture),row.afterBlob,'exact before-browser fixture blob: '+path);
  const prior=restoreExactFixtureHunks(row,path,fixture);
  assert.equal(hash(prior),row.beforeSha256,'exact earlier content source hash: '+path);
  assert.equal(blob(prior),row.beforeBlob,'exact earlier content source Git blob: '+path);
  return source===lf?prior:prior.replaceAll('\n','\r\n');
 };
}

// Bind the exact final caller to the previously reviewed metadata caller.
const preflight={
 "path": "tests/helpers/fork-preflight-source.mjs",
 "beforeSha256": "3cb49bb7b141a7c1bd2fe5e654945e275a9024b7d6640e8949a20f6db02237d9",
 "beforeBlob": "c7908ba560d7de127a674af8319d7c0a5be18470",
 "afterSha256": "de1c52948d7e4acc8daa3beaa1c3d0f100ed7037d1760fec3bd39623de18a472",
 "afterBlob": "74014f0d6ac6ad1a9a09ff92b5fd0040f0f71cad",
 "hunks": [
  {
   "at": 0,
   "before": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixMetadataPreflightSource,hotfixMetadataPriorRead} from './hotfix-v212-metadata-source.mjs';",
   "after": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixContentPreflightSource,hotfixV212ContentPriorRead} from './hotfix-v212-content-source.mjs';\nimport {beforeHotfixMetadataPreflightSource,hotfixMetadataPriorRead} from './hotfix-v212-metadata-source.mjs';"
  },
  {
   "at": 314,
   "before": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,source)))));\n source=hotfixLegalEvidenceSource(path,source,hotfixLegalRead);",
   "after": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,source))))));\n source=hotfixLegalEvidenceSource(path,source,hotfixLegalRead);"
  },
  {
   "at": 540,
   "before": " const metadataRead=hotfixLegalRead?hotfixMetadataPriorRead(read,hotfixLegalRead):read;\n for(const [path,sha] of Object.entries(sourceSuccessors)){\n  const source=beforeV2UiAdmission(path,beforeCoopCiSource(path,metadataRead(path,'utf8')));\n  assert(typeof source==='string'&&!source.includes('\\r\\r\\n')&&hash(normalize(source))===sha,'fresh complete integration source: '+path);",
   "after": " const metadataRead=hotfixLegalRead?hotfixMetadataPriorRead(read,hotfixLegalRead):read;\n const contentRead=hotfixV212ContentPriorRead(metadataRead,originalRead,Boolean(hotfixLegalRead));\n for(const [path,sha] of Object.entries(sourceSuccessors)){\n  const input=contentRead(path,'utf8');\n  const historical=hotfixLegalRead&&path==='docs/legal/assets.json'?\n   hotfixLegalEvidenceSource(path,beforeCheckoutStorageSource(path,input),hotfixLegalRead):input;\n  const source=beforeV2UiAdmission(path,beforeCoopCiSource(path,historical));\n  assert(typeof source==='string'&&!source.includes('\\r\\r\\n')&&hash(normalize(source))===sha,'fresh complete integration source: '+path);"
  },
  {
   "at": 551,
   "before": " if(Object.hasOwn(Object.prototype,path))return source;\n source=prePosix16ReceiptSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,source)))));\n source=beforeCharacterSelectionSource(path,source);",
   "after": " if(Object.hasOwn(Object.prototype,path))return source;\n source=prePosix16ReceiptSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,source))))));\n source=beforeCharacterSelectionSource(path,source);"
  }
 ]
};
export function beforeHotfixContentPreflightSource(path,source){
 if(path!==preflight.path)return source;
 const lf=uniformLf(source);
 if(lf===null||hash(lf)!==preflight.afterSha256||blob(lf)!==preflight.afterBlob)return source;
 const prior=restoreExactFixtureHunks(preflight,path,lf);
 assert.equal(hash(prior),preflight.beforeSha256,'exact content-admission preflight predecessor SHA');
 assert.equal(blob(prior),preflight.beforeBlob,'exact content-admission preflight predecessor Git blob');
 return source===lf?prior:prior.replaceAll('\n','\r\n');
}

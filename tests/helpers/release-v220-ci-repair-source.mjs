// #1086/#1088 deliberately update four live test owners. Historical source
// receipts admit only these exact successors and retain their original bytes.
// Neither discovery nor execution uses this reader for the live test suite.
import assert from 'node:assert/strict';
import {exactSourceMatches} from './source-fingerprint.mjs';
const reviewed=Object.freeze({
 "tests/golden-idol-responsibilities.test.mjs": {
  "before": {
   "sha256": "df4196edb1fd6394a03358e5d5de02f04ee6a90508ffe672d50bc3453d68b06f",
   "gitBlob": "9cd1b6cf4797d59a3e3c3263da4a089246341b11"
  },
  "after": {
   "sha256": "8d6d519c96df6026981529e97ccbc7b30f9a24c02cccd3bce3a5e77643d0fd4f",
   "gitBlob": "2c0eab6313b94eac2fd57fea1be16f701fb0f5e1"
  },
  "hunks": [
   {
    "at": 3,
    "count": 2,
    "before": []
   },
   {
    "at": 13,
    "count": 14,
    "before": [
     " assert.equal(read(path).slice(0,read(path).indexOf('local function chooseIntro')),before.slice(0,before.indexOf('function M.choose')));"
    ]
   }
  ]
 },
 "tests/helpers/power-shop-source-inverse.mjs": {
  "before": {
   "sha256": "c6035aeea5b3f563160a582753b7357a9c4e0c2326c5302221788e6c0180678d",
   "gitBlob": "91f9507ba5c965c81b7075720a5631306c7bd2c2"
  },
  "after": {
   "sha256": "bcf4358902fff59dfb345420541b6c4ac1a71e99fda18adb500c9f7496f19424",
   "gitBlob": "807e7affad44fafe48127ac3e5308eaa05701d19"
  },
  "hunks": [
   {
    "at": 5,
    "count": 3,
    "before": []
   },
   {
    "at": 9,
    "count": 12,
    "before": []
   },
   {
    "at": 22,
    "count": 1,
    "before": [
     " const projected=sourceEpoch.preCombinedSource(path,source,{target:'powerShop',readSource});"
    ]
   }
  ]
 },
 "tests/integration-source-epoch.test.mjs": {
  "before": {
   "sha256": "c01c05a38b05b9a405f009da808c1af295f48bf3653d70fbeb8346ec1d8feaf2",
   "gitBlob": "95629736179479ea8c9319150c6beafc95360037"
  },
  "after": {
   "sha256": "414ac94797e5fd35e8fa1e18dc0973c8d475d92809022e30c218a11e047131ce",
   "gitBlob": "8f977698ebd95509371abade3aeb47138ff8b2e0"
  },
  "hunks": [
   {
    "at": 267,
    "count": 16,
    "before": []
   },
   {
    "at": 285,
    "count": 2,
    "before": [
     " const files=reviewedStsStyleInventory(live);"
    ]
   },
   {
    "at": 324,
    "count": 14,
    "before": []
   }
  ]
 },
 "tests/lua/card_help_release.lua": {
  "before": {
   "sha256": "ab8e228dbad85e463cb8df6af68ef14a6c71bcf3b21bed4fd51bb85de25ba7c3",
   "gitBlob": "bbb3dd84acef52f6daa80266ba1070f5ad05ceeb"
  },
  "after": {
   "sha256": "5235bfbb4959f5fc686768a58b3d19811369fbc541d18ffaa8c27d63b8a6b9f9",
   "gitBlob": "e7b48f9123069fc2510fdd063e78673ab5505c36"
  },
  "hunks": [
   {
    "at": 103,
    "count": 1,
    "before": [
     "    event(name,'enter',17); h:update(0.34); hidden(p); h:update(0.02); keyword(p)"
    ]
   }
  ]
 },
 "scripts/node-ui-layout.mjs": {
 "before": {
  "sha256": "eaf5c1c093ea1516b896ef52a684f53dd42bde68a41c0551debd7049c7568c7c",
  "gitBlob": "58a130b248e3669ebfdbe7136746c323d82f60f5"
 },
 "after": {
  "sha256": "2666e44d2bcaf8a52cb3a35f45991fd6809215ee64e666b604659b4ebe0151f4",
  "gitBlob": "7ed7e858a22130a530f7562de6766216d94b41de"
 },
 "hunks": [
  {
   "at": 190,
   "count": 2,
   "before": [
    "    readable(text('name',[0,previewHeight/2-26,previewWidth-32,36],'',font.body,color.goldBright)),",
    "    readable(text('description',[0,-18,previewWidth-32,124],'',20,color.text)),"
   ]
  }
 ]
}
});
export function releaseCandidateCiPriorIdentity(path){
 return Object.hasOwn(reviewed,path)?reviewed[path].before:undefined;
}
export function beforeReleaseCandidateCiSource(path,raw){
 if(!Object.hasOwn(reviewed,path))return raw;
 const {before,after,hunks}=reviewed[path];
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return raw;
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n')||!exactSourceMatches(lf,after))return raw;
 const lines=lf.split('\n');
 for(const {at,count,before:replacement} of [...hunks].reverse())lines.splice(at,count,...replacement);
 const prior=lines.join('\n');
 assert(exactSourceMatches(prior,before),'exact pre-repair CI receipt input: '+path);
 const output=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(output):output;
}

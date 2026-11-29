// #1086/#1088 deliberately update four live test owners. Historical source
// receipts admit only these exact successors and retain their original bytes.
// Neither discovery nor execution uses this reader for the live test suite.
import assert from 'node:assert/strict';
import {exactSourceMatches} from './source-fingerprint.mjs';
const reviewed=Object.freeze({
 "tests/defect-actor-boundary.test.mjs": {
  "before": {
   "sha256": "81122eb0471b51424fc805adff076ffb53aa574cfd66c5852e90eaf75fba1cc3",
   "gitBlob": "8bc3e1e3b77e0859230f3b2f0f006083396ce66e"
  },
  "after": {
   "sha256": "e8edeb97347a9833c93d30d936f12d66431846d7f8f25bb6cab8aa94536f7589",
   "gitBlob": "0ab28f7821872dabffaa372bce287dcffcc18a03"
  },
  "hunks": [
   {
    "at": 180,
    "count": 2,
    "before": [
     "  const raw=checked[path];"
    ]
   }
  ]
 },
 "tests/lua/relic_upgrade_feedback.lua": {
  "before": {
   "sha256": "082de54b3a1fa84cadb6ecb65b9d5ae905fe524acd38505f0325636999de92e0",
   "gitBlob": "448b297b3bfa73b8eff7ffec1fda31b7997d8fcb"
  },
  "after": {
   "sha256": "fdd15b8cfdae7913143618eae39ac72347b3255b61e8fb053418f085add69b45",
   "gitBlob": "e62dae1694698e131d1f0ab3899c7407ffcc34d1"
  },
  "hunks": [
   {
    "at": 7,
    "count": 3,
    "before": [
     " local ctx={self=self,options={},roomMotion={start=function()end}}"
    ]
   }
  ]
 },
 "tests/watcher-actor-boundary.test.mjs": {
  "before": {
   "sha256": "adb0dce04f7f675bb34fb08ae9409bcb740007d40cd2457f13361f3920b8fc4a",
   "gitBlob": "9cf2f4beb97038b213edfc6f5488e353dc4ceb90"
  },
  "after": {
   "sha256": "5d75d861d5df55119b7fa00ce806dbe7003df7060b0fadc2f8a20de8e23c16b7",
   "gitBlob": "ebc3a61b3b0e1e53a23b5c95c2e5e0c1991c4266"
  },
  "hunks": [
   {
    "at": 17,
    "count": 19,
    "before": []
   },
   {
    "at": 84,
    "count": 14,
    "before": [
     " assertActorFocusInventory(Object.keys(raw),read);",
     " const readRenamed=reviewedRenamedStsStyleRead(read);",
     " const releaseInventory=reviewedStsStyleInventory(Object.keys(raw),read);"
    ]
   },
   {
    "at": 109,
    "count": 2,
    "before": [
     " assert.equal(Object.keys(raw).length,releaseInventory.length+10,'complete raw current inventory');",
     " const readPreStyle=actorFocusPreStyleReader(read);"
    ]
   }
  ]
 },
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
},
 "tests/official-background-build.test.mjs": {
  "before": {
   "sha256": "a51d09e84a86428663b134bd0f20281d26a6cb1404d143e40a1b4aed3257f976",
   "gitBlob": "299813c16da5e9b94816321544db50d820208d30"
  },
  "after": {
   "sha256": "024ec67509a2eacc8fa8725cb0f45c980f79152740c898ae01b08db9ade419e9",
   "gitBlob": "6d865bb80d0f6bf4303730fac66448b25ad0b8c3"
  },
  "hunks": [
   {
    "at": 30,
    "count": 22,
    "before": []
   },
   {
    "at": 123,
    "count": 1,
    "before": [
     " const prior=beforeRewardBannerInk(approved);"
    ]
   },
   {
    "at": 127,
    "count": 1,
    "before": [
     " const assertControls=controls=>assert.ok(isDeepStrictEqual(beforeRewardBannerInk(controls),prior),'approved controls/input and entrance groups remain exact apart from explicit empty artwork hosts');"
    ]
   },
   {
    "at": 142,
    "count": 15,
    "before": []
   }
  ]
 },
 "tests/native-ui-theme.test.mjs": {
  "before": {
   "sha256": "4b2e85deee4609f1d82a719ea47e581d6e01fb0dfda4f6a77f8569b3889a3eb3",
   "gitBlob": "8a75183c5699ae1a0ecb690c743792daad1e7f5c"
  },
  "after": {
   "sha256": "49eac3c7e56c2241b2ee8ac91941f94b910f7b3d96065306965c8a9b7cc4ce7f",
   "gitBlob": "4cce9b9ad495f4a086cc69593c85a6daf41d235f"
  },
  "hunks": [
   {
    "at": 45,
    "count": 8,
    "before": [
     "  const veils = [];",
     "  walk(node, control => { if (control.name === 'veil') veils.push(control); });",
     "  assert.equal(veils.length, 34, 'shop, legacy picker and twelve-card forge veils use the supported colour representation');",
     "  for (const veil of veils) {"
    ]
   },
   {
    "at": 122,
    "count": 1,
    "before": []
   },
   {
    "at": 167,
    "count": 2,
    "before": [
     "  // Page/overlay roots still fill the canvas. The reward-return control is",
     "  // a standalone button on the same stage, with its own themed touch region."
    ]
   },
   {
    "at": 171,
    "count": 4,
    "before": [
     "  panels.filter(panel => panel !== rewardReturn).forEach(panel =>"
    ]
   },
   {
    "at": 176,
    "count": 11,
    "before": []
   }
  ]
 },
 "tests/helpers/develop-release-backflow-source.mjs": {
  "before": {
   "sha256": "1ef1001a3f7473408dfe3f4f20933d87797612575179834ea271f2cfec7181f2",
   "gitBlob": "ee4d85d384d36c585216300dbcf4375d90646b17"
  },
  "after": {
   "sha256": "11d963b4cec946627dfdcc246901d49b27ac13072151d9371f7bac935ac2a991",
   "gitBlob": "d0b41dc7108de370d2857c6f62ec6bacf90a15da"
  },
  "hunks": [
   {
    "at": 18,
    "count": 1,
    "before": []
   },
   {
    "at": 580,
    "count": 1,
    "before": [
     " if(path===deckPath)source=beforeReleaseDeckPointer(path,source);"
    ]
   },
   {
    "at": 599,
    "count": 17,
    "before": []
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

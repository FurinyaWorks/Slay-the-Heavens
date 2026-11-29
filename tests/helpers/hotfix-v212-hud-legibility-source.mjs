// Preserve the immutable Release selection views of the merged #1132 HUD fixture.
import {beforeHotfixOuterMetadataIntegratedSource} from './hotfix-v212-outer-metadata-source.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const rows={
 "tests/helpers/integrated-ci-source.mjs": {
  "path": "tests/helpers/integrated-ci-source.mjs",
  "beforeSha256": "9517b42ca5d8db3b4f0522cb4c9105c9cb4a35b05811b4eb3ab45bc922887650",
  "beforeBlob": "60803628ed4e837249eb0e97fa68feaf61491cf3",
  "afterSha256": "1a3378ecfda570694a0cc9e6300f2540b2cb6847b4fbbf003279e4d8b5a4dfeb",
  "afterBlob": "c63a846d45ad8b31e2e756023c055873572382e6",
  "hunks": [
   {
    "at": 57,
    "before": " \"tests/official-assets-runtime.test.mjs\":\"c3a2d41c98153f669ef3ba0acc20a19c6a5a1d1dd400e6bb044bc0fa00ae4299\",",
    "after": " \"tests/official-assets-legibility.test.mjs\":\"4ae08d3eeea9ccf5caffe833078ccba075c81340bb004db8f1a2da1d5bd8d29a\",\n \"tests/official-assets-runtime.test.mjs\":\"c3a2d41c98153f669ef3ba0acc20a19c6a5a1d1dd400e6bb044bc0fa00ae4299\","
   },
   {
    "at": 65,
    "before": " if(digest!==releaseSuccessors[path]&&digest!==releaseSuccessorAliases[path])return source;",
    "after": " if(path==='tests/official-assets-legibility.test.mjs'&&digest===releaseSuccessorAliases[path]&&\n  source!==norm(source)&&source!==norm(source).replaceAll('\\n','\\r\\n'))return source;\n if(digest!==releaseSuccessors[path]&&digest!==releaseSuccessorAliases[path])return source;"
   }
  ]
 },
 "tests/helpers/sts1-menu-ci-source.mjs": {
  "path": "tests/helpers/sts1-menu-ci-source.mjs",
  "beforeSha256": "a370b1c8a3d67472f1d748a7b812b98419a44077208f4fd44c11753f22a4dabe",
  "beforeBlob": "83859daa4b63bf41d324ea0678005bb3e9a4e30c",
  "afterSha256": "3fb641a67d9d088d21845e632a1b8b56954bb1f391b51eb51bc3ea08a68e6d15",
  "afterBlob": "630f7f59dcf6a4fbd62339e90fc5657c9a1737b3",
  "hunks": [
   {
    "at": 0,
    "before": "import {beforeReleaseUiCloseoutSource} from './release-ui-closeout-source.mjs';",
    "after": "import {beforeHotfixHudHistoryHelper} from './hotfix-v212-hud-legibility-source.mjs';\nimport {beforeReleaseUiCloseoutSource} from './release-ui-closeout-source.mjs';"
   },
   {
    "at": 37,
    "before": " return beforeTest(source,Object.hasOwn(selection,path)?selection[path]:null);",
    "after": " return beforeTest(beforeHotfixHudHistoryHelper(path,source),Object.hasOwn(selection,path)?selection[path]:null);"
   }
  ]
 }
};
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
export function beforeHotfixHudHistoryHelper(path,source){
 source=beforeHotfixOuterMetadataIntegratedSource(path,source);
 const row=Object.hasOwn(rows,path)?rows[path]:null;
 if(!row||typeof source!=='string')return source;
 const lf=source.replaceAll('\r\n','\n'),crlf=source!==lf;
 if((crlf&&source!==lf.replaceAll('\n','\r\n'))||lf.includes('\r')||blob(lf)!==row.afterBlob)return source;
 const prior=restoreExactFixtureHunks(row,path,lf);
 assert.equal(blob(prior),row.beforeBlob,'exact Hotfix HUD helper predecessor: '+path);
 return crlf?prior.replaceAll('\n','\r\n'):prior;
}

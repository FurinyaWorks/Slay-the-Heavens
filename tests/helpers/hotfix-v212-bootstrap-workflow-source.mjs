// Pure historical view of the independently verified #1113 workflow edge.
// Live Quality dispatch, Hotfix admission and same-artifact certification never consume it.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const workflow={
 "path": ".github/workflows/quality.yml",
 "beforeSha256": "6e951f39539296339c3ffaaee97d0bdcae4c72e97914ee33fccfb4420fd50adf",
 "beforeBlob": "65f264794f9087e90a030e4031a7bd68be32824a",
 "afterSha256": "83e28969e478387ba838c8e5b9afe705ea574d44e45741d6f4dda690a52697d6",
 "afterBlob": "e7d065f724f82cb630b18ffec9348b7dcb5493db",
 "hunks": [
  {
   "at": 68,
   "before": "        run: node scripts/release-ci.mjs verify-pr\n      - name: Check feature branch history",
   "after": "        run: node scripts/release-ci.mjs verify-pr\n      - name: Require frozen Hotfix Full and formal performance before publication\n        if: github.event_name == 'pull_request' && github.event.pull_request.base.ref == 'master' && startsWith(github.event.pull_request.head.ref, 'hotfix/')\n        env:\n          GH_TOKEN: ${{ github.token }}\n        run: node scripts/release-ci.mjs verify-hotfix-pr\n      - name: Check feature branch history"
  }
 ]
};
const preflight={
 "path": "tests/helpers/fork-preflight-source.mjs",
 "beforeSha256": "de1c52948d7e4acc8daa3beaa1c3d0f100ed7037d1760fec3bd39623de18a472",
 "beforeBlob": "74014f0d6ac6ad1a9a09ff92b5fd0040f0f71cad",
 "afterSha256": "dd41d3538adc8cde67ae64c5686901a3220bad9d321fc58c581035bfb5e90717",
 "afterBlob": "0be2c3c75ded4424dbab280e6938eb26eb665dd2",
 "hunks": [
  {
   "at": 0,
   "before": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixContentPreflightSource,hotfixV212ContentPriorRead} from './hotfix-v212-content-source.mjs';",
   "after": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixBootstrapPreflightSource,beforeHotfixBootstrapWorkflowSource} from './hotfix-v212-bootstrap-workflow-source.mjs';\nimport {beforeHotfixContentPreflightSource,hotfixV212ContentPriorRead} from './hotfix-v212-content-source.mjs';"
  },
  {
   "at": 315,
   "before": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,source))))));\n source=hotfixLegalEvidenceSource(path,source,hotfixLegalRead);",
   "after": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,beforeHotfixBootstrapPreflightSource(path,source)))))));\n source=hotfixLegalEvidenceSource(path,source,hotfixLegalRead);"
  },
  {
   "at": 552,
   "before": " if(Object.hasOwn(Object.prototype,path))return source;\n source=prePosix16ReceiptSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,source))))));\n source=beforeCharacterSelectionSource(path,source);",
   "after": " if(Object.hasOwn(Object.prototype,path))return source;\n if(view==='release-bootstrap')source=beforeHotfixBootstrapWorkflowSource(path,source);\n source=prePosix16ReceiptSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,beforeHotfixBootstrapPreflightSource(path,source)))))));\n source=beforeCharacterSelectionSource(path,source);"
  }
 ]
};
const hash=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
function project(edge,path,source){
 if(path!==edge.path||typeof source!=='string')return source;
 const lf=source.replaceAll('\r\n','\n'),crlf=source!==lf;
 if((crlf&&source!==lf.replaceAll('\n','\r\n'))||lf.includes('\r')||
    hash(lf)!==edge.afterSha256||blob(lf)!==edge.afterBlob)return source;
 const prior=restoreExactFixtureHunks(edge,path,lf);
 assert.equal(hash(prior),edge.beforeSha256,'exact Hotfix workflow predecessor SHA: '+path);
 assert.equal(blob(prior),edge.beforeBlob,'exact Hotfix workflow predecessor Git blob: '+path);
 return crlf?prior.replaceAll('\n','\r\n'):prior;
}
export function beforeHotfixBootstrapWorkflowSource(path,source){
 return project(workflow,path,source);
}
export function beforeHotfixBootstrapPreflightSource(path,source){
 return project(preflight,path,source);
}

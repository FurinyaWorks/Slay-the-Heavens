// Test-only history of the approved #921 card presentation change.
// Current Lua and real card detail run the approved v2.2 regression, never this projection.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const fixture={
 "path": "tests/lua/card_origin_ui.lua",
 "beforeSha256": "d255f40c3e041939d122de4498e39fa0ac2e46957bb1e111abdedad7783ce386",
 "beforeBlob": "9a65e6001cda02a1d5d3b10c0d929ae9eb5a62f0",
 "afterSha256": "5a61eafb3c13af84c93a124ad9dd954c6e942ebe7f4bc0eaae5602d918bdf908",
 "afterBlob": "fdb5dc4c408cd001f61a00da9a53a0965103e8b4",
 "hunks": [
  {
   "at": 16,
   "before": "assert(text:find('\u6c38\u4e45\u5347\u7ea7',1,true) and text:find('\u78e8\u5200\u77f3',1,true),'real deck detail must expose source')\nassert(text:find('\u6253\u51fb\u6807\u7b7e',1,true),'ordinary strike keyword remains discoverable')\nassert(h.deckUI:back());assert(h:closeDeck());assert(same(original,h.run),'origin detail mutated Run')\nassert(h:openRelics());assert(h:closeDeck());assert(same(original,h.run),'inventory inspection mutated Run')",
   "after": "assert(text:find('\u6c38\u4e45\u5347\u7ea7',1,true) and text:find('\u78e8\u5200\u77f3',1,true),'real deck detail must expose source')\nassert(card.cardId=='strike' and not text:find('\u6253\u51fb\u6807\u7b7e',1,true),'ordinary Strike has no independent keyword')\nlocal catalog=h.deckUI.catalog\nlocal strike=F.Combat.cardDefinition({catalog=catalog},card)\nassert(strike.strikeTag and require('abyss_card_keywords').cardTips(catalog.statuses,strike,true,'\u9020\u6210 9 \u70b9\u4f24\u5bb3\u3002')==nil)\nassert(h.deckUI:back());h:update(0)\nlocal bash\nfor _,item in pairs(grid.items)do\n if item:GetChild('face'):GetChild('name').text==F.Presentation.bash.name then bash=item;break end\nend\nassert(assert(bash,'missing Bash in the visible deck'):GetChild('hit').click())\nlocal keyword=p:GetChild('details').text\nassert(p:GetChild('details').visible and keyword:find('\u6613\u4f24',1,true) and keyword:find('50%',1,true),\n    'Bash detail exposes the printed keyword')\nassert(h.deckUI:back())\nassert(h:closeDeck());assert(same(original,h.run),'origin detail mutated Run')\nassert(h:openRelics());assert(h:closeDeck());assert(same(original,h.run),'inventory inspection mutated Run')"
  }
 ]
};
const preflight={
 "path": "tests/helpers/fork-preflight-source.mjs",
 "beforeSha256": "dd41d3538adc8cde67ae64c5686901a3220bad9d321fc58c581035bfb5e90717",
 "beforeBlob": "0be2c3c75ded4424dbab280e6938eb26eb665dd2",
 "afterSha256": "86cdee86bcba4970f3a7014cdd65be989859d12d395cd2d75d1b2e3daf91f0b0",
 "afterBlob": "65739893377cb639c1b2653a2e0d06fbf5ac0844",
 "hunks": [
  {
   "at": 0,
   "before": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixBootstrapPreflightSource,beforeHotfixBootstrapWorkflowSource} from './hotfix-v212-bootstrap-workflow-source.mjs';",
   "after": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixCardOriginFixtureSource,beforeHotfixCardOriginPreflightSource} from './hotfix-v212-card-origin-source.mjs';\nimport {beforeHotfixBootstrapPreflightSource,beforeHotfixBootstrapWorkflowSource} from './hotfix-v212-bootstrap-workflow-source.mjs';"
  },
  {
   "at": 316,
   "before": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,beforeHotfixBootstrapPreflightSource(path,source)))))));\n source=hotfixLegalEvidenceSource(path,source,hotfixLegalRead);",
   "after": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,beforeHotfixBootstrapPreflightSource(path,beforeHotfixCardOriginPreflightSource(path,source))))))));\n source=hotfixLegalEvidenceSource(path,source,hotfixLegalRead);"
  },
  {
   "at": 553,
   "before": " if(Object.hasOwn(Object.prototype,path))return source;\n if(view==='release-bootstrap')source=beforeHotfixBootstrapWorkflowSource(path,source);\n source=prePosix16ReceiptSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,beforeHotfixBootstrapPreflightSource(path,source)))))));\n source=beforeCharacterSelectionSource(path,source);",
   "after": " if(Object.hasOwn(Object.prototype,path))return source;\n if(view==='release-bootstrap')source=beforeHotfixCardOriginFixtureSource(path,beforeHotfixBootstrapWorkflowSource(path,source));\n source=prePosix16ReceiptSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,beforeHotfixBootstrapPreflightSource(path,beforeHotfixCardOriginPreflightSource(path,source))))))));\n source=beforeCharacterSelectionSource(path,source);"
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
 assert.equal(hash(prior),edge.beforeSha256,'exact Hotfix Card Origin predecessor SHA: '+path);
 assert.equal(blob(prior),edge.beforeBlob,'exact Hotfix Card Origin predecessor Git blob: '+path);
 return crlf?prior.replaceAll('\n','\r\n'):prior;
}
export function beforeHotfixCardOriginFixtureSource(path,source){
 return project(fixture,path,source);
}
export function beforeHotfixCardOriginPreflightSource(path,source){
 return project(preflight,path,source);
}

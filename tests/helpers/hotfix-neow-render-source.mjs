import assert from 'node:assert/strict';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

// Only the exact #1105 runtime changes may project into older replay inputs.
const receipts={
 "src/lua/abyss_game_ui_run.lua": {
  "path": "src/lua/abyss_game_ui_run.lua",
  "beforeSha256": "40680051a19d9327566b767fbd23e8f533bc965724367570ddbd5b6d0a2b06f7",
  "beforeBlob": "e441892c09cd64f0d056c082ce8dc40f36376c64",
  "afterSha256": "f3c8eaa469286f2f2fca4972380058842e46f2eb5486f6691f416db62815c32d",
  "afterBlob": "0a734ed880bc7afebb5c9fc182051b5a3a394b4b",
  "hunks": [
   {
    "at": 107,
    "before": "            self.nodeUI.run, self.nodeUI.map = self.run, self.map\n            self.nodeUI:render()\n            if prologuePanel and not self.prologue then prologuePanel:SetVisible(false) end",
    "after": "            self.nodeUI.run, self.nodeUI.map = self.run, self.map\n            if prologuePanel and not self.prologue then prologuePanel:SetVisible(false) end"
   }
  ]
 },
 "src/lua/abyss_node_ui_lifecycle.lua": {
  "path": "src/lua/abyss_node_ui_lifecycle.lua",
  "beforeSha256": "f50661d5cb9e9e3028aca570bcddc7e8b3d7c188fc55abe9bcf7480774d2a8c6",
  "beforeBlob": "087ac4a8c61dca7143622b3f3940847bf97d508a",
  "afterSha256": "d38538f5605b6139682b177ae6a399c153bb87cf16c985e36ecfc4038e342844",
  "afterBlob": "8dcb7f62b8c7bf667f376f7251171b419cd9683e",
  "hunks": [
   {
    "at": 27,
    "before": "function M.install(ctx)\n    function ctx.self:resize(width, height)",
    "after": "function M.install(ctx)\n    local function stagedVisibleEvent(node)\n        return node and node.type == 'event' and stagedEvent(node.event.id)\n    end\n\n    function ctx.self:resize(width, height)"
   },
   {
    "at": 38,
    "before": "        ctx.cancelShop(false)\n        if self.pendingOwner then self:render();return end\n        if self.view and self.view.node and (self.view.node.type=='shop' or ctx.options.enhancedRooms) then self:render() end\n        if self.view and self.view.node and self.view.node.type=='event' and stagedEvent(self.view.node.event.id) then self:render() end\n    end",
    "after": "        ctx.cancelShop(false)\n        local node = self.view and self.view.node\n        if self.pendingOwner or node and (node.type=='shop' or ctx.options.enhancedRooms or stagedVisibleEvent(node)) then\n            self:render()\n        end\n    end"
   },
   {
    "at": 72,
    "before": "\n    end\n\n    local function stagedVisibleEvent(node)\n        return node and node.type == 'event' and stagedEvent(node.event.id)\n    end",
    "after": "\n    end"
   }
  ]
 },
 "tests/helpers/replay-reviewed-selection.mjs": {
  "path": "tests/helpers/replay-reviewed-selection.mjs",
  "beforeSha256": "28df1c87d01c6169666fd9f3f69734bca371c4d15e14b63440f3e3761e049592",
  "beforeBlob": "f33fdea7306c7c65e24e23ff9d50f17808352f39",
  "afterSha256": "52902c9c8e8e52b09bca45791eda6e65f28431705794bd95a71c5533e3dcf9ac",
  "afterBlob": "848b8df682a4f9fb8cbca344796d3834b5f72ee2",
  "hunks": [
   {
    "at": 11,
    "before": "import {reviewedSelectionRead} from './reviewed-selection-current-source.mjs';\nimport {uiEntranceOwns} from './ui-entrance-source.mjs';",
    "after": "import {reviewedSelectionRead} from './reviewed-selection-current-source.mjs';\nimport {readCurrentNeowSource} from './hotfix-neow-render-source.mjs';\nimport {uiEntranceOwns} from './ui-entrance-source.mjs';"
   },
   {
    "at": 30,
    "before": "export function readSelectionProductionOwners(read,readOwner){\n const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead(read,(path,raw)=>{",
    "after": "export function readSelectionProductionOwners(read,readOwner){\n read=readCurrentNeowSource(read);\n const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead(read,(path,raw)=>{"
   }
  ]
 }
};

export function beforeHotfixNeowRender(path,raw){
 const row=Object.hasOwn(receipts,path)?receipts[path]:undefined;
 if(!row)return raw;
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return raw;
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n'))return raw;
 if(!exactSourceMatches(lf,{sha256:row.afterSha256,gitBlob:row.afterBlob}))return raw;
 const prior=restoreExactFixtureHunks(row,path,lf);
 assert(exactSourceMatches(prior,{sha256:row.beforeSha256,gitBlob:row.beforeBlob}),
  'exact previous Neow presentation source: '+path);
 const restored=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(restored):restored;
}

export function readCurrentNeowSource(read){
 return (path,encoding)=>{
  const source=read(path,encoding);
  if(path==='src/lua/abyss_game_ui_run.lua'||path==='src/lua/abyss_node_ui_lifecycle.lua')
   assert.notEqual(beforeHotfixNeowRender(path,source),source,'fresh current production owner: '+path);
  return source;
 };
}

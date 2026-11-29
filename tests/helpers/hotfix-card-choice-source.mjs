import assert from 'node:assert/strict';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {exactSourceMatches} from './source-fingerprint.mjs';

// Authenticate card choice sources before projecting the earlier combat receipts.
const rows={
 'src/lua/abyss_combat.lua': {
  current:{sha256:'9d233ea60d8b522dcfdd8daa8a1c942b2507e7aa155573a531b4c7bd4df8e7ea',gitBlob:'0183de065290ed4aecff45bfea8946e068046268'},
  previous:{sha256:'fdc7dbf7b8425a54b66b58c8b2dcd09cf48b3ae7193ca7d077a4e71f891ee64f',gitBlob:'9f4ab631a2e3d0ea0adcc164a3c30125405502b6'},
  hunks:[
   {at:1156,count:1,before:"-- The existing choice transaction owns generated cards and completion. The\n-- Codex offer module validates its own token without importing action execution.\nlocal function chooseCodex(state,token,choiceIndex)"},
   {at:1171,count:3,before:"    return true"},
   {at:1176,count:3,before:"function M.chooseCard(state,token,uid)\n    local restore=require(\"abyss_snapshot\").capture(state)"},
   {at:1180,count:3,before:"        if state.pendingChoice and state.pendingChoice.op=='codex'then\n            local accepted,why=chooseCodex(state,token,uid)\n            if not accepted then return false,why end\n            local result=require('abyss_action_queue').resume(state,preCardActionHandlers())\n            if result=='pause'or finish(state)then return true end\n            return M.endTurn(state)"},
   {at:1184,count:1,before:"        if state.pendingChoice and state.pendingChoice.op=='toolbox'then"},
   {at:1193,count:1,before:"        if state.actionQueue and state.pendingChoice and state.pendingChoice.op=='discover'then"},
   {at:1200,count:1,before:"        if state.pendingChoice and state.pendingChoice.op=='watcher_final' then"},
   {at:1209,count:4,before:"    if not called then restore(); error(ok,0) end\n    if ok and not state.pendingChoice then Actors.flushCurlUp(state); finish(state) end"},
  ],
 },
 'src/lua/abyss_run.lua': {
  current:{sha256:'b9784aa95b9974dfbf9a6e264dd28ae7177fc3f2c45aa2878b9b7c73398549eb',gitBlob:'f48b89e1a03d025aefa80c9cbc91fcb93a4bf8e6'},
  previous:{sha256:'96755dcea65558ef5f72cd8ae1fd6fb638561b9317504bf4f299eb94da357cfa',gitBlob:'318200de28db3c6f0bcf216b4d77cdd34f9741d5'},
  hunks:[
   {at:497,count:2,before:"    local restore=require('abyss_snapshot').capture(run)"},
   {at:500,count:1,before:"        local accepted,detail=Combat.chooseCard(run.combat,token,uid)"},
   {at:513,count:1,before:"    if not called then restore();error(ok,0)end"},
   {at:515,count:2,before:"    return ok,reason"},
  ],
 },
 'tests/run-choice-transactions.test.mjs': {
  current:{sha256:'1730132f5597631372d2bb46a4147199bc69045b4e77bbd41b5a41ebb0a2e545',gitBlob:'c93bdbb822c852daa69e0374814b661926c4276e'},
  previous:{sha256:'30484d55b078d2199424b2ae56240cb60bc2be492ac72cea276330784f0923fa',gitBlob:'1d605910d4f6b4ce63634b08f5bd83cb610c0cec'},
  hunks:[
   {at:8,count:6,before:""},
  ],
 },
};

function currentChoiceBinding(path,source){
 const row=Object.hasOwn(rows,path)&&rows[path];
 if(!row||typeof source!=='string')return;
 const lf=source.replaceAll('\r\n','\n');
 if((source===lf||source===lf.replaceAll('\n','\r\n'))&&exactSourceMatches(lf,row.current))return {row,lf};
}
export const hotfixCardChoiceIdentity=(path,source)=>currentChoiceBinding(path,source)?.row.current;

export function beforeHotfixCardChoiceSource(path,raw){
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 const binding=currentChoiceBinding(path,source);
 if(!binding||buffered&&!Buffer.from(source).equals(raw))return raw;
 const {row,lf}=binding,lines=lf.split('\n');
 const hunks=row.hunks.map(({at,count,before})=>({at,before,after:lines.slice(at,at+count).join('\n')}));
 const prior=restoreExactFixtureHunks({path,beforeSha256:row.previous.sha256,afterSha256:row.current.sha256,hunks},path,lf);
 assert(exactSourceMatches(prior,row.previous),'exact prior card choice source: '+path);
 const output=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(output):output;
}

export function readCurrentCardChoiceSource(path,raw){
 const prior=beforeHotfixCardChoiceSource(path,raw);
 if(Object.hasOwn(rows,path))assert.notEqual(prior,raw,'fresh current production owner: '+path);
 return prior;
}

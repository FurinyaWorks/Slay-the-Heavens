import assert from 'node:assert/strict';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

export const bgmResumeReceipt={
 path:'src/lua/abyss_bgm.lua',
 before:{sha256:'adcc610892b2c068e2c37a0f067080ec44e3b233e78d7799ac9371e1ddce39ec',gitBlob:'c18e9e1cbcaa7de65ca408848f5077ba7e7c74be'},
 after:{sha256:'58617789ab7acc8dc13f48696aaa24eef7dd73ffcf62fc910da869ac4ebcaee8',gitBlob:'537f1ff6d80aecefcf62ff59802cdbd71258e0e9'},
 hunks:[
  {at:8,before:[
   '    -- Rule state may already be terminal while hit/death feedback is still visible.',
   '    if busy then return previous or "battle" end',
   '    if mode == "victory" or mode == "defeat" then return mode end',
   '    if run and run.phase == "combat" then',
   '        local kind = run.nodeFlow and run.nodeFlow.type',
  ].join('\n'),after:[
   '    -- A title pause sends STOP. On resume, use the encounter even when',
   '    -- the rule state has already advanced past combat during feedback.',
   '    if busy and previous and previous ~= "stop" then return previous end',
   '    if not busy and (mode == "victory" or mode == "defeat") then return mode end',
   '    if busy or (run and run.phase == "combat") then',
   '        local kind = run and run.nodeFlow and run.nodeFlow.type',
  ].join('\n')},
  {at:20,before:'    local self = {}\n    function self:update(cue)',after:'    local player = {}\n    function player:update(cue)'},
  {at:29,before:'    return self',after:'    return player'},
 ],
};

export function beforeHotfixBgmResume(path,source){
 const {path:owner,before,after,hunks}=bgmResumeReceipt;
 if(path!==owner||typeof source!=='string')return source;
 const normalized=source.replaceAll('\r\n','\n');
 if((source!==normalized&&source!==normalized.replaceAll('\n','\r\n'))||!exactSourceMatches(normalized,after))return source;
 const prior=restoreExactFixtureHunks({path,beforeSha256:before.sha256,afterSha256:after.sha256,hunks},path,normalized);
 assert(exactSourceMatches(prior,before),'exact historical BGM source: '+path);
 return source===normalized?prior:prior.replaceAll('\n','\r\n');
}

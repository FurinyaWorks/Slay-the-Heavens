import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {installLuaGraphObserver} from './lua-graph-observer.mjs';
const require=createRequire(import.meta.url);
const {lua,lauxlib,lualib,to_luastring,to_jsstring}=require('fengari');
const L=lauxlib.luaL_newstate();lualib.luaL_openlibs(L);
installLuaGraphObserver(L,'VISIBILITY_STATE',(label,graph)=>console.log('VISIBILITY_GRAPH '+graph));
const baseline=process.argv[2]==='before';
const timed=process.argv[3]==='--timed';
if(process.argv[3]&&!timed)throw Error('unexpected mode');
if(!baseline&&process.argv[2]!=='after')throw Error('expected before or after');
const execute=source=>{if(lauxlib.luaL_dostring(L,to_luastring(source))!==lua.LUA_OK)throw Error(to_jsstring(lua.lua_tostring(L,-1)));};
// Test-only Lua literal; fixed-width UTF-8 byte escapes preserve source bytes,
// including CRLF, without importing the data builder or its source loaders.
function luaString(value){
 const bytes=Buffer.from(value,'utf8');
 if(bytes.toString('utf8')!==value)throw Error('Lua fixture source is not well-formed UTF-8');
 return '"'+Array.from(bytes,byte=>byte>=32&&byte<=126&&byte!==34&&byte!==92
  ?String.fromCharCode(byte):'\\'+String(byte).padStart(3,'0')).join('')+'"';
}
const actorPath='src/lua/abyss_battle_render_actors.lua';
const source=readFileSync(actorPath,'utf8');
let sampledSource=source;
if(baseline){
 // Authenticate the original archival snapshot, but do not execute its obsolete
 // battle ports. Both samples run current production except for one cache hit.
 const before=readFileSync('tests/fixtures/intent-visibility/before.lua','utf8');
 if(createHash('sha256').update(before.replaceAll('\r\n','\n')).digest('hex')!=='f535f2d14b15e8af3fe49bf3e3af45900b4cae4fcc8f8ccb29a407cf6fdcc6d9')throw Error('baseline source identity changed');
 const gate='    if saved and saved.binding==binding and saved.value==value and control.alive~=false then return end';
 if(source.split(gate).length!==2)throw Error('integrated intent-visibility cache guard changed');
 sampledSource=source.replace(gate,'    -- Baseline: always submit the native visibility write.');
}
execute(`package.preload.abyss_battle_render_actors=assert(load(${luaString(sampledSource)},'@${actorPath}'))`);
console.log('VISIBILITY_SOURCE '+createHash('sha256').update(sampledSource).digest('hex'));
const fixture=readFileSync('tests/lua/support/game_ui_fixture.lua','utf8');
const needle='return NativeContract.control(self,spec)';if(fixture.split(needle).length!==2)throw Error('fixture anchor changed');
lua.lua_pushstring(L,to_luastring(fixture.replace(needle,'ABYSS_HOST_CONTROL(self); '+needle)));lua.lua_setglobal(L,to_luastring('BASELINE_FIXTURE'));
const rows=[];let previous=[0,0,0,0,0],previousVisibility=[0,0];
function countAt(state,index,key){lua.lua_getfield(state,index,to_luastring(key));const value=lua.lua_tonumber(state,-1);lua.lua_pop(state,1);return value;}
lua.lua_pushjsfunction(L,state=>{
 const current=previous.map((_,i)=>lua.lua_tonumber(state,i+2));
 const visibility=[countAt(state,7,'SetVisible'),countAt(state,8,'visible')];
 rows.push({phase:to_jsstring(lua.lua_tostring(state,1)),counts:current.map((value,i)=>value-previous[i]),
  visibility:visibility.map((value,i)=>value-previousVisibility[i])});
 previous=current;previousVisibility=visibility;return 0;
});lua.lua_setglobal(L,to_luastring('BASELINE_MARK'));
const observerSource=readFileSync('scripts/runtime-baseline/observer.lua','utf8');
const observerAnchor='for k in pairs(fields)do';
if(observerSource.split(observerAnchor).length!==2)throw Error('observer graph instrumentation anchor changed');
const observer=observerSource.replace(observerAnchor,`VISIBILITY_STATE_CONTROL(control,fields)\n ${observerAnchor}`);
const hostSource=readFileSync('scripts/runtime-baseline/host.lua','utf8');
const hostAnchor="local observe=dofile('scripts/runtime-baseline/observer.lua')";
if(hostSource.split(hostAnchor).length!==2)throw Error('Host observer injection anchor changed');
// The injected Lua may contain dollar-quote pattern suffixes; never let JS expand them.
let host=hostSource.replace(hostAnchor,()=>`local observe=assert(load(${luaString(observer)},'@visibility-observer'))()`);
// Compare every reachable final Host/run/native field, aliases and metatables.
if(!timed)host+="\nVISIBILITY_STATE_WRITE({host=host,root=root},'final')\n";
execute(host);
console.log('VISIBILITY_COUNTS '+JSON.stringify(rows));

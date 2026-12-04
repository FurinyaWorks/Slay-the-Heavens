import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
const require=createRequire(import.meta.url);
const {lua,lauxlib,lualib,to_luastring,to_jsstring}=require('fengari');
const L=lauxlib.luaL_newstate();lualib.luaL_openlibs(L);
const generated=process.argv[2];
const runtime=process.argv[3]==='gil-native-readback' ? JSON.parse(readFileSync(join(generated, 'performance-readback.json'))) : null;
let artFeatures;
if(runtime){
 lua.lua_pushboolean(L,true);
 lua.lua_setglobal(L,to_luastring('BASELINE_GIL'));
 lua.lua_pushjsfunction(L,state=>{
  artFeatures={};
  for(const key of ['cards','menuBackground','selectionAvatar','battlePortrait','monsters']){
   lua.lua_getfield(state,1,to_luastring(key));
   if(lua.lua_type(state,-1)!==lua.LUA_TBOOLEAN)throw Error('Missing packaged art flag: '+key);
   artFeatures[key]=lua.lua_toboolean(state,-1);lua.lua_pop(state,1);
  }
  return 0;
 });
 lua.lua_setglobal(L,to_luastring('BASELINE_ART_FEATURES'));
}
if(generated){
 lua.lua_pushstring(L,to_luastring(generated.replaceAll('\\','/')));
 lua.lua_setglobal(L,to_luastring('BASELINE_GENERATED'));
}
const sceneMode=process.argv.at(-1);
// The published arm mounts the shared worker over its older read-only checkout.
// Candidate expectations come from the formal controller without new imports.
const expectedScene=/^--act2-candidate=(0|[1-9]\d{0,5})$/.exec(sceneMode);
if(sceneMode.startsWith('--act2-candidate')&&!expectedScene)throw Error('invalid approved Act II scene slot count');
if(generated&&(sceneMode==='--act2'||expectedScene)){
 lua.lua_pushboolean(L,true);
 lua.lua_setglobal(L,to_luastring('BASELINE_ACT2'));
 if(expectedScene){
  lua.lua_pushinteger(L,Number(expectedScene[1]));
  lua.lua_setglobal(L,to_luastring('BASELINE_ACT2_EXPECTED_SLOTS'));
 }
}
const rows=[];let previous=performance.now(),before=[0,0,0,0,0];
let beforeMethods={},beforeProperties={};
const liveEventsPath=process.argv.find(arg=>arg.startsWith('--live-events='))?.slice('--live-events='.length);
const liveEvents=liveEventsPath ? [] : null;
let frame=0;
if(liveEvents){
 lua.lua_pushjsfunction(L,()=>{frame++;return 0;});
 lua.lua_setglobal(L,to_luastring('BASELINE_LIVE_FRAME'));
 lua.lua_pushjsfunction(L,state=>{
  liveEvents.push([
   lua.lua_toboolean(state,1)?'create':'release',lua.lua_tonumber(state,2),
   lua.lua_tonumber(state,3),to_jsstring(lua.lua_tostring(state,4)),rows.length,frame,
  ]);
  return 0;
 });
 lua.lua_setglobal(L,to_luastring('BASELINE_LIVE_EVENT'));
}
function histogram(state,index){
 const result={};lua.lua_pushnil(state);
 while(lua.lua_next(state,index)!==0){
  const key=to_jsstring(lua.lua_tostring(state,-2));
  Object.defineProperty(result,key,{value:lua.lua_tonumber(state,-1),enumerable:true});lua.lua_pop(state,1);
 }
 return result;
}
const delta=(current,previous)=>Object.fromEntries(Object.entries(current).map(([key,value])=>[key,value-(Object.hasOwn(previous,key)?previous[key]:0)]).filter(([,value])=>value!==0));
const keys=['requireCalls','moduleLoads','nativeCalls','propertyWrites','snapshots'];
lua.lua_pushjsfunction(L,state=>{
 const now=performance.now(),label=to_jsstring(lua.lua_tostring(state,1));
 const current=keys.map((_,i)=>lua.lua_tonumber(state,i+2));
 const methods=histogram(state,7),properties=histogram(state,8);
 rows.push({phase:label,elapsedMs:now-previous,...Object.fromEntries(keys.map((key,i)=>[key,current[i]-before[i]])),nativeMethods:delta(methods,beforeMethods),propertyNames:delta(properties,beforeProperties),memory:process.memoryUsage()});
 previous=now;before=current;beforeMethods=methods;beforeProperties=properties;return 0;
});
lua.lua_setglobal(L,to_luastring('BASELINE_MARK'));
let fixture=readFileSync('tests/lua/support/game_ui_fixture.lua','utf8');
if(liveEvents){
 const release='engineAlive[control]=false';
 if(fixture.split(release).length!==2)throw Error('Host release instrumentation anchor changed');
 fixture=fixture.replace(release,release+';ABYSS_HOST_REMOVED(control)');
}
const needle='return NativeContract.control(self,spec)';
if(fixture.split(needle).length!==2)throw Error('Host instrumentation anchor changed');
lua.lua_pushstring(L,to_luastring(fixture.replace(needle, 'local control=NativeContract.control(self,spec); ABYSS_HOST_CONTROL(control,spec); return control')));
lua.lua_setglobal(L,to_luastring('BASELINE_FIXTURE'));
const code=readFileSync(new URL('./host.lua',import.meta.url),'utf8');
if(lauxlib.luaL_dostring(L,to_luastring(code))!==lua.LUA_OK)throw Error(to_jsstring(lua.lua_tostring(L,-1)));
if(runtime&&!artFeatures)throw Error('Packaged production entry did not report its live art flags');
if(liveEvents){
 const active=new Set();
 let nextEvent=0,peak=0,totalCreated=0,totalReleased=0;
 const phases=rows.map(({phase},index)=>{
  let created=0,released=0,phasePeak=active.size;
  while(liveEvents[nextEvent]?.[4]===index){
   const [operation,id]=liveEvents[nextEvent++];
   if(operation==='create'){
    assert(!active.has(id),'repeated allocation event');
    active.add(id);created++;
   }else{
    assert(active.delete(id),'release lacked a live allocation');
    released++;
   }
   phasePeak=Math.max(phasePeak,active.size);
  }
  totalCreated+=created;totalReleased+=released;peak=Math.max(peak,phasePeak);
  return {phase,created,released,endingLive:active.size,peak:phasePeak};
 });
 assert.equal(nextEvent,liveEvents.length,'allocation event missing a phase');
 if(generated)assert.equal(active.size,0,'production Host destroyed its canvas with live controls');
 const digest=file=>createHash('sha256').update(readFileSync(join(generated,file))).digest('hex');
 const source=runtime??(generated&&{
  kind:'generated-template-host',layoutSha256:digest('game-ui.json'),templateSha256:digest('game-ui-templates.json')
 });
 writeFileSync(liveEventsPath,JSON.stringify({
  scope:'offline-fengari-confirmed-control-events',source:source??null,
  fields:['operation','controlId','parentId','name','phaseEndIndex','frame'],
  peak,totalCreated,totalReleased,endingLive:active.size,phases,events:liveEvents
 })+'\n',{flag:'wx'});
}
console.log('RUNTIME_BASELINE_JSON '+JSON.stringify({rows,maxRssKiB:process.resourceUsage().maxRSS,
 ...(runtime&&{runtime,artFeatures})}));

import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildLuaData,luaString} from '../scripts/build-lua-data.mjs';
import {buildUI} from '../scripts/build-ui.mjs';
test('selecting a card updates focus without repainting the hand',()=>{
 const r=runLua('tests/lua/support/hotfix_aud02_hand_selection.lua');
 assert.equal(r.status,0,r.stdout+r.stderr);
 assert.match(r.stdout,/HOTFIX_AUD02_PASS/);
});
test('held cards read on their own face with only genuine keywords and owned release',()=>{
 const r=runLua('tests/lua/r2_hand_help.lua');
 assert.equal(r.status,0,r.stdout+r.stderr);
 assert.match(r.stdout,/R2_HAND_HELP_PASS/);
});

test('release catalogue fits complete printed and combat text across shared default faces',()=>{
 const r=runLua('tests/lua/card_body_catalog.lua',{timeout:120000});
 assert.equal(r.status,0,r.stdout+r.stderr);
 assert.match(r.stdout,/CARD_BODY_CATALOG_PASS 368 cards, 2944 versions, 9568 face checks/);
});

test('true overflow uses the existing large card and owns its closing touch',()=>{
 const r=runLua('tests/lua/card_body_focus.lua');
 assert.equal(r.status,0,r.stdout+r.stderr);
 assert.match(r.stdout,/CARD_BODY_FOCUS_PASS/);
});

test('default and official generated card help preserve local focus, fallback and native ownership',async t=>{
 const out=mkdtempSync(join(tmpdir(),'abyss-detail-focus-'));t.after(()=>rmSync(out,{recursive:true,force:true}));
 buildLuaData('data',join(out,'abyss_data.lua'));buildUI(out,undefined,{officialAssets:true,nativePageLifecycle:true});
 const preloads=readdirSync(out).filter(name=>name.endsWith('.lua')).map(name=>
  `package.preload[${luaString(name.slice(0,-4))}]=assert(loadfile(${luaString(join(out,name).replaceAll('\\','/'))}))`).join('\n');
 const entry=join(out,'verify.lua');
 const groups=[['current-help','stale-info','cache-fallback','selection-fallback','native-face-fallback'],
  ['potion-cancel','reentry-lookup','reentry-pose','reentry-pose-restore'],
  ['reentry-focus','reentry-run','reentry-close','native-error']];
 const mobile=['mobile-open-pose','mobile-lookup-run','mobile-close-pose','mobile-close-panel','mobile-close-lookup'];
 // Bound each VM's added native hosts without changing heap or timeout guards.
 for(const profile of ['default','official'])for(const names of profile==='official'?[...groups,mobile]:groups){
  const generated=profile==='official'?`${preloads}\nassert(require('abyss_theme').presentationProfile=='official-assets-first')`
   :"assert(require('abyss_theme').presentationProfile~='official-assets-first')";
  const cases=`{${names.map(name=>`[${luaString(name)}]=true`).join(',')}}`;
  writeFileSync(entry,`${generated}\nABYSS_DETAIL_CASES=${cases}\ndofile('tests/lua/support/hotfix_detail_reentry.lua')`);
  const r=runLua(entry,{timeout:60000});assert.equal(r.status,0,r.stdout+r.stderr);
  for(const name of names)assert.match(r.stdout,new RegExp(`DETAIL_FOCUS_PASS ${name}(?:\\r?\\n|$)`));
 }
 const mutants=[
  ['stale help permission','abyss_battle_card_layout','if reader and not helpOwnsHover(reader,slot) then return false end','',
   'stale-info',/old help capability changed the new reader/],
  ['unguarded initial pose','abyss_battle_card_layout','local function placeCard(box, count, index, selected, measureOnly,current)',
   'local function placeCard(box, count, index, selected, measureOnly,current) current=nil','reentry-pose',/obsolete focus overwrote the newer card pose/],
  ['unguarded geometry restore','abyss_battle_card_view','local function writeHandValues(box,hit,v,current)',
   'local function writeHandValues(box,hit,v,current) current=nil','reentry-pose-restore',/obsolete focus rewrote the newer hand geometry/],
  ['unguarded default frame lookup','abyss_card_skin','function M.paintFocus(box,definition,selected,tint,current)',
   'function M.paintFocus(box,definition,selected,tint,current) current=nil','reentry-focus',/obsolete focus recoloured the newer card frame/,'default'],
 ];
 for(const [name,module,anchor,replacement,selected,failure,profile]of mutants)await t.test(`negative control: ${name}`,()=>{
  const source=readFileSync(`src/lua/${module}.lua`,'utf8').replaceAll('\r\n','\n');assert.equal(source.split(anchor).length,2);
  const generated=profile==='default'?"assert(require('abyss_theme').presentationProfile~='official-assets-first')":preloads;
  writeFileSync(entry,`${generated}\npackage.preload[${luaString(module)}]=assert(load(${luaString(source.replace(anchor,replacement))},'@detail-focus-mutant'))\nABYSS_DETAIL_CASE=${luaString(selected)};dofile('tests/lua/support/hotfix_detail_reentry.lua')`);
  const result=runLua(entry,{timeout:60000});assert.notEqual(result.status,0,'mutant survived');assert.match(result.stdout+result.stderr,failure);
 });
});

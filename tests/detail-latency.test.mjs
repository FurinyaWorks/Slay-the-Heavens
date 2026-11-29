import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runLua} from '../scripts/test-lua.mjs';
import {buildLuaData,luaString} from '../scripts/build-lua-data.mjs';
import {buildUI} from '../scripts/build-ui.mjs';
import {bindCardQuality,cardQualityBindingSource} from '../scripts/card-quality-templates.mjs';
import {bindPageMaterials,pageMaterialBindingSource} from '../scripts/page-material-templates.mjs';
test('detail routes reuse controls while preserving fresh data and input isolation',t=>{
 const out=mkdtempSync(join(tmpdir(),'abyss-detail-original-'));t.after(()=>rmSync(out,{recursive:true,force:true}));
 const entry=join(out,'verify.lua');writeFileSync(entry,"ABYSS_DETAIL_CASE='original';dofile('tests/lua/detail_latency.lua')");
 const r=runLua(entry);
 assert.equal(r.status,0,r.stdout+r.stderr);
 assert.match(r.stdout,/DETAIL_LATENCY_PASS/);
});
test('default and official generated card help preserve local focus, fallback and native ownership',async t=>{
 const out=mkdtempSync(join(tmpdir(),'abyss-detail-focus-'));t.after(()=>rmSync(out,{recursive:true,force:true}));
 buildLuaData('data',join(out,'abyss_data.lua'));buildUI(out,undefined,{officialAssets:true,nativePageLifecycle:true});
 const preloads=readdirSync(out).filter(name=>name.endsWith('.lua')).map(name=>
  `package.preload[${luaString(name.slice(0,-4))}]=assert(loadfile(${luaString(join(out,name).replaceAll('\\','/'))}))`).join('\n');
 const entry=join(out,'verify.lua');
 const groups=[['original','current-help','stale-info','cache-fallback','selection-fallback','native-face-fallback'],
  ['potion-cancel','reentry-lookup','reentry-pose','reentry-pose-restore'],
  ['reentry-focus','reentry-run','reentry-close','native-error']];
 const mobile=['mobile-open-pose','mobile-lookup-run','mobile-close-pose','mobile-close-panel','mobile-close-lookup'];
 // Bound each VM's added native hosts without changing heap or timeout guards.
 for(const profile of ['default','official'])for(const names of profile==='official'?[...groups,mobile]:groups){
  const generated=profile==='official'?`${preloads}\nassert(require('abyss_theme').presentationProfile=='official-assets-first')`
   :"assert(require('abyss_theme').presentationProfile~='official-assets-first')";
  const cases=`{${names.map(name=>`[${luaString(name)}]=true`).join(',')}}`;
  writeFileSync(entry,`${generated}\nABYSS_DETAIL_CASES=${cases}\ndofile('tests/lua/detail_latency.lua')`);
  const r=runLua(entry,{timeout:60000});assert.equal(r.status,0,r.stdout+r.stderr);
  for(const name of names)assert.match(r.stdout,new RegExp(name==='original'?'DETAIL_LATENCY_PASS':`DETAIL_FOCUS_PASS ${name}(?:\\r?\\n|$)`));
 }
 const quality=join(out,'quality');
 buildLuaData('data',join(quality,'abyss_data.lua'));
 buildUI(quality,undefined,{officialAssets:true,nativePageLifecycle:true,refinedReleaseMonsterArt:true});
 const templates=JSON.parse(readFileSync(join(quality,'game-ui-templates.json'),'utf8'));
 const ids=Object.fromEntries(templates.map((tree,i)=>[tree.name,i+1]));
 writeFileSync(join(quality,'abyss_card_quality_binding.lua'),cardQualityBindingSource(bindCardQuality(ids,Object.values(ids),templates)));
 writeFileSync(join(quality,'abyss_page_material_binding.lua'),pageMaterialBindingSource(bindPageMaterials(ids,Object.values(ids),templates)));
 const qualityPreloads=readdirSync(quality).filter(name=>name.endsWith('.lua')).map(name=>
  `package.preload[${luaString(name.slice(0,-4))}]=assert(loadfile(${luaString(join(quality,name).replaceAll('\\','/'))}))`).join('\n');
 for(const tier of ['A','B','C']){
  const names=['current-help','stale-info','native-face-fallback',...(tier==='A'?[]:['mobile-open-pose','mobile-lookup-run','mobile-close-pose'])];
  const cases=`{${names.map(name=>`[${luaString(name)}]=true`).join(',')}}`;
  writeFileSync(entry,`${qualityPreloads}\nABYSS_DETAIL_TIER=${luaString(tier)};ABYSS_DETAIL_CASES=${cases}\ndofile('tests/lua/detail_latency.lua')`);
  const r=runLua(entry,{timeout:60000});assert.equal(r.status,0,r.stdout+r.stderr);
  assert.match(r.stdout,new RegExp(`DETAIL_QUALITY_READY ${tier}`));
  for(const name of names)assert.match(r.stdout,new RegExp(`DETAIL_FOCUS_PASS ${name}(?:\\r?\\n|$)`));
 }
 const mutants=[
  ['stale help permission','abyss_battle_card_layout','if reader and not helpOwnsHover(reader,slot) then return false end','',
   'stale-info',/old help capability changed the new reader/],
  ['unguarded initial pose','abyss_battle_card_layout','local function placeCard(box, count, index, selected,current)',
   'local function placeCard(box, count, index, selected,current) current=nil','reentry-pose',/obsolete focus overwrote the newer card pose/],
  ['unguarded geometry restore','abyss_battle_card_view','local function writeHandValues(box,hit,v,current)',
   'local function writeHandValues(box,hit,v,current) current=nil','reentry-pose-restore',/obsolete focus rewrote the newer hand geometry/],
  ['unguarded default frame lookup','abyss_card_skin','function M.paintFocus(box,definition,selected,tint,current)',
   'function M.paintFocus(box,definition,selected,tint,current) current=nil','reentry-focus',/obsolete focus recoloured the newer card frame/,'default'],
 ];
 for(const [name,module,anchor,replacement,selected,failure,profile]of mutants)await t.test(`negative control: ${name}`,()=>{
  const source=readFileSync(`src/lua/${module}.lua`,'utf8').replaceAll('\r\n','\n');assert.equal(source.split(anchor).length,2);
  const generated=profile==='default'?"assert(require('abyss_theme').presentationProfile~='official-assets-first')":preloads;
  writeFileSync(entry,`${generated}\npackage.preload[${luaString(module)}]=assert(load(${luaString(source.replace(anchor,replacement))},'@detail-focus-mutant'))\nABYSS_DETAIL_CASE=${luaString(selected)};dofile('tests/lua/detail_latency.lua')`);
  const result=runLua(entry,{timeout:60000});assert.notEqual(result.status,0,'mutant survived');assert.match(result.stdout+result.stderr,failure);
 });
});

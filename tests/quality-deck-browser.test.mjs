import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {buildUI,assertNativeUiCapacity} from '../scripts/build-ui.mjs';
import {buildUiTheme} from '../scripts/build-ui-theme.mjs';
import {buildLuaData,toLua} from '../scripts/build-lua-data.mjs';
import {cardTierGeometry} from '../scripts/sts-card-reference-profile.mjs';
import {qualityBrowserTemplates,deckBrowserParts} from '../scripts/deck-ui-layout.mjs';
const count=n=>1+(n.children??[]).reduce((sum,c)=>sum+count(c),0);
test('the six-stage deck pool retires the actual native card roots and preserves pages through tier changes',t=>{
  const dir=mkdtempSync(join(tmpdir(),'quality-deck-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  buildUI(dir,undefined,{officialAssets:true,nativePageLifecycle:true});
  buildLuaData('data',join(dir,'abyss_data.lua'));
  const themeFile=join(dir,'official-assets-theme.json'),theme=JSON.parse(readFileSync(themeFile));
  theme.officialAssets.stsCardReference.geometryByTier=Object.fromEntries(['A','B','C'].map(k=>[k,cardTierGeometry(k)]));
  writeFileSync(themeFile,JSON.stringify(theme));buildUiTheme(themeFile,'data',join(dir,'abyss_theme.lua'));
  const built=JSON.parse(readFileSync(join(dir,'game-ui-templates.json')));
  const pile=built.find(t=>t.name==='AbyssBattlePileCard'),shellCount=count(pile);
  const {templates,partsByTier}=qualityBrowserTemplates(pile,theme);
  const byName=Object.fromEntries(templates.map(t=>[t.name,t]));
  assert.equal(templates.length,11);
  const counts={};
  for(const [key,parts]of Object.entries(partsByTier)){
    assert.deepEqual(parts.map(p=>p.role),deckBrowserParts.map(p=>p.name));
    assert.equal(count(byName[parts[4].name]),1,'batch2 retains its empty native handle');
    counts[key]=shellCount+parts.reduce((n,p)=>n+count(byName[p.name]),0);
  }
  assert.deepEqual(counts,{A:220,B:130,C:95});
  for(const node of [pile,...templates]){assertNativeUiCapacity(node);assert(count(node)<=72);}
  writeFileSync(join(dir,'quality_specs.lua'),'return '+toLua({byName,partsByTier,counts}));
  const require=createRequire(import.meta.url);
  const code='package.path='+toLua(dir.replaceAll('\\','/')+'/?.lua;src/lua/?.lua;')+'..package.path;dofile('+toLua(resolve('tests/helpers/quality-deck-browser.lua').replaceAll('\\','/'))+')';
  const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',code],{encoding:'utf8',timeout:60000});
  assert.equal(result.status,0,result.stdout+result.stderr+String(result.error??''));assert.match(result.stdout,/QUALITY_DECK_BROWSER_VERIFIED/);
});

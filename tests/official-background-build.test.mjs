import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {gameLayout} from '../scripts/game-ui-layout.mjs';
import {anchorBattlePeriphery} from '../scripts/viewport-layout.mjs';
import {buildUI} from '../scripts/build-ui.mjs';
import {nativeTheme} from '../scripts/native-ui-theme.mjs';
import {applyV25RewardLayout} from '../scripts/v25-node-layout.mjs';
import {sourceInputs} from '../scripts/build-native-candidate.mjs';
import {writeBackgroundModule} from '../scripts/official-background.mjs';
import {createOptInArtFixture} from './helpers/opt-in-art-fixture.mjs';

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Accept only the two approved menu-exterior plates, not arbitrary artwork drift.
function removeMenuEdgePlates(controls) {
 const visit=node=>[node,...(node.children??[]).flatMap(visit)];
 const edges=controls.flatMap(visit).filter(n=>/^sceneEdge/.test(n.name));
 const menu=controls.find(n=>n.name==='menuPanel');assert(menu);
 const scene=menu.children.findIndex(n=>n.name==='lowpolyScene');assert(scene>=0);
 const expected=['sceneEdgeLeft','sceneEdgeRight'].map((name,i)=>({name,kind:'image',
  position:[i?840:-840,0],size:[400,720],image:100001,colour:'#0F1117'}));
 assert.deepEqual(edges,expected,'exact edge identity, geometry, colour and no input fields');
 assert.deepEqual(menu.children.slice(scene+1,scene+3),expected,'edges belong immediately after menu scene');
 assert.equal(menu.children[scene+3]?.name,'lowpolyVeil','edges must remain below veil and content');
 menu.children.splice(scene+1,2);
}

// Check the #1080 preview additions (including the repaired 40-unit relic
// title) before stripping only those four subtrees for the historical oracle.
function beforeEventPreviewHosts(controls) {
 const prior=structuredClone(controls);
 const one=(nodes,name)=>{const hits=nodes.filter(node=>node.name===name);assert.equal(hits.length,1,name);return hits[0];};
 const nodes=one(prior,'nodePanel').children;
 const events=one(nodes,'eventView').children;
 const remove=(list,name,previous,next,expected)=>{
  const host=one(list,name), index=list.indexOf(host);
  assert.equal(list[index-1]?.name,previous,name+' previous layer');
  assert.equal(list[index+1]?.name,next,name+' next layer');
  assert.equal(digest(host),expected,name+' must keep exact geometry, content and input');
  list.splice(index,1);
 };
 const keyword='29877e460a626a2e99393dec911b61c63ee0c810731de40085586c1c2d3236c7';
 remove(prior,'cardKeywordTip','choicePanel','prologuePanel',keyword);
 remove(nodes,'cardKeywordTip','merchant','back',keyword);
 remove(events,'previewRelic','previewCard',undefined,'4c256a26ad409b9f112e05573ea0ca3f85e1e69ce5078cf1b9a8eed87593df74');
 remove(events,'previewCard','option4',undefined,'e8480e65c46d1cdde618ace6ba585df7541bee649814c5cc9336094bbb418e13');
 return prior;
}

// Keep the archived full-tree oracle while checking the two approved #1066
// title inks before their test-only inverse. All other values remain live.
const rewardTitles=[['rewardList','#ECE6DA'],['rewardStage','#F5D79A']];
const currentTitleInk={colour:'#E6E6E6',outline:true,outlineColour:'#333333',outlineOpacity:1};
function rewardTitle(controls,host) {
 const one=(nodes,name)=>{const hits=nodes.filter(node=>node.name===name);assert.equal(hits.length,1,name);return hits[0];};
 return one(one(one(controls,'battlePanel').children,host).children,'title');
}
function beforeRewardBannerInk(controls) {
 const prior=structuredClone(controls);
 for(const [host,colour] of rewardTitles) {
  const node=rewardTitle(prior,host);assert.equal(node.kind,'text',host);
  for(const [key,value] of Object.entries(currentTitleInk))
   assert.equal(node.text[key],value,host+'/'+key);
  node.text.colour=colour;
  for(const key of ['outline','outlineColour','outlineOpacity'])delete node.text[key];
 }
 return prior;
}

test('real UI build registers one shared hidden background host and one native image template without moving controls',t=>{
 const dir=mkdtempSync(join(tmpdir(),'abyss-background-build-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 buildUI(dir,undefined,{artFeatures:{menuBackground:true,monsters:true}});
 const layout=JSON.parse(readFileSync(join(dir,'game-ui.json'))), stage=layout.controls.find(c=>c.name==='stage');
 const hosts=stage.children.filter(c=>c.name==='officialBackground');
 assert.equal(hosts.length,1,'one actual background host must be registered');
 assert.equal(stage.children[0],hosts[0]);assert.equal(hosts[0].visible,false);assert.deepEqual(hosts[0].size,[480,270]);
 const templates=JSON.parse(readFileSync(join(dir,'game-ui-templates.json')));
 const images=templates.filter(t=>t.name==='AbyssOfficialBackgroundImage');assert.equal(images.length,1);
 assert.equal(images[0].kind,'image');assert.equal(images[0].image,100001);
 assert.equal(images[0].mask,undefined,'native reader omits disabled masks; retain canonical default-off template');
 const descendants=node=>[node,...(node.children??node.controls??[]).flatMap(descendants)];
 const monsterHosts=descendants(stage).filter(n=>/^monsterArt(?:[2-5])?$/.test(n.name));
 assert.equal(monsterHosts.length,0,'dynamic actor art must not leave fixed scene pools');
 const actor=templates.find(n=>n.name==='AbyssMonsterActor');assert(actor);
 assert.equal(descendants(actor).length,648);assert.equal(actor.children[0].name,'monsterArt');
 // #897 added one initially hidden, read-only HP tooltip receiver; #902
 // removed the former focusable field. Keep the legacy 647-control check.
 const priorActor=structuredClone(actor), hpHit=priorActor.children.findIndex(c=>c.name==='hpHit');
 assert.equal(hpHit,26);
 assert.equal(priorActor.children[hpHit-1].name,'floating');
 assert.equal(priorActor.children[hpHit+1].name,'intentVfxBehind');
 assert.deepEqual(priorActor.children.splice(hpHit,1),
  [{name:'hpHit',kind:'cursorArea',size:[106.66666666666667,12],visible:false}]);
 assert.equal(descendants(priorActor).length,647);
 assert.equal(digest(priorActor),'d3ab4b09ff6ea44730a05eb45f16e76dc48ac3f07bd2fa0abafa92207c69a690');
 assert.equal(digest(actor),'5cc75124b391761cb86793ea17e9fec2e0e96b6aaf4a9e1563314cf5bfaf2b95');
 assert.equal(actor.visible,false);assert.equal(actor.children[0].visible,false);
 const original=structuredClone(stage.children.slice(1));
 const strip=nodes=>{for(const node of nodes){if(node.children){node.children=node.children.filter(c=>!['artSamples','officialAvatar','officialFigure','officialSelectionFigure','monsterArt','lowpolyScene'].includes(c.name));strip(node.children);}}};
 const approved=JSON.parse(JSON.stringify(applyV25RewardLayout(gameLayout(),nativeTheme).controls));
 // The approved entrance groups move the existing controls without changing
 // their bytes or adding input. Keep this expectation independent of the builder.
 const shelf=approved.find(n=>n.name==='nodePanel').children.find(n=>n.name==='shopView');
 const goods=shelf.children.filter(n=>/^(removal|relic|potion)/.test(n.name));
 shelf.children=shelf.children.filter(n=>!goods.includes(n));
 shelf.children.splice(shelf.children.findIndex(n=>n.name==='detail'),0,
  {name:'goods',kind:'container',size:[1280,720],visible:false,children:goods});
 const character=approved.find(n=>n.name==='characterPanel');
 const details=character.children.find(n=>n.name==='details');
 const infoNames=['name','stats','gold','v25Story','v25HealthIcon','v25GoldIcon',
  'relicTag','relic','relicText','v25RelicIcon','deckRule','deckTitle','deckSummary'];
 const info=details.children.filter(n=>infoNames.includes(n.name));
 details.children=details.children.filter(n=>!info.includes(n));
 details.children.push({name:'infoMotion',kind:'container',size:[1280,720],
  children:Array.from({length:8},(_,i)=>({name:'info'+(i+1),kind:'container',size:[1280,720],visible:false,children:structuredClone(info)}))});
 for(const name of ['confirm','cancel'])character.children.find(n=>n.name===name).visible=false;
 // Pin the original full-tree identities before and after #1007; reverse
 // only the authenticated #1066 title ink on a copy.
 const prior=beforeRewardBannerInk(beforeEventPreviewHosts(approved));
 assert.equal(digest(prior),'1ceab50aded5e448e38de47cba984f74c9bedc8eaa1213ce943968165d082983');
 anchorBattlePeriphery({children:prior},1280,false);
 assert.equal(digest(prior),'c127761d9ef7021f65f8f91528c60ae87e918b1419cbc01fb351c659468a0d13');
 const assertControls=controls=>assert.ok(isDeepStrictEqual(beforeRewardBannerInk(beforeEventPreviewHosts(controls)),prior),'approved controls/input and entrance groups remain exact apart from explicit empty artwork hosts');
 removeMenuEdgePlates(original);
 strip(original);
 assertControls(original);
 // Every negative starts from the same actual generated tree, never a hand-built mock.
 const changed=(mutate)=>{const c=structuredClone(stage.children.slice(1));mutate(c);return c;};
 for(const [host] of rewardTitles) {
  for(const key of Object.keys(currentTitleInk)) {
   const drift=changed(c=>{delete rewardTitle(c,host).text[key];});
   removeMenuEdgePlates(drift);strip(drift);
   assert.throws(()=>assertControls(drift),assert.AssertionError,host+'/'+key);
  }
  const drift=changed(c=>{rewardTitle(c,host).position[0]++;});
  removeMenuEdgePlates(drift);strip(drift);
  assert.throws(()=>assertControls(drift),assert.AssertionError,host+' position must stay exact');
 }
 const eventOf=c=>c.find(n=>n.name==='nodePanel').children.find(n=>n.name==='eventView').children;
 const relicOf=c=>eventOf(c).find(n=>n.name==='previewRelic');
 for(const mutate of [
  c=>{relicOf(c).children.find(n=>n.name==='name').size[1]=36;},
  c=>{relicOf(c).children.find(n=>n.name==='description').position[1]++;},
  c=>{relicOf(c).raycastTarget=true;},
  c=>{const nodes=eventOf(c);nodes.unshift(nodes.pop());},
  c=>{c.push(structuredClone(c.find(n=>n.name==='cardKeywordTip')));},
  c=>{const nodes=c.find(n=>n.name==='nodePanel').children;
    nodes.splice(nodes.findIndex(n=>n.name==='cardKeywordTip'),1);},
 ]) {
  const drift=changed(mutate);removeMenuEdgePlates(drift);strip(drift);
  assert.throws(()=>assertControls(drift),assert.AssertionError,
   'only the exact approved passive preview hosts and layers may be reversed');
 }
 const menuOf=c=>c.find(n=>n.name==='menuPanel');
 const edgeOf=c=>menuOf(c).children.find(n=>n.name==='sceneEdgeLeft');
 for(const mutate of [
  c=>{edgeOf(c).size[0]++;}, c=>{edgeOf(c).colour='#FFFFFF';},
  c=>{edgeOf(c).position[0]++;}, c=>{edgeOf(c).image=100002;},
  c=>{edgeOf(c).raycastTarget=true;}, c=>{edgeOf(c).children=[{name:'hit',kind:'cursorArea'}];},
  c=>{menuOf(c).children.push(structuredClone(edgeOf(c)));},
  c=>{menuOf(c).children=menuOf(c).children.filter(n=>n.name!=='sceneEdgeLeft');},
  c=>{const m=menuOf(c),e=edgeOf(c);m.children=m.children.filter(n=>n!==e);c[0].children.push(e);},
  c=>{const m=menuOf(c),e=edgeOf(c);m.children=m.children.filter(n=>n!==e);m.children.push(e);},
 ])assert.throws(()=>removeMenuEdgePlates(changed(mutate)),assert.AssertionError);
 for(const mutate of [c=>{menuOf(c).size[0]++;},c=>{menuOf(c).raycastTarget=true;},
  c=>{c.find(n=>n.name==='battlePanel').children.find(n=>n.name==='draw').position[0]++;},
  c=>{c.find(n=>n.name==='nodePanel').children.find(n=>n.name==='shopView').children.find(n=>n.name==='goods').raycastTarget=true;},
  c=>{c.find(n=>n.name==='characterPanel').children.find(n=>n.name==='details').children.find(n=>n.name==='infoMotion').children[0].children[0].size[0]++;}]){
  const drift=changed(mutate);removeMenuEdgePlates(drift);strip(drift);
  assert.throws(()=>assertControls(drift),assert.AssertionError,
   'the original full controls/input oracle must still reject unrelated drift');
 }
 const source=readFileSync(join(dir,'abyss_menu_background_asset.lua'),'utf8');
 assert(source.includes("renderProfile='background-budget-v1'"),'experiment must use adaptive original-resolution background');
 assert(source.includes('imagePrefabId=0'),'ordinary UI must not invent template index');
 const legacyDir=mkdtempSync(join(tmpdir(),'abyss-background-legacy-'));t.after(()=>rmSync(legacyDir,{recursive:true,force:true}));
 const legacy=writeBackgroundModule(legacyDir);
 for(const file of ['background_adapter.lua','background_data.lua'])assert(legacy.includes(readFileSync(`art/characters/key-visual/traveler-geo/official-landscape-v1/runtime/${file}`,'utf8')),'explicit legacy frozen bytes '+file);
});

test('candidate payload provenance includes the actual frozen runtime inputs, not just source directories',()=>{
 const inputs=sourceInputs(process.cwd(),{artFeatures:{menuBackground:true}});
 for(const file of ['background_adapter.lua','background_data.lua']){
  const row=inputs.find(r=>r.path===`art/characters/key-visual/traveler-geo/official-landscape-v1/runtime/${file}`);
  assert(row,`missing runtime provenance ${file}`);assert(row.bytes>0);assert.match(row.sha256,/^[a-f0-9]{64}$/);
 }
});

test('daily production inventory includes actual dynamic background peak, never official-storage estimates',async t=>{
 const {packageInventory}=await import('../scripts/platform-load.mjs');
 const fixture=createOptInArtFixture({artFeatures:{menuBackground:true}});t.after(()=>fixture.dispose());
 const dir=fixture.directory;
 const report=packageInventory(dir);
 assert.equal(report.runtimeBackgrounds.length,1);
 assert.equal(report.runtimeBackgrounds[0].peakDynamicControls,4577);
 assert.equal(report.runtimeBackgrounds[0].renderProfile,'background-budget-v1');
 assert.equal(report.runtimeBackgrounds[0].instances,1);
 assert.equal(report.runtimeBackgrounds[0].batchSize,256);
 assert.equal(report.runtimeBackgrounds[0].timeBudgetMs,8);
 assert(report.modules.some(m=>m.name==='abyss_menu_background_asset'&&m.bytes>0));
});

test('adaptive background covers every original-resolution pixel exactly once',()=>{
 const a=JSON.parse(readFileSync('art/performance/background-budget-v1.json'));
 assert.deepEqual([a.width,a.height,a.count],[480,270,4500]);
 const pixels=new Uint8Array(480*270);
 for(const r of a.rows){
  assert.equal(r.length,18);assert.equal(r[0],100001);assert.equal(r[17],255);
  const x=r[1]+240-r[3]/2,y=135-r[2]-r[4]/2;
  assert([x,y,r[3],r[4]].every(Number.isInteger));assert(x>=0&&y>=0&&x+r[3]<=480&&y+r[4]<=270);
  for(let yy=y;yy<y+r[4];yy++)for(let xx=x;xx<x+r[3];xx++)assert.equal(pixels[yy*480+xx]++,0);
 }
 assert(pixels.every(n=>n===1),'background has holes');
});

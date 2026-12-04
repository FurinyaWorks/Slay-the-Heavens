import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildUI, assertNativeUiCapacity} from '../scripts/build-ui.mjs';
import {bindBrowserQuality, browserQualityManifest, cardQualityBindingSource} from '../scripts/card-quality-templates.mjs';
import {buildLuaData,luaString,toLua} from '../scripts/build-lua-data.mjs';
import {bindPageMaterials, pageMaterialNames} from '../scripts/page-material-templates.mjs';
import {runLua} from '../scripts/test-lua.mjs';

const children = node => node.children ?? node.controls ?? [];
const child = (node, name) => children(node).find(part => part.name === name);
const count = node => 1 + children(node).reduce((sum, part) => sum + count(part), 0);

test('quality materials extract static mounts only on explicit opt-in and emit disabled bindings', t => {
  const dir = mkdtempSync(join(tmpdir(), 'page-material-templates-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const options = {officialAssets: true, nativePageLifecycle: true, refinedReleaseMonsterArt: true};
  const read = name => readFileSync(join(dir, name), 'utf8');
  const mount = (layout, path) => path.reduce(child, child(layout, 'stage'));
  const paths = [
    ['menuPanel', 'menuRuinsScene', 'menuRedBackground'],
    ['menuPanel', 'v25MainMenu', 'sts1TitleLogo'],
    ['battlePanel', 'chapterBattleScene'],
    ['battlePanel', 'statusInfo', 'powerTips'],
    ['battlePanel', 'goldReward', 'normal', 'rewardIcon'],
    ['battlePanel', 'card1', 'stsReferenceChrome'],
    ['battlePanel', 'potionHelp', 'potionPopup'],
    ['potionPanel'],
  ];
  function build(extra) {
    buildUI(dir, undefined, {...options, ...extra});
    assert.equal(read('abyss_card_quality_binding.lua'), cardQualityBindingSource());
    assert.match(read('abyss_page_material_binding.lua'), /\["groups"\]=false/);
    const layout = JSON.parse(read('game-ui.json'));
    const templates = JSON.parse(read('game-ui-templates.json'));
    const battle = JSON.parse(read('battle-ui.json'));
    for (const tree of [layout, battle, ...templates]) assertNativeUiCapacity(tree);
    return {layout, battle, templates};
  }
  const disabled = build();
  assert.equal(existsSync(join(dir, browserQualityManifest)), false);
  for (const path of paths) assert.ok(children(mount(disabled.layout, path)).length, path.join('/'));
  assert.deepEqual(pageMaterialNames(disabled.templates), []);
  const enabled = build({qualityMaterials: true});
  assert.ok(existsSync(join(dir, browserQualityManifest)));
  const browserManifest = JSON.parse(read(browserQualityManifest));
  for (const path of paths) assert.deepEqual(children(mount(enabled.layout, path)), [], path.join('/'));
  assert.equal(disabled.templates.length, 16);
  assert.equal(enabled.templates.length, 135);
  const registrations = enabled.templates.map((part, i) => [part.name, i + 1]);
  const indices = Object.fromEntries(registrations);
  const occupied = registrations.map(([, index]) => index);
  assert.equal(Object.keys(indices).length, enabled.templates.length);
  const browser = bindBrowserQuality(browserManifest, indices, occupied, enabled.templates);
  const browserRoles = ['AbyssDeckBrowserBack', 'AbyssDeckBrowserBanner', 'AbyssDeckBrowserFrame0',
    'AbyssDeckBrowserFrame1', 'AbyssDeckBrowserFrame2'];
  assert.deepEqual(Object.keys(browserManifest), ['A', 'B', 'C']);
  for (const parts of Object.values(browser)) assert.deepEqual(parts.map(part => part.role), browserRoles);
  const [frame1, frame2] = browser.A.slice(3);
  assert.deepEqual([frame1.path, frame2.path], [
    ['face', 'stsReferenceChrome', 'frame', 'batch1'],
    ['face', 'stsReferenceChrome', 'frame', 'batch2'],
  ]);
  for (const frame of [frame1, frame2]) {
    assert.equal(frame.name, 'AbyssQualityBrowserEmptyFrame');
    assert.equal(frame.nodes, 1);
  }
  assert.equal(frame1.templateIndex, frame2.templateIndex);
  assert.equal(Object.hasOwn(indices, 'AbyssQualityADeckBrowserFrame1'), false);
  const binding = bindPageMaterials(indices, occupied, enabled.templates);
  assert.equal(binding.potionPopup.nodes, 162);
  assert.deepEqual(Object.values(binding.rewardFaces).map(part=>part.nodes), [7,7,7,7]);
  assert.deepEqual(binding.groups.map(group => group.parts.length), [18, 11]);
  assert.deepEqual(binding.chapterScene.path, ['battlePanel', 'chapterBattleScene']);
  assert.deepEqual(binding.chapterScene.parts.map(part => part.nodes), [61, 61, 61, 61, 11]);
  assert.equal(binding.relicShape.nodes, 1);
  const {room, ...routes} = binding.mapEdge;
  assert.deepEqual(routes, {name:'AbyssMapEdge',templateIndex:indices.AbyssMapEdge,nodes:9,groupSizes:[36,50,40]});
  assert.deepEqual(room, {name:'AbyssMapRoom',templateIndex:indices.AbyssMapRoom,nodes:7,groupSizes:[10,50,32],firstGroup:3,hostName:'roomPool'});
  const {name: edgeName, ...shape} = enabled.templates.find(part=>part.name==='AbyssMapEdge');
  assert.equal(edgeName,'AbyssMapEdge');
  let savedMapEdges = 0;
  for (const [i,capacity] of binding.mapEdge.groupSizes.entries()) {
    const path=['mapPanel','mapGroup'+(i+1)];
    const oldGroup=children(mount(disabled.layout,path));
    const newGroup=children(mount(enabled.layout,path));
    assert.equal(oldGroup.filter(control=>/^edge\d+$/.test(control.name)).length,capacity);
    const start=oldGroup.findIndex(control=>/^edge\d+$/.test(control.name));
    assert.equal(newGroup.findIndex(control=>control.name==='edgePool'),start);
    assert.deepEqual(newGroup[start].children,[]);
    assert.deepEqual(newGroup.slice(0,start),oldGroup.slice(0,start));
    assert.deepEqual(newGroup.slice(start+1).filter(control=>control.name!=='roomPool'),
      oldGroup.slice(start+capacity).filter(control=>!/^node\d+$/.test(control.name)));
    savedMapEdges += oldGroup.slice(start,start+capacity).reduce((sum,control)=>sum+count(control),-1);
    for (const {name,...part} of oldGroup.slice(start,start+capacity)) assert.deepEqual(part,shape,name);
  }
  assert.equal(savedMapEdges,1131);
  const roomTemplate = enabled.templates.find(part=>part.name==='AbyssMapRoom');
  const {name: roomName, ...roomShape} = roomTemplate;
  assert.equal(roomName,'AbyssMapRoom');
  let savedMapRooms = 0;
  for (const [i,capacity] of room.groupSizes.entries()) {
    const path=['mapPanel','mapGroup'+(i+room.firstGroup)];
    const oldGroup=children(mount(disabled.layout,path));
    const newGroup=children(mount(enabled.layout,path));
    const retained=oldGroup.filter(control=>!/^edge\d+$/.test(control.name));
    const visibleLayer=newGroup.filter(control=>control.name!=='edgePool');
    const start=retained.findIndex(control=>/^node\d+$/.test(control.name));
    const batch=retained.slice(start,start+capacity);
    assert.equal(retained.filter(control=>/^node\d+$/.test(control.name)).length,capacity);
    assert.equal(visibleLayer.findIndex(control=>control.name==='roomPool'),start);
    assert.deepEqual(visibleLayer[start].children,[]);
    assert.deepEqual(visibleLayer.slice(0,start),retained.slice(0,start));
    assert.deepEqual(visibleLayer.slice(start+1),retained.slice(start+capacity));
    for (const {name,...part} of batch) assert.deepEqual(part,roomShape,name);
    savedMapRooms += batch.reduce((sum,control)=>sum+count(control),-1);
  }
  assert.equal(savedMapRooms,641);
  assert.deepEqual(Object.keys(binding.roomScenery).sort(), [
    'AbyssNodeCampScene', 'AbyssNodeEventArtContent', 'AbyssNodeMatchBoardContent', 'AbyssNodeNeowFigure', 'AbyssNodePickerContent', 'AbyssNodeShopCloth', 'AbyssNodeShopRoom', 'AbyssNodeShopShelfContent',
    'AbyssNodeTreasureClosed', 'AbyssNodeTreasureField', 'AbyssNodeTreasureOpen', 'AbyssNodeTreasurePaper',
    'AbyssTreasureRoomContent',
  ]);
  const treasurePath = ['nodePanel','treasureView'];
  const treasure = mount(enabled.layout,treasurePath);
  const oldTreasure = mount(disabled.layout,treasurePath);
  const content = enabled.templates.find(part=>part.name==='AbyssTreasureRoomContent');
  assert.deepEqual(content.children.map(part=>part.name), oldTreasure.children.slice(0,-1).map(part=>part.name));
  assert.deepEqual(treasure.children, oldTreasure.children.slice(-1));
  for (const part of content.children) {
    const original=child(oldTreasure,part.name);
    const scenery=Object.values(binding.roomScenery).find(({name})=>({
      v25TreasureField:'AbyssNodeTreasureField',closed:'AbyssNodeTreasureClosed',
      open:'AbyssNodeTreasureOpen',v25RewardPaper:'AbyssNodeTreasurePaper',
    })[part.name]===name);
    const restored=scenery ? {...part,children:enabled.templates.find(({name})=>name===scenery.name).children} : part;
    assert.deepEqual(restored,original,part.name);
  }
  assert.equal(binding.roomScenery.AbyssTreasureRoomContent.nodes,409);
  assert.deepEqual(binding.choice.map(({role,groups})=>[role,groups.length]),[['confirm',4],['potion',8]]);
  assert.equal(new Set(binding.choice.flatMap(({groups})=>groups.map(g=>g.parts[0].templateIndex))).size,8);
  const previewPath=['nodePanel','eventView','previewCard'];
  const untrimmedPreview=mount(disabled.layout,previewPath), trimmedPreview=mount(enabled.layout,previewPath);
  const previewChildren=trimmedPreview.children.map(({name})=>name);
  for(const name of ['name','type','cost','description','art_attack','art_skill','art_power','stsReferenceChrome'])
    assert.ok(previewChildren.includes(name),name);
  for(const name of ['nativePlayableRim','shadow','nativeCardBody','artWell','roleRing'])
    assert.ok(!previewChildren.includes(name),name);
  assert.deepEqual(mount(enabled.layout,[...previewPath,'blockedPill']).children,[]);
  assert.deepEqual(mount(enabled.layout,[...previewPath,'skin']).children.map(({name})=>name),['attack','skill','power']);
  assert.ok(count(untrimmedPreview)>count(trimmedPreview));
  const matchPath=['nodePanel','pickerView','forgeGrid'];
  const match=mount(enabled.layout,matchPath);
  const matchTemplate=enabled.templates.find(row=>row.name==='AbyssNodeMatchBoardContent');
  assert.deepEqual(match.children,[]);
  assert.deepEqual(matchTemplate.children.map(row=>row.name),Array.from({length:12},(_,i)=>'card'+(i+1)));
  assert.equal(binding.roomScenery.AbyssNodeMatchBoardContent.nodes,553);
  const shelfPath=['nodePanel','shopView'];
  const shelf=mount(enabled.layout,shelfPath);
  const shelfTemplate=enabled.templates.find(row=>row.name==='AbyssNodeShopShelfContent');
  const oldShelf=mount(disabled.layout,shelfPath);
  assert.deepEqual(shelf.children.map(row=>row.name),['v25ShopCloth']);
  assert.deepEqual(shelfTemplate.children.map(row=>row.name),oldShelf.children.slice(1).map(row=>row.name));
  assert.equal(binding.roomScenery.AbyssNodeShopShelfContent.nodes,647);
  assert.deepEqual(binding.runMenu.map(({role,groups})=>[role,groups.length]),
    [['resume',4],['mainMenu',4],['quit',4],['quality',6]]);
  assert.equal(new Set(binding.runMenu.flatMap(({groups})=>groups.map(g=>g.parts[0].templateIndex))).size,14);
  let settingsSaved=0;
  for(const {path,parts:[part]} of binding.runMenu.flatMap(({groups})=>groups)){
    const original=mount(disabled.layout,path),shell=mount(enabled.layout,path);
    const {visible: authoredVisibility,...artwork}=original;
    assert.deepEqual(shell,{...original,children:[]});
    assert.deepEqual(enabled.templates.find(({name})=>name===part.name),{...artwork,name:part.name});
    settingsSaved+=count(original)-count(shell);
  }
  assert.equal(settingsSaved,252);
  for(const role of binding.runMenu.filter(({role})=>role!=='quality'))for(const {path} of role.groups){
    const previous=mount(disabled.layout,path.slice(0,-1)),next=mount(enabled.layout,path.slice(0,-1));
    assert.deepEqual(previous.children.filter(({name})=>['border','plate'].includes(name))
      .map(({name,kind,visible})=>[name,kind,visible]),[['border','image',false],['plate','image',false]]);
    assert.deepEqual(next.children.map(({name})=>name),['roundedButton','label']);
  }
  assert.equal(binding.exitDialog.groups.length,8);
  assert.equal(new Set(binding.exitDialog.groups.map(({parts})=>parts[0].templateIndex)).size,7);
  const beforeExit = mount(disabled.layout,['exitPanel']);
  const afterExit = mount(enabled.layout,['exitPanel']);
  assert.equal(count(beforeExit)-count(afterExit),128);
  for(const {path,parts:[part],waitForChildren} of binding.exitDialog.groups){
    assert.equal(waitForChildren,true);
    const original=mount(disabled.layout,path);
    const shell=mount(enabled.layout,path);
    const face=mount(enabled.layout,path.slice(0,-1));
    assert.deepEqual(shell,{...original,children:[]});
    assert.deepEqual(enabled.templates.find(({name})=>name===part.name),{...original,name:part.name});
    assert.deepEqual(face.children,[shell,child(mount(disabled.layout,path.slice(0,-1)),'label')]);
    assert.equal(part.nodes,15);
  }
  assert.deepEqual(mount(disabled.layout,['exitEntry']),mount(enabled.layout,['exitEntry']));
  const pickerPath=['nodePanel','pickerView'];
  const picker=mount(enabled.layout,pickerPath);
  const oldPicker=mount(disabled.layout,pickerPath);
  const pickerTemplate=enabled.templates.find(row=>row.name==='AbyssNodePickerContent');
  const movedIndexes=[4,5,7,8,9,10,11,12,13,14,15,16,19];
  assert.deepEqual(pickerTemplate.children.map(row=>row.name),movedIndexes.map(i=>oldPicker.children[i].name));
  assert.deepEqual(picker.children.map(row=>row.name),oldPicker.children.filter((_,i)=>!movedIndexes.includes(i)).map(row=>row.name));
  assert.equal(binding.roomScenery.AbyssNodePickerContent.nodes,359);
  const artPath=['nodePanel','eventView','artArt'];
  const art=mount(enabled.layout,artPath);
  const oldArt=mount(disabled.layout,artPath);
  const artTemplate=enabled.templates.find(row=>row.name==='AbyssNodeEventArtContent');
  assert.deepEqual(art.children,[]);
  assert.deepEqual(artTemplate.children,oldArt.children);
  assert.equal(binding.roomScenery.AbyssNodeEventArtContent.nodes,61);
  assert.deepEqual(binding.menuActions.map(({role,groups})=>[role,groups.length]),
    [['title',6],['resume',3],['outcome',8]]);
  let titleSaved=0;
  for(const {path,parts:[part],paintVisibility} of binding.menuActions.flatMap(({groups})=>groups)){
    const original=mount(disabled.layout,path),shell=mount(enabled.layout,path);
    const artwork=enabled.templates.find(({name})=>name===part.name);
    assert.equal(paintVisibility,false);
    assert.deepEqual(shell,{...original,children:[]});
    if(path.includes('v25MenuFace'))assert.deepEqual(artwork.children,original.children);
    else assert.deepEqual({...artwork,name:'roundedButton'},original.children[0]);
    titleSaved+=count(original)-count(shell);
  }
  assert.equal(titleSaved,336);
  const vista=['menuPanel','vista'];
  assert.equal(count(mount(disabled.layout,vista))-count(mount(enabled.layout,vista)),23);
  assert.deepEqual(child(mount(enabled.layout,vista),'seal'),child(mount(disabled.layout,vista),'seal'));
  assert.equal(pageMaterialNames(enabled.templates).length,
    79 + Object.keys(binding.roomScenery).length + binding.chapterScene.parts.length);
  assert.throws(() => bindPageMaterials(indices, [...occupied, binding.rewardBag.templateIndex], enabled.templates),
    /Invalid native page material binding AbyssRewardGoldBag/);
  const staticControls = [disabled, enabled].map(build => count(build.layout) - 1);
  assert.equal(staticControls[0],26919);
  assert.ok(staticControls[0] - staticControls[1] > 13000, 'quality materials must trim over 13,000 permanent controls');
  t.diagnostic(`Static game controls ${staticControls.join(' → ')}. Standalone battle controls ${[disabled, enabled].map(build => count(build.battle) - 1).join(' → ')}.`);
  const launcher = join(dir, 'map-edge-pool.lua');
  const maps = [disabled, enabled].map(({layout})=>mount(layout,['mapPanel']));
  const template = enabled.templates.find(part=>part.name==='AbyssMapEdge');
  buildLuaData('data',join(dir,'abyss_data.lua'));
  writeFileSync(launcher, [
    `package.path=${luaString(dir.replaceAll('\\', '/')+'/?.lua;')}..package.path`,
    `assert(loadfile('tests/lua/support/map_edge_pool.lua'))(${toLua(maps)},${toLua(template)},${toLua(roomTemplate)},${toLua(binding.mapEdge)})`,
  ].join('\n'));
  const result = runLua(launcher,{timeout:75000});
  assert.equal(result.status,0,result.stdout+result.stderr);
  t.diagnostic(result.stdout.trim());
  const choiceLauncher=join(dir,'choice-action-material.lua');
  writeFileSync(choiceLauncher,[
    `package.path=${luaString(dir.replaceAll('\\\\', '/')+'/?.lua;')}..package.path`,
    `assert(loadfile('tests/lua/support/choice_action_material.lua'))(${toLua(binding.choice)})`,
  ].join('\n'));
  const choiceResult=runLua(choiceLauncher,{timeout:75000});
  assert.equal(choiceResult.status,0,choiceResult.stdout+choiceResult.stderr);
  t.diagnostic(choiceResult.stdout.trim());
  const settingsLauncher=join(dir,'run-menu-material.lua');
  writeFileSync(settingsLauncher,[
    `package.path=${luaString(dir.replaceAll('\\\\', '/')+'/?.lua;')}..package.path`,
    `assert(loadfile('tests/lua/support/run_menu_material.lua'))(${toLua(binding.runMenu)},${toLua(binding.potionPopup)})`,
  ].join('\n'));
  const settingsResult=runLua(settingsLauncher,{timeout:90000});
  assert.equal(settingsResult.status,0,settingsResult.stdout+settingsResult.stderr);
  t.diagnostic(settingsResult.stdout.trim());
  const menuLauncher=join(dir,'menu-action-material.lua');
  writeFileSync(menuLauncher,[
    `package.path=${luaString(dir.replaceAll('\\\\', '/')+'/?.lua;')}..package.path`,
    `assert(loadfile('tests/lua/support/menu_action_material.lua'))(${toLua(binding.menuActions)},${toLua(binding.potionPopup)})`,
  ].join('\n'));
  const menuResult=runLua(menuLauncher,{timeout:120000});
  assert.equal(menuResult.status,0,menuResult.stdout+menuResult.stderr);
  t.diagnostic(menuResult.stdout.trim());
  const exitLauncher=join(dir,'exit-dialog-material.lua');
  writeFileSync(exitLauncher,[
    `package.path=${luaString(dir.replaceAll('\\', '/')+'/?.lua;')}..package.path`,
    `assert(loadfile('tests/lua/support/exit_dialog_material.lua'))(${toLua(binding.exitDialog)},${toLua(binding.runMenu)},${toLua(binding.potionPopup)})`,
  ].join('\n'));
  const exitResult=runLua(exitLauncher,{timeout:90000});
  assert.equal(exitResult.status,0,exitResult.stdout+exitResult.stderr);
  t.diagnostic(exitResult.stdout.trim());
});

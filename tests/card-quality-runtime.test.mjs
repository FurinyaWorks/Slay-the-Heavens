import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {buildCardQualityLayers} from '../scripts/sts-card-reference-profile.mjs';
import {gameLayout} from '../scripts/game-ui-layout.mjs';
import {nativeTheme} from '../scripts/native-ui-theme.mjs';
import {officialAssetsTheme,applyOfficialAssets} from '../scripts/official-assets-layout.mjs';
import {buildUiTheme} from '../scripts/build-ui-theme.mjs';
import {buildLuaData,toLua} from '../scripts/build-lua-data.mjs';
import {deckCardTemplate,battlePileCardTemplate,splitDeckBrowserCard} from '../scripts/deck-ui-layout.mjs';
import {buildUI, assertNativeUiCapacity} from '../scripts/build-ui.mjs';
import {bindCardQuality,cardQualityBindingSource} from '../scripts/card-quality-templates.mjs';
import {bindPageMaterials,pageMaterialBindingSource} from '../scripts/page-material-templates.mjs';
const all=n=>[n,...(n.children??n.controls??[]).flatMap(all)];
const child=(n,name)=>n.children.find(c=>c.name===name);
const data={A:[132,18,12,31,22],B:[118,13,11,26,19],C:[85,9,9,12,6]};
const require=createRequire(import.meta.url);
for(const [tier,expected] of Object.entries(data))test('native '+tier+' material, browser chunks and pooled state',t=>{
  const dir=mkdtempSync(join(tmpdir(),'card-quality-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const theme=officialAssetsTheme(nativeTheme,{cardFaceTier:tier}),tree=gameLayout(),deck=deckCardTemplate(theme);
  const geometry=theme.officialAssets.stsCardReference.geometry;
  theme.officialAssets.stsCardReference.geometryByTier={[tier]:geometry};
  applyOfficialAssets([tree,deck],theme);
  const face=all(tree).find(n=>n.name==='card1'&&child(n,'nativePlayableRim')?.children.length);
  const layers=buildCardQualityLayers(theme);
  for(const [name,part]of Object.entries(layers))assert.deepEqual(child(face,name),part);
  const count=n=>all(n).length;
  const chrome=child(face,'stsReferenceChrome'),back=child(face,'stsReferenceBack'),rim=child(face,'nativePlayableRim');
  assert.deepEqual([count(face),count(child(chrome,'frame')),count(child(chrome,'banner')),count(back),count(rim)],expected);
  assert.equal(count(face)-expected.slice(1).reduce((a,b)=>a+b,0),49);
  assert.equal(all(back).filter(n=>n.kind==='image'&&n.name.startsWith('cornerBevel')).length,4);
  assert.deepEqual(child(face,'hit').size,[150,210]);assert.equal(child(face,'hit').kind,'cursorArea');
  assert.deepEqual(face.size,[150,210]);assert.equal(all(face).filter(n=>n.kind==='text').length,6);
  assert.equal(child(child(face,'stsReferenceCost'),'costMaterial').children.length,3);
  assertNativeUiCapacity(face);
  const pile=battlePileCardTemplate(tree,deck),parts=splitDeckBrowserCard(pile);
  assert.equal(parts.length,5);
  for(const root of [pile,...parts]){assert(count(root)<=72);assertNativeUiCapacity(root);}
  assert.equal(count(child(child(pile,'face'),'nativePlayableRim')),1);
  const themeFile=join(dir,'theme.json');writeFileSync(themeFile,JSON.stringify(theme));
  buildUiTheme(themeFile,'data',join(dir,'abyss_theme.lua'));
  writeFileSync(join(dir,'face.lua'),'return '+toLua(face));
  writeFileSync(join(dir,'chunks.lua'),'return '+toLua([pile,...parts]));
  const script=resolve('tests/helpers/card-quality-native.lua');
  const r=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',
    'package.path='+toLua(dir.replaceAll('\\','/')+'/?.lua;src/lua/?.lua;')+'..package.path;dofile('+toLua(script.replaceAll('\\','/'))+')'],
    {encoding:'utf8',timeout:30000});
  assert.equal(r.status,0,r.stdout+r.stderr+String(r.error??''));assert.match(r.stdout,/NATIVE_CARD_QUALITY_OK/);
});

test('default build emits a disabled binding and no tier geometry',t=>{
  const dir=mkdtempSync(join(tmpdir(),'card-quality-disabled-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  buildUI(dir,undefined,{officialAssets:true,nativePageLifecycle:true,refinedReleaseMonsterArt:true});
  const binding=readFileSync(join(dir,'abyss_card_quality_binding.lua'),'utf8');
  assert.match(binding,/\["tiers"\]=false/);
  assert.doesNotMatch(readFileSync(join(dir,'official-assets-theme.json'),'utf8'),/"geometryByTier"/);
});
test('quality-material battle renders and switches A → B → C → A without retaining retired controls',t=>{
  const dir=mkdtempSync(join(tmpdir(),'card-quality-battle-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  buildLuaData('data',join(dir,'abyss_data.lua'));
  buildUI(dir,undefined,{officialAssets:true,nativePageLifecycle:true,refinedReleaseMonsterArt:true,qualityMaterials:true});
  const templates=JSON.parse(readFileSync(join(dir,'game-ui-templates.json'),'utf8'));
  const indices=Object.fromEntries(templates.map(({name},i)=>[name,i+1]));
  writeFileSync(join(dir,'abyss_card_quality_binding.lua'),
    cardQualityBindingSource(bindCardQuality(indices,Object.values(indices),templates)));
  writeFileSync(join(dir,'abyss_page_material_binding.lua'),
    pageMaterialBindingSource(bindPageMaterials(indices,Object.values(indices),templates)));

  const script=`
package.path=${toLua(dir.replaceAll('\\','/')+'/?.lua;src/lua/?.lua;')}..package.path
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local Roots=require('abyss_card_quality_roots')
local Skin=require('abyss_card_skin')
local GameUI=require('abyss_game_ui')
local Factory=require('abyss_card_quality_factory')
local binding=require('abyss_card_quality_binding')
local pageBinding=require('abyss_page_material_binding')
local create=GameUI.new
local dead,calls,live=false,0,{}
local function native()
    calls=calls+1
    assert(not dead,'native call after engine teardown')
end
local function addImageMethods(control)
    if control.kind=='image' then
        control.SetFillUnused=function()native()end
        control.SetFillHorizontal=function(_,direction,amount)
            native()
            assert(direction=='right' and amount==.5)
        end
    end
    for _,child in ipairs(control:GetChildren())do addImageMethods(child) end
end
local function instantiate(index,parent,name)
    native()
    local part
    for _,parts in pairs(binding.tiers)do
        for _,candidate in ipairs(parts)do
            if candidate.templateIndex==index then part=candidate end
        end
    end
    assert(part and part.name==name and parent.name==part.role)
    assert(next(parent.children)==nil)
    local root=F.control(F.Templates[name],parent)
    addImageMethods(root)
    parent.children[name]=root
    live[root]=parent
    return root
end
local function destroy(root)
    native()
    local parent=assert(live[root])
    parent.children[root.name],live[root]=nil,nil
    return true
end
local factory
GameUI.new=function(root,data,presentation,event,platform)
    factory=Factory.new(root,instantiate,destroy)
    platform.visualQualityFactory=factory
    platform.potionPopupMaterial=require('abyss_potion_popup_material').new(pageBinding.potionPopup,
        function()error('unexpected potion popup template during card quality replay')end,
        function()error('unexpected potion popup destroy during card quality replay')end)
    platform.imageFillRight='right'
    return create(root,data,presentation,event,platform)
end
local host,stage=F.fixture()
assert(F.start(host))
assert(Run.removeCard(host.run,host.run.deck[1].uid))
assert(Run.obtainCard(host.run,'demon_form'))
assert(Run.obtainRelic(host.run,'bag_of_preparation'))
assert(Run.obtainPotion(host.run,'swift_potion'))
assert(Run.startCombat(host.run,'raven_adept_solo'))
assert(#host.run.combat.hand==7 and Run.usePotion(host.run,1))
assert(#host.run.combat.hand==10)
local uids={}
local kinds={}
for _,instance in ipairs(host.run.combat.hand)do
    assert(not uids[instance.uid]);uids[instance.uid]=true
    kinds[host.run.combat.catalog.cards[instance.cardId].type]=true
end
assert(kinds.attack and kinds.skill and kinds.power)
host:resize(1280,720)
host:refresh()
local battle=stage:GetChild('battlePanel')
local card=battle:GetChild('card1')
local hits={}
for i=1,10 do hits[i]=battle:GetChild('card'..i):GetChild('hit') end
local quality=assert(host.visualQuality)
local function nodes(control)
    local count=1
    for _,child in ipairs(control:GetChildren())do count=count+nodes(child) end
    return count
end
local function checkPaint(face,definition)
    local geometry=Skin.referenceGeometry(face)
    local frame=Roots.get(face,'stsReferenceChrome'):GetChild('frame')
    local back=Roots.get(face,'stsReferenceBack')
    local portraits=back:GetChild('portraits')
    local banner=Roots.get(face,'stsReferenceChrome'):GetChild('banner')
    assert(not frame:GetChild('batch0') and not back:GetChild('body') and not banner:GetChild('front'))
    assert(banner:GetChild('front_upper').visible and back:GetChild('paperWell').visible)
    assert(frame.anchoredPositionY==portraits.anchoredPositionY)
    local rows=geometry.frameProfiles[definition.type]
    for i=1,geometry.frameCapacity do
        local shape,part=rows[i],frame:GetChild('part'..i)
        assert(part.visible==(shape~=nil))
        if shape then assert(part.imageId==shape.image and part.enableMask==(shape.half==true)) end
    end
end
local perCard={A=77,B=66,C=35}
local function check(tier,limit)
    limit=limit or 10
    local active=0
    for i=1,limit do
        local face=battle:GetChild('card'..i)
        for _,part in ipairs(binding.tiers[tier])do
            local mount=face:GetChild(part.role)
            local root=Roots.get(face,part.role)
            assert(root.name==part.name and live[root]==mount and #mount:GetChildren()==1)
            local size=nodes(root)
            assert(size==part.nodes)
            active=active+size
        end
        assert(face.visible and face:GetChild('hit')==hits[i] and next(hits[i].listeners))
        if limit==10 then
            local state=host.run.combat
            checkPaint(face,state.catalog.cards[state.hand[i].cardId])
        end
    end
    assert(active==limit*perCard[tier])
    if limit==10 then print('ACTIVE_CARD_QUALITY',tier,active) end
end
check('A')
assert(quality.current=='A','quality must start on its real mounted tier instead of nil/history')
assert(not quality:applyTier('B') and quality.pending=='B')
host.exitOpen=true
local prior={}
for _,tier in ipairs({'B','C','A'})do
    prior={}
    for root in pairs(live)do prior[root]=true end
    assert(quality:applyTier(tier) and quality.current==tier)
    check(tier)
    for root in pairs(prior)do assert(not live[root],'tier retained a retired material') end
end
host.exitOpen=false
host:refresh()
check('A')
assert(Roots.get(card,'nativePlayableRim').visible,'playable tier rim did not render')
assert(quality:setPendingTier('C'))
host:refresh()
check('A')
host.run.phase='map'
host:refresh()
assert(quality.current=='C' and quality.pending==nil)
host.run.phase='combat'
host:refresh()
check('C')

host.run.phase='reward'
host.run.rewards={cards={'defend','strike'},cardResolved=false,gold=0,goldClaimed=true}
host:refresh()
host.battleUI.rewardScreen='cards'
host.battleUI:render()
check('C',1)
assert(battle:GetChild('rewardStage').visible,'reward picker did not render')

-- Trap reads and writes on staged controls as well as explicit native ports.
local guards={}
local function guard(control)
    local fields={}
    for key,value in pairs(control)do fields[key]=value end
    guards[#guards+1]={control,fields,getmetatable(control)}
    for key in pairs(fields)do rawset(control,key,nil) end
    setmetatable(control,{
        __index=function()native()end,
        __newindex=function()native()end,
    })
    for _,child in pairs(fields.children or {})do guard(child) end
end
guard(stage)
local before=calls
dead=true
host:onEngineDestroy()
assert(calls==before,'engine teardown touched native controls')
for _,entry in ipairs(guards)do
    setmetatable(entry[1],entry[3])
    for key,value in pairs(entry[2])do rawset(entry[1],key,value) end
end
assert(not Roots.managed(card) and not factory.resume())
assert(not quality:applyTier('B'))
print('LIVE_CARD_QUALITY_OK')
`;
  const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',script],
    {encoding:'utf8',timeout:30000});
  assert.equal(result.status,0,result.stdout+result.stderr+String(result.error??''));
  assert.match(result.stdout,/LIVE_CARD_QUALITY_OK/);
  assert.match(result.stdout,/ACTIVE_CARD_QUALITY\s+A\s+770/);
  assert.match(result.stdout,/ACTIVE_CARD_QUALITY\s+B\s+660/);
  assert.match(result.stdout,/ACTIVE_CARD_QUALITY\s+C\s+350/);
});

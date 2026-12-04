import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readdirSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {deckBrowserParts} from '../scripts/deck-ui-layout.mjs';
import {assertNativeUiCapacity,buildUI} from '../scripts/build-ui.mjs';
import {buildLuaData,luaString,toLua} from '../scripts/build-lua-data.mjs';
import {capacityProblems,powerTipSnapshots,textConflicts} from './helpers/ui-readability.mjs';
import {nativeTheme} from '../scripts/native-ui-theme.mjs';

const require=createRequire(import.meta.url);
const sharedFaceHelpers=`
local function sharedFace(box)
 local geometry=assert(require('abyss_card_skin').referenceGeometry(box),'missing production shared card geometry')
 local front=assert(box:GetChild('stsReferenceChrome'))
 local back=assert(box:GetChild('stsReferenceBack'))
 return {geometry=geometry,front=front,back=back,body=back:GetChild('body'),portraits=back:GetChild('portraits')}
end
local function imageLeaves(root,out)
 out=out or{}
 if root.kind=='image'then out[#out+1]=root
 else for _,part in ipairs(root:GetChildren())do imageLeaves(part,out)end end
 return out
end
local function sameColour(actual,expected,label)
 for i,key in ipairs({'r','g','b','a'})do
  assert(actual and (actual[key]or actual[i])==(expected[key]or expected[i]or 255),label..' '..key)
 end
end
local CLOSING_PUNCT={['，']=true,['。']=true,['、']=true,['；']=true,['：']=true,['）']=true,['」']=true,['！']=true,['？']=true,['》']=true,['』']=true,['】']=true,['”']=true,['’']=true,['％']=true,['↑']=true,['↓']=true,[',']=true,['.']=true,[')']=true,[';']=true,[':']=true,['!']=true,['?']=true,['%']=true}
local OPENING_PUNCT={['（']=true,['「']=true,['《']=true,['『']=true,['【']=true,['“']=true,['‘']=true,['(']=true}
local function richChars(s)
 local out,color,i,n={},'',1,#s
 while i<=n do
  if s:byte(i)==60 then
   local stop=s:find('>',i,true)
   if stop then
    local tag=s:sub(i,stop)
    if tag=='</color>' then color='' elseif tag:find('^<color=') then color=tag end
    i=stop+1
   else out[#out+1]={'<',color};i=i+1 end
  else local ch=s:match('[%z\\1-\\127\\194-\\244][\\128-\\191]*',i);out[#out+1]={ch,color};i=i+#ch end
 end
 return out
end
local function assertWrappedBody(actual,expected,width,font,tag)
 assert(not actual:find('<[^>]*\\n[^>]*>'),tag..': broken rich tag across newline')
 local opens,closes=0,0
 for _ in actual:gmatch('<color=#[0-9A-Fa-f]+>') do opens=opens+1 end
 for _ in actual:gmatch('</color>') do closes=closes+1 end
 assert(opens==closes,tag..': mismatched color tags')
 for span in actual:gmatch('<color=#[0-9A-Fa-f]+>.-</color>') do assert(not span:find('\\n',1,true),tag..': newline inside color span') end
 local plainText,lines,start=actual:gsub('<[^>]+>',''),{},1
 while true do
  local nl=plainText:find('\\n',start,true)
  lines[#lines+1]=nl and plainText:sub(start,nl-1) or plainText:sub(start)
  if not nl then break end
  start=nl+1
 end
 for i,ln in ipairs(lines) do
  assert(not ln:find('^ ') and not ln:find(' $'),tag..': leading/trailing space on line '..i)
  local first,last
  for ch in ln:gmatch('[%z\\1-\\127\\194-\\244][\\128-\\191]*') do if not first then first=ch end;last=ch end
  if i>1 and first then assert(not CLOSING_PUNCT[first],tag..': orphan line-start punctuation '..first) end
  if i<#lines and last then assert(not OPENING_PUNCT[last],tag..': trailing opening punctuation '..last) end
 end
 local a,e,ai,ei=richChars(actual),richChars(expected),1,1
 while ei<=#e do
  local ec=e[ei][1]
  if ec=='\\n' then assert(ai<=#a and a[ai][1]=='\\n',tag..': missing explicit newline');ai,ei=ai+1,ei+1
  elseif ec==' ' then
   while ei<#e and e[ei+1][1]==' ' do ei=ei+1 end
   if ai==1 or a[ai-1][1]=='\\n' or ei==#e or e[ei+1][1]=='\\n' then ei=ei+1
   else assert(ai<=#a and (a[ai][1]==' ' or a[ai][1]=='\\n'),tag..': dropped inline space');ai,ei=ai+1,ei+1 end
  elseif ai<=#a and a[ai][1]=='\\n' and ai>1 and a[ai-1][1]~='\\n' then ai=ai+1
  else assert(ai<=#a and a[ai][1]==ec and a[ai][2]==e[ei][2],tag..': body mutated');ai,ei=ai+1,ei+1 end
 end
 assert(ai==#a+1,tag..': trailing characters in wrapped body')
 assert(actual==require('abyss_card_display').wrapBody(expected,width,font),tag..': wrapped body diverges from Display.wrapBody')
end
`;
function runOfficial(t,body,marker,overrides={},official=true,buildOptions={}){
 const root=resolve('.artifacts/test-tmp');mkdirSync(root,{recursive:true});
 const directory=mkdtempSync(join(root,'official-runtime-'));
 t.after(()=>rmSync(directory,{recursive:true,force:true}));
 buildLuaData('data',join(directory,'abyss_data.lua'));
 buildUI(directory,undefined,{officialAssets:official,nativePageLifecycle:official,...buildOptions});
 const modules=readdirSync(directory).filter(name=>name.endsWith('.lua')).map(name=>name.slice(0,-4));
 for(const name of ['abyss_data','abyss_ui_layout','abyss_ui_templates','abyss_theme','abyss_ui_profile'])assert(modules.includes(name));
 const layout=JSON.parse(readFileSync(join(directory,'game-ui.json'),'utf8'));
 const theme=JSON.parse(readFileSync(official?join(directory,'official-assets-theme.json'):'data/presentation/ui_theme.json','utf8'));
 const stage=layout.controls.find(c=>c.name==='stage');
 const battle=stage.children.find(c=>c.name==='battlePanel');
 if(official&&buildOptions.refinedReleaseMonsterArt){
  const standalone=JSON.parse(readFileSync(join(directory,'battle-ui.json'),'utf8')).controls.find(c=>c.name==='stage');
  assert.equal(standalone.children.length,59);
  assert.equal(battle.children.length,60);
  for(const panel of [standalone,battle]){
   assertNativeUiCapacity(panel);
   const pool=panel.children.find(c=>c.name==='statusInfo').children.find(c=>c.name==='powerTips');
   assert.equal(pool.children.length,48);
   assert(pool.children.every(tip=>tip.children.length===3 && tip.visible===false));
  }
 }
 const face=battle.children.find(c=>c.name==='card1');
 if(official){
 const pileGrid=stage.children.find(c=>c.name==='deckPanel').children.find(c=>c.name==='pileGrid');
 const templates=JSON.parse(readFileSync(join(directory,'game-ui-templates.json'),'utf8'));
 assert.equal(pileGrid.kind,'container');
 const sort=stage.children.find(c=>c.name==='deckPanel').children.find(c=>c.name==='deckSort');
 for(const box of sort.children.slice(1))assert.ok(box.children.every(c=>c.name!=='officialButtonBacking'||c.visible===false));

 const pile=templates.find(c=>c.name==='AbyssBattlePileCard');
 assert.equal(pile.name,'AbyssBattlePileCard');
 const handRims=battle.children.filter(c=>/^card\d+$/.test(c.name)).map(card=>card.children.find(c=>c.name==='nativePlayableRim'));
 assert.equal(handRims.length,10);
 for(const rim of handRims)assert.deepEqual(rim.children.map(c=>c.name),['softEdge','pulseEdge','pulseEdge2','pulseEdge3','pulseEdge4']);
 const rims=node=>node.name==='nativePlayableRim'?[node]:(node.children??node.controls??[]).flatMap(rims);
 const node=stage.children.find(c=>c.name==='nodePanel');
 const event=node.children.find(c=>c.name==='eventView');
 const previews=event.children.filter(c=>c.name==='previewCard');
 assert.equal(previews.length,1,'events share one card preview surface');
 const [preview]=previews;
 const shopCard=node.children.find(c=>c.name==='shopView').children.find(c=>c.name==='card1');
 const expectedPreview=structuredClone(shopCard);
 Object.assign(expectedPreview,{name:'previewCard',position:[0,0],visible:false});
 expectedPreview.children=expectedPreview.children.filter(c=>c.name!=='hit');
 assert.deepEqual(preview,expectedPreview,'event preview retains the released room card material and geometry');
 const hasHit=control=>control.name==='hit'||control.kind==='cursorArea'||control.kind==='presetButton'
  ||(control.children??[]).some(hasHit);
 assert.equal(hasHit(preview),false,'event preview is passive');
 const eventRims=rims(preview);
 assert.equal(eventRims.length,1);
 const [eventRim]=eventRims;
 assert.equal(eventRim.visible,false);
 assert.deepEqual(eventRim.children,[]);
 const quietRims=[...rims(stage),...templates.flatMap(rims)].filter(rim=>rim!==eventRim&&!handRims.includes(rim));
 assert.equal(quietRims.length,29);
 for(const rim of quietRims){assert.equal(rim.visible,false);assert.deepEqual(rim.children,[]);}
 const expected=structuredClone(face);
 Object.assign(expected,{name:'face',position:[0,0],scale:[1,1],rotation:0,visible:true});
 expected.children=expected.children.filter(c=>c.name!=='hit');
 for(const name of ['glow','nativePlayableRim','costHalo'])expected.children.find(c=>c.name===name).visible=false;
 const assembled=structuredClone(pile);
 for(const {name,path} of deckBrowserParts){
  const mount=path.reduce((parent,role)=>parent.children.find(child=>child.name===role),assembled);
  assert.deepEqual(mount.children,[]);
  const part=templates.find(t=>t.name===name);
  assert.deepEqual(part.position,[0,0]);assert.deepEqual(part.size,mount.size);
  mount.children=part.children;
 }
 const readOnly=structuredClone(expected);
 readOnly.children.find(c=>c.name==='nativePlayableRim').children=[];
 assert.deepEqual(assembled.children.find(c=>c.name==='face'),readOnly,'pile keeps authored geometry and every visible hand face layer');
 assert.deepEqual(pile.children.find(c=>c.name==='hit').size,[150,210]);
 const ordinary=structuredClone(templates.find(c=>c.name==='AbyssDeckCard').children.find(c=>c.name==='face'));
 ordinary.position=[0,0];
 assert.deepEqual(ordinary,readOnly,'permanent and combat piles share the final hand face without idle playable rim layers');
 assert.equal(face.children.find(c=>c.name==='stsReferenceBack').children.find(c=>c.name==='body').children.find(c=>c.name==='paperWell').image,theme.image.rect,
  'the generated production shared face retains its rectangular paper well');
 }else{
  assert.notEqual(theme.presentationProfile,'official-assets-first');
  assert(face.children.some(c=>c.name==='skin'),'default layout must retain its actual legacy face');
  assert(!face.children.some(c=>c.name==='stsReferenceBack'),'default fixture must not borrow the official face');
 }
 const overrideLoads=Object.entries(overrides).map(([name,source])=>{
  assert.match(name,/^abyss_[a-z_]+$/);
  const file=join(directory,'override-'+name+'.lua');writeFileSync(file,source);
  return `package.preload[${luaString(name)}]=assert(loadfile(${luaString(file.replaceAll('\\','/'))}))`;
 }).join('\n');
 const script=`
local generated=${luaString(directory.replaceAll('\\','/'))}
package.path=generated..'/?.lua;src/lua/?.lua'
-- Fixture paths include build/lua. Explicit preloads prevent any generated
-- module from silently falling back to another candidate's shared build.
for _,name in ipairs(${toLua(modules)})do package.preload[name]=assert(loadfile(generated..'/'..name..'.lua'))end
local profile=require('abyss_ui_profile');assert(profile.nativePageLifecycle==${official})
${overrideLoads}
local GameUI=require('abyss_game_ui');local create=GameUI.new;local Fixture
-- Pass the generated bootstrap setting into the real Host. The shared fixture
-- otherwise omits this platform option; do not replace lifecycle implementation.
GameUI.new=function(root,data,presentation,event,platform)
 local active={}
 for _,name in ipairs({'nodePanel','choicePanel'})do
  local page=root:GetChild(name);local prior=getmetatable(page);active[page]=true
  setmetatable(page,{__index=function(c,key)if key=='active'then return active[c]end;return prior.__index(c,key)end,
   __newindex=function(c,key,value)assert(key~='active','active is readonly');return prior.__newindex(c,key,value)end})
  page.SetActive=function(c,value)active[c]=value;Fixture.setEngineActive(c,value)end
 end
 platform.nativePageLifecycle=profile.nativePageLifecycle
 return create(root,data,presentation,event,platform)
end
local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
Fixture=H.F
local C=H.F.Combat
${sharedFaceHelpers}
local function same(a,b)
 if type(a)~=type(b)then return false end
 if type(a)~='table'then return a==b end
 for k,v in pairs(a)do if not same(v,b[k])then return false end end
 for k in pairs(b)do if a[k]==nil then return false end end
 return true
end
local function unchanged(state,before,message)assert(same(state,before),message)end
${body}
print('${marker}')
`;
 const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',script],{
  cwd:process.cwd(),encoding:'utf8',maxBuffer:2*1024*1024,timeout:30000,
  env:{...process.env,LUA_INIT:'',LUA_INIT_5_3:''},
 });
 assert.equal(result.status,0,result.stdout+result.stderr+String(result.error??''));
 assert.match(result.stdout,new RegExp(marker));
 return stage;
}

test('official run HUD keeps complete health and gold through the blessing, map and battle',t=>{
 const stage=runOfficial(t,`
local F=H.F
local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
local host=F.GameUI.new(root,F.Data,F.Presentation,'click',{
 seed=42,imageSource='static',campaign=true,campaignProfile='competition-two-act',
 color=function(r,g,b,a)return{r=r,g=g,b=b,a=a}end,
})
root.ui=host
assert(F.start(host,'traveler'))
local node=root:GetChild('nodePanel')
local map=root:GetChild('mapPanel'):GetChild('resources')
local battle=root:GetChild('battlePanel')
assert(host.mode=='node' and node:GetChild('hp').text=='80/80')
assert(F.click(root,'nodePanel','eventView/option1'))
assert(F.click(root,'nodePanel','eventView/option2'))
assert(host.run.hp==88 and host.run.maxHp==88 and node:GetChild('hp').text=='88/88')
assert(F.click(root,'nodePanel','eventView/option1'))
assert(host.mode=='map' and map:GetChild('hp').text=='88/88')
assert(H.Run.increaseMaxHp(host.run,23))
host:refresh()
assert(map:GetChild('hp').text=='111/111')
H.Run.gainGold(host.run,2147483647-host.run.gold)
host:refresh()
assert(map:GetChild('gold').text=='2147483647')
local coinHint=root:GetChild('mapPanel'):GetChild('resourceHints'):GetChild('gold'):GetChild('hit')
assert(coinHint.click())
assert(root:GetChild('deckPanel'):GetChild('details').text:find('2147483647',1,true))
assert(host:closeDeck())
local relics,counters=host.run.relics,host.run.relicCounters
host.run.relics,host.run.relicCounters={'circlet','burning_blood'},{circlet=2147483647}
host:refresh()
local bar=root:GetChild('relicBar')
local counter=bar:GetChild('slot1'):GetChild('counter')
assert(counter.text=='2147483647' and counter.sizeDeltaX>=128 and bar:GetChild('slot4').visible)
assert(not bar:GetChild('slot2').visible and not bar:GetChild('slot3').visible)
for i=3,26 do host.run.relics[i]='burning_blood' end
host:refresh()
local previous,nextPage=bar:GetChild('previous'),bar:GetChild('next')
local function visibleRelicCount()
 local count=0
 for i=1,25 do
  local slot=bar:GetChild('slot'..i)
  if slot.visible then count=count+1 end
  assert(not slot:GetChild('more').visible,'owned relic pages must not replace relics with an overflow label')
 end
 return count
end
assert(visibleRelicCount()==23 and not previous.visible and nextPage.visible)
assert(nextPage:GetChild('hit').click() and visibleRelicCount()==3 and previous.visible and not nextPage.visible)
assert(previous:GetChild('hit').click() and visibleRelicCount()==23,'wide counter paging preserves every owned relic')
host.run.relics,host.run.relicCounters=relics,counters
local first=assert(F.Nodes.available(host.run,host.map)[1])
assert(host.mapUI:choose(first.id))
assert(host.mode=='battle' and battle:GetChild('player').text=='111/111')
local combat=host.run.combat
C.damage(combat,combat.enemies[1],combat.player,12,true)
host:refresh()
assert(battle:GetChild('player').text=='99/111')
combat.player.maxHp,combat.player.gold=125,288
host:refresh()
assert(battle:GetChild('player').text=='99/125' and battle:GetChild('piles').text=='288')
assert(map:GetChild('gold').text=='288')
`, 'OFFICIAL_RUN_HP_PASS');
 const child=(node,name)=>node.children.find(control=>control.name===name);
 const left=control=>control.position[0]-control.size[0]/2;
 const right=control=>control.position[0]+control.size[0]/2;
 for(const [pageName,healthName] of [['nodePanel','hp'],['mapPanel','hp'],['battlePanel','player']]){
  const page=child(stage,pageName),resources=child(page,'resources')??page;
  const health=child(resources,healthName),heart=child(resources,'hpIcon'),gold=child(resources,'goldIcon');
  const value=child(resources,pageName==='battlePanel'?'piles':'gold');
  for(const [label,length] of [[health,21],[value,10]]){
   assert.equal(label.text.autoSize,false,pageName);
   assert(label.size[0]>=length*.6*label.text.fontSize+8,pageName+' full resource range must fit');
  }
  const firstPotion=child(child(stage,'battlePanel'),'potion1');
  assert(right(value)<left(firstPotion),pageName+' gold clears first potion');
  assert.equal(health.text.align,'left',pageName);
  assert.equal(health.text.fontSize,18,pageName+' retains the HUD number size');
  assert(health.size[0]>='999/999'.length*.6*health.text.fontSize+4,pageName+' needs a full health line with native text padding');
  assert(left(health)-right(heart)>=3,pageName+' health clears the heart');
  assert(left(gold)-right(health)>=4,pageName+' health clears the gold icon');
  const hints=child(page,'resourceHints');
  if(hints)assert(left(child(hints,'gold'))-right(child(hints,'hp'))>=4,pageName+' resource hints stay separate');
 }
});

test('official long reward descriptions keep the same full illustration and type slots on recycled shared faces',t=>{
 runOfficial(t,`
local h,u,p,_,_,_,_,root=H.setup({'blood_for_blood','body_slam','armaments'},{'raven_adept'})
local D=require('abyss_card_display');local template=require('abyss_ui_templates')
local faces={p:GetChild('card1'),H.F.control(template.AbyssDeckCard):GetChild('face'),
 root:GetChild('nodePanel'):GetChild('shopView'):GetChild('card1')}
local long='本场战斗每失去 一 次生命，本牌费用 减少一。造成 18 点伤害。'
for _,face in ipairs(faces)do
 local body=face:GetChild('label')or face:GetChild('description')
 local geometry=sharedFace(face).geometry
 local illustrations={}
 for _,picture in ipairs(face:GetChildren())do if picture.name=='art'or picture.name:match('^art_')then
  local measured={picture.sizeDeltaX,picture.sizeDeltaY,picture.localScaleX or 1,picture.localScaleY or 1,picture.x,picture.y}
  assert(measured[1]>0 and measured[2]>0,'production illustration needs a real measured size')
  illustrations[#illustrations+1]={control=picture,measured=measured}
 end end
 assert(#illustrations>0,'production face lost its semantic illustration slots')
 for _,text in ipairs({long,'获得 5 点格挡。',long})do
  assert(D.writeBody(body,text,face),'full unchanged reward text must fit')
  assert(body.text==text and body.fontSize>=14,'full text and native minimum')
  assert(body.sizeDeltaX==geometry.body.size[1]and body.sizeDeltaY==geometry.body.size[2],'fixed measured reading slot')
  assert(body.x==geometry.body.position[1]and body.y==geometry.body.position[2],'measured body anchor changed')
  for _,entry in ipairs(illustrations)do local picture,measured=entry.control,entry.measured
   assert((picture.localScaleX or 1)==measured[3]and(picture.localScaleY or 1)==measured[4],'long text compressed illustration')
   assert(picture.sizeDeltaX==measured[1]and picture.sizeDeltaY==measured[2],'full shared illustration changed size')
   assert(picture.x==measured[5]and picture.y==measured[6],'long text moved the illustration slot')
  end
  assert(body.y+body.sizeDeltaY/2<=-4 and body.y-body.sizeDeltaY/2>=-96,'reading slot leaves the card')
 end
end
dofile('tests/lua/warrior75_card_text.lua')
`, 'official fixed long card slots ok')
});

test('official successful card command reuses its presented feedback frame while preflight and recovery remain live',t=>{
 runOfficial(t,`
local Run=require('abyss_run');local Theme=H.F.Theme
local function setup()
 local h,u,p=H.setup({'strike','defend','strike'},{'raven_adept'})
 local b=h.run.combat;u.selected=b.hand[1].uid;u:render()
 return h,u,p,b
end
local h,u,p,b=setup();local renders={};local render=u.render
u.render=function(self,...)
 renders[#renders+1]={selected=self.selected,busy=self.busy,display=self.displayBattle}
 return render(self,...)
end
local uid,energy,hp=u.selected,b.energy,b.enemies[1].hp
u:playSelected(1)
assert(#renders==2,'successful command needs preflight and feedback frame, not a duplicate refresh: '..#renders)
assert(renders[1].selected==uid and renders[1].busy,'preflight must still run before commit')
assert(renders[2].selected==nil and renders[2].busy,'first feedback frame must include the cleared selection')
assert(u.selected==nil and u.busy and u.displayBattle==u.feedback.shadow)
assert(b.energy==energy-1 and #b.hand==2 and not p:GetChild('endTurn').interactable)
-- No optimization is allowed to submit through a broken presentation preflight.
local h2,u2,p2,b2=setup();local runPlay=Run.play;local commands=0
Run.play=function(...)commands=commands+1;return runPlay(...)end
local original=u2.render;local fail=true
u2.render=function(self,...)if fail then fail=false;error('INJECTED_PREFLIGHT_REUSE_FAILURE')end;return original(self,...)end
local before=C.copy(b2);u2:playSelected(1)
assert(commands==0 and not u2.busy and not u2.displayBattle)
unchanged(b2,before,'failed preflight submitted a command')
Run.play=runPlay
-- A committed command whose feedback start fails still reconciles final state.
local h3,u3,p3,b3=setup();local beforeEnergy=b3.energy
u3.feedback.start=function()error('INJECTED_REUSE_FEEDBACK_START_FAILURE')end
u3:playSelected(1)
assert(not u3.busy and not u3.feedback.busy and not u3.displayBattle)
assert(b3.energy==beforeEnergy-1 and #b3.hand==2 and u3.selected==nil)
assert(p3:GetChild('endTurn').interactable,'startup recovery left input disabled')
`, 'OFFICIAL_FEEDBACK_FRAME_REUSE_PASS');
 // The default production layout still owns the legacy skin. Its refresh
 // contract needs that real layout/theme pair, rather than changing the theme
 // underneath an official face whose retired legacy children no longer exist.
 runOfficial(t,`
local h,u,p=H.setup({'strike','defend','strike'},{'raven_adept'})
assert(H.F.Theme.presentationProfile~='official-assets-first' and p:GetChild('card1'):GetChild('skin'))
local b=h.run.combat;u.selected=b.hand[1].uid;u:render()
local full=u.render;local count=0;u.render=function(self,...)count=count+1;return full(self,...)end
u:playSelected(1)
assert(count==3,'legacy theme must keep the existing refresh path')
`, 'DEFAULT_FEEDBACK_FRAME_REFRESH_PASS',{},false);
});

test('official mouse targeting returns to the source centre with frame time while touch keeps its own pose',t=>{
 runOfficial(t,`
local Theme=H.F.Theme
local function setup(touch)
 local deck={};for i=1,10 do deck[i]='strike'end
 local h,u,p,event=H.setup(deck,{'raven_adept','jaw_worm'});C.draw(h.run.combat,10);u:render();h:update(2)
 local box=p:GetChild('card10');local enemy=H.F.actorControl(p,'enemy1')
 event('card10','down',64,box.x,box.y);u.gesture.touchScreen=touch
 event('card10','drag',64,enemy.x,enemy.y)
 assert(u.gesture and u.gesture.moving and u.gesture.drawnAiming)
 return h,u,p,event,box,enemy
end
local h,u,p,event,box,enemy=setup(false);local before=C.copy(h.run.combat)
local x=box.x;assert(x>100,'requires the right edge of a ten-card hand')
for i=1,6 do event('card10','drag',64,enemy.x,enemy.y)end
assert(box.x==x,'pointer event rate advanced the source position clock')
h:update(.1);assert(math.abs(box.x-x*.4)<.00001,'source single-target position must lerp once with dt*6')
u.fastMode=true
for i=1,15 do h:update(.1)end
assert(math.abs(box.x)<.00001,'FAST mode left the aimed card in its old hand column')
assert(u.cardPositions[u.gesture.uid][1]==box.x,'moving aim lost the actual release origin')
unchanged(h.run.combat,before,'mouse aim interpolation changed core state')
-- Touch retains its existing free pointer pose; it never acquires mouse centring.
local ht,ut,pt,et,bt,enemyT=setup(true);local tx=bt.x
ht:update(.1);assert(bt.x==tx and math.abs(tx)>100,'touch aiming was forced to the mouse centre')
`, 'OFFICIAL_SOURCE_MOUSE_AIM_PASS');
});

test('official real drag release preserves the drawn origin and commits through only the mandatory preflight',t=>{
 runOfficial(t,`
local Run=require('abyss_run');local Theme=H.F.Theme
local function setup()
 local h,u,p,event,tap,drain=H.setup({'strike','defend','strike'},{'raven_adept'})
 local b=h.run.combat;local uid=b.hand[1].uid;local enemy=H.F.actorControl(p,'enemy1')
 event('card1','down',71);local pickup=u.gesture.origin;local px,py=pickup[1],pickup[2]
 event('card1','drag',71,enemy.x,enemy.y)
 h:update(.1) -- Source targeting moves with the animation clock, not pointer frequency.
 assert(u.gesture and u.gesture.moving and u.gesture.drawnValid and u.gesture.drawnTarget==1)
 local card=p:GetChild('card1');local drawn={card.x,card.y}
 assert(math.abs(drawn[2]-py)>1,'probe requires a moved reading card')
 return h,u,p,event,drain,b,uid,enemy,drawn,pickup,px,py
end
local h,u,p,event,drain,b,uid,enemy,drawn,pickup,px,py=setup()
assert(u.cardPositions[uid][1]==drawn[1] and u.cardPositions[uid][2]==drawn[2],'display origin cache stayed at the old hand pose')
assert(pickup[1]==px and pickup[2]==py,'live pose synchronization mutated pickup origin alias')
local renders={};local render=u.render;u.render=function(self,...)renders[#renders+1]=self.busy;return render(self,...)end
local playSelected=u.playSelected;local releasedDrawn
u.playSelected=function(self,...)local card=p:GetChild('card1');releasedDrawn={card.x,card.y};return playSelected(self,...)end
local start=u.feedback.start;local origin
u.feedback.start=function(self,before,battle,first,presentation,point)origin=point;return start(self,before,battle,first,presentation,point)end
local energy=b.energy;event('dragLayer','up',71,enemy.x,enemy.y)
assert(#renders==2 and renders[1]==true and renders[2]==true,'real drag must skip only the nonbusy intermediate render: '..#renders)
assert(origin and origin[1]==releasedDrawn[1] and origin[2]==releasedDrawn[2],'flight did not start at the actually drawn release pose')
assert(u.gesture==nil and u.carry==nil and b.energy==energy-1 and #b.hand==2)
local plays=0;for _,e in ipairs(b.events)do if e.kind=='play'then plays=plays+1 end end;assert(plays==1)
drain();event('card1','endDrag',71,enemy.x,enemy.y);event('card1','click',71,enemy.x,enemy.y)
assert(b.energy==energy-1 and #b.hand==2 and u.selected==nil,'released drag Click submitted or selected another card')
-- A real drag still cannot commit when the mandatory presentation preflight fails.
local h2,u2,p2,event2,drain2,b2,uid2,enemy2=setup();local before=C.copy(b2);local runPlay=Run.play;local calls=0
Run.play=function(...)calls=calls+1;return runPlay(...)end
local full=u2.render;local fail=true;u2.render=function(self,...)if fail then fail=false;assert(self.busy);error('DRAG_PREFLIGHT_FAIL')end;return full(self,...)end
event2('dragLayer','up',71,enemy2.x,enemy2.y);Run.play=runPlay
assert(calls==0 and not u2.busy and not u2.displayBattle);unchanged(b2,before,'drag preflight failure committed core state')
-- An invalid enemy drop remains a carry/target interaction, never a command.
local h3,u3,p3,event3,drain3,b3=setup();local before3=C.copy(b3);local count=0;local full3=u3.render
u3.render=function(self,...)count=count+1;return full3(self,...)end
event3('dragLayer','up',71,-500,0)
assert(count>0 and not u3.busy);unchanged(b3,before3,'invalid target drop committed a card')
`, 'OFFICIAL_REAL_DRAG_RELEASE_PASS');
 runOfficial(t,`
local h,u,p,event=H.setup({'strike','defend','strike'},{'raven_adept'})
assert(H.F.Theme.presentationProfile~='official-assets-first')
local enemy=H.F.actorControl(p,'enemy1')
event('card1','down',71);event('card1','drag',71,enemy.x,enemy.y);h:update(.1)
assert(u.gesture and u.gesture.moving and u.gesture.drawnValid and u.gesture.drawnTarget==1)
local count4=0;local full4=u.render
u.render=function(self,...)count4=count4+1;return full4(self,...)end
event('dragLayer','up',71,enemy.x,enemy.y)
assert(count4==4,'default real drag path changed: '..count4)
`, 'DEFAULT_REAL_DRAG_RELEASE_PASS',{},false);
});

const officialSingleDamageSetup=`
local Theme=H.F.Theme
local function start(id,fast)
 local h,u,p=H.setup({id},{'raven_adept'})
 local battle=h.run.combat;u.fastMode=fast==true
 u.selected=battle.hand[1].uid;u:render();u:playSelected(1)
 assert(u.feedback.current.kind=='play' and u.busy)
 return h,u,battle,p
end
`;
test('official proven single-hit contact and FAST action waits',t=>{
 runOfficial(t,officialSingleDamageSetup+`for _,id in ipairs({'strike','bash','anger','pommel_strike','headbutt'})do
 local h,u,b=start(id);local committed=b.enemies[1].hp
 assert(u.displayBattle.enemies[1].hp>committed,'core must commit before presentation '..id)
 h:update(.099)
 assert(u.feedback.current.kind=='play','source pre-contact .1 wait was skipped '..id)
 h:update(.002)
 assert(u.feedback.current.kind=='damage' and u.displayBattle.enemies[1].hp==committed,'extra play hold delayed contact '..id)
 h:update(.099);assert(u.feedback.current.kind=='damage','non-FAST post-contact .1 wait was skipped '..id)
 h:update(.002);assert(u.feedback.current==nil or u.feedback.current.kind~='damage','duplicate DamageAction wait remained '..id)
end
local h,u,b=start('strike',true);h:update(.101);assert(u.feedback.current.kind=='damage')
h:update(0);assert(not u.busy,'FAST must not invent the non-FAST post-contact wait')
`, 'OFFICIAL_SINGLE_DAMAGE_TIMING_PASS');
});

test('official proven single-hit flight interpolation and contact continuity',t=>{
 runOfficial(t,officialSingleDamageSetup+`local h,u,b,p=start('strike');local flight=u.feedback.flight;local card=p:GetChild('feedback'):GetChild('playedCard')
local dx=flight.tx-flight.x;assert(math.abs(dx)>1,'flight probe needs distinct X endpoints')
local previous=0
for i=1,9 do
 h:update(.01);local progress=(card.x-flight.x)/dx
 assert(progress>=previous and progress<=1,'played card moved backwards or overshot');previous=progress
end
h:update(.009);local near=(card.x-flight.x)/dx
assert(near>.96,'source-contact flight remained near its old .2s starting pose')
h:update(.002)
assert(math.abs(card.x-flight.tx)<.001 and math.abs(card.y-(flight.ty-(flight.stop or 0)))<.001,'contact must complete the flight')
assert(1-near<.04,'contact introduced a mid-flight snap')
`, 'OFFICIAL_SINGLE_DAMAGE_TIMING_PASS');
});

test('official proven single-hit source exceptions and default theme isolation',t=>{
 runOfficial(t,officialSingleDamageSetup+`-- Source exceptions retain their explicit VFX, action waits and existing gates.
for _,id in ipairs({'bludgeon','cleave','twin_strike','iron_wave','defend'})do
 local h,u,b=start(id);h:update(.101)
 assert(u.feedback.current.kind=='play','unverified source group was generalized '..id)
end
local h,u,b=start('strike');local previous=Theme.presentationProfile;Theme.presentationProfile=nil
h:update(.101);assert(u.feedback.current.kind=='play','default theme timing changed');Theme.presentationProfile=previous
`, 'OFFICIAL_SINGLE_DAMAGE_TIMING_PASS');
});

test('official targeting keeps arrows and live HP without detached combat simulation',t=>{
 runOfficial(t,`
local Damage=require('abyss_battle_damage_view')
Damage.preview=function()error('official card aim simulated the whole battle')end
Damage.potionPreview=function()error('official potion aim simulated the whole battle')end
local h,u,p,event,tap,drain=H.setup({'strike','defend'},{'raven_adept'})
h.run.potions={'fire_potion'};h:refresh()
local enemy=assert(require('abyss_monster_surfaces').get(p):find(h.run.combat.enemies[1].id))
local hp=h.run.combat.enemies[1].hp
event('potion1','down',7);event('potion1','drag',7,enemy.x,enemy.y)
event('potion1','up',7,enemy.x,enemy.y);event('potion1','click',7,enemy.x,enemy.y)
assert(not u.potionAim and not u.potionMenu,'dragged bottle cannot arm or open the menu')
assert(h.run.potions[1]=='fire_potion' and h.run.combat.enemies[1].hp==hp)
tap('potion1',8);assert(u.potionMenu and not u.potionAim)
local use=p:GetChild('potionHelp'):GetChild('potionPopup'):GetChild('use')
use.listeners.down({touchId=9});use.listeners.up({touchId=9});assert(use.click({touchId=9}))
assert(u.potionAim and not u.potionAim.moving and not u.potionMenu)
assert(not p:GetChild('dragLayer').visible,'click-only potion aim must not render the drag arrow')
assert(not enemy:GetChild('damagePreview').visible)
assert(h.run.combat.enemies[1].hp==hp)
tap('enemy1',10);drain()
assert(h.run.combat.enemies[1].hp==hp-20 and h.run.potions[1]==nil)
event('enemy1','click',10)
assert(h.run.combat.enemies[1].hp==hp-20,'late target click cannot apply potion damage twice')
local strike
for index,card in ipairs(h.run.combat.hand)do if card.cardId=='strike'then strike='card'..index;break end end
assert(strike,'missing actual attack in the hand')
event(strike,'down',11);event(strike,'drag',11,enemy.x,enemy.y)
assert(u.gesture and u.gesture.moving)
assert(p:GetChild('dragLayer'):GetChild('aim1').visible,'card targeting must retain the arrow')
assert(not enemy:GetChild('damagePreview').visible)
assert(h.run.combat.enemies[1].hp==hp-20)
-- Group targeting is a reticle rule, independent of simulated future HP.
local h2,u2,p2,event2,_,drain2=H.setup({'cleave','defend'},{'raven_adept','raven_adept'})
local battle=h2.run.combat
local surfaces=require('abyss_monster_surfaces').get(p2)
local boxes={(surfaces:find(battle.enemies[1].id)),(surfaces:find(battle.enemies[2].id))}
local before={battle.enemies[1].hp,battle.enemies[2].hp}
local function slotFor(id)
 for index,card in ipairs(battle.hand)do if card.cardId==id then return 'card'..index,card.uid end end
 error('missing legal hand card '..id)
end
local function targetCorners(expected)
 for _,box in ipairs(boxes)do
  local hit=box:GetChild('hit')
  local halfX,halfY=hit.sizeDeltaX/2,hit.sizeDeltaY/2
  for _,x in ipairs({-1,1})do for _,y in ipairs({-1,1})do
   local horizontal=box:GetChild('targetH'..x..'_'..y)
   local vertical=box:GetChild('targetV'..x..'_'..y)
   assert(horizontal.visible==expected and vertical.visible==expected,'AoE/self target corner')
   assert(math.abs(horizontal.x-(hit.x+x*(halfX-horizontal.sizeDeltaX/2)))<1e-7 and math.abs(horizontal.y-(hit.y+y*halfY))<1e-7,'horizontal marker must extend inward')
   assert(math.abs(vertical.x-(hit.x+x*halfX))<1e-7 and math.abs(vertical.y-(hit.y+y*(halfY-vertical.sizeDeltaY/2)))<1e-7,'vertical marker must extend inward')
  end end
  assert(not box:GetChild('damagePreview').visible,'future HP label must stay absent')
 end
end
local cleave,cleaveUid=slotFor('cleave')
assert(C.canPlay(battle,cleaveUid))
event2(cleave,'down',20);event2(cleave,'drag',20,boxes[1].x,boxes[1].y)
assert(u2.gesture and u2.gesture.moving)
targetCorners(true)
assert(battle.enemies[1].hp==before[1] and battle.enemies[2].hp==before[2],'aim must not alter live HP')
event2('dragLayer','up',20,boxes[1].x,boxes[1].y);drain2()
assert(battle.enemies[1].hp==before[1]-8 and battle.enemies[2].hp==before[2]-8,'legal AoE must still damage both enemies')
local defend,defendUid=slotFor('defend')
assert(C.canPlay(battle,defendUid))
event2(defend,'down',21);event2(defend,'drag',21,boxes[1].x,boxes[1].y)
assert(u2.gesture and u2.gesture.moving)
targetCorners(false)
local block=battle.player.block
event2('dragLayer','up',21,boxes[1].x,boxes[1].y);drain2()
assert(battle.player.block==block+5,'legal self card must retain real block')
`, 'OFFICIAL_TARGET_NO_SIMULATION_PASS');
});

test('official candidate preserves real ten-card dual-enemy combat through cancellation, dragging and turns',t=>{
 runOfficial(t,`
local deck={};for i=1,12 do deck[i]='strike'end
local h,u,p,event,tap,drain,toggle,root=H.setup(deck,{'raven_adept','jaw_worm'})
local b=h.run.combat
assert(#b.hand==5 and #b.enemies==2)
C.draw(b,20);h:refresh();h:update(1)
assert(#b.hand==10 and #b.draw==2,'real draw must enforce ten-card cap')
local seen={}
for i,c in ipairs(b.hand)do
 assert(not seen[c.uid] and C.cardDefinition(b,c).id=='strike');seen[c.uid]=true
 assert(p:GetChild('card'..i).visible,'legal hand slot missing')
end
assert(H.F.actorControl(p,'enemy1').visible and H.F.actorControl(p,'enemy2').visible)
local dataBefore=C.copy(H.F.Data);local before=C.copy(b)
-- The shared native mock does not initialize static images from the layout.
-- Bind precisely the generated image IDs, then fail if render substitutes them.
local function specChild(node,name)
 for _,v in ipairs(node.children or {})do if v.name==name then return v end end
 error('missing generated child '..name)
end
local layout=require('abyss_ui_layout');local stage
for _,v in ipairs(layout)do if v.name=='stage'then stage=v end end
local battle=specChild(stage,'battlePanel')
local textures={}
local function bindImages(control,generated)
  if generated.kind=='image'then
   control:SetImage('static',generated.image);textures[#textures+1]={control,generated.image}
  else for _,part in ipairs(generated.children or{})do bindImages(control:GetChild(part.name),part)end end
end
for i=1,10 do
 local card=p:GetChild('card'..i);local spec=specChild(battle,'card'..i)
 for _,name in ipairs({'stsReferenceBack','stsReferenceChrome'})do bindImages(card:GetChild(name),specChild(spec,name))end
end
h:refresh();u:render()
for _,entry in ipairs(textures)do assert(entry[1].imageId==entry[2],'render replaced official card texture')end
-- Exercise the shared native cost material and authoritative number palette,
-- real cost painter as well as red/green changes and insufficient-energy ink.
local Skin=require('abyss_card_skin');local theme=H.F.Theme
local card=p:GetChild('card1');local number=card:GetChild('cost')
local ink=theme.cardSkin.costText
local battleInk=theme.cardSkin.battleCostText
assert(ink.r==255 and ink.g==248 and ink.b==216,'shared official coin neutral ink')
assert(battleInk.r==255 and battleInk.g==248 and battleInk.b==216,'battle coin neutral ink')
local function colour(actual,expected,label)
 assert(actual and actual.r==expected.r and actual.g==expected.g and actual.b==expected.b,label)
end
colour(number.fontColor,battleInk,'live battle neutral cost')
local paint={color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end}
local definition=C.cardDefinition(b,b.hand[1])
for _,case in ipairs({
 {cost=0,baseCost=1,tone=theme.cardSkin.costTone.down,direction='↓'},
 {cost=2,baseCost=1,tone=theme.cardSkin.costTone.up,direction='↑'},
 {cost=1,baseCost=1,dim=true,blockReason='insufficient_energy',tone=theme.cardSkin.costTone.up,direction=''},
 {cost=1,baseCost=1,dim=true,blockReason='invalid_target',tone=ink,direction=''},
 {cost=1,baseCost=1,tone=ink,direction=''},
})do
 Skin.apply(card,definition,paint,case)
 colour(number.fontColor,case.tone,'live cost semantic ink')
 assert(card:GetChild('costDirection').text==case.direction,'live cost direction')
 case.surfaceScope='battle'
 Skin.apply(card,definition,paint,case)
 colour(number.fontColor,case.tone==ink and battleInk or case.tone,'battle scoped semantic ink')
 assert(card:GetChild('costDirection').text==case.direction,'battle scoped cost direction')
end
local costless=C.copy(definition);costless.cost=-2
Skin.apply(card,costless,paint,{surfaceScope='battle'})
local costMaterial=card:GetChild('stsReferenceCost'):GetChild('costMaterial')
assert(not costMaterial.visible and not number.visible,'costless card keeps a coin')
u:render();assert(costMaterial.visible and number.visible,'live shared cost material not restored')
colour(number.fontColor,battleInk,'battle neutral ink restored after semantic cost changes')
unchanged(b,before,'official image binding mutated Combat')
unchanged(H.F.Data,dataBefore,'official image binding mutated Core data')
-- Selection alone is presentation-only. A resize invalidates the held pointer,
-- including a late release/click after another pointer makes a fresh selection.
event('card1','down',7);h:resize(1600,900)
tap('card1',8);assert(u.selected==b.hand[1].uid)
event('card1','up',7);event('card1','click',7)
unchanged(b,before,'cancelled touch committed a replacement selection')
tap('card1',8);assert(u.selected==nil)
unchanged(b,before,'selection/cancel changed combat')
-- Successful drag aims at the second real enemy and spends one energy once.
local target=H.F.actorControl(p,'enemy2');local hp,otherHP=b.enemies[2].hp,b.enemies[1].hp
b.enemies[1].sourcePosition={x=-600,y=0};b.enemies[2].sourcePosition={x=-100,y=0};u:render()
target=H.F.actorControl(p,'enemy2')
event('card1','down',9);event('card1','drag',9,target.x,target.y)
event('dragLayer','up',9,target.x,target.y);drain()
assert(b.energy==2 and #b.hand==9 and b.enemies[2].hp==hp-6,'targeted drag did not commit real Strike')
assert(b.enemies[1].hp==otherHP,'targeted drag damaged the unselected enemy')
local committed=C.copy(b)
event('card1','endDrag',9,target.x,target.y);event('card1','up',9);event('card1','click',9)
unchanged(b,committed,'late drag events replayed a committed card')
-- Moving drag interrupted by a modal must not revive on return.
event('card1','down',10);event('card1','drag',10,-285,0);toggle()
event('card1','up',10);event('card1','endDrag',10);event('card1','click',10)
assert(u.selected==nil and u.gesture==nil and not p:GetChild('dragLayer').visible)
unchanged(b,committed,'modal-cancelled drag spent energy or dealt damage')
local playerHP=b.player.hp
tap('endTurn',11);drain()
assert(b.turn==2 and b.energy==3 and b.player.hp<playerHP,'enemy damage and next-turn refill missing')
assert(p:GetChild('energy').text=='3/3')
for _,entry in ipairs(textures)do assert(entry[1].imageId==entry[2],'hand refresh lost official texture')end
unchanged(H.F.Data,dataBefore,'gameplay mutated generated Core data')
-- A dead preview target must not make Clash glow when the other real target
-- is rejected by its original only-attacks rule.
local ch,cu,cp,_,_,_,_,cr=H.setup({'clash','defend'},{'raven_adept','jaw_worm'})
local cb=ch.run.combat;cb.enemies[1].hp=0;cu.target=1;ch:refresh()
for i,card in ipairs(cb.hand)do if card.cardId=='clash'then
 assert(not C.canPlay(cb,card.uid,1)and not C.canPlay(cb,card.uid,2))
 assert(not cp:GetChild('card'..i):GetChild('nativePlayableRim').visible,'Clash has no legal target but glows')
end end
-- Shortcut retains the existing modal transaction identity, including a
-- mandatory choice that opens/closes between physical Down and Up.
local rh=cp:GetChild('topBar'):GetChild('battleRoute'):GetChild('hit')
local function routeEvent(kind,id)return rh.listeners[kind]({touchId=id})end
routeEvent('down',700);ch.choiceUI.generation=ch.choiceUI.generation+1
routeEvent('up',700);assert(not routeEvent('click',700)and not ch.routeOpen)
ch.choiceUI.visible=true
routeEvent('down',701);routeEvent('up',701);assert(not routeEvent('click',701)and not ch.routeOpen)
ch.choiceUI.visible=false
routeEvent('down',702);routeEvent('up',702);assert(routeEvent('click',702)and ch.routeOpen)
assert(cr:GetChild('mapPanel'):GetChild('previewBack'):GetChild('label').text=='返回战斗')
assert(ch:closeExit()and not ch.routeOpen and ch.mode=='battle')
assert(cr:GetChild('mapPanel'):GetChild('previewBack'):GetChild('label').text~='返回战斗')
`, 'OFFICIAL_RUNTIME_COMBAT_PASS');
});

test('official map return paints four states through the existing battle route',t=>{
 runOfficial(t,`
local host,_,panel,_,_,_,_,root=H.setup({'strike','defend'},{'raven_adept'})
local route=panel:GetChild('topBar'):GetChild('battleRoute'):GetChild('hit')
route.listeners.down({touchId=1});route.listeners.up({touchId=1})
assert(route.click({touchId=1})and host.routeOpen)
local back=root:GetChild('mapPanel'):GetChild('previewBack')
local label,hit,face=back:GetChild('label'),back:GetChild('hit'),assert(back:GetChild('v25Face'))
local surface=assert(face:GetChild('roundedButtonState'))
local material=assert(surface:GetChild('v25Flag'))
local action=H.F.Theme.officialAssets.actionButton
local function state(expected)
 assert(#face:GetChildren()==1 and surface.visible,'map return must reuse one visible material')
 local scale=expected=='pressed' and action.pressedScale or 1
 assert(surface.localScaleX==scale and surface.localScaleY==scale and surface.scale[3]==1,
     'map return scale '..expected)
 local palette=expected=='disabled' and action.disabled or action.secondary[expected]
 for index,layer in ipairs({'rim','cloth'})do
  local parts=material:GetChild(layer):GetChildren()
  assert(#parts>0,'missing map return material '..layer)
  for _,part in ipairs(parts)do
   sameColour(part.imageColor,palette[index],'map return '..expected..' '..layer..' '..part.name)
  end
 end
end
assert(back.visible and label.text=='返回战斗');state('normal')
hit.listeners.enter({});state('hover')
hit.listeners.down({touchId=703});state('pressed')
hit.listeners.endDrag({touchId=703});state('normal')
assert(not hit.click({touchId=703})and host.routeOpen)
hit.listeners.down({touchId=704});hit.listeners.up({touchId=704})
assert(hit.click({touchId=704})and not host.routeOpen and host.mode=='battle')
assert(not back.visible and label.text~='返回战斗');state('disabled')
print('OFFICIAL_MAP_RETURN_STATES_PASS')
`, 'OFFICIAL_MAP_RETURN_STATES_PASS');
});


test('official reward return uses the shared states and restores the same unclaimed reward',t=>{
 runOfficial(t,`
local Run=require('abyss_run')
local host,_,panel,_,tap,_,_,root=H.setup({'strike','defend'},{'raven_adept'})
local back=root:GetChild('combatRewards')
local hit,face=back:GetChild('hit'),back:GetChild('v25Face')
local function state(expected)
 for _,name in ipairs({'normal','hover','pressed','disabled'})do
  assert(face:GetChild(name).visible==(name==expected),'reward return state '..name)
 end
end
for _,enemy in ipairs(host.run.combat.enemies)do enemy.hp=0 end
assert(Run.finishCombat(host.run));host:refresh()
local rewards,gold=host.run.rewards,host.run.gold
tap('continue',707)
assert(host.run.phase=='map' and back.visible);state('normal')
hit.listeners.enter({});state('hover')
hit.listeners.down({touchId=708});state('pressed')
hit.listeners.endDrag({touchId=708});state('normal')
assert(not hit.click({touchId=708}) and host.run.phase=='map')
hit.listeners.down({touchId=709});hit.listeners.up({touchId=709})
assert(hit.click({touchId=709}) and not back.visible)
assert(host.run.phase=='reward' and host.run.rewards==rewards and host.run.gold==gold)
assert(panel:GetChild('rewardList').visible);state('disabled')
print('OFFICIAL_REWARD_RETURN_STATES_PASS')
`, 'OFFICIAL_REWARD_RETURN_STATES_PASS');
});


test('official rewards preserve the card picker through a map preview and keep settings separate',t=>{
 runOfficial(t,`
local GameUI=require('abyss_game_ui')
local original=GameUI.new
GameUI.new=function(root,data,presentation,event,platform)
 platform.presentationReady=function()return true end
 return original(root,data,presentation,event,platform)
end
local Gate=require('abyss_page_reveal')
local F=H.F
local host,ui,battle,event,tap,_,_,root=H.setup({'bludgeon'},{'acid_slime_s'})
local gate=assert(host.pageReveal)
local cover=root:GetChild('pageReveal')
local rewards=battle:GetChild('rewardList')
local picker=battle:GetChild('rewardStage')
local map=root:GetChild('mapPanel')
local function frame()
 host:update(1/60)
 if gate:step(Gate.intent(host)) then host:refresh()end
 gate:paint(not host.exitOpen or host.routeOpen)
end
local function actor()
 local exists,box=pcall(F.actorControl,battle,'enemy1')
 return exists and box.visible
end
local function uncovered(stage)
 assert(not cover.visible and not gate:covered(),stage..' flashed the page cover')
end
for _=1,6 do frame()end
local combat=host.run.combat
assert(actor() and battle.visible and combat.enemies[1].hp>0 and not rewards.visible)
uncovered('ready battle')
tap('card1',201);tap('enemy1',201)
assert(combat.enemies[1].hp<=0 and actor(),'public lethal card must leave a visible actor for feedback')
uncovered('lethal input')
local actorGone,rewardVisible=false,false
for _=1,240 do
 frame()
 local present=actor()
 uncovered(present and 'before final enemy disappeared' or 'after final enemy disappeared')
 assert(not actorGone or not present,'the retired enemy returned')
 actorGone=not present
 if rewards.visible then
  assert(actorGone and battle.visible and host.run.phase=='reward','reward painted before feedback retired the last actor')
  rewardVisible=true;break
 end
end
assert(actorGone and rewardVisible,'untouched-HP public lethal input did not publish rewards')
local function expectReward(listVisible,pickerVisible)
 uncovered(pickerVisible and 'reward picker' or 'reward list')
 assert(battle.visible and not actor() and not map.visible and rewards.visible==listVisible and picker.visible==pickerVisible)
end
for _=1,4 do frame();expectReward(true,false)end
host.run.rewards.cards[1]='perfected_strike'
host.run.rewards.cardUpgrades={[1]=true}
battle:GetChild('cardReward').click();expectReward(false,true)
for _=1,4 do frame();expectReward(false,true)end
local card=battle:GetChild('card1')
local label=card:GetChild('label')
local text=require('abyss_card_display')
local expected='造成6点伤害。手牌、抽牌堆和弃牌堆中每有一张『剑势』系列牌，基础伤害增加3点。'
assertWrappedBody(label.text,expected,label.sizeDeltaX,label.fontSize,'upgraded_long_reward_body')
local font,fits=text.fitBody(expected,{label.sizeDeltaX,label.sizeDeltaY})
assert(fits and not text.bodyOverflows(label),'upgraded long reward body overflowed')
assert(label.fontSize==font and label.fontSize>=F.Theme.font.minimum and not label.adaptiveFontSize,
 'upgraded long reward body lost its measured font')
event('card1','down',210);host:update(.36)
assert(ui.info and ui.info.kind=='rewardCard' and not battle:GetChild('statusInfo').visible)
event('card1','up',210);event('card1','click',210)
assert(not ui.info and not host.run.rewards.cardResolved,'reading selected a reward')

local count=#host.run.deck
tap('card1',205);expectReward(true,false)
for _=1,4 do frame();expectReward(true,false)end
assert(#host.run.deck==count+1 and host.run.rewards.cardResolved,'public pick must claim exactly one card')
battle:GetChild('continue').click()
local function expectLocalMapReturn()
 assert(not cover.visible and not host.pageReveal:covered(),'a ready map return must avoid a fullscreen transition')
 assert(host.run.phase=='map' and map.visible and not battle.visible and host.mapUI.navigationEnabled,
  'the completed reward must return to a visible and interactive map')
end
for _=1,8 do frame();expectLocalMapReturn()end
`,'PC13_OFFICIAL_REWARD_FRAMES_PASS');
});

test('official card confirmation keeps the battlefield visible while selecting and playing Defend',t=>{
 runOfficial(t,`
local h,u,p,event,tap,drain=H.setup({'defend','strike'},{'spike_slime_s','acid_slime_m'})
local b=h.run.combat
local area=p:GetChild('playArea')
local label,hit=area:GetChild('label'),area:GetChild('hit')
assert(not area.visible,'confirmation area must start hidden')
local slots={}
for i,card in ipairs(b.hand)do slots[card.cardId]=i end
local defend,strike='card'..slots.defend,'card'..slots.strike
local uid=b.hand[slots.defend].uid
local before=C.copy(b)
tap(defend,71)
assert(u.selected==uid and area.visible,'Defend must enable the field click target')
assert(not area:GetChild('line') and not area:GetChild('officialButtonBacking') and #area:GetChildren()==2,
 'selecting a card must not paint a line or a backing across the battlefield')
assert(p:GetChild('dragLayer'):GetChild('line').kind=='container',
 'the drag boundary anchor must have no visible surface')
assert(label.text=='' and hit.kind=='cursorArea' and hit.raycastTarget,
 'Defend must retain the same transparent confirmation target')
assert(hit.sizeDeltaX==area.sizeDeltaX and hit.sizeDeltaY==area.sizeDeltaY,'confirmation target must still cover the field')
unchanged(b,before,'selection played the card')
tap(defend,72)
assert(not u.selected and not area.visible,'tapping the same card must cancel confirmation')
tap(strike,73)
assert(u.selected and area.visible and hit.sizeDeltaY==720,
 'a tapped attack must receive empty clicks across the battlefield')
local function field(kind,touch,x,y) event('playArea',kind,touch,x,y) end
field('down',74,0,240);field('up',74,0,240);field('click',75,0,240)
assert(u.selected,'a foreign tap must not cancel the selected attack')
field('click',74,0,240)
assert(not u.selected and not area.visible,'tapping empty ground must cancel the selected attack')
unchanged(b,before,'cancelling selection changed combat')
event(strike,'down',77);event(strike,'drag',77,0,50);event('dragLayer','up',77,0,50)
assert(u.carry and u.carry.aiming and not area.visible,'dragging into aim must retain desktop targeting')
field('down',78,0,50);field('up',78,0,50);field('click',78,0,50)
assert(u.carry and u.selected,'empty clicks must preserve established desktop aim')
assert(u:cancelAim() and not u.selected and not u.carry,'explicit cancel must clear established aim')
unchanged(b,before,'aim cancellation changed combat')
tap(defend,75);tap('playArea',76);drain()
assert(hit.sizeDeltaX==1200 and hit.sizeDeltaY==272,'restoring field confirmation must restore its original limits')
assert(not area.visible and not u.selected,'played card left confirmation visible')
assert(b.energy==before.energy-1 and b.player.block==before.player.block+5 and #b.hand==#before.hand-1,
 'the transparent field must still play Defend exactly once')
`, 'OFFICIAL_TRANSPARENT_CARD_CONFIRM_PASS');
});

test('official candidate keeps C-mode, repeated pile modals, real victory and return-map controls live',t=>{
 runOfficial(t,`
local F=H.F
local h,root=F.fixture();assert(F.start(h));assert(H.Run.startCombat(h.run,'raven_adept_solo'))
h.run.combat=C.new(F.Data,{deck={'strike','strike','strike','strike','strike','strike'},enemies={'raven_adept','jaw_worm'}})
h:refresh();local u,p,b=h.battleUI,root:GetChild('battlePanel'),h.run.combat
assert(not u.dragEnabled,'C-mode must not expose drag capabilities')
local hp=b.enemies[1].hp
F.click(root,'battlePanel','card1');assert(u.selected==b.hand[1].uid and b.energy==3)
F.click(root,'battlePanel','enemy1');assert(b.energy==2 and b.enemies[1].hp==hp-6)
assert(#b.discard==1 and #b.draw==1)
-- Twenty round trips with real nonempty draw/discard sources; reject commands
-- while covered and verify every return restores the same active combat owner.
for i=1,20 do
 local kind=i%2==0 and 'discard' or 'draw';local before=C.copy(b)
 local hit=p:GetChild(kind..'Icon'):GetChild('hit')
 assert(hit.visible and hit.raycastTarget and hit.click({touchId=100+i}))
 h:update(0)
 assert(h.deckUI.visible and h.deckUI.pileKind==kind and not u.active)
 local modal=root:GetChild('deckPanel');local grid=modal:GetChild('pileGrid')
 assert(grid.visible and grid.itemCount==#b[kind] and not modal:GetChild('grid').visible)
 local bindings=0
 for control,binding in pairs(h.deckUI.bindings)do
  assert(control.alive,'repeated pile views retained a destroyed native control')
  if binding.generation==h.deckUI.generation then
   bindings=bindings+1
   local found=false
   for _,card in ipairs(b[kind])do if card.uid==binding.uid then found=true end end
   assert(found,'pile view bound a UID outside the real combat pile')
  end
 end
 assert(bindings==#b[kind],'repeated pile view lost its current native binding')
 u:endTurn();u:playSlot(1)
 unchanged(b,before,'covered battle accepted a command')
 assert(root:GetChild('deckPanel'):GetChild('close'):GetChild('hit').click({touchId=100+i}))
 assert(not h.deckUI.visible and u.active and h.run.combat==b)
 assert(not grid.visible and grid.itemCount==0,'closed pile retained active native items')
 unchanged(b,before,'pile round trip mutated combat')
end
F.click(root,'battlePanel','card1');F.click(root,'battlePanel','enemy2')
assert(b.energy==1,'C-mode failed after repeated page lifecycle')
-- A separate legal one-card encounter reaches victory via actual card input,
-- not by editing HP or injecting reward phase/state.
local win,view,panel,event,tap,drain,toggle,winRoot=H.setup({'bludgeon'},{'acid_slime_s'})
tap('card1',201);tap('enemy1',201);drain()
assert(win.run.phase=='reward' and panel:GetChild('rewardList').visible)
for _,kind in ipairs({'draw','discard'})do
 local hit=panel:GetChild(kind..'Icon'):GetChild('hit')
 assert(not hit.visible and not hit.click({touchId=202}) and not win.deckUI.visible,'reward retained battle pile input')
end
panel:GetChild('cardReward').click();assert(panel:GetChild('rewardStage').visible)
toggle();assert(view.active and panel:GetChild('rewardStage').visible)
local count=#win.run.deck
tap('card1',203);drain()
assert(#win.run.deck==count+1 and win.run.rewards.cardResolved,'real card reward not claimed')
panel:GetChild('continue').click();win:refresh()
assert(win.run.phase=='map' and win.mode=='map' and not view.active)
assert(winRoot:GetChild('mapPanel').visible and not panel.visible,'reward did not restore map page')
local before=C.copy(win.run)
event('card1','up',201);event('card1','click',201)
unchanged(win.run,before,'late battle pointer acted after return to map')
`, 'OFFICIAL_RUNTIME_FLOW_PASS');
});

test('official three-bottle HUD renders metadata while click-only use validates fresh core state',t=>{
 runOfficial(t,`
local Run=require('abyss_run');local Candidate=require('abyss_run_potion_candidate')
local deck={};for i=1,10 do deck[i]='strike'end
deck[10]='bash' -- Automatic hover needs an actual keyword-bearing card.
local h,u,p,event,tap,drain=H.setup(deck,{'raven_adept','jaw_worm'})
for _,id in ipairs({'fire_potion','dexterity_potion','block_potion'})do assert(Run.obtainPotion(h.run,id))end
local battle=h.run.combat;C.draw(battle,10)
local keyword;for i,card in ipairs(battle.hand)do if card.cardId=='bash'then keyword=i;break end end
assert(#battle.hand==10 and keyword)
battle.hand[2],battle.hand[keyword]=battle.hand[keyword],battle.hand[2]
u:render();h:update(.1)
local calls={};local prepare=Candidate.prepare
Candidate.prepare=function(run,slot,...)calls[#calls+1]=slot;return prepare(run,slot,...)end
local whole=Run.potionView
Run.potionView=function(...)error('official idle HUD must not stage the inventory')end
local before,data=C.copy(battle),C.copy(h.run.data)
u:render();event('card2','enter',1);h:update(.36)
assert(u.info and u.info.transient,'three-bottle hover did not open tooltip')
event('card2','exit',1)
event('card2','down',2)
local enemy=H.F.actorControl(p,'enemy1')
event('card2','drag',2,enemy.x,enemy.y);event('dragLayer','up',2,-900,-900)
assert(#calls==0,'hover/tooltip/card cancel staged potion effects')
assert(not u.selected and not u.gesture)
unchanged(battle,before,'metadata render changed combat/RNG')
unchanged(h.run.data,data,'metadata render changed definitions')
assert(h.run.potions[1]=='fire_potion' and h.run.potions[2]=='dexterity_potion' and h.run.potions[3]=='block_potion')
assert(u.potionViewCache[1].canUse==nil,'metadata fabricated a gameplay eligibility decision')
local value=u.potionViewCache[1].effects[1].value
u.potionViewCache[1].effects[1].value=-999;u:render()
assert(u.potionViewCache[1].effects[1].value==value,'metadata effects aliased a definition')
-- Popup eligibility remains an immediate selected-slot query, not metadata.
tap('potion3',3);assert(u.potionMenu and #calls>0)
for _,slot in ipairs(calls)do assert(slot==3,'popup staged an unselected bottle')end
local popup=p:GetChild('potionHelp'):GetChild('potionPopup')
assert(popup:GetChild('use').interactable)
local count=#calls;battle.player.block=2147483647
assert(popup:GetChild('use').click()==false,'stale popup used newly invalid block potion')
assert(#calls>count and h.run.potions[3]=='block_potion' and not u.busy)
battle.player.block=0
count=#calls
assert(popup:GetChild('use').click());drain()
for i=count+1,#calls do assert(calls[i]==3,'selected potion Use staged another inventory slot')end
assert(not h.run.potions[3] and battle.player.block==12)
-- A dragged bottle must remain inert and cannot become a late popup click.
event('potion1','down',8);count=#calls
event('potion1','drag',8,enemy.x,enemy.y)
event('potion1','up',8,enemy.x,enemy.y);event('potion1','click',8,enemy.x,enemy.y)
assert(#calls==count and not u.potionAim and not u.potionMenu,'dragged bottle entered click-only use')
-- Fresh action checks still apply when an in-place choice appears after Down.
tap('potion1',9);assert(u.potionMenu and not u.potionAim)
local use=popup:GetChild('use')
use.listeners.down({touchId=10});battle.pendingChoice={}
count=#calls;use.listeners.up({touchId=10})
assert(use.click({touchId=10})==false and #calls>count and not u.potionAim,'Use trusted stale potion metadata')
assert(u.potionMenu and h.run.potions[1]=='fire_potion','stale Use closed the popup or consumed the bottle')
battle.pendingChoice=nil
local dismiss=popup:GetChild('dismiss')
dismiss.listeners.down({touchId=11});dismiss.listeners.up({touchId=11});assert(dismiss.click({touchId=11}))
Candidate.prepare=prepare
-- Unknown stored IDs remain occupied physical slots, never fabricated vacancies.
h.run.potions[3]='not_a_potion';u:render()
assert(u.potionViewCache[3].id=='not_a_potion' and u.potionViewCache[3].canUse==nil)
h.run.potions[3]=nil;u:render()
`, 'OFFICIAL_POTION_METADATA_PASS');
 runOfficial(t,`
local Run=require('abyss_run');local h,u=H.setup({'strike','defend'},{'raven_adept'})
assert(H.F.Theme.presentationProfile~='official-assets-first')
assert(Run.obtainPotion(h.run,'fire_potion'))
local whole=Run.potionView;local views=0
Run.potionView=function(...)views=views+1;return whole(...)end
u:render();assert(views==1 and u.potionViewCache[1].canUse~=nil)
Run.potionView=whole
`, 'DEFAULT_POTION_INVENTORY_VIEW_PASS',{},false);
});

test('official reward card picker keeps owned relics visible when inspecting a potion',t=>{
 runOfficial(t,`
local Run=require('abyss_run')
local host,ui,battle,_,_,_,_,root=H.setup({'strike','defend'},{'raven_adept'})
assert(Run.obtainPotion(host.run,'speed_potion'))
host.run.combat.enemies[1].hp=0;host.run.combat.phase='victory'
assert(Run.finishCombat(host.run));host:refresh()
battle:GetChild('cardReward').click()
local picker=battle:GetChild('rewardStage')
local bar=root:GetChild('relicBar')
local slot=bar:GetChild('slot1')
local relicHit=slot:GetChild('hit')
assert(picker.visible and bar.visible and slot.visible)
assert(relicHit.listeners.enter())
local potionHit=root:GetChild('potionEntry'):GetChild('slot1'):GetChild('hit')
potionHit.listeners.down({touchId=1});potionHit.listeners.up({touchId=1})
assert(potionHit.click({touchId=1}))
local popup=root:GetChild('potionPanel')
assert(popup.visible and picker.visible and ui.rewardScreen=='cards')
assert(bar.visible and slot.visible,'opening the potion popup hid the relic row')
assert(popup.y+popup.sizeDeltaY/2 < slot.y-relicHit.sizeDeltaY/2,'potion popup overlaps the relic row')
assert(not bar:GetChild('tooltip').visible and not relicHit.listeners.enter())
assert(not relicHit.click(),'an outside relic click must not open its details beneath the potion popup')
assert(not popup:GetChild('use').interactable and popup:GetChild('discard').interactable)
assert(popup:GetChild('dismiss').click())
assert(not popup.visible and picker.visible and bar.visible and relicHit.listeners.enter())
assert(host.run.potions[1]=='speed_potion' and not host.run.rewards.cardResolved)
`, 'OFFICIAL_POTION_RELIC_HUD_PASS');
});

test('official hover refresh touches poses only and falls back on turn, UID and viewport changes',t=>{
 runOfficial(t,`
local deck={};for i=1,10 do deck[i]='strike'end
deck[10]='bash' -- Slot3's delayed hover must exercise a real keyword tooltip.
local h,u,p,event=H.setup(deck,{'raven_adept','jaw_worm'});local c=h.run.combat
C.draw(c,10)
local keyword;for i,card in ipairs(c.hand)do if card.cardId=='bash'then keyword=i;break end end
assert(#c.hand==10 and keyword)
c.hand[3],c.hand[keyword]=c.hand[keyword],c.hand[3]
u:render();h:update(.1)
local renders,previews=0,0;local full=u.render;local preview=C.cardPreview
u.render=function(self,...)renders=renders+1;return full(self,...)end
C.cardPreview=function(...)previews=previews+1;return preview(...)end
local before=C.copy(c)
event('card2','enter',1);assert(u.hover==2 and renders==0 and previews==0)
event('card2','exit',1);event('card3','enter',2)
assert(u.hover==3 and renders==0 and previews==0,'hover must not rebuild ten card rules')
unchanged(c,before,'hover changed combat state')
h:update(.36);assert(u.info and u.info.transient)
renders,previews=0,0;event('card3','exit',2)
assert(not u.info and not u.hover and renders==0 and previews==0,'automatic tooltip exit rebuilt the battle')
C.addStatus(c.player,'strength',4);u:render()
local body=p:GetChild('card4'):GetChild('label').text:gsub('<[^>]+>','')
assert(body:find(tostring(preview(c,c.hand[4])[1].low),1,true),'full state update lost current core numbers')
renders,previews=0,0;event('card4','enter',3)
assert(renders==0 and previews==0,'hover re-evaluated an unchanged readout')
event('card4','exit',3);c.turn=c.turn+1
event('card5','enter',4);assert(renders>0 and previews>=10,'new turn must invalidate the geometry-only path')
event('card5','exit',4);renders,previews=0,0
c.hand[1],c.hand[2]=c.hand[2],c.hand[1]
event('card6','enter',5);assert(renders>0 and previews>=10,'UID-to-slot change must use a fresh full render')
event('card6','exit',5);renders,previews=0,0
u:resize(1600,900);event('card7','enter',6)
assert(renders>0 and previews>=10,'viewport change must not reuse the old pose identity')
event('card7','exit',6)
assert(u:openHelp(u:cardHelpSpec(1),p:GetChild('card1'):GetChild('hit'),false))
event('card1','down',20);assert(not u.gesture and u.swallow,'explicit reader close passed through')
event('card1','up',20);event('card1','click',20);assert(not u.selected and not u.swallow)
C.cardPreview=preview
`, 'OFFICIAL_LOCAL_HOVER_PASS');
});

test('official local aim refresh keeps live Weak/Vulnerable numbers and both actor targets without rebuilding the other cards',t=>{
 runOfficial(t,`
local deck={};for i=1,10 do deck[i]='strike'end
local h,u,p,event=H.setup(deck,{'raven_adept','jaw_worm'});local c=h.run.combat
C.draw(c,10);C.addStatus(c.player,'strength',4);C.addStatus(c.player,'weak',1);C.addStatus(c.enemies[2],'vulnerable',1)
c.enemies[1].sourcePosition={x=-300,y=0};c.enemies[2].sourcePosition={x=80,y=0}
u:render();h:update(.1)
local uid=c.hand[1].uid;local before=C.copy(c);local calls,renders={},0
local full,preview=u.render,C.cardPreview
u.render=function(self,...)renders=renders+1;return full(self,...)end
C.cardPreview=function(state,instance,target)calls[#calls+1]={uid=instance.uid,target=target};return preview(state,instance,target)end
local names={};for i=2,10 do names[i]=p:GetChild('card'..i):GetChild('label').text end
local geometry=require('abyss_battle_enemy_view').geometry
local a,b=geometry(c.enemies[1]),geometry(c.enemies[2]);local card=p:GetChild('card1')
event('card1','down',51,card.x,card.y)
event('card1','drag',51,a.hitX,a.hitY)
local function check(value,target)
 assert(renders==0 and #calls==1 and calls[1].uid==uid and calls[1].target==target,'aim must read only its current live UID/target')
 local label=card:GetChild('label').text:gsub('<[^>]+>',''):gsub('↑',''):gsub('↓','')
 assert(label:find(tostring(value),1,true),'current core target number missing')
 for i=2,10 do assert(p:GetChild('card'..i):GetChild('label').text==names[i],'retarget rewrote an unrelated card')end
 calls={}
end
check(7,1)
local first,second=H.F.actorControl(p,'enemy1'),H.F.actorControl(p,'enemy2')
assert(first:GetChild('portrait').imageColor.a==255 and second:GetChild('portrait').imageColor.a==102,'neutral target highlight mismatch')
event('dragLayer','drag',51,b.hitX,b.hitY);check(11,2)
assert(first:GetChild('portrait').imageColor.a==102 and second:GetChild('portrait').imageColor.a==255,'retarget did not refresh both actor tones')
event('dragLayer','up',51,card.x,H.F.Theme.layout.hand.y-35)
assert(not u.gesture and not u.selected and renders>0,'cancel must keep the full state reconciliation path')
assert(card:GetChild('label').text:gsub('<[^>]+>',''):find('7',1,true),'cancel retained a target-specific number')
unchanged(c,before,'local aim/cancel changed combat resources or RNG')
C.cardPreview=preview
`, 'OFFICIAL_LOCAL_AIM_PASS');
});

test('official hand centres resolve the initial hover and owned drag without neighbour interception',t=>{
 runOfficial(t,`ABYSS_HAND_HIT_COUNTS={10};dofile('tests/lua/hand_hover_hit_bounds.lua')`, 'OFFICIAL_HAND_HIT_PASS');
});

test('official shop keeps readable button ink after repaint and directly previews the map without changing stock',t=>{
 runOfficial(t,`
local F=H.F;local Map=require('abyss_map')
local host,root=F.fixture(nil,nil,nil,{CursorEnter='enter',CursorExit='exit',CursorDown='down',CursorUp='up',CursorEndDrag='endDrag'})
host.seed=42;assert(F.start(host));local shop
while not shop do
 local choices=Map.available(host.map);assert(#choices>0)
 for _,node in ipairs(choices)do if node.type=='shop'then shop=node;break end end
 if not shop then assert(Map.choose(host.map,choices[1].id))end
end
host.run.floor=host.map.floor;host:refresh();assert(F.Nodes.restoreMap(host.run,host.map))
assert(host.mapUI:choose(shop.id)and host.mode=='node')
local page,Theme=root:GetChild('nodePanel'),require('abyss_theme')
local button=assert(page:GetChild('back'))
local label=assert(button:GetChild('label'))
local shelf=assert(page:GetChild('shopView'))
local advanceShop=dofile('tests/lua/support/shop_timeline.lua')
local function tapControl(box,id)
 local listeners=box:GetChild('hit').listeners
 listeners.down({touchId=id});listeners.up({touchId=id});return listeners.click({touchId=id})
end
assert(button.visible and label.text=='离开' and not page:GetChild('confirm').visible)
assert(tapControl(page:GetChild('merchant'):GetChild('talk'),799))
advanceShop(host.nodeUI)
assert(shelf.visible and host.nodeUI.shopOpen and not host.nodeUI.shopBusy and label.text=='关闭')
local function ink(expected)
 assert(label.fontColor.r==expected.r and label.fontColor.g==expected.g and label.fontColor.b==expected.b,'official dark button ink was overwritten by light-button ink')
end
ink(Theme.officialAssets.buttonInk)
local hit=button:GetChild('hit')
hit.listeners.enter({touchId=800});ink(Theme.officialAssets.buttonInk)
hit.listeners.down({touchId=800});ink(Theme.officialAssets.buttonInk)
hit.listeners.endDrag({touchId=800});host:refresh();ink(Theme.officialAssets.buttonInk)
local route=assert(page:GetChild('runRoute'),'shop direct map shortcut missing'):GetChild('hit')
local function event(kind,id)return route.listeners[kind]({touchId=id})end
local function tap(id)event('down',id);event('up',id);return event('click',id)end
local before,mapBefore=C.copy(host.run),C.copy(host.map)
event('down',801);host.choiceUI.generation=host.choiceUI.generation+1
event('up',801);assert(not event('click',801)and not host.routeOpen,'late route click crossed choice generation')
assert(host:openDeck());assert(not tap(802)and not host.routeOpen)
assert(host:closeDeck());assert(tap(803)and host.routeOpen and not host.mapUI.navigationEnabled)
assert(not event('click',803),'duplicate click reopened map')
assert(not host.mapUI:choose(Map.available(host.map)[1].id))
assert(host:closeExit()and not host.routeOpen and host.mode=='node'and host.nodeUI.visible)
unchanged(host.run,before,'map preview changed shop stock, selected offer or RNG')
unchanged(host.map,mapBefore,'map preview changed navigation')
host:refresh();ink(Theme.officialAssets.buttonInk)
assert(shelf.visible and button.visible,'map preview must return to the same shelf')
assert(tapControl(button,804) and not host.nodeUI.shopOpen and not shelf.visible,
 'visible close control starts the shelf close animation')
assert(not host.run.nodeFlow.complete,'closing the shelf must leave the shop room active')
assert(not hit.listeners.click({touchId=804}),'duplicate close click accepted')
advanceShop(host.nodeUI)
assert(not host.run.nodeFlow.complete and not shelf.visible and label.text=='离开')
assert(tapControl(button,805) and host.run.nodeFlow.complete,'leaving through the room control must finish the shop')
`, 'OFFICIAL_SHOP_ROUTE_INK_PASS');
});

test('official draw pile return paints shared hover and press without changing the hit target',t=>{
 runOfficial(t,`
local host,_,_,_,_,_,_,root=H.setup({'strike','defend'},{'raven_adept'})
local deck,panel=host.deckUI,root:GetChild('deckPanel')
local button=panel:GetChild('pileReturn')
local hit,art=button:GetChild('hit'),button:GetChild('art')
local chrome=art:GetChild('roundedButton')
local theme=require('abyss_theme')
local palette=assert(theme.officialAssets.pileReturnPalette,'missing approved pile return colors')
local function state(expected)
 for i,role in ipairs({'rim','cloth'})do
  for _,part in ipairs(chrome:GetChild(role):GetChildren())do
   sameColour(part.imageColor,palette[expected][i],expected..' '..role)
  end
 end
 local scale=expected=='pressed' and theme.layout.deckView.pressedScale or 1
 assert((art.localScaleX or 1)==scale and (hit.localScaleX or 1)==1,'only the visible face may scale on press')
end
local function event(kind,id)return hit.listeners[kind]({touchId=id})end
local function openDraw()
 assert(host:openDeck('draw'));host:update(0)
 assert(deck.pileKind=='draw' and button.visible)
end
openDraw()
event('enter');state('hover')
event('down');state('pressed')
event('up');state('hover')
event('exit');state('normal')
assert(not event('click') and deck.visible,'leaving must discard the pending click')
event('down',7);state('pressed')
event('up',8);state('pressed')
event('endDrag',7);state('normal')
event('up',7);assert(not event('click',7) and deck.visible,'drag cancellation must prevent navigation')
event('down',9);event('up',9);state('normal')
assert(event('click',9) and not deck.visible,'matching touch still returns to battle')
openDraw();event('enter');state('hover')
assert(host:closeDeck());state('normal')
event('enter');state('normal')
openDraw();state('normal')
event('enter');event('down');event('up');assert(event('click') and not deck.visible)
`, 'OFFICIAL_PILE_RETURN_FEEDBACK_PASS');
});

test('official browser return rejects stale clicks across new choices and browser generations',t=>{
 runOfficial(t,`
local host,_,_,_,_,_,_,root=H.setup({'strike','defend'},{'raven_adept'})
local deck,panel=host.deckUI,root:GetChild('deckPanel')
assert(host:openDeck());host:update(0)
local hit=panel:GetChild('pileReturn'):GetChild('hit')
assert(host:closeDeck())
for _,multiple in ipairs({false,true})do
 local picked=0
 local choice={token='new-choice',op='codex',optional=not multiple,multiple=multiple,
  selected=multiple and {999}or nil,required=multiple and 1 or nil,cards={{uid=999,cardId='defend'}}}
 host.run.combat.pendingChoice=choice
 assert(deck:open(host.run,choice,function()picked=picked+1;return true end));deck:update(0)
 assert(not hit.listeners.click({touchId=901})and deck.visible and picked==0,'hidden browser return submitted a new choice token')
 deck:close();host.run.combat.pendingChoice=nil
end
assert(host:openDeck());host:update(0)
hit.listeners.down({touchId=902});assert(host:closeDeck());assert(host:openDeck());host:update(0)
hit.listeners.up({touchId=902})
assert(not hit.listeners.click({touchId=902})and deck.visible,'old pointer release closed a new browser generation')
hit.listeners.down({touchId=903});hit.listeners.up({touchId=903})
assert(hit.listeners.click({touchId=903})and not deck.visible,'fresh browser return must still work')
`, 'OFFICIAL_BROWSER_RETURN_GENERATIONS_PASS');
});

test('official 17-card shop permanent deck uses the approved dark five-column browser and returns to the same shop',t=>{
 runOfficial(t,`
local F=H.F;local Map=require('abyss_map');local Nodes=require('abyss_nodes')
local host,root=F.fixture(nil,nil,nil,nil,nil,nil,nil,nil,F.deckBrowser());host.seed=42;assert(F.start(host))
-- Controlled navigation to a real reachable shop, using its canonical node/stock.
local shop
while not shop do
 local choices=Map.available(host.map);assert(#choices>0,'canonical shop route missing')
 for _,node in ipairs(choices)do if node.type=='shop'then shop=node;break end end
 if not shop then assert(Map.choose(host.map,choices[1].id))end
end
host.run.floor=host.map.floor;assert(Nodes.restoreMap(host.run,host.map));host:refresh()
assert(host.mapUI:choose(shop.id) and host.mode=='node' and host.run.nodeFlow.type=='shop')
host.run.deck={}
for i=1,17 do host.run.deck[i]={uid=200+i,cardId=i%2==0 and 'defend' or 'bash',upgraded=i==1}end
host:refresh()
local before,mapBefore=C.copy(host.run),C.copy(host.map)
local panel=root:GetChild('deckPanel');local grid=panel:GetChild('pileGrid')
local function settle()
 for _=1,40 do host:update(0);if not host.deckUI.pendingGrid then assert(not host.deckUI.prepareError);return end end
 error('browser did not reach ready')
end
local function visible()
 local first,count=nil,0
 for _,cell in ipairs(grid:GetChildren())do
  if cell.visible then
   count=count+1
   if cell.x==-354 and cell.y==155.5 then first=cell end
  end
 end
 return count,first
end
assert(root:GetChild('deckEntry'):GetChild('open'):GetChild('hit').click());settle()
assert(grid.visible and visible()==10 and not panel:GetChild('grid').visible)
assert(grid.kind=='container' and not grid.RefreshItems and grid.sizeDeltaX==918 and grid.sizeDeltaY==557)
assert(panel:GetChild('pileChrome').visible and not panel:GetChild('veil').visible)
assert(not panel:GetChild('header').visible and not panel:GetChild('title').visible and not panel:GetChild('browseTitle').visible)
assert(panel:GetChild('browserDescription').text=='这些牌将会出现在每一场战斗中。')
assert(panel:GetChild('deckSort').visible and panel:GetChild('pileReturn').visible and not panel:GetChild('close').visible)
for _,name in ipairs({'All','Attack','Skill','Power','Status','Curse'})do assert(panel:GetChild('filter'..name)==nil)end
assert(host.deckUI.pileKind==nil and host.deckUI.battle==nil and not host.deckUI.pileView,'visual reuse changed permanent data semantics')
assert(root:GetChild('nodePanel').visible and not host.nodeUI.visible,'covered shop must retain its scene but reject transactions')
assert(not host.nodeUI:press('shopView/card1') and not host.nodeUI:press('confirm'))
assert(panel:GetChild('next'):GetChild('hit').click());settle()
local count,first=visible()
assert(count==7 and host.deckUI.pageIndex==2)
assert(first:GetChild('hit').click() and host.deckUI.cardDetail.instance.uid==211)
assert(panel:GetChild('pileReturn'):GetChild('hit').click());settle()
assert(grid.visible and host.deckUI.pageIndex==2 and visible()==7 and not host.deckUI.cardDetail)
assert(panel:GetChild('pileReturn'):GetChild('hit').click())
assert(not host.deckUI.visible and host.mode=='node' and host.nodeUI.visible and host.run.nodeFlow.id==shop.id)
assert(not grid.visible and visible()==0 and #grid:GetChildren()==10)
unchanged(host.run,before,'shop deck inspection changed Run/stock/RNG')
unchanged(host.map,mapBefore,'shop deck inspection changed the route')
`, 'OFFICIAL_SHOP_PERMANENT_DECK_PASS');
});

const officialDeckBrowserSetup=`
local F=H.F;local host=H.setup();local panelSpec
local function find(entries)for _,entry in ipairs(entries)do
 if entry.name=='deckPanel'then panelSpec=entry end;find(entry.children or {})
end end
find(F.Layout)
local panel,grid,deck
local function resetBrowser()
 panel=F.control(assert(panelSpec));grid=F.legacyPileGrid(panel)
 local ownedDeck
 ownedDeck=require('abyss_deck_ui').new(panel,F.Presentation,'click',{
  imageSource='static',color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end},function()return ownedDeck:close()end)
 deck=ownedDeck
end
resetBrowser()
local template=F.Templates.AbyssBattlePileCard
for _,child in ipairs(template.children)do
 if child.name=='face' or child.name=='hit'then assert(same(child.position,{0,0}),'official template must centre the face and its hit')end
end
local function instance(uid,id,upgraded)return {uid=uid,cardId=id,upgraded=upgraded==true}end
local function tool(mode)return panel:GetChild('deckSort'):GetChild(mode):GetChild('hit').click()end
`;

test('official permanent browser handles 0/1/5/6/17 cards, deferred index origins, warm detail return and retired callbacks',t=>{
 runOfficial(t,officialDeckBrowserSetup+`
for _,origin in ipairs({0,1})do
 -- The native index origin belongs to a grid instance. Keep the same grid
 -- warm across list sizes, but never change a calibrated native grid's ABI.
 resetBrowser();local warmed=false
 for _,amount in ipairs({0,1,5,6,17})do
 host.run.deck={}
 for i=1,amount do host.run.deck[i]=instance(200+i,i%2==0 and 'defend' or 'bash',i==1)end
 local before=C.copy(host.run)
 grid.indexBase,grid.deferRefresh,grid.destroyOnRefresh=origin,true,true
 assert(deck:open(host.run))
 assert(grid.visible and not panel:GetChild('grid').visible,'permanent view did not select shared browser')
 local calibration=grid.refreshCallback
 deck:update();assert(grid.itemCount==(amount>0 and (warmed and amount or 1) or 0),'deferred calibration lost ownership')
 if amount==0 then assert(not deck.pending and not deck.calibrating and not deck.pendingGrid,'empty browser retained readiness work')end
 grid:flush();deck:update();grid:flush()
 if amount==17 then
  -- The legacy fixture flushes at most 12 cells; this viewport also
  -- intersects a third row and still needs indices 12 through 14.
  assert(deck.pendingGrid,'partial third row was accepted as ready')
  for i=12,14 do grid:recycle(i,origin+i)end
 end
 assert(not deck.pendingGrid,'complete visible grid remained pending')
 if amount>0 then warmed=true end
 assert(grid.itemCount==amount and grid.scrollProgress==0)
 assert(panel:GetChild('pileChrome'):GetChild('empty').visible==(amount==0))
 assert(deck.setFilter==nil and deck.setPileSort==nil)
 assert(panel:GetChild('browserDescription').visible and #deck.cards==amount)
 if amount>0 then
  local first=grid.items[0];local uid=deck.bindings[first].uid
  assert(uid==201 and not first:GetChild('uid').visible)
  calibration(first,origin);assert(not deck.pending and deck.bindings[first].uid==uid)
  local current=grid.refreshCallback;local hit=first:GetChild('hit')
  grid.scrollProgress=.45
  assert(hit.listeners.drag==nil and hit.listeners.endDrag==nil)
  assert(not hit.click({dragging=true}) and not deck.cardDetail and grid.scrollProgress==.45)
  assert(hit.click() and deck.cardDetail.instance.uid==uid and not grid.visible)
  assert(not panel:GetChild('deckSort').visible and not tool('cost'),'detail cannot sort the hidden list')
  assert(panel:GetChild('cardFocus').visible and panel:GetChild('pileReturn').visible)
  assert(not hit.click(),'hidden list receiver replaced the active detail')
  current(first,origin+amount);assert(first.visible and deck.bindings[first].uid==uid,
   'hidden list refresh mutated the active card')
  assert(panel:GetChild('pileReturn'):GetChild('hit').click());deck:update()
  assert(not deck.cardDetail and grid.visible and grid.scrollProgress==.45)
  assert(grid.refreshCallback==current and grid.items[0]==first and first.alive~=false and deck.bindings[first].uid==uid,
   'warm detail return replaced the live list receiver')
  assert(hit.click() and deck.cardDetail.instance.uid==uid,'warm receiver did not reopen the same card')
  assert(panel:GetChild('pileReturn'):GetChild('hit').click());deck:update()
  if amount==17 then
   assert(deck:setSort('original'));grid:flush()
   for i=12,14 do grid:recycle(i,origin+i)end
   assert(not deck.pendingGrid)
   local fresh=grid.items[0]
   assert(grid.refreshCallback~=current and fresh~=first and deck.bindings[fresh].uid==uid,
    'new list generation did not install its own receiver')
   current(fresh,origin+16)
   assert(deck.bindings[fresh].uid==uid,'obsolete refresh rebound a current cell')
   assert(first.alive==false and not deck.bindings[first] and not hit.click(),'retired refresh receiver remained live')
   grid.deferRefresh,grid.destroyOnRefresh=false,false
   local reused=grid:recycle(0,origin+16)
   assert(reused==fresh and deck.bindings[reused].uid==217,'native reuse lost the current permanent UID')
   grid.destroyOnRecycle=true
   local oldHit=reused:GetChild('hit');local retired=reused
   local replacement=grid:recycle(0,origin+5);deck:update()
   assert(retired.alive==false and not deck.bindings[retired] and not oldHit.click())
   assert(deck.bindings[replacement].uid==206)
   grid.destroyOnRecycle=false
  end
 end
 local late=grid.refreshCallback;local old=grid.items[0];local oldHit=old and old:GetChild('hit')
 assert(panel:GetChild('pileReturn'):GetChild('hit').click())
 if old then late(old,origin);assert(not oldHit.click() and not deck.cardDetail,'closed list accepted a stale click')end
 assert(not deck.visible and not grid.visible and grid.itemCount==0 and not panel:GetChild('pileChrome').visible)
 unchanged(host.run,before,'permanent browsing changed Run or RNG')
end end
`, 'OFFICIAL_PERMANENT_BROWSER_LIFECYCLE_PASS');
});

test('official shared browser keeps permanent cost, growth, details and sort preferences separate from combat piles and forced choices',t=>{
 runOfficial(t,officialDeckBrowserSetup+`
host.run.deck={instance(201,'barricade',true),instance(202,'whirlwind',true),instance(203,'rampage',true),instance(204,'rampage')}
host.run.combat.discard=C.copy(host.run.deck)
for _,card in ipairs(host.run.combat.discard)do card.costForTurn=0;card.damageBonus=123 end
local before=C.copy(host.run)
local Skin=require('abyss_card_skin');local apply=Skin.apply;local scopes={}
Skin.apply=function(face,definition,platform,look)scopes[face]=look.surfaceScope;return apply(face,definition,platform,look)end
local function plain(text)return text:gsub('<[^>]+>','')end
local function order()
 local result={};for i=0,3 do result[#result+1]=deck.bindings[grid.items[i]].uid end
 return table.concat(result,',')
end
local function permanent()
 assert(deck.pileKind==nil and deck.battle==nil and not deck.pileView)
 assert(grid.visible and grid.itemCount==4,'permanent data must render through the shared browser')
 assert(grid.items[0]:GetChild('face'):GetChild('cost').text=='2')
 assert(grid.items[1]:GetChild('face'):GetChild('cost').text=='X')
 for i=2,3 do
  local face=grid.items[i]:GetChild('face')
  local lbl=face:GetChild('label')
  assertWrappedBody(lbl.text,i==2 and F.Presentation.rampage.upgradeText or F.Presentation.rampage.text,lbl.sizeDeltaX,lbl.fontSize,'permanent_rampage_'..i)
  assert(scopes[face]=='deck','permanent presentation must keep its deck surface owner')
  for _,name in ipairs({'nativePlayableRim','glow','costHalo'})do assert(not face:GetChild(name).visible)end
 end
end
assert(deck:open(host.run));deck:update();permanent()
assert(grid.items[3]:GetChild('hit').click())
assert(not deck.cardDetail.combat and not panel:GetChild('cardFocus'):GetChild('face'):GetChild('label').text:find('131',1,true))
assert(deck:toggleUpgradePreview() and deck.cardDetail.preview and not deck.cardDetail.combat)
assert(panel:GetChild('pileReturn'):GetChild('hit').click());deck:update();permanent()
assert(not deck:setSort('name'))
assert(tool('cost'));deck:update()
assert(deck.sortMode=='cost' and deck.sortAscending and deck.masterSort.mode=='cost')
assert(order()=='202,204,203,201','cost ascending sorts printed cost and name, including upgrade suffix')
assert(tool('cost'));deck:update();assert(not deck.sortAscending)
assert(order()=='201,203,204,202','cost descending reverses the printed cost/name key')
local preference=C.copy({mode=deck.masterSort.mode,ascending=deck.masterSort.ascending,directions=deck.masterSort.directions})
local stale=grid.refreshCallback
assert(deck:close())
assert(deck:openPile(host.run,'discard'));deck:update()
assert(deck.pileKind=='discard' and deck.battle==host.run.combat and deck.pileView)
local face=grid.items[0]:GetChild('face');local uid=deck.bindings[grid.items[0]].uid
assert(face:GetChild('cost').text=='0' and scopes[face]=='battle','pile lost transient cost or surface owner')
assert(plain(grid.items[2]:GetChild('face'):GetChild('label').text):find('131',1,true),'pile lost temporary Rampage growth')
stale(grid.items[0],3);assert(deck.bindings[grid.items[0]].uid==uid,'permanent callback rebound a combat pile')
assert(grid.items[2]:GetChild('hit').click() and deck.cardDetail.combat)
assert(panel:GetChild('cardFocus'):GetChild('face'):GetChild('label').text:find('131',1,true),'pile detail lost its current combat instance')
assert(panel:GetChild('pileReturn'):GetChild('hit').click());deck:update()
assert(not tool('cost') and not tool('type') and order()=='201,202,203,204')
local pileLate=grid.refreshCallback
assert(deck:close());assert(deck:open(host.run));deck:update()
assert(deck.sortMode==preference.mode and deck.sortAscending==preference.ascending and same(deck.sortDirections,preference.directions),
 'combat browse overwrote permanent preferences')
assert(tool('original'));deck:update();permanent()
pileLate(grid.items[0],3);permanent()
assert(deck:close())
-- Forced choices still use their feedback-line grid, exact token/UID and close gate.
local choice=instance(301,'rampage');choice.costForTurn=0;choice.damageBonus=123
host.run.combat.hand={choice};host.run.combat.pendingChoice={token='official-choice',op='upgradeHand',uids={301}}
local picked
assert(deck:open(host.run,host.run.combat.pendingChoice,function(token,uid)picked={token,uid}end));deck:update()
local legacy=panel:GetChild('grid')
assert(legacy.visible and not grid.visible and not panel:GetChild('deckSort').visible and not panel:GetChild('pileReturn').visible)
assert(not panel:GetChild('close').visible and not deck:back() and not tool('cost'))
assert(not deck:setSort('name') and deck.setPileSort==nil)
local hit=legacy.items[0]:GetChild('hit')
assert(legacy.items[0]:GetChild('face'):GetChild('cost').text=='0')
assert(not hit.click({dragging=true}) and not picked)
hit.click();assert(picked[1]=='official-choice' and picked[2]==301 and not deck.visible)
host.run.combat.hand=before.combat.hand;host.run.combat.pendingChoice=before.combat.pendingChoice
unchanged(host.run,before,'shared browser changed permanent/combat state or RNG')
Skin.apply=apply
`, 'OFFICIAL_BROWSER_DATA_ISOLATION_PASS');
});

test('official pile faces keep hand chrome across bounded pages and detail return',t=>{
 runOfficial(t,`
local F=H.F
local theme=F.Theme
local host=H.setup()
local panelSpec
local function find(entries)
 for _,entry in ipairs(entries)do
  if entry.name=='deckPanel'then panelSpec=entry end
  find(entry.children or {})
 end
end
find(F.Layout)
local panel=F.control(assert(panelSpec))
local grid=panel:GetChild('pileGrid')
local deck
deck=require('abyss_deck_ui').new(panel,F.Presentation,'click',{
 imageSource='static',color=function(...)return {...}end,deckBrowser=F.deckBrowser()},function()return deck:close()end)
local function settle()
 for _=1,40 do deck:update(0);if not deck.pendingGrid then assert(not deck.prepareError,deck.prepareError);return end end
 error('browser did not reach ready')
end
local function visible()
 local first,count=nil,0
 for _,cell in ipairs(grid:GetChildren())do
  if cell.visible then
   count=count+1
   if cell.x==-354 and cell.y==155.5 then first=cell end
  else assert(not cell:GetChild('hit').raycastTarget) end
 end
 return count,first
end
for _,amount in ipairs({1,3,5,6,13})do
 host.run.combat.discard={}
 for i=1,amount do
  host.run.combat.discard[i]={uid=100+i,cardId=i%10==1 and 'perfected_strike' or 'defend',upgraded=false}
 end
 local before=C.copy(host.run)
 assert(deck:openPile(host.run,'discard'));settle()
 assert(grid.visible and visible()==math.min(10,amount) and not panel:GetChild('grid').visible)
 assert(panel:GetChild('pileChrome').visible and not panel:GetChild('header').visible)
 assert(not panel:GetChild('title').visible and not panel:GetChild('browseTitle').visible)
 local chrome=panel:GetChild('pileChrome');local heading=chrome:GetChild('heading')
 assert(heading.visible and heading.text=='弃牌堆' and not chrome:GetChild('discardBadge'))
 assert(panel:GetChild('browserDescription').text=='当抽牌堆被抽空时，这里的牌将会被洗牌并重新放入抽牌堆。')
 assert(not panel:GetChild('rarityTip').visible)
 assert(panel:GetChild('pileReturn').visible and not panel:GetChild('close').visible)
 assert(deck.setFilter==nil and deck.setPileSort==nil and not panel:GetChild('deckSort').visible)
 for _,sort in ipairs({'cost','type','original'})do assert(not deck:setSort(sort)) end
 assert(deck.pageIndex==1 and #deck.cards==amount)
 for i,card in ipairs(deck.cards)do assert(card.uid==100+i,'default sort lost the actual pile UID') end
 local _,first=visible()
 local face=first:GetChild('face')
 local label=face:GetChild('label')
 local fit=require('abyss_card_display').fitBody
 local instance=host.run.combat.discard[1]
 local definition=C.cardDefinition(host.run.combat,instance)
 local preview=C.cardPreview(host.run.combat,instance)
 local expected=require('abyss_card_display').combatText(F.Presentation[instance.cardId],definition,instance,preview,host.run.combat)
 assert(label.text==expected and label.text:find('基础伤害增加2点。',1,true)
  and select(2,fit(label.text,{label.sizeDeltaX,label.sizeDeltaY})),
  'component-bound pile face clipped its long body')
 local shared=sharedFace(face)
 assert(shared.front.visible~=false and shared.back.visible~=false and face:GetChild('stsReferenceCost'):GetChild('costMaterial').visible)
 for _,name in ipairs({'nativePlayableRim','glow','costHalo'})do assert(not face:GetChild(name).visible) end
 sameColour(face:GetChild('name').fontColor,theme.officialAssets.stsCardReference.rarity.common.ink,'shared title ink')
 sameColour(face:GetChild('cost').fontColor,theme.cardSkin.costText,'shared cost ink')
 if amount==13 then
  assert(deck:stepPage(1));settle()
  assert(deck.pageIndex==2 and visible()==3 and not deck:stepPage(1))
 end
 local page=deck.pageIndex
 local _,current=visible()
 local hit=current:GetChild('hit')
 assert(not hit.click({dragging=true}) and not deck.cardDetail)
 assert(hit.click() and deck.cardDetail.instance.uid==101+(page-1)*10)
 assert(panel:GetChild('pileReturn'):GetChild('hit').click());settle()
 assert(not deck.cardDetail and grid.visible and deck.pageIndex==page)
 assert(panel:GetChild('pileReturn'):GetChild('hit').click())
 assert(not grid.visible and visible()==0 and not panel:GetChild('pileChrome').visible)
 unchanged(host.run,before,'official pile inspection changed state or RNG')
end
assert(deck:open(host.run));settle()
assert(not panel:GetChild('grid').visible and grid.visible and panel:GetChild('deckSort').visible)
assert(not deck.pileView and not deck.pileKind and deck.sortMode=='original' and deck.sortAscending)
assert(not deck:setSort('name') and deck.setPileSort==nil)
assert(deck:close())
`, 'OFFICIAL_PILE_FACE_PASS');
});

test('card tips sit beside the lifted card and preserve actor details and input ownership',t=>{
 runOfficial(t,`
local h,u,p,event=H.setup({'bash','bash','bash','bash','bash','bash','bash','bash','bash','bash'},{'raven_adept'})
local theme=H.F.Theme;local battle=h.run.combat
C.draw(battle,5);u:render();assert(#battle.hand==10)
local before=C.copy(battle)
local info=p:GetChild('statusInfo');local plate=info:GetChild('plate')
local tip=info:GetChild('powerTips'):GetChild('tip1')
for _,slot in ipairs({1,5,10})do
 local name='card'..slot;local box=p:GetChild(name)
 event(name,'enter',31);h:update(.36)
 assert(u.info and u.info.transient and info.visible,'real card hover must open transient help '..slot)
 assert(tip.visible and tip.sizeDeltaX==theme.layout.powerTips.width,'hand hover must reuse the compact keyword tip')
 local pose=u.cardPositions[battle.hand[slot].uid];local r=box.localRotationZ*math.pi/180
 local half=(math.abs(math.cos(r))*theme.layout.card.size[1]*box.localScaleX+math.abs(math.sin(r))*theme.layout.card.size[2]*box.localScaleY)/2
 assert(tip.x+tip.sizeDeltaX/2<=pose[1]-half-8 or tip.x-tip.sizeDeltaX/2>=pose[1]+half+8,'transient tooltip covers raised card '..slot..' panel='..tip.x..' card='..pose[1]..' half='..half)
 assert(tip.x-tip.sizeDeltaX/2>=-640+theme.canvas.safe.x and tip.x+tip.sizeDeltaX/2<=640-theme.canvas.safe.x,'side tooltip escaped horizontal canvas bounds')
 assert(tip.y-tip.sizeDeltaY/2>=-360+theme.canvas.safe.y and tip.y+tip.sizeDeltaY/2<=360-theme.layout.topBar.height-theme.space.s,'side tooltip escaped vertical canvas bounds')
 assert(tip:GetChild('copy').fontSize==theme.layout.powerTips.font and not info:GetChild('hit').visible and not info:GetChild('page').visible and not info.disableCursorEventPassthrough)
 local uid=battle.hand[slot].uid;local touch=70+slot
 event(name,'down',touch,pose[1],pose[2])
 local g=u.gesture
 assert(g and g.uid==uid and g.touch==touch and g.input.held==g,'first Down after automatic hover must capture the same UID/touch')
 assert(not u.info and not u.swallow,'automatic hover close must not swallow the card press')
 event(name,'drag',touch,pose[1],pose[2]+60)
 assert(u.gesture==g and g.moving and g.uid==uid,'first press must move its captured card')
 event(name,'endDrag',touch,pose[1],theme.layout.hand.y-35)
 assert(not u.gesture and not u.carry and not u.selected,'cancelled hover-first drag retained capture')
 unchanged(battle,before,'hover-first cancelled drag spent combat resources')
 assert(u:openHelp(u:cardHelpSpec(slot),box:GetChild('hit'),false))
 assert(not u.info.transient and tip.visible and not plate.visible,'explicit read changed the tooltip presentation')
 assert(not info:GetChild('hit').visible and not info:GetChild('page').visible and not info.disableCursorEventPassthrough)
 event(name,'down',touch+100,pose[1],pose[2])
 assert(not u.info and not u.gesture and u.swallow and u.swallow.touch==touch+100,'explicit card reader must swallow its closing Down')
 event(name,'up',touch+100);event(name,'click',touch+100)
 assert(not u.swallow and not u.selected,'explicit close release/click selected a card')
 event(name,'exit',31);event(name,'enter',32);h:update(.36)
 assert(u.info and u.info.transient);event(name,'exit',32)
 assert(not u.info and not info.visible,'leaving a card retained transient help')
end
u:showStatus(0)
assert(plate.sizeDeltaX==theme.layout.actorDetail.width and not info:GetChild('hit').visible,
 'actor details did not restore the shared compact style and input')
event('card1','down',230)
assert(not u.info and u.gesture and not u.swallow,'actor detail closed without swallowing the card press')
event('card1','up',230);event('card1','click',230)
assert(u.selected==battle.hand[1].uid and not u.swallow)
assert(u:cancelAim() and not u.selected)
unchanged(battle,before,'hover/detail layout changed battle state')
-- A fresh click-only surface has never observed a Down. Automatic card help
-- must preserve its very first Click, while normal target selection remains core-owned.
local h2,u2,p2,event2=H.setup({'bash','bash'},{'raven_adept'})
local b2=h2.run.combat;local uid2=b2.hand[1].uid;local before2=C.copy(b2)
event2('card1','enter',241);h2:update(.36)
assert(u2.info and u2.info.transient)
event2('card1','click',241)
assert(not u2.info and u2.selected==uid2,'automatic hover swallowed the first click-only card selection')
assert(u2:cancelAim());assert(not u2.selected)
unchanged(b2,before2,'click-only hover selection/cancel changed combat resources')
`, 'TRANSIENT_CARD_SIDE_HELP_PASS');
});

test('official static glow settles after one selected flash without idle animation',t=>{
 runOfficial(t,`
local Glow=require('abyss_battle_card_glow')
local h,u,p=H.setup({'strike','defend','bludgeon'},{'raven_adept'})
assert(H.F.Theme.officialAssets.battleCardChrome.glow.motion=='static','official default must not emit waves')
local box=p:GetChild('card1');local rim=box:GetChild('nativePlayableRim')
Glow.clear(box)
local colours=0
local platform={color=function(r,g,b,a)colours=colours+1;return {r=r,g=g,b=b,a=a}end,
 tween=function()error('static glow must not allocate Tween')end,
 tweenSequence=function()error('static glow must not allocate Sequence')end,easeTypes={OutQuad={},Linear={}}}
local uid=h.run.combat.hand[1].uid
Glow.bind(box,rim,true,platform,false,uid)
local soft,outer=rim:GetChild('softEdge'),rim:GetChild('pulseEdge')
local function width(group)local edge=group:GetChild('vertical');return edge.sizeDeltaX*edge.localScaleX end
local function tint(group,r,g,b)local c=group:GetChild('vertical').imageColor;assert(c.r==r and c.g==g and c.b==b and c.a==255)end
assert(soft.visible and outer.visible and width(soft)==4 and width(outer)==6)
tint(soft,115,229,215);tint(outer,67,198,189)
for i=2,4 do assert(not rim:GetChild('pulseEdge'..i).visible,'static glow retained a flowing layer')end
local painted=colours
for i=1,120 do Glow.tick(box,1/60);Glow.bind(box,rim,true,platform,false,uid)end
assert(colours==painted,'idle bind/tick repainted static rim')
Glow.bind(box,rim,true,platform,true,uid)
assert(width(soft)==6 and width(outer)==10,'selected static rim must use approved 3+5 softness')
tint(soft,136,247,231);tint(outer,60,226,208)
for i=1,60 do Glow.tick(box,1/60)end
painted=colours;for i=1,120 do Glow.tick(box,1/60)end;assert(colours==painted)
Glow.bind(box,rim,true,platform,false,uid);tint(soft,115,229,215)
box:SetVisible(false);Glow.tick(box,1/60);assert(not soft.visible and not outer.visible)
box:SetVisible(true);Glow.bind(box,rim,true,platform,false,uid+1000)
Glow.bind(box,rim,false,platform,false,uid+1000);assert(not soft.visible and not outer.visible)
u:setHover(1);assert(u.hover==1,'static glow must preserve hover interaction')
`, 'OFFICIAL_STATIC_GLOW_PASS');
});

test('official native glow owns fixed Tween handles and kills them before hidden, rebind and dead-control cleanup',t=>{
 runOfficial(t,`
local Glow=require('abyss_battle_card_glow')
H.F.Theme.officialAssets.battleCardChrome.glow.motion='raw-source-wave'
local h,u,p=H.setup({'strike','defend'},{'raven_adept'})
local box=p:GetChild('card1');local rim=box:GetChild('nativePlayableRim')
Glow.clear(box)
local tweens,sequences={},{}
local outQuad,linear={},{}
local colors=0
local platform={color=function(r,g,b,a)colors=colors+1;return {r=r,g=g,b=b,a=a}end,easeTypes={OutQuad=outQuad,Linear=linear}}
function platform.tween(target,fields,duration)
 assert(duration==1.2 and target.alive)
 local t={target=target,fields=fields,kills=0}
 function t:SetEase(ease)assert(ease==outQuad or ease==linear);self.ease=ease;return self end
 function t:SetLoops(count)assert(count==-1);return self end
 function t:Play()self.active=true;return self end
 function t:Kill(complete)assert(complete==false);self.active=false;self.kills=self.kills+1 end
 tweens[#tweens+1]=t;return t
end
function platform.tweenSequence()
 local s={kills=0}
 function s:AppendInterval(delay)self.delay=delay;return self end
 function s:AppendCallback(fn)self.callback=fn;return self end
 function s:Play()self.active=true;return self end
 function s:Kill(complete)assert(complete==false);self.active=false;self.kills=self.kills+1 end
 sequences[#sequences+1]=s;return s
end
local uid=h.run.combat.hand[1].uid
Glow.bind(box,rim,true,platform,false,uid)
assert(#tweens==36 and #sequences==3 and colors==2,'native binding must allocate one fixed pool')
for i=1,36 do assert((tweens[i].active==true)==(i<=9),'only the first wave starts immediately')end
local nativeState
for i=1,20 do local _,cache=debug.getupvalue(Glow.tick,i)
 if type(cache)=='table' and getmetatable(cache) and getmetatable(cache).__mode=='k'then nativeState=cache[box];break end
end
assert(nativeState and getmetatable(nativeState.refs).__mode=='v')
for key in pairs(nativeState.refs)do if key>=0 then nativeState.refs[key]=nil end end
for i,s in ipairs(sequences)do assert(math.abs(s.delay-i*.3)<1e-8);s.callback()end
local count,colourCalls=#tweens,colors
for i=1,120 do Glow.tick(box,1/60)end
assert(#tweens==count and colors==colourCalls,'native tick allocated handles or wrote colours through Lua')
Glow.bind(box,rim,true,platform,true,uid)
assert(#tweens==count,'selecting the same UID must preserve native loop ownership')
Glow.bind(box,rim,true,platform,false,uid+1000)
assert(#tweens==72 and #sequences==6,'reusing a physical slot for a different UID must replace the old pool')
for i=1,36 do assert(tweens[i].kills==1 and not tweens[i].active)end
for i=1,3 do assert(sequences[i].kills==1)end
box:SetVisible(false);Glow.tick(box,1/60)
for i=37,72 do assert(tweens[i].kills==1 and not tweens[i].active)end
-- A startup callback queued before retirement must never revive a hidden pool.
for i=4,6 do sequences[i].callback()end
for i=37,72 do assert(not tweens[i].active)end
box:SetVisible(true);Glow.bind(box,rim,true,platform,false,uid)
local firstDead=73
local oldMeta,getChild=getmetatable(box),box.GetChild
local deadMeta={};for key,value in pairs(oldMeta)do deadMeta[key]=value end
deadMeta.__index=function(control,key)if key=='alive'then return false end;return oldMeta.__index(control,key)end
setmetatable(box,deadMeta);box.GetChild=function()error('dead cleanup must not query children')end
Glow.clear(box)
for i=firstDead,#tweens do assert(tweens[i].kills==1 and not tweens[i].active,'dead owner retained an active native Tween')end
box.GetChild=getChild;setmetatable(box,oldMeta)
Glow.bind(box,rim,true,platform,false,uid)
Glow.bind(box,rim,false,platform,false,uid)
for _,tween in ipairs(tweens)do assert(tween.kills==1)end
for _,sequence in ipairs(sequences)do assert(sequence.kills==1)end
`, 'OFFICIAL_NATIVE_GLOW_OWNERSHIP_PASS');
});

test('official pooled glow emits four staggered source-shaped waves and clears illegal slots',t=>{
 runOfficial(t,`
local Glow=require('abyss_battle_card_glow')
H.F.Theme.officialAssets.battleCardChrome.glow.motion='raw-source-wave'
local h,u,p=H.setup({'strike','defend','bludgeon'},{'raven_adept'})
local box=p:GetChild('card1');local rim=box:GetChild('nativePlayableRim')
assert(rim.visible)
local layers={}
for i=1,4 do layers[i]=assert(rim:GetChild(i==1 and 'pulseEdge' or 'pulseEdge'..i),'missing pooled wave '..i)end
local function close(a,b)return math.abs(a-b)<.00001 end
local function assertWave(i,remaining,focused)
 local wave=layers[i]
 assert(wave.visible,'emitted wave missing '..i)
 assert(close(wave.localScaleX,1.03+.08*(1-remaining*remaining)),'source glow scale mismatch')
 local gain=H.F.Theme.officialAssets.battleGlowFocus[focused and 'selected' or 'normal'].opacity
 assert(gain==1,'source glow must not acquire a hidden normal/selected attenuation')
 assert(wave:GetChild('vertical').imageColor.a==math.floor(remaining/2*255+.5),'source glow alpha mismatch')
end
Glow.tick(box,0);assertWave(1,1.2)
for i=2,4 do assert(not layers[i].visible,'unemitted wave appeared early')end
Glow.tick(box,.3);assertWave(1,.9);assertWave(2,1.2)
Glow.tick(box,.6)
for i=1,4 do assertWave(i,.3+(i-1)*.3)end
-- Rebinding an already-ready physical slot must preserve its wave phase.
Glow.bind(box,rim,true,function(r,g,b,a)return {r=r,g=g,b=b,a=a}end)
Glow.tick(box,.1);assertWave(1,.2)
Glow.tick(box,.2)
for i=1,4 do assertWave(i,1.2-(i==1 and 0 or (5-i)*.3))end
local soft=rim:GetChild('softEdge')
local function edgeWidth(wave)local edge=wave:GetChild('vertical');return edge.sizeDeltaX*edge.localScaleX end
local function edgeSpan(wave,blur)
 local vertical,horizontal=wave:GetChild('vertical'),wave:GetChild('horizontal')
 assert(close(vertical.sizeDeltaY*vertical.localScaleY,192+blur*2) and close(horizontal.sizeDeltaX*horizontal.localScaleX,132+blur*2),'bounded virtual geometry must preserve physical straight-edge spans')
end
local function bounded()
 for _,wave in ipairs({soft,layers[1],layers[2],layers[3],layers[4]})do
  for _,part in ipairs(wave:GetChildren())do
   assert(part.sizeDeltaX>0 and part.sizeDeltaX<=1600 and part.sizeDeltaY>0 and part.sizeDeltaY<=900,'runtime outline escaped formal encoder rect limits')
  end
 end
end
bounded()
assert(close(edgeWidth(soft),4) and close(edgeWidth(layers[1]),6),'legal glow uses 2+3 pixel alpha falloff on each side')
edgeSpan(soft,2);edgeSpan(layers[1],3)
Glow.bind(box,rim,true,function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,true)
Glow.tick(box,0)
assertWave(1,1.2,true)
assert(close(edgeWidth(soft),4) and close(edgeWidth(layers[1]),6),'STS selected card keeps the same glow kernel and phase')
bounded()
edgeSpan(soft,2);edgeSpan(layers[1],3)
assert(close(soft.localScaleX,1.04) and close(soft.localScaleY,1.03),'source main border size must not acquire a selected-only expansion')
Glow.bind(box,rim,true,function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,false)
assert(close(edgeWidth(soft),4) and close(edgeWidth(layers[1]),6),'hover/legal state must not retain selected softness')
Glow.clear(box)
for i=1,4 do assert(not layers[i].visible,'cleared wave retained pixels')end
local before=layers[1].localScaleX;Glow.tick(box,.7);assert(layers[1].localScaleX==before)
-- Native handles can be recreated after weak references are reclaimed. Drop
-- only cached weak values; the native hierarchy remains the authoritative owner.
local stateTable
for i=1,20 do local _,value=debug.getupvalue(Glow.tick,i);if type(value)=='table' and getmetatable(value) and getmetatable(value).__mode=='k' then stateTable=value;break end end
assert(stateTable,'glow states must not retain native card keys strongly')
Glow.bind(box,rim,true,function(r,g,b,a)return {r=r,g=g,b=b,a=a}end)
assert(getmetatable(stateTable[box].refs).__mode=='v','native pulse handles must remain weak')
for k in pairs(stateTable[box].refs)do stateTable[box].refs[k]=nil end
Glow.tick(box,0);assertWave(1,1.2)
Glow.clear(box)
local colourCalls=0
Glow.bind(box,rim,true,function(r,g,b,a)colourCalls=colourCalls+1;return {r=r,g=g,b=b,a=a}end)
Glow.tick(box,.9)
assert(colourCalls==4,'each active wave must construct one RGBA shared by its eight native image assignments')
local battle=h.run.combat;battle.energy=0;u:render()
assert(not rim.visible,'unplayable card kept its glow owner')
for i=1,4 do assert(not layers[i].visible,'illegal card wave survived disable')end
Glow.tick(box,.3)
assert(stateTable[box]==nil,'disabled glow retained state')
`, 'OFFICIAL_POOLED_GLOW_PASS');
});

for(const official of [false,true])test(`${official?'official':'default'} generated cards preserve strict lookup, rarity tint and required children`,t=>{
 const root=resolve('.artifacts/test-tmp');mkdirSync(root,{recursive:true});
 const directory=mkdtempSync(join(root,'banner-contract-'));
 t.after(()=>rmSync(directory,{recursive:true,force:true}));
 buildLuaData('data',join(directory,'abyss_data.lua'));
 buildUI(directory,undefined,{officialAssets:official});
 const modules=readdirSync(directory).filter(n=>n.endsWith('.lua')).map(n=>n.slice(0,-4));
 const script=`
local generated=${luaString(directory.replaceAll('\\','/'))}
package.path=generated..'/?.lua;src/lua/?.lua'
for _,name in ipairs(${toLua(modules)})do package.preload[name]=assert(loadfile(generated..'/'..name..'.lua'))end
local official=${official}
local probes=0
local GameUI=require('abyss_game_ui');local create=GameUI.new
GameUI.new=function(root,...)
 local panel=root:GetChild('battlePanel')
 for i=1,10 do
  local box=panel:GetChild('card'..i)
  assert((box.children.stsReferenceChrome~=nil)==official and (box.children.stsReferenceBack~=nil)==official,'generated profile owns the shared reference face')
  local get=box.GetChild
  box.GetChild=function(self,key)
   if key=='nativeBannerRight' or key=='nativePlayableRim' or key=='nativeRibbon' or key=='nativeCostOrb' or key=='stsReferenceChrome' or key=='stsReferenceBack' then probes=probes+1;assert(official,'default profile probed official-only decoration')end
   return assert(get(self,key),'missing required card child '..key)
  end
 end
 return create(root,...)
end
local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
local h,u,p=H.setup({'strike','defend','bash','anger','inflame'},{'raven_adept','jaw_worm'});GameUI.new=create
${sharedFaceHelpers}
local theme=H.F.Theme
assert((theme.presentationProfile=='official-assets-first')==official)
local function colour(actual,expected)
 assert(actual and actual.r==expected.r and actual.g==expected.g and actual.b==expected.b,'rarity ink mismatch')
end
for _,rarity in ipairs({'basic','common','uncommon','rare'})do
 -- Test-local copy of real card definitions; no gameplay source is changed.
 for _,def in pairs(h.run.combat.catalog.cards)do def.rarity=rarity end
 u:render()
 for i=1,#h.run.combat.hand do
  local box=p:GetChild('card'..i)
  if official then
   local face=sharedFace(box);local token=theme.officialAssets.stsCardReference.rarity[rarity=='basic'and'common'or rarity]
   local frame=imageLeaves(face.front:GetChild('frame'));assert(#frame>0)
   for _,part in ipairs(frame)do sameColour(part.imageColor,token.frame,'shared rarity frame')end
   local banner=imageLeaves(face.front:GetChild('banner'):GetChild('front'));assert(#banner>0)
   for _,part in ipairs(banner)do sameColour(part.imageColor,token.banner,'shared rarity banner')end
  else colour(box:GetChild('nameBand').imageColor,theme.color.rarityBand[rarity])end
 end
end
assert(official and probes>0 or not official and probes==0)
for _,name in ipairs(official and {'name','type','label','cost','art'} or {'nameBand','nameRule','art'})do
 local box=p:GetChild('card1');local saved=box.children[name];assert(saved)
 box.children[name]=nil
 local ok,reason=pcall(function()u:render()end)
 box.children[name]=saved
 assert(not ok and tostring(reason):find('missing required card child '..name,1,true),tostring(reason))
 u:render()
end
print('BANNER_CONTRACT_PASS')
`;
 const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',script],{
  encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024,env:{...process.env,LUA_INIT:'',LUA_INIT_5_3:''},
 });
 assert.equal(result.status,0,result.stdout+result.stderr+String(result.error??''));
 assert.match(result.stdout,/BANNER_CONTRACT_PASS/);
});

test('official battle status and curse reuse neutral skill materials and restore the shared Geo recycled face',t=>{
 runOfficial(t,`
local h,u,p=H.setup({'strike','defend','bash','anger','impervious'},{'raven_adept'})
local theme=H.F.Theme;local b=h.run.combat;local instance=b.hand[1]
local box=p:GetChild('card1');local shared=sharedFace(box);local body,skin=shared.body,shared.portraits
local reference=theme.officialAssets.stsCardReference
local originalBody={};for _,part in ipairs(imageLeaves(body))do originalBody[part]=part.imageColor end
local bodyRoles={bodyFit='outer',paperWell='body',topBevel='shade',leftBevel='shade',
 rightBevel='outer',bottomBevel='outer',innerLight='bevel',cornerBevel='bevel'}
local function material(id,kind,shape)
 instance.cardId=id;u:render()
 assert(not box:GetChild('roleRing').visible and not box:GetChild('roleMark').visible,'recycled card restored removed bottom ornament')
 local neutral=kind~='red'and theme.officialAssets.battleCardBodyMaterials[kind]
 local colours=neutral and{outer=neutral.outerBevel,shade=neutral.paperBevel,body=neutral.innerWell,bevel=neutral.leftCatchlight}
  or reference.character
 local seen={}
 for _,group in ipairs(body:GetChildren())do
  local role=assert(bodyRoles[group.name],id..' unknown shared body role '..group.name)
  assert(not seen[group.name],id..' duplicate shared body role '..group.name);seen[group.name]=true
  local leaves=imageLeaves(group);assert(#leaves>0,id..' empty shared body role '..group.name)
  for _,part in ipairs(leaves)do
   sameColour(part.imageColor,colours[role],id..' exact shared body '..group.name)
   if not neutral then sameColour(part.imageColor,originalBody[part],id..' full Geo projection was not restored')end
  end
 end
 for name in pairs(bodyRoles)do assert(seen[name],id..' missing shared body role '..name)end
 for _,name in ipairs({'attack','skill','power'})do assert(skin:GetChild(name).visible==(name==shape),id..' native portrait shape '..name)end
 local well=neutral and neutral.artWell or theme.cardSkin.artWells[shape]
 local parts=imageLeaves(skin:GetChild(shape):GetChild('well'));assert(#parts>0)
 for _,part in ipairs(parts)do sameColour(part.imageColor,well,id..' shared portrait well')end
 if kind=='curse'then
  local common=reference.rarity.common
  for _,part in ipairs(imageLeaves(shared.front:GetChild('frame')))do sameColour(part.imageColor,common.frame,id..' common frame')end
  for _,part in ipairs(imageLeaves(shared.front:GetChild('banner'):GetChild('front')))do sameColour(part.imageColor,common.banner,id..' common banner')end
  for _,part in ipairs(imageLeaves(shared.front:GetChild('banner'):GetChild('left')))do sameColour(part.imageColor,common.bannerFold,id..' common fold')end
 end
 local original=body:GetChild('paperWell').imageColor
 u.selected=instance.uid;u:render();u.selected=nil;u:render()
 assert(body:GetChild('paperWell').imageColor==original,'unchanged material was repainted during selection')
end
-- Fail at the shared paper material after preceding writes. A failed
-- material transaction must not cache its kind and skip the same-kind retry.
material('wound','status','skill');material('strike','red','attack')
local interrupted=body:GetChild('paperWell')
local priorMeta=getmetatable(interrupted);local current=interrupted.imageColor
local writes,fail=0,true
rawset(interrupted,'imageColor',nil)
setmetatable(interrupted,{
 __index=function(control,key)if key=='imageColor'then return current end;return priorMeta.__index(control,key)end,
 __newindex=function(control,key,value)
  if key~='imageColor'then return priorMeta.__newindex(control,key,value)end
  writes=writes+1
  if fail then fail=false;error('injected neutral material setter failure')end
  current=value
 end,
})
instance.cardId='wound'
local ok,reason=pcall(function()u:render()end)
assert(not ok and tostring(reason):find('injected neutral material setter failure',1,true),'intermediate setter failure was not observed')
assert(writes==1,'failed setter was unexpectedly retried inside one render')
material('wound','status','skill')
assert(writes==2,'same-kind retry skipped the interrupted material write')
setmetatable(interrupted,priorMeta);rawset(interrupted,'imageColor',current)
for _,id in ipairs({'wound','dazed','burn','slimed'})do material(id,'status','skill')end
for _,id in ipairs({'regret','necronomicurse'})do material(id,'curse','skill')end
material('strike','red','attack')
material('defend','red','skill')
material('inflame','red','power')
material('wound','status','skill')
material('bash','red','attack')
`, 'OFFICIAL_NEUTRAL_CARD_MATERIAL_PASS');
});

test('official compact exhaust entry opens the actual Offering pile without mutating combat',t=>{
 runOfficial(t,`
local h,u,p,event,tap,drain,_,root=H.setup({'offering','defend','strike','bash','inflame'},{'raven_adept'})
assert(not p:GetChild('exhaustIcon').visible and not p:GetChild('exhaust').visible,'empty exhaust entry must stay hidden')
local slot,uid
for i,card in ipairs(h.run.combat.hand)do if card.cardId=='offering'then slot,uid=i,card.uid end end
assert(slot)
tap('card'..slot,71);assert(u.selected==uid)
tap('playArea',72);drain()
local b=h.run.combat
assert(#b.exhaust==1 and b.exhaust[1].uid==uid and b.exhaust[1].cardId=='offering','real Offering did not reach exhaust')
assert(b.player.hp==74 and b.energy==5,'real Offering HP/energy effects differ')
local icon=p:GetChild('exhaustIcon');local hit=icon:GetChild('hit')
assert(icon.visible and p:GetChild('exhaust').visible and p:GetChild('exhaust').text=='1')
assert(icon.sizeDeltaX==32 and icon.sizeDeltaY==32 and hit.sizeDeltaX==44 and hit.sizeDeltaY==44,'runtime lost compact geometry/touch target')
local before=C.copy(b)
hit.click({touchId=73}) -- existing pile entry is a click-only native binding
assert(h.deckUI.visible and h.deckUI.pileKind=='exhaust' and #h.deckUI.cards==1 and h.deckUI.cards[1].uid==uid,'compact entry did not open the real exhaust pile')
root:GetChild('deckPanel'):GetChild('close'):GetChild('hit').click({touchId=74})
assert(not h.deckUI.visible)
unchanged(h.run.combat,before,'opening the compact exhaust entry changed combat')
`, 'OFFICIAL_COMPACT_EXHAUST_PASS');
});

test('official hover and deliberate read share genuine keyword tips',t=>{
 runOfficial(t,`
local h,u,p,event=H.setup({'strike','bash','offering','corruption'},{'raven_adept'})
local b=h.run.combat;local panel=p:GetChild('statusInfo');local before=C.copy(b)
local slots={};for i,c in ipairs(b.hand)do slots[c.cardId]=i end
local function hover(id,touch)
 local slot=assert(slots[id]);event('card'..slot,'enter',touch);h:update(.36)
 return slot
end
local strike=hover('strike',301)
assert(not u.info and not panel.visible,'keyword-free Strike must not open automatic help')
local uid=b.hand[strike].uid;local pose=u.cardPositions[uid]
event('card'..strike,'down',302,pose[1],pose[2])
assert(u.gesture and u.gesture.uid==uid and u.gesture.touch==302,'keyword-free hover lost its first Down')
event('card'..strike,'drag',302,pose[1],pose[2]+60)
assert(u.gesture.moving)
event('card'..strike,'endDrag',302,pose[1],H.F.Theme.layout.hand.y-35)
event('card'..strike,'exit',301)
local corruption=hover('corruption',303)
assert(not u.info and not panel.visible,'implicit Corruption status must not become a keyword')
event('card'..corruption,'exit',303)
for _,entry in ipairs({{'bash','易伤'},{'offering','消耗'}})do
 local slot=hover(entry[1],310);local box=p:GetChild('card'..slot)
 assert(u.info and u.info.transient and panel.visible,'existing keyword disappeared')
 local group=panel:GetChild('powerTips')
 local tip=group:GetChild('tip1')
 local copy=tip:GetChild('copy').text
 assert(tip.visible and copy:find(entry[2],1,true),'wrong keyword for '..entry[1])
 if entry[1]=='bash'then
  assert(copy:find(b.catalog.statuses.vulnerable.description,1,true),'tooltip lost the generic definition')
 end
 assert(not group:GetChild('tip2').visible and not panel:GetChild('title').visible and not panel:GetChild('summary').visible)
 assert(not panel:GetChild('hit').visible and not panel.disableCursorEventPassthrough)
 assert(u:openHelp(u:cardHelpSpec(slot),box:GetChild('hit'),false))
 assert(tip:GetChild('copy').text==copy and not panel:GetChild('page').visible,'deliberate read must use the same keyword only')
 event('card'..slot,'down',311)
 assert(not u.gesture and u.swallow and not u.info,'explicit close must swallow its first Down')
 event('card'..slot,'up',311);event('card'..slot,'click',311)
 event('card'..slot,'exit',310);hover(entry[1],312);event('card'..slot,'exit',312)
 assert(not u.info and not panel.visible and not u.selected,'exit retained help or selected a card')
end
unchanged(b,before,'keyword hover/reader/cancel changed combat')
`, 'OFFICIAL_AUTOMATIC_KEYWORDS_PASS');
});

// Official geometry and touch callbacks must be exercised together.
test('official aim geometry follows mobile targets and cancels across canvases',t=>{
 runOfficial(t,"assert(loadfile('tests/lua/support/official_aim_visual_parity.lua'))(H)",'OFFICIAL_AIM_NATIVE_TOUCH_MATRIX 12');
});

test('generated official energy seam and live values are checked separately from visual acceptance',t=>{
 runOfficial(t,`
local function find(node,name)
 if node.name==name then return node end
 for _,c in ipairs(node.children or node.controls or {})do local r=find(c,name);if r then return r end end
end
local layout={children=H.F.Layout};local number=find(layout,'energy');local icon=find(layout,'energyIcon')
assert(icon.size[1]==86 and number.text.fontSize==26 and number.text.outlineOpacity==1)
assert(find(icon,'valueShadow').visible==false,'duplicate numeric shadow must not paint')
local chrome=find(icon,'v25Chrome');assert(#chrome.children==6,'bounded static orb layers')
for _,c in ipairs(chrome.children)do assert(c.kind=='image' and c.image==100002,'known native discs, no tinted ornament texture')end
local h,u,p=H.setup({'strike','strike','defend'})
local b=h.run.combat
for _,energy in ipairs({0,3,7})do
 b.energy=energy;u:render()
 assert(p:GetChild('energy').text==energy..'/3')
 assert(p:GetChild('energyIcon'):GetChild('light').visible==(energy>0))
end
`, 'OFFICIAL_ENERGY_VALUES_NOT_VISUAL_ACCEPTANCE');
});

test('official aim regression rejects the escaped lifted-card origin and a centred head',t=>{
 const body="assert(loadfile('tests/lua/support/official_aim_visual_parity.lua'))(H)";
 const view=readFileSync('src/lua/abyss_battle_card_view.lua','utf8');
 const anchor="return g.origin[1],g.origin[2]+height/2";
 assert.equal(view.split(anchor).length,2,'counterfactual origin anchor must be unique');
 assert.throws(()=>runOfficial(t,body,'OFFICIAL_AIM_NATIVE_TOUCH_MATRIX 12',{
  abyss_battle_card_view:view.replace(anchor,'return x,y+height/2'),
 }),/right-side enemy arrow collapsed into a vertical line/);
 const arrow=readFileSync('src/lua/abyss_battle_aim_arrow.lua','utf8');
 assert.equal(arrow.split('local apex=17*scale').length,2);
 assert.throws(()=>runOfficial(t,body,'OFFICIAL_AIM_NATIVE_TOUCH_MATRIX 12',{
  abyss_battle_aim_arrow:arrow.replace('local apex=17*scale','local apex=0'),
 }),/first target tip x/);
});

test('official mobile shop map return retires the old outside touch without mutating the run',t=>{
 runOfficial(t,`
local F=H.F;local Map=require('abyss_map')
local host,root=F.fixture(nil,nil,nil,{CursorEnter='enter',CursorExit='exit',CursorDown='down',CursorUp='up',CursorEndDrag='endDrag'},
 nil,nil,{touchScreen=function()return true end})
host.seed=42;assert(F.start(host));local shop
while not shop do
 local choices=Map.available(host.map);assert(#choices>0)
 for _,node in ipairs(choices)do if node.type=='shop'then shop=node;break end end
 if not shop then assert(Map.choose(host.map,choices[1].id))end
end
host.run.floor=host.map.floor;host:refresh();assert(F.Nodes.restoreMap(host.run,host.map))
assert(host.mapUI:choose(shop.id)and host.mode=='node'and host.nodeUI.visible)
local page=root:GetChild('nodePanel')
local outside=assert(page:GetChild('shopDismiss'),'missing native shop-dismiss target')
local shopView=assert(page:GetChild('shopView'))
local detail=assert(shopView:GetChild('detail'))
local detailName=assert(detail:GetChild('name'))
local function emit(hit,kind,id)
 return assert(hit.listeners[kind],'missing native '..kind)({touchId=id})
end
local function tap(hit,id)
 emit(hit,'down',id);emit(hit,'up',id);return emit(hit,'click',id)
end
assert(tap(page:GetChild('merchant'):GetChild('talk'):GetChild('hit'),809))
dofile('tests/lua/support/shop_timeline.lua')(host.nodeUI)
assert(host.nodeUI.shopOpen and not host.nodeUI.shopBusy and shopView.visible,'the real shop shelf must finish preparing and sliding')
local goods=assert(shopView:GetChild('goods'))
local a=assert(goods:GetChild('relic1')):GetChild('hit')
local b=assert(goods:GetChild('relic2')):GetChild('hit')
local route=assert(page:GetChild('runRoute')):GetChild('hit')
local back=assert(root:GetChild('mapPanel'):GetChild('previewBack')):GetChild('hit')
local run,map,flow=host.run,host.map,host.run.nodeFlow
local beforeRun,beforeMap=C.copy(run),C.copy(map)
local function invariant(label)
 assert(host.run==run and host.map==map and host.run.nodeFlow==flow,label..' replaced the run, map or shop owner')
 unchanged(host.run,beforeRun,label..' changed full Run, gold, shop stock, or RNG')
 unchanged(host.map,beforeMap,label..' changed full Map or RNG')
end
assert(tap(a,810)and detail.visible,'first relic detail must open')
local aName=detailName.text;assert(aName~='')
emit(outside,'down',811)
assert(tap(route,812)and host.routeOpen and not host.mapUI.navigationEnabled,'public shortcut must open a read-only preview')
assert(not host.mapUI:choose(Map.available(map)[1].id),'preview must not select a map node')
invariant('preview')
assert(tap(back,813)and not host.routeOpen and not host.menuOpen and not host.exitOpen
 and host.mode=='node'and host.nodeUI.visible,'public Back must restore same active shop')
invariant('return')
assert(tap(b,814)and detail.visible,'second relic detail must open')
local bName=detailName.text;assert(bName~=''and bName~=aName,'fresh relic must not reuse old detail')
emit(outside,'up',811);emit(outside,'click',811)
assert(detail.visible and detailName.text==bName,'old shop touch dismissed fresh selection after map return')
invariant('stale tail')
assert(tap(outside,815)and not detail.visible,'fresh outside tap must dismiss only the detail')
assert(host.mode=='node' and host.nodeUI.visible and not host.routeOpen)
invariant('fresh dismissal')
assert(tap(a,816)and detail.visible and detailName.text==aName,'fresh relic inspection must remain available')
invariant('fresh inspection')
`, 'OFFICIAL_SHOP_MAP_RETURN_DISMISS_PASS');
});

test('permanent and starter sort triangles follow direction, selection ink and character theme',t=>{
 runOfficial(t,officialDeckBrowserSetup+`
host.run.deck={instance(1,'defend'),instance(2,'bash')}
assert(deck:open(host.run));deck:update(0)
for _,mode in ipairs({'original','type','cost','cost'})do
 for i=1,4 do
  assert(tool(mode));deck:update(0)
  local box=panel:GetChild('deckSort'):GetChild(mode)
  local arrow=assert(box:GetChild('direction'),'missing font-independent triangle')
  assert(arrow.visible~=false and arrow.localRotationZ==(deck.sortAscending and 0 or 180))
  sameColour(box:GetChild('label').fontColor,F.Theme.color.goldBright,'selected sort ink')
  sameColour(arrow.imageColor,F.Theme.color.goldBright,'selected triangle ink')
 end
end
local before=C.copy(host.run)
assert(deck:close());assert(deck:open(host.run));deck:update(0)
assert(panel:GetChild('deckSort'):GetChild('cost'):GetChild('direction').localRotationZ==(deck.sortAscending and 0 or 180))
unchanged(host.run,before,'sorting changed run')
assert(deck:close())
local select=require('abyss_character_select')
local preview=assert(select.preview(F.Data,F.Presentation,'hutao'))
assert(deck:openPreview(preview));deck:update(0)
local bar=panel:GetChild('deckSort')
assert(bar.visible and not bar:GetChild('name') and not panel:GetChild('filterAll'))
local tint=F.Theme.layout.characterSelect.themes.hutao
sameColour(bar:GetChild('plate').imageColor,{tint.r,tint.g,tint.b,82},'starter sort theme')
assert(tool('type') and #deck.cards==preview.deckSize)
assert(deck:close() and deck:open(host.run));deck:update(0)
assert(deck.sortMode=='cost','starter sort leaked into the permanent deck')
`,'RECORDING_SORT_TRIANGLE_PASS');
});

test('official selected flash expands once and cancels on rebind, deselect and hidden controls',t=>{
 runOfficial(t,`
local Glow=require('abyss_battle_card_glow')
local h,u,p=H.setup({'strike'},{'raven_adept'})
local box=p:GetChild('card1');local rim=box:GetChild('nativePlayableRim')
local wave=rim:GetChild('pulseEdge2');local uid=h.run.combat.hand[1].uid
local paints=0
local platform={color=function(r,g,b,a)paints=paints+1;return {r=r,g=g,b=b,a=a}end}
Glow.clear(box);Glow.bind(box,rim,true,platform,false,uid)
assert(not wave.visible)
Glow.bind(box,rim,true,platform,true,uid)
assert(wave.visible,'selection must emit a short flash')
local scale=wave.localScaleX;local alpha=wave:GetChild('vertical').imageColor.a
Glow.tick(box,.06)
assert(wave.localScaleX>scale and wave:GetChild('vertical').imageColor.a<alpha,'flash must expand and fade')
Glow.bind(box,rim,true,platform,true,uid);Glow.tick(box,1)
assert(not wave.visible,'same selection must not restart the flash')
local settled=paints;for i=1,60 do Glow.tick(box,1/60);Glow.bind(box,rim,true,platform,true,uid)end
assert(paints==settled,'settled selection repainted the rim')
Glow.bind(box,rim,true,platform,false,uid);Glow.bind(box,rim,true,platform,true,uid)
assert(wave.visible);Glow.bind(box,rim,true,platform,false,uid);assert(not wave.visible,'cancel retained flash')
Glow.bind(box,rim,true,platform,true,uid);Glow.bind(box,rim,true,platform,false,uid+1)
assert(not wave.visible,'recycled slot retained flash')
Glow.bind(box,rim,true,platform,true,uid+1);box:SetVisible(false);Glow.tick(box,.01)
assert(not wave.visible,'hidden card retained flash')
`, 'OFFICIAL_SELECTION_FLASH_PASS');
});

test('official play flash and spin reset for consecutive cards without changing committed state',t=>{
 runOfficial(t,`
local h,u,p,event,tap,drain=H.setup({'strike','strike'},{'raven_adept'})
local b=h.run.combat;local card=p:GetChild('feedback'):GetChild('playedCard')
for i=1,2 do
 u.selected=b.hand[1].uid;u:render();u:playSelected(1)
 local committed=C.copy(b)
 assert(card.localRotationZ==0,'new play inherited rotation')
 local border=card:GetChild('border');local initial=border.imageColor
 assert(initial.g>200 and initial.b>200,'play must begin with a cyan-white flash')
 h:update(.05)
 assert(math.abs(card.localRotationZ)>1,'played card must rotate in flight')
 unchanged(b,committed,'visual play feedback changed committed combat state')
 drain();assert(not card.visible,'completed flight retained played card')
end
`, 'OFFICIAL_PLAY_FLASH_PASS');
});

test('official selection only exposes the ready native backdrop and quantizes its two alpha layers',t=>{
 runOfficial(t,`
local F=H.F
local Gate=require('abyss_page_reveal')
local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
local pending=true
local native={sync=function()end,tick=function()end,
 status=function()return {selection={phase='ready'}}end}
local host=F.GameUI.new(root,F.Data,F.Presentation,'click',{
 characterProfile='production',portraits=native,prologue=true,imageSource='static',
 color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,
 presentationReady=function(intent)return not intent.character or not pending end,
})
local panel=root:GetChild('characterPanel')
local art=panel:GetChild('lumineSelectionBackground')
local landscape=panel:GetChild('v25Background'):GetChild('landscape')
local shade=panel:GetChild('v25Background'):GetChild('selectionShade')
local pool=panel:GetChild('details'):GetChild('infoMotion')
local function tick()
 host:update(1/60)
 if host.pageReveal:step(Gate.intent(host),1/60)then host:refresh()end
 host.pageReveal:paint(true)
end
for _=1,30 do tick()end
assert(host:start());tick()
assert(#pool:GetChildren()==1 and not art.visible)
assert(panel:GetChild('traveler'):GetChild('hit').click())
art:GetChild('figure'):SetVisible(true) -- only the adapter's internal host is ready
assert(not art.visible and not panel:GetChild('confirm').visible and host.pageReveal.alpha==0)
pending=false;tick()
assert(art.visible and panel:GetChild('confirm').visible and not host.pageReveal:covered())
local a,d=0,.8
local function byte(n)return math.floor(n*255+.5)end
for _=1,22 do
 a=a+(1-a)*12/60
 d=d+(1-d)*8/60
 if 1-a<.01 then a=1 end
 if 1-d<.003 then d=1 end
 local b=(1-a)*d
 local l=(1-a)*(1-d)/(1-b)
 assert(math.abs(shade.imageColor.a-byte(b))<=1)
 assert(math.abs(landscape.imageColor.a-byte(l))<=1)
 tick()
end
assert(not shade.visible and not landscape.visible and art.visible)
assert(host:closeCharacters())
for _=1,40 do tick()end
assert(not art.visible and landscape.visible and landscape.imageColor.a==255 and not shade.visible)
print('OFFICIAL_SELECTION_ENTRANCE_PASS')
`, 'OFFICIAL_SELECTION_ENTRANCE_PASS', {}, true, {experimentalCharacters:false});
});

test('release typography audits every card on official faces',t=>{
 runOfficial(t,"dofile('tests/lua/card_body_catalog.lua')",
  'OFFICIAL_CARD_BODY_CATALOG_PASS',{},true,true,output=>{
   assert.match(output,/CARD_BODY_CATALOG_PASS 368 cards, 2944 versions, 9568 face checks/);
  });
});

test('true overflow opens the existing full card on official faces',t=>{
 runOfficial(t,"dofile('tests/lua/card_body_focus.lua')",'OFFICIAL_CARD_BODY_FOCUS_PASS',{},true,true,output=>{
  assert.match(output,/CARD_BODY_FOCUS_PASS/);
 });
});

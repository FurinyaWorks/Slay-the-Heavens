import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {gameLayout} from '../scripts/game-ui-layout.mjs';
import {nativeTheme} from '../scripts/native-ui-theme.mjs';
import {officialAssetsTheme,applyOfficialAssets} from '../scripts/official-assets-layout.mjs';
import {buildUiTheme} from '../scripts/build-ui-theme.mjs';
import {luaString,toLua} from '../scripts/build-lua-data.mjs';
import {runLua} from '../scripts/test-lua.mjs';
import {deckCardTemplate} from '../scripts/deck-ui-layout.mjs';
const all=n=>[n,...(n.children??n.controls??[]).flatMap(all)];

for(const host of ['hand','browser'])test('real '+host+' CardSkin and Display reuse type/rarity handles without recursive repaints, preserve long text and source anchors',t=>{
 const base=resolve('.artifacts/test-tmp');mkdirSync(base,{recursive:true});
 const directory=mkdtempSync(join(base,'sts-card-runtime-'));t.after(()=>rmSync(directory,{recursive:true,force:true}));
 const theme=officialAssetsTheme(nativeTheme),tree=gameLayout(),deck=deckCardTemplate(theme);applyOfficialAssets([tree,deck],theme);
 const spec=host==='hand'?all(tree).find(n=>n.name==='card1'):deck.children.find(n=>n.name==='face');assert(spec);
 const changed=structuredClone(nativeTheme);changed.officialAssets.stsCardReference.typography.title=18;
 const changedTree=gameLayout();applyOfficialAssets([changedTree],officialAssetsTheme(changed));
 const changedFace=all(changedTree).find(n=>n.name==='card1');
 assert.equal(changedFace.children.find(n=>n.name==='name').text.fontSize,18,'installer must resolve the title token');
 const file=join(directory,'theme.json');writeFileSync(file,JSON.stringify(theme));buildUiTheme(file,'data',join(directory,'abyss_theme.lua'));
 const lua=`package.path=${luaString(directory.replaceAll('\\','/')+'/?.lua;src/lua/?.lua;')}..package.path
local reads,geometryWrites=0,0
local function control(spec)
 local c={name=spec.name,visible=spec.visible~=false,children={},order={},text=spec.text and spec.text.content or'',fontSize=spec.text and spec.text.fontSize}
 c.position=spec.position;c.size=spec.size;c.rotation=spec.rotation or 0
 if spec.size then c.sizeDeltaX,c.sizeDeltaY=table.unpack(spec.size) end
 c.scale={spec.scale and spec.scale[1] or 1,spec.scale and spec.scale[2] or 1,1}
 if spec.colour then
  local hex=spec.colour
  c.imageColor={r=tonumber(hex:sub(2,3),16),g=tonumber(hex:sub(4,5),16),b=tonumber(hex:sub(6,7),16),a=255}
 end
 function c:GetChild(name)return assert(self.children[name],self.name..'/'..name)end
 function c:GetChildren()reads=reads+1;return self.order end
 function c:SetVisible(value)self.visible=value end
 function c:SetLocalScale(x,y,z)self.scale={x,y,z};if self.name:match('^part%d+$')then geometryWrites=geometryWrites+1 end end
 function c:SetSizeDelta(w,h)self.size={w,h};if self.name:match('^part%d+$')then geometryWrites=geometryWrites+1 end end
 function c:SetAnchoredPosition(x,y)self.position={x,y};if self.name:match('^part%d+$')then geometryWrites=geometryWrites+1 end end
 function c:SetLocalRotation(x,y,z)self.rotation=z;if self.name:match('^part%d+$')then geometryWrites=geometryWrites+1 end end
 for _,s in ipairs(spec.children or{})do local n=control(s);c.children[n.name]=n;c.order[#c.order+1]=n end
 return c
end
local spec=${toLua(spec)}
local box,Skin,Display,Theme=control(spec),require('abyss_card_skin'),require('abyss_card_display'),require('abyss_theme')
local api={color=function(r,g,b,a)return{r=r,g=g,b=b,a=a}end}
local function definition(kind,rarity,cost)return{type=kind,rarity=rarity,cost=cost or 1,id='defend'}end
Display.writeTitle(box:GetChild('name'),'短标题',false,nil,box:GetChild('type'),'攻击')
assert(box:GetChild('name').fontSize==Theme.officialAssets.stsCardReference.typography.title,'first title writer must share installer font')
Skin.apply(box,definition('attack','common'),api,{cost=1,baseCost=1})
local firstReads=reads;assert(firstReads>0)
local firstWrites=geometryWrites
Skin.apply(box,definition('attack','rare'),api,{cost=1,baseCost=1})
assert(geometryWrites==firstWrites,'idle/rarity update cannot rewrite triangle geometry')
local root,back=box:GetChild('stsReferenceChrome'),box:GetChild('stsReferenceBack')
local portraits=back:GetChild('portraits')
assert(portraits:GetChild('attack').visible and not portraits:GetChild('skill').visible)
Skin.apply(box,definition('skill','uncommon'),api,{cost=0,baseCost=1})
assert(reads==firstReads,'changing type/rarity must reuse the discovered handles')
assert(portraits:GetChild('skill').visible and not portraits:GetChild('attack').visible)
assert(box:GetChild('costHalo').visible and box:GetChild('costDirection').text=='↓')
assert(not box:GetChild('nativeRibbon').visible and not box:GetChild('nativeCardBody').visible)
local framePart=root:GetChild('frame'):GetChild('batch0'):GetChild('part1')
local bannerPart=root:GetChild('banner'):GetChild('front'):GetChild('strip0')
local function colourIs(actual,expected)return actual.r==expected.r and actual.g==expected.g and actual.b==expected.b and actual.a==255 end
local function leaves(node,out)
 local children=node.order;if #children==0 then out[#out+1]=node else for _,child in ipairs(children)do leaves(child,out)end end
end
local function currentWell(kind,expected)
 local parts={};leaves(portraits:GetChild(kind):GetChild('well'),parts)
 for _,p in ipairs(parts)do assert(colourIs(p.imageColor,expected),kind..' well must retain the approved type or neutral token')end
 return parts[1]
end
currentWell('skill',Theme.cardSkin.artWells.skill)
assert(colourIs(framePart.imageColor,Theme.officialAssets.stsCardReference.rarity.uncommon.frame))
assert(colourIs(bannerPart.imageColor,Theme.officialAssets.stsCardReference.rarity.uncommon.banner))
-- This Release hides unused pool pieces without rewriting their transforms.
-- Prove meaningful recycling for every piece owned by power but not attack.
local shapes=Theme.officialAssets.stsCardReference.geometry.frameProfiles
local powerOnly={}
for i=#shapes.attack+1,#shapes.power do
 local batch=root:GetChild('frame'):GetChild('batch'..math.floor((i-1)/50))
 powerOnly[i]=batch:GetChild('part'..i)
end
assert(#shapes.power>#shapes.attack,'fixture requires at least one reusable power-only slot')
local function assertPowerGeometry()
 for i,part in pairs(powerOnly)do
  local shape=shapes.power[i]
  assert(part.visible and part.rotation==shape.rotation and
   part.position[1]==shape.position[1]and part.position[2]==shape.position[2]and
   part.size[1]==shape.size[1]and part.size[2]==shape.size[2]and
   part.scale[1]==shape.scale[1]and part.scale[2]==shape.scale[2],'power slot lost authored geometry: '..i)
 end
end
Skin.apply(box,definition('power','rare'),api,{cost=1,baseCost=1})
assert(reads==firstReads and portraits:GetChild('power').visible)
assertPowerGeometry()
currentWell('power',Theme.cardSkin.artWells.power)
assert(colourIs(framePart.imageColor,Theme.officialAssets.stsCardReference.rarity.rare.frame))
assert(colourIs(bannerPart.imageColor,Theme.officialAssets.stsCardReference.rarity.rare.banner))
Skin.apply(box,definition('attack','common'),api,{cost=1,baseCost=1})
local attackWell=currentWell('attack',Theme.cardSkin.artWells.attack)
local priorWellColour=attackWell.imageColor
box:GetChild('type').enableOutline=true
Skin.apply(box,definition('attack','common'),api,{cost=1,baseCost=1})
assert(attackWell.imageColor==priorWellColour,'idle apply cannot repaint cached illustration material')
assert(box:GetChild('type').enableOutline==false,'reference writer must clear an inherited type outline')
assert(colourIs(framePart.imageColor,Theme.officialAssets.stsCardReference.rarity.common.frame))
assert(colourIs(bannerPart.imageColor,Theme.officialAssets.stsCardReference.rarity.common.banner))
for i,part in pairs(powerOnly)do assert(not part.visible,'unused pool slot retained visibility after power reuse: '..i)end
Skin.apply(box,definition('power','rare'),api,{cost=1,baseCost=1})
assertPowerGeometry()
Skin.apply(box,definition('attack','common'),api,{cost=1,baseCost=1})
for i,part in pairs(powerOnly)do assert(not part.visible,'recycled slot leaked when returning to attack: '..i)end
assert(reads==firstReads,'recycling power-only slots must preserve discovered handles')
local outer=back:GetChild('body'):GetChild('bodyFit'):GetChild('vertical')
local geo=Theme.officialAssets.stsCardReference.character.outer
assert(outer.imageColor.r==geo.r and outer.imageColor.g==geo.g)
for _,kind in ipairs({'status','curse'})do
 Skin.apply(box,definition(kind,'common',-2),api,{})
 local neutral=Theme.officialAssets.battleCardBodyMaterials[kind].outerBevel
 assert(outer.imageColor.r==neutral.r and outer.imageColor.g==neutral.g,'neutral material must survive face reuse')
 Skin.apply(box,definition(kind,'rare',-2),api,{})
 local well=back:GetChild('portraits'):GetChild('skill'):GetChild('well'):GetChild('vertical')
 local neutralWell=Theme.officialAssets.battleCardBodyMaterials[kind].artWell
 assert(colourIs(well.imageColor,neutralWell),'rarity update must not reset neutral portrait colour')
end
Skin.apply(box,definition('attack','common'),api,{cost=1,baseCost=1})
assert(outer.imageColor.r==geo.r and outer.imageColor.g==geo.g,'returning to ordinary card must restore Geo')
currentWell('attack',Theme.cardSkin.artWells.attack)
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
 local plain,lines,start=actual:gsub('<[^>]+>',''),{},1
 while true do
  local nl=plain:find('\\n',start,true)
  lines[#lines+1]=nl and plain:sub(start,nl-1) or plain:sub(start)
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
 assert(actual==Display.wrapBody(expected,width,font),tag..': wrapped body diverges from Display.wrapBody')
end
local long='造成18点伤害。手牌、抽牌堆和弃牌堆中每有一张『剑势』系列牌，基础伤害增加2点。'
local label=box:GetChild('label')
local geometry=Theme.officialAssets.stsCardReference.geometry
local fits=Display.writeBody(label,long,box)
assert(fits and label.fontSize>=14 and label.size[2]>geometry.body.size[2])
assertWrappedBody(label.text,long,label.size[1],label.fontSize,'long_body')
assert(label.position[2]-label.size[2]/2==geometry.body.position[2]-geometry.body.size[2]/2,'bottom anchor changed')
assert(portraits.scale[2]<1 and box:GetChild('type').position[2]>geometry.type.position[2])
local overflow=string.rep(long,3)
assert(not Display.writeBody(label,overflow,box) and Display.bodyOverflows(label),'ordinary overflow was not detected')
assert(Display.writeFocusedBody(label,overflow,box) and label.fontSize>=14,
 'the existing full card lost its complete rules')
assertWrappedBody(label.text,overflow,label.size[1],label.fontSize,'focused_overflow')
assert(not Display.writeFocusedBody(label,string.rep(long,40),box),'unbounded fixed-font overflow was published')
assert(Display.writeBody(label,'短文',box))
assertWrappedBody(label.text,'短文',label.size[1],label.fontSize,'short_body')
assert(label.size[2]==geometry.body.size[2]and label.position[2]==geometry.body.position[2])
assert(portraits.scale[2]==1 and box:GetChild('type').position[2]==geometry.type.position[2]and reads==firstReads)
Display.writeTitle(box:GetChild('name'),'测试升级卡',true,2,box:GetChild('type'),'能力')
assert(box:GetChild('name').text:find('测试升级卡',1,true))
assert((box:GetChild('name').text..box:GetChild('type').text):find('＋2',1,true),'upgrade marker must stay accessible')
Display.writeTitle(box:GetChild('name'),'短标题',false,nil,box:GetChild('type'),'攻击')
assert(box:GetChild('name').fontSize==14,'recycled title cannot restore the legacy 16px font')
Theme.officialAssets.stsCardReference.typography.title=18
Display.writeTitle(box:GetChild('name'),'短标题',false,nil,box:GetChild('type'),'攻击')
assert(box:GetChild('name').fontSize==18,'resolved title token must drive the runtime writer')
Theme.officialAssets.stsCardReference.typography.title=14
Display.writeArt(box:GetChild('art'),definition('power','rare'),function(c,id)c.image=id end,box)
assert(box:GetChild('art').position[2]==geometry.portrait.position[2])
for _,reason in ipairs({'insufficient_energy','entangled','unplayable_card','not_player_turn'})do
 Skin.apply(box,definition('attack','common'),api,{dim=true,blockReason=reason,cost=1,baseCost=1,surfaceScope='battle'})
 assert(box:GetChild('blockedVeil').visible)
 assert(box:GetChild('stsReferenceCost'):GetChild('costMaterial').visible and box:GetChild('cost').visible)
end
Skin.apply(box,definition('attack','common'),api,{dim=false,cost=0,baseCost=1,surfaceScope='battle'})
assert(not box:GetChild('blockedVeil').visible and box:GetChild('cost').visible)
Skin.apply(box,definition('status','common',-2),api,{})
assert(not box:GetChild('stsReferenceCost'):GetChild('costMaterial').visible and not box:GetChild('cost').visible)
assert(reads==firstReads)
if ${host==='browser'} then
 local pile,reference=control(spec),control(spec)
 local function frame(face)return face:GetChild('stsReferenceChrome'):GetChild('frame')end
 local function compare(a,b)
  assert(a.visible==b.visible and a.rotation==b.rotation,a.name)
  for _,key in ipairs({'position','size','scale'})do
   if a[key] then for i,value in ipairs(a[key])do assert(value==b[key][i],a.name..' '..key)end end
  end
  if a.imageColor then assert(colourIs(a.imageColor,b.imageColor),a.name..' colour')end
  for name,child in pairs(a.children)do compare(child,b.children[name])end
 end
 local before=geometryWrites
 for _,kind in ipairs({'attack','power','status','skill','curse','attack'})do
  Skin.apply(pile,definition(kind,'common'),api,{templateKind='attack',templateMaterials=true,cost=1,baseCost=1})
 end
 local pileWrites=geometryWrites-before
 before=geometryWrites
 for _,kind in ipairs({'attack','power','status','skill','curse','attack'})do
  Skin.apply(reference,definition(kind,'common'),api,{templateKind='attack',cost=1,baseCost=1})
 end
 assert(pileWrites<geometryWrites-before,'pile art repeats reference geometry writes')
 for _,kind in ipairs({'attack','power','status','skill','curse','attack'})do
  Skin.apply(pile,definition(kind,'common'),api,{templateKind='attack',templateMaterials=true,cost=1,baseCost=1})
  Skin.apply(reference,definition(kind,'common'),api,{templateKind='attack',cost=1,baseCost=1})
  compare(frame(pile),frame(reference))
 end
end
print('STS_SHARED_CARD_RUNTIME_PASS')
`;
 const script=join(directory,'runtime.lua');writeFileSync(script,lua);
 const result=runLua(script,{timeout:15000});assert.equal(result.status,0,result.stderr+'\n'+result.stdout);assert.match(result.stdout,/STS_SHARED_CARD_RUNTIME_PASS/);
});

import './helpers/combat-visual-feedback.cases.mjs';

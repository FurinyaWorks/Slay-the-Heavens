package.path='src/lua/?.lua;build/lua/?.lua;'..package.path
local Run,C,P,D=require('abyss_run'),require('abyss_combat'),require('abyss_character_presentation'),require('abyss_data')
local r=Run.new(D,42);local text=P.prepare(require('abyss_presentation'),r.data)
local supported=require('abyss_card_capability').isImplemented;local count=0
local definitions={}
for _,card in ipairs(r.data.cards.cards)do
 definitions[card.id]=card
 local view=assert(text[card.id]);assert(#view.name>0 and #view.text>0 and #view.upgradeText>0)
 assert(view.name:find('[\128-\255]')and not view.text:find('{effects',1,true)and not view.upgradeText:find('{effects',1,true))
 assert(view.type==card.type)
 if({red=true,green=true,blue=true,purple=true})[card.color]and card.rarity~='special'then
  local up=C.copy(card);for k,v in pairs(card.upgrade or{})do up[k]=C.copy(v)end
  assert(supported(card)and supported(up),'both actual variants must be implemented: '..card.id);count=count+1
 end
end
assert(count==300)
assert(text.whirlwind.cost=='X'and text.burn.upgradeText:find('4',1,true))
local Keywords=require('abyss_card_keywords')
local function scryCount(definition,upgraded,wording)
 local count=0
 for _,tip in ipairs(Keywords.runTips(r,definition,upgraded,wording) or {})do
  if tip.name=='占卜'then
   assert(tip.body=='查看抽牌堆顶指定数量的牌，可以弃掉其中任意张。')
   count=count+1
  end
 end
 return count
end
local missing={}
for _,id in ipairs({'cut_through_fate','third_eye','just_lucky','nirvana','weave','foresight'})do
 local card=assert(definitions[id])
 local upgraded=C.copy(card)
 for k,v in pairs(assert(card.upgrade))do upgraded[k]=C.copy(v)end
 for i,definition in ipairs({card,upgraded})do
  local wording=i==1 and text[id].text or text[id].upgradeText
  if scryCount(definition,i==2,wording)~=1 then
   missing[#missing+1]=id..(i==1 and ' base' or ' upgraded')
  end
 end
end
local unrelated=C.copy(assert(definitions.nirvana))
unrelated.id='unrelated'
assert(text.nirvana.text:find('占卜',1,true) and scryCount(unrelated,false,text.nirvana.text)==0)
local nested={effects={{['then']={{op='exhaustRandom'}}}}}
local legacy=assert(Keywords.runTips(r,nested,false,'消耗'),'nested effect lost its keyword')
assert(legacy[1].name=='消耗')
assert(#missing==0,'missing Scry keyword: '..table.concat(missing,', '))
print('SCRY_KEYWORDS_PASS 12 variants, mention-only negative and nested exhaust')
print('RUN_CARD_CATALOG_PRESENTATION_PASS complete Run300/600 capability, real base/upgraded text and native9 display ABI')

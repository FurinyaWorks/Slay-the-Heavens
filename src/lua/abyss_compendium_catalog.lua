-- Production-only, detached catalogue. No Run, inventory, RNG or UI is created.
local Copy=require('abyss_copy').copy
local Catalog=require('abyss_run_card_catalog')
local Combat=require('abyss_combat')
local Display=require('abyss_card_display')
local M={}
-- Three-act events and starters/fallbacks, outside the normal relic queues.
local baseSpecialRelics={'burning_blood','circlet','neows_lament','warped_tongs','spirit_poop',
 'red_mask','golden_idol','odd_mushroom','raven_mask','face_of_cleric','gremlin_mask',
 'nloths_mask','ssserpent_head','nloths_gift','bloody_idol','augmentation_core',
 'necronomicon','enchiridion','nilrys_codex','mark_of_bloom'}
-- Event specials (Acts 1-3), then dependencies created by obtainable cards.
local specialCards={apparition=true,bite=true,jax=true,ritual_dagger=true,necronomicurse=true,
 shiv=true,beta=true,omega=true,expunger=true,insight=true,miracle=true,safety=true,smite=true,
 through_violence=true,become_almighty=true,fame_and_fortune=true,live_forever=true}
local sharedCards={dazed=true,slimed=true,wound=true,burn=true,void=true,
 clumsy=true,curse_of_the_bell=true,decay=true,doubt=true,injury=true,normality=true,
 pain=true,parasite=true,regret=true,shame=true,writhe=true}
local regularRarities={common=true,uncommon=true,rare=true}
local colors={red=true,green=true,blue=true,purple=true,colorless=true}
local function admitted(card,ineffa)
 if card.originalV4 then return false end
 if specialCards[card.id]or sharedCards[card.id]then return true end
 if card.type=='status'or card.type=='curse'then return false end
 return card.rarity=='basic'and (card.color=='red'or ineffa and card.color=='blue')
  or regularRarities[card.rarity]and colors[card.color]==true
end
function M.new(source,presentation,catalogOptions)
 local ineffa=catalogOptions==true or type(catalogOptions)=='table' and catalogOptions.ineffaCharacter==true
 local options={character='ironclad',campaignProfile='release-three-act',ineffaCharacter=ineffa}
 assert(require('abyss_run_admission').accepts(source,options),'compendium requires Production source')
 local admittedCharacters=ineffa and {'ironclad','defect'} or {'ironclad'}
 local data=Catalog.prepare(source,source,'ironclad')
 data=require('abyss_colorless_cards').withCards(data,true)
 data.potions=Copy(data.potions)
 require('abyss_class_potions').register(data)
 Catalog.finishMetadata(data)
 local defectData=ineffa and Catalog.prepareSelected(source,'defect') or nil
 local display=require('abyss_character_presentation').prepare(presentation,data)
 local index,rows={},{cards={},relics={},potions={}}
 -- Prismatic Shard admits regular foreign-color cards, not closed-class starters.
 -- Generated specials, events, curses and statuses are inspected too.
 for _,card in ipairs(data.cards.cards)do
  if admitted(card,ineffa)then index[card.id]=card end
 end
 -- This is the static definition lookup already used by deck previews, not a Run.
 local lookup={catalog={cards=index}}
 local function cardDetail(id,upgraded)
  if not index[id]then return nil end
  local instance={cardId=id,upgraded=false}
  if upgraded then
   if not Combat.canUpgrade(lookup,instance)then return nil end
   -- Inspect the printed first upgrade, not an in-combat upgrade operation
   -- (Blood for Blood's runtime upgrade rewrites persistent combat costs).
   instance.upgraded=true;instance.upgrades=1
  end
  local definition=Combat.cardDefinition(lookup,instance)
  return {id=id,name=display[id].name,text=Display.permanentText(display[id],definition,instance),
   type=definition.type,rarity=definition.rarity,color=definition.color,
   upgraded=instance.upgraded,definition=definition}
 end
 for id in pairs(index)do rows.cards[#rows.cards+1]=cardDetail(id,false)end
 -- Description/identity adapters read data only; no owned relic modifiers apply.
 local context,defectContext={data=data},defectData and {data=defectData} or nil
 local RelicRewards=require('abyss_relic_rewards')
 local RelicNames=require('abyss_relic_names')
 local RelicText=require('abyss_relic_text')
 local CharacterSelect=require('abyss_character_select')
 local seen={}
 local function relic(id)
  local owner,def=data,RelicRewards.definition(context,id)
  if not def and defectContext then owner,def=defectData,RelicRewards.definition(defectContext,id) end
  assert(def,'missing compendium relic '..id)
  if seen[def.id]then return end;seen[def.id]=true
  local text=RelicText.describe(owner,def.id)
  if text=='' then text=CharacterSelect.relicText(def) end
  rows.relics[#rows.relics+1]={id=def.id,name=RelicNames.get(owner,def.id),
   text=text,rarity=def.rarity,definition=Copy(def)}
 end
 for _,queue in pairs(data.relicSource.queues)do for _,id in ipairs(queue)do relic(id)end end
 if ineffa then
  local defectRelicSource=data.classRelicSources and data.classRelicSources.defect
  if defectRelicSource and defectRelicSource.queues then
   for _,queue in pairs(defectRelicSource.queues)do for _,id in ipairs(queue)do relic(id)end end
  end
  relic('cracked_core')
 end
 for _,id in ipairs(baseSpecialRelics)do relic(id)end
 local potions,seenPotions={},{};for _,def in ipairs(data.potions.potions)do potions[def.id]=def end
 local PotionRandom=require('abyss_potion_random')
 local PotionText=require('abyss_potion_text')
 for _,role in ipairs(admittedCharacters)do
  for _,entry in ipairs(PotionRandom.pool(role))do
   if not seenPotions[entry.id]then
    seenPotions[entry.id]=true
    local def=assert(potions[entry.id],'missing compendium potion '..entry.id)
    rows.potions[#rows.potions+1]={id=def.id,name=def.name,rarity=entry.rarity,
     text=PotionText.describe(context,def.id),definition=Copy(def)}
   end
  end
 end
 for _,list in pairs(rows)do table.sort(list,function(a,b)return a.id<b.id end)end
 local result={character=options.character,characters=Copy(admittedCharacters),campaignProfile=options.campaignProfile,ineffaCharacter=ineffa}
 function result.list(_,kind)return Copy(assert(rows[kind],'unknown compendium kind'))end
 function result.card(_,id,upgraded)return cardDetail(id,upgraded==true)end
 function result.detail(_,kind,id)
  for _,row in ipairs(assert(rows[kind],'unknown compendium kind'))do if row.id==id then return Copy(row)end end
 end
 return result
end
return M

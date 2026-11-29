// Exact v2.1.2 test-only fixture continuation into frozen historical CI.
// Present-day Lua execution and its raw discovery always use the current tests.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const hash=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const rows={
 // #887 witness: #949 renamed only the two status-test encounter literals.
 "tests/lua/potion_basic_five_status.lua": {
  "path": "tests/lua/potion_basic_five_status.lua",
  "beforeSha256": "06ef74a6a1d8e75ecdf74fdeaccc54348efbcd0f0b38c83bd832c12ee0f2ea74",
  "beforeBlob": "d56a3d2bc75c19e1a1e9a83d790918b97846521d",
  "afterSha256": "c8bfa824462b400d6d67caa0e571cf9c0b62fb0c2458f8253098ae932ab7efad",
  "afterBlob": "ad60d021ce40265ef80c40cfab759b8b70ae6f78",
  "hunks": [
   {
    "at": 24,
    "before": "test('Ancient stacks one Artifact per bottle and blocks one debuff per stack without end-turn decay',function()\n local run=battle({'ancient_potion','ancient_potion'},nil,'cultist_solo');local s=run.combat\n use(run,1);use(run,2);eq(s.player.statuses.artifact,2)",
    "after": "test('Ancient stacks one Artifact per bottle and blocks one debuff per stack without end-turn decay',function()\n local run=battle({'ancient_potion','ancient_potion'},nil,'raven_adept_solo');local s=run.combat\n use(run,1);use(run,2);eq(s.player.statuses.artifact,2)"
   },
   {
    "at": 32,
    "before": "test('Liquid Bronze stacks three persistent Thorns and retaliates on each blocked attack without recursion',function()\n local run=battle({'liquid_bronze','liquid_bronze'},nil,'cultist_solo');local s=run.combat\n use(run,1);eq(s.player.statuses.thorns,3);use(run,2);eq(s.player.statuses.thorns,6)",
    "after": "test('Liquid Bronze stacks three persistent Thorns and retaliates on each blocked attack without recursion',function()\n local run=battle({'liquid_bronze','liquid_bronze'},nil,'raven_adept_solo');local s=run.combat\n use(run,1);eq(s.player.statuses.thorns,3);use(run,2);eq(s.player.statuses.thorns,6)"
   }
  ]
 },
 // Exact #1163 fixture rows for the pinned cb1eac63 historical inventory.
  "tests/lua/act3_maw_growth.lua": {
   "path": "tests/lua/act3_maw_growth.lua",
   "beforeSha256": "1263bcaa726c7c2465d48e36f3f050b280288db2fce3daae1476f414fe6213fb",
   "beforeBlob": "a582de08bbc2aea56a0211d9e2501df70ed78ad8",
   "afterSha256": "21dc8731fcdee20bd3f17aba2c152d787035fd23e57a5ad535458739f94c4c17",
   "afterBlob": "2777a09c5151210937b3393a8a27b60f63c0b5bf",
   "hunks": [
    {
     "at": 87,
     "before": " for _,allies in ipairs({false,true})do\n  local s=battle(allies and {'maw','cultist'}or {'maw'});local e=s.enemies[1]\n  e.mawRoared=true;e.mawTurn=5;e.act3Last='drool';AI.advance(s,e,primary(49))",
     "after": " for _,allies in ipairs({false,true})do\n  local s=battle(allies and {'maw','raven_adept'}or {'maw'});local e=s.enemies[1]\n  e.mawRoared=true;e.mawTurn=5;e.act3Last='drool';AI.advance(s,e,primary(49))"
    },
    {
     "at": 123,
     "before": "test('dead source with a living teammate still owns the retained Constricted THORNS hit',function()\n local s=battle({'spire_growth','cultist'});local source=s.enemies[1]\n assert(bind(s,source));C.damage(s,s.player,source,170,true);eq(source.hp,0)",
     "after": "test('dead source with a living teammate still owns the retained Constricted THORNS hit',function()\n local s=battle({'spire_growth','raven_adept'});local source=s.enemies[1]\n assert(bind(s,source));C.damage(s,s.player,source,170,true);eq(source.hp,0)"
    },
    {
     "at": 254,
     "before": "  if seed=='2'then\n   tap('enemy1',51);local detail=inspectDetails(ui,panel)\n   assert(detail:find(s.catalog.statuses.weak.name,1,true)and detail:find(s.catalog.statuses.frail.name,1,true))",
     "after": "  if seed=='2'then\n   tap('enemy1',51);local compact=inspectDetails(ui,panel)\n   assert(compact:find('策略',1,true)and compact:find('负面效果',1,true),compact)\n   assert(not ui.info and ui:showStatus(1) and not ui.info.powerTips)\n   local detail=inspectDetails(ui,panel)\n   assert(detail:find(s.catalog.statuses.weak.name,1,true)and detail:find(s.catalog.statuses.frail.name,1,true))"
    },
    {
     "at": 263,
     "before": "   assert(Run.endTurn(r));host:refresh();eq(s.player.hp,s.player.maxHp-16)\n   tap('enemy1',52);local detail=inspectDetails(ui,panel)\n   assert(detail:find('束缚',1,true)and detail:find('10',1,true)and not detail:find('未知',1,true))",
     "after": "   assert(Run.endTurn(r));host:refresh();eq(s.player.hp,s.player.maxHp-16)\n   tap('enemy1',52);local compact=inspectDetails(ui,panel)\n   assert(compact:find('策略',1,true)and compact:find('负面效果',1,true),compact)\n   assert(not ui.info and ui:showStatus(1) and not ui.info.powerTips)\n   local detail=inspectDetails(ui,panel)\n   assert(detail:find('束缚',1,true)and detail:find('10',1,true)and not detail:find('未知',1,true))"
    },
    {
     "at": 270,
     "before": "   panel:GetChild('hero'):GetChild('statusRow'):GetChild('hit').click({touchId=53})\n   local info=panel:GetChild('statusInfo');assert(info.visible)",
     "after": "   panel:GetChild('hero'):GetChild('statusRow'):GetChild('hit').click({touchId=53})\n   local compact=inspectDetails(ui,panel)\n   assert(compact:find('束缚 10',1,true),compact)\n   assert(not ui.info and ui:showStatus(0) and not ui.info.powerTips)\n   local info=panel:GetChild('statusInfo');assert(info.visible)"
    },
    {
     "at": 289,
     "before": " local powers=require('abyss_act3_powers');assert(powers.ownerEndIds.constricted)\n local s=battle({'spire_growth','cultist'});assert(bind(s));local source=s.enemies[1]\n local plan=powers.ownerEndPlan(s,'constricted',10);eq(#plan.bottom,1)",
     "after": " local powers=require('abyss_act3_powers');assert(powers.ownerEndIds.constricted)\n local s=battle({'spire_growth','raven_adept'});assert(bind(s));local source=s.enemies[1]\n local plan=powers.ownerEndPlan(s,'constricted',10);eq(#plan.bottom,1)"
    }
   ]
  },
  "tests/lua/act3_orb_walker.lua": {
   "path": "tests/lua/act3_orb_walker.lua",
   "beforeSha256": "b7512f561bfcc84d19166a1ad01d213b0f6f7036e70e57657476dfcdde86f264",
   "beforeBlob": "28be9993265653cdc6a81f2d5c8a51bb1980e67d",
   "afterSha256": "9bc81a81d16958113de3189e3749b8026188f8b6eeead41c8052c7d99382fb36",
   "afterBlob": "c7f16f1f374315c43450e4ffbc4d06c791e593f5",
   "hunks": [
    {
     "at": 159,
     "before": " for _,allies in ipairs({false,true})do\n  local s=battle('1',{},allies and {'orb_walker','cultist'}or {'orb_walker'})\n  local e=laser(s);A.applyPower(s,s.player,'thorns',100,s.player)",
     "after": " for _,allies in ipairs({false,true})do\n  local s=battle('1',{},allies and {'orb_walker','raven_adept'}or {'orb_walker'})\n  local e=laser(s);A.applyPower(s,s.player,'thorns',100,s.player)"
    },
    {
     "at": 215,
     "before": " tap('enemy1',91)\n local detail=inspectDetails(ui,panel)",
     "after": " tap('enemy1',91)\n local compact=inspectDetails(ui,panel)\n assert(compact:find('策略',1,true)and compact:find('负面效果',1,true)and compact:find('10',1,true),compact)\n assert(not ui.info and ui:showStatus(1) and not ui.info.powerTips)\n local detail=inspectDetails(ui,panel)"
    },
    {
     "at": 223,
     "before": " assert(panel:GetChild('statusInfo').visible and ui.info.id==e.id and ui.info.index==1)\n local names={};for i=1,H.F.Theme.layout.statusInfo.rows do\n  local part=panel:GetChild('statusInfo'):GetChild('name'..i)\n  if part.visible then names[#names+1]=part.text end\n end\n assert(table.concat(names,' '):find('成长 3',1,true),'Growth amount remains readable')",
     "after": " assert(panel:GetChild('statusInfo').visible and ui.info.id==e.id and ui.info.index==1)\n local _,names=dofile('tests/lua/support/power_tip_fixture.lua')(panel)\n assert(table.concat(names,' '):find('成长 3',1,true),'Growth amount remains readable')"
    }
   ]
  },
  "tests/lua/act3_transient.lua": {
   "path": "tests/lua/act3_transient.lua",
   "beforeSha256": "590167b4113d00beb1a21df2f749ba293cfeecf75a8dea14bd35b1d0acd60b1a",
   "beforeBlob": "afb48e8122857f8ffa4708f3b23c05a3d5d2fc52",
   "afterSha256": "216956ec3d6486639dfff1a7ac6c4a18224356927a513aeab9de563b0b2b412f",
   "afterBlob": "131489f00b71f5e9c1b0aba6e2a03dbaa772a11c",
   "hunks": [
    {
     "at": 50,
     "before": " eq(e.hp,0);assert(not e.escaped);eq(C.outcome(s),'victory');eq(s.turn,5)\n local suicides=0;for _,ev in ipairs(s.events)do if ev.kind=='enemy_suicide'then suicides=suicides+1 end end;eq(suicides,1)\nend)",
     "after": " eq(e.hp,0);assert(not e.escaped);eq(C.outcome(s),'victory');eq(s.turn,5)\n local suicides=0;for _,ev in ipairs(s.events)do if ev.kind=='enemy_self_exit'then suicides=suicides+1 end end;eq(suicides,1)\nend)"
    },
    {
     "at": 99,
     "before": " local data=Run.new(D,'1',{experimental=true}).data\n local s=battle({'transient','cultist'},nil,data);local e,ally=s.enemies[1],s.enemies[2]\n A.applyPower(s,e,'corpse_explosion',1,s.player);e.statuses.fading=1",
     "after": " local data=Run.new(D,'1',{experimental=true}).data\n local s=battle({'transient','raven_adept'},nil,data);local e,ally=s.enemies[1],s.enemies[2]\n A.applyPower(s,e,'corpse_explosion',1,s.player);e.statuses.fading=1"
    },
    {
     "at": 109,
     "before": " eq(C.outcome(t),'victory');eq(t.enemies[1].transientCount,0)\n for _,ev in ipairs(t.events)do assert(ev.kind~='enemy_suicide')end\nend)",
     "after": " eq(C.outcome(t),'victory');eq(t.enemies[1].transientCount,0)\n for _,ev in ipairs(t.events)do assert(ev.kind~='enemy_self_exit')end\nend)"
    },
    {
     "at": 185,
     "before": "  local queue,deck,hand,events,statuses,rng=r.encounters,r.deck,s.hand,s.events,e.statuses,r.cardRng\n  local oldSuicide,oldFinish=A.suicideTransient,Run.finishCombat;local reached=false\n  if mode=='suicide'then A.suicideTransient=function(...)oldSuicide(...);reached=true;error('late suicide failure')end\n  else Run.finishCombat=function(...)",
     "after": "  local queue,deck,hand,events,statuses,rng=r.encounters,r.deck,s.hand,s.events,e.statuses,r.cardRng\n  local oldSuicide,oldFinish=A.expireTransient,Run.finishCombat;local reached=false\n  if mode=='suicide'then A.expireTransient=function(...)oldSuicide(...);reached=true;error('late suicide failure')end\n  else Run.finishCombat=function(...)"
    },
    {
     "at": 191,
     "before": "  end end\n  local called,ok,why=pcall(Run.endTurn,r);A.suicideTransient,Run.finishCombat=oldSuicide,oldFinish\n  assert(reached);if mode=='reject'then assert(called);eq(ok,false);eq(why,'late_reward_rejection')else assert(not called)end",
     "after": "  end end\n  local called,ok,why=pcall(Run.endTurn,r);A.expireTransient,Run.finishCombat=oldSuicide,oldFinish\n  assert(reached);if mode=='reject'then assert(called);eq(ok,false);eq(why,'late_reward_rejection')else assert(not called)end"
    },
    {
     "at": 218,
     "before": " tap('enemy1',81)\n local info=panel:GetChild('statusInfo');assert(info.visible);local texts={}",
     "after": " tap('enemy1',81)\n local compact=inspectDetails(host.battleUI,panel)\n assert(compact:find('30',1,true)and compact:find('变幻',1,true)and compact:find('消逝 5',1,true),compact)\n assert(not host.battleUI.info and host.battleUI:showStatus(1) and not host.battleUI.info.powerTips)\n local info=panel:GetChild('statusInfo');assert(info.visible);local texts={}"
    },
    {
     "at": 237,
     "before": " for _,data in ipairs({D,Run.new(D,'1',{experimental=true}).data})do\n local s=battle({'transient','cultist'},nil,data);local e,ally=s.enemies[1],s.enemies[2]\n local blur=s.catalog.statuses.blur~=nil",
     "after": " for _,data in ipairs({D,Run.new(D,'1',{experimental=true}).data})do\n local s=battle({'transient','raven_adept'},nil,data);local e,ally=s.enemies[1],s.enemies[2]\n local blur=s.catalog.statuses.blur~=nil"
    }
   ]
  },
  "tests/lua/game_ui.lua": {
   "path": "tests/lua/game_ui.lua",
   "beforeSha256": "8e5356b41860c263e55b8090c2246c477f041d1453cc3b803204d460ac53d58f",
   "beforeBlob": "6aaf81015db853651c6111ae35d94667019448a0",
   "afterSha256": "f3ff88f04ca830c9a253880a61c9b7012a917efa86906a1299bcf8ed5adca5d8",
   "afterBlob": "dce2610a671be22e91cc90bbae1ed4bcda3474c4",
   "hunks": [
    {
     "at": 70,
     "before": "    assert(run.phase == \"map\")\n    assert(Run.startCombat(run, \"cultist_solo\"))\n    ui:refresh() -- This is the same host refresh used after Nodes.enter.",
     "after": "    assert(run.phase == \"map\")\n    assert(Run.startCombat(run, \"raven_adept_solo\"))\n    ui:refresh() -- This is the same host refresh used after Nodes.enter."
    },
    {
     "at": 179,
     "before": "            local notice = root:GetChild(\"battlePanel\"):GetChild(\"notice\")\n            assert(notice.text == \"石门缓缓开启。昔日的封印守卫仍在履行职责，只是漆黑的力量已令它分不清敌友。\")\n            preview(\"boss\", notice.text)\n            notice.text = \"操作提示优先\"",
     "after": "            local notice = root:GetChild(\"battlePanel\"):GetChild(\"notice\")\n            assert(notice.text == \"\", \"boss narrative must stay out of the battle HUD\")\n            notice.text = \"操作提示优先\""
    },
    {
     "at": 196,
     "before": "            end\n            click(root, \"nodePanel\", \"confirm\")\n            -- The merchant's farewell holds the shop panel until the player continues.",
     "after": "            end\n            click(root, \"nodePanel\", \"back\");ui:update(.31)\n            -- The merchant's farewell holds the shop panel until the player continues."
    },
    {
     "at": 237,
     "before": "            else\n                click(root, \"nodePanel\", \"campView/forge\"); click(root, \"nodePanel\", \"pickerView/forgeGrid/card1\")\n                click(root, \"nodePanel\", \"confirm\")",
     "after": "            else\n                click(root, \"nodePanel\", \"campView/forge\"); assert(root:GetChild('nodePanel'):GetChild('pickerView'):GetChild('forgeFit').items[0]:GetChild('hit').click())\n                click(root, \"nodePanel\", \"confirm\")"
    },
    {
     "at": 256,
     "before": "    assert(statValue(root, \"floor\") == data.rules.map.floors .. \" / \" .. data.rules.map.floors)\n    assert(resultText(root, \"subtitle\") == \"随着守卫倒下，岩元素的光芒重新沿着石纹蔓延。裂隙逐渐闭合，遗迹恢复了往日的寂静。荧收起剑，继续自己的旅途。\")\n    preview(\"victory\", resultText(root, \"subtitle\"))",
     "after": "    assert(statValue(root, \"floor\") == data.rules.map.floors .. \" / \" .. data.rules.map.floors)\n    assert(resultText(root, \"subtitle\") == \"随着守卫倒下，岩元素的光芒重新沿着石纹蔓延。裂隙逐渐闭合，遗迹恢复了往日的寂静。旅行者收起剑，继续自己的旅途。\")\n    preview(\"victory\", resultText(root, \"subtitle\"))"
    },
    {
     "at": 391,
     "before": "    assert(menu:GetChild(\"title\").text == \"深渊已被封印\" and resultText(root, \"detail\"):find(\"生命 33 / \", 1, true))\n    assert(resultText(root, \"subtitle\") == \"随着守卫倒下，岩元素的光芒重新沿着石纹蔓延。裂隙逐渐闭合，遗迹恢复了往日的寂静。荧收起剑，继续自己的旅途。\")\nend)",
     "after": "    assert(menu:GetChild(\"title\").text == \"深渊已被封印\" and resultText(root, \"detail\"):find(\"生命 33 / \", 1, true))\n    assert(resultText(root, \"subtitle\") == \"随着守卫倒下，岩元素的光芒重新沿着石纹蔓延。裂隙逐渐闭合，遗迹恢复了往日的寂静。旅行者收起剑，继续自己的旅途。\")\nend)"
    },
    {
     "at": 523,
     "before": "    assert(script.updating)\n    click(root, \"menuPanel\", \"start\")\n    assert(root:GetChild(\"characterPanel\").visible and not root:GetChild(\"prologuePanel\").visible)\n    assert(not root:GetChild(\"characterPanel\"):GetChild(\"traveler\").visible,\n        \"ordinary native entry hides the single preselected traveler\")\n    assert(host.characterSelection.character=='traveler' and host.characterSelection.info.id=='ironclad',\n        \"ordinary native entry preselects the approved Geo traveler\")\n    assert(root:GetChild(\"characterPanel\"):GetChild(\"confirm\"):GetChild(\"hit\").interactable,\n        \"ordinary native entry can confirm the preselected Geo loadout\")\n    assert(root:GetChild(\"characterPanel\").visible and not root:GetChild(\"mapPanel\").visible)\n    click(root, \"characterPanel\", \"confirm\")\n    assert(not root:GetChild(\"characterPanel\").visible)\n    for _ = 1, 8 do OnUpdate(0.25) end\n    assert(not root:GetChild(\"mapPanel\").visible and not root:GetChild(\"prologuePanel\").visible)\n    assert(root:GetChild('nodePanel').visible and root:GetChild('nodePanel'):GetChild('eventView').visible)",
     "after": "    assert(script.updating)\n    local function awaitPage()\n        for _=1,80 do\n            if not host.pageReveal:covered() then assert(not host.disabled);return end\n            OnUpdate(0.05)\n        end\n        error('native page did not become ready')\n    end\n    awaitPage()\n    click(root, \"menuPanel\", \"start\")\n    awaitPage()\n    assert(root:GetChild(\"characterPanel\").visible and not root:GetChild(\"prologuePanel\").visible)\n    assert(root:GetChild(\"characterPanel\"):GetChild(\"traveler\").visible and host.characterSelection.info==nil)\n    click(root,\"characterPanel\",\"traveler\")\n    awaitPage()\n    assert(root:GetChild(\"characterPanel\"):GetChild(\"traveler\").visible,\n        \"ordinary native entry retains its one approved character button\")\n    for i=1,4 do assert(not root:GetChild('characterPanel'):GetChild('character'..i).visible) end\n    assert(host.characterSelection.character=='traveler' and host.characterSelection.info.id=='ironclad',\n        \"ordinary native entry selects the approved Geo traveler\")\n    assert(root:GetChild(\"characterPanel\"):GetChild(\"confirm\"):GetChild(\"hit\").interactable,\n        \"ordinary native entry can confirm the selected Geo loadout\")\n    assert(root:GetChild(\"characterPanel\").visible and not root:GetChild(\"mapPanel\").visible)\n    click(root, \"characterPanel\", \"confirm\")\n    assert(root:GetChild(\"characterPanel\").visible and root:GetChild(\"pageReveal\").visible\n        and host.pageReveal:covered() and host.starting and host.run==nil,\n        \"selection remains behind the short opening fade until full cover\")\n    assert(not root:GetChild(\"prologuePanel\").visible,\"native shared reveal replaces the legacy prologue\")\n    for _ = 1, 33 do OnUpdate(0.25) end\n    assert(not root:GetChild(\"mapPanel\").visible and not root:GetChild(\"prologuePanel\").visible)\n    assert(not host.pageReveal:covered() and not root:GetChild('pageReveal').visible)\n    assert(root:GetChild('nodePanel').visible and root:GetChild('nodePanel'):GetChild('eventView').visible)"
    }
   ]
  },
  "tests/lua/jaw_worm_horde.lua": {
   "path": "tests/lua/jaw_worm_horde.lua",
   "beforeSha256": "dce5fc18fa9dcddc64c984317a50dffbb04abaceb1820fdd949ac465b0d53e7b",
   "beforeBlob": "16463898621335b09bc46a0c1f7c67f81fbe64eb",
   "afterSha256": "85d8a0a871d79242839528f2c1fc63cedf7f6b8a2dadc00b1285c68d82c50f91",
   "afterBlob": "0faf9726f44928862bbcf1dc91b5efe0a64e5403",
   "hunks": [
    {
     "at": 237,
     "before": " dofile('tests/lua/support/monster_power_control_fixture.lua')(monsterControl(panel,'enemy1'),'strength'):GetChild('hit').click({touchId=71})\n local info=panel:GetChild('statusInfo');assert(info.visible);local text={}\n for i=1,F.Theme.layout.statusInfo.rows do local name=info:GetChild('name'..i);if name.visible then text[#text+1]=name.text end end\n assert(table.concat(text,' '):find('力量 3',1,true));info:GetChild('hit').click({touchId=72})\n local hp={};for i,e in ipairs(s.enemies)do hp[i]=e.hp end",
     "after": " dofile('tests/lua/support/monster_power_control_fixture.lua')(monsterControl(panel,'enemy1'),'strength'):GetChild('hit').click({touchId=71})\n local info=panel:GetChild('statusInfo');assert(info.visible)\n local _,text=dofile('tests/lua/support/power_tip_fixture.lua')(panel)\n assert(table.concat(text,' '):find('力量 3',1,true));panel:GetChild('statusDismiss').click({touchId=72})\n assert(not host.battleUI.info and not info.visible)\n local hp={};for i,e in ipairs(s.enemies)do hp[i]=e.hp end"
    }
   ]
  },
  "tests/lua/nemesis_ui.lua": {
   "path": "tests/lua/nemesis_ui.lua",
   "beforeSha256": "4c3655ba6d08705d742e307aa56d6d2fadfb67c5379df2462e0a04792ebee4d7",
   "beforeBlob": "02fc4d2e206fe7447fc8e8a186494603faa25b66",
   "afterSha256": "98bdd9feb26a10f3b44e60919b0657494fc3a532aa61145ed884946650348df3",
   "afterBlob": "0820f468bbea04e080e177e4aa41e8b68d15f425",
   "hunks": [
    {
     "at": 16,
     "before": "tap('enemy1',91)\nlocal text=inspectDetails(host.battleUI,panel)",
     "after": "tap('enemy1',91)\nlocal compact=inspectDetails(host.battleUI,panel)\nassert(compact:find('策略',1,true)and compact:find('负面效果',1,true),compact)\nassert(not host.battleUI.info and host.battleUI:showStatus(1) and not host.battleUI.info.powerTips)\nlocal text=inspectDetails(host.battleUI,panel)"
    },
    {
     "at": 27,
     "before": "local shown=false\nfor i=1,F.Theme.layout.statusInfo.rows do\n local name=info:GetChild('name'..i)\n if name.visible and name.text:find('无实体',1,true)then shown=true end\nend",
     "after": "local shown=false\nlocal _,names=dofile('tests/lua/support/power_tip_fixture.lua')(panel)\nfor _,name in ipairs(names)do\n if name:find('无实体',1,true)then shown=true end\nend"
    }
   ]
  },
  "tests/ci-summary-runners.test.mjs": {
   "path": "tests/ci-summary-runners.test.mjs",
   "beforeSha256": "4d3654d6309e49bd9a2984e071243659db59223d3cd9c8fe7633665ebf38d7ca",
   "beforeBlob": "494fe1558e6837de207d5c413df210881f0657b3",
   "afterSha256": "4693168e391b26f9a92e528d96ed10594880671b3c59ac8950f206550adde729",
   "afterBlob": "24642b61523c3a7e275818d5dfc2da8a861cfb85",
   "hunks": [
    {
     "at": 12,
     "before": "import {beforeHostedCheckoutWorkflow} from './helpers/hosted-checkout-workflow.mjs';\n\nconst workflow = beforePreflightSource('.github/workflows/quality.yml', readFileSync('.github/workflows/quality.yml', 'utf8')).replaceAll('\\r\\n', '\\n');\nconst job = (name,source=workflow) => source.match(new RegExp(`^  ${name}:\\\\n([\\\\s\\\\S]*?)(?=^  [\\\\w-]+:|(?![\\\\s\\\\S]))`, 'm'))[1];",
     "after": "import {beforeHostedCheckoutWorkflow} from './helpers/hosted-checkout-workflow.mjs';\nimport {beforeHotfixBootstrapWorkflowSource} from './helpers/hotfix-v212-bootstrap-workflow-source.mjs';\n\nconst qualityPath = '.github/workflows/quality.yml';\nconst currentWorkflow = () => readFileSync(qualityPath, 'utf8').replaceAll('\\r\\n', '\\n');\nconst workflow = closeoutRead('pr620')(qualityPath, 'utf8').replaceAll('\\r\\n', '\\n');\nconst job = (name,source=workflow) => source.match(new RegExp(`^  ${name}:\\\\n([\\\\s\\\\S]*?)(?=^  [\\\\w-]+:|(?![\\\\s\\\\S]))`, 'm'))[1];"
    },
    {
     "at": 21,
     "before": "test('current control jobs use the existing standard hosted pool after slim acquisition failures', () => {\n  const current = readFileSync('.github/workflows/quality.yml', 'utf8').replaceAll('\\r\\n', '\\n');\n  for (const name of ['impact', 'check', 'engineering-posix']) {",
     "after": "test('current control jobs use the existing standard hosted pool after slim acquisition failures', () => {\n  const current = currentWorkflow();\n  assert.doesNotMatch(current, /^    runs-on: ubuntu-slim$/m);\n  for (const name of ['impact', 'check', 'engineering-posix']) {"
    },
    {
     "at": 33,
     "before": "\ntest('only the lightweight impact planner and two required summaries use slim', () => {\n  assert.equal((workflow.match(/^    runs-on: ubuntu-slim$/gm) ?? []).length, 3);",
     "after": "\ntest('[historical PR620 workflow] only the lightweight impact planner and two required summaries use slim', () => {\n  assert.equal((workflow.match(/^    runs-on: ubuntu-slim$/gm) ?? []).length, 3);"
    },
    {
     "at": 67,
     "before": "test('draft Quality is deferred, Ready and integration retain the real gates', () => {\n  const types = workflow.match(/^    types: \\[([^\\]]+)\\]/m)[1].split(',').map(value => value.trim());\n  for (const type of ['opened', 'synchronize', 'reopened', 'ready_for_review', 'converted_to_draft', 'labeled', 'unlabeled'])\n    assert.ok(types.includes(type), type);\n  assert.match(workflow, /^  cancel-in-progress: true$/m);\n  for (const name of ['impact', 'presentation', 'check', 'engineering-posix']) {\n    const condition = job(name).match(/^    if: (.+)$/m)?.[1];\n    assert.ok(condition, name + ' must explicitly gate drafts');",
     "after": "test('draft Quality is deferred, Ready and integration retain the real gates', () => {\n  const current = currentWorkflow();\n  const types = current.match(/^    types: \\[([^\\]]+)\\]/m)[1].split(',').map(value => value.trim());\n  for (const type of ['opened', 'synchronize', 'reopened', 'ready_for_review', 'converted_to_draft', 'labeled', 'unlabeled'])\n    assert.ok(types.includes(type), type);\n  assert.match(current, /^  cancel-in-progress: true$/m);\n  for (const name of ['impact', 'check', 'engineering-posix']) {\n    const condition = job(name, current).match(/^    if: (.+)$/m)?.[1];\n    assert.ok(condition, name + ' must explicitly gate drafts');"
    },
    {
     "at": 86,
     "before": "  }\n  const fast = job('fast');\n  assert.match(fast, /^        os: \\[ubuntu-24\\.04, windows-2025\\]$/m);\n  assert.match(fast, /^    timeout-minutes: \\$\\{\\{ matrix\\.os == 'windows-2025' && 45 \\|\\| 30 \\}\\}$/m);\n  assert.match(job('rules'), /timeout-minutes: \\$\\{\\{ inputs\\.runner_pool == 'local-special' && 75 \\|\\| 45 \\}\\}/);\n  assert.match(job('engineering-posix-shards'), /^    timeout-minutes: 30$/m);\n});",
     "after": "  }\n  // Presentation and the POSIX matrix inherit draft deferral from the\n  // explicit impact dependency, and must not execute after a failed plan.\n  for (const name of ['presentation', 'engineering-posix-shards']) {\n    const body = job(name, current);\n    assert.match(body, /^    needs: impact$/m);\n    const condition = body.match(/^    if: (.+)$/m)?.[1];\n    assert.ok(condition, name + ' must gate on its impact dependency');\n    const expression = condition.replace(/^\\$\\{\\{\\s*|\\s*\\}\\}$/g, '');\n    const evaluate = compileFunction('return (' + expression + ');', ['needs', 'cancelled']);\n    for (const result of ['success', 'failure', 'skipped', 'cancelled', undefined])\n      for (const mode of ['fast', 'full'])\n        for (const cancelled of [false, true])\n          assert.equal(evaluate({impact:{result,outputs:{mode}}}, () => cancelled),\n            !cancelled && result==='success' && (name==='presentation'||mode==='full'),\n            name + '/' + result + '/' + mode + '/cancelled=' + cancelled);\n  }\n  const fast = job('fast', current);\n  assert.match(fast, /^        os: \\[ubuntu-24\\.04, windows-2025\\]$/m);\n  assert.match(fast, /^    timeout-minutes: \\$\\{\\{ matrix\\.os == 'windows-2025' && 45 \\|\\| 30 \\}\\}$/m);\n  assert.match(job('rules', current), /timeout-minutes: \\$\\{\\{ inputs\\.runner_pool == 'local-special' && 75 \\|\\| 45 \\}\\}/);\n  assert.match(job('engineering-posix-shards', current), /^    timeout-minutes: 30$/m);\n});"
    },
    {
     "at": 268,
     "before": "\ntest('preflight continuation authenticates complete LF/CRLF input and rejects foreign or partial bytes',()=>{\n const path='.github/workflows/quality.yml',live=readFileSync(path,'utf8').replaceAll('\\r\\n','\\n');\n const before=beforePreflightSource(path,live);assert.notEqual(before,live);\n for(const eol of ['\\n','\\r\\n']){\n  const input=live.replaceAll('\\n',eol);\n  assert.equal(beforePreflightSource(path,input),before.replaceAll('\\n',eol));\n  for(const drift of [input+'# foreign'+eol,input.replace('contents: read','contents: write'),\n   input.replace('    needs: impact'+eol,''),input.replace('run: node scripts/ci-media-lfs.mjs','run: echo forged')])\n   assert.equal(beforePreflightSource(path,drift),drift,'unbound workflow stays visible');\n }",
     "after": "\nfunction preHotfixWorkflow(path,hotfix){\n const source=beforeHotfixBootstrapWorkflowSource(path,hotfix);\n assert.notEqual(source,hotfix,'exact #1113 Hotfix workflow');\n assert.match(hotfix,/^        run: node scripts\\/release-ci\\.mjs verify-hotfix-pr$/m);\n assert.doesNotMatch(source,/verify-hotfix-pr/);\n return source;\n}\n\ntest('preflight continuation authenticates complete LF/CRLF input and rejects foreign or partial bytes',()=>{\n const path=qualityPath,hotfix=currentWorkflow(),live=preHotfixWorkflow(path,hotfix);\n const before=beforePreflightSource(path,live);assert.notEqual(before,live);\n for(const eol of ['\\n','\\r\\n']){\n  const input=live.replaceAll('\\n',eol),current=hotfix.replaceAll('\\n',eol);\n  assert.equal(beforePreflightSource(path,input),before.replaceAll('\\n',eol));\n  assert.equal(beforePreflightSource(path,current),current,'default history must not remove the Hotfix gate');\n  for(const drift of [input+'# foreign'+eol,input.replace('contents: read','contents: write'),\n   input.replace('    needs: impact'+eol,''),input.replace('run: node scripts/ci-media-lfs.mjs','run: echo forged')]){\n   assert.notEqual(drift,input);\n   assert.equal(beforePreflightSource(path,drift),drift,'unbound workflow stays visible');\n  }\n }"
    },
    {
     "at": 296,
     "before": "test('combined preflight selects a complete fixed Release predecessor without masking source drift',()=>{\n const path='.github/workflows/quality.yml',live=readFileSync(path,'utf8').replaceAll('\\r\\n','\\n');\n const prior=beforePreflightSource(path,live),release=beforePreflightSource(path,live,'release-bootstrap');\n assert.notEqual(prior,release);assert.notEqual(live,release);\n assert.match(release,/release-ci.mjs verify-pr/);assert.doesNotMatch(release,/fork-preflight.mjs/);",
     "after": "test('combined preflight selects a complete fixed Release predecessor without masking source drift',()=>{\n const path=qualityPath,hotfix=currentWorkflow(),live=preHotfixWorkflow(path,hotfix);\n const prior=beforePreflightSource(path,live),release=beforePreflightSource(path,hotfix,'release-bootstrap');\n assert.notEqual(prior,release);assert.notEqual(hotfix,release);\n assert.equal(release,beforePreflightSource(path,live,'release-bootstrap'));\n assert.doesNotMatch(release,/verify-hotfix-pr/);\n assert.match(release,/release-ci.mjs verify-pr/);assert.doesNotMatch(release,/fork-preflight.mjs/);"
    },
    {
     "at": 304,
     "before": " for(const eol of ['\\n','\\r\\n']){\n  const source=live.replaceAll('\\n',eol);\n  assert.equal(beforePreflightSource(path,source,'release-bootstrap'),release.replaceAll('\\n',eol));\n  for(const changed of [source+'# foreign'+eol,source.replace('verify-pr','forged'),\n   source.replace('run: node scripts/ci-media-lfs.mjs','run: echo skipped')])\n   assert.equal(beforePreflightSource(path,changed,'release-bootstrap'),changed);\n }\n const bad=live.replaceAll('\\n','\\r\\r\\n');assert.equal(beforePreflightSource(path,bad,'release-bootstrap'),bad);\n for(const source of [Buffer.from(live),null,{},17])assert.equal(beforePreflightSource(path,source,'release-bootstrap'),source);\n assert.equal(beforePreflightSource('__proto__',live,'release-bootstrap'),live);",
     "after": " for(const eol of ['\\n','\\r\\n']){\n  const source=hotfix.replaceAll('\\n',eol);\n  assert.equal(beforePreflightSource(path,source,'release-bootstrap'),release.replaceAll('\\n',eol));\n  for(const changed of [source+'# foreign'+eol,source.replace('verify-pr','forged'),\n   source.replace('run: node scripts/ci-media-lfs.mjs','run: echo skipped'),\n   source.replace('verify-hotfix-pr','forged-hotfix'),\n   source.replace(\"&& startsWith(github.event.pull_request.head.ref, 'hotfix/')\",\n    \"&& startsWith(github.event.pull_request.head.ref, 'release/')\")]){\n   assert.notEqual(changed,source);\n   assert.equal(beforePreflightSource(path,changed,'release-bootstrap'),changed);\n  }\n }\n const bad=hotfix.replaceAll('\\n','\\r\\r\\n');assert.equal(beforePreflightSource(path,bad,'release-bootstrap'),bad);\n for(const source of [Buffer.from(hotfix),null,{},17])assert.equal(beforePreflightSource(path,source,'release-bootstrap'),source);\n assert.equal(beforePreflightSource('__proto__',live,'release-bootstrap'),live);"
    }
   ]
  },
 "tests/lua/support/official_background_native_fixture.lua": {
  "path": "tests/lua/support/official_background_native_fixture.lua",
  "beforeSha256": "b7e4e67a55eeaa593cd5d511b9001f31ae9dd40fbb672c241324af599670186b",
  "beforeBlob": "411240107ced3aaa65b56254fa8fe384b1d8331a",
  "afterSha256": "362938fe41a9b602bc54c0513f3cc195a5181989c856936c7b8a29764b8efe1a",
  "afterBlob": "3237e779e0d4db36353fd5d212f78163fa9532e1",
  "hunks": [
   {
    "at": 60,
    "before": "  assert(F.start(self.ui));assert(self.attempts==0,'ordinary play eagerly created artwork')\n  for _=1,80 do\n   if not self.ui.starting and not self.ui.prologue:covering()and not self.ui.pageReveal:covered()then break end\n   OnUpdate(0.05)",
    "after": "  local function pageReady()\n   return not self.ui.starting and not (self.ui.prologue and self.ui.prologue:covering()) and not self.ui.pageReveal:covered()"
   },
   {
    "at": 63,
    "before": "  assert(self.ui.run and not self.ui.starting and not self.ui.prologue:covering()and not self.ui.pageReveal:covered(),'native artwork opening did not finish')",
    "after": "  local function finishPage()\n   for _=1,240 do\n    if pageReady()then return end\n    assert(self.ui.pageReveal.state~='failed',self.ui.pageReveal.error)\n    OnUpdate(0.05)\n   end\n   error('native artwork opening did not finish')\n  end\n  finishPage();assert(self.ui:start())\n  finishPage();assert(self.ui:selectCharacter('traveler'))\n  finishPage();assert(self.ui:selectElement('ironclad'))\n  finishPage();assert(self.ui:confirmCharacter())\n  assert(self.attempts==0,'ordinary play eagerly created artwork')\n  finishPage()\n  assert(self.ui.run and pageReady(),'native artwork opening did not finish')"
   },
   {
    "at": 80,
    "before": "  assert(self.root:GetChild('menuPanel'):GetChild('result'):GetChild('viewEasterEgg'):GetChild('hit').click())",
    "after": "  finishPage()\n  assert(self.root:GetChild('menuPanel'):GetChild('result'):GetChild('viewEasterEgg'):GetChild('hit').click())"
   }
  ]
 },
 "tests/lua/library_event_rng.lua": {
  "path": "tests/lua/library_event_rng.lua",
  "beforeSha256": "ad4cb9658539a64f00897a083a3a98ad0a55c821f256f2107f43a94878de9a9e",
  "beforeBlob": "a549b0c6c83888814a58f71aba4a6de56e96b678",
  "afterSha256": "b358d9b455aa4fd96603b7e2ca8f3457cee72e64783767c28eac6466cc6dd214",
  "afterBlob": "d5f8fa89f83d72be19d3239a821b0f01055011d0",
  "hunks": [
   {
    "at": 5,
    "before": "H.test('all four complete source-ordered reward rarity buckets and actual canonical capabilities',function()",
    "after": "local function checkSourceIdentity(actual,expected,localId)\n -- The frozen Library oracle keeps the registered name; #949 renamed that same slot.\n if expected=='Calculated Gamble' then\n  eq(actual,'Calculated Exchange')\n  if localId then eq(localId,'calculated_exchange')end\n else eq(actual,expected)end\nend\nH.test('all four complete source-ordered reward rarity buckets and actual canonical capabilities',function()"
   },
   {
    "at": 20,
    "before": "    local d=assert(definition(r,id));eq(d.sourceId,wanted[rarity][i]);eq(d.rarity,rarity)",
    "after": "    local expected=wanted[rarity][i]\n    if expected=='Calculated Gamble' then\n     eq(character,'silent');eq(rarity,'uncommon');eq(i,13)\n    end\n    local d=assert(definition(r,id));checkSourceIdentity(d.sourceId,expected,id);eq(d.rarity,rarity)"
   },
   {
    "at": 52,
    "before": "   if attempt.accepted then previewIndex=previewIndex+1;eq(preview[previewIndex],attempt.sourceId)end",
    "after": "   if attempt.accepted then previewIndex=previewIndex+1;checkSourceIdentity(preview[previewIndex],attempt.sourceId)end"
   },
   {
    "at": 55,
    "before": "   eq(card.sourceCardId,case.offers[i]);eq(card.uid,nil);eq(card.upgraded,false)",
    "after": "   checkSourceIdentity(card.sourceCardId,case.offers[i],assert(card.cardId));eq(card.uid,nil);eq(card.upgraded,false)"
   }
  ]
 },
 "tests/lua/class_relic_pool_default.lua": {
  "path": "tests/lua/class_relic_pool_default.lua",
  "beforeSha256": "ee386b22060e8b2a28a97e44a0e6ce75ee361f6e04d1db650209fb451b94fb83",
  "beforeBlob": "0b3acb90416eea8e35f3a7a6ca7f515ff61687f6",
  "afterSha256": "e48a9032d0949a50fea24ceeb4f24885b5daf29fcadce2cef99a54c4d6db83bb",
  "afterBlob": "ae7571f5ef2a4c83145ba661d8802fbc68aeda34",
  "hunks": [
   {
    "at": 1,
    "before": "local vectors=dofile('tests/fixtures/sts1-class-relic-pool-vectors.lua').ironclad.cases\nlocal function same(a,b)\n assert(type(a)==type(b));if type(a)~='table'then assert(a==b,tostring(a)..' ~= '..tostring(b));return end\n for k,v in pairs(a)do same(v,b[k])end;for k in pairs(b)do assert(a[k]~=nil)end\nend\nfor _,case in ipairs(vectors)do\n local r=Run.new(D,case.seed);same(r.relicPool.queues,case.queues);assert(r.relicPool.rng.counter==5)\nend",
    "after": "local vectors=dofile('tests/fixtures/sts1-class-relic-pool-vectors.lua').ironclad.cases\nlocal current=dofile('tests/lua/support/current_class_relic_pool_vectors.lua')\nfor _,case in ipairs(vectors)do\n local r=Run.new(D,case.seed);current.assertVector(r,case)\nend"
   },
   {
    "at": 7,
    "before": " local r=Run.new(D,'0',{experimental=true,character=role})\n same(r.relicPool.queues,vectors[1].queues);assert(r.relicPool.rng.counter==5)\n assert(r.data.relicSource.character==nil,'original V4 has no newly inferred STS class')",
    "after": " local r=Run.new(D,'0',{experimental=true,character=role})\n current.assertVector(r,vectors[1])\n assert(r.data.relicSource.character==nil,'original V4 has no newly inferred STS class')"
   }
  ]
 },
 "tests/lua/support/class_relic_pool_cases.lua": {
  "path": "tests/lua/support/class_relic_pool_cases.lua",
  "beforeSha256": "2c39474106aef142061f30e0e81afa8cfe0a39cf779122e17c984f1f25e3152c",
  "beforeBlob": "cf22328ca6d8c4aa9ff8182c5cd10c9e732ac731",
  "afterSha256": "9c316cc686ec73fed5c0e7e1f23354c27219fbf0120031aad2286c85eb1ae6bd",
  "afterBlob": "46d8345b01be4838398bbec5dc92ebf85242f02c",
  "hunks": [
   {
    "at": 3,
    "before": "local Shop,Rewards,T=require('abyss_shop'),require('abyss_relic_rewards'),require('abyss_treasure')\nlocal vectors=dofile('tests/fixtures/sts1-class-relic-pool-vectors.lua')",
    "after": "local Shop,Rewards,T=require('abyss_shop'),require('abyss_relic_rewards'),require('abyss_treasure')\nlocal current=dofile('tests/lua/support/current_class_relic_pool_vectors.lua')\nlocal vectors=dofile('tests/fixtures/sts1-class-relic-pool-vectors.lua')"
   },
   {
    "at": 17,
    "before": "  local r=Run.new(D,case.seed,{experimental=true,character=character})\n  same(r.relicPool.queues,case.queues);assert(r.relicPool.rng.counter==case.relicRngCounterAfter)\n  assert(r.data.relicSource.character==character and r.relicPool.catalog.character==character)",
    "after": "  local r=Run.new(D,case.seed,{experimental=true,character=character})\n  current.assertVector(r,case)\n  assert(r.data.relicSource.character==character and r.relicPool.catalog.character==character)"
   },
   {
    "at": 21,
    "before": "  assert(seen[marker[character]],'class relic missing')\n  same(P.restore(P.snapshot(r.relicPool),r.data.relicSource).queues,case.queues)\n  count=count+1",
    "after": "  assert(seen[marker[character]],'class relic missing')\n  count=count+1"
   }
  ]
 },
 "tests/helpers/run-hud-ci-source.mjs": {
  "path": "tests/helpers/run-hud-ci-source.mjs",
  "beforeSha256": "b3d6e5263fcdb25a102cfacdea2cc76a382f83056f34099968e68476ec3b59aa",
  "beforeBlob": "b4c317eaabfd516ae8b09ff3f371fb3ec2d6345f",
  "afterSha256": "923fd289fa8bc6bd054ab8abccb42fb3dc7891f95743452eee4cb08d8c5a0b92",
  "afterBlob": "ddb00feff1d37245864946e2f14488ba414073fc",
  "hunks": [
   {
    "at": 9,
    "before": "import {preMenuRedCiSource} from './menu-red-ci-source.mjs';\nconst hash=s=>createHash('sha256').update(s).digest('hex');",
    "after": "import {preMenuRedCiSource} from './menu-red-ci-source.mjs';\nimport {beforeHotfixV212RelicFixtureSource} from './hotfix-v212-class-relic-source.mjs';\nconst hash=s=>createHash('sha256').update(s).digest('hex');"
   },
   {
    "at": 46,
    "before": " const raw=read(path,encoding),text=typeof raw==='string'?raw:raw.toString('utf8');\n const prior=preRunHudCiSource(path,text);\n return typeof raw==='string'?prior:prior===text?raw:Buffer.from(prior);",
    "after": " const raw=read(path,encoding),text=typeof raw==='string'?raw:raw.toString('utf8');\n const prior=preRunHudCiSource(path,beforeHotfixV212RelicFixtureSource(path,text));\n return typeof raw==='string'?prior:prior===text?raw:Buffer.from(prior);"
   }
  ]
 },
 "tests/helpers/fork-preflight-source.mjs": {
  "path": "tests/helpers/fork-preflight-source.mjs",
  "beforeSha256": "86cdee86bcba4970f3a7014cdd65be989859d12d395cd2d75d1b2e3daf91f0b0",
  "beforeBlob": "65739893377cb639c1b2653a2e0d06fbf5ac0844",
  "afterSha256": "c8cb80d8148ab16a22c089fa08207168db032f66905bde272a56cfa781f13904",
  "afterBlob": "1a2cdcdbfe1ad26ae0023d0e00003e5b4fb7f6d7",
  "hunks": [
   {
    "at": 0,
    "before": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixCardOriginFixtureSource,beforeHotfixCardOriginPreflightSource} from './hotfix-v212-card-origin-source.mjs';",
    "after": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixV212RelicFixtureSource} from './hotfix-v212-class-relic-source.mjs';\nimport {beforeHotfixCardOriginFixtureSource,beforeHotfixCardOriginPreflightSource} from './hotfix-v212-card-origin-source.mjs';"
   },
   {
    "at": 317,
    "before": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,beforeHotfixBootstrapPreflightSource(path,beforeHotfixCardOriginPreflightSource(path,source))))))));",
    "after": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeHotfixV212RelicFixtureSource(path,source);\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,beforeHotfixContentPreflightSource(path,beforeHotfixBootstrapPreflightSource(path,beforeHotfixCardOriginPreflightSource(path,source))))))));"
   },
   {
    "at": 555,
    "before": " if(Object.hasOwn(Object.prototype,path))return source;\n if(view==='release-bootstrap')source=beforeHotfixCardOriginFixtureSource(path,beforeHotfixBootstrapWorkflowSource(path,source));",
    "after": " if(Object.hasOwn(Object.prototype,path))return source;\n source=beforeHotfixV212RelicFixtureSource(path,source);\n if(view==='release-bootstrap')source=beforeHotfixCardOriginFixtureSource(path,beforeHotfixBootstrapWorkflowSource(path,source));"
   }
  ]
 }
};
export function beforeHotfixV212RelicFixtureSource(path,source){
 if(!Object.hasOwn(rows,path)||typeof source!=='string')return source;
 const row=rows[path],lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||(source!==lf&&source!==lf.replaceAll('\n','\r\n'))
   ||hash(lf)!==row.afterSha256||blob(lf)!==row.afterBlob)return source;
 const prior=restoreExactFixtureHunks(row,path,lf);
 assert.equal(hash(prior),row.beforeSha256,'exact original Hotfix fixture: '+path);
 assert.equal(blob(prior),row.beforeBlob,'exact original Hotfix fixture Git blob: '+path);
 return source===lf?prior:prior.replaceAll('\n','\r\n');
}

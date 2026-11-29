import assert from 'node:assert/strict';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {exactSourceMatches} from './source-fingerprint.mjs';

// Both hand interaction changes share one live card-face cache. Historical
// callers authenticate the complete successors before entering hand-focus replay.
const rows=[
 {
  "path": "src/lua/abyss_battle_actions.lua",
  "beforeSha256": "e83f1add0234b2978a8e606ef93f6d3480152132eff118c0f4220aa27d26f43b",
  "beforeBlob": "9fed51d995234d12862c504a81db77fa93570ee8",
  "afterSha256": "82bb4d3eaafea8008733cf2e2466e084d601c4acf913acf642928bf348ad041d",
  "afterBlob": "4c5f738c8a3adca5c3e46278d676fce9ec5f65c6",
  "hunks": [
   {
    "at": 309,
    "before": "    local function selectCombatCard(index, run)",
    "after": "    local function refreshSelection()\n        reconcileSelection()\n        local run=dependencies.prepareRenderInputs(owner)\n        if not dependencies.handHoverReady() then owner.hover,owner.handHover=nil,nil end\n        local battle=run.combat\n        if not host.cardView.refreshSelection(battle) then return owner:render() end\n        local frame={battle=battle,run=run,fighting=true,active=true}\n        local revision=owner.rewardRender\n        if not dependencies.renderSelectionTargets(frame) then return owner:render() end\n        if owner.rewardRender==revision then dependencies.renderPlayArea(frame) end\n    end\n    local function selectCombatCard(index, run)"
   },
   {
    "at": 325,
    "before": "        if owner.selected == instance.uid then owner.selected = nil dependencies.notice(\"\") refresh() return end",
    "after": "        if owner.selected == instance.uid then owner.selected = nil dependencies.notice(\"\") refreshSelection() return end"
   },
   {
    "at": 330,
    "before": "        refresh()",
    "after": "        refreshSelection()"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_card_gestures.lua",
  "beforeSha256": "350ab6ee0580d8bfbd9eeb3ce84a6088cdd99f005ee554981015509702a0b138",
  "beforeBlob": "1f39b5c2cc261be926313114891c556d4fa1fe8f",
  "afterSha256": "5b101471db562f0e678491d2ad2b8b5ab7f8a78df1fe4e9760cb03a21494f2f5",
  "afterBlob": "6c2596aa6160440f82cdb569aee1d6280ab7ae22",
  "hunks": [
   {
    "at": 324,
    "before": "            if ended or Pointer.dragged(event,L.cardDrag.threshold) or not owner:openOverflowCard(info) then",
    "after": "            if owner.info then return true end\n            if ended or Pointer.dragged(event,L.cardDrag.threshold) or not owner:openOverflowCard(info) then"
   },
   {
    "at": 326,
    "before": "                if info.kind=='card' then owner:renderDetailsOnly(false,handFocus) else owner:render(true) end",
    "after": "                if info.kind=='card' then owner:renderCardReadClose(info,handFocus) else owner:render(true) end"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_card_view.lua",
  "beforeSha256": "30c34f608b4444ba295d2b6b21b1464229d32f0ef733065200fdc8f07a8528f7",
  "beforeBlob": "f91fbb0c02e0333f10de3bd635917ee3a5f0d19f",
  "afterSha256": "58395910ba397fa14cb072ff55cc7c74d02ec8c146f1a0481c1b0ca2740505a7",
  "afterBlob": "6803e99680932528fb341939e6da4188df090413",
  "hunks": [
   {
    "at": 171,
    "before": "local function localBattle(view)",
    "after": "local function copyFields(value)\n    local fields={}\n    for key,field in pairs(value) do fields[key]=field end\n    return fields\nend\nlocal function sameFields(value,fields)\n    for key,field in pairs(value) do if fields[key]~=field then return false end end\n    for key in pairs(fields) do if value[key]==nil then return false end end\n    return true\nend\nlocal function selectionFaceFor(view,context,source,aimUid)\n    if not context.active or not context.fighting or aimUid or view.potionAim then return end\n    local battle=context.battle\n    local slots={}\n    for i,card in ipairs(battle.hand) do\n        local display=context.presentation[card.cardId]\n        slots[i]={fields=copyFields(card),display=display,nativeArt=display.nativeArt,base=battle.catalog.cards[card.cardId]}\n    end\n    return {data=context.data,presentation=context.presentation,source=source,target=view.target,slots=slots,\n        energy=battle.energy,statuses=copyFields(battle.player.statuses)}\nend\nlocal function sameSelectionCards(face,battle)\n    if face.energy~=battle.energy or not sameFields(battle.player.statuses,face.statuses) then return false end\n    for i,card in ipairs(battle.hand) do\n        local slot=face.slots[i]\n        if not slot or slot.display~=face.presentation[card.cardId] or slot.base~=battle.catalog.cards[card.cardId]\n            or slot.nativeArt~=slot.display.nativeArt or not sameFields(card,slot.fields) then return false end\n    end\n    return true\nend\nlocal function localBattle(view)"
   },
   {
    "at": 303,
    "before": "    -- Ten physical hand slots own their native animation handles until explicit",
    "after": "    local selectionFace\n    -- Ten physical hand slots own their native animation handles until explicit"
   },
   {
    "at": 451,
    "before": "        if not handSuspended then handSuspended=releaseCoveredHand(child) end",
    "after": "        selectionFace=nil\n        if not handSuspended then handSuspended=releaseCoveredHand(child) end"
   },
   {
    "at": 458,
    "before": "        local context = { data = data, presentation = presentation, battle = battle, fighting = fighting,run=view.run,",
    "after": "        selectionFace=nil\n        local context = { data = data, presentation = presentation, battle = battle, fighting = fighting,run=view.run,"
   },
   {
    "at": 480,
    "before": "        if selectedBox then selectedBox:SetAsLastSibling() end",
    "after": "        selectionFace=selectionFaceFor(view,context,controls.platform.imageSource,aimUid)\n        if selectedBox then selectedBox:SetAsLastSibling() end"
   },
   {
    "at": 523,
    "before": "    end",
    "after": "    end\n    local function selectionCurrent(battle)\n        local face=selectionFace\n        if not face or face.data~=view.data or face.presentation~=view.presentation\n            or face.source~=controls.platform.imageSource or face.target~=view.target then return false end\n        if handSuspended or view.cardAim or view.info or view.carry or view.gesture or child('dragLayer').visible\n            or not matchingHand(view,battle,geometryPorts()) then return false end\n        return eventTail==battle.events[#battle.events] and sameSelectionCards(face,battle)\n    end\n    local function refreshSelection(battle)\n        return selectionCurrent(battle) and refreshHandFocus(battle)\n    end\n    local function cardReadCurrent(battle)\n        return localBattle(view)==battle and selectionCurrent(battle)\n    end"
   },
   {
    "at": 723,
    "before": "        for _,box in pairs(glowBoxes)do CardGlow.clear(box)end",
    "after": "        selectionFace=nil\n        for _,box in pairs(glowBoxes)do CardGlow.clear(box)end"
   },
   {
    "at": 728,
    "before": "        refreshAim=refreshAim, refreshRetiredDrag=refreshRetiredDrag, update = update, destroy=destroy }",
    "after": "        refreshSelection=refreshSelection, cardReadCurrent=cardReadCurrent,\n        refreshAim=refreshAim, refreshRetiredDrag=refreshRetiredDrag, update=update, destroy=destroy }"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_detail_bindings.lua",
  "beforeSha256": "fc3e819c62455d966db30172055d2c3b4aa721daed943418519252fd38ad1852",
  "beforeBlob": "951d6e972052ed08a0638140b156ee2ffaea5166",
  "afterSha256": "206f290959b9f04329209a190820ff9fbe89f60047e530cf3b73d6440e530217",
  "afterBlob": "e7e3fbb70cd5876087a6884120cc6d5b1d404e96",
  "hunks": [
   {
    "at": 150,
    "before": "                if info.kind=='card' then owner:renderDetailsOnly(false,handFocus) else owner:render(true) end",
    "after": "                if info.kind=='card' then owner:renderCardReadClose(info,handFocus) else owner:render(true) end"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_render.lua",
  "beforeSha256": "5581e01296f4f4039aa7189c18d79c4155cb2967c64521210697231a9b8cd9f9",
  "beforeBlob": "e822fe2c8239a4d4cde92addea46582beb87c6fe",
  "afterSha256": "b1c69b97ecb3c7954b917b72930ecd4e18a33fd6a16ff7213bb4cafe87e113b9",
  "afterBlob": "70224e44d490b1c4b960ab5582ca2426f719659f",
  "hunks": [
   {
    "at": 6,
    "before": "    function owner:renderDetailsOnly(full, updateHandFocus)",
    "after": "    function owner:renderDetailsOnly(full, updateHandFocus, presentationOnly)"
   },
   {
    "at": 9,
    "before": "            or self.viewRun~=run or self.viewBattle~=(run and run.combat) then return self:render() end\n        if updateHandFocus and not host.cardView.refreshHover() then return self:render() end\n        run=dependencies.prepareRenderInputs(self)",
    "after": "            or self.viewRun~=run or self.viewBattle~=(run and run.combat) then return self:render(presentationOnly) end\n        if updateHandFocus and not host.cardView.refreshHover() then return self:render(presentationOnly) end\n        run=dependencies.prepareRenderInputs(self,presentationOnly)"
   },
   {
    "at": 14,
    "before": "    end",
    "after": "    end\n    function owner:renderCardReadClose(info, updateHandFocus)\n        -- A native close can synchronously install a newer reader.\n        if self.info then return end\n        local current=self:cardHelpReady(info) and host.cardView.cardReadCurrent(info.battle)\n        return self:renderDetailsOnly(not current,updateHandFocus,true)\n    end"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_render_actors.lua",
  "beforeSha256": "8b69134bc3ef3a80e61846e5c49891a4eb0fcf61feb4ba5f05a5aeec4a0bc493",
  "beforeBlob": "79a7471749fb8962c9c24713d3a47533754f2040",
  "afterSha256": "ec132fafa212b9a57cbaaa7ce340aec31d2a50d6b91a08b5733718ae6d8fb7a2",
  "afterBlob": "3f3674458bc5d740a339a2b5314d0dc3e21cb93d",
  "hunks": [
   {
    "at": 128,
    "before": "function M.install(owner, ownership, host, dependencies)",
    "after": "local function paintTargetTone(host,tint,box,enemy,x,y,portrait,dim)\n    local base=C.text\n    local tone={r=base.r,g=base.g,b=base.b,a=dim and 102 or 255}\n    tint(box:GetChild('portrait'),tone)\n    paintEnemyArt(host,box,enemy,x,y,portrait,tone,dim)\nend\n-- A tap changes the existing actor's target markers and tint only.\nlocal function selectionTargets(owner,host,dependencies,pendingCardTarget,enemyHighlighted)\n    return function(frame)\n        local pending=pendingCardTarget(frame)\n        local rows=EnemyView.slots(frame.battle,owner.feedback)\n        local shown=owner.feedback.enemyRows\n        if not shown or #rows~=#shown then return false end\n        for slot,entry in ipairs(rows) do\n            local box=host.monsterSurfaces:find(entry.id)\n            if entry.actor~=shown[slot].actor or not box or box.alive==false then return false end\n            local selected=enemyHighlighted(frame,entry.actor,entry.index,pending)==true\n            local dim=pending and not selected\n            local x,_,portrait,_,y=dependencies.enemySlot(#rows,slot,entry.actor)\n            host.paintTargets(box,selected)\n            paintTargetTone(host,dependencies.tint,box,entry.actor,x,y,portrait,dim)\n        end\n        return true\n    end\nend\nfunction M.install(owner, ownership, host, dependencies)"
   },
   {
    "at": 298,
    "before": "        local portraitTone = C.text\n        local tone={r=portraitTone.r,g=portraitTone.g,b=portraitTone.b,a=dim and 102 or 255}\n        dependencies.tint(box:GetChild('portrait'),tone)\n        paintEnemyArt(host,box,enemy,x,y,portrait,tone,dim)",
    "after": "        paintTargetTone(host,dependencies.tint,box,enemy,x,y,portrait,dim)"
   },
   {
    "at": 485,
    "before": "        renderDamagePreview=renderDamagePreview, enemyPortraitIcon=enemyPortraitIcon, renderEnemySlot=renderEnemySlot, renderEnemies=renderEnemies, renderDetails=renderDetails,",
    "after": "        renderSelectionTargets=selectionTargets(owner,host,dependencies,pendingCardTarget,enemyHighlighted), renderDamagePreview=renderDamagePreview, enemyPortraitIcon=enemyPortraitIcon, renderEnemySlot=renderEnemySlot, renderEnemies=renderEnemies, renderDetails=renderDetails,"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_ui.lua",
  "beforeSha256": "c90b9eaf3f545d8dde0bcb368d0bafcf23bb1089e8c3c0d4514887bcc3760972",
  "beforeBlob": "af9647d3a2d74730b7a4526a98d1468a66f94b0a",
  "afterSha256": "da9d82d0a2c0f18c0bc2f441ff715ee8e9962fdd27d726627c3118dcc94a0112",
  "afterBlob": "7e75eefc6820bfad8b06205cb370ce14b0da4eaf",
  "hunks": [
   {
    "at": 101,
    "before": "        \"aimReady\", \"cancelPotionAim\", \"notice\", \"rewardScreen\", \"cancelActionInputs\", \"updateEnemyNames\", \"updateEnemyIntents\"",
    "after": "        \"prepareRenderInputs\", \"handHoverReady\", \"renderSelectionTargets\", \"renderPlayArea\",\n        \"aimReady\", \"cancelPotionAim\", \"notice\", \"rewardScreen\", \"cancelActionInputs\", \"updateEnemyNames\", \"updateEnemyIntents\""
   },
   {
    "at": 195,
    "before": "    host.unit,poseGroundShadow,host.retireGroundShadow = UnitView.new(services.picture, services.tint, services.ink, statusKind)",
    "after": "    host.paintTargets = UnitView.paintTargets\n    host.unit,poseGroundShadow,host.retireGroundShadow = UnitView.new(services.picture, services.tint, services.ink, statusKind)"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_unit_view.lua",
  "beforeSha256": "053715d77e8b13e4526de6f013c77651bd7f442011b4a0a1f14eac78c1a8d687",
  "beforeBlob": "0f7217888372a0d70bcb0b0ff06a3fb1742ec0e3",
  "afterSha256": "4ee62d4687111400685363dcf3e999e7256ca536dbc4bd185cf369ce5c1cc437",
  "afterBlob": "31121719efbbd4529e24ee8f229b749d3bbe42d5",
  "hunks": [
   {
    "at": 139,
    "before": "function M.new(picture, tint, ink, statusKind)",
    "after": "function M.paintTargets(box,selected,portrait,source)\n    for _, x in ipairs({-1,1}) do for _, y in ipairs({-1,1}) do\n        for _, axis in ipairs({'H','V'}) do\n            local corner=box:GetChild('target'..axis..x..'_'..y)\n            if corner.visible~=(selected==true) then corner:SetVisible(selected==true) end\n            if portrait then corner:SetAnchoredPosition(targetCornerPosition(corner,axis,x,y,portrait,source)) end\n        end\n    end end\nend\nfunction M.new(picture, tint, ink, statusKind)"
   },
   {
    "at": 162,
    "before": "        for _, x in ipairs({-1,1}) do for _, y in ipairs({-1,1}) do\n            for _, axis in ipairs({'H','V'}) do\n                local corner=box:GetChild('target'..axis..x..'_'..y)\n                corner:SetVisible(selected == true)\n                corner:SetAnchoredPosition(targetCornerPosition(corner,axis,x,y,portrait,source))\n            end\n        end end",
    "after": "        M.paintTargets(box,selected,portrait,source)"
   }
  ]
 },
 {
  "path": "tests/lua/card_body_focus.lua",
  "beforeSha256": "bb5683abf45cb5427fbbd9e40841d54d966f722b2879f84b0dedfebb6a8f9937",
  "beforeBlob": "5889006b9cc8e4217a098c60dbb21eb431f0f029",
  "afterSha256": "9a19a9a4b98ab2606ec23a6d33cc104eb61464d101bd95d8fa07c63b671fd3ad",
  "afterBlob": "65b24d2d2f71d67ffbfd320e456e271c5e095fef",
  "hunks": [
   {
    "at": 78,
    "before": "print('CARD_BODY_FOCUS_PASS')",
    "after": "-- Real mobile pointer end callbacks should not repaint a settled battle.\nlocal function verifyReadClose(kind)\n    local counters={full=0,enemies=0,cards=0}\n    local function spy(object,key,counter)\n        local original=assert(object[key])\n        object[key]=function(...)\n            counters[counter]=counters[counter]+1\n            return original(...)\n        end\n    end\n    local Render=require('abyss_battle_render')\n    local install=Render.install\n    local ports,renderHost\n    Render.install=function(owner,ownership,facade,deps)\n        local api=install(owner,ownership,facade,deps)\n        ports,renderHost=deps,facade\n        return api\n    end\n    local host,ui,panel,dispatch=H.setup({'defend','strike'},nil,{touchScreen=function()return true end})\n    Render.install=install\n    spy(ui,'render','full')\n    spy(ports,'renderEnemies','enemies')\n    spy(assert(renderHost.cardView),'renderCards','cards')\n    ui:render()\n    for key,count in pairs(counters)do assert(count==1,'invalid positive render probe: '..key) end\n    local card=panel:GetChild('card1')\n    assert(not D.bodyOverflows(card:GetChild('label')),'close fixture must use ordinary short text')\n    local battle=host.run.combat\n    local uid=battle.hand[1].uid\n    local energy,hand,discard=battle.energy,#battle.hand,#battle.discard\n    local function resetCounts()for key in pairs(counters)do counters[key]=0 end end\n    local function noPaint(phase)\n        for key,count in pairs(counters)do\n            assert(count==0,('%s %s repainted %s %d times'):format(kind,phase,key,count))\n        end\n    end\n    resetCounts()\n    dispatch('card1','down',81);host:update(.36)\n    local info=assert(ui.info,'hold did not open card details')\n    assert(info.uid==uid and info.press and info.press.touch==81)\n    noPaint('opening')\n    dispatch('card1',(kind=='draggingUp' or kind=='mutatedUp') and 'up' or kind,82)\n    assert(ui.info==info,'a different pointer dismissed card details')\n    noPaint('foreign pointer')\n    if kind=='draggingUp' then\n        local up=card:GetChild('hit').listeners.up\n        up({touchId=81,dragging=true})\n    else\n        if kind=='mutatedUp' then battle.hand[1].costForTurn=0 end\n        dispatch('card1',kind=='mutatedUp' and 'up' or kind,81)\n    end\n    assert(not ui.info and not host.deckUI.visible,'ending short read left a reader visible')\n    if kind=='mutatedUp' then\n        assert(counters.full>=1 and counters.enemies>=1 and counters.cards>=1,'changed card face did not take full fallback')\n    else noPaint('release') end\n    resetCounts()\n    dispatch('card1','click',81)\n    assert(not ui.selected and not ui.gesture and not ui.carry and battle.energy==energy\n        and #battle.hand==hand and #battle.discard==discard,'ending read replayed the consumed click')\n    noPaint('trailing click')\n    host:disable()\nend\nif require('abyss_theme').presentationProfile=='official-assets-first' then\n    for _,kind in ipairs({'up','exit','endDrag','draggingUp','mutatedUp'})do verifyReadClose(kind) end\nend\n\nprint('CARD_BODY_FOCUS_PASS')"
   }
  ]
 },
 {
  "path": "tests/r2-hand-help.test.mjs",
  "beforeSha256": "292502abf616e4de0f5da758803702b9dffb66564d3ae0147e4df2cc1ce19c04",
  "beforeBlob": "44795e831ca49bc01bc9cf5097ead5c945768139",
  "afterSha256": "3daef3cd1e81324b46b7ac6f2ee428f77c257ca40022b1df04f59d616f3e275e",
  "afterBlob": "b4bfb6f651f511421cad3895f84f7380d999923b",
  "hunks": [
   {
    "at": 3,
    "before": "test('held cards read on their own face with only genuine keywords and owned release',()=>{",
    "after": "test('selecting a card updates focus without repainting the hand',()=>{\n const r=runLua('tests/lua/support/hotfix_aud02_hand_selection.lua');\n assert.equal(r.status,0,r.stdout+r.stderr);\n assert.match(r.stdout,/HOTFIX_AUD02_PASS/);\n});\ntest('held cards read on their own face with only genuine keywords and owned release',()=>{"
   }
  ]
 }
];
const bindings=new Map(rows.map(row=>[row.path,row]));
export const hotfixCardReadingOwns=path=>bindings.has(path);

function cardReadingBinding(path,source){
 const proof=bindings.get(path);
 if(!proof||typeof source!=='string')return;
 const lf=source.replaceAll('\r\n','\n');
 const identity={sha256:proof.afterSha256,gitBlob:proof.afterBlob};
 if((source===lf||source===lf.replaceAll('\n','\r\n'))&&exactSourceMatches(lf,identity))return {proof,lf,identity};
}

export const hotfixCardReadingIdentity=(path,source)=>cardReadingBinding(path,source)?.identity;

export function assertHotfixCardReadingCurrent(path,raw){
 if(hotfixCardReadingOwns(path))
  assert.notEqual(beforeHotfixCardReadingSource(path,raw),raw,'fresh current production owner: '+path);
 return raw;
}

export function beforeHotfixCardReadingSource(path,raw){
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 const binding=cardReadingBinding(path,source);
 if(!binding||buffered&&!Buffer.from(source).equals(raw))return raw;
 const {proof,lf}=binding;
 const prior=restoreExactFixtureHunks(proof,path,lf);
 assert(exactSourceMatches(prior,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}),'exact prior card reading source: '+path);
 const output=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(output):output;
}

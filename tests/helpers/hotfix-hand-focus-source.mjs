// Restore the reviewed Release owners only for historical replays.
import assert from 'node:assert/strict';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const rows = [
 {
  "path": "src/lua/abyss_battle_actions.lua",
  "beforeSha256": "d4e5370353ace82bdac1a5127b0678c180f04738255b4b2ee70b6662e5fcaa1e",
  "beforeBlob": "d0abf2beedee6b192c45d007d6ec9e135fb3d488",
  "afterSha256": "e83f1add0234b2978a8e606ef93f6d3480152132eff118c0f4220aa27d26f43b",
  "afterBlob": "9fed51d995234d12862c504a81db77fa93570ee8",
  "hunks": [
   {
    "at": 199,
    "before": "    local function helpPointerChanged(help)\n        if owner.gesture and owner.gesture.moving then return true end\n        local card=help.card\n        return card and (card.input.held~=card or card.browsed or not dependencies.cardReady(card))",
    "after": "    local function helpPointerChanged(help)\n        if owner.gesture and owner.gesture.moving then return true end\n        if help.spec.kind==\"card\" and not help.held then return help.handHover~=owner.handHover end\n        local card=help.card\n        return card and (card.input.held~=card or card.browsed or not dependencies.cardReady(card))"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_card_bindings.lua",
  "beforeSha256": "d059e10cf871e51b0fe14738407f8ebaa128bef85b6f7bb117c005fa7ea772c0",
  "beforeBlob": "5d56b81147180e3559ed345714fda580bbbdc0f3",
  "afterSha256": "7f95fc692c40f15c21296f787feed5b8000d1cbe4c5c3ad01b52f0df7e375426",
  "afterBlob": "bf64405460776f7811119c600b1c3fa0cc82e701",
  "hunks": [
   {
    "at": 14,
    "before": "        if not uid then return end\n        local g = {uid=uid,slot=slot,run=run,battle=battle,turn=battle and battle.turn,\n            phase=run.phase,touch=event and event.touchId,input=input}\n        RewardOwner.capture(g, owner, run)\n        return g, instance, battle",
    "after": "        if not uid then return end\n        local g = {uid=uid,slot=slot,run=run,battle=battle,turn=battle and battle.turn,\n            phase=run.phase,touch=event and event.touchId,input=input,generation=owner.selectionEpoch}\n        RewardOwner.capture(g, owner, run)\n        return g, instance, battle"
   },
   {
    "at": 31,
    "before": "        g.intentSamples = {{t=g.elapsed,x=x,y=y}}\n        g.handCancelY = L.hand.y + Theme.motion.hoverLift\n        owner.hover, owner.handHover = nil, nil\n        owner.carry = nil\n        owner.gesture = g\n    end\n    local function bindCardControls()",
    "after": "        g.intentSamples = {{t=g.elapsed,x=x,y=y}}\n        g.handCancelY = L.hand.y + Theme.motion.hoverLift\n        local carry=owner.carry\n        owner.carry = nil\n        owner.gesture = g\n        owner:setHover(nil)\n        if carry and not host.cardView.refreshRetiredDrag(carry) then owner:render() end\n    end\n    local function bindCardControls()"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_card_gestures.lua",
  "beforeSha256": "aae1eba631e297d6cc753f1e8cd30d6623843cfe044f13c1b7d27cc1d25fa158",
  "beforeBlob": "2bec30e5609a77bb81e16d241805e337d77e4f4f",
  "afterSha256": "350ab6ee0580d8bfbd9eeb3ce84a6088cdd99f005ee554981015509702a0b138",
  "afterBlob": "1f39b5c2cc261be926313114891c556d4fa1fe8f",
  "hunks": [
   {
    "at": 91,
    "before": "        owner.hover, owner.handHover, owner.help = nil, nil, nil\n        owner.suppressClick = true\n        if g.moving then host.cardView.renderDrag() end\n        return true\n    end",
    "after": "        owner.hover, owner.handHover, owner.help = nil, nil, nil\n        owner.suppressClick = true\n        if g.moving and not host.cardView.refreshRetiredDrag(g) then owner:render() end\n        return true\n    end"
   },
   {
    "at": 162,
    "before": "    end\n    local function renderCardMotion(g)\n        owner.suppressClick,owner.selected = true,g.uid\n        local valid, target, aiming = dependencies.dragTarget(g)",
    "after": "    end\n    local function renderCardMotion(g)\n        if not g.drawn then\n            owner.selectionEpoch = (owner.selectionEpoch or 0) + 1\n            g.generation = owner.selectionEpoch\n        end\n        owner.suppressClick,owner.selected = true,g.uid\n        local valid, target, aiming = dependencies.dragTarget(g)"
   },
   {
    "at": 206,
    "before": "        if owner.hover == g.slot then return end\n        owner.hover = g.slot\n        owner.handHover = {run=g.run,battle=g.battle,turn=g.battle.turn,slot=g.slot,uid=g.uid}\n        if host.cardView.refreshHover() then return end\n        owner:render(true)\n    end",
    "after": "        if owner.hover == g.slot then return end\n        owner.hover = g.slot\n        owner.handHover = {run=g.run,battle=g.battle,turn=g.battle.turn,slot=g.slot,uid=g.uid,generation=g.generation}\n        if host.cardView.refreshHover()then return end\n        owner:render(true)\n    end"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_card_layout.lua",
  "beforeSha256": "20cf208e192edb0d6a89574017d4996b03a95629a5e3f37007c731a06e128ea6",
  "beforeBlob": "d0b698eaddc149801ca5f9eeb28548338cecadef",
  "afterSha256": "23b8e4b125f39a6e777394ffecf2e0a30479b51e2c5dc7a5e29b24c3a3cd55e0",
  "afterBlob": "e920356d14e49950a2014a83e8909e2921df1c45",
  "hunks": [
   {
    "at": 4,
    "before": "local M = {}\nlocal L = Theme.layout\n-- Explicit ports preserve the approved implementation without a shared constructor closure.\nfunction M.install(owner, _ownership, host, _dependencies)",
    "after": "local M = {}\nlocal L = Theme.layout\nlocal function sameHandHover(token, hand, run, generation)\n    return not hand or token and token.run==run and token.battle==run.combat\n        and token.turn==run.combat.turn and token.uid==hand.uid and token.generation==generation\nend\n-- Explicit ports preserve the approved implementation without a shared constructor closure.\nfunction M.install(owner, _ownership, host, _dependencies)"
   },
   {
    "at": 66,
    "before": "        local hand,reward = hoverCard(run,slot)\n        if slot and not (canHover() and (reward or hand)) then slot,hand = nil,nil end\n        if self.hover == slot then return end\n        self.hover = slot\n        self.handHover = hand and {run=run,battle=run.combat,turn=run.combat.turn,slot=slot,uid=hand.uid}\n        if full then return self:render() end\n        if not host.cardView.refreshHover() then return self:render(true) end",
    "after": "        local hand,reward = hoverCard(run,slot)\n        if slot and not (canHover() and (reward or hand)) then slot,hand = nil,nil end\n        if self.hover == slot and sameHandHover(self.handHover,hand,run,self.selectionEpoch) then return end\n        self.hover = slot\n        self.handHover = hand and {run=run,battle=run.combat,turn=run.combat.turn,slot=slot,uid=hand.uid,generation=self.selectionEpoch}\n        if full then return self:render() end\n        if not host.cardView.refreshHover() then return self:render(true) end"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_card_view.lua",
  "beforeSha256": "e65094455dca79b11c582052c9f7945a53da1ccfe2acf6fc9d6c2a5d32783920",
  "beforeBlob": "d9752d807dce27afd20501285c6589fa30f5cbe6",
  "afterSha256": "30c34f608b4444ba295d2b6b21b1464229d32f0ef733065200fdc8f07a8528f7",
  "afterBlob": "f91fbb0c02e0333f10de3bd635917ee3a5f0d19f",
  "hunks": [
   {
    "at": 165,
    "before": "end\n\nlocal function handMetadata(battle)\n    if battle then return battle.turn,#battle.hand end\nend\nlocal function localBattle(view)",
    "after": "end\n\nlocal function handMetadata(view,fighting)\n    local battle=fighting and view.run and view.run.combat\n    if battle then return battle,battle.turn,#battle.hand end\nend\nlocal function localBattle(view)"
   },
   {
    "at": 225,
    "before": "        or enabled and (C.rarity[definition.rarity] or C.line) or C.line)\nend\nlocal function refreshHandCard(view,controls,entry,battle,instance,slot,hot,selected)\n    if entry.hot~=hot then\n        entry.hot=hot\n        local point=controls.placeCard(entry.box,#battle.hand,slot-1,hot,true)\n        entry.target=handTarget(point)\n        entry.box:GetChild('glow'):SetVisible(hot)\n        local definition=Combat.cardDefinition(battle,instance)\n        if not CardSkin.paintFocus(entry.box,definition,hot,controls.tint) then\n            writeBorder(entry.box,definition,Combat.canPlay(battle,instance.uid,view.target),hot,controls.tint)\n        end\n    end\n    if Theme.presentationProfile=='official-assets-first' and entry.selected~=selected then\n        local rim=entry.box:GetChild('nativePlayableRim')\n        CardGlow.bind(entry.box,rim,rim.visible,controls.platform,selected,instance.uid)\n    end\n    entry.selected=selected\nend\nlocal function reorderHand(hand,poses,previous,top)\n    if previous==top then return end",
    "after": "        or enabled and (C.rarity[definition.rarity] or C.line) or C.line)\nend\nlocal function reorderHand(hand,poses,previous,top)\n    if previous==top then return end"
   },
   {
    "at": 270,
    "before": "    local handBattle,handPoses,previousPiles=nil,{},{}\n    local handSuspended=false\n    -- Ten physical hand slots own their native animation handles until explicit\n    -- release. Weak leaf caches alone cannot retire Tweens after userdata GC.",
    "after": "    local handBattle,handPoses,previousPiles=nil,{},{}\n    local handSuspended=false\n    local handPaint,handPlayable=0,false\n    -- Ten physical hand slots own their native animation handles until explicit\n    -- release. Weak leaf caches alone cannot retire Tweens after userdata GC."
   },
   {
    "at": 289,
    "before": "    local function handPose(box,instance,count,index,hot)\n        -- placeCard and drag write the same native geometry outside this cache.\n        handGeometry[box]=nil\n        local point=placeCard(box,count,index,hot)\n        local target=handTarget(point)\n        local entry=handPoses[instance.uid]",
    "after": "    local function handPose(box,instance,count,index,hot)\n        -- placeCard and drag write the same native geometry outside this cache.\n        local paint=handPaint\n        handGeometry[box]=nil\n        local point=placeCard(box,count,index,hot)\n        if handPaint~=paint then return end\n        local target=handTarget(point)\n        local entry=handPoses[instance.uid]"
   },
   {
    "at": 310,
    "before": "        entry.selected=instance.uid==view.selected\n        applyHandPose(entry,handGeometryOwner)\n        return {entry.current.x,entry.current.y}\n    end",
    "after": "        entry.selected=instance.uid==view.selected\n        applyHandPose(entry,handGeometryOwner)\n        if handPaint~=paint then return end\n        return {entry.current.x,entry.current.y}\n    end"
   },
   {
    "at": 344,
    "before": "    end\n\n    local function place(box, card, context, i)\n        local pose\n        if context.reward and not context.fighting then",
    "after": "    end\n\n    local function place(box, card, context, i, hovered)\n        local pose\n        if context.reward and not context.fighting then"
   },
   {
    "at": 350,
    "before": "        else\n            local count = context.fighting and #context.battle.hand or #context.rewards\n            local hot=card.selected==true or context.active and view.hover==i\n            pose=card.instance and handPose(box,card.instance,count,i-1,hot) or placeCard(box,count,i-1,hot)\n        end\n        if card.instance then view.cardPositions[card.instance.uid] = pose end\n    end\n",
    "after": "        else\n            local count = context.fighting and #context.battle.hand or #context.rewards\n            local hot=card.selected==true or hovered\n            if card.instance then pose=handPose(box,card.instance,count,i-1,hot)\n            else pose=placeCard(box,count,i-1,hot) end\n        end\n        if card.instance and pose then view.cardPositions[card.instance.uid] = pose end\n    end\n"
   },
   {
    "at": 389,
    "before": "    end\n\n    local function renderSlot(context, i, aimUid, aimTarget)\n        local box = child(\"card\" .. i)\n        if Theme.presentationProfile=='official-assets-first' then",
    "after": "    end\n\n    local function slotHovered(context,slot)\n        return view.hover == slot and (context.reward or context.active and controls.handHoverReady())\n    end\n\n    local function renderSlot(context, i, aimUid, aimTarget)\n        local paint=handPaint\n        local box = child(\"card\" .. i)\n        if Theme.presentationProfile=='official-assets-first' then"
   },
   {
    "at": 403,
    "before": "        local id = instance and instance.cardId or context.rewards[i]\n        box:SetVisible(id ~= nil and id ~= false)\n        if not id then CardGlow.clear(box);CardDisplay.clearNativeArt(box);return end\n        local card = slotCard(context, instance, id, i)\n        writeName(box, card)\n        writeDetails(box, card, context.battle, aimUid, aimTarget)\n        local hovered = view.hover == i and (context.reward or context.active)\n        writeFrame(box, card, hovered)\n        writeSkin(box,card,context,hovered)\n        place(box, card, context, i)\n        return card, (card.selected or hovered) and box or nil\n    end\n\n    local function suspendHand()\n        if not handSuspended then handSuspended=releaseCoveredHand(child) end\n    end\n    local function renderCards(data, presentation, battle, fighting, active, reward, picking)\n        handSuspended=false\n        local context = { data = data, presentation = presentation, battle = battle, fighting = fighting,run=view.run,\n            active = active, reward = reward, rewards = picking and Run.rewardOptions(view.run) or {} }\n        local aimUid, aimTarget = currentAim(view,dragTarget)\n        local current=fighting and view.run and view.run.combat\n        syncHandViewport(current)\n        handTurn,handCount=handMetadata(current)\n        recentDrawOrigins,eventTail=reshuffledOrigins(fighting and battle,eventTail)\n        for _,entry in pairs(handPoses) do entry.visible=false end",
    "after": "        local id = instance and instance.cardId or context.rewards[i]\n        box:SetVisible(id ~= nil and id ~= false)\n        if handPaint~=paint then return end\n        if not id then CardGlow.clear(box);CardDisplay.clearNativeArt(box);return end\n        local card = slotCard(context, instance, id, i)\n        writeName(box, card)\n        writeDetails(box, card, context.battle, aimUid, aimTarget)\n        local hovered = slotHovered(context,i)\n        writeFrame(box, card, hovered)\n        writeSkin(box,card,context,hovered)\n        if handPaint~=paint then return end\n        place(box, card, context, i, hovered)\n        return card, (card.selected or hovered) and box or nil\n    end\n\n    local function suspendHand()\n        handPaint=handPaint+1\n        if not handSuspended then handSuspended=releaseCoveredHand(child) end\n    end\n    local function renderCards(data, presentation, battle, fighting, active, reward, picking)\n        handPaint=handPaint+1\n        local paint=handPaint\n        handSuspended=false\n        local context = { data = data, presentation = presentation, battle = battle, fighting = fighting,run=view.run,\n            active = active, reward = reward, rewards = picking and Run.rewardOptions(view.run) or {} }\n        local aimUid, aimTarget = currentAim(view,dragTarget)\n        local current,turn,count=handMetadata(view,fighting)\n        syncHandViewport(current)\n        handTurn,handCount=turn,count\n        recentDrawOrigins,eventTail=reshuffledOrigins(fighting and battle,eventTail)\n        for _,entry in pairs(handPoses) do entry.visible=false end"
   },
   {
    "at": 437,
    "before": "        for i = 1, 10 do\n            local card, hotBox = renderSlot(context, i, aimUid, aimTarget)\n            if card then playable = playable or card.enabled end\n            if hotBox then selectedBox,handTop=hotBox,i end",
    "after": "        for i = 1, 10 do\n            local card, hotBox = renderSlot(context, i, aimUid, aimTarget)\n            if handPaint~=paint then return handPlayable end\n            if card then playable = playable or card.enabled end\n            if hotBox then selectedBox,handTop=hotBox,i end"
   },
   {
    "at": 444,
    "before": "        previousPiles=pileMembership(fighting and battle)\n        openingHand=false\n        if selectedBox then selectedBox:SetAsLastSibling() end\n        return playable",
    "after": "        previousPiles=pileMembership(fighting and battle)\n        openingHand=false\n        handPlayable=playable\n        if selectedBox then selectedBox:SetAsLastSibling() end\n        return playable"
   },
   {
    "at": 451,
    "before": "        return {battle=handBattle,turn=handTurn,count=handCount,width=handWidth,height=handHeight,poses=handPoses,child=child}\n    end\n    local function refreshHover()\n        local battle=localBattle(view)",
    "after": "        return {battle=handBattle,turn=handTurn,count=handCount,width=handWidth,height=handHeight,poses=handPoses,child=child}\n    end\n    local function refreshSlotFocus(battle,instance,slot,hovered,paint)\n        local entry=handPoses[instance.uid]\n        local selected=instance.uid==view.selected\n        local hot=selected or hovered\n        if entry.hot~=hot then\n            local box,definition=entry.box,Combat.cardDefinition(battle,instance)\n            entry.hot=hot\n            entry.target=handTarget(placeCard(box,#battle.hand,slot-1,hot,true))\n            -- The current projection owns the slot even if this geometry write reenters.\n            handGeometry[box]=nil\n            applyHandPose(entry,handGeometryOwner)\n            if handPaint~=paint then return end\n            box:GetChild('glow'):SetVisible(hot)\n            if not CardSkin.paintFocus(box,definition,hot,tint) then\n                writeBorder(box,definition,Combat.canPlay(battle,instance.uid,view.target),hot,tint)\n            end\n        end\n        if Theme.presentationProfile=='official-assets-first' and entry.selected~=selected then\n            local rim=entry.box:GetChild('nativePlayableRim')\n            CardGlow.bind(entry.box,rim,rim.visible,controls.platform,selected,instance.uid)\n        end\n        entry.selected=selected\n        return hot\n    end\n    local function refreshHandFocus(battle)\n        local hovered=controls.handHoverReady() and view.hover\n        handPaint=handPaint+1\n        local paint=handPaint\n        local top\n        for slot,instance in ipairs(battle.hand)do\n            if refreshSlotFocus(battle,instance,slot,slot==hovered,paint) then top=slot end\n            if handPaint~=paint then return false end\n        end\n        reorderHand(battle.hand,handPoses,handTop,top)\n        if handPaint==paint then handTop=top;return true end\n        return false\n    end\n    local function refreshHover()\n        local battle=localBattle(view)"
   },
   {
    "at": 493,
    "before": "        -- A fresh hand press can retire carry before hiding its native aim and target preview.\n        if child('dragLayer').visible or not matchingHand(view,battle,geometryPorts()) then return false end\n        local top\n        for slot,instance in ipairs(battle.hand)do\n            local selected=instance.uid==view.selected\n            local hot=slot==view.hover or selected\n            refreshHandCard(view,controls,handPoses[instance.uid],battle,instance,slot,hot,selected)\n            if hot then top=slot end\n        end\n        reorderHand(battle.hand,handPoses,handTop,top)\n        handTop=top\n        return true\n    end\n",
    "after": "        -- A fresh hand press can retire carry before hiding its native aim and target preview.\n        if child('dragLayer').visible or not matchingHand(view,battle,geometryPorts()) then return false end\n        return refreshHandFocus(battle)\n    end\n"
   },
   {
    "at": 622,
    "before": "        renderDrag(held.drawnValid, held.drawnTarget, held.drawnAiming, true, dt)\n    end\n    local function refreshAim(g,valid,target,aiming)\n        local battle=localAimBattle(view,geometryPorts(),g)\n        if not battle or view.info or not controls.renderAimActors then return false end\n        -- Fresh card values for the owned UID; no retained core snapshot/preview.\n        local context={data=view.data,presentation=view.presentation,battle=battle,fighting=true,run=view.run,active=true,rewards={}}\n        controls.renderAimActors(context)\n        local _,top=renderSlot(context,g.slot,g.uid,target)\n        if top then top:SetAsLastSibling()end\n        renderDrag(valid,target,aiming,true)\n        return true\n    end\n    local function update(dt)",
    "after": "        renderDrag(held.drawnValid, held.drawnTarget, held.drawnAiming, true, dt)\n    end\n    local function aimContext(battle)\n        return {data=view.data,presentation=view.presentation,battle=battle,fighting=true,run=view.run,active=true,rewards={}}\n    end\n    local function refreshRetiredDrag(g)\n        local battle=localBattle(view)\n        if not battle or view.info or not matchingHand(view,battle,geometryPorts()) then return false end\n        local instance=battle.hand[g.slot]\n        if g.battle~=battle or g.turn~=battle.turn or not instance or g.uid~=instance.uid then return false end\n        local context=aimContext(battle)\n        if not refreshHandFocus(battle) then return false end\n        local paint=handPaint\n        local currentTop=handTop\n        renderSlot(context,g.slot)\n        if handPaint~=paint then return false end\n        reorderHand(battle.hand,handPoses,g.slot,currentTop)\n        controls.renderAimActors(context)\n        controls.renderPlayArea(context)\n        renderDrag()\n        return handPaint==paint\n    end\n    local function refreshAim(g,valid,target,aiming)\n        local battle=localAimBattle(view,geometryPorts(),g)\n        if not battle or view.info or not controls.renderAimActors then return false end\n        -- Fresh card values for the owned UID; no retained core snapshot/preview.\n        if not refreshHandFocus(battle) then return false end\n        local paint=handPaint\n        local context=aimContext(battle)\n        controls.renderAimActors(context)\n        if handPaint~=paint then return false end\n        local _,top=renderSlot(context,g.slot,g.uid,target)\n        if handPaint~=paint then return false end\n        if top then top:SetAsLastSibling()end\n        renderDrag(valid,target,aiming,true)\n        return handPaint==paint\n    end\n    local function update(dt)"
   },
   {
    "at": 672,
    "before": "    end\n    local function destroy()\n        for _,box in pairs(glowBoxes)do CardGlow.clear(box)end\n        glowBoxes={}\n    end\n    return { renderCards = renderCards, suspendHand = suspendHand, renderDrag = renderDrag, refreshHover=refreshHover, refreshAim=refreshAim, update = update, destroy=destroy }\nend\nreturn M",
    "after": "    end\n    local function destroy()\n        handPaint=handPaint+1\n        for _,box in pairs(glowBoxes)do CardGlow.clear(box)end\n        glowBoxes={}\n    end\n    return { renderCards = renderCards, suspendHand = suspendHand, renderDrag = renderDrag, refreshHover=refreshHover,\n        refreshAim=refreshAim, refreshRetiredDrag=refreshRetiredDrag, update = update, destroy=destroy }\nend\nreturn M"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_details.lua",
  "beforeSha256": "eda327547a5399714320309d5cda22ed264123a8747ec5827ec9ee1a42409aab",
  "beforeBlob": "53a076d7a7c0958b02a968ca5125d3f65c744a2c",
  "afterSha256": "4a758b2f22453fd4f3aed49e745e83acb67ee0d94a51fa4ca65f83b344632250",
  "afterBlob": "35e825e4db251a8fd402a21cc629ceac4ab37a9c",
  "hunks": [
   {
    "at": 201,
    "before": "        local battle, actor = helpContext(spec)\n        if not actor then return end\n        owner.help={spec=spec,source=source,held=held,touch=touch,t=0,run=owner.run,battle=battle,\n            turn=battle.turn,actor=actor,card=card}\n    end\n    function owner.cardHelpSpec(_,slot)",
    "after": "        local battle, actor = helpContext(spec)\n        if not actor then return end\n        local handHover=not held and spec.kind==\"card\" and owner.handHover\n        if not held and spec.kind==\"card\" and (not handHover or handHover.uid~=spec.uid) then return end\n        owner.help={spec=spec,source=source,held=held,touch=touch,t=0,run=owner.run,battle=battle,\n            turn=battle.turn,actor=actor,card=card,handHover=handHover}\n    end\n    function owner.cardHelpSpec(_,slot)"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_input_state.lua",
  "beforeSha256": "0f74e5c74a6e025eb18793616bfabaed24d2a46268d9824f9d2d201c8bfbe3ad",
  "beforeBlob": "d2c7b8b1a1ff58be0d750b1f9b758672b7edb368",
  "afterSha256": "3cd82f3c1de2f8d3c2d90148b48b6c62adb5f0c8592786cb30a8836311faa9c7",
  "afterBlob": "f3cf7c4b1c0d78cb328e2737eae6e2b2387ed374",
  "hunks": [
   {
    "at": 10,
    "before": "        assert(type(nextData)==\"table\" and type(nextPresentation)==\"table\", \"invalid UI card data\")\n        self.data, self.presentation = nextData, nextPresentation\n        self.selected, self.hover, self.help = nil, nil, nil\n    end\n    local function child(name)",
    "after": "        assert(type(nextData)==\"table\" and type(nextPresentation)==\"table\", \"invalid UI card data\")\n        self.data, self.presentation = nextData, nextPresentation\n        self.selected, self.hover, self.handHover, self.help = nil, nil, nil, nil\n        self.selectionEpoch = (self.selectionEpoch or 0) + 1\n    end\n    local function child(name)"
   },
   {
    "at": 52,
    "before": "        if g.phase == \"combat\" then\n            local instance = g.battle.hand[g.slot]\n            return dragReady(g) and instance ~= nil and instance.uid == g.uid\n        end\n        if g.phase ~= \"reward\" or owner.rewardScreen ~= \"cards\" or not rewardReady(g) then return false end",
    "after": "        if g.phase == \"combat\" then\n            local instance = g.battle.hand[g.slot]\n            return dragReady(g) and g.generation == owner.selectionEpoch and instance ~= nil and instance.uid == g.uid\n        end\n        if g.phase ~= \"reward\" or owner.rewardScreen ~= \"cards\" or not rewardReady(g) then return false end"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_render_state.lua",
  "beforeSha256": "d3f04133ab8f9252e3c4c1ba8bed52aacd09ff54b34ab4d8822035d0b09d2a02",
  "beforeBlob": "e87bffc80e56abbcd3790c95cbc957e8e9e4e998",
  "afterSha256": "a60813fd472a860d55bbc4ffe5e081a7ecb12d7b1bb8211178bc86e667f45288",
  "afterBlob": "fad1029d2dcd98e7a83e636081046c5f7b05a1de",
  "hunks": [
   {
    "at": 97,
    "before": "        return (dependencies.canHover() or browsing) and run == token.run and run.phase == 'combat' and run.combat == token.battle\n            and token.battle.turn == token.turn and token.battle.phase == 'player'\n            and instance and instance.uid == token.uid\n    end\n    local function retireCardHelp()",
    "after": "        return (dependencies.canHover() or browsing) and run == token.run and run.phase == 'combat' and run.combat == token.battle\n            and token.battle.turn == token.turn and token.battle.phase == 'player'\n            and token.generation == owner.selectionEpoch and instance and instance.uid == token.uid\n    end\n    local function retireCardHelp()"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_ui.lua",
  "beforeSha256": "77ddda8af4036bf16118ced2125f6b29d80016e5b1cc08105b43a1a67b291039",
  "beforeBlob": "5dcb576b75cf3e7c28ff74217a7954867646b8cd",
  "afterSha256": "c90b9eaf3f545d8dde0bcb368d0bafcf23bb1089e8c3c0d4514887bcc3760972",
  "afterBlob": "af9647d3a2d74730b7a4526a98d1468a66f94b0a",
  "hunks": [
   {
    "at": 136,
    "before": "        bindEnemyPowerControl=services.bindEnemyPowerControl, unbindEnemyPowerControl=services.unbindEnemyPowerControl,\n        bindEnemyDetailControls=services.bindEnemyDetailControls, unbindEnemyDetailControls=services.unbindEnemyDetailControls, bindDetailControls=services.bindDetailControls,\n        potionDragTarget=services.potionDragTarget,\n        down=services.down, swallowed=services.swallowed,\n        cancelCardInputs=services.cancelCardInputs, cancelActionInputs=services.cancelActionInputs,",
    "after": "        bindEnemyPowerControl=services.bindEnemyPowerControl, unbindEnemyPowerControl=services.unbindEnemyPowerControl,\n        bindEnemyDetailControls=services.bindEnemyDetailControls, unbindEnemyDetailControls=services.unbindEnemyDetailControls, bindDetailControls=services.bindDetailControls,\n        potionDragTarget=services.potionDragTarget, handHoverReady=services.handHoverReady, renderPlayArea=services.renderPlayArea,\n        down=services.down, swallowed=services.swallowed,\n        cancelCardInputs=services.cancelCardInputs, cancelActionInputs=services.cancelActionInputs,"
   },
   {
    "at": 210,
    "before": "        placeCard = services.placeCard, placeReward = services.placeReward,\n        dragTarget = services.dragTarget, dragPose = services.dragPose, enemyPosition = services.enemyPosition,\n        renderAimActors = services.renderEnemies,\n        potionTarget = services.potionDragTarget,\n        pileLayout = host.pileLayout,",
    "after": "        placeCard = services.placeCard, placeReward = services.placeReward,\n        dragTarget = services.dragTarget, dragPose = services.dragPose, enemyPosition = services.enemyPosition,\n        renderAimActors = services.renderEnemies, handHoverReady = services.handHoverReady, renderPlayArea=services.renderPlayArea,\n        potionTarget = services.potionDragTarget,\n        pileLayout = host.pileLayout,"
   }
  ]
 },
 {
  "path": "tests/runtime-ui-hotpaths.test.mjs",
  "beforeSha256": "379adb30cd9a1709c2d47ee365a19194550692986c703f068ba44bdbd4421e5c",
  "beforeBlob": "316f028a45e7710d3237bfdecee2941220c60574",
  "afterSha256": "8a10dd3b1c9bc8dc309051b9eacfec90e8007dc295f6bd4833524dfdb7347308",
  "afterBlob": "52bef37063e25bb1105665a523e8fbe09e557de7",
  "hunks": [
   {
    "at": 9,
    "before": " const result=runLua(`tests/lua/${name}.lua`);\n assert.equal(result.status,0,result.stdout+result.stderr);\n});\nfunction assertLaneTrajectory(stdout){",
    "after": " const result=runLua(`tests/lua/${name}.lua`);\n assert.equal(result.status,0,result.stdout+result.stderr);\n});\nfor(const caseName of ['hover-leave','fresh-press','passive-help','drag-switch','play-and-draw','interrupted-drag',\n 'replacement-slot','help-retirement','hover-reentry','drag-reentry','battle-reentry'])test(`battle hand focus: ${caseName}`,()=>{\n const result=runLua('tests/lua/support/battle_hand_focus.lua',{caseName});\n assert.equal(result.status,0,result.stdout+result.stderr);\n assert.match(result.stdout,/BATTLE_HAND_FOCUS_PASS/);\n});\nfunction assertLaneTrajectory(stdout){"
   }
  ]
 }
];
const bindings=new Map(rows.map(row=>[row.path,row]));
export const hotfixHandFocusPriorSha256=path=>bindings.get(path)?.beforeSha256;
function handFocusBinding(path,source){
 const proof=bindings.get(path);
 if(!proof||typeof source!=='string')return;
 const normalized=source.replaceAll('\r\n','\n');
 const identity={sha256:proof.afterSha256,gitBlob:proof.afterBlob};
 if((source===normalized||source===normalized.replaceAll('\n','\r\n'))&&exactSourceMatches(normalized,identity)){
  return {proof,normalized,identity};
 }
}
export function hotfixHandFocusIdentity(path,source){
 return handFocusBinding(path,source)?.identity;
}
export function beforeHotfixHandFocusSource(path,raw){
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 const binding=handFocusBinding(path,source);
 if(!binding||buffered&&!Buffer.from(source).equals(raw))return raw;
 const {proof,normalized}=binding;
 const prior=restoreExactFixtureHunks(proof,path,normalized);
 assert(exactSourceMatches(prior,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}),'complete pre-Hotfix source: '+path);
 const output=source===normalized?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(output):output;
}

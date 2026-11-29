import assert from 'node:assert/strict';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {exactSourceMatches} from './source-fingerprint.mjs';

// Restore the reviewed source for historical owners following reward animation.
const rows=[
 {
  "path": "src/lua/abyss_battle_actions.lua",
  "beforeSha256": "16633d7d971d579af018736b14ca2243b20f48cfdaaffbc3add73c96413e723f",
  "beforeBlob": "f9fc3ddcde0dd11b9d9103172e34f6f8189b07f6",
  "afterSha256": "2c24b1764835ccf870c005980dbb508380e2b0518d290ce8f16616e95cc6d645",
  "afterBlob": "adf59c50ddb38ca7c36401ec7ce9a1983dc3b091",
  "hunks": [
   {
    "at": 248,
    "before": "        local k, moving = 1 - math.exp(-R.ease * dt), false\n        for i, anim in ipairs(view.cards) do\n            local scale, lift = dependencies.rewardTarget(i)\n            for key, goal in pairs({scale = scale, lift = lift, rise = 0}) do",
    "after": "        local k, moving = 1 - math.exp(-R.ease * dt), false\n        for i, anim in ipairs(view.cards) do\n            anim.moved=false\n            local scale, lift = dependencies.rewardTarget(i)\n            for key, goal in pairs({scale = scale, lift = lift, rise = 0}) do"
   },
   {
    "at": 254,
    "before": "                if math.abs(gap) > 0.002 then\n                    anim[key] = math.abs(gap) < 0.05 and goal or anim[key] + gap * k\n                    moving = true\n                end\n            end",
    "after": "                if math.abs(gap) > 0.002 then\n                    anim[key] = math.abs(gap) < 0.05 and goal or anim[key] + gap * k\n                    anim.moved,moving = true,true\n                end\n            end"
   },
   {
    "at": 263,
    "before": "        local view = owner.rewardView\n        if view and owner.active and not owner.busy and owner.run and owner.run.phase == \"reward\" and view.rewards == owner.run.rewards then\n            if animateRewardCards(view, dt) then owner:render(true) end\n        end\n    end",
    "after": "        local view = owner.rewardView\n        if view and owner.active and not owner.busy and owner.run and owner.run.phase == \"reward\" and view.rewards == owner.run.rewards then\n            if animateRewardCards(view, dt) and not host.cardView.refreshReward(view,true) then owner:render(true) end\n        end\n    end"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_card_layout.lua",
  "beforeSha256": "10fc07bbdf686878ac216425af64c5c85b3a60b90d04fcf6c62fdfc507f0ebb7",
  "beforeBlob": "bb43bcf0bc6e7971ea635cd9d59bddb4d801d6eb",
  "afterSha256": "ad18e4f38f8754390c9a87d76e6272cc490107d10091ee41ec8ab7611b944372",
  "afterBlob": "c0ea669d74c50346114853eb8dbee97be4fb1cfb",
  "hunks": [
   {
    "at": 52,
    "before": "        return hot and R.hoverScale or R.scale, hot and R.hoverLift or 0\n    end\n    local function placeReward(box, count, index, anim, hot)\n        local hit = box:GetChild('hit')",
    "after": "        return hot and R.hoverScale or R.scale, hot and R.hoverLift or 0\n    end\n    local function moveReward(box,count,index,anim,current)\n        local x=(index-1-(count-1)/2)*R.step\n        box:SetAnchoredPosition(x,R.y+anim.lift+anim.rise)\n        if current and not current() then return end\n        box:SetLocalScale(anim.scale,anim.scale,1)\n        return x\n    end\n    local function placeReward(box, count, index, anim, hot)\n        local hit = box:GetChild('hit')"
   },
   {
    "at": 65,
    "before": "        hit:SetLocalScale(1,1,1)\n        hit.localRotationZ = 0\n        local x = (index - 1 - (count - 1) / 2) * R.step\n        box:SetAnchoredPosition(x, R.y + anim.lift + anim.rise)\n        box:SetLocalScale(anim.scale, anim.scale, 1)\n        box.localRotationZ = 0\n        box:GetChild(\"glow\"):SetVisible(hot)",
    "after": "        hit:SetLocalScale(1,1,1)\n        hit.localRotationZ = 0\n        local x=moveReward(box,count,index,anim)\n        box.localRotationZ = 0\n        box:GetChild(\"glow\"):SetVisible(hot)"
   },
   {
    "at": 90,
    "before": "        return focused,not helpOwnsHover(reader,slot)\n    end\n    local function publishHover(request,reader,run,slot)\n        if reader then",
    "after": "        return focused,not helpOwnsHover(reader,slot)\n    end\n    local function publishRewardHover(page,run)\n        local refreshed,current=host.cardView.refreshReward(page)\n        if not refreshed then return owner:render(true) end\n        if not current then return end\n        local ready=not owner.info or owner:cardHelpReady(owner.info)\n        if owner.run~=run or owner.rewardView~=page then return end\n        if not ready then return owner:render(true) end\n        host.renderInfo(run.combat)\n    end\n    local function publishHover(request,reader,run,slot)\n        if reader then"
   },
   {
    "at": 106,
    "before": "        end\n        if request then return owner:render() end\n        if not host.cardView.refreshHover() then return owner:render(true) end\n        if owner.info then owner:renderDetailsOnly() end",
    "after": "        end\n        if request then return owner:render() end\n        if owner.rewardView then return publishRewardHover(owner.rewardView,run) end\n        if not host.cardView.refreshHover() then return owner:render(true) end\n        if owner.info then owner:renderDetailsOnly() end"
   },
   {
    "at": 122,
    "before": "    end\n    return {\n        placeCard=placeCard, rewardTarget=rewardTarget, placeReward=placeReward, canHover=canHover\n    }\nend",
    "after": "    end\n    return {\n        placeCard=placeCard, rewardTarget=rewardTarget, placeReward=placeReward, moveReward=moveReward, canHover=canHover\n    }\nend"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_card_view.lua",
  "beforeSha256": "334950c1906b0d07c52df74ec04ea795d91fb311068899b7eccbf095f525ce8f",
  "beforeBlob": "86b257a1c5c47f02a97ab26839c196363058fd24",
  "afterSha256": "3f988c7bd597c7b8fe73d870ee478c0b82a7baf019b83574288bfa93c9ac583b",
  "afterBlob": "88efabc14be85370cf5b5b8cf1f186c806623619",
  "hunks": [
   {
    "at": 305,
    "before": "    return cleared\nend\nfunction M.new(view, controls)\n    local child, show = controls.child, controls.show",
    "after": "    return cleared\nend\n\nlocal function rewardSlotReady(view,controls,face,id,upgrade,i)\n    local display=view.presentation[id]\n    return face and face.id==id and face.upgrade==upgrade and face.display==display\n        and face.nativeArt==(display and display.nativeArt)\n        and face.box==controls.child('card'..i) and face.box.alive~=false and face.box.visible~=false\nend\nlocal function rewardFacesReady(view,controls,page,options)\n    if page.width~=view.canvasWidth or page.height~=view.canvasHeight then return false end\n    if page.count~=#options or page.data~=view.data or page.presentation~=view.presentation\n        or page.imageSource~=controls.platform.imageSource then return false end\n    local upgrades=page.rewards.cardUpgrades or {}\n    for i,id in ipairs(options) do\n        if not rewardSlotReady(view,controls,page.cards[i].face,id,upgrades[i],i) then return false end\n    end\n    return true\nend\n\nfunction M.new(view, controls)\n    local child, show = controls.child, controls.show"
   },
   {
    "at": 409,
    "before": "        local pose\n        if context.reward and not context.fighting then\n            pose = placeReward(box, #context.rewards, i, view.rewardView.cards[i], view.hover == i)\n        else\n            local count = context.fighting and #context.battle.hand or #context.rewards",
    "after": "        local pose\n        if context.reward and not context.fighting then\n            local page=view.rewardView\n            local anim=page.cards[i]\n            anim.face={id=context.rewards[i],upgrade=card.upgraded,definition=card.definition,enabled=card.playable,\n                box=box,display=context.presentation[context.rewards[i]],nativeArt=card.display.nativeArt}\n            page.count,page.data,page.presentation,page.imageSource=#context.rewards,context.data,context.presentation,controls.platform.imageSource\n            page.focus,page.width,page.height=view.hover,view.canvasWidth,view.canvasHeight\n            pose = placeReward(box, page.count, i, anim, view.hover == i)\n        else\n            local count = context.fighting and #context.battle.hand or #context.rewards"
   },
   {
    "at": 484,
    "before": "    end\n\n    local function suspendHand()\n        handPaint=handPaint+1",
    "after": "    end\n\n    local function paintRewardFocus(page,i,face,hot,current)\n        if hot or page.focus==i then\n            local glow=face.box:GetChild('glow')\n            if not current() then return end\n            glow:SetVisible(hot)\n            if not current() then return end\n            if not CardSkin.paintFocus(face.box,face.definition,hot,tint,current) and current() then\n                writeBorder(face.box,face.definition,face.enabled,hot,tint,current)\n            end\n        end\n        if not hot and current() then face.box:SetAsLastSibling() end\n    end\n    local function rewardPageReady(page)\n        local run=view.run\n        return view.active and not view.busy and run and run.phase=='reward' and page.rewards==run.rewards\n            and view.rewardScreen=='cards' and rewardFacesReady(view,controls,page,Run.rewardOptions(run))\n    end\n    local function refreshReward(page,moving)\n        local paint,run,hover=handPaint,view.run,view.hover\n        local function current()\n            return handPaint==paint and view.run==run and view.rewardView==page and view.hover==hover\n                and view.active and not view.busy\n        end\n        local ready=rewardPageReady(page)\n        -- A reentrant render has already painted the replacement page.\n        if not current() then return true,false end\n        if not ready then return false end\n        local focusChanged=page.focus~=hover\n        for i=1,page.count do\n            local anim=page.cards[i]\n            if moving and anim.moved then controls.moveReward(anim.face.box,page.count,i,anim,current) end\n            if not current() then return true,false end\n            if focusChanged then paintRewardFocus(page,i,anim.face,hover==i,current) end\n            if not current() then return true,false end\n        end\n        if focusChanged and hover then page.cards[hover].face.box:SetAsLastSibling() end\n        if not current() then return true,false end\n        page.focus=hover\n        return true,true\n    end\n    local function suspendHand()\n        handPaint=handPaint+1"
   },
   {
    "at": 833,
    "before": "    end\n    return { renderCards = renderCards, suspendHand = suspendHand, renderDrag = renderDrag, refreshHover=refreshHover,\n        refreshSelection=refreshSelection, cardReadCurrent=cardReadCurrent,\n        refreshAim=refreshAim, refreshRetiredDrag=refreshRetiredDrag, update=update, destroy=destroy }\nend",
    "after": "    end\n    return { renderCards = renderCards, suspendHand = suspendHand, renderDrag = renderDrag, refreshHover=refreshHover,\n        refreshSelection=refreshSelection, cardReadCurrent=cardReadCurrent, refreshReward=refreshReward,\n        refreshAim=refreshAim, refreshRetiredDrag=refreshRetiredDrag, update=update, destroy=destroy }\nend"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_ui.lua",
  "beforeSha256": "674a941bab2203c6f59ef887df6131758d953426506d4ae7688517097fa790bf",
  "beforeBlob": "f6d4884b39199ae04431130b2f28bddd41587ec1",
  "afterSha256": "69b695124d5ef032f425fdedb5857756ebef654b40a63cc607b063da81ffc113",
  "afterBlob": "1ccbd6238a39a7a6d719c529d511bad7b77f0294",
  "hunks": [
   {
    "at": 143,
    "before": "    services = {\n        picture=services.picture, tint=services.tint, ink=services.ink, child=services.child, enemyPosition=services.enemyPosition, renderEnemies=services.renderEnemies,\n        describeInfo=services.describeInfo, show=services.show, placeCard=services.placeCard, placeReward=services.placeReward, dragTarget=services.dragTarget,\n        dragPose=services.dragPose, notice=services.notice, refresh=services.refresh, refreshAfterFeedback=services.refreshAfterFeedback, bind=services.bind, cancelPotionAim=services.cancelPotionAim,\n        rewardScreen=services.rewardScreen, bindPotionControls=services.bindPotionControls, bindCardControls=services.bindCardControls, bindEnemyControl=services.bindEnemyControl, unbindEnemyControl=services.unbindEnemyControl,",
    "after": "    services = {\n        picture=services.picture, tint=services.tint, ink=services.ink, child=services.child, enemyPosition=services.enemyPosition, renderEnemies=services.renderEnemies,\n        describeInfo=services.describeInfo, show=services.show, placeCard=services.placeCard, placeReward=services.placeReward, moveReward=services.moveReward, dragTarget=services.dragTarget,\n        dragPose=services.dragPose, notice=services.notice, refresh=services.refresh, refreshAfterFeedback=services.refreshAfterFeedback, bind=services.bind, cancelPotionAim=services.cancelPotionAim,\n        rewardScreen=services.rewardScreen, bindPotionControls=services.bindPotionControls, bindCardControls=services.bindCardControls, bindEnemyControl=services.bindEnemyControl, unbindEnemyControl=services.unbindEnemyControl,"
   },
   {
    "at": 221,
    "before": "    host.cardView = CardView.new(self, {\n        child = services.child, show = services.show, ink = services.ink, tint = services.tint, picture = services.picture, platform = host.platform,\n        placeCard = services.placeCard, placeReward = services.placeReward,\n        dragTarget = services.dragTarget, dragPose = services.dragPose, enemyPosition = services.enemyPosition,\n        renderAimActors = services.renderEnemies, handHoverReady = services.handHoverReady, renderPlayArea=services.renderPlayArea,",
    "after": "    host.cardView = CardView.new(self, {\n        child = services.child, show = services.show, ink = services.ink, tint = services.tint, picture = services.picture, platform = host.platform,\n        placeCard = services.placeCard, placeReward = services.placeReward, moveReward = services.moveReward,\n        dragTarget = services.dragTarget, dragPose = services.dragPose, enemyPosition = services.enemyPosition,\n        renderAimActors = services.renderEnemies, handHoverReady = services.handHoverReady, renderPlayArea=services.renderPlayArea,"
   }
  ]
 }
];
const bindings=new Map(rows.map(row=>[row.path,row]));
function rewardAnimationBinding(path,raw){
 const proof=bindings.get(path);
 if(!proof)return;
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return;
 const lf=source.replaceAll('\r\n','\n');
 if(source!==lf&&source!==lf.replaceAll('\n','\r\n'))return;
 const identity={sha256:proof.afterSha256,gitBlob:proof.afterBlob};
 if(exactSourceMatches(lf,identity))return {proof,identity,lf,source,buffered};
}
export const hotfixRewardAnimationIdentity=(path,raw)=>rewardAnimationBinding(path,raw)?.identity;
export function beforeHotfixRewardAnimation(path,raw){
 const binding=rewardAnimationBinding(path,raw);
 if(!binding)return raw;
 const {proof,lf,source,buffered}=binding;
 const restored=restoreExactFixtureHunks(proof,path,lf);
 assert(exactSourceMatches(restored,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}),
  'complete reward animation predecessor: '+path);
 const output=source===lf?restored:restored.replaceAll('\n','\r\n');
 return buffered?Buffer.from(output):output;
}

export function beforeCurrentHotfixRewardAnimation(path,raw,message='fresh current production owner: '){
 const prior=beforeHotfixRewardAnimation(path,raw);
 if(bindings.has(path))assert.notEqual(prior,raw,message+path);
 return prior;
}

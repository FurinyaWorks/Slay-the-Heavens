import assert from 'node:assert/strict';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {exactSourceMatches} from './source-fingerprint.mjs';

// Restore the reviewed source for historical owners following feedback publication.
const rows=[
 {
  "path": "src/lua/abyss_battle_actions.lua",
  "beforeSha256": "82bb4d3eaafea8008733cf2e2466e084d601c4acf913acf642928bf348ad041d",
  "beforeBlob": "4c5f738c8a3adca5c3e46278d676fce9ec5f65c6",
  "afterSha256": "bca63b377cad769a639b82e32046fd913ca2597bc2e0a42e3136dd3ca77d3fc4",
  "afterBlob": "b0ae394577dfad67e948c65744befae869017e9b",
  "hunks": [
   {
    "at": 145,
    "before": "        if not deferRender then owner:render() end\n        if changed and host.options.onChange then host.options.onChange(owner) end\n    end\n    local function perform(command, origin, clearPlayedSelection, commandContext)",
    "after": "        if not deferRender then owner:render() end\n        if changed and host.options.onChange then host.options.onChange(owner) end\n    end\n    local function refreshAfterFeedback(failure,sameBattle)\n        local publish=host.options.publishFeedback\n        if failure or not sameBattle or not publish then return refresh(failure~='cancelled') end\n        reconcileSelection()\n        local run,battle,prior=owner.run,owner.run.combat,owner.completedRender\n        local ok,why=pcall(publish,owner)\n        -- Native callbacks may have completed a paint, started another action\n        -- or retired the view. Recover an unpublished result only while owned.\n        if owner.completedRender==prior and not owner.busy and owner.run==run and run.combat==battle\n            and not host.monsterSurfaces.engineDestroyed then owner:render() end\n        if not ok then\n            if not owner.feedback.busy then error(why,0) end\n            -- Raising into the retired feedback driver would cancel its successor.\n            print(\"ABYSS_FEEDBACK previous_host_refresh_failed \" .. tostring(why))\n        end\n    end\n    local function perform(command, origin, clearPlayedSelection, commandContext)"
   },
   {
    "at": 424,
    "before": "    function owner.skipPotionReward(_) return processPotionReward(false) end\n    return {\n        refresh=refresh, perform=perform, helpContextChanged=helpContextChanged, helpPointerChanged=helpPointerChanged, fireHelp=fireHelp,\n        updateHelp=updateHelp, animateRewardCards=animateRewardCards, updateRewardCards=updateRewardCards, claimCard=claimCard, selectCombatCard=selectCombatCard,\n        potionBinding=potionBinding, beginPotionAim=beginPotionAim, potionTargetReady=potionTargetReady, potionRewardNotice=potionRewardNotice, processPotionReward=processPotionReward",
    "after": "    function owner.skipPotionReward(_) return processPotionReward(false) end\n    return {\n        refresh=refresh, refreshAfterFeedback=refreshAfterFeedback, perform=perform, helpContextChanged=helpContextChanged, helpPointerChanged=helpPointerChanged, fireHelp=fireHelp,\n        updateHelp=updateHelp, animateRewardCards=animateRewardCards, updateRewardCards=updateRewardCards, claimCard=claimCard, selectCombatCard=selectCombatCard,\n        potionBinding=potionBinding, beginPotionAim=beginPotionAim, potionTargetReady=potionTargetReady, potionRewardNotice=potionRewardNotice, processPotionReward=processPotionReward"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_render.lua",
  "beforeSha256": "b1c69b97ecb3c7954b917b72930ecd4e18a33fd6a16ff7213bb4cafe87e113b9",
  "beforeBlob": "70224e44d490b1c4b960ab5582ca2426f719659f",
  "afterSha256": "20ea032e82ff659de46be4348132f843515bcc16cd9202c455254bfd6649fdfc",
  "afterBlob": "891d4dcc7e7f2b864b816ea561660b3e22f44767",
  "hunks": [
   {
    "at": 21,
    "before": "    function owner:render(presentationOnly,deckCoversHand)\n        local run = dependencies.prepareRenderInputs(self, presentationOnly)\n        if not dependencies.renderFeedbackReady(run) then return end\n        dependencies.syncRenderIdentity(run)",
    "after": "    function owner:render(presentationOnly,deckCoversHand)\n        local run = dependencies.prepareRenderInputs(self, presentationOnly)\n        local revision=self.rewardRender\n        if not dependencies.renderFeedbackReady(run) then return end\n        dependencies.syncRenderIdentity(run)"
   },
   {
    "at": 57,
    "before": "        if host.potionPopup then host.potionPopup:render() end\n        dependencies.renderPotions(frame)\n    end\n    return {",
    "after": "        if host.potionPopup then host.potionPopup:render() end\n        dependencies.renderPotions(frame)\n        if not presentationOnly and self.rewardRender==revision then self.completedRender=revision end\n    end\n    return {"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_ui.lua",
  "beforeSha256": "da9d82d0a2c0f18c0bc2f441ff715ee8e9962fdd27d726627c3118dcc94a0112",
  "beforeBlob": "7e75eefc6820bfad8b06205cb370ce14b0da4eaf",
  "afterSha256": "674a941bab2203c6f59ef887df6131758d953426506d4ae7688517097fa790bf",
  "afterBlob": "f6d4884b39199ae04431130b2f28bddd41587ec1",
  "hunks": [
   {
    "at": 59,
    "before": "    self.instructions = self.dragEnabled and \"拖到战场出牌区域松手，目标牌拖向敌人；再点原牌取消。\"\n        or \"点选卡牌，再点敌人或战场出牌区域；再点原牌取消。\"\nend\nfunction M.new(root, data, presentation, clickEvent, platform, options)",
    "after": "    self.instructions = self.dragEnabled and \"拖到战场出牌区域松手，目标牌拖向敌人；再点原牌取消。\"\n        or \"点选卡牌，再点敌人或战场出牌区域；再点原牌取消。\"\nend\nlocal function ownsFeedbackCompletion(view, run, battle)\n    return view.run == run and (run and run.combat) == battle and not view.busy and not view.feedback.busy\nend\nlocal function checkFeedbackCompletion(failure, reconcileFailed, reconcileFailure, refreshed, refreshFailure)\n    if reconcileFailed then\n        local message = 'source intent reconciliation failed after '..tostring(failure)..': '..tostring(reconcileFailure)\n        if not refreshed then message=message..'; refresh failed: '..tostring(refreshFailure) end\n        error(message,2)\n    end\n    if not refreshed then error(refreshFailure,2) end\nend\nfunction M.new(root, data, presentation, clickEvent, platform, options)"
   },
   {
    "at": 144,
    "before": "        picture=services.picture, tint=services.tint, ink=services.ink, child=services.child, enemyPosition=services.enemyPosition, renderEnemies=services.renderEnemies,\n        describeInfo=services.describeInfo, show=services.show, placeCard=services.placeCard, placeReward=services.placeReward, dragTarget=services.dragTarget,\n        dragPose=services.dragPose, notice=services.notice, refresh=services.refresh, bind=services.bind, cancelPotionAim=services.cancelPotionAim,\n        rewardScreen=services.rewardScreen, bindPotionControls=services.bindPotionControls, bindCardControls=services.bindCardControls, bindEnemyControl=services.bindEnemyControl, unbindEnemyControl=services.unbindEnemyControl,\n        bindEnemyPowerControl=services.bindEnemyPowerControl, unbindEnemyPowerControl=services.unbindEnemyPowerControl,",
    "after": "        picture=services.picture, tint=services.tint, ink=services.ink, child=services.child, enemyPosition=services.enemyPosition, renderEnemies=services.renderEnemies,\n        describeInfo=services.describeInfo, show=services.show, placeCard=services.placeCard, placeReward=services.placeReward, dragTarget=services.dragTarget,\n        dragPose=services.dragPose, notice=services.notice, refresh=services.refresh, refreshAfterFeedback=services.refreshAfterFeedback, bind=services.bind, cancelPotionAim=services.cancelPotionAim,\n        rewardScreen=services.rewardScreen, bindPotionControls=services.bindPotionControls, bindCardControls=services.bindCardControls, bindEnemyControl=services.bindEnemyControl, unbindEnemyControl=services.unbindEnemyControl,\n        bindEnemyPowerControl=services.bindEnemyPowerControl, unbindEnemyPowerControl=services.unbindEnemyPowerControl,"
   },
   {
    "at": 231,
    "before": "        self:render()\n    end, function(failure)\n        self.busy, self.displayBattle, self.acting = false, nil, nil\n        ownership.playbackIntents = nil\n        local reconcileFailed,reconcileFailure=false,nil\n        local sameBattle=self.feedbackRun and self.feedbackRun==self.run\n            and self.feedbackBattle and self.feedbackBattle==self.run.combat\n        if failure and sameBattle then\n            local ok,why=pcall(host.monsterIntentParticles.reconcile,host.monsterIntentParticles,self.feedbackBattle)\n            if not ok then reconcileFailed,reconcileFailure=true,why end\n        end\n        if sameBattle and #self.feedbackBattle.events == self.feedbackLast then\n            -- UI is the event consumer. Release consumed frames; the event table identity stays stable.\n            for i = #self.feedbackBattle.events, 1, -1 do self.feedbackBattle.events[i] = nil end\n        end\n        local notice=\"\"\n        if failure then notice=\"演出已恢复，可继续行动。\" end\n        services.notice(notice)\n        local refreshed,why=pcall(services.refresh,failure ~= \"cancelled\")\n        if reconcileFailed then\n            local message='source intent reconciliation failed after '..tostring(failure)..': '..tostring(reconcileFailure)\n            if not refreshed then message=message..'; refresh failed: '..tostring(why)end\n            error(message)\n        end\n        if not refreshed then error(why)end\n    end,host.pileLayout,poseGroundShadow)\n    -- An open detail panel owns the next pointer sequence: its Down closes the panel and",
    "after": "        self:render()\n    end, function(failure)\n        if self.feedback.busy then return end\n        self.busy, self.displayBattle, self.acting = false, nil, nil\n        ownership.playbackIntents = nil\n        local run = self.run\n        local battle = run and run.combat\n        local reconcileFailed,reconcileFailure=false,nil\n        local sameBattle=battle and self.feedbackRun==run and self.feedbackBattle==battle\n        if failure and sameBattle then\n            local ok,why=pcall(host.monsterIntentParticles.reconcile,host.monsterIntentParticles,battle)\n            if not ok then reconcileFailed,reconcileFailure=true,why end\n        end\n        if not ownsFeedbackCompletion(self,run,battle) then return end\n        if sameBattle and #battle.events == self.feedbackLast then\n            -- UI is the event consumer. Release consumed frames; the event table identity stays stable.\n            for i = #battle.events, 1, -1 do battle.events[i] = nil end\n        end\n        local notice=\"\"\n        if failure then notice=\"演出已恢复，可继续行动。\" end\n        services.notice(notice)\n        if not ownsFeedbackCompletion(self,run,battle) then return end\n        local refreshed,why=pcall(services.refreshAfterFeedback,failure,sameBattle)\n        checkFeedbackCompletion(failure,reconcileFailed,reconcileFailure,refreshed,why)\n    end,host.pileLayout,poseGroundShadow)\n    -- An open detail panel owns the next pointer sequence: its Down closes the panel and"
   }
  ]
 },
 {
  "path": "src/lua/abyss_game_ui.lua",
  "beforeSha256": "6f5310e44bfab10ab33d7fd6fff0bd0b4ad9d6264de9594430d7081084c252f1",
  "beforeBlob": "94cb26d53931ccb0daf55e041b6cdac5a8adebff",
  "afterSha256": "9d34cad273509c0c511db125bf8021bd8c27cf2e568e2cc2298ac199e0c81983",
  "afterBlob": "0e41ce37590817512799958a6a7d5faaf02e4a54",
  "hunks": [
   {
    "at": 115,
    "before": "    end\n    self.battleUI = BattleUI.new(child(\"battlePanel\"), data, presentation, clickEvent,\n        platform, { embedded = true, onChange = changed, inputCovered=battleEntryCovered,\n            onPile=function(kind)return self:openDeck(kind)end,\n            onCardFocus=function(read)return self:openDeck(nil,read)end })",
    "after": "    end\n    self.battleUI = BattleUI.new(child(\"battlePanel\"), data, presentation, clickEvent,\n        platform, { embedded = true, onChange = changed, publishFeedback = changed, inputCovered=battleEntryCovered,\n            onPile=function(kind)return self:openDeck(kind)end,\n            onCardFocus=function(read)return self:openDeck(nil,read)end })"
   }
  ]
 },
 {
  "path": "src/lua/abyss_game_ui_view.lua",
  "beforeSha256": "468a13245874d742d5e43cac5c7caf2146af715c0e10d0a8c1e8c16f9932d191",
  "beforeBlob": "d04a14c2c469e353d2c6eca9cd54d8708ef59268",
  "afterSha256": "e1e116f9f72205d423911dfdf5e3c7229f644ced1dfff2d7ab92ed3be4145514",
  "afterBlob": "2b50fd56b3f63f4d03a56644013f132360fba3ed",
  "hunks": [
   {
    "at": 292,
    "before": "end\n\nlocal function stableBattleRecovery(self,run,active)\n    local view=self.battleUI\n    if not (active and view.active and run and run.phase=='combat' and run.combat==self.presentedBattle\n        and view.viewRun==run and view.viewBattle==run.combat) then return end\n    local battle,revision=run.combat,view.rewardRender\n    return function()\n        if self.mode=='battle' and self.run==run and view.run==run and run.phase=='combat'\n            and run.combat==battle and view.active and view.rewardRender==revision then\n            view:render()",
    "after": "end\n\nlocal function battlePagePhase(run)\n    return run and (run.phase=='combat' or run.phase=='reward')\nend\n\nlocal function stableBattleRecovery(self,run,active)\n    local view=self.battleUI\n    if not (active and view.active and battlePagePhase(run) and run.combat==self.presentedBattle\n        and view.viewRun==run and view.viewBattle==run.combat) then return end\n    local battle,revision=run.combat,view.rewardRender\n    return function()\n        if self.mode=='battle' and self.run==run and view.run==run and battlePagePhase(run)\n            and run.combat==battle and view.active and view.rewardRender==revision then\n            view:render()"
   }
  ]
 }
];
const bindings=new Map(rows.map(row=>[row.path,row]));
function feedbackBinding(path,raw){
 const proof=bindings.get(path);
 if(!proof)return;
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return;
 const lf=source.replaceAll('\r\n','\n');
 if(source!==lf&&source!==lf.replaceAll('\n','\r\n'))return;
 const identity={sha256:proof.afterSha256,gitBlob:proof.afterBlob};
 if(exactSourceMatches(lf,identity))return {proof,identity,lf,source,buffered};
}
export const hotfixFeedbackPublicationIdentity=(path,raw)=>feedbackBinding(path,raw)?.identity;
export function beforeHotfixFeedbackPublication(path,raw){
 const binding=feedbackBinding(path,raw);
 if(!binding)return raw;
 const {proof,lf,source,buffered}=binding;
 const restored=restoreExactFixtureHunks(proof,path,lf);
 assert(exactSourceMatches(restored,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}),
  'complete feedback publication predecessor: '+path);
 const output=source===lf?restored:restored.replaceAll('\n','\r\n');
 return buffered?Buffer.from(output):output;
}

export function beforeCurrentHotfixFeedbackPublication(path,raw,message='fresh current production owner: '){
 const prior=beforeHotfixFeedbackPublication(path,raw);
 if(bindings.has(path))assert.notEqual(prior,raw,message+path);
 return prior;
}

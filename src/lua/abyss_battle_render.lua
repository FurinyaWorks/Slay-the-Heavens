-- Read state, issue Run commands. No damage/energy/outcome rules live in this view.
local M = {}

local function renderBattleHand(self, host, run, frame, revision, deckCoversHand)
    if deckCoversHand and not self.active and self.suspendedBattle and self.suspendedBattle == frame.battle then
        -- Input and actors still retire through this render. The retained
        -- hand will be projected from current state when browsing closes.
        local function current()
            return self.rewardRender == revision and self.run == run and run.combat == frame.battle
                and run.phase == 'combat' and not self.active and self.suspendedBattle == frame.battle
                and not host.monsterSurfaces.engineDestroyed
        end
        if not current() or not host.cardView.suspendHand(current) then return false, nil end
        return true, nil
    end
    return true, host.cardView.renderCards(self.data, self.presentation, frame.battle, frame.fighting, frame.active, frame.reward, frame.picking)
end

-- Explicit ports preserve the approved implementation without a shared constructor closure.
function M.install(owner, _ownership, host, dependencies)
    -- Detail changes reuse native controls; mutable content is queried on each paint.
    -- Preserve the explicit render's pointer invalidation and validity checks.
    function owner:renderDetailsOnly(full, updateHandFocus, presentationOnly)
        local run=self.run
        if full or self.busy or self.gesture or self.carry or self.potionAim
            or self.viewRun~=run or self.viewBattle~=(run and run.combat) then return self:render(presentationOnly) end
        if updateHandFocus and not host.cardView.refreshHover() then return self:render(presentationOnly) end
        run=dependencies.prepareRenderInputs(self,presentationOnly)
        if not dependencies.renderFeedbackReady(run) then return end
        dependencies.renderDetails(dependencies.renderFrame(run))
    end
    function owner:renderCardReadClose(info, updateHandFocus)
        local run,battle,revision=self.run,self.run and self.run.combat,self.rewardRender
        local function current()
            return self.info==nil and self.run==run and run.combat==battle and self.rewardRender==revision
        end
        if not run or not current() then return end
        local ready,obsolete
        if self:cardHelpReady(info) then ready,obsolete=host.cardView.cardReadCurrent(info.battle,current) end
        if obsolete or not current() then return end
        return self:renderDetailsOnly(not ready,updateHandFocus,true)
    end
    function owner:render(presentationOnly,deckCoversHand)
        local run = dependencies.prepareRenderInputs(self, presentationOnly)
        local revision=self.rewardRender
        if not dependencies.renderFeedbackReady(run) then return end
        dependencies.syncRenderIdentity(run)
        local frame = dependencies.renderFrame(run)
        dependencies.syncRewardOwner(frame)
        dependencies.syncRewardEntrance(frame)
        dependencies.prepareRenderPotions(frame)
        dependencies.renderStartControls(frame)
        dependencies.rewardNavigation(frame)
        if dependencies.renderRewardRows(frame)==false then return end
        dependencies.renderRewardButtons(frame)
        dependencies.renderPotionReward(frame)
        dependencies.renderRewardStage(frame)
        dependencies.renderPlayArea(frame)
        dependencies.renderHudVisibility(frame)
        dependencies.renderPlayerTotals(frame)
        dependencies.renderSceneHeading(frame)
        dependencies.renderEnergy(frame)
        dependencies.renderPilesAndTurn(frame)
        dependencies.renderResult(frame)
        dependencies.renderEnemies(frame)
        local keepGoing, playable = renderBattleHand(self, host, run, frame, revision, deckCoversHand)
        if not keepGoing then return end
        host.cardView.renderDrag()
        dependencies.renderDetails(frame)
        dependencies.button("endTurn", frame.active == true, not playable)
        dependencies.renderRewardActions(frame)
        dependencies.renderContinue(frame)
        if host.potionPopup then host.potionPopup:render() end
        dependencies.renderPotions(frame)
        if not presentationOnly and self.rewardRender==revision then self.completedRender=revision end
    end
    return {
    }
end
return M

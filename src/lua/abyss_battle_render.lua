-- Read state, issue Run commands. No damage/energy/outcome rules live in this view.
local M = {}
-- Explicit ports preserve the approved implementation without a shared constructor closure.
function M.install(owner, _ownership, host, dependencies)
    function owner:retireCovered(currentHost)
        local run=self.run
        local battle=run and run.combat
        local surfaces=host.monsterSurfaces
        if self.active or not run or run.phase~='combat' or self.suspendedBattle~=battle
            or surfaces.battle~=battle then return true end
        local revision,generation=(self.rewardRender or 0)+1,surfaces.generation
        local function current()
            return currentHost() and self.run==run and run.combat==battle and run.phase=='combat' and not self.active
                and self.suspendedBattle==battle and self.rewardRender==revision
                and surfaces.battle==battle and surfaces.generation==generation and not surfaces.engineDestroyed
        end
        dependencies.prepareRenderInputs(self)
        if not current() or not dependencies.renderFeedbackReady(run) then return false end
        dependencies.syncRenderIdentity(run)
        local frame=dependencies.renderFrame(run)
        if not current() or not dependencies.renderStartControls(frame,current) then return false end
        if not dependencies.retireCoveredEnemies(current) then return false end
        -- A partial retirement invalidates old input; only the final paint may
        -- publish completedRender. Native callbacks can have painted a new view.
        return host.cardView.suspendHand(current) and current()
    end
    -- Detail changes reuse native controls; mutable content is queried on each paint.
    -- Preserve the explicit render's pointer invalidation and validity checks.
    function owner:renderDetailsOnly(full, presentationOnly)
        local run=self.run
        if full or self.busy or self.gesture or self.carry or self.potionAim
            or self.viewRun~=run or self.viewBattle~=(run and run.combat) then return self:render(presentationOnly) end
        run=dependencies.prepareRenderInputs(self, presentationOnly)
        if not dependencies.renderFeedbackReady(run) then return end
        dependencies.renderDetails(dependencies.renderFrame(run))
    end
    function owner:renderCardReadClose(info)
        local view=host.cardView
        local run,battle,revision=self.run,self.run and self.run.combat,self.rewardRender
        local function current()
            return self.info==nil and self.run==run and run.combat==battle and self.rewardRender==revision
        end
        if not run or not current() then return end
        local ready,obsolete
        if self:cardHelpReady(info) and view then ready,obsolete=view.selectionCurrent(info.battle,nil,current) end
        if obsolete or not current() then return end
        return self:renderDetailsOnly(not ready, true)
    end
    function owner:render(presentationOnly, deckCoversHand)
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
        dependencies.renderRewardRows(frame)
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
        local playable
        if deckCoversHand and not self.active and self.suspendedBattle and self.suspendedBattle==frame.battle then
            -- Input and actors still retire through this render. The retained
            -- hand will be projected from current state when browsing closes.
            host.cardView.suspendHand()
        else
            playable=host.cardView.renderCards(self.data,self.presentation,frame.battle,frame.fighting,frame.active,frame.reward,frame.picking)
        end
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

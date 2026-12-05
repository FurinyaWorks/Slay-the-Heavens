local Run = require("abyss_run")
local Map = require("abyss_map")
local Nodes = require("abyss_nodes")
local CharacterSelect = require("abyss_character_select")
local RunSeed = require("abyss_run_seed")
local NeowHistory=require('abyss_neow_history')
local EndingHistory=require('abyss_ending_history')
local Acts=require('abyss_acts')
local PendingRelic=require('abyss_relic_pending')
local M = {}

local function notify(callback,...)
    if type(callback)=='function' then pcall(callback,...) end
end

local function reportClear(platform,history,run)
    local role=run.character or run.data.characterId or 'ironclad'
    notify(platform.onProgressUpdate,{
        character=role,ascension=run.ascension,unlockedAscension=EndingHistory.unlockedAscension(history,role),
        runSeed=run.runSeed,
    })
    notify(platform.onAchievementEvent,{
        type='run_clear',character=role,ascension=run.ascension,runSeed=run.runSeed,
    })
end

local function terminal(phase)
    return phase=='victory' or phase=='defeat'
end

local function checkpointReason(run,previous,phase,act,floor)
    if terminal(run.phase) then
        if run~=previous or run.phase~=phase then return run.phase end
    elseif run.phase=='map' then
        if run~=previous then return 'started' end
        if run.phase~=phase or run.act~=act or run.floor~=floor then return 'map' end
    end
end

local function clearsResume(item)
    return item.reason=='abandoned' or terminal(item.reason)
end

local function retainCheckpoint(item,run,map)
    if clearsResume(item) then return true end
    return item.run==run and item.map==map and item.phase==run.phase
        and item.act==run.act and item.floor==run.floor
end

local checkpointRetrySeconds=0.5
local function checkpoints(self,callback)
    if type(callback)~='function' then
        local function ignore() end
        return ignore,ignore,ignore
    end
    local previous,map,phase,act,floor
    local pending,retryIn
    local inCallback=false
    local function acknowledged(item)
        -- Run and map are borrowed for a synchronous host snapshot.
        inCallback=true
        local called,result=pcall(callback,item.reason,item.run,item.map)
        inCallback=false
        -- Legacy observers may return nil. SaveStore reports explicit failures.
        return called and result~=false and (type(result)~='table' or rawget(result,'ok')~=false)
    end
    local function attempt(item)
        if not acknowledged(item) then
            pending,retryIn=item,checkpointRetrySeconds
            return
        end
        pending=nil
        if item.reason=='abandoned' then previous,map=nil,nil
        else previous,map,phase,act,floor=item.run,item.map,item.phase,item.act,item.floor end
    end
    local function observe(run)
        if inCallback or self.disabled then return end
        -- Keep unacknowledged clears ahead of any newer snapshot in this host.
        if pending and retainCheckpoint(pending,run,self.map) then return end
        pending=nil
        if not run then
            if not self.settlementRequested and previous and not terminal(previous.phase) then
                attempt({reason='abandoned',run=previous,map=map})
            else
                previous,map=nil,nil
            end
            return
        end
        -- Platform exit leaves the run in place. Explicit abandon retires it.
        if self.settlementRequested and not terminal(run.phase) then return end
        local reason=checkpointReason(run,previous,phase,act,floor)
        if reason then
            attempt({reason=reason,run=run,map=self.map,phase=run.phase,act=run.act,floor=run.floor})
        elseif run==previous then
            map,phase,act,floor=self.map,run.phase,run.act,run.floor
        end
    end
    local function retry(dt)
        if not pending or inCallback or self.settlementBusy then return end
        retryIn=retryIn-dt
        if retryIn>0 then return end
        if retainCheckpoint(pending,self.run,self.map) then attempt(pending) end
        observe(self.run)
    end
    local function beforeSettlement()
        local run=self.run
        if inCallback or not run or not terminal(run.phase) then return end
        -- Sending the platform signal can end this host. Try a pending clear once
        -- before sending it and keep any refusal pending while updates are live.
        if pending and clearsResume(pending) and not pending.beforeSettlement then
            pending.beforeSettlement=true
            attempt(pending)
        end
        observe(run)
        if pending and pending.run==run then pending.beforeSettlement=true end
    end
    return observe,retry,beforeSettlement
end

function M.observe(platform,endingHistory,self)
    local checkpoint,retry,beforeSettlement=checkpoints(self,platform.onRunCheckpoint)
    return function(run)
        if run and EndingHistory.finish(endingHistory,run,self.map) then
            run.endingHistoryResult=EndingHistory.read(endingHistory)
            reportClear(platform,endingHistory,run)
        end
        checkpoint(run)
    end,retry,beforeSettlement
end

local function startBlocked(self)
    return self.exitOpen or self.deckUI.visible or self.settlementRequested or self.settlementBusy
end
local function finishHistory(self,neowHistory)
    if self.run then
        local phase=self.run.phase
        NeowHistory.finish(neowHistory,self.run,(phase=='victory' or phase=='defeat')and phase or 'abandon')
    end
end
local function beginNeow(run,map,neowHistory)
    local bounded=Acts.isBounded(run)
    local history,historyReason=NeowHistory.read(neowHistory,run.character,bounded)
    if not history and bounded then history={bossCount=0,source='fresh-start'} end
    if history then
        local ok,why=Nodes.beginNeow(run,map,history);if not ok then return false,why end
        run.neowHistorySource=history.source
    else
        run.neowStatus=bounded and 'disabled' or 'unavailable'
        run.neowUnavailableReason=historyReason
    end
    return true
end

function M.selectionChanged(self,owner,refreshSelection)
    return function(changed)
            owner.exitGeneration=owner.exitGeneration+1;owner.menuGeneration=owner.menuGeneration+1
            if changed==nil then self:refresh()
            elseif changed then refreshSelection()end
        end
end

function M.closeCharacters(self,selectionChanged)
    return function(_)
            if not self.characterOpen or self.starting then return false end
            if self.characterSelection.deckOpen then
                if self.deckUI.previewInfo then return self:closeDeck()end
                self.characterSelection.deckOpen=false;selectionChanged();return true
            end
            self.characterOpen=false;self.characterSelection:clear()
            self.battleUI.reuseRetiredProjection=true
            selectionChanged();return true
        end
end

function M.selectCharacter(self,selectionChanged)
    return function(_,id)
            if not self.characterOpen or self.starting or self.disabled then return false end
            local ok,reason,changed=self.characterSelection:select(id)
            if ok then selectionChanged(changed)end
            return ok,reason
        end
end

function M.selectElement(self,selectionChanged)
    return function(_,id)
            if not self.characterOpen or self.starting or self.disabled then return false end
            local ok,reason,changed=self.characterSelection:selectElement(id)
            if ok then selectionChanged(changed)end
            return ok,reason
        end
end

function M.start(self,selectionChanged)
    return function(_,character)
            if self.easterEggOpen then return false,'easter_egg_open' end
            if self.disabled or self.starting then return false,"ui_disabled" end
            if self.motion.deathReveal then return false,"result_revealing" end
            if startBlocked(self) then return false end
            if self.mode~='menu' and self.mode~='defeat' and self.mode~='victory' then return false end
            if self.characterOpen then return false,'character_choice_open' end
            if require('abyss_game_ui_navigation').hasRun(self) then return self:requestNavigation('new') end
            self.characterOpen=true;self.characterSelection:clear();self.characterSelection.deckOpen=false
            selectionChanged()
            if character then
                for _,id in ipairs(CharacterSelect.elements)do if id==character then
                    self:selectCharacter('traveler');return self:selectElement(id)
                end end
                return self:selectCharacter(character)
            end
            return true,'character_choice'
        end
end

local function chooseSeed(self,newSeed,selection)
    if selection.seedSource=='player' then
        local rawSeed=RunSeed.player(selection.playerSeed)
        return rawSeed,nil,'player'
    end
    local explicitSeed=self.seed
    local seed=explicitSeed or newSeed()
    return RunSeed.normalize(seed),explicitSeed,explicitSeed~=nil and 'explicit' or 'clock'
end

local function bindRun(self,run,map,rawSeed,runPresentation)
    self.battleUI:setData(run.data,runPresentation)
    self.nodeUI.presentation=runPresentation
    self.deckUI:setPresentation(runPresentation)
    if self.choiceUI then self.choiceUI:close();self.choiceUI:setPresentation(runPresentation) end
    self.run,self.map,self.runSeed=run,map,rawSeed
    self.battleUI.run,self.battleUI.target=run,1
    self.mapUI.map=map
    self.nodeUI.run,self.nodeUI.map=run,map
end

function M.checkpointForResumeStore(self,callback)
    if not self.runResumeStore or type(callback)~='function' then return callback end
    return function(reason,run,map)
        -- The legacy observer also reports abandonment on settlement. Only
        -- confirmed navigation owns deletion when a resume store is injected.
        if reason=='abandoned' then return true end
        if reason=='started' and self.runRestored then return true end
        return callback(reason,run,map)
    end
end

local function acceptsResume(platform,data,run)
    local profile=platform.campaignProfile or 'full-source'
    local role=run.character or run.data.characterId or 'ironclad'
    local opts={ineffaCharacter=platform.ineffaCharacter==true}
    return run.campaign==true and run.phase=='map' and run.campaignProfile==profile
        and CharacterSelect.allowed(platform.campaignProfile or platform.characterProfile or profile,role,opts)
        and require('abyss_run_admission').accepts(data,{campaignProfile=profile,character=role,ineffaCharacter=opts.ineffaCharacter})
end

function M.restoreFromStore(self,data,presentation,platform,endingHistory)
    local store=self.runResumeStore
    if not store then return end
    local admit
    if platform.campaign==true and not platform.isDailyRun and not platform.isTrial then
        admit=function(run)return acceptsResume(platform,data,run)end
    end
    local saved=store.openRunResume(data,admit,{ineffaCharacter=platform.ineffaCharacter==true})
    if not saved.ok then return end
    local run=saved.run
    local runPresentation=require('abyss_character_presentation').prepare(presentation,run.data)
    require('abyss_achievements').attach(run,platform)
    run.endingHistory=EndingHistory.resume(endingHistory,run)
    self.runRestored,self.sessionPaused=true,true
    bindRun(self,run,saved.map,run.runSeed,runPresentation)
end

function M.beginRun(platform,data,self,newSeed,presentation,endingHistory,neowHistory,prologuePanel,owner)
    local function publishRun(run,map,rawSeed,runPresentation,explicitSeed,seedSource)
            self.characterOpen=false;owner.exitGeneration=owner.exitGeneration+1;owner.menuGeneration=owner.menuGeneration+1
            require('abyss_game_ui_navigation').retireRun(self)
            self.runRestored=false
            bindRun(self,run,map,rawSeed,runPresentation)
            self.settlementRequested, self.settlementBusy, self.settlementError = false, false, nil
            if explicitSeed~=nil then
                self.seed = type(explicitSeed)=='number' and (explicitSeed + 1) % 65536 or RunSeed.increment(rawSeed)
            end
            print("ABYSS_RUN seed=" .. rawSeed .. " source=" .. seedSource)
            if prologuePanel and not self.prologue then prologuePanel:SetVisible(false) end
            self:refresh()
            self.openingPrepared=6 -- Run published, destination rendered and native page policy applied.
            return true
    end
    return function(selection)
            -- Native entry selects the competition profile; explicit full-source
            -- hosts retain future chapters without changing same-run ownership.
            if platform.campaign == true then
                selection.experimental, selection.campaign = true, true
                selection.campaignProfile=platform.campaignProfile
                selection.ineffaCharacter=platform.ineffaCharacter==true
            end
            if not require('abyss_run_admission').accepts(data,selection)then return false,'competition_character_unavailable'end
            self.openingPrepared=1 -- Selection admitted.
            local rawSeed,explicitSeed,seedSource=chooseSeed(self,newSeed,selection)
            local run = Run.new(data,rawSeed,selection)
            require('abyss_achievements').attach(run,platform,explicitSeed)
            self.openingPrepared=2 -- Run/data constructed.
            local runPresentation = (selection.character or run.data.colorlessCards) and require("abyss_character_presentation").prepare(presentation,run.data) or presentation
            local ending=EndingHistory.begin(endingHistory,run,{seedSet=seedSource~='clock',
                isDailyRun=platform.isDailyRun or false,isTrial=platform.isTrial or false})
            run.endingUnlocked,run.endingHistory=ending.unlocked,ending
            self.openingPrepared=3 -- Presentation/history prepared.
            local context,contextReason=Run.freezeMapContext(run)
            if not context then return false,contextReason end
            local map = Map.generate(run.data,rawSeed,run.act or 1,context)
            self.openingPrepared=4 -- Frozen route generated.
            local started,why=beginNeow(run,map,neowHistory)
            if not started then return false,why end
            self.openingPrepared=5 -- Opening event prepared.
            return publishRun(run,map,rawSeed,runPresentation,explicitSeed,seedSource)
        end
end

local function openingBlocked(self)
    return self.prologue and self.prologue:covering() or self.pageReveal and self.pageReveal:covered()
end
function M.confirmCharacter(self,beginRun)
    return function(_)
            if not self.characterOpen or self.starting or self.disabled or self.exitOpen or self.characterSelection.deckOpen
                or openingBlocked(self)
                or self.settlementRequested or self.settlementBusy then return false,'character_choice_unavailable' end
            local selection,reason=self.characterSelection:confirm()
            if not selection then return false,reason end
            self.starting=true
            -- Latch before the fade and seed generation; one confirmation creates one Run.
            local function commit()
                local ok,accepted,why=pcall(beginRun,selection)
                self.starting=false
                if not ok then error(accepted)end
                return accepted,why
            end
            if self.pageReveal and self.pageReveal:usesFade()then
                local accepted=self.pageReveal:depart(commit,function()self.starting=false end)
                if not accepted then self.starting=false end
                return accepted
            end
            if self.prologue then
                self.openingPrepared=0
                local accepted=self.prologue:play(commit)
                self:refresh()
                return accepted
            end
            return commit()
        end
end

function M.advanceAct(self)
    return function()
            if self.disabled or not self.run or self.run.phase ~= 'act_transition' then return false,'act_transition_unavailable' end
            if self.exitOpen or self.deckUI.visible or self.potionUI.visible or self.battleUI.busy
                or self.settlementRequested or self.settlementBusy then return false,'ui_busy' end
            if PendingRelic.owner(self.run) then return false,'relic_choice_pending' end
            local ok, reason = Nodes.advanceAct(self.run, self.map)
            if ok then
                self.nodeUI.result, self.nodeUI.notice = nil, ''
                self.battleUI.selected, self.battleUI.target = nil, 1
                self.presentedBattle = nil
                if self.choiceUI then self.choiceUI:close() end
            else
                self.nodeUI.notice = '暂时无法前往下一幕，请重试。'
            end
            self:refresh()
            return ok, reason
        end
end

function M.settle(self,owner)
    return function(_)
            if self.easterEggOpen then return false,'easter_egg_open' end
            if self.disabled then return false,"ui_disabled" end
            if self.motion.deathReveal then return false,"result_revealing" end
            if self.characterOpen then return false, "character_choice_open" end
            if self.exitOpen then return false, "exit_open" end
            if self.deckUI.visible then return false, "deck_open" end
            if self.mode ~= "victory" and self.mode ~= "defeat" then return false, "not_result" end
            return owner.requestSettlement(self.mode == "victory")
        end
end

function M.requestSettlement(self,platform,neowHistory,owner,beforeSettlement)
    return function(victory)
            if self.disabled then return false,"ui_disabled" end
            if self.motion.deathReveal or self.run and self.run.phase == "defeat" and self.battleUI.busy then return false,"result_revealing" end
            if self.settlementRequested or self.settlementBusy then return false, "settlement_already_requested" end
            if type(platform.settle) ~= "function" then
                self.exitError = self.exitOpen == true
                self:refresh()
                return false, "settlement_unavailable"
            end
            self.settlementBusy = true
            beforeSettlement()
            if self.disabled then self.settlementBusy=false;return false,'ui_disabled' end
            local called, accepted = pcall(platform.settle, victory)
            self.settlementBusy = false
            if not called or accepted == false then
                self.settlementError, self.motion.shake = true, 0
                self.exitError = self.exitOpen == true
                self:refresh()
                return false, "settlement_request_failed"
            end
            self.settlementRequested, self.settlementError, self.exitError = true, nil, nil
            if self.prologue then self.prologue:cancel() end
            finishHistory(self,neowHistory)
            owner.exitGeneration = owner.exitGeneration + 1
            self:refresh()
            return true, "settlement_requested"
        end
end

return M

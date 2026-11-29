import {beforeHotfixDeckVisibility,beforeCurrentDeckVisibility} from './hotfix-deck-visibility-source.mjs';
import assert from 'node:assert/strict';
import {beforeCurrentHotfixChoiceRetry,beforeHotfixChoiceRetry,beforeHotfixDeckOpeningPublication} from './hotfix-choice-retry-source.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {beforeCurrentHotfixFeedbackPublication,beforeHotfixFeedbackPublication} from './hotfix-feedback-publication-source.mjs';

// The current retirement owners have different bytes from the reviewed replay.
// Restore only the exact predecessor without changing the original receipts.
const retirementSources=Object.freeze({
 "src/lua/abyss_node_ui.lua": {
  "before": {
   "sha256": "cebee495d15a561758bdc28b11e40a01eb9b7b2bb052bf872f72d77de993d12e",
   "gitBlob": "1fa5e7e6f78663362a8171d21186ffc9eb9575ab"
  },
  "after": {
   "sha256": "333959f1c86234395322ae3f427c581215f5c72284281770a1687555c520634e",
   "gitBlob": "bd493e4fad88df893c7b6d833334a6257e0e66ea"
  },
  "hunks": [
   {
    "at": 70,
    "before": "function M.new(root, run, map, presentation, clickEvent, onChange, options)\n    local ctx = {root=root,run=run,map=map,presentation=presentation,clickEvent=clickEvent,onChange=onChange,options=options}\n    ctx.options = ctx.options or {}",
    "after": "function M.new(root, run, map, presentation, clickEvent, onChange, options)\n    local ctx = {root=root,clickEvent=clickEvent,onChange=onChange,options=options}\n    ctx.options = ctx.options or {}"
   },
   {
    "at": 75,
    "before": "\n    ctx.self = { root = ctx.root, run = ctx.run, map = ctx.map, presentation = ctx.presentation or {},\n        visible = ctx.run ~= nil and ctx.map ~= nil, page = 1, relicPage = 1, mode = \"main\", actions = {}, notice = \"\" }\n",
    "after": "\n    ctx.self = { root = ctx.root, run = run, map = map, presentation = presentation or {},\n        visible = run ~= nil and map ~= nil, page = 1, relicPage = 1, mode = \"main\", actions = {}, notice = \"\" }\n"
   }
  ]
 },
 "src/lua/abyss_shop_selection.lua": {
  "before": {
   "sha256": "f38a881c9752a3f79227aa152fdeb191708a258c3927595684504bbba145c538",
   "gitBlob": "761696e131eab692e284feebe20a5bead2860c11"
  },
  "after": {
   "sha256": "6a7bfd7854b7323f0b01dbf3d8c5983756103f6b1d7ff6a57cda61c1774d2d93",
   "gitBlob": "cd00c18d54c5d7e7f4d607ba2974764737e9dfdc"
  },
  "hunks": [
   {
    "at": 72,
    "before": "function M.new(owner, root, options)\n    local state = { entries = {}, scales = {} }\n    local retry = {}",
    "after": "function M.new(owner, root, options)\n    local state = { entries = {}, scales = {}, revision = 0 }\n    local retry = {}"
   },
   {
    "at": 97,
    "before": "    end\n    function state:begin()\n        if self.resetOutside then self.resetOutside() end",
    "after": "    end\n    function state:retire()\n        self.revision=self.revision+1\n        self.entries={}\n        self:clear()\n    end\n    function state:begin()\n        self.revision=self.revision+1\n        if self.resetOutside then self.resetOutside() end"
   },
   {
    "at": 113,
    "before": "    end\n    function state:bind(key, category, slot, handler, name, description, enabled, reason)",
    "after": "    end\n    local function callbacks(key,identity)\n        local revision=state.revision\n        local function ownsQuote()\n            local quote=state.entries[key]\n            return revision==state.revision and quote and quote.identity==identity and observe(quote)\n        end\n        return function()\n            if not ownsQuote() then return false, 'stale_action' end\n            local q=state.entries[key]\n            if q.purchasable and owner.run.gold<q.price then return false,'insufficient_gold' end\n            if q.category=='potions' and not mobile() then\n                state.selected = nil\n                return q.handler()\n            end\n            if q.category~='potions' and state.selected and state.selected.key==key then\n                state.selected = nil\n            else\n                state.selected = q\n            end\n            owner.notice=not q.purchasable and q.reason or ''\n            owner:render()\n            return true\n        end, ownsQuote\n    end\n    function state:bind(key, category, slot, handler, name, description, enabled, reason)"
   },
   {
    "at": 140,
    "before": "        local offer = flow[category][slot]\n        local q = {key=key,category=category,slot=slot,offer=offer,id=offer.id,price=offer.price,\n            upgraded=offer.upgraded,run=owner.run,map=owner.map,flow=flow,\n            handler=handler,name=name,description=description,purchasable=enabled,reason=reason}\n        self.entries[key] = q\n        return function()\n            if self.entries[key]~=q or not observe(q) then return false, 'stale_action' end\n            if enabled and owner.run.gold<q.price then return false,'insufficient_gold' end\n            if category=='potions' and not mobile() then\n                self.selected = nil\n                return q.handler()\n            end\n            if category~='potions' and self.selected and self.selected.key==key then\n                self.selected = nil\n            else\n                self.selected = q\n            end\n            owner.notice=not enabled and reason or ''\n            owner:render()\n            return true\n        end, function() return self.entries[key]==q and observe(q) end\n    end",
    "after": "        local offer = flow[category][slot]\n        local identity={}\n        self.entries[key]={key=key,category=category,slot=slot,offer=offer,id=offer.id,price=offer.price,\n            upgraded=offer.upgraded,run=owner.run,map=owner.map,flow=flow,\n            handler=handler,name=name,description=description,purchasable=enabled,reason=reason,identity=identity}\n        return callbacks(key,identity)\n    end"
   },
   {
    "at": 151,
    "before": "        if not q or q.offer ~= selected.offer or q.price ~= selected.price then self.selected = nil; return end\n        local function buy()\n            if self.selected ~= selected or not observe(selected) then return false,'stale_action' end\n            if not q.purchasable then return false,'unavailable_action' end\n            self.selected = nil\n            return q.handler()\n        end\n        return '取消选择', q.purchasable and ('购买 · ' .. integer(selected.price)) or '暂不可购买', q.purchasable, buy, nil,\n            function() return self.selected == selected and observe(selected) end\n    end",
    "after": "        if not q or q.offer ~= selected.offer or q.price ~= selected.price then self.selected = nil; return end\n        local revision,key,identity=self.revision,selected.key,selected.identity\n        local function ownsSelection()\n            local choice=self.selected\n            return revision==self.revision and choice and choice.identity==identity and observe(choice)\n        end\n        local function buy()\n            if not ownsSelection() then return false,'stale_action' end\n            local quote=self.entries[key]\n            if not quote.purchasable then return false,'unavailable_action' end\n            self.selected = nil\n            return quote.handler()\n        end\n        return '取消选择', q.purchasable and ('购买 · ' .. integer(selected.price)) or '暂不可购买', q.purchasable, buy, nil, ownsSelection\n    end"
   },
   {
    "at": 234,
    "before": "        local detail=q and q.category~='cards' and q or nil\n        if self.repaint or self.retryDetail or detail~=self.paintedDetail then\n            self.retryDetail=not paintDetail(detail)\n            self.paintedDetail=detail\n        end",
    "after": "        local detail=q and q.category~='cards' and q or nil\n        -- The paint cache tracks the quote identity without owning its run.\n        local identity=detail and detail.identity\n        if self.repaint or self.retryDetail or identity~=self.paintedDetailIdentity then\n            self.retryDetail=not paintDetail(detail)\n            self.paintedDetailIdentity=identity\n        end"
   }
  ]
 },
 "tests/shop-entry.test.mjs": {
  "before": {
   "sha256": "3b687d1afb6ee83dc7103bc4c074e990a748a96ef55c4cba326498a5ed2d1919",
   "gitBlob": "42e5fbc877a7fba6c24fe42ae9990505700c14a1"
  },
  "after": {
   "sha256": "3e7fa4c2955057269b5615263623514f6e6155744184343bafd21eff13466454",
   "gitBlob": "922d6d4c5a9665c2822ea4ccebc506a135060ac9"
  },
  "hunks": [
   {
    "at": 8,
    "before": "",
    "after": "\ntest('retiring a run releases staged and open shop quotes',()=>{\n const result=runLua('tests/lua/support/hotfix_aud08_shop_retirement.lua');\n assert.equal(result.status,0,result.stdout+result.stderr);\n assert.match(result.stdout,/AUD08_SHOP_RETIREMENT_PASS/);\n});\n"
   }
  ]
 },
 "src/lua/abyss_game_ui_input.lua": {
  "before": {
   "sha256": "fd999a08f6fa48fab50083e1999633e5c7eecd11d9032556de695bd0c8678d1f",
   "gitBlob": "5bec5f194bba6b1548ebd34c7682de5e2b294725"
  },
  "after": {
   "sha256": "54efdf08e2788b4443157844eddf30ca0293804b742cdba6590811c3abad935d",
   "gitBlob": "55a26b72eb58fd78956405c96fe4a2f0708ffd30"
  },
  "hunks": [
   {
    "at": 30,
    "before": "\nlocal function mapReturnIdentity(self)\n    local map,run=self.map or {},self.run or {}\n    return {map=self.map,mapAct=map.act,mapFloor=map.floor,mapNode=map.currentNodeId,mapSignature=map.sourceSignature,\n        runAct=run.act,phase=run.phase,roomGeneration=run.roomGeneration,mode=self.mode,routeOpen=self.routeOpen==true,\n        choiceGeneration=self.choiceUI and self.choiceUI.generation}\nend",
    "after": "\nlocal weakValues={__mode='v'}\nlocal function mapReturnIdentity(self)\n    local map,run=self.map or {},self.run or {}\n    return setmetatable({map=self.map,mapAct=map.act,mapFloor=map.floor,mapNode=map.currentNodeId,mapSignature=map.sourceSignature,\n        runAct=run.act,phase=run.phase,roomGeneration=run.roomGeneration,mode=self.mode,routeOpen=self.routeOpen==true,\n        choiceGeneration=self.choiceUI and self.choiceUI.generation},weakValues)\nend"
   },
   {
    "at": 62,
    "before": "    if not (run and slot) then return nil end\n    return {inventory=run.potions,id=run.potions[slot],phase=run.phase}\nend",
    "after": "    if not (run and slot) then return nil end\n    return setmetatable({inventory=run.potions,id=run.potions[slot],phase=run.phase},weakValues)\nend"
   },
   {
    "at": 71,
    "before": "    return token and event and token.touch~=event.touchId and token or nil\nend",
    "after": "    return token and event and token.touch~=event.touchId and token or nil\nend\n\n-- A native press with no matching release must not own a retired run.\nlocal function commandOwners(run)\n    return setmetatable({run=run,pending=run and run.pendingCombatRewards},weakValues)\nend"
   },
   {
    "at": 163,
    "before": "                return not rewardAction or token.menuGeneration==owner.menuGeneration\n                    and token.pending==self.run.pendingCombatRewards and token.rewardGeneration==self.rewardReturnGeneration\n            end\n            local function current(token)\n                return token and token.generation == owner.exitGeneration and token.run == self.run\n                    and (not utilityAction or token.deckGeneration==self.deckUI.generation and token.mode==self.mode",
    "after": "                return not rewardAction or token.menuGeneration==owner.menuGeneration\n                    and token.owners.pending==self.run.pendingCombatRewards and token.rewardGeneration==self.rewardReturnGeneration\n            end\n            local function current(token)\n                return token and token.generation == owner.exitGeneration and token.owners.run == self.run\n                    and (not utilityAction or token.deckGeneration==self.deckUI.generation and token.mode==self.mode"
   },
   {
    "at": 185,
    "before": "                    observed, held, released = true, nil, nil\n                    if available() then held = {generation=owner.exitGeneration,menuGeneration=owner.menuGeneration,run=self.run,touch=touch(event),\n                        deckGeneration=self.deckUI.generation,potionGeneration=self.potionUI.generation,mode=self.mode,\n                        pending=self.run and self.run.pendingCombatRewards,rewardGeneration=self.rewardReturnGeneration,\n                        potion=potionPointer(self.run,potionSlot),",
    "after": "                    observed, held, released = true, nil, nil\n                    if available() then held = {generation=owner.exitGeneration,menuGeneration=owner.menuGeneration,touch=touch(event),\n                        deckGeneration=self.deckUI.generation,potionGeneration=self.potionUI.generation,mode=self.mode,\n                        owners=commandOwners(self.run),rewardGeneration=self.rewardReturnGeneration,\n                        potion=potionPointer(self.run,potionSlot),"
   }
  ]
 },
 "src/lua/abyss_game_ui_lifecycle.lua": {
  "before": {
   "sha256": "d36aedae1fe451f123b14793a43f2ee340b535ee836006905f92e28bc70ecbf8",
   "gitBlob": "2d8e999647c0a2fb6c499a4a5f0ee8ef1154a93b"
  },
  "after": {
   "sha256": "22a3780b3bff7bb781cb2645a0fea97b37d744d59077946df0bef4df4273ecd2",
   "gitBlob": "165aae3dade496acf716c30d0157fdf935274978"
  },
  "hunks": [
   {
    "at": 45,
    "before": "\nlocal function updatePrepared(self,platform,dt)\n    PageReveal.registerSource(platform,'nodePanel');self.nodeUI:update(dt)\n    PageReveal.registerSource(platform,'deckPanel');self.deckUI:update(dt)\n    if self.choiceUI and self.choiceUI.visible then",
    "after": "\nlocal function updateDeck(self,platform,dt)\n    PageReveal.registerSource(platform,'deckPanel')\n    self.deckUI:update(dt)\nend\nlocal function updatePrepared(self,platform,dt)\n    PageReveal.registerSource(platform,'nodePanel');self.nodeUI:update(dt)\n    updateDeck(self,platform,dt)\n    if self.choiceUI and self.choiceUI.visible then"
   },
   {
    "at": 61,
    "before": "    local page=reveal.intent and reveal.intent.page\n    PageReveal.registerSource(platform,page)\n    if page=='nodePanel' then self.nodeUI:prepare(dt)\n    elseif page=='deckPanel' then self.deckUI:update(dt)\n    elseif page=='choicePanel' and self.choiceUI then self.choiceUI:update(dt)\n    elseif page=='mapPanel' then self.mapUI:update(dt) end\n    return true",
    "after": "    local page=reveal.intent and reveal.intent.page\n    if page=='deckPanel' then updateDeck(self,platform,dt);return true end\n    PageReveal.registerSource(platform,page)\n    if page=='nodePanel' then self.nodeUI:prepare(dt)\n    elseif page=='choicePanel' and self.choiceUI then self.choiceUI:update(dt)\n    elseif page=='mapPanel' then self.mapUI:update(dt) end\n    return true\nend\nlocal function updateModal(self,platform,dt)\n    -- Route preview pauses the run while its deck may still be preparing.\n    if self.routeOpen and not self.menuOpen and not self.settlementBusy and not self.settlementRequested and self.deckUI.visible then\n        updateDeck(self,platform,dt)\n    end\n    return true"
   },
   {
    "at": 116,
    "before": "            if platform.cardBrowsePreview then platform.cardBrowsePreview.cancelIfBlocked() end\n            if self.exitOpen or self.settlementBusy then return true end\n            if updateSuspended(self,dt) then return true end",
    "after": "            if platform.cardBrowsePreview then platform.cardBrowsePreview.cancelIfBlocked() end\n            if self.exitOpen or self.settlementBusy then return updateModal(self,platform,dt) end\n            if updateSuspended(self,dt) then return true end"
   }
  ]
 },
 "src/lua/abyss_game_ui_navigation.lua": {
  "before": {
   "sha256": "89c0b1d90b00e97ca6bfaa5cffc13c7317064017e86da285d6792e56e726d477",
   "gitBlob": "a98e73313e33629917ca535933d35a79d91a287f"
  },
  "after": {
   "sha256": "5284537778612176f6f9c41b52f10a7745819f648d9b5b3c3a35ed1e72bdeaef",
   "gitBlob": "bb167ee22d979b9e6f65e9730877d8ce4abd606c"
  },
  "hunks": [
   {
    "at": 116,
    "before": "end\nfunction M.install(self,owner,neowHistory)",
    "after": "end\n\nfunction M.retireRun(self)\n    local battle=self.battleUI\n    battle.feedback:cancel() -- Completion still needs the old run and battle.\n    if not self.run then return end\n    battle.feedbackRun,battle.feedbackBattle,battle.feedbackLast=nil,nil,nil\n    battle.run,battle.reuseRetiredProjection=nil,true\n    self.run,self.map,self.runSeed,self.presentedBattle=nil,nil,nil,nil\n    self.nodeUI:retireRun()\n    self.mapUI:retireMap()\nend\n\nfunction M.install(self,owner,neowHistory)"
   },
   {
    "at": 152,
    "before": "        local action=self.navigationAction\n        NeowHistory.finish(neowHistory,self.run,'abandon')\n        local battle=self.battleUI\n        battle.feedback:cancel() -- Completion still needs the old Run and battle.\n        battle.feedbackRun,battle.feedbackBattle,battle.feedbackLast=nil,nil,nil\n        battle.reuseRetiredProjection=true\n        self.battleUI.run,self.nodeUI.run,self.nodeUI.map,self.mapUI.map=nil,nil,nil,nil\n        self.nodeUI.result,self.nodeUI.notice=nil,''\n        self.run,self.map,self.runSeed,self.presentedBattle=nil,nil,nil,nil\n        self.sessionPaused=false",
    "after": "        local action=self.navigationAction\n        dismiss(self,owner) -- Consume confirmation before native cleanup can reenter.\n        NeowHistory.finish(neowHistory,self.run,'abandon')\n        M.retireRun(self)\n        self.sessionPaused=false"
   },
   {
    "at": 158,
    "before": "        self.deckUI:close();self.potionUI:close()\n        dismiss(self,owner)\n        if action=='new' then return self:start() end",
    "after": "        self.deckUI:close();self.potionUI:close()\n        if action=='new' then return self:start() end"
   }
  ]
 },
 "src/lua/abyss_game_ui_run.lua": {
  "before": {
   "sha256": "f3c8eaa469286f2f2fca4972380058842e46f2eb5486f6691f416db62815c32d",
   "gitBlob": "0a734ed880bc7afebb5c9fc182051b5a3a394b4b"
  },
  "after": {
   "sha256": "c9856c97ba5955e6c50d12a70f99d7e925d32f365be970b83c0a15fb862434eb",
   "gitBlob": "a17e4a3231f6a5114dfe7c55e63f49e8b93ab0ea"
  },
  "hunks": [
   {
    "at": 94,
    "before": "            self.characterOpen=false;owner.exitGeneration=owner.exitGeneration+1;owner.menuGeneration=owner.menuGeneration+1\n            self.battleUI.feedback:cancel()\n            self.battleUI:setData(run.data,runPresentation)",
    "after": "            self.characterOpen=false;owner.exitGeneration=owner.exitGeneration+1;owner.menuGeneration=owner.menuGeneration+1\n            require('abyss_game_ui_navigation').retireRun(self)\n            self.battleUI:setData(run.data,runPresentation)"
   }
  ]
 },
 "src/lua/abyss_game_ui_view.lua": {
  "before": {
   "sha256": "400e304605ba82da9899cf8693c668a7a67a51918314e6b3c38ba81eb1b3984c",
   "gitBlob": "0b134ddec42895993557ce216decfb6698b949cd"
  },
  "after": {
   "sha256": "468a13245874d742d5e43cac5c7caf2146af715c0e10d0a8c1e8c16f9932d191",
   "gitBlob": "d04a14c2c469e353d2c6eca9cd54d8708ef59268"
  },
  "hunks": [
   {
    "at": 316,
    "before": "    local syncNative=nativePageLifecycle==true and NativePages.new(child,self) or nil\n    local coveredMapRun,coveredDeckBattle\n    local visibilityPass=0",
    "after": "    local syncNative=nativePageLifecycle==true and NativePages.new(child,self) or nil\n    local coveredDeckBattle\n    local visibilityPass=0"
   },
   {
    "at": 324,
    "before": "        end\n        local returningFromDeck=coveredMapRun~=nil and coveredMapRun==run\n        coveredMapRun=onMap and deckOpen and run or nil\n        self.mapUI:setVisible(onMap and not deckOpen and not blocked,onMap,returningFromDeck,true)\n        child(\"mapPanel\"):SetVisible(onMap)",
    "after": "        end\n        self.mapUI:setVisible(onMap and not deckOpen and not blocked,onMap,true,true)\n        if self.sessionPaused and self.mapUI.navigationEnabled then self.mapUI:setNavigationEnabled(false) end\n        child(\"mapPanel\"):SetVisible(onMap)"
   },
   {
    "at": 492,
    "before": "    self.mapUI.map = self.map\n    self.mapUI:setVisible(true,false,false,true)\n    self.mapUI:setNavigationEnabled(false)",
    "after": "    self.mapUI.map = self.map\n    self.mapUI:setVisible(true,false,true,true)\n    self.mapUI:setNavigationEnabled(false)"
   }
  ]
 },
 "src/lua/abyss_map_ui.lua": {
  "before": {
   "sha256": "10d2832ac7d8a7d0f097d2c2edff5743e421adb48848c6af1da7018076c64a79",
   "gitBlob": "575e04edf43182521b7c349f907b98382a2ebb38"
  },
  "after": {
   "sha256": "dfbcf558252edfdbe4e7d9403985846ec68437249d3d572adec1c3d10e53d250",
   "gitBlob": "ab2d2cc5339258d0b73bf4f980d9346702436e20"
  },
  "hunks": [
   {
    "at": 748,
    "before": "            cancelDrag()\n            -- A covering deck already gates all map input and retains the map's\n            -- drawing. Repaint the navigation state when the map is uncovered.\n            if retainBackdrop and not self.visible then self.navigationEnabled=false;return end\n        end",
    "after": "            cancelDrag()\n            -- Hidden maps and retained backdrops repaint when shown again.\n            if not self.visible and (retainBackdrop or not root.visible) then\n                self.navigationEnabled=false\n                return\n            end\n        end"
   },
   {
    "at": 772,
    "before": "        if visible and not (retainPosition and atPaintedPosition()) then self:focusCurrent(false, renderByHost) end\n    end",
    "after": "        if visible and not (retainPosition and atPaintedPosition()) then self:focusCurrent(false, renderByHost) end\n    end\n    function self.retireMap(_)\n        self:setVisible(false)\n        self.map,self.observedMap,self.observedContext=nil,nil,nil\n        self.observedNodeId,self.observedFloor,self.entryError=nil,nil,nil\n        self.navigationEnabled,self.slots,self.breathing,self.activeFx=false,{},{},{}\n    end"
   }
  ]
 },
 "src/lua/abyss_node_ui_lifecycle.lua": {
  "before": {
   "sha256": "d38538f5605b6139682b177ae6a399c153bb87cf16c985e36ecfc4038e342844",
   "gitBlob": "8dcb7f62b8c7bf667f376f7251171b419cd9683e"
  },
  "after": {
   "sha256": "7b8170a1edaa2e7f59a429948fb742251ee4d75ba24f6b49a1788197f6904365",
   "gitBlob": "84841ed8510ae854b2b175160bd2f6d763e57089"
  },
  "hunks": [
   {
    "at": 111,
    "before": "        ctx.root:SetVisible(value or retainPage==true)\n    end",
    "after": "        ctx.root:SetVisible(value or retainPage==true)\n    end\n\n    function ctx.self:retireRun()\n        ctx.retireMatch()\n        self.visible=false\n        self.run,self.map,self.renderRun,self.renderMap=nil,nil,nil,nil\n        self:setVisible(false)\n        self.view,self.result,self.nodeId,self.actions,self.notice=nil,nil,nil,{},''\n        self.pendingOwner,self.rareCampFlow,self.upgradeRows,self.removeRows=nil,nil,nil,nil\n        ctx.eventCards,ctx.inspectCards,ctx.shopNotification=nil,{},nil\n        self.merchantRun,self.merchantNode=nil,nil\n        ctx.shopRun,ctx.shopMap,ctx.shopId=nil,nil,nil\n        ctx.cancelShop(true)\n    end"
   }
  ]
 },
 "src/lua/abyss_node_ui_shop.lua": {
  "before": {
   "sha256": "5caa732e57e0877b5bf97ed0fa36c0143f09a6b6c634b0f7b7981435f1754642",
   "gitBlob": "0df64839b526769aa6a8c14e788d8a2e7dec699e"
  },
  "after": {
   "sha256": "88fe57cf8d3e5c98b4d6556343ba10d11e93d780915b2f071c33ded45c8bf866",
   "gitBlob": "714f6a26fc3ce61efd846657c696aef7b1453f05"
  },
  "hunks": [
   {
    "at": 125,
    "before": "        resetShelfPosition()\n        if reset then ctx.self.shopOpen = false;ctx.invalidateShopVisuals() end\n        alpha = ctx.self.shopOpen and .85 or 0",
    "after": "        resetShelfPosition()\n        if reset then\n            ctx.self.shopOpen=false\n            ctx.shopSelection:retire()\n            ctx.invalidateShopVisuals()\n        end\n        alpha = ctx.self.shopOpen and .85 or 0"
   }
  ]
 },
 "tests/map-menu-return.test.mjs": {
  "before": {
   "sha256": "6155245cb250b837a5def3a030508c70788e5cd61f84c6366ea962065f85c1cc",
   "gitBlob": "bb050336eab586dc15020879d9e052f2dea9739f"
  },
  "after": {
   "sha256": "d5e486e0b9e3324b347db96c651f6e8a91725e6d1c493f8b728d467128753b54",
   "gitBlob": "f1a94fc57ca684c81564575c1d1ae5b2cee88223"
  },
  "hunks": [
   {
    "at": 9,
    "before": "",
    "after": "\nfor(const [fixture, marker] of [\n ['hotfix_aud01_route_deck', /AUD01_ROUTE_DECK_PASS/],\n ['hotfix_aud06_hidden_map', /AUD06_HIDDEN_MAP_PASS/],\n ['hotfix_aud07_map_position', /AUD07_MAP_POSITION_PASS/],\n ['hotfix_aud08_run_retirement', /AUD08_RUN_RETIREMENT_PASS/],\n ['hotfix_match_retirement', /MATCH_RETRY_RETIREMENT_PASS/],\n])test(`map Host regression: ${fixture}`,()=>{\n const result=runLua(`tests/lua/support/${fixture}.lua`);\n assert.equal(result.status,0,result.stdout+result.stderr);\n assert.match(result.stdout,marker);\n});\n"
   }
  ]
 },
 "tests/helpers/replay-reviewed-selection.mjs": {
  "before": {
   "sha256": "52902c9c8e8e52b09bca45791eda6e65f28431705794bd95a71c5533e3dcf9ac",
   "gitBlob": "848b8df682a4f9fb8cbca344796d3834b5f72ee2"
  },
  "after": {
   "sha256": "11050a9a7a6e5745e79a47812a5bca202bb72ffb299bcc2513909d7fb1cdca5d",
   "gitBlob": "d1d2fc39ca847a6335c0bfdfe74b8d89c28091b5"
  },
  "hunks": [
   {
    "at": 12,
    "before": "import {readCurrentNeowSource} from './hotfix-neow-render-source.mjs';\nimport {uiEntranceOwns} from './ui-entrance-source.mjs';",
    "after": "import {readCurrentNeowSource} from './hotfix-neow-render-source.mjs';\nimport {readCurrentRetirementSource} from './hotfix-retirement-source.mjs';\nimport {uiEntranceOwns} from './ui-entrance-source.mjs';"
   },
   {
    "at": 31,
    "before": "export function readSelectionProductionOwners(read,readOwner){\n read=readCurrentNeowSource(read);\n const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead(read,(path,raw)=>{",
    "after": "export function readSelectionProductionOwners(read,readOwner){\n read=readCurrentNeowSource(readCurrentRetirementSource(read));\n const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead(read,(path,raw)=>{"
   }
  ]
 },
 "src/lua/abyss_match_event_ui.lua": {
  "before": {
   "sha256": "8a6c7a9ffafa96bf0972ac1685f01db38267b111822f6f54d33bc15b1e450f42",
   "gitBlob": "740d636c1ebf337e82c4e3b43be82287b48b57c0"
  },
  "after": {
   "sha256": "4da4c26d8eb5c17571ce85602342d7d7ce793d495094cace76a247eafaae016d",
   "gitBlob": "61b19f1d977e7269b5cab6307f0acdeff408a3de"
  },
  "hunks": [
   {
    "at": 81,
    "before": " end\n function ctx.resetMatch()\n  ctx.matchEpoch=ctx.matchEpoch+1\n  ctx.matchClock,ctx.matchRetry=nil,nil\n  local picker=ctx.child('pickerView');local grid=picker:GetChild('forgeGrid')",
    "after": " end\n function ctx.retireMatch()\n  ctx.matchEpoch=ctx.matchEpoch+1\n  ctx.matchClock,ctx.matchRetry=nil,nil\n end\n function ctx.resetMatch()\n  ctx.retireMatch()\n  local picker=ctx.child('pickerView');local grid=picker:GetChild('forgeGrid')"
   },
   {
    "at": 101,
    "before": " local function submit(choice,token,clock)\n  ctx.matchRetry=nil\n  local accepted,why=ctx.commit('chooseEvent',choice,function()return '留影牌局 · 剩余 '..ctx.self.run.nodeFlow.event.attemptsLeft..' 次机会'end,token)\n  if not accepted then\n   -- A rejected transaction retains the pair. Never retry every frame or",
    "after": " local function submit(choice,token,clock)\n  local epoch=ctx.matchEpoch\n  ctx.matchRetry=nil\n  local accepted,why=ctx.commit('chooseEvent',choice,function()return '留影牌局 · 剩余 '..ctx.self.run.nodeFlow.event.attemptsLeft..' 次机会'end,token)\n  if not accepted and ctx.matchEpoch==epoch and ctx.self.run==clock.run then\n   -- A rejected transaction retains the pair. Never retry every frame or"
   }
  ]
 }
});

// #1106 owns the deck HUD before the retirement-era bytes enter older proofs.
const hudDeckSources=Object.freeze({
 "src/lua/abyss_game_ui_input.lua": {
  "before": {
   "sha256": "54efdf08e2788b4443157844eddf30ca0293804b742cdba6590811c3abad935d",
   "gitBlob": "55a26b72eb58fd78956405c96fe4a2f0708ffd30"
  },
  "after": {
   "sha256": "e5f13b298ad22ccba40480affdc92d4397d140660cc1170e29ae16f229e74094",
   "gitBlob": "e11a8ed65d9028ac8035630d3547fefadd9c4452"
  },
  "hunks": [
   {
    "at": 5,
    "before": "local Navigation=require('abyss_game_ui_navigation')\nlocal M = {}",
    "after": "local Navigation=require('abyss_game_ui_navigation')\nlocal RunHud=require('abyss_run_hud')\nlocal M = {}"
   },
   {
    "at": 39,
    "before": "\nlocal function sameMapReturn(self,token)\n    if not token then return false end\n    local current=mapReturnIdentity(self)\n    for key,value in pairs(current)do if token[key]~=value then return false end end",
    "after": "\nlocal function sameIdentity(token,current)\n    for key,value in pairs(current)do if token[key]~=value then return false end end"
   },
   {
    "at": 43,
    "before": "    return true\nend",
    "after": "    return true\nend\n\nlocal function sameMapReturn(self,token)\n    return token~=nil and sameIdentity(token,mapReturnIdentity(self))\nend"
   },
   {
    "at": 81,
    "before": "\nfunction M.bindCommand(platform,self,canManagePotions,clickEvent,owner)\n    return function(box, kind, action, enabled, potionSlot)\n            local hit = kind=='run_dismiss' and box or box:GetChild(\"hit\")",
    "after": "\nlocal function bindDeckEntry(platform,self,box,clickEvent,owner,action,visible)\n    local hit=box:GetChild('hit')\n    local cursor=platform.cursorEvents or {}\n    local gesture,observedTouch\n    local function touch(event) return event and event.touchId end\n    local function available()\n        return visible() and not self.disabled and not RunHud.blocked(self) and not Pointer.blocked(platform)\n    end\n    local function current(token)\n        return token.context and token.menuGeneration==owner.menuGeneration\n            and token.choiceGeneration==self.choiceUI.generation\n            and sameIdentity(token.context,platform.hudInputContext())\n    end\n    if cursor.CursorDown and cursor.CursorUp then\n        hit:AddCursorEventListener(cursor.CursorDown,function(event)\n            local id=touch(event)\n            if gesture and not gesture.released and gesture.touch~=id and current(gesture) then return end\n            observedTouch=observedTouch or id~=nil\n            -- A missing release must not retain the previous run or room.\n            gesture={touch=id,menuGeneration=owner.menuGeneration,choiceGeneration=self.choiceUI.generation,\n                context=available() and setmetatable(platform.hudInputContext(),weakValues)}\n        end)\n        hit:AddCursorEventListener(cursor.CursorUp,function(event)\n            if gesture and gesture.touch==touch(event) then\n                gesture.released=true\n                if not available() or not current(gesture) then gesture.context=nil end\n            end\n        end)\n        for _, name in pairs({cursor.CursorExit,cursor.CursorEndDrag}) do\n            hit:AddCursorEventListener(name,function(event)\n                if gesture and (not event or gesture.touch==touch(event)) then gesture.context=nil end\n            end)\n        end\n    end\n    hit:AddCursorEventListener(clickEvent,function(event)\n        local id=touch(event)\n        if gesture and gesture.touch==id then\n            local token=gesture;gesture=nil\n            if not token.released or not current(token) then return false end\n        elseif observedTouch and id~=nil then\n            -- A lone Click after a touch sequence may be a delayed release.\n            return false\n        end\n        if not available() or Pointer.dragged(event,8) then return false end\n        return action()\n    end)\nend\n\nfunction M.bindCommand(platform,self,canManagePotions,clickEvent,owner)\n    local function bind(box, kind, action, enabled, potionSlot)\n            local hit = kind=='run_dismiss' and box or box:GetChild(\"hit\")"
   },
   {
    "at": 278,
    "before": "        end\nend",
    "after": "        end\n    return function(box,kind,action,enabled,potionSlot)\n        if kind=='deckHud' then return bindDeckEntry(platform,self,box,clickEvent,owner,action,enabled) end\n        return bind(box,kind,action,enabled,potionSlot)\n    end\nend"
   },
   {
    "at": 285,
    "before": "function M.installUtilities(self,child,clickEvent,inCombat,exitPanel,runMenu)\n    child(\"deckEntry\"):GetChild(\"open\"):GetChild(\"hit\"):AddCursorEventListener(clickEvent, function() return self:openDeck() end)\n    child(\"relicEntry\"):GetChild(\"open\"):GetChild(\"hit\"):AddCursorEventListener(clickEvent, function() return self:openRelics() end)",
    "after": "function M.installUtilities(self,child,clickEvent,inCombat,exitPanel,runMenu)\n    child(\"relicEntry\"):GetChild(\"open\"):GetChild(\"hit\"):AddCursorEventListener(clickEvent, function() return self:openRelics() end)"
   },
   {
    "at": 301,
    "before": "function M.installMenu(self,child,clickEvent,resourceHint,bindCommand,start,settlement,exitEntry,exitPanel)\n    for _,entry in ipairs({{'battlePanel','battle'},{'mapPanel','map'}})do",
    "after": "function M.installMenu(self,child,clickEvent,resourceHint,bindCommand,start,settlement,exitEntry,exitPanel)\n    local deckEntry=child('deckEntry')\n    bindCommand(deckEntry:GetChild('open'),'deckHud',function()return self:openDeck()end,function()return deckEntry.visible end)\n    for _,entry in ipairs({{'battlePanel','battle'},{'mapPanel','map'}})do"
   }
  ]
 },
 "tests/game-ui.test.mjs": {
  "before": {
   "sha256": "ecbe981a380eba08ee70d944bfd617c07d62de1fb707edad1a11ad18615f2887",
   "gitBlob": "fd45d3ddb09a43d7ea1fdd79b730dd2ccbf401bf"
  },
  "after": {
   "sha256": "8f77dde30a7058481e7eb4f792cb9f1160d707b59c66242be99e899895b06369",
   "gitBlob": "be6a8cd41834600edf51878a0ee00deae9007292"
  },
  "hunks": [
   {
    "at": 12,
    "before": "  assert.match(result.stdout, /AUD08_PILE_BOOKMARK_PASS/);\n});",
    "after": "  assert.match(result.stdout, /AUD08_PILE_BOOKMARK_PASS/);\n});\n\ntest('deck HUD rejects stale native touches across ownership changes', () => {\n  const result = runLua('tests/lua/support/hotfix_aud11_deck_input.lua');\n  assert.equal(result.status, 0, result.stderr + result.stdout);\n  assert.match(result.stdout, /AUD11_DECK_INPUT_PASS/);\n});"
   }
  ]
 }
});

export function beforeHotfixHudDeckSource(path,raw){
 return restoreRetirementSource(path,raw,Object.hasOwn(hudDeckSources,path)&&hudDeckSources[path]);
}

export function currentHudDeckPredecessor(path,raw){
 const source=beforeHotfixHudDeckSource(path,raw);
 if(Object.hasOwn(hudDeckSources,path))assert.notStrictEqual(source,raw,'fresh current production owner: '+path);
 return source;
}

function restoreRetirementSource(path,raw,receipt){
 if(!receipt)return raw;
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return raw;
 const lf=source.replaceAll('\r\n','\n');
 if((source!==lf&&source!==lf.replaceAll('\n','\r\n'))||!exactSourceMatches(lf,receipt.after))return raw;
 const prior=restoreExactFixtureHunks({path,beforeSha256:receipt.before.sha256,
  afterSha256:receipt.after.sha256,hunks:receipt.hunks},path,lf);
 assert(exactSourceMatches(prior,receipt.before),'exact Hotfix source predecessor: '+path);
 const restored=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(restored):restored;
}

const abandonedMatchSources=Object.freeze({
 "src/lua/abyss_match_event_ui.lua": {
  "before": {
   "sha256": "4da4c26d8eb5c17571ce85602342d7d7ce793d495094cace76a247eafaae016d",
   "gitBlob": "61b19f1d977e7269b5cab6307f0acdeff408a3de"
  },
  "after": {
   "sha256": "829d985596f71990e0bd9b7774f09ec5460b0da3d4f932191416d514ef3eba9c",
   "gitBlob": "60c04fe914cee4e386d62c0e45620c3f1e73793d"
  },
  "hunks": [
   {
    "at": 28,
    "before": " local hit=box and box:GetChild('hit')",
    "after": " local boxName=box and box.name\n local hit=box and box:GetChild('hit')"
   },
   {
    "at": 31,
    "before": " local function hostLinks(owner)",
    "after": " local function alive()return ctx.nativeAlive(hit or panel)end\n local function sameChild(owner,name,child)\n  return alive()and ctx.nativeAlive(owner)and owner:GetChild(name)==child\n end\n local function expectedTree(owner)\n  if not sameChild(root,'pickerView',panel)then return false end\n  if grid and not sameChild(panel,'forgeGrid',grid)then return false end\n  if box and (not sameChild(owner,boxName,box)or not sameChild(box,'hit',hit))then return false end\n  return not parent or sameChild(parent,'nodePanel',root)\n end\n local function hostLinks(owner)"
   },
   {
    "at": 55,
    "before": "  local attached=root:GetChild('pickerView')==panel\n  if grid then attached=panel:GetChild('forgeGrid')==grid and attached end",
    "after": "  if not self.visible or self.run~=run then retired=true;return false end"
   },
   {
    "at": 57,
    "before": "  if box then\n   local actualBox,actualHit=owner:GetChild(box.name),box:GetChild('hit')\n   attached=actualBox==box and actualHit==hit and attached\n  end\n  -- Native reads may reenter. Check the immutable host last, then all captured\n  -- parent links and mutable owners after that final native call.\n  local hostAttached=not parent or parent:GetChild('nodePanel')==root\n  local linked=hostLinks(owner)\n  local valid=attached and hostAttached and linked and contextValid() and flowValid()",
    "after": "  -- Native reads may reenter. Check liveness and ownership again after the last lookup.\n  local valid=expectedTree(owner)and alive()and hostLinks(owner)and contextValid()and flowValid()"
   }
  ]
 },
 "tests/lua/match_event_ui.lua": {
  "before": {
   "sha256": "b7325016afe3b49d1ce43a8c1e9ba8923ab172247b964a6cebaf020247625c4e",
   "gitBlob": "99cefe643462eb5dd65d1e1e8344f04e24634227"
  },
  "after": {
   "sha256": "23ced4df125edb68a6fabb5918bbb39fc1fdc86491112ddcbba307b84d0b7100",
   "gitBlob": "bf05a359372c029b81b60667a041dd11b5c07e84"
  },
  "hunks": [
   {
    "at": 3,
    "before": "local control=dofile('tests/lua/support/game_ui_fixture.lua').control",
    "after": "local fixture=dofile('tests/lua/support/game_ui_fixture.lua')\nlocal control=fixture.control"
   },
   {
    "at": 10,
    "before": "local Layout=assert(ABYSS_MATCH_LAYOUT or find(require('abyss_ui_layout')),'Match test must use the generated native layout')",
    "after": "local function rejectLookup()error('retired Match callback attempted a native lookup',0)end\nlocal Layout=assert(ABYSS_MATCH_LAYOUT or find(require('abyss_ui_layout')),'Match test must use the generated native layout')"
   },
   {
    "at": 32,
    "before": " ctx.self.presentation=require('abyss_presentation')",
    "after": " -- This isolated Match/Camp installer fixture supplies the NodeUI liveness contract.\n function ctx.nativeAlive(box)\n  if self.destroyed or root.alive==false then return false end\n  while box do\n   if box.alive==false then return false end\n   box=box.parent\n  end\n  return true\n end\n ctx.self.presentation=require('abyss_presentation')"
   },
   {
    "at": 109,
    "before": "  if kind=='hidden'then ctx.self.visible=false elseif kind=='map'then ctx.self.map={}",
    "after": "  local getChild=ctx.root.GetChild\n  if kind=='hidden'then ctx.self.visible=false elseif kind=='map'then ctx.self.map={}"
   },
   {
    "at": 112,
    "before": "  eq(action(),false);same(r,before);ctx.self.visible=true;ctx.self.map=map;ctx.self.run=r",
    "after": "  if kind=='hidden'or kind=='run'then ctx.root.GetChild=rejectLookup end\n  eq(action(),false);same(r,before);ctx.self.visible=true;ctx.self.map=map;ctx.self.run=r"
   },
   {
    "at": 116,
    "before": " end",
    "after": "  ctx.root.GetChild=getChild\n end"
   },
   {
    "at": 118,
    "before": "end)",
    "after": "end)\ntest('a destroyed but still linked native hit cannot flip a Match card',function()\n local r=H.play(H.fixture());local ctx,get=setup(r)\n local path='pickerView/forgeGrid/card1';local box=get(path);local hit=get(path..'/hit')\n local action=ctx.self.actions[path].handler;local before=H.C.copy(r)\n -- Use the shared engine fixture to destroy the handle, then simulate a native\n -- child lookup still returning it without treating that as proof of liveness.\n fixture.monsterActors().destroy(hit);box.children.hit=hit\n eq(box:GetChild('hit'),hit);eq(hit.parent,box);eq(hit.alive,false)\n ctx.root.GetChild=rejectLookup\n eq(action(),false);same(r,before)\nend)\ntest('a lookup which destroys a Match card cannot read its native name',function()\n local r=H.play(H.fixture());local ctx,get=setup(r)\n local panel=get('pickerView');local grid=get('pickerView/forgeGrid')\n local path='pickerView/forgeGrid/card1';local box=get(path)\n local action=ctx.self.actions[path].handler;local before=H.C.copy(r)\n local lookup=panel.GetChild\n local mt={};for key,value in pairs(getmetatable(box))do mt[key]=value end\n local prior=mt.__index\n mt.__index=function(control,key)\n  assert(key~='name','native name read on destroyed Match box')\n  return prior(control,key)\n end\n panel.GetChild=function(control,key)\n  if key~='forgeGrid'then return lookup(control,key)end\n  panel.GetChild=lookup\n  fixture.monsterActors().destroy(box)\n  rawset(box,'name',nil);setmetatable(box,mt)\n  return grid\n end\n eq(action(),false);eq(box.alive,false);same(r,before)\n ctx.root.GetChild=rejectLookup\n eq(action(),false);same(r,before)\nend)"
   }
  ]
 }
});

export function beforeHotfixAbandonedMatchSource(path,raw){
 const receipt=Object.hasOwn(abandonedMatchSources,path)&&abandonedMatchSources[path];
 return receipt?restoreRetirementSource(path,raw,receipt):raw;
}

// The live browser may cache only validated permanent card models.
const deckModelSources=Object.freeze({
 "src/lua/abyss_deck_browser.lua": {
  "before": {
   "sha256": "9a16152461dadcebb22876b7341015c621d37cd80b71576f49ba06a116427f96",
   "gitBlob": "0141d9abcdca972e612aff4df6ddc952b82bcefd"
  },
  "after": {
   "sha256": "c9d808fb7ff8f74ebdcd10ecdc6ac48fb74773f597b8675338d282e94cbed1de",
   "gitBlob": "bd9e2acafa4c8feb6c57cee71191e86e19e8780a"
  },
  "hunks": [
   {
    "at": 2,
    "before": "local CardDisplay = require('abyss_card_display')\nlocal Theme = require('abyss_theme')",
    "after": "local CardDisplay = require('abyss_card_display')\nlocal Combat = require('abyss_combat')\nlocal Theme = require('abyss_theme')"
   },
   {
    "at": 92,
    "before": "local function retire(pool,entry)\n    local ok,removed=pcall(remove,pool,entry,pool.dead)",
    "after": "local function retire(pool,entry)\n    entry.model=nil\n    local ok,removed=pcall(remove,pool,entry,pool.dead)"
   },
   {
    "at": 179,
    "before": "\nlocal function showHit(hit)",
    "after": "\n-- Models compare detached card and definition snapshots, even when a catalog is edited in place.\nlocal function sameSnapshot(a,b,seen)\n    if a==b then return true end\n    if type(a)~='table' or type(b)~='table' then return false end\n    seen=seen or {}\n    if seen[a] then return seen[a]==b end\n    seen[a]=b\n    for key,value in pairs(a)do if not sameSnapshot(value,b[key],seen)then return false end end\n    for key in pairs(b)do if a[key]==nil then return false end end\n    return true\nend\n\nlocal function copyInput(display)\n    return {display.name,display.text or false,display.upgradeText or false,\n        display.combatText or false,display.upgradeCombatText or false}\nend\n\nlocal function matchesModel(previous,display,catalogEntry,copy,instance,shell)\n    return previous and previous.display==display and previous.browserShell==shell\n        and M.sameLook(previous.copyInput,copy) and sameSnapshot(previous.instance,instance)\n        and sameSnapshot(previous.printed,catalogEntry)\nend\n\nlocal function modelLook(definition,instance,display,base,pile,text)\n    return {definition.id,definition.type,definition.rarity or false,definition.color or false,\n        definition.originalV4 and definition.originalV4.role or false,display.name,not not instance.upgraded,\n        definition.repeatable and (instance.upgrades or 1) or false,definition.cost,definition.costMode or false,\n        base or false,not not pile,text}\nend\n\nfunction M.model(deck,presentation,instance,previous,printedField,cardBody)\n    local battle=deck.pileKind and deck.battle\n    local permanent=not deck.pileKind and not deck.previewInfo\n    local display=assert(presentation[instance.cardId],'missing browser presentation')\n    local printed=deck.catalog.cards[instance.cardId]\n    local copy=permanent and copyInput(display)\n    if permanent and matchesModel(previous,display,printed,copy,instance,deck.browserShell) then return previous end\n    local definition=Combat.cardDefinition(battle or {catalog=deck.catalog},instance)\n    local base=printedField(printed,instance,'cost')\n    local text=cardBody(display,definition,instance,battle)\n    return {definition=definition,display=display,instance=instance,text=text,base=base,\n        permanent=permanent,printed=permanent and Combat.copy(printed),copyInput=copy,browserShell=deck.browserShell,\n        look=modelLook(definition,instance,display,base,deck.pileView,text)}\nend\n\nlocal function rememberModel(entry,model)\n    entry.model=model.permanent and model or nil\nend\n\nlocal function discardModels(entries)\n    for _,entry in ipairs(entries)do entry.model=nil end\nend\n\nlocal function showHit(hit)"
   },
   {
    "at": 242,
    "before": "        if i<=#job.cards then\n            job.models[i]=pool.model(job.cards[i])\n            job.next=i+1",
    "after": "        if i<=#job.cards then\n            local instance=job.cards[i]\n            job.models[i]=pool.model(instance,job.priorModels[instance.uid])\n            job.next=i+1"
   },
   {
    "at": 248,
    "before": "        match(pool.entries,job.models,job)\n        job.assigned,job.next=true,1\n        return",
    "after": "        match(pool.entries,job.models,job)\n        job.assigned,job.next,job.priorModels=true,1,nil\n        return"
   },
   {
    "at": 271,
    "before": "    local unchanged=M.sameLook(entry.look,model.look)\n    entry.look=nil\n    pool.paint(entry,model,unchanged,function()return live(pool,job) and entryAlive(entry) end)",
    "after": "    local unchanged=M.sameLook(entry.look,model.look)\n    entry.look,entry.model=nil,nil\n    pool.paint(entry,model,unchanged,function()return live(pool,job) and entryAlive(entry) end)"
   },
   {
    "at": 288,
    "before": "    end\n    job.next=i+1",
    "after": "    end\n    rememberModel(entry,model)\n    job.next=i+1"
   },
   {
    "at": 336,
    "before": "        end\n        self.job={cards=cards,models={},slots={},next=1,yielded=false,ready=#cards==0}\n    end",
    "after": "        end\n        local priorModels={}\n        for _,entry in ipairs(self.entries)do\n            local model=entry.model\n            if model and model.instance.uid~=nil then priorModels[model.instance.uid]=model end\n        end\n        self.job={cards=cards,models={},priorModels=priorModels,slots={},next=1,yielded=false,ready=#cards==0}\n    end"
   },
   {
    "at": 373,
    "before": "            if not ok then\n                local revision=self:cancel()",
    "after": "            if not ok then\n                discardModels(self.entries)\n                job.priorModels=nil\n                local revision=self:cancel()"
   }
  ]
 },
 "src/lua/abyss_deck_ui.lua": {
  "before": {
   "sha256": "b1899419a940920043ecbab46f6834846687823988a04462ea71a5dc7bc010a6",
   "gitBlob": "3c2dbbbb6e7cef3c15bfde3df89cd7f7c109dda8"
  },
  "after": {
   "sha256": "e26ffd0e69a284e4753b49eff091c0687b55d568076838e4b334cad941666a9d",
   "gitBlob": "58c6e70429c448a6449b27b404a9a7d2b2957bcf"
  },
  "hunks": [
   {
    "at": 530,
    "before": "    end\n    local function browserModel(instance)\n        local battle=self.pileKind and self.battle\n        local definition=Combat.cardDefinition(battle or {catalog=self.catalog},instance)\n        local display=assert(presentation[instance.cardId],'missing browser presentation')\n        local printed=self.catalog.cards[instance.cardId]\n        local base=printedField(printed,instance,'cost')\n        local text=cardBody(display,definition,instance,battle)\n        return {definition=definition,display=display,instance=instance,text=text,base=base,\n            look={definition.id,definition.type,definition.rarity or false,definition.color or false,\n                definition.originalV4 and definition.originalV4.role or false,display.name,not not instance.upgraded,\n                definition.repeatable and (instance.upgrades or 1) or false,definition.cost,definition.costMode or false,\n                base or false,not not self.pileView,text}}\n    end",
    "after": "    end\n    local function browserModel(instance,previous)\n        return Browser.model(self,presentation,instance,previous,printedField,cardBody)\n    end"
   }
  ]
 },
 "tests/lua/support/deck_browser_cases.lua": {
  "before": {
   "sha256": "4c2ae368b7c552e50d324d25db01b3bfbf09de516c3d7e64e18b3aa2e1ea8d6b",
   "gitBlob": "8824fbdffd65bca7e7306972342881516c1db169"
  },
  "after": {
   "sha256": "d286540913007aceaa37851bc32bef8430fbc237dca7944a05193b1c025e37a8",
   "gitBlob": "91724dec421aa067d37140aeaed1897b1e59c18a"
  },
  "hunks": [
   {
    "at": 110,
    "before": "assert(hitShows==count,'new browser hits were not enabled exactly once')\nlocal held=shown[1]:GetChild('hit')",
    "after": "assert(hitShows==count,'new browser hits were not enabled exactly once')\n\nlocal function verifyWarmModels()\n    local original,definitions=F.Combat.cardDefinition,0\n    F.Combat.cardDefinition=function(...)\n        definitions=definitions+1\n        return original(...)\n    end\n    local stale=shown[1]:GetChild('hit')\n    stale.listeners.down({touchId=30})\n    for _=1,10 do\n        assert(host:closeDeck());settle()\n        assert(host:openDeck());settle()\n        assert(select(2,cells())==10)\n    end\n    assert(definitions==0,'warm permanent pages recomputed card definitions')\n    stale.listeners.up({touchId=30})\n    assert(not stale.click({touchId=30}) and not deck.cardDetail)\n\n    assert(host:closeDeck());settle()\n    run.deck[1].upgraded=true\n    assert(host:openDeck());settle()\n    assert(definitions==1 and cells()[1]:GetChild('face'):GetChild('name').text:find('＋',1,true))\n    assert(host:closeDeck());settle()\n    run.deck[1].upgraded=false\n    assert(host:openDeck());settle()\n    assert(definitions==2)\n    assert(host:closeDeck());settle()\n    local printed\n    for _,card in ipairs(run.data.cards.cards)do\n        if card.id==run.deck[1].cardId then printed=card;break end\n    end\n    local cost=printed.cost\n    printed.cost=cost+1\n    assert(host:openDeck());settle()\n    assert(definitions==4 and cells()[1]:GetChild('face'):GetChild('cost').text==tostring(cost+1))\n    assert(host:closeDeck());settle()\n    printed.cost=cost\n    assert(host:openDeck());settle()\n    assert(definitions==6 and cells()[1]:GetChild('face'):GetChild('cost').text==tostring(cost))\n    F.Combat.cardDefinition=original\n    print('DECK_WARM_MODEL_PASS',definitions)\nend\nverifyWarmModels()\n\nlocal held=shown[1]:GetChild('hit')"
   },
   {
    "at": 168,
    "before": "rejectedHit=nil\nassert(host:openDeck());settle()\nassert(held.visible and held.raycastTarget and hitShows==initialShows+2,'visible browser hits were unnecessarily republished or a hidden hit did not recover')",
    "after": "rejectedHit=nil\nlocal definition,recovered=F.Combat.cardDefinition,0\nF.Combat.cardDefinition=function(...)\n    recovered=recovered+1\n    return definition(...)\nend\nassert(host:openDeck());settle()\nF.Combat.cardDefinition=definition\nassert(recovered==10,'recovering a failed native page retained its cached models')\nassert(held.visible and held.raycastTarget and hitShows==initialShows+2,'visible browser hits were unnecessarily republished or a hidden hit did not recover')"
   },
   {
    "at": 215,
    "before": "run.combat.discard=roster(7)\nrun.combat.exhaust={}",
    "after": "run.combat.discard=roster(7)\nrun.combat.discard[1].cardId,run.combat.discard[1].costForTurn='body_slam',2\nrun.combat.player.block=6\nrun.combat.exhaust={}"
   },
   {
    "at": 235,
    "before": "assert(page.text=='第 1/1 页 · 7 张' and not nextHit.raycastTarget and not previousHit.raycastTarget)\nassert(host:closeDeck());settle()",
    "after": "assert(page.text=='第 1/1 页 · 7 张' and not nextHit.raycastTarget and not previousHit.raycastTarget)\nlocal face=cells()[1]:GetChild('face')\nassert(face:GetChild('cost').text=='2' and face:GetChild('label').text:find('（当前 6 点）',1,true))\nassert(host:closeDeck());settle()\nrun.combat.player.block=11\nrun.combat.discard[1].costForTurn=1\nassert(host:openDeck('discard'));settle()\nface=cells()[1]:GetChild('face')\nassert(face:GetChild('cost').text=='1' and face:GetChild('label').text:find('（当前 11 点）',1,true))\nassert(host:closeDeck());settle()"
   }
  ]
 }
});

export function beforeHotfixDeckModelSource(path,raw){
 if(path==='tests/lua/support/deck_browser_cases.lua')raw=beforeHotfixDeckOpeningPublication(path,raw);
 return restoreRetirementSource(path,raw,Object.hasOwn(deckModelSources,path)&&deckModelSources[path]);
}

export function beforeHotfixRetirementSource(path,raw){
 raw=beforeHotfixDeckModelSource(path,raw);
 raw=beforeHotfixAbandonedMatchSource(path,raw);
 raw=beforeHotfixDeckVisibility(path,raw);
 const source=beforeHotfixHudDeckSource(path,beforeHotfixChoiceRetry(path,raw));
 const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];
 return receipt?restoreRetirementSource(path,beforeHotfixFeedbackPublication(path,source),receipt):source;
}

export function readCurrentRetirementSource(read){
 return (path,...args)=>{
  const input=read(path,...args);
  const live=beforeHotfixDeckModelSource(path,input);
  if(path.startsWith('src/lua/')&&Object.hasOwn(deckModelSources,path))
   assert.notStrictEqual(live,input,'fresh current production owner: '+path+' (deck model)');
  const match=beforeHotfixAbandonedMatchSource(path,live);
  if(Object.hasOwn(abandonedMatchSources,path))
   assert.notStrictEqual(match,live,'fresh current production owner: '+path);
  const raw=beforeCurrentDeckVisibility(path,match);
  const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];
  if(!receipt)return raw;
  const choice=beforeCurrentHotfixChoiceRetry(path,raw,'fresh current production source: ');
  const feedback=beforeCurrentHotfixFeedbackPublication(path,choice,'fresh current production source: ');
  const current=currentHudDeckPredecessor(path,feedback);
  const source=restoreRetirementSource(path,current,receipt);
  assert.notStrictEqual(source,current,'fresh current production owner: '+path+' (production source)');
  // The next reader still needs the raw input when it verifies the newer owner.
  return feedback===raw?source:raw;
 };
}

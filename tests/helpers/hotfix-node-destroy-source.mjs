import assert from 'node:assert/strict';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

// The Node teardown port extends the reviewed Map and Match ownership state.
// Historical replay may recover that immediate predecessor from exact bytes.
const receipts=Object.freeze({
 "src/lua/abyss_game_ui_lifecycle.lua": {
  "path": "src/lua/abyss_game_ui_lifecycle.lua",
  "beforeSha256": "22a3780b3bff7bb781cb2645a0fea97b37d744d59077946df0bef4df4273ecd2",
  "beforeBlob": "165aae3dade496acf716c30d0157fdf935274978",
  "afterSha256": "e9e7e1f5efc6351465ecbffaa21391c3fb4241a62ac42061e5a808c7c8693a55",
  "afterBlob": "18765750676a3f3878c57f9ed57265e7b865a8fc",
  "hunks": [
   {
    "at": 22,
    "before": "            self.disabled=true\n            abandonReveal(self)",
    "after": "            self.disabled=true\n            self.nodeUI:onEngineDestroy()\n            abandonReveal(self)"
   }
  ]
 },
 "src/lua/abyss_node_ui.lua": {
  "path": "src/lua/abyss_node_ui.lua",
  "beforeSha256": "333959f1c86234395322ae3f427c581215f5c72284281770a1687555c520634e",
  "beforeBlob": "bd493e4fad88df893c7b6d833334a6257e0e66ea",
  "afterSha256": "6aa4ef63baf55fe2f62b7624ce6cb534ee298d9ee0b12a5104d4216dc55fd6c5",
  "afterBlob": "002389017924e396846219f371eb7333eaaf3e0d",
  "hunks": [
   {
    "at": 77,
    "before": "        visible = run ~= nil and map ~= nil, page = 1, relicPage = 1, mode = \"main\", actions = {}, notice = \"\" }\n",
    "after": "        visible = run ~= nil and map ~= nil, page = 1, relicPage = 1, mode = \"main\", actions = {}, notice = \"\" }\n\n    function ctx.nativeAlive(control)\n        if ctx.self.destroyed or ctx.root.alive==false then return false end\n        while control do\n            if control.alive==false then return false end\n            control=control.parent\n        end\n        return true\n    end\n"
   },
   {
    "at": 345,
    "before": "\n    function ctx.self:render()\n        if not self.run then ctx.root:SetVisible(false);return false, \"node_unbound\" end\n        if reuseShopRender(self) then return end\n        ctx.resetButtons();local previousArt=ctx.artFaces;ctx.artFaces={}\n        ctx.inspectCards={}\n        if ctx.renderRelicPending()then ctx.campUI:hide();ctx.clearUnusedNativeArt(previousArt);return true end",
    "after": "\n    local function beginNodeRender(self)\n        local sourceRun,sourceMap=self.run,self.map\n        if not ctx.resetButtons() then return false,'panel_hidden' end\n        if self.run~=sourceRun or self.map~=sourceMap then return false,'stale_action' end\n        local previousArt=ctx.artFaces\n        ctx.artFaces,ctx.inspectCards={},{}\n        return previousArt\n    end\n\n    function ctx.self:render()\n        if not ctx.nativeAlive() then return false,'panel_hidden' end\n        if not self.run then ctx.root:SetVisible(false);return false, \"node_unbound\" end\n        if reuseShopRender(self) then return end\n        local previousArt,why=beginNodeRender(self)\n        if not previousArt then return false,why end\n        if ctx.renderRelicPending()then ctx.campUI:hide();ctx.clearUnusedNativeArt(previousArt);return true end"
   },
   {
    "at": 366,
    "before": "        self.renderRun, self.renderMap, self.nodeId = self.run, self.map, node and node.id\n        self.view, self.actions = view, {}",
    "after": "        self.renderRun, self.renderMap, self.nodeId = self.run, self.map, node and node.id\n        ctx.retireActions()\n        self.view, self.actions = view, {}"
   }
  ]
 },
 "src/lua/abyss_node_ui_camp.lua": {
  "path": "src/lua/abyss_node_ui_camp.lua",
  "beforeSha256": "69c8a5f57487af6d9c3cc185b2c56038efa35fd2ea0ca1c600db720f812d3374",
  "beforeBlob": "98c31b8242513a686476b6b3f882011e78233ceb",
  "afterSha256": "ef6824d1f38bde8991d990fbbfdad19d0788705adbb650b7bcdf4d3e8f39a61a",
  "afterBlob": "d01ae382681657a5f64c5b305f99907a015dedc3",
  "hunks": [
   {
    "at": 44,
    "before": "local function pose(box, binding, hovered)\n    if binding.hovered == hovered then return end\n    binding.hovered = hovered",
    "after": "local function pose(box, binding, hovered)\n    if box.alive==false or binding.glow.alive==false or binding.hovered == hovered then return end\n    binding.hovered = hovered"
   },
   {
    "at": 48,
    "before": "    box:SetLocalScale(scale, scale, 1)\n    binding.glow:SetVisible(hovered)\nend",
    "after": "    box:SetLocalScale(scale, scale, 1)\n    if box.alive~=false and binding.glow.alive~=false then binding.glow:SetVisible(hovered) end\nend"
   },
   {
    "at": 55,
    "before": "    local function entry()\n        if box.alive ~= false then return resolveAction(b) end\n    end\n    local function enabled()\n        if not box.visible then return false end\n        local action = entry()",
    "after": "    local function entry()\n        if ctx.nativeAlive(hit) then return resolveAction(b) end\n    end\n    local function enabled()\n        if not ctx.nativeAlive(hit) or not box.visible then return false end\n        local action = entry()"
   },
   {
    "at": 89,
    "before": "            if b.touch == touch(event) then b.press = nil end\n            pose(box, b, false)\n        end)",
    "after": "            if b.touch == touch(event) then b.press = nil end\n            if ctx.nativeAlive(hit) then pose(box, b, false) end\n        end)"
   },
   {
    "at": 93,
    "before": "    hit:AddCursorEventListener(ctx.clickEvent, function(event)\n        local id = touch(event)",
    "after": "    hit:AddCursorEventListener(ctx.clickEvent, function(event)\n        if not ctx.nativeAlive(hit) then return false end\n        local id = touch(event)"
   },
   {
    "at": 195,
    "before": "\n    function state.hide(_, keepList)",
    "after": "\n    function state.onEngineDestroy(_)\n        session,list,actions,queuedNode=nil,nil,nil,nil\n        for _,binding in pairs(bindings)do binding.press,binding.list,binding.face=nil,nil,nil end\n        bases,bindings={},{}\n    end\n\n    function state.hide(_, keepList)"
   },
   {
    "at": 281,
    "before": "        local function paint(box, index)\n            if not ownsRequest() then return end\n            local binding = bindings[box]",
    "after": "        local function paint(box, index)\n            if not ownsRequest() or not ctx.nativeAlive(box) then return end\n            local binding = bindings[box]"
   },
   {
    "at": 306,
    "before": "            if not ownsRequest() then return end\n            submitGrid(source, #rows, function(box, index) paint(box, index - bases[grid] + 1) end)\n            if not ownsRequest() then return end",
    "after": "            if not ownsRequest() then return end\n            local base=bases[grid]\n            submitGrid(source, #rows, function(box, index) paint(box, index - base + 1) end)\n            if not ownsRequest() then return end"
   }
  ]
 },
 "src/lua/abyss_node_ui_event_ownership.lua": {
  "path": "src/lua/abyss_node_ui_event_ownership.lua",
  "beforeSha256": "a9d0ebe3d0f9973274bfe0734c14881c90a5947ece6955770e27c15fb507af58",
  "beforeBlob": "5b55d05dd73dd7967e149fd8a8ed435a734326a5",
  "afterSha256": "a624032af674b0b7b31af561812bb6c3cab4b272a11e057a2672a2678ca66fd4",
  "afterBlob": "2a12b362dd792807ce102f3434d2135467ffd957",
  "hunks": [
   {
    "at": 34,
    "before": "        local selected, mode, picker, page = ctx.self.selected, ctx.self.mode, ctx.self.picker, ctx.self.pickPage\n        local original, handler, retired = entry.handler, nil, false\n        local offers, offerEpoch, offerSnapshot = sourceEvent.offers, sourceEvent.offerEpoch, {}",
    "after": "        local selected, mode, picker, page = ctx.self.selected, ctx.self.mode, ctx.self.picker, ctx.self.pickPage\n        local original, handler = entry.handler, nil\n        local offers, offerEpoch, offerSnapshot = sourceEvent.offers, sourceEvent.offerEpoch, {}"
   },
   {
    "at": 63,
    "before": "        owners[#owners + 1] = { owner = box, child = hit, name = \"hit\" }\n        local function owned()\n            if retired then return false end\n            local attached = box == native.box\n            for _, link in ipairs(owners) do\n                if link.owner:GetChild(link.name) ~= link.child then attached = false end\n            end\n            local hostAttached = not ctx.rootParent or ctx.rootParent:GetChild(\"nodePanel\") == ctx.root\n            -- Native reads may reenter: validate every captured link and owner\n            -- only after the final GetChild, never adopt a replacement control.\n            for _, link in ipairs(owners) do\n                if link.child.parent ~= link.owner then attached = false end\n            end\n            local parent = hit\n            while parent do\n                if not parent.visible then attached = false end\n                parent = parent.parent\n            end\n            local function sameAction() return ctx.self.view == sourceView and ctx.self.actions[key] == entry and entry.handler == handler and entry.enabled",
    "after": "        owners[#owners + 1] = { owner = box, child = hit, name = \"hit\" }\n        local function sameChildren()\n            if box~=native.box then return false end\n            for _,link in ipairs(owners) do\n                if not ctx.nativeAlive(link.owner) or link.owner:GetChild(link.name)~=link.child then return false end\n            end\n            return true\n        end\n        local function attached()\n            if not sameChildren() or not ctx.nativeAlive(ctx.root) then return false end\n            local parent=ctx.rootParent\n            if parent and (parent.alive==false or parent:GetChild('nodePanel')~=ctx.root) then return false end\n            -- A native lookup may reenter. Check captured links after the last lookup.\n            if not ctx.nativeAlive(hit) or ctx.root.parent~=parent then return false end\n            for _,link in ipairs(owners) do\n                if link.child.alive==false or link.child.parent~=link.owner then return false end\n            end\n            local control=hit\n            while control do\n                if not control.visible then return false end\n                control=control.parent\n            end\n            return true\n        end\n        local function owned()\n            if not ctx.self.visible or ctx.self.run~=sourceRun or ctx.self.map~=sourceMap\n                or ctx.self.actions[key]~=entry or not ctx.nativeAlive(hit) or not attached() then return false end\n            local function sameAction() return ctx.self.view == sourceView and ctx.self.actions[key] == entry and entry.handler == handler and entry.enabled"
   },
   {
    "at": 97,
    "before": "                    and sameOffers() and (not gridGuard or gridGuard()) and sameDeck() end\n            local function sameHost() return attached and hostAttached and ctx.root.parent == ctx.rootParent and ctx.self.root == ctx.root\n                    and ctx.self.visible and not ctx.self.busy and ctx.self.run == sourceRun and ctx.self.map == sourceMap end",
    "after": "                    and sameOffers() and (not gridGuard or gridGuard()) and sameDeck() end\n            local function sameHost() return ctx.self.root == ctx.root\n                    and ctx.self.visible and not ctx.self.busy and ctx.self.run == sourceRun and ctx.self.map == sourceMap end"
   },
   {
    "at": 104,
    "before": "        end\n        local function observe()\n            if owned() then return true end\n            retired = true\n            return false",
    "after": "        end\n        local function retire() owned,original=nil,nil end\n        local function observe()\n            if owned and owned() and original then return true end\n            retire()\n            return false"
   },
   {
    "at": 115,
    "before": "        entry.handler, entry.observe = handler, observe\n        entry.retire = function() retired = true end\n    end",
    "after": "        entry.handler, entry.observe = handler, observe\n        entry.retire = retire\n    end"
   }
  ]
 },
 "src/lua/abyss_node_ui_feedback.lua": {
  "path": "src/lua/abyss_node_ui_feedback.lua",
  "beforeSha256": "b02f814e9da4eea58a2596f93e6c4f796e6ecfc95a5bf79891d164f7eff2ae87",
  "beforeBlob": "1807c1d7e6d214149a166c250d55560c24d2ad71",
  "afterSha256": "823871e513e0b79ebd178657845fb95cd9e355766a94cabb8d9b0c49e1bc88c3",
  "afterBlob": "3ec56f6f2a1cfeaea040b612381823b39fe9184b",
  "hunks": [
   {
    "at": 11,
    "before": "\nlocal function neowChoiceChrome(ctx, box, look, hover, pressed)\n    local chrome = box:GetChild('stsNeowChrome')\n    if not chrome then return end\n    -- Hiding/resetting the page also runs after navigation retires its Run.\n    local flow = currentNodeFlow(ctx.self)\n    local active = flow and flow.event and flow.event.id == 'neow'\n    chrome:SetVisible(active == true)\n    for _,name in ipairs({'v25BaseMaterial','v25StateChrome','v25Corner0_0','v25Corner0_1','v25Corner1_0','v25Corner1_1'})do\n        local part=box:GetChild(name);if part then part:SetVisible(not active)end\n    end\n    if not active then return end\n    for _, name in ipairs({'border','normal','hover','pressed','disabled','selected'}) do box:GetChild(name):SetVisible(false) end\n    local token = layout.event.neow.stsChoice\n    local face = not look.enabled and token.disabled or pressed and token.pressed or hover and token.hover or token.face\n    for _, part in ipairs(chrome:GetChild('face'):GetChildren()) do ctx.tint(part, face) end\nend\n\nlocal function paintLegacyRounded(ctx,chrome,look,state)\n    local style=Theme.officialAssets.actionButton\n    local role=look.primary and style.primary or style.secondary\n    local colours=state=='disabled' and style.disabled or state=='emphasized' and role.selected or role[state]\n    for _,part in ipairs(chrome:GetChild('rim'):GetChildren())do ctx.tint(part,colours[1]) end\n    for _,part in ipairs(chrome:GetChild('cloth'):GetChildren())do ctx.tint(part,colours[2]) end\nend\nlocal function paintRoundedButton(ctx,box,look,hover,pressed)\n    local chrome=box:GetChild('roundedButton')\n    if not chrome then return end\n    local neow=box:GetChild('stsNeowChrome')\n    chrome:SetVisible(not neow or not neow.visible)\n    for _,state in ipairs({'border','normal','hover','pressed','disabled','selected'})do\n        box:GetChild(state):SetVisible(false)\n    end\n    local palettes=Theme.officialAssets.roundedButtonPalettes\n    local state=not look.enabled and 'disabled' or pressed and 'pressed' or hover and 'hover'\n        or (look.primary or look.selected) and 'emphasized' or 'normal'\n    if palettes then\n        RoundedButton.paint(chrome,palettes.neutral[state],ctx.options.color)\n    else\n        paintLegacyRounded(ctx,chrome,look,state)\n    end\nend\n\nlocal function referenceCamp(ctx, box)\n    local reference, camp = layout.camp.reference, ctx.child('campView')\n    if not reference or box.parent ~= camp then return end\n    local rest, forge = camp:GetChild('rest'), camp:GetChild('forge')\n    local focus = ctx.buttonHover == forge or ctx.buttonPress and ctx.buttonPress.box == forge\n    rest:GetChild('description'):SetVisible(not focus);forge:GetChild('description'):SetVisible(focus == true)\n    ctx.tint(box:GetChild('border'), box == rest and reference.restEdge or reference.forgeEdge)\n    ctx.tint(box:GetChild('hover'), box == rest and reference.restHover or reference.forgeHover)\nend\n\nlocal function referenceShop(ctx, box, look, hover)\n    if layout.shop.referenceBareGoods and box:GetChild('v25BareGoods') then\n        for _, state in ipairs({'normal','hover','pressed','disabled','selected'}) do box:GetChild(state):SetVisible(false) end\n        box:GetChild('v25GoodsFocus'):SetVisible(hover or look.selected == true)\n    end\n    if layout.shop.referenceRemovalBorder and box == ctx.shopControl('removal') then\n        ctx.tint(box:GetChild('border'), layout.shop.referenceRemovalBorder)\n    end\nend\n\nlocal function referenceChrome(ctx, box, look, hover)\n    local reference = layout.event.reference\n    if reference and box.parent == ctx.child('eventView') then\n        ctx.tint(box:GetChild('hover'), reference.hover)\n        ctx.tint(box:GetChild('pressed'), reference.pressed)\n        ctx.tint(box:GetChild('border'), hover and reference.hoverBorder or reference.border)\n    end\n    local buttons = layout.referenceButtons\n    if not buttons then return end\n    local label = box:GetChild('label')\n    if label then\n        local palette = box.parent == ctx.root and buttons.flag or buttons.choice\n        ctx.tint(box:GetChild('hover'), palette.hover);ctx.tint(box:GetChild('pressed'), palette.pressed)\n        ctx.ink(label, look.enabled and buttons.ink or buttons.disabledInk)\n    end\n    referenceCamp(ctx, box)\n    referenceShop(ctx, box, look, hover)\nend",
    "after": "\n-- Every native lookup or write can return after its button owner has retired.\n-- Keep one ownership check across the complete paint, including nested chrome.\nlocal Paint = {}\nPaint.__index = Paint\nfunction Paint:current(control)\n    return self.owns() and self.ctx.nativeAlive(control)\nend\nfunction Paint:child(box,name)\n    if not box or not self:current(box) then return end\n    local child=box:GetChild(name)\n    if self:current(box) and self:current(child) then return child end\nend\nfunction Paint:page(name)\n    local page=self:child(self.ctx.root,name)\n    if self:current() then return assert(page,'missing node UI control '..name) end\nend\nfunction Paint:children(box)\n    if not self:current(box) then return end\n    local children=box:GetChildren()\n    if self:current(box) then return children end\nend\nfunction Paint:show(control,visible)\n    if not self:current(control) then return false end\n    control:SetVisible(visible)\n    return self:current(control)\nend\nfunction Paint:colour(control,key,token)\n    if not self:current(control) then return false end\n    if not self.ctx.options.color then return true end\n    local ink=self.ctx.options.color(token.r,token.g,token.b,token.a)\n    if not self:current(control) then return false end\n    control[key]=ink\n    return self:current(control)\nend\nfunction Paint:tint(control,token) return self:colour(control,'imageColor',token) end\nfunction Paint:ink(control,token) return self:colour(control,'fontColor',token) end\n\nlocal function showNeowMaterials(box,active,paint)\n    for _,name in ipairs({'v25BaseMaterial','v25StateChrome','v25Corner0_0','v25Corner0_1','v25Corner1_0','v25Corner1_1'})do\n        local part=paint:child(box,name)\n        if part and not paint:show(part,not active) then return false end\n    end\n    return paint:current()\nend\n\nlocal function paintNeowFace(box,chrome,look,hover,pressed,paint)\n    for _,name in ipairs({'border','normal','hover','pressed','disabled','selected'})do\n        if not paint:show(paint:child(box,name),false) then return false end\n    end\n    local token=layout.event.neow.stsChoice\n    local face=not look.enabled and token.disabled or pressed and token.pressed or hover and token.hover or token.face\n    local parts=paint:children(paint:child(chrome,'face'))\n    if not parts then return false end\n    for _,part in ipairs(parts)do\n        if not paint:tint(part,face) then return false end\n    end\n    return paint:current()\nend\n\nlocal function neowChoiceChrome(ctx,box,look,hover,pressed,paint)\n    local chrome=paint:child(box,'stsNeowChrome')\n    if not chrome then return paint:current() end\n    -- Hiding/resetting the page also runs after navigation retires its Run.\n    local flow=currentNodeFlow(ctx.self)\n    local active=flow and flow.event and flow.event.id=='neow'\n    if not paint:show(chrome,active==true) or not showNeowMaterials(box,active,paint) then return false end\n    if not active then return paint:current() end\n    return paintNeowFace(box,chrome,look,hover,pressed,paint)\nend\n\nlocal function roundedPalette(look,state)\n    local assets=Theme.officialAssets\n    if assets.roundedButtonPalettes then return assets.roundedButtonPalettes.neutral[state] end\n    local style=assets.actionButton\n    local role=look.primary and style.primary or style.secondary\n    return state=='disabled' and style.disabled or state=='emphasized' and role.selected or role[state]\nend\n\nlocal function paintRoundedButton(ctx,box,look,hover,pressed,paint)\n    local chrome=paint:child(box,'roundedButton')\n    if not chrome then return paint:current() end\n    local neow=paint:child(box,'stsNeowChrome')\n    if not paint:show(chrome,not neow or not neow.visible) then return false end\n    for _,state in ipairs({'border','normal','hover','pressed','disabled','selected'})do\n        if not paint:show(paint:child(box,state),false) then return false end\n    end\n    local state=not look.enabled and 'disabled' or pressed and 'pressed' or hover and 'hover'\n        or (look.primary or look.selected) and 'emphasized' or 'normal'\n    RoundedButton.paint(chrome,roundedPalette(look,state),ctx.options.color,paint.owns)\n    return paint:current()\nend\n\nlocal function referenceCamp(ctx,box,paint)\n    local reference,camp=layout.camp.reference,paint:page('campView')\n    if not paint:current(box) then return false end\n    if not reference or box.parent~=camp then return paint:current() end\n    local rest,forge=paint:child(camp,'rest'),paint:child(camp,'forge')\n    if not paint:current() then return false end\n    local focus=ctx.buttonHover==forge or ctx.buttonPress and ctx.buttonPress.box==forge\n    return paint:show(paint:child(rest,'description'),not focus)\n        and paint:show(paint:child(forge,'description'),focus==true)\n        and paint:tint(paint:child(box,'border'),box==rest and reference.restEdge or reference.forgeEdge)\n        and paint:tint(paint:child(box,'hover'),box==rest and reference.restHover or reference.forgeHover)\nend\n\nlocal function referenceShop(box,look,hover,paint)\n    if layout.shop.referenceBareGoods and paint:child(box,'v25BareGoods') then\n        for _,state in ipairs({'normal','hover','pressed','disabled','selected'})do\n            if not paint:show(paint:child(box,state),false) then return false end\n        end\n        if not paint:show(paint:child(box,'v25GoodsFocus'),hover or look.selected==true) then return false end\n    end\n    if layout.shop.referenceRemovalBorder then\n        local shop=paint:page('shopView')\n        local removal=paint:child(shop,'removal') or paint:child(paint:child(shop,'goods'),'removal')\n        if box==removal then return paint:tint(paint:child(box,'border'),layout.shop.referenceRemovalBorder) end\n    end\n    return paint:current()\nend\n\nlocal function referenceCaption(ctx,box,look,buttons,paint)\n    local label=paint:child(box,'label')\n    if not label then return paint:current() end\n    local palette=box.parent==ctx.root and buttons.flag or buttons.choice\n    return paint:tint(paint:child(box,'hover'),palette.hover)\n        and paint:tint(paint:child(box,'pressed'),palette.pressed)\n        and paint:ink(label,look.enabled and buttons.ink or buttons.disabledInk)\nend\n\nlocal function referenceChrome(ctx,box,look,hover,paint)\n    local reference=layout.event.reference\n    if reference and box.parent==paint:page('eventView') then\n        if not paint:tint(paint:child(box,'hover'),reference.hover)\n            or not paint:tint(paint:child(box,'pressed'),reference.pressed)\n            or not paint:tint(paint:child(box,'border'),hover and reference.hoverBorder or reference.border) then return false end\n    end\n    local buttons=layout.referenceButtons\n    if not buttons then return paint:current() end\n    return referenceCaption(ctx,box,look,buttons,paint)\n        and referenceCamp(ctx,box,paint) and referenceShop(box,look,hover,paint)\nend\n\nlocal function paintButtonLabel(box,look,pressed,paint)\n    local label=paint:child(box,'label')\n    if not label then return paint:current() end\n    if not paint:ink(label,not look.enabled and C.textMuted or pressed and C.buttonPressedText\n        or look.selected and C.goldBright or look.primary and C.textOnLight or C.goldBright) then return false end\n    -- The official material stays dark in every state.\n    if Theme.presentationProfile=='official-assets-first' then\n        return paint:ink(label,look.enabled and Theme.officialAssets.buttonInk or C.textMuted)\n    end\n    return paint:current()\nend\n\nlocal function paintButtonFrame(box,look,hover,pressed,paint)\n    return paint:tint(paint:child(box,'hover'),look.primary and C.goldBright or C.buttonHover)\n        and paint:tint(paint:child(box,'pressed'),C.buttonPressedFill)\n        and paint:tint(paint:child(box,'border'),look.selected and C.goldBright or not look.enabled and C.line\n            or (pressed or hover or look.primary) and C.goldBright or C.gold)\n        and paintButtonLabel(box,look,pressed,paint)\nend\n\nlocal function showButtonState(box,look,hover,pressed,paint)\n    return paint:show(paint:child(box,'normal'),look.enabled and not look.selected and not pressed and not hover)\n        and paint:show(paint:child(box,'hover'),hover==true)\n        and paint:show(paint:child(box,'pressed'),pressed==true)\n        and paint:show(paint:child(box,'disabled'),not look.enabled)\n        and paint:show(paint:child(box,'selected'),look.selected==true)\nend\n\nlocal function paintButtonLayers(ctx,box,look,hover,pressed,paint)\n    return showButtonState(box,look,hover,pressed,paint)\n        and paintButtonFrame(box,look,hover,pressed,paint)\n        and referenceChrome(ctx,box,look,hover,paint)\n        and neowChoiceChrome(ctx,box,look,hover,pressed,paint)\n        and paintRoundedButton(ctx,box,look,hover,pressed,paint)\nend"
   },
   {
    "at": 211,
    "before": "    function ctx.paintButton(box)\n        local look = ctx.buttonLook(box)\n        if not look then return end -- a never-shown view can still receive a late native exit\n        local enabled = look.enabled and not look.selected\n        local pressed = enabled and ctx.buttonPress and ctx.buttonPress.box == box\n        local hover = enabled and ctx.buttonHover == box and not pressed\n        local function showButtonState()\n            box:GetChild(\"normal\"):SetVisible(look.enabled and not look.selected and not pressed and not hover)\n            box:GetChild(\"hover\"):SetVisible(hover == true)\n            box:GetChild(\"pressed\"):SetVisible(pressed == true)\n            box:GetChild(\"disabled\"):SetVisible(not look.enabled)\n            box:GetChild(\"selected\"):SetVisible(look.selected == true)\n        end\n        showButtonState()\n        local function paintButtonFrame()\n            ctx.tint(box:GetChild(\"hover\"), look.primary and C.goldBright or C.buttonHover)\n            ctx.tint(box:GetChild(\"pressed\"), C.buttonPressedFill)\n            ctx.tint(box:GetChild(\"border\"), look.selected and C.goldBright or not look.enabled and C.line\n                or (pressed or hover or look.primary) and C.goldBright or C.gold)\n            local function paintButtonLabel()\n                local label = box:GetChild(\"label\")\n                if label then ctx.ink(label, not look.enabled and C.textMuted or pressed and C.buttonPressedText\n                        or look.selected and C.goldBright or look.primary and C.textOnLight or C.goldBright) end\n                -- The official material is dark in every state. Its shared ink\n                -- must survive render/hover/press instead of inheriting the old\n                -- light-primary-button contract from the unskinned node page.\n                if label and Theme.presentationProfile=='official-assets-first' then\n                    ctx.ink(label,look.enabled and Theme.officialAssets.buttonInk or C.textMuted)\n                end\n            end\n            paintButtonLabel()\n\n        end\n        paintButtonFrame()\n        referenceChrome(ctx, box, look, hover)\n        neowChoiceChrome(ctx, box, look, hover, pressed)\n        paintRoundedButton(ctx,box,look,hover,pressed)\n        local scale = pressed and layout.buttonStates.pressedScale or layout.buttonStates.normalScale\n        box:SetLocalScale(scale, scale, 1)\n    end",
    "after": "    function ctx.paintButton(box)\n        if not ctx.nativeAlive(box) then return end\n        local key=buttonKey(box)\n        local look=buttonLooks[key]\n        if not look or look.box~=box then return end\n        local enabled=look.enabled and not look.selected\n        local pressed=enabled and ctx.buttonPress and ctx.buttonPress.box==box\n        local hover=enabled and ctx.buttonHover==box and not pressed\n        local function owned()\n            return ctx.nativeAlive(box) and buttonLooks[key]==look\n        end\n        local paint=setmetatable({ctx=ctx,owns=owned},Paint)\n        if not paintButtonLayers(ctx,box,look,hover,pressed,paint) then return end\n        local scale=pressed and layout.buttonStates.pressedScale or layout.buttonStates.normalScale\n        box:SetLocalScale(scale,scale,1)\n    end"
   },
   {
    "at": 236,
    "before": "        end\n    end",
    "after": "        end\n    end\n\n    function ctx.retireActions()\n        for _,entry in pairs(ctx.self.actions)do ctx.retireAction(entry)end\n    end"
   },
   {
    "at": 258,
    "before": "\n    function ctx.resetButtons()\n        ctx.rewardDetail:reset()\n        ctx.buttonHover, ctx.buttonPress, ctx.swipe = nil, nil, nil\n        ctx.cardInspection:reset()\n        for _, input in pairs(ctx.buttonInputs) do input.active, input.released = {}, nil end\n        for _, look in pairs(buttonLooks) do ctx.paintButton(look.box) end\n    end",
    "after": "\n    local function clearGestures()\n        ctx.buttonHover,ctx.buttonPress,ctx.swipe,ctx.swallow=nil,nil,nil,nil\n        ctx.self.inspectPress=nil\n        for _,input in pairs(ctx.buttonInputs)do input.active,input.released={},nil end\n    end\n\n    function ctx.retireFeedback()\n        clearGestures()\n        buttonLooks={}\n        ctx.buttonInputs,ctx.actionInputs,ctx.dispatch={},{},{}\n        ctx.rewardDetail.records,ctx.rewardDetail.held,ctx.rewardDetail.swallow={},nil,nil\n    end\n\n    function ctx.resetButtons()\n        if not ctx.nativeAlive() then return false end\n        ctx.rewardDetail:reset()\n        if not ctx.nativeAlive() then return false end\n        clearGestures()\n        ctx.cardInspection:reset()\n        for _, look in pairs(buttonLooks) do ctx.paintButton(look.box) end\n        return ctx.nativeAlive()\n    end"
   }
  ]
 },
 "src/lua/abyss_node_ui_input.lua": {
  "path": "src/lua/abyss_node_ui_input.lua",
  "beforeSha256": "4f85c2b44f2726afc7ca37ad193c3e42f069266540c986b168639621b52f9c3a",
  "beforeBlob": "2bf6f736674ff35dead9c5dcdb961f786c4e114e",
  "afterSha256": "de1a4a3ae4acd0ac21f798823ae04a7385670c536f82227cc0a002f15db732a9",
  "afterBlob": "21867371de6e83a46602ba07eb4bf40c1d0b3942",
  "hunks": [
   {
    "at": 6,
    "before": "local M = {}\n",
    "after": "local M = {}\n\nlocal function clearInspectedRelease(input,event)\n    local touch=event and event.touchId\n    if input and input.released and (touch==nil or input.released.touch==touch) then input.released=nil end\nend\n"
   },
   {
    "at": 53,
    "before": "            byEvent[event] = list\n            hit:AddCursorEventListener(event, function(e) for _, f in ipairs(list) do f(e) end end)\n        end",
    "after": "            byEvent[event] = list\n            hit:AddCursorEventListener(event,function(e)\n                for _,callback in ipairs(list)do\n                    if not ctx.nativeAlive(hit) then return end\n                    callback(e)\n                end\n            end)\n        end"
   },
   {
    "at": 119,
    "before": "        hit:AddCursorEventListener(ctx.clickEvent, function(event)\n            ctx.shopSelection.foregroundClick(event)\n            if ctx.rewardDetail:consume(name,event)then\n                local touch=event and event.touchId\n                if input and input.released and (touch==nil or input.released.touch==touch) then input.released=nil end\n                return false,'inspected'",
    "after": "        hit:AddCursorEventListener(ctx.clickEvent, function(event)\n            if not ctx.nativeAlive(hit) then return false end\n            ctx.shopSelection.foregroundClick(event)\n            if ctx.rewardDetail:consume(name,event)then\n                clearInspectedRelease(input,event)\n                return false,'inspected'"
   }
  ]
 },
 "src/lua/abyss_node_ui_lifecycle.lua": {
  "path": "src/lua/abyss_node_ui_lifecycle.lua",
  "beforeSha256": "7b8170a1edaa2e7f59a429948fb742251ee4d75ba24f6b49a1788197f6904365",
  "beforeBlob": "84841ed8510ae854b2b175160bd2f6d763e57089",
  "afterSha256": "0568694b1d3840a7094f51820e7caa7ead3cdce945855d7b863e8c53c193c3ea",
  "afterBlob": "4784c3823d38d58b3781272f4a9785a397441dc4",
  "hunks": [
   {
    "at": 27,
    "before": "function M.install(ctx)\n    local function stagedVisibleEvent(node)",
    "after": "function M.install(ctx)\n    function ctx.self:onEngineDestroy()\n        if self.destroyed then return end\n        self.destroyed,self.visible=true,false\n        ctx.retireActions()\n        ctx.retireFeedback()\n        ctx.retireMatch()\n        self.run,self.map,self.renderRun,self.renderMap=nil,nil,nil,nil\n        self.view,self.result,self.nodeId,self.actions,self.notice=nil,nil,nil,{},''\n        self.pendingOwner,self.rareCampFlow,self.upgradeRows,self.removeRows,self.offerRows=nil,nil,nil,nil,nil\n        self.merchantRun,self.merchantNode=nil,nil\n        ctx.run,ctx.map,ctx.shopRun,ctx.shopMap,ctx.shopId=nil,nil,nil,nil,nil\n        ctx.eventCards,ctx.inspectCards,ctx.shopNotification=nil,{},nil\n        ctx.skinFaces,ctx.artFaces={},{}\n        ctx.campUI:onEngineDestroy()\n        ctx.roomMotion.active,self.presentationBusy=nil,nil\n        ctx.retireShop()\n    end\n\n    local function stagedVisibleEvent(node)"
   },
   {
    "at": 50,
    "before": "    function ctx.self:resize(width, height)\n        ctx.resetButtons()\n        ctx.shopSelection:clear()",
    "after": "    function ctx.self:resize(width, height)\n        if not ctx.resetButtons() then return end\n        ctx.shopSelection:clear()"
   },
   {
    "at": 63,
    "before": "    function ctx.self.prepare(_,dt)\n        -- Resource/skin work may run behind the publication cover. Match clocks,",
    "after": "    function ctx.self.prepare(_,dt)\n        if not ctx.nativeAlive() then return end\n        -- Resource/skin work may run behind the publication cover. Match clocks,"
   },
   {
    "at": 72,
    "before": "    function ctx.self:update(dt)\n        self:prepare(dt)\n        ctx.roomMotion:update(dt)",
    "after": "    function ctx.self:update(dt)\n        if not ctx.nativeAlive() then return end\n        self:prepare(dt)\n        if not ctx.nativeAlive() then return end\n        ctx.roomMotion:update(dt)"
   },
   {
    "at": 109,
    "before": "\n    function ctx.self:setVisible(value,retainPage,renderByHost)\n        assert(type(value) == \"boolean\", \"node visibility must be boolean\")\n        if value and not self.run then return false, \"node_unbound\" end\n        if not value then\n            ctx.resetButtons();ctx.shopSelection:clear();ctx.roomMotion:cancel();ctx.cancelShop(false)\n            if not retainPage then\n                ctx.invalidateShopVisuals()\n                ctx.campUI:hide()\n                for box in pairs(ctx.artFaces)do CardDisplay.clearNativeArt(box)end;ctx.artFaces={}\n            end\n        end\n        local wasVisible = self.visible",
    "after": "\n    local function hidePage(retainPage)\n        if not ctx.resetButtons() then return false end\n        ctx.shopSelection:clear();ctx.roomMotion:cancel();ctx.cancelShop(false)\n        if not retainPage then\n            ctx.invalidateShopVisuals()\n            ctx.campUI:hide()\n            for box in pairs(ctx.artFaces)do CardDisplay.clearNativeArt(box)end;ctx.artFaces={}\n        end\n        return ctx.nativeAlive()\n    end\n\n    function ctx.self:setVisible(value,retainPage,renderByHost)\n        assert(type(value) == \"boolean\", \"node visibility must be boolean\")\n        if not ctx.nativeAlive() then self:onEngineDestroy();return false,'panel_hidden' end\n        if value and not self.run then return false, \"node_unbound\" end\n        if not value and not hidePage(retainPage) then return false,'panel_hidden' end\n        local wasVisible = self.visible"
   },
   {
    "at": 136,
    "before": "        end\n        ctx.root:SetVisible(value or retainPage==true)",
    "after": "        end\n        if not ctx.nativeAlive() then return false,'panel_hidden' end\n        ctx.root:SetVisible(value or retainPage==true)"
   },
   {
    "at": 145,
    "before": "        self:setVisible(false)\n        self.view,self.result,self.nodeId,self.actions,self.notice=nil,nil,nil,{},''",
    "after": "        self:setVisible(false)\n        if self.destroyed then return end\n        self.view,self.result,self.nodeId,self.actions,self.notice=nil,nil,nil,{},''"
   },
   {
    "at": 175,
    "before": "        local self = ctx.self\n        if not self.visible or ctx.options.inputCovered and ctx.options.inputCovered() then return false, \"panel_hidden\" end",
    "after": "        local self = ctx.self\n        if not ctx.nativeAlive() then return false,'panel_hidden' end\n        if not self.visible or ctx.options.inputCovered and ctx.options.inputCovered() then return false, \"panel_hidden\" end"
   }
  ]
 },
 "src/lua/abyss_node_ui_shop.lua": {
  "path": "src/lua/abyss_node_ui_shop.lua",
  "beforeSha256": "88fe57cf8d3e5c98b4d6556343ba10d11e93d780915b2f071c33ded45c8bf866",
  "beforeBlob": "714f6a26fc3ce61efd846657c696aef7b1453f05",
  "afterSha256": "26d18670459205f4e56c4d7cd7ddddf8598448e0464e684f876aa35371ae95fd",
  "afterBlob": "29041276293e3aa094acca75ec631d87daeb371e",
  "hunks": [
   {
    "at": 20,
    "before": "            hit:AddCursorEventListener(cursor.CursorDown,function(event)\n                observed=true;released=nil",
    "after": "            hit:AddCursorEventListener(cursor.CursorDown,function(event)\n                if not ctx.nativeAlive(hit) then return end\n                observed=true;released=nil"
   },
   {
    "at": 39,
    "before": "        hit:AddCursorEventListener(ctx.clickEvent,function(event)\n            if observed then",
    "after": "        hit:AddCursorEventListener(ctx.clickEvent,function(event)\n            if not ctx.nativeAlive(hit) then return false end\n            if observed then"
   },
   {
    "at": 141,
    "before": "    end\n    function ctx.shopBackRetiring() return closing end",
    "after": "    end\n    function ctx.retireShop()\n        ctx.shopEpoch=(ctx.shopEpoch or 0)+1\n        held,released,ctx.shopPointerOpened=nil,nil,nil\n        ctx.self.shopBusy,ctx.self.shopOpen=nil,false\n        local selection=ctx.shopSelection\n        if selection.resetOutside then selection.resetOutside() end\n        selection.entries,selection.selected,selection.focus={},nil,nil\n        ctx.invalidateShopVisuals()\n    end\n    function ctx.shopBackRetiring() return closing end"
   },
   {
    "at": 157,
    "before": "        end\n        ctx.resetButtons()\n        ctx.self.shopOpen, elapsed, rug, closing = true, 0, height(), false",
    "after": "        end\n        if not ctx.resetButtons() then return false,'panel_hidden' end\n        ctx.self.shopOpen, elapsed, rug, closing = true, 0, height(), false"
   },
   {
    "at": 179,
    "before": "        ctx.shopSelection:clear()\n        ctx.resetButtons()\n        ctx.shopEpoch = ctx.shopEpoch + 1",
    "after": "        ctx.shopSelection:clear()\n        if not ctx.resetButtons() then return false,'panel_hidden' end\n        ctx.shopEpoch = ctx.shopEpoch + 1"
   }
  ]
 },
 "src/lua/abyss_rounded_button.lua": {
  "path": "src/lua/abyss_rounded_button.lua",
  "beforeSha256": "17abb2c505d990cda010e64593888729684da1da911990c24599fb0cd0488b69",
  "beforeBlob": "007dce52b4328cee2f2224126056ee9b575ac5b6",
  "afterSha256": "3bdac0aacda55adf4b18d74517f711700f0eb9ea02d8f274747992475ec1045a",
  "afterBlob": "85c731e6cb3f9ec1038a1206afa5e717a06ac5bf",
  "hunks": [
   {
    "at": 1,
    "before": "\nfunction M.paint(chrome, palette, color)\n    if not color then return end\n    for index, name in ipairs({'rim', 'cloth'}) do\n        local token = palette[index]\n        local ink = color(token.r, token.g, token.b, token.a)\n        for _, part in ipairs(chrome:GetChild(name):GetChildren()) do\n            part.imageColor = ink\n        end\n    end",
    "after": "\nlocal function current(owns,control)\n    return not owns or owns() and control.alive~=false\nend\nlocal function paintLayer(chrome,name,ink,owns)\n    if not current(owns,chrome) then return end\n    local layer=chrome:GetChild(name)\n    if not current(owns,layer) then return end\n    local parts=layer:GetChildren()\n    if not current(owns,layer) then return end\n    for _,part in ipairs(parts)do\n        if not current(owns,part) then return end\n        part.imageColor=ink\n    end\nend\n\nfunction M.paint(chrome, palette, color, owns)\n    if not color then return end\n    for index, name in ipairs({'rim', 'cloth'}) do\n        if not current(owns,chrome) then return end\n        local token = palette[index]\n        local ink = color(token.r, token.g, token.b, token.a)\n        paintLayer(chrome,name,ink,owns)\n    end"
   }
  ]
 },
 "tests/node-ui-layout.test.mjs": {
  "path": "tests/node-ui-layout.test.mjs",
  "beforeSha256": "2aecac00f1d269b9b1e7d0b3af07969bd175d32265824a3018f304f3d84c31c7",
  "beforeBlob": "9b1bbb31b53f5e20dda145429c01d9e063a03e32",
  "afterSha256": "40227b706247871db29e9b0b5c77877f3fd2976e096c6218b96c0b150dba4e59",
  "afterBlob": "e1b8934f77b3e64fc6040725e85b8d761fcc0f34",
  "hunks": [
   {
    "at": 4,
    "before": "import { nativeTheme } from '../scripts/native-ui-theme.mjs';\n",
    "after": "import { nativeTheme } from '../scripts/native-ui-theme.mjs';\nimport {runLua} from '../scripts/test-lua.mjs';\nimport {luaTimeoutMs} from '../scripts/ci-timeout-policy.mjs';\n\ntest('retired node callbacks release the old state and stop before accessing native controls',()=> {\n const result=runLua('tests/lua/support/hotfix_aud15_node_retirement.lua');\n assert.equal(result.status,0,result.stdout+result.stderr);\n assert.match(result.stdout,/AUD15_NODE_RETIREMENT_PASS native destruction=10/);\n assert.match(result.stdout,/AUD15_NODE_REENTRY_PASS/);\n});\n\ntest('live node entry points stop when native feedback destroys their owner',()=> {\n const result=runLua('tests/lua/support/node_retirement_entrypoints.lua');\n assert.equal(result.status,0,result.stdout+result.stderr);\n assert.match(result.stdout,/NODE_RETIREMENT_ENTRYPOINTS_PASS/);\n});\n\ntest('official node feedback stops after native frame and chrome callbacks retire its owner',async t=>{\n const {mkdtempSync,mkdirSync,readdirSync,rmSync}=await import('node:fs');\n const {join,resolve}=await import('node:path');\n const {spawnSync}=await import('node:child_process');\n const {createRequire}=await import('node:module');\n const {buildLuaData,luaString}=await import('../scripts/build-lua-data.mjs');\n const {buildUI}=await import('../scripts/build-ui.mjs');\n const base=resolve('.artifacts/test-tmp');mkdirSync(base,{recursive:true});\n const out=mkdtempSync(join(base,'node-feedback-'));t.after(()=>rmSync(out,{recursive:true,force:true}));\n buildLuaData('data',join(out,'abyss_data.lua'));buildUI(out,undefined,{officialAssets:true});\n const preloads=readdirSync(out).filter(n=>n.endsWith('.lua')).map(n=>\n  `package.preload[${luaString(n.slice(0,-4))}]=function(...)return assert(loadfile(${luaString(join(out,n).replaceAll('\\\\','/'))})) (...) end`).join('\\n');\n const body=`package.path='src/lua/?.lua;'..package.path\\n${preloads}\\ndofile('tests/lua/support/node_feedback_retirement.lua')`;\n const require=createRequire(import.meta.url);\n const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',body],\n  {encoding:'utf8',timeout:luaTimeoutMs.heavy,maxBuffer:2*1024*1024});\n assert.ifError(result.error);assert.equal(result.status,0,result.stdout+result.stderr);\n assert.match(result.stdout,/NODE_FEEDBACK_RETIREMENT_PASS/);\n});\n"
   }
  ]
 },
 "tests/helpers/replay-reviewed-selection.mjs": {
  "path": "tests/helpers/replay-reviewed-selection.mjs",
  "beforeSha256": "11050a9a7a6e5745e79a47812a5bca202bb72ffb299bcc2513909d7fb1cdca5d",
  "beforeBlob": "d1d2fc39ca847a6335c0bfdfe74b8d89c28091b5",
  "afterSha256": "feab866888dfc583417e08914d2c2b6b72df2a4204240e887acab9b9e4395950",
  "afterBlob": "56132dfd15d96258319c7d0bd51c592a288e2cd7",
  "hunks": [
   {
    "at": 0,
    "before": "import assert from 'node:assert/strict';",
    "after": "import {readCurrentNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport assert from 'node:assert/strict';"
   },
   {
    "at": 32,
    "before": "export function readSelectionProductionOwners(read,readOwner){\n read=readCurrentNeowSource(readCurrentRetirementSource(read));\n const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead(read,(path,raw)=>{",
    "after": "export function readSelectionProductionOwners(read,readOwner){\n read=readCurrentNeowSource(readCurrentRetirementSource(readCurrentNodeDestroy(read)));\n const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead(read,(path,raw)=>{"
   }
  ]
 }
});

export function beforeHotfixNodeDestroy(path,raw){
 const row=Object.hasOwn(receipts,path)?receipts[path]:undefined;
 if(!row)return raw;
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return raw;
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n'))return raw;
 if(!exactSourceMatches(lf,{sha256:row.afterSha256,gitBlob:row.afterBlob}))return raw;
 const prior=restoreExactFixtureHunks(row,path,lf);
 assert(exactSourceMatches(prior,{sha256:row.beforeSha256,gitBlob:row.beforeBlob}),
  'exact previous native Node owner: '+path);
 const restored=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(restored):restored;
}

export function readCurrentNodeDestroy(read){
 return (path,...args)=>{
  const raw=read(path,...args);
  if(!path.startsWith('src/lua/')||!Object.hasOwn(receipts,path))return raw;
  const prior=beforeHotfixNodeDestroy(path,raw);
  assert.notStrictEqual(prior,raw,'fresh current production owner: '+path+' (production source)');
  return prior;
 };
}

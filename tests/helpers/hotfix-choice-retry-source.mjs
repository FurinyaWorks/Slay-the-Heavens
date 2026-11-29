import assert from 'node:assert/strict';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {exactSourceMatches} from './source-fingerprint.mjs';

// Restore the reviewed source for historical owners following mandatory choice recovery.
const rows=[
 {
  "path": "src/lua/abyss_choice_ui.lua",
  "beforeSha256": "3a640eb557dd91d4982a45dfed9d0d9450c2b0455286d0b133d56bd5c0a4e50d",
  "beforeBlob": "216a24482e6dec6893c4ab96f853e2c6c2fe13d7",
  "afterSha256": "f149a353a0ee233316d74a4f39afa509c4cd7ad0186afe7bb46beccf292bf390",
  "afterBlob": "8ea24424bdfb588292b4e7e096395e7802dc757a",
  "hunks": [
   {
    "at": 99,
    "before": "            and #c.battle.hand==c.handSize and #c.battle.draw==c.drawSize\n            and matches(candidates(c.run,kind,choice),c.cards,kind)\n    end\n    local function limit() return view.context.kind==\"scry\" and #view.cards or view.context.count or 1 end",
    "after": "            and #c.battle.hand==c.handSize and #c.battle.draw==c.drawSize\n            and matches(candidates(c.run,kind,choice),c.cards,kind)\n    end\n    function view:ownsRecovery(context)\n        return context~=nil and self.context==context and fresh()\n            and context.battle.combatGeneration==context.combatGeneration\n    end\n    local function limit() return view.context.kind==\"scry\" and #view.cards or view.context.count or 1 end"
   }
  ]
 },
 {
  "path": "src/lua/abyss_game_ui.lua",
  "beforeSha256": "9d34cad273509c0c511db125bf8021bd8c27cf2e568e2cc2298ac199e0c81983",
  "beforeBlob": "0e41ce37590817512799958a6a7d5faaf02e4a54",
  "afterSha256": "718a44cf974e9ee4707f34e5e0e7bbd22a87b98de1b1fbe803568a768a9eefe9",
  "afterBlob": "0034f9ef0ff1d98050f935684329c6494718eb2c",
  "hunks": [
   {
    "at": 75,
    "before": "    cover:GetChild('blocker'):AddCursorEventListener(clickEvent,function()return true end)\n    local cancel=cover:GetChild('cancel'):GetChild('hit')\n    local function canRecover()return self.pageReveal.state=='failed' and (not self.exitOpen or self.routeOpen) end\n    function self.recoverPage(_)\n        if not canRecover()then return false end\n        if self.routeOpen then return self:closeExit() end\n        if self.deckUI.paged then return self:closeDeck() end\n        return self:openMenu()\n    end\n    local function recover()return self:recoverPage()end\n    cancel:AddCursorEventListener(clickEvent,recover)\nend\nfunction M.new(root, data, presentation, clickEvent, platform)",
    "after": "    cover:GetChild('blocker'):AddCursorEventListener(clickEvent,function()return true end)\n    local cancel=cover:GetChild('cancel'):GetChild('hit')\n    Navigation.bindRecovery(self,cancel,clickEvent,platform.cursorEvents)\nend\nfunction M.new(root, data, presentation, clickEvent, platform)"
   }
  ]
 },
 {
  "path": "src/lua/abyss_game_ui_navigation.lua",
  "beforeSha256": "5284537778612176f6f9c41b52f10a7745819f648d9b5b3c3a35ed1e72bdeaef",
  "beforeBlob": "bb167ee22d979b9e6f65e9730877d8ce4abd606c",
  "afterSha256": "0176e3e5af720501f6f88e884678304bd8ffe697f05d204945107a843c5c56df",
  "afterBlob": "60437bac7fafcb3f1f5e2baaf0432ab1c6f073d5",
  "hunks": [
   {
    "at": 3,
    "before": "local Theme=require('abyss_theme')\nlocal Nodes=require('abyss_nodes')\nlocal M={}\n",
    "after": "local Theme=require('abyss_theme')\nlocal Nodes=require('abyss_nodes')\nlocal PageReveal=require('abyss_page_reveal')\nlocal M={}\n"
   },
   {
    "at": 86,
    "before": "    return not self.routeOpen or Theme.presentationProfile=='official-assets-first'\nend\nlocal function choiceBlocksMenu(self)\n    local choice=self.choiceUI",
    "after": "    return not self.routeOpen or Theme.presentationProfile=='official-assets-first'\nend\n\nlocal function recoverPage(self)\n    local gate=self.pageReveal\n    local intent=gate.intent\n    if gate.state~='failed' or not intent or self.exitOpen and not self.routeOpen then return false end\n    if intent.mandatoryChoice then\n        if intent.page=='choicePanel' and not self.choiceUI:ownsRecovery(intent.overlayRevision) then return false end\n        return gate:retryChoice(PageReveal.intent(self))\n    end\n    if self.routeOpen then return self:closeExit() end\n    if self.deckUI.paged then return self:closeDeck() end\n    return self:openMenu()\nend\n\nfunction M.bindRecovery(self,hit,clickEvent,cursor)\n    local gate=self.pageReveal\n    local press\n    local observed={}\n    local function recover()\n        press=nil\n        return recoverPage(self)\n    end\n    self.recoverPage=recover\n    if not (cursor and cursor.CursorDown and cursor.CursorUp) then\n        hit:AddCursorEventListener(clickEvent,recover)\n        return\n    end\n    local function touch(event) return event and event.touchId end\n    hit:AddCursorEventListener(cursor.CursorDown,function(event)\n        local id=touch(event)\n        observed[id~=nil]=true\n        press={touch=id,epoch=gate.state=='failed' and gate.epoch}\n    end)\n    hit:AddCursorEventListener(cursor.CursorUp,function(event)\n        if press and press.touch==touch(event) then press.released=true end\n    end)\n    local function cancel(event)\n        local id=touch(event)\n        if press and (id==nil or press.touch==id) then press=nil end\n    end\n    for _,event in pairs({cursor.CursorExit,cursor.CursorEndDrag}) do hit:AddCursorEventListener(event,cancel) end\n    hit:AddCursorEventListener(clickEvent,function(event)\n        -- Ordinary Back recovery retains the Click-only path.\n        if gate.state~='failed' or not gate.intent.mandatoryChoice then return recover() end\n        local id=touch(event)\n        if press and press.touch==id then\n            local token=press;press=nil\n            if not token.released or token.epoch~=gate.epoch then return false end\n        elseif observed[id~=nil] then\n            return false\n        end\n        return recover()\n    end)\nend\nlocal function choiceBlocksMenu(self)\n    local choice=self.choiceUI"
   }
  ]
 },
 {
  "path": "src/lua/abyss_page_reveal.lua",
  "beforeSha256": "e78b78ff3db4c173736839b87c9fdc001f5aa5e2f192f297f2ff46b9fce76485",
  "beforeBlob": "9ef23fdb2e68b008903ade8eef3575789bb651a8",
  "afterSha256": "efe6c8601f2c29e1476a7087d1192aef72e8734bfd4ba85d9ec920fdde3f5da7",
  "afterBlob": "fe525ca1d398f1c66d44fa37cc23a989e66a953a",
  "hunks": [
   {
    "at": 8,
    "before": "local function same(a,b,except)\n    if not a or not b then return false end\n    for key,value in pairs(a)do if key~=except and b[key]~=value then return false end end\n    for key,value in pairs(b)do if key~=except and a[key]~=value then return false end end\n    return true\nend",
    "after": "local function same(a,b,except)\n    if not a or not b then return false end\n    -- A changed retry owner does not require a new presentation transition.\n    for key,value in pairs(a)do if key~=except and key~='deckChoiceRecovery' and b[key]~=value then return false end end\n    for key,value in pairs(b)do if key~=except and key~='deckChoiceRecovery' and a[key]~=value then return false end end\n    return true\nend"
   },
   {
    "at": 46,
    "before": "    if page=='choicePanel' then return owner.choiceUI.context,nil,owner.choiceUI.page end\nend\nfunction M.intent(owner)\n    local run=owner.run or {};local page=pageFor(owner)",
    "after": "    if page=='choicePanel' then return owner.choiceUI.context,nil,owner.choiceUI.page end\nend\nlocal function mandatoryChoice(owner,page)\n    return page=='choicePanel' or page=='deckPanel' and owner.deckUI.choiceToken~=nil\nend\nlocal function deckChoiceRecovery(owner,page,run)\n    if page~='deckPanel' then return end\n    local deck,battle=owner.deckUI,run.combat\n    local pending=battle and battle.pendingChoice\n    if not pending or deck.run~=run or deck.battle~=battle or pending.token~=deck.choiceToken\n        or run.combatGeneration~=battle.combatGeneration or battle.phase~='player' then return end\n    return {pending=pending,token=pending.token,generation=run.combatGeneration,turn=battle.turn}\nend\nfunction M.intent(owner)\n    local run=owner.run or {};local page=pageFor(owner)"
   },
   {
    "at": 71,
    "before": "        rewards=run.phase=='reward' and battle.rewardScreen or nil,\n        overlayRevision=revision,details=details,detailPage=detailPage,overlayContent=content,\n        deckBrowser=page=='deckPanel' and owner.deckUI.browserShell==true and not details,\n        deckPaged=page=='deckPanel' and owner.deckUI.paged==true and not details}",
    "after": "        rewards=run.phase=='reward' and battle.rewardScreen or nil,\n        overlayRevision=revision,details=details,detailPage=detailPage,overlayContent=content,\n        mandatoryChoice=mandatoryChoice(owner,page),\n        deckChoiceRecovery=deckChoiceRecovery(owner,page,run),\n        deckBrowser=page=='deckPanel' and owner.deckUI.browserShell==true and not details,\n        deckPaged=page=='deckPanel' and owner.deckUI.paged==true and not details}"
   },
   {
    "at": 178,
    "before": "end\nlocal function needsRecovery(gate)\n    return gate.timedOut or gate.projectionError or gate.entry and gate.state=='failed'\nend\nfunction M.new(cover,ready,onIntent,frames,motion)",
    "after": "end\nlocal function needsRecovery(gate)\n    return gate.timedOut or gate.projectionError\n        or gate.state=='failed' and (gate.entry or gate.intent.mandatoryChoice)\nend\nfunction M.new(cover,ready,onIntent,frames,motion)"
   },
   {
    "at": 224,
    "before": "            self.state='preparing';self.error=nil;resetWait(self)\n        end\n    end\n    function gate:takeProjectionRetry()",
    "after": "            self.state='preparing';self.error=nil;resetWait(self)\n        end\n    end\n    function gate:retryChoice(intent)\n        if self.state~='failed' or not self.intent.mandatoryChoice or not same(self.intent,intent) then return false end\n        if self.intent.page=='deckPanel' and not same(self.intent.deckChoiceRecovery,intent.deckChoiceRecovery) then return false end\n        self:retryPreparation()\n        return self:paint(true)\n    end\n    function gate:takeProjectionRetry()"
   },
   {
    "at": 480,
    "before": "        return gate.epoch==ticket\n    end\n    local function paintRecovery(self,failed,ticket,narration)\n        local message=cover:GetChild('message')\n        if self.epoch~=ticket then return false end\n        if message then\n            local show=failed or not narration and self.state=='preparing' and self.wait>=slowWait\n            local text=failed and '画面暂未准备完成，可返回。' or '正在准备画面…'\n            if message.visible~=show then message:SetVisible(show)end\n            if self.epoch~=ticket then return false end\n            if message.text~=text then message.text=text end\n        end\n        local recovery=cover:GetChild('cancel')\n        if self.epoch~=ticket then return false end\n        if recovery and recovery.visible~=failed then recovery:SetVisible(failed)end\n        return self.epoch==ticket",
    "after": "        return gate.epoch==ticket\n    end\n    local function paintRecoveryMessage(failed,ticket,narration,retry)\n        local message=cover:GetChild('message')\n        if gate.epoch~=ticket then return false end\n        if not message then return true end\n        local show=failed or not narration and gate.state=='preparing' and gate.wait>=slowWait\n        local text=retry and '画面暂未准备完成，可重试。'\n            or failed and '画面暂未准备完成，可返回。' or '正在准备画面…'\n        if message.visible~=show then message:SetVisible(show)end\n        if gate.epoch~=ticket then return false end\n        if message.text~=text then message.text=text end\n        return gate.epoch==ticket\n    end\n    local defaultRecoveryLabel\n    local function paintRecoveryLabel(recovery,retry,ticket)\n        local label=recovery:GetChild('label')\n        if gate.epoch~=ticket then return false end\n        if not label then return true end\n        defaultRecoveryLabel=defaultRecoveryLabel or label.text\n        local text=retry and '重试' or defaultRecoveryLabel\n        if label.text~=text then label.text=text end\n        return gate.epoch==ticket\n    end\n    local function paintRecovery(self,failed,ticket,narration)\n        local retry=failed and self.intent.mandatoryChoice\n        if not paintRecoveryMessage(failed,ticket,narration,retry)then return false end\n        local recovery=cover:GetChild('cancel')\n        if self.epoch~=ticket then return false end\n        if recovery and failed and (retry or defaultRecoveryLabel)\n            and not paintRecoveryLabel(recovery,retry,ticket) then return false end\n        if recovery and recovery.visible~=failed then recovery:SetVisible(failed)end\n        return self.epoch==ticket"
   },
   {
    "at": 631,
    "before": "        if not self:request(intent) and not unchanged then return false end\n        if not same(intent,self.intent)then return false end\n        if self.state=='visible' or needsRecovery(self)then return false end\n        local ticket=self.epoch\n        local value,reason,progress=readiness(ready,intent)",
    "after": "        if not self:request(intent) and not unchanged then return false end\n        if not same(intent,self.intent)then return false end\n        if self.state=='visible' then\n            self.intent.deckChoiceRecovery=intent.deckChoiceRecovery\n            return false\n        end\n        if needsRecovery(self)then return false end\n        local ticket=self.epoch\n        local value,reason,progress=readiness(ready,intent)"
   }
  ]
 }
];
const rewardPublication=Object.freeze({
 "path": "src/lua/abyss_page_reveal.lua",
 "beforeSha256": "efe6c8601f2c29e1476a7087d1192aef72e8734bfd4ba85d9ec920fdde3f5da7",
 "beforeBlob": "fe525ca1d398f1c66d44fa37cc23a989e66a953a",
 "afterSha256": "f903f2f28df430154ddf9d4ed6ce8a10841a94fbbc543c46d63e70f09ed0612d",
 "afterBlob": "bb951abcb4c808e2777d7c0d063a31c1b65faeab",
 "hunks": [
  {
   "at": 16,
   "before": "    local before=ticket.intent\n    if same(before,intent) then return true end\n    if not roomPainted or not ticket.fast or before.page~='nodePanel'\n        or before.nodeType~='event' or not before.event then return false end\n    local painted={}\n    for key,value in pairs(before)do painted[key]=value end",
   "after": "    local before=ticket.intent\n    if same(before,intent) then return true end\n    if not roomPainted or not ticket.fast then return false end\n    -- A reward paint can initialize the list on the battle already on screen.\n    if before.page=='battlePanel' and before.battle and before.phase=='reward' and before.rewards==nil\n        and intent.rewards=='list' and same(before,intent,'rewards') then\n        ticket.changed=true\n        return true\n    end\n    if before.page~='nodePanel' or before.nodeType~='event' or not before.event then return false end\n    local painted={}\n    for key,value in pairs(before)do painted[key]=value end"
  }
 ]
});
const bindings=new Map(rows.map(row=>[row.path,row]));
function choiceRetryBinding(raw,proof){
 if(!proof)return;
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return;
 const lf=source.replaceAll('\r\n','\n');
 if(source!==lf&&source!==lf.replaceAll('\n','\r\n'))return;
 const identity={sha256:proof.afterSha256,gitBlob:proof.afterBlob};
 if(exactSourceMatches(lf,identity))return {lf,source,buffered};
}
function restoreChoiceRetry(path,raw,proof){
 const binding=choiceRetryBinding(raw,proof);
 if(!binding)return raw;
 const {lf,source,buffered}=binding;
 const restored=restoreExactFixtureHunks(proof,path,lf);
 assert(exactSourceMatches(restored,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}),
  'complete choice recovery or reward publication predecessor: '+path);
 const output=source===lf?restored:restored.replaceAll('\n','\r\n');
 return buffered?Buffer.from(output):output;
}

const deckOpeningSources=Object.freeze({
 "src/lua/abyss_page_reveal.lua": {
  "path": "src/lua/abyss_page_reveal.lua",
  "beforeSha256": "f903f2f28df430154ddf9d4ed6ce8a10841a94fbbc543c46d63e70f09ed0612d",
  "beforeBlob": "bb951abcb4c808e2777d7c0d063a31c1b65faeab",
  "afterSha256": "4701fddd1a25feffb3d95c45858fb8f1669b3e7fad7f9944ebd06894048f2414",
  "afterBlob": "40fe53b62d9cc2d18f51df590780fff157e4469f",
  "hunks": [
   {
    "at": 390,
    "before": "    end\n    local function enableEntry(intent)\n        local entry=gate.entry;gate.entry=nil\n        trace(entry,'input_enabled',intent.page)\n        return true,not entry\n    end",
    "after": "    end\n    local function enableEntry(intent,preparedOpening)\n        local entry=gate.entry;gate.entry=nil\n        trace(entry,'input_enabled',intent.page)\n        return true,not (entry or preparedOpening)\n    end"
   },
   {
    "at": 612,
    "before": "    end\n    local function publishReadyPage(intent,ticket,narrating)",
    "after": "    end\n    local function preparedDeckOpening(intent)\n        local previous=gate.published\n        -- Uncover the prepared deck without repainting its already current base.\n        return intent.deckPaged and gate.localFrame~=nil and previous and previous.page~=intent.page\n            and previous.phase==intent.phase and sameBase(intent,previous)\n    end\n    local function publishReadyPage(intent,ticket,narrating)"
   },
   {
    "at": 625,
    "before": "        local immediateMap=isMapOverlayChange(gate.published,intent)\n        gate.published=intent;gate.roomEntry=nil;gate.armed=nil;gate.error=nil",
    "after": "        local immediateMap=isMapOverlayChange(gate.published,intent)\n        local preparedOpening=preparedDeckOpening(intent)\n        gate.published=intent;gate.roomEntry=nil;gate.armed=nil;gate.error=nil"
   },
   {
    "at": 634,
    "before": "        if ticket~=gate.epoch then return false end\n        if gate.state=='visible' then logVisible(intent,ticket);return enableEntry(intent)end\n        return true,not gate.entry",
    "after": "        if ticket~=gate.epoch then return false end\n        if gate.state=='visible' then logVisible(intent,ticket);return enableEntry(intent,preparedOpening)end\n        return true,not gate.entry"
   }
  ]
 },
 "tests/lua/support/deck_browser_cases.lua": {
  "path": "tests/lua/support/deck_browser_cases.lua",
  "beforeSha256": "d286540913007aceaa37851bc32bef8430fbc237dca7944a05193b1c025e37a8",
  "beforeBlob": "91724dec421aa067d37140aeaed1897b1e59c18a",
  "afterSha256": "9ace7b7ce90bb55a6176bb14ee4fa60daf61d63360b28db5519e6befd455fd62",
  "afterBlob": "bdc39149e8ff8b4b05fe77faa7703d7590a9f65c",
  "hunks": [
   {
    "at": 111,
    "before": "\nlocal function verifyWarmModels()\n    local original,definitions=F.Combat.cardDefinition,0",
    "after": "\nlocal function trackHostRefresh()\n    local refresh,count=host.refresh,0\n    function host:refresh(...)\n        count=count+1\n        return refresh(self,...)\n    end\n    return function()\n        host.refresh=refresh\n        return count\n    end\nend\n\nlocal function verifyWarmModels()\n    local openRefreshes=trackHostRefresh()\n    local original,definitions=F.Combat.cardDefinition,0"
   },
   {
    "at": 138,
    "before": "    assert(definitions==0,'warm permanent pages recomputed card definitions')\n    stale.listeners.up({touchId=30})",
    "after": "    assert(definitions==0,'warm permanent pages recomputed card definitions')\n    assert(openRefreshes()==20,'uncovering a prepared deck repainted the Host')\n    stale.listeners.up({touchId=30})"
   },
   {
    "at": 233,
    "before": "host:refresh();settle()\nassert(host:openDeck('draw'));settle()\nassert(deck.cards[1].uid==1020 and run.combat.draw[1].uid==1001)",
    "after": "host:refresh();settle()\nlocal drawOpenRefreshes=trackHostRefresh()\nassert(host:openDeck('draw'));settle()\nassert(drawOpenRefreshes()==1,'uncovering a prepared combat pile repainted the Host')\nassert(deck.cards[1].uid==1020 and run.combat.draw[1].uid==1001)"
   }
  ]
 }
});

export function beforeHotfixDeckOpeningPublication(path,raw){
 return restoreChoiceRetry(path,raw,Object.hasOwn(deckOpeningSources,path)?deckOpeningSources[path]:undefined);
}

function beforeRewardPublication(path,raw){
 return path===rewardPublication.path?restoreChoiceRetry(path,raw,rewardPublication):raw;
}

export function beforeHotfixChoiceRetry(path,raw){
 return restoreChoiceRetry(path,beforeRewardPublication(path,beforeHotfixDeckOpeningPublication(path,raw)),bindings.get(path));
}

export function beforeCurrentHotfixChoiceRetry(path,raw,message='fresh current production owner: '){
 const opening=beforeHotfixDeckOpeningPublication(path,raw);
 if(path===rewardPublication.path)assert.notEqual(opening,raw,message+path);
 const published=beforeRewardPublication(path,opening);
 if(path===rewardPublication.path)assert.notEqual(published,opening,message+path);
 const prior=restoreChoiceRetry(path,published,bindings.get(path));
 if(bindings.has(path))assert.notEqual(prior,published,message+path);
 return prior;
}

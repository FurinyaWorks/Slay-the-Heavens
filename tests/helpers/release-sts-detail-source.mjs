import {beforeMapOwnerExtractionConfig} from './boss-map-scroll-source.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {beforeHotfixRetirementSource} from './hotfix-retirement-source.mjs';

// The combined replay verifies its old owners byte-for-byte. Admit only the
// reviewed STS details replacements before entering that frozen proof.
const archive=readFileSync(new URL('../fixtures/release-sts-detail-source.json.gz',import.meta.url));
assert.equal(createHash('sha256').update(archive).digest('hex'),
 '8f755b932e94da02b8ed36d85b52a7c663a7fb896e1a55670d1504dbb8b07bf8','exact STS detail replay owners');
const {base,head,files}=JSON.parse(gunzipSync(archive));
assert.equal(base,'95b003d41a229218916d20785145cd4a7e9583fe');
assert.equal(head,'01863013d8647e991187b945b7f509b075637f33');
for(const [path,{before}] of Object.entries(files))
 assert(exactSourceMatches(before.source,before),'exact STS detail predecessor: '+path);

const owned=path=>Object.hasOwn(files,path);
const lineFormat=source=>{
 if(typeof source!=='string')return;
 const lf=source.replaceAll('\r\n','\n');
 if(!lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n')))return lf;
};

// The pile return handler moved between the two reviewed deck owners. Replay
// only the exact pre-extraction source bytes for the historic detail graph.
const deckReturnOwners=Object.freeze({
 "src/lua/abyss_deck_ui.lua": {
  "current": {
   "sha256": "d7df73de29fbb74a427e14ba1cdeeb3e9cf4aace6361972b6c9754b7d149b8c2",
   "gitBlob": "5a000245a0808ddd27fcb0b6dea102a4c94e1a16"
  },
  "previous": {
   "sha256": "0b263921e73c8c0f3ce27c71db22c355855f5e3bec9d74d658ed6d3349036710",
   "gitBlob": "38e23ff6babd587c0cf91ebdb5a1c9daf392be94"
  },
  "hunks": [
   {
    "at": 9,
    "count": 2,
    "before": "local Pointer = require('abyss_pointer_input')\nlocal RoundedButton = require('abyss_rounded_button')\nlocal Browser = require('abyss_deck_browser')"
   },
   {
    "at": 17,
    "count": 2,
    "before": "local typeNames = NativeGrid.typeNames\n\nlocal function bindPileReturn(deck, button, platform, cursor, clickEvent, revision)\n    local hit,art=button:GetChild('hit'),button:GetChild('art')\n    local chrome=art:GetChild('roundedButton')\n    local palette=Theme.officialAssets.pileReturnPalette\n    local held,released,observed,hovered\n    local painted='normal'\n    local function available()\n        return deck.visible and deck.browserShell and not deck.choiceToken and not deck.detailOnly\n    end\n    local function current(token)\n        return token and available() and token.generation==deck.generation and token.run==deck.run\n            and token.revision==revision()\n    end\n    local function paint(state)\n        if painted==state then return end\n        painted=state\n        RoundedButton.paint(chrome,palette[state],platform.color)\n        local scale=state=='pressed' and Theme.layout.deckView.pressedScale or 1\n        art:SetLocalScale(scale,scale,1)\n    end\n    local function reset()\n        held,released,hovered=nil,nil,nil\n        paint('normal')\n    end\n    local function touch(event) return event and event.touchId end\n    if cursor.CursorEnter then\n        hit:AddCursorEventListener(cursor.CursorEnter,function()\n            if not available() or Pointer.blocked(platform) then return end\n            hovered=true\n            if not held then paint('hover') end\n        end)\n    end\n    for _,kind in pairs({cursor.CursorExit,cursor.CursorEndDrag})do\n        hit:AddCursorEventListener(kind,function(event)\n            local owner=held or released\n            if not owner or not event or owner.touch==touch(event) then reset() end\n        end)\n    end\n    if cursor.CursorDown and cursor.CursorUp then\n        hit:AddCursorEventListener(cursor.CursorDown,function(event)\n            if current(held) and held.touch~=touch(event) then return end\n            observed,held,released=true,nil,nil\n            if not available() or Pointer.blocked(platform) then reset();return end\n            if touch(event)~=nil then hovered=nil end\n            held={generation=deck.generation,run=deck.run,revision=revision(),touch=touch(event)}\n            paint('pressed')\n        end)\n        hit:AddCursorEventListener(cursor.CursorUp,function(event)\n            if not held or held.touch~=touch(event) then return end\n            released,held=current(held) and held or nil,nil\n            paint(released and hovered and 'hover' or 'normal')\n        end)\n    end\n    hit:AddCursorEventListener(clickEvent,function(event)\n        if not available() or Pointer.blocked(platform) then return false end\n        if observed or cursor.CursorDown and cursor.CursorUp and touch(event)~=nil then\n            if not current(released) or released.touch~=touch(event) then return false end\n            released=nil\n        end\n        return deck:back()\n    end)\n    return reset\nend\n\n-- ClientUIGridScrollerControl: current item size/spacing, top/bottom padding,"
   },
   {
    "at": 175,
    "count": 3,
    "before": "    local returnRevision=0\n    local resetPileReturn\n    local indexBases=setmetatable({},{__mode='k'})"
   },
   {
    "at": 494,
    "count": 3,
    "before": "        returnRevision=returnRevision+1\n        if resetPileReturn then resetPileReturn() end\n        invalidateDetailGrid()"
   },
   {
    "at": 760,
    "count": 3,
    "before": "        if self.visible then return false end\n        if resetPileReturn then resetPileReturn() end\n        self.openSession=self.openSession+1"
   },
   {
    "at": 983,
    "count": 3,
    "before": "            returnRevision=returnRevision+1\n            if resetPileReturn then resetPileReturn() end\n            local repaint=self.detailGridInvalidated"
   },
   {
    "at": 1037,
    "count": 3,
    "before": "        end\n        resetPileReturn=bindPileReturn(self,pileReturn,platform,cursor,clickEvent,function()return returnRevision end)\n    end"
   }
  ]
 },
 "src/lua/abyss_deck_browser.lua": {
  "current": {
   "sha256": "9a16152461dadcebb22876b7341015c621d37cd80b71576f49ba06a116427f96",
   "gitBlob": "0141d9abcdca972e612aff4df6ddc952b82bcefd"
  },
  "previous": {
   "sha256": "5dc828cfcad102aa8f13f8161006d8990b65abd949f9b5c6da3cf68dec49e4ae",
   "gitBlob": "16a1bad8edc9358ac6dad0adb020bcc1b889080b"
  },
  "hunks": [
   {
    "at": 3,
    "count": 3,
    "before": "local Theme = require('abyss_theme')\nlocal M = {pageSize=10}"
   },
   {
    "at": 320,
    "count": 67,
    "before": "end\nreturn M"
   }
  ]
 }
});
// #1108 retains a weak bookmark in the current deck browser. Historical
// owners still require the full pre-backflow source and its original hash.
const deckBookmarkOwners=Object.freeze({
 'src/lua/abyss_deck_ui.lua': {
  current:{sha256:'b1899419a940920043ecbab46f6834846687823988a04462ea71a5dc7bc010a6',gitBlob:'3c2dbbbb6e7cef3c15bfde3df89cd7f7c109dda8'},
  previous:{sha256:'d7df73de29fbb74a427e14ba1cdeeb3e9cf4aace6361972b6c9754b7d149b8c2',gitBlob:'5a000245a0808ddd27fcb0b6dea102a4c94e1a16'},
  hunks:[
   {at:891,count:3,before:"        if self.paged then\n            self.savedPage={entry=self.entry,battle=self.pileKind and self.battle,page=self.pageIndex}\n            pool:cancel()"},
  ],
 },
});
function beforeReviewedDeckOwner(path,source,owners){
 const row=Object.hasOwn(owners,path)&&owners[path];
 const lf=lineFormat(source);
 if(!row||lf===undefined||!exactSourceMatches(lf,row.current))return source;
 const lines=lf.split('\n');
 const {current,previous,hunks}=row;
 const prior=restoreExactFixtureHunks({path,beforeSha256:previous.sha256,afterSha256:current.sha256,
  hunks:hunks.map(({at,count,before})=>({at,before,after:lines.slice(at,at+count).join('\n')}))},path,lf);
 assert(exactSourceMatches(prior,previous),'exact reviewed deck owner predecessor: '+path);
 return source===lf?prior:prior.replaceAll('\n','\r\n');
}

export function beforeStsDetailSource(path,source){
 source=beforeHotfixRetirementSource(path,source);
 source=beforeMapOwnerExtractionConfig(path,source);
 source=beforeReviewedDeckOwner(path,source,deckBookmarkOwners);
 source=beforeReviewedDeckOwner(path,source,deckReturnOwners);
 const binding=owned(path)&&files[path];
 if(!binding||lineFormat(source)===undefined||!exactSourceMatches(source,binding.after))return source;
 return source.includes('\r\n')?binding.before.source.replaceAll('\n','\r\n'):binding.before.source;
}

export function readStsDetailOwners(read){
 if(typeof read!=='function')return read;
 const observed=new Map();
 return path=>{
  const raw=read(path);
  if(!owned(path))return raw;
  const value=lineFormat(raw)??raw;
  if(observed.has(path))assert.equal(value,observed.get(path),'combined linked owner identity: '+path+' changed during STS detail replay');
  else observed.set(path,value);
  return beforeStsDetailSource(path,raw);
 };
}

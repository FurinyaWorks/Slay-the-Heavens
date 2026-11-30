import assert from 'node:assert/strict';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

// Preserve the frozen shop inputs when replaying the approved desktop changes.
const receipts={
 "src/lua/abyss_shop_selection.lua": {
  "path": "src/lua/abyss_shop_selection.lua",
  "beforeSha256": "04d443a3cef79ac082bb006dc207f8379378f687da58ed2bb1297ac32a95024a",
  "beforeBlob": "9377813b2e083b5126c7fe3aa7ee562fe2a2d5ce",
  "afterSha256": "f38a881c9752a3f79227aa152fdeb191708a258c3927595684504bbba145c538",
  "afterBlob": "761696e131eab692e284feebe20a5bead2860c11",
  "hunks": [
   {
    "at": 73,
    "before": "    local state = { entries = {}, scales = {} }\n    local function mobile() return options.touchScreen and options.touchScreen() == true end",
    "after": "    local state = { entries = {}, scales = {} }\n    local retry = {}\n    local function mobile() return options.touchScreen and options.touchScreen() == true end"
   },
   {
    "at": 99,
    "before": "        if self.resetOutside then self.resetOutside() end\n        self.dirty=true\n        self.entries = {}",
    "after": "        if self.resetOutside then self.resetOutside() end\n        self.dirty,self.repaint=true,true\n        self.entries = {}"
   },
   {
    "at": 157,
    "before": "    function state:isSelected(key) return self.selected and self.selected.key == key end\n    local function paintCard(i,x,focused,amount)\n        local key='shopView/card'..i\n        local target=focused==key and L.hoverScale or 1\n        local scale=(state.scales[i] or 1)+(target-(state.scales[i] or 1))*amount\n        local moving=math.abs(scale-target)>=.001\n        if not moving then scale=target end\n        state.scales[i]=scale\n        local box=root:GetChild('card'..i)\n        box:SetLocalScale(scale,scale,1);box:SetAnchoredPosition(x,L.cardRows[i])\n        -- Only the focused face scales; other cards keep their resting anchors.\n        -- Counter-scale its hit area so animation never churns pointer focus.\n        local hit=box:GetChild('hit')\n        hit:SetLocalScale(1/scale,1/scale,1)\n        hit:SetAnchoredPosition(0,0)\n        box:GetChild('glow'):SetVisible(focused==key)\n        root:GetChild('price'..i):SetAnchoredPosition(x,L.priceRows[i]-(scale-1)*Theme.layout.card.size[2]/2)\n        return moving\n    end",
    "after": "    function state:isSelected(key) return self.selected and self.selected.key == key end\n    local function paintGeometry(box,i,x,scale,repaint)\n        -- Counter-scale its hit area so animation never churns pointer focus.\n        local hit=box:GetChild('hit')\n        local cardAnchor,hitAnchor\n        if repaint then\n            cardAnchor=box:SetAnchoredPosition(x,L.cardRows[i])\n            hitAnchor=hit:SetAnchoredPosition(0,0)\n        end\n        local cardScale=box:SetLocalScale(scale,scale,1)\n        local hitScale=hit:SetLocalScale(1/scale,1/scale,1)\n        local price=root:GetChild('price'..i):SetAnchoredPosition(x,L.priceRows[i]-(scale-1)*Theme.layout.card.size[2]/2)\n        return cardAnchor~=false and hitAnchor~=false and cardScale~=false and hitScale~=false and price~=false\n    end\n    local function submitCard(i,x,scale,hot,geometryChanged,glowChanged,repaint)\n        local box=root:GetChild('card'..i)\n        local geometry,glow\n        retry[i]=true\n        if geometryChanged then geometry=paintGeometry(box,i,x,scale,repaint) end\n        if glowChanged then glow=box:GetChild('glow'):SetVisible(hot) end\n        retry[i]=geometry==false or glow==false\n    end\n    local function paintCard(i,x,focused,amount,repaint)\n        repaint=repaint or retry[i]\n        local key='shopView/card'..i\n        local hot=focused==key\n        local target=hot and L.hoverScale or 1\n        local old=state.scales[i] or 1\n        local scale=old+(target-old)*amount\n        local moving=math.abs(scale-target)>=.001\n        if not moving then scale=target end\n        local geometryChanged=repaint or scale~=old\n        local glowChanged=repaint or hot~=(state.paintedFocus==key)\n        if geometryChanged or glowChanged then\n            submitCard(i,x,scale,hot,geometryChanged,glowChanged,repaint)\n        end\n        state.scales[i]=scale\n        return moving or retry[i]\n    end\n    local function paintDetail(q)\n        local detail=root:GetChild('detail')\n        local visible=detail:SetVisible(q~=nil)\n        if q then\n            detail:GetChild('name').text=q.name\n            detail:GetChild('description').text=q.description\n        end\n        return visible~=false\n    end"
   },
   {
    "at": 210,
    "before": "        for i, x in ipairs(L.columns) do\n            moving=paintCard(i,x,focused,amount) or moving\n        end\n        local q = focused and self.entries[focused]\n        local detail = root:GetChild('detail')\n        local show = q ~= nil and q.category ~= 'cards'\n        detail:SetVisible(show)\n        if show then\n            detail:GetChild('name').text = q.name\n            detail:GetChild('description').text = q.description\n        end\n        self.dirty=moving\n    end",
    "after": "        for i, x in ipairs(L.columns) do\n            moving=paintCard(i,x,focused,amount,self.repaint) or moving\n        end\n        local q = focused and self.entries[focused]\n        local detail=q and q.category~='cards' and q or nil\n        if self.repaint or self.retryDetail or detail~=self.paintedDetail then\n            self.retryDetail=not paintDetail(detail)\n            self.paintedDetail=detail\n        end\n        self.paintedFocus=focused\n        self.dirty,self.repaint=moving or self.retryDetail,nil\n    end"
   }
  ]
 },
 "tests/lua/shop_selection.lua": {
  "path": "tests/lua/shop_selection.lua",
  "beforeSha256": "42331b29d95bd37c75c11f84dbac92a7eb1f24ce144d44366f4747881a31100d",
  "beforeBlob": "bc7f668ff682cbcd4f65f360d186657c3aa9e2a3",
  "afterSha256": "b7f8ad7af3fea2589e80df4afa07489ed39e5a54f33e6aeb46b7e9890fbba8bd",
  "afterBlob": "51ef81a9cd20af32642f87f7e0b04016872316df",
  "hunks": [
   {
    "at": 6,
    "before": "local Data, Layout, Presentation = require(\"abyss_data\"), require(\"abyss_ui_layout\"), require(\"abyss_presentation\")\nlocal cursor = {CursorEnter=\"enter\", CursorExit=\"exit\", CursorDown=\"down\", CursorUp=\"up\", CursorEndDrag=\"endDrag\"}",
    "after": "local Data, Layout, Presentation = require(\"abyss_data\"), require(\"abyss_ui_layout\"), require(\"abyss_presentation\")\nlocal Theme = require('abyss_theme')\nlocal cursor = {CursorEnter=\"enter\", CursorExit=\"exit\", CursorDown=\"down\", CursorUp=\"up\", CursorEndDrag=\"endDrag\"}"
   },
   {
    "at": 292,
    "before": "",
    "after": "\nlocal function countSameWrites(get, first, last)\n local writes={same=0,total=0}\n local function watch(box,method,read)\n  local original=box[method]\n  box[method]=function(self,...)\n   local before={read(self)}\n   local sameValue=true\n   for i,value in ipairs({...}) do if value~=before[i] then sameValue=false end end\n   writes.total=writes.total+1\n   if sameValue then writes.same=writes.same+1 end\n   return original(self,...)\n  end\n end\n local function scale(box) return table.unpack(box.scale) end\n local function position(box) return box.x,box.y end\n for i=first,last do\n  local card=get('shopView/card'..i)\n  local hit=card:GetChild('hit')\n  watch(card,'SetLocalScale',scale)\n  watch(card,'SetAnchoredPosition',position)\n  watch(hit,'SetLocalScale',scale)\n  watch(hit,'SetAnchoredPosition',position)\n  watch(card:GetChild('glow'),'SetVisible',function(box) return box.visible end)\n  watch(get('shopView/price'..i),'SetAnchoredPosition',position)\n end\n return writes\nend\n\nlocal function hoverWrites()\n local ui,get,emit=setup(false)\n local target,stable=countSameWrites(get,1,1),countSameWrites(get,2,7)\n local duration=Theme.layout.nativeNode.shop.hoverDuration\n emit('shopView/card1','enter')\n for _=1,36 do ui:update(duration/36) end\n assert(get('shopView/card1').scale[1]>1,'fixture must animate the chosen face')\n print(('AUD-05 desktop 36 frames: unchanged slots %d writes (%d same), focused slot %d writes (%d same)')\n  :format(stable.total,stable.same,target.total,target.same))\n return stable.total+target.same\nend\n\ntest('AUD-05 desktop hover skips unchanged shelf work',function()\n assert(hoverWrites()==0,'shop hover repeated unchanged shelf work')\nend)\n\ntest('a rejected final card scale is retried without repainting the other slots',function()\n local ui,get,emit=setup(false)\n local card=get('shopView/card1')\n local original=card.SetLocalScale\n local rejected=false\n card.SetLocalScale=function(box,...)\n  if not rejected then rejected=true;return false end\n  return original(box,...)\n end\n local stable=countSameWrites(get,2,7)\n emit('shopView/card1','enter');ui:update(.3);ui:update(.3)\n assert(rejected and card.scale[1]==Theme.layout.nativeNode.shop.hoverScale)\n assert(stable.total==0)\nend)\n"
   }
  ]
 }
};

export function beforeHotfixShopHover(path,raw){
 const row=Object.hasOwn(receipts,path)?receipts[path]:undefined;
 if(!row)return raw;
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return raw;
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n'))return raw;
 if(!exactSourceMatches(lf,{sha256:row.afterSha256,gitBlob:row.afterBlob}))return raw;
 const prior=restoreExactFixtureHunks(row,path,lf);
 assert(exactSourceMatches(prior,{sha256:row.beforeSha256,gitBlob:row.beforeBlob}),
  'exact previous shop hover source: '+path);
 const restored=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(restored):restored;
}

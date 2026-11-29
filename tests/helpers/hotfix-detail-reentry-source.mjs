import assert from 'node:assert/strict';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {exactSourceMatches} from './source-fingerprint.mjs';

// Rewind only byte-exact detail producers before evaluating earlier hand owners.
const rows={
 'src/lua/abyss_battle_actions.lua': {
  current:{sha256:'16633d7d971d579af018736b14ca2243b20f48cfdaaffbc3add73c96413e723f',gitBlob:'f9fc3ddcde0dd11b9d9103172e34f6f8189b07f6'},
  previous:{sha256:'bca63b377cad769a639b82e32046fd913ca2597bc2e0a42e3136dd3ca77d3fc4',gitBlob:'b0ae394577dfad67e948c65744befae869017e9b'},
  hunks:[
   {at:227,count:3,before:"                owner.gesture,owner.carry,owner.selected=nil,nil,nil"},
  ],
 },
 'src/lua/abyss_battle_card_gestures.lua': {
  current:{sha256:'5c32b128af5fa9775d6fc97593369439def51ce32523eddbc4a796fb2435917b',gitBlob:'a95de09c8017f8cfe0b1ccc77fcf7fc7f361b9a0'},
  previous:{sha256:'5b101471db562f0e678491d2ad2b8b5ab7f8a78df1fe4e9760cb03a21494f2f5',gitBlob:'6c2596aa6160440f82cdb569aee1d6280ab7ae22'},
  hunks:[
   {at:323,count:2,before:"            local _,_,handFocus=dependencies.closeInfo()\n            if owner.info then return true end"},
  ],
 },
 'src/lua/abyss_battle_card_layout.lua': {
  current:{sha256:'10fc07bbdf686878ac216425af64c5c85b3a60b90d04fcf6c62fdfc507f0ebb7',gitBlob:'bb43bcf0bc6e7971ea635cd9d59bddb4d801d6eb'},
  previous:{sha256:'23b8e4b125f39a6e777394ffecf2e0a30479b51e2c5dc7a5e29b24c3a3cd55e0',gitBlob:'e920356d14e49950a2014a83e8909e2921df1c45'},
  hunks:[
   {at:6,count:2,before:"local function sameHandHover(token, hand, run, generation)"},
   {at:14,count:1,before:"    local function placeHandHit(box, point, scale)"},
   {at:18,count:2,before:"        hit:SetAnchoredPosition(x,y)"},
   {at:20,count:2,before:"        hit:SetSizeDelta(width,height)"},
   {at:22,count:2,before:"        hit:SetLocalScale(1,1,1)"},
   {at:24,count:2,before:"        hit.localRotationZ = -angle"},
   {at:26,count:2,before:"    end"},
   {at:28,count:16,before:"    local function placeCard(box, count, index, selected, measureOnly)"},
   {at:48,count:1,before:"        if measureOnly then return point end\n        box:SetAnchoredPosition(x, y)\n        local scale = selected and Theme.motion.hoverScale or 1\n        box:SetLocalScale(scale, scale, 1)\n        box.localRotationZ = selected and 0 or angle\n        placeHandHit(box,point,scale)\n        box:GetChild(\"glow\"):SetVisible(selected)\n        box:SetAsLastSibling()\n        return point"},
   {at:77,count:23,before:"    function owner:setHover(slot, full)"},
   {at:106,count:1,before:"        if full then return self:render() end\n        if not host.cardView.refreshHover() then return self:render(true) end\n        if self.info then self:renderDetailsOnly() end"},
  ],
 },
 'src/lua/abyss_battle_card_view.lua': {
  current:{sha256:'334950c1906b0d07c52df74ec04ea795d91fb311068899b7eccbf095f525ce8f',gitBlob:'86b257a1c5c47f02a97ab26839c196363058fd24'},
  previous:{sha256:'58395910ba397fa14cb072ff55cc7c74d02ec8c146f1a0481c1b0ca2740505a7',gitBlob:'6803e99680932528fb341939e6da4188df090413'},
  hunks:[
   {at:70,count:2,before:"local function writeHandValues(box,hit,v)"},
   {at:73,count:2,before:"    accepted=box:SetLocalScale(v[3],v[3],1)~=false and accepted"},
   {at:75,count:2,before:"    box.localRotationZ=v[4]"},
   {at:77,count:2,before:"    accepted=hit:SetAnchoredPosition(v[5],v[6])~=false and accepted"},
   {at:79,count:2,before:"    accepted=hit:SetSizeDelta(v[7],v[8])~=false and accepted"},
   {at:81,count:2,before:"    accepted=hit:SetLocalScale(1,1,1)~=false and accepted"},
   {at:83,count:2,before:"    hit.localRotationZ=-v[4]"},
   {at:85,count:1,before:"    return accepted"},
   {at:87,count:1,before:"local function applyHandPose(entry,owner)"},
   {at:90,count:2,before:"    local values=handValues(pose,entry.target)"},
   {at:96,count:1,before:"    local ok,accepted=pcall(writeHandValues,box,hit,values)"},
   {at:98,count:1,before:"    handGeometry[box]=nil"},
   {at:217,count:1,before:"local function matchingHand(view,battle,geometry)"},
   {at:222,count:3,before:"        if not pose or pose.box.alive==false or pose.box~=geometry.child('card'..i)then return false end"},
   {at:263,count:4,before:"local function writeBorder(box,definition,enabled,hot,tint)\n    tint(box:GetChild(\"border\"), hot and C.goldBright"},
   {at:269,count:1,before:"local function reorderHand(hand,poses,previous,top)"},
   {at:274,count:2,before:"    end"},
   {at:500,count:1,before:"    local function refreshSlotFocus(battle,instance,slot,hovered,paint)"},
   {at:506,count:1,before:"            entry.hot=hot\n            entry.target=handTarget(placeCard(box,#battle.hand,slot-1,hot,true))"},
   {at:509,count:12,before:"            applyHandPose(entry,handGeometryOwner)\n            if handPaint~=paint then return end\n            box:GetChild('glow'):SetVisible(hot)\n            if not CardSkin.paintFocus(box,definition,hot,tint) then\n                writeBorder(box,definition,Combat.canPlay(battle,instance.uid,view.target),hot,tint)"},
   {at:523,count:2,before:"        if Theme.presentationProfile=='official-assets-first' and entry.selected~=selected then"},
   {at:526,count:2,before:"            CardGlow.bind(entry.box,rim,rim.visible,controls.platform,selected,instance.uid)"},
   {at:528,count:2,before:"        end"},
   {at:533,count:1,before:"    local function refreshHandFocus(battle)\n        local hovered=controls.handHoverReady() and view.hover"},
   {at:536,count:4,before:"        local top"},
   {at:541,count:2,before:"            if refreshSlotFocus(battle,instance,slot,slot==hovered,paint) then top=slot end\n            if handPaint~=paint then return false end"},
   {at:544,count:3,before:"        reorderHand(battle.hand,handPoses,handTop,top)\n        if handPaint==paint then handTop=top;return true end\n        return false"},
   {at:548,count:1,before:"    local function selectionCurrent(battle)"},
   {at:552,count:1,before:"        if handSuspended or view.cardAim or view.info or view.carry or view.gesture or child('dragLayer').visible\n            or not matchingHand(view,battle,geometryPorts()) then return false end\n        return eventTail==battle.events[#battle.events] and sameSelectionCards(face,battle)"},
   {at:554,count:2,before:"    local function refreshSelection(battle)\n        return selectionCurrent(battle) and refreshHandFocus(battle)"},
   {at:557,count:23,before:"    local function cardReadCurrent(battle)\n        return localBattle(view)==battle and selectionCurrent(battle)"},
  ],
 },
 'src/lua/abyss_battle_detail_bindings.lua': {
  current:{sha256:'622dd4b55cc9f0f683a58febcb739ad2172b84c7e47fdd25851e70d8b82166f9',gitBlob:'dd9e4b8da32d561d01cc1c8ce2d5410a446d5a2e'},
  previous:{sha256:'206f290959b9f04329209a190820ff9fbe89f60047e530cf3b73d6440e530217',gitBlob:'e7e3fbb70cd5876087a6884120cc6d5b1d404e96'},
  hunks:[
   {at:149,count:2,before:"                local _,_,handFocus=dependencies.closeInfo()"},
  ],
 },
 'src/lua/abyss_battle_details.lua': {
  current:{sha256:'78f7083173cca89133e185b6e905eb28ad929a6667c5bdb393bbef80fbb3dc40',gitBlob:'207005641cb7d5f4cb3a4429fd619c00d1a09dc9'},
  previous:{sha256:'4a758b2f22453fd4f3aed49e745e83acb67ee0d94a51fa4ca65f83b344632250',gitBlob:'35e825e4db251a8fd402a21cc629ceac4ab37a9c'},
  hunks:[
   {at:63,count:25,before:"    closeInfo = function(preserveHover)"},
   {at:90,count:2,before:"        local info=owner.info"},
   {at:93,count:4,before:"        local passThrough=actorDetail or info.transient and (isCard(info) or info.powerTips)"},
   {at:98,count:1,before:"        local handFocus\n        if isCard(info) then\n            if not preserveHover and owner.hover==info.slot then\n                owner.hover,owner.handHover=nil,nil\n                handFocus=info.kind=='card'\n            end\n            if owner.help and owner.help.source==info.source then owner.help=nil end\n        end\n        dependencies.child(\"statusInfo\"):SetVisible(false)\n        if actorDetail or info.powerTips then dependencies.child(\"statusDismiss\"):SetVisible(false) end"},
   {at:135,count:2,before:"            local _,_,handFocus=closeInfo()"},
   {at:178,count:1,before:"            reward=reward and spec or nil,press=spec.press}"},
   {at:182,count:4,before:"        if owner.hover~=slot then owner:setHover(slot,cancelled)\n        else owner:renderDetailsOnly(cancelled) end"},
  ],
 },
 'src/lua/abyss_battle_render.lua': {
  current:{sha256:'4835fda2fdb55457425ef71c3daad8f0f7074495f998a37949e8042b8c61b5ba',gitBlob:'8f6b02d0c1a4137bce08297e566e8a714086c462'},
  previous:{sha256:'20ea032e82ff659de46be4348132f843515bcc16cd9202c455254bfd6649fdfc',gitBlob:'891d4dcc7e7f2b864b816ea561660b3e22f44767'},
  hunks:[
   {at:16,count:9,before:"        -- A native close can synchronously install a newer reader.\n        if self.info then return end\n        local current=self:cardHelpReady(info) and host.cardView.cardReadCurrent(info.battle)\n        return self:renderDetailsOnly(not current,updateHandFocus,true)"},
  ],
 },
 'src/lua/abyss_card_skin.lua': {
  current:{sha256:'4f84843140374fcf36deb20a68b4c86a44232935cfc0257fd56d4e89ad1cef1d',gitBlob:'0b8d144976de0af2eb8348e170413d7584d3a7ea'},
  previous:{sha256:'6ed79b9a09a85782f448f0a20db9c38002ff6d83cd405f80e987e56753fbbf1a',gitBlob:'8f9592caff303a00226228b5c6b8a368ac94d5de'},
  hunks:[
   {at:64,count:1,before:"local function referenceRoot(box)"},
   {at:70,count:2,before:"        root=ok and value or false;referenceRoots[box]=root"},
   {at:204,count:1,before:"local function flatPart(group)"},
   {at:209,count:3,before:"            for _,child in ipairs(group:GetChildren())do if child.name=='flat' then flat=true;break end end"},
   {at:217,count:3,before:"local function paint(group,names,c,tint)\n    local flat=flatPart(group)"},
   {at:221,count:6,before:"    for _,name in ipairs(names)do tint(group:GetChild(name),c)end"},
   {at:234,count:1,before:"local function frameEdge(box,rarity,selected,tint)"},
   {at:237,count:7,before:"    tint(box:GetChild('border'),edge);paint(box:GetChild('roundFrame'),roundNames,edge,tint)"},
   {at:245,count:4,before:"function M.paintFocus(box,definition,selected,tint)\n    if referenceRoot(box) then return false end\n    frameEdge(box,config.rarities[definition.rarity] or config.rarities.basic,selected,tint)"},
  ],
 },
 'tests/r2-hand-help.test.mjs': {
  current:{sha256:'7e59e0c32576cfcef573c6f8baf655c16902f64da77066d245db87f952c76ff6',gitBlob:'23bfe3cb008167d89fc0c77f43cca53ed486627d'},
  previous:{sha256:'3daef3cd1e81324b46b7ac6f2ee428f77c257ca40022b1df04f59d616f3e275e',gitBlob:'b4bfb6f651f511421cad3895f84f7380d999923b'},
  hunks:[
   {at:3,count:6,before:"test('selecting a card updates focus without repainting the hand',()=>{"},
   {at:30,count:38,before:""},
  ],
 },
};

function currentDetailBinding(path,source){
 const row=Object.hasOwn(rows,path)&&rows[path];
 if(!row||typeof source!=='string')return;
 const lf=source.replaceAll('\r\n','\n');
 if((source===lf||source===lf.replaceAll('\n','\r\n'))&&exactSourceMatches(lf,row.current))return {row,lf};
}
export const hotfixDetailReentryIdentity=(path,source)=>currentDetailBinding(path,source)?.row.current;

export function beforeHotfixDetailReentrySource(path,raw){
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 const binding=currentDetailBinding(path,source);
 if(!binding||buffered&&!Buffer.from(source).equals(raw))return raw;
 const {row,lf}=binding,lines=lf.split('\n');
 const hunks=row.hunks.map(({at,count,before})=>({at,before,after:lines.slice(at,at+count).join('\n')}));
 const prior=restoreExactFixtureHunks({path,beforeSha256:row.previous.sha256,afterSha256:row.current.sha256,hunks},path,lf);
 assert(exactSourceMatches(prior,row.previous),'exact prior card detail source: '+path);
 const output=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(output):output;
}

export function readCurrentDetailReentrySource(path,raw){
 const prior=beforeHotfixDetailReentrySource(path,raw);
 if(Object.hasOwn(rows,path))assert.notEqual(prior,raw,'fresh current production owner: '+path);
 return prior;
}

import {beforeHotfixChoiceOwnership,hotfixChoiceOwnershipIdentity} from './hotfix-choice-ownership-source.mjs';
import {beforeHotfixDeckVisibility,hotfixDeckVisibilityIdentity} from './hotfix-deck-visibility-source.mjs';
import assert from 'node:assert/strict';
import {beforeHotfixRewardAnimation,hotfixRewardAnimationIdentity} from './hotfix-reward-animation-source.mjs';
import {beforeHotfixFeedbackPublication,hotfixFeedbackPublicationIdentity} from './hotfix-feedback-publication-source.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {beforeStsDetailSource} from './release-sts-detail-source.mjs';
import {beforeHotfixCardReadingSource,hotfixCardReadingIdentity} from './hotfix-card-reading-source.mjs';
import {beforeHotfixDetailReentrySource,hotfixDetailReentryIdentity} from './hotfix-detail-reentry-source.mjs';
import {beforeHotfixCardChoiceSource,hotfixCardChoiceIdentity} from './hotfix-card-choice-source.mjs';
import {beforeHotfixHandFocusSource,hotfixHandFocusIdentity} from './hotfix-hand-focus-source.mjs';
import {beforeStableBattleBackflow} from './stable-battle-backflow-source.mjs';

// Exact pre-fix Release base: 7dded1e93f169f319c4a52e38f1ba47943ac4463.
// Only historical readers apply this inverse. Live battle checks use current files.
const changes = {
 "docs/legal/assets.json": {
  "current": {
   "sha256": "3802c173fbfc1944b3d3bb2230d6edc905380c8673f2659a1978623c75663cdc",
   "gitBlob": "74945372b37ba6d6800a9a803683b856e08e2703"
  },
  "previous": {
   "sha256": "a31ebb2c1d348da1fab24af5cbc07ad6c957867a15b3e32caf85c9fbe2e3ac46",
   "gitBlob": "16fe8d2ffd88f40698f7161f7aad8adfe25d0855"
  },
  "hunks": [{"at": 277, "count": 11, "before": "    \"docs/evidence/v2.2.0-enemy-ground-contact/act1-formations.webp\": {"}]
 },
 "data/presentation/ui_theme.json": {
  "current": {
   "sha256": "d944a6fe3732a81cc7efc3cce64c8d6320c4cf3f1716fe655522855be7164e59",
   "gitBlob": "15d8698b82d885bb5bdfd8cc54b7e0b8a00bfec1"
  },
  "previous": {
   "sha256": "ecffd748962d2e8193599992639ab8ccc43018fd6ff2c7252c85a48ea31fdfb8",
   "gitBlob": "20e31d0c2b6d65d97fabbe16606f1d7ddbd8ccce"
  },
  "hunks": [
   {
    "at": 15,
    "count": 6,
    "before": "  \"officialAssets\": {"
   }
  ]
 },
 "scripts/v220-chapter-battle-scenes.mjs": {
  "current": {
   "sha256": "926e26a5f5be388cbd55f4fbded8ba06908eb1059a2f5d8c65dd51f0079b3b54",
   "gitBlob": "8afeacb8d764727d5cb1b74c5f1341d565c381ce"
  },
  "previous": {
   "sha256": "2cff6fd9892e9d0684766948230f6c53847bdf2f97d722d2e0daf02099fe6b2c",
   "gitBlob": "4f90a0698d76eb6e95a8e7f4cd7535264ae9c011"
  },
  "hunks": [
   {
    "at": 44,
    "count": 1,
    "before": "function enemyGroundContact(y) {"
   },
   {
    "at": 56,
    "count": 1,
    "before": "    y, depth: .35, healthGap: 8, artSize: 106,"
   },
   {
    "at": 64,
    "count": 2,
    "before": "  const {layout, canvas} = theme;"
   },
   {
    "at": 74,
    "count": 5,
    "before": "  layout.enemyRow.groundContact = enemyGroundContact(centerY - (groundY - 21));"
   }
  ]
 },
 "src/lua/abyss_battle_card_layout.lua": {
  "current": {
   "sha256": "20cf208e192edb0d6a89574017d4996b03a95629a5e3f37007c731a06e128ea6",
   "gitBlob": "d0b698eaddc149801ca5f9eeb28548338cecadef"
  },
  "previous": {
   "sha256": "6a33acc4b5113463f16cc992c439044bf1b1ebd0d8f75b8ee0601cd160cfbafa",
   "gitBlob": "334d9960f7e04f861b7b1d508b6d40af810f225b"
  },
  "hunks": [
   {
    "at": 9,
    "count": 3,
    "before": "    local function placeHandHit(box, w, h, restAngle, point, scale)\n        local r = restAngle * math.pi / 180\n        local c,s = math.abs(math.cos(r)),math.abs(math.sin(r))\n        local restH,restW = (h*c+w*s)/2,(w*c+h*s)/2\n        local hotH = h * Theme.motion.hoverScale / 2\n        local hotY = Viewport.handFocus(point.baseY)\n        local low = math.min(point.baseY-restH,hotY-hotH)\n        local high = math.max(point.baseY+restH,hotY+hotH)\n        local dy,a = (low+high)/2-point[2],box.localRotationZ*math.pi/180"
   },
   {
    "at": 13,
    "count": 2,
    "before": "        -- Inverse the card transform: one world-space hit rectangle covers both poses.\n        hit:SetAnchoredPosition(math.sin(a)*dy/scale,math.cos(a)*dy/scale)\n        local width=math.max(restW*2,w*Theme.motion.hoverScale)\n        -- Adjacent hand centres own disjoint horizontal lanes. Keeping a full\n        -- hover-width receiver here lets a later sibling steal the initial press.\n        hit:SetSizeDelta(math.min(width,point.hitWidth or width)/scale,(high-low)/scale)"
   },
   {
    "at": 16,
    "count": 1,
    "before": "        hit.localRotationZ = -box.localRotationZ"
   },
   {
    "at": 18,
    "count": 1,
    "before": "    local function placeCard(box, count, index, selected, measureOnly)\n        local w, h = L.card.size[1], L.card.size[2]"
   },
   {
    "at": 22,
    "count": 1,
    "before": "        local point={x, y, baseY=baseY,hitWidth=laneWidth}"
   },
   {
    "at": 28,
    "count": 1,
    "before": "        placeHandHit(box,w,h,angle,point,scale)"
   }
  ]
 },
 "src/lua/abyss_battle_card_view.lua": {
  "current": {
   "sha256": "e65094455dca79b11c582052c9f7945a53da1ccfe2acf6fc9d6c2a5d32783920",
   "gitBlob": "d9752d807dce27afd20501285c6589fa30f5cbe6"
  },
  "previous": {
   "sha256": "a754a1c70a92ee789fa8c8266ee0ede46f22427b271ab464b85b8ce17d59e158",
   "gitBlob": "1affa0043815bb45816077e74bd723abb8a4e8ac"
  },
  "hunks": [
   {
    "at": 51,
    "count": 3,
    "before": "local function handTarget(count, index, hot, point)\n    local restAngle=-(index-(count-1)/2)*L.hand.arcDegrees\n    -- The hit rectangle still covers the idle anchor when the card is raised.\n    return {x=point[1],y=point[2],scale=hot and Theme.motion.hoverScale or 1,"
   },
   {
    "at": 62,
    "count": 2,
    "before": "    local w,h=L.card.size[1],L.card.size[2]\n    local r=target.restAngle*math.pi/180\n    local c,s=math.abs(math.cos(r)),math.abs(math.sin(r))\n    local restH,restW=(h*c+w*s)/2,(w*c+h*s)/2\n    local hotH=h*Theme.motion.hoverScale/2\n    local hotY=Viewport.handFocus(target.baseY)\n    local low=math.min(target.baseY-restH,hotY-hotH)\n    local high=math.max(target.baseY+restH,hotY+hotH)\n    local dy,a=(low+high)/2-pose.y,pose.angle*math.pi/180\n    local width=math.max(restW*2,w*Theme.motion.hoverScale)\n    return {pose.x,pose.y,pose.scale,pose.angle,\n        math.sin(a)*dy/pose.scale,math.cos(a)*dy/pose.scale,\n        math.min(width,target.hitWidth or width)/pose.scale,(high-low)/pose.scale}"
   },
   {
    "at": 230,
    "count": 1,
    "before": "        entry.target=handTarget(#battle.hand,slot-1,hot,point)"
   },
   {
    "at": 308,
    "count": 1,
    "before": "        local target=handTarget(count,index,hot,point)"
   }
  ]
 },
 "src/lua/abyss_battle_enemy_view.lua": {
  "current": {
   "sha256": "16187ba39684623de28a74be14e9d335dafd7132b66065ef590351f33744ded3",
   "gitBlob": "06391977871b62b9d7a2a671d087f65632454621"
  },
  "previous": {
   "sha256": "ee1f1db69b9718c4198cce800348f6a284802d25f1a8e0de725bd63f8ee84615",
   "gitBlob": "1206ce4401b191160426d335f8d52c74632ad425"
  },
  "hunks": [
   {
    "at": 36,
    "count": 2,
    "before": "local function powerGap(healthHeight)"
   },
   {
    "at": 48,
    "count": 2,
    "before": " local firstX=g.healthX-g.hitWidth/2+10*scale"
   },
   {
    "at": 63,
    "count": 1,
    "before": "  local firstBottom=g.y+g.healthY-powerGap(g.healthHeight)-powerDepth(icon,countY)"
   },
   {
    "at": 69,
    "count": 1,
    "before": "  firstY=g.healthY-powerGap(g.healthHeight)-icon/2}"
   }
  ]
 },
 "src/lua/abyss_viewport.lua": {
  "current": {
   "sha256": "c89cf5dbe63337f3a26d6f90777175854862cdc930b665cbee9b6faba0e30081",
   "gitBlob": "385834a6bbaaa883b2cb3f5015c790c04a21f758"
  },
  "previous": {
   "sha256": "d9741c3f60f9fc72d8c87a386947a4a77373f22312ed8fe1da9b30c58b28c939",
   "gitBlob": "4744e8a51084a0950f381a1213a8316762a26195"
  },
  "hunks": [
   {
    "at": 56,
    "count": 20,
    "before": ""
   }
  ]
 },
 "tests/enemy-status-hand-clearance.test.mjs": {
  "current": {
   "sha256": "53a67174dfde3ba1193fbc079936a1d96618ccef63d76ea5e5f11aec01763f2c",
   "gitBlob": "73459fda5be317f3bf28a8db81901a69161cc88f"
  },
  "previous": {
   "sha256": "1bedfb69d287476ba4bef9e5bb040fa6f2e0c977427fa91ee70aa05dfebfd232",
   "gitBlob": "e162e4a75211b80296b7e6111bc00dfdb0ecb25a"
  },
  "hunks": [
   {
    "at": 9,
    "count": 21,
    "before": "const require=createRequire(import.meta.url);"
   }
  ]
 },
 "tests/lua/native_enemy_portraits.lua": {
  "current": {
   "sha256": "2583f8a02b454b47a3e74addce16918640e21549e93ba91d3f2c1a267ecf5545",
   "gitBlob": "3deb388f70f0ef28b816ae6bab280cf1af130c95"
  },
  "previous": {
   "sha256": "28a5bd3b76a9e24e2c7259b3f5c2f33d9604906f0e775dd2cc3e6605e2e1e780",
   "gitBlob": "d6431413b8cda3b13556fcd4aedacc0698ae5160"
  },
  "hunks": [
   {
    "at": 116,
    "count": 1,
    "before": "        near(g.y+g.healthY,hitBottom-20,id..' contact-relative health Y')"
   }
  ]
 },
 "tests/lua/hand_geometry_cache.lua": {
  "current": {
   "sha256": "92aa793ee0e4491a23e68b0365839217636f3e6483cfc74735622fdb5ed325f8",
   "gitBlob": "fbc5cff9c25e8c101f41a030b14561621ddcff6a"
  },
  "previous": {
   "sha256": "049972d6991ee24c9fe7d3ca1ffc60063b3b687978eae007c8a5500ef0be1e37",
   "gitBlob": "315cf18860f2da7b420e3d0266d741e1ed1256da"
  },
  "hunks": [
   {
    "at": 13,
    "count": 2,
    "before": "   return {index*100,-200,baseY=-200}"
   }
  ]
 },
 "tests/lua/support/card_blocked_display.lua": {
  "current": {
   "sha256": "6dd16979800b548e6315eca6b0cc4b833f575527c81d5d3374d715c994583c1d",
   "gitBlob": "3174c7b2d970f4ea3db2a278782f1b4a2b82c6de"
  },
  "previous": {
   "sha256": "e45e945a3e9a92c162d2d502b8e0d848f8024ac178ed66dda1a81d05051f72bb",
   "gitBlob": "4b316bca435b3cab2c0287f30c5c1af0ab5b7915"
  },
  "hunks": [
   {
    "at": 66,
    "count": 1,
    "before": " platform=platform,placeCard=function()return {0,0,baseY=0}end})"
   }
  ]
 },
 "tests/runtime-ui-hotpaths.test.mjs": {
  "current": {
   "sha256": "0da09ca5b3005d3fc52a89ba8759e87930ca20a4f64db7011ceb5735f54a00b3",
   "gitBlob": "fd371a84d1273422c5ef519d44155691fd263601"
  },
  "previous": {
   "sha256": "0db4dc2f24c5d58f3c04833576e6f8f050662c5558dc5d503918a8ebdfef0b3c",
   "gitBlob": "6c19ed17128fbebb4d505bcf5567eaac135b9c5a"
  },
  "hunks": [
   {
    "at": 42,
    "count": 1,
    "before": " const module='abyss_battle_card_view',source=readFileSync(`src/lua/${module}.lua`,'utf8');"
   }
  ]
 },
 "tests/helpers/chapter-battle-scene-source.mjs": {
  "current": {
   "sha256": "799040ad7eef63281029b16094e95292b14df23692208a00639cd4ce7d8113e2",
   "gitBlob": "945c602ca9f853150e79681840cdf4f47963ae73"
  },
  "previous": {
   "sha256": "e98323fd66d7fc37158c09b35f205035a05b0800b10bf2835f5ff6262d71880a",
   "gitBlob": "83a1bcc190495858eca8763fcb8612bee2d60cca"
  },
  "hunks": [
   {
    "at": 5,
    "count": 2,
    "before": "import {beforeBossMapScroll,bossMapScrollIdentity} from './boss-map-scroll-source.mjs';"
   },
   {
    "at": 825,
    "count": 2,
    "before": "function readingScopeIdentity(path,source) {"
   },
   {
    "at": 837,
    "count": 2,
    "before": "      assert(beforeProductionReadingBackflow(path,source)!==source,'fresh complete integration source: ' + path);"
   },
   {
    "at": 845,
    "count": 2,
    "before": "export function beforeCardReadingScope(path,source) {"
   },
   {
    "at": 896,
    "count": 2,
    "before": "      assert(matches(beforeProductionReadingBackflow(path,source),{sha256,gitBlob}), 'fresh complete integration source: ' + path);"
   },
   {
    "at": 906,
    "count": 5,
    "before": "  const handSource = beforeResponsiveHand(path, source);\n  const hand = handSource !== source ? responsiveHandProjections[path] : undefined;"
   },
   {
    "at": 912,
    "count": 7,
    "before": "  const readingScope = readingScopeIdentity(path,source) ?? (hand && readingScopeIdentity(layoutPath,read(layoutPath,'utf8')));"
   },
   {
    "at": 925,
    "count": 1,
    "before": "  const expected = bossMaskSource ? bossMapScrollIdentity(path)"
   },
   {
    "at": 927,
    "count": 1,
    "before": "    : before !== handSource ? candidate : matches(handSource, predecessor) ? predecessor : undefined;"
   },
   {
    "at": 931,
    "count": 3,
    "before": "  };"
   },
   {
    "at": 935,
    "count": 9,
    "before": "    const live = read(owner, ...args);"
   },
   {
    "at": 945,
    "count": 4,
    "before": "    const linkedScope = Object.hasOwn(cardReadingScopeProjections,owner);"
   },
   {
    "at": 950,
    "count": 1,
    "before": "    if (linkedHand && !linkedScope) assert(matches(live, {sha256: linkedHand.afterSha256, gitBlob: linkedHand.afterBlob}),"
   },
   {
    "at": 953,
    "count": 1,
    "before": "    if (owner === path && !readingScope && (expected || prior !== live)) {"
   }
  ]
 },
 "tests/helpers/release-closure-fixture-source.mjs": {
  "current": {
   "sha256": "289dbb0f64df673d88909d620f3e204cd92a96d448eb62acd6347f91f4e39b23",
   "gitBlob": "48bea331e9508b49ea8bee42c828fc4260bd6795"
  },
  "previous": {
   "sha256": "7526ec6dc7c6a15d04b62320458e525dbd48e6863cd430063900a6faeb4dd625",
   "gitBlob": "d22561333f66dc69b1c4e08f9506b3cea195de39"
  },
  "hunks": [
   {
    "at": 5,
    "count": 2,
    "before": "import {beforeBossMapScroll} from './boss-map-scroll-source.mjs';"
   },
   {
    "at": 2260,
    "count": 1,
    "before": " raw=beforeReleaseMetadata(path,raw);"
   }
  ]
 }
};

// The default relic paging fix and its historical reader preserve the prior Release inputs.
const successorInputs = {
 'tests/helpers/replay-reviewed-selection.mjs': {
  current:{sha256:'28df1c87d01c6169666fd9f3f69734bca371c4d15e14b63440f3e3761e049592',gitBlob:'f33fdea7306c7c65e24e23ff9d50f17808352f39'},
  previous:{sha256:'8e559a827f7b38a40082b5788c46d368497edfbd29dbcbfdc75aa5ba35f2fc35',gitBlob:'9ac20430030fdf2966f8de291c2f01213028f98d'},
  hunks:[
   {at:30,count:1,before:" const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead((path,encoding)=>{\n  const raw=read(path,encoding);"},
  ],
 },
 'tests/helpers/release-entrance-owner-source.mjs': {
  current:{sha256:'98b8369fb8724d2a512bf76cafae8a1d32a5a885e5f0262401f9f8193e601154',gitBlob:'c66e54d79372f69798ec463d3801848097931a2f'},
  previous:{sha256:'a74c303053062a39fa4731644758808026c8bce5024ff186c6017a016932f97b',gitBlob:'3dd525ff967f254417ab79d24638ea79895c0342'},
  hunks:[
   {at:6,count:2,before:"import {beforeStsDetailSource} from './release-sts-detail-source.mjs';"},
   {at:108,count:6,before:"export function beforeReleaseEntranceOwner(path,raw){"},
   {at:116,count:1,before:" const text=beforeStsDetailSource(path,uniformText(raw));"},
   {at:132,count:1,before:"  assert(exactSourceMatches(beforeStsDetailSource(owner,uniformText(sample)),binding.current),"},
  ],
 },
 'src/lua/abyss_traveler_portraits.lua': {
  current:{sha256:'27fd2bd7c70757324fff61645512e5b9a2d47fb4942458689dc13f7fa97445b0',gitBlob:'11d62f3b7ba8537dff3dd99bbaf466519ac3c759'},
  previous:{sha256:'f8b14bc57b393cd65c13dba180f3b3cff5c1a519b0b8d613b2b28a1bf7269793',gitBlob:'3dc3d956908dd2da84b049ad4f75fcdd13fe2c50'},
  hunks:[
   {at:107,count:1,before:"    local presenting=false\n    local unmaskedTemplate"},
   {at:288,count:1,before:"    -- Keep the first broad layers together. The initial base alone is a flat\n    -- underpaint; the second authored group gives the scene readable structure.\n    local function hasSelectionImage()\n        return revealIndex>math.min(2,math.ceil(#data.rows/GROUP_SIZE))\n    end\n    function self.present(_,wanted)"},
   {at:289,count:1,before:"        presenting=wanted\n        if phase~='building' and phase~='ready' then return false end"},
   {at:290,count:1,before:"        local visible=wanted and hasSelectionImage()"},
   {at:343,count:1,before:"        if presenting and hasSelectionImage() and not host.visible then call(token,host,'SetVisible',true)end\n    end"},
   {at:423,count:1,before:"        local wasWorking=working;working=true;generation=generation+1;phase='released';pending=true;presenting=false"},
   {at:576,count:1,before:"                active=false,restoreOnPause=true,progressive=true}"},
   {at:705,count:1,before:"    local function paintRow(row)"},
   {at:707,count:15,before:"        local visible=presenting(row,state)"},
   {at:724,count:1,before:"            if destroyed then return end"},
   {at:727,count:1,before:"                if destroyed then return end"},
   {at:734,count:7,before:"        if row.name=='selection' and row.active and state.phase=='ready' then clearPortraitPlaceholder()end"},
  ],
 },
 'tests/noncombat-v25-layout.test.mjs': {
  current:{sha256:'e5facea8a6b1550086391446002db9b012760a65eeeb5fd53b5f14d0e92f0b17',gitBlob:'5891ccf4664921e25ea745963cf8882cac46259b'},
  previous:{sha256:'c97ed0609e04042432caaaf06c66cc1955cce9a2d9da17417fdf0aab8ca290c9',gitBlob:'22332dafe5fbd4cbbc14aeaef90d833ce10a112a'},
  hunks:[
   {at:256,count:3,before:"local legacy=panel:GetChild('officialBackdropVeil')"},
   {at:309,count:14,before:"for _=1,600 do portraits:tick();if portraits:status().selection.phase=='ready'then break end end"},
  ],
 },
 'tests/v25-portrait-profile.test.mjs': {
  current:{sha256:'8a7fbea7652885da4fade1cb5852d0c7bce314001bd2a6b92267382f046877d3',gitBlob:'5136de589b07953ead933434c63269c541c55e20'},
  previous:{sha256:'bbd878eba6f75c900babf2385bc430d79916799e5f2b3f159c627220c9050727',gitBlob:'75843c981e5d2b1b30e2d2e98460972a9f271d58'},
  hunks:[
   {at:111,count:1,before:"test('native page readiness allows staged selection art and ignores the hidden legacy avatar',()=>{"},
   {at:122,count:1,before:"local partial=false"},
   {at:127,count:2,before:" if selectionHost.visible then\n  assert(state.revealIndex>2,'selection published before its first two complete groups')\n  partial=true\n end"},
   {at:130,count:2,before:"assert(partial,'selection waited for all 1600 images before publishing its first groups')\nassert(a:status().selection.total==1600 and a:status().selection.phase=='ready')"},
   {at:257,count:2,before:"local panel=stage.children.characterPanel"},
  ],
 },
 'src/lua/abyss_monster_art.lua': {
  current:{sha256:'1bea2bfbcedc92c59c730cafe86e4696d7751b3c10d09d4231e64605c99190cd',gitBlob:'d3abf4c68d070314d7c363902c076b8da2029e93'},
  previous:{sha256:'7d5ff55a116dbb08f769cb6e5cc302ae653ade8be6e24f5557a88566f9506ff3',gitBlob:'9223e45bcd58c37b861c38d2d5421b1a35151010'},
  hunks:[
   {at:5,count:1,before:"-- Failed writes still have an owner, but never a paintable pose binding."},
   {at:12,count:2,before:" local key=table.concat({colour.r,colour.g,colour.b,colour.a or 255,alpha},':')"},
   {at:22,count:1,before:"   math.floor(c[3]*colour.b/255),math.floor(c[4]*(colour.a or 255)/255*alpha))"},
   {at:25,count:8,before:"function M.pose(box,x,y,sx,sy,colour,alpha)"},
   {at:33,count:1,before:" local state=bindings[box]"},
   {at:35,count:10,before:" local previous=state.poseState\n if state.asset.grounded and previous and previous[1]==x and previous[2]==y\n  and previous[3]==sx and previous[4]==sy and previous[6]==alpha then\n  previous[5]=colour\n  tint(state,colour,alpha)\n  return"},
   {at:46,count:18,before:" state.poseState={x,y,sx,sy,colour,alpha}\n state.root:SetAnchoredPosition(state.x+x-state.origin[1],state.y+y-state.origin[2])\n state.root:SetLocalScale(sx,sy,1)\n state.root:SetVisible(alpha>0)\n tint(state,colour,alpha)"},
   {at:88,count:2,before:"  if self.box then bindings[self.box]=nil;owners[self.box]=nil end"},
   {at:91,count:2,before:"  self.root,self.samples,self.sampleScale=nil,nil,nil"},
   {at:96,count:4,before:"  if not self.root then return end"},
   {at:101,count:1,before:"   bindings[self.box]=nil;owners[self.box]=nil\n   self.box:GetChild('portrait'):SetVisible(true)"},
   {at:105,count:1,before:"  self.box,self.asset,self.tone,self.actorId,self.selectedAsset,self.poseState=nil,nil,nil,nil,nil,nil"},
   {at:123,count:2,before:"  if wanted then owners[wanted]=self end"},
   {at:128,count:3,before:"  if box~=self.box then return false end"},
   {at:134,count:1,before:"  if not ok then bindings[box]=nil;self.root:SetVisible(false);return false end"},
   {at:139,count:1,before:"  bindings[box]=self\n  local pose=self.poseState\n  if pose then M.pose(box,pose[1],pose[2],pose[3],pose[4],pose[5],pose[6])\n  else M.pose(box,0,0,1,1,colour,1)end"},
  ],
 },
 'src/lua/abyss_feedback_actor_painter.lua': {
  current:{sha256:'ae32f051e06c536a6ef4f5b7711b5bfd98d8cb589a1e3f2d6d62cf6254f56338',gitBlob:'f8437d92ec370c575f4142ca11d9efe245ff1dc2'},
  previous:{sha256:'159b982eba8798bce6791fa1fc5708b8d8b321de25704009429e867fa8cea00e',gitBlob:'a4a487e2b59e6508e2cf67ec2deee41d8f5f0bdb'},
  hunks:[
   {at:314,count:1,before:"    tint(ctx,portrait,tone,alpha)"},
  ],
 },
 'tests/game-ui.test.mjs': {
  current:{sha256:'ecbe981a380eba08ee70d944bfd617c07d62de1fb707edad1a11ad18615f2887',gitBlob:'fd45d3ddb09a43d7ea1fdd79b730dd2ccbf401bf'},
  previous:{sha256:'d933d7eeb771b4d734e26442d6b9753d294dbce91ba598bd6c14b057730e35fd',gitBlob:'6bc3277ff827023bafbf12c25ea8afd93e2c7b6a'},
  hunks:[
   {at:7,count:8,before:"import narrativeCopy from '../data/presentation/narrative.zh-CN.json' with { type: 'json' };\n"},
  ],
 },
 'scripts/native-candidate-audit.mjs': {
  current:{sha256:'db721b37d02f8136bb301572763b8d4e4576fee14d398122873fbe05401701ea',gitBlob:'f2abb31b029c2ecf02da3a45223b1afefd71a954'},
  previous:{sha256:'ff7bf31b05dbc23da226256983216bb9b6afac325a1f0d86f0a5698f7f8bf9d6',gitBlob:'0bf3bd9d84678ba81de82c511468dd102b2451a2'},
  hunks:[{at:40,count:3,before:"      || name === 'visible' && item === true || name === 'rotation' && item === 0"}],
 },
 'scripts/build-native-audio-game.mjs': {
  current:{sha256:'b4b638d0abae36d7b87a101143e52b700f2a74c1be0ef0730aa2c4c93ada65bb',gitBlob:'5cd12a35c3e17bb3eee672f81d99fbbb65c0852f'},
  previous:{sha256:'70bcab1973a06fa2e8ce07a80e934d38de22dd54c7bbbbaecce223207104bb96',gitBlob:'8a35a8bd0a9b7085ff896702756ce8034dea3b26'},
  hunks:[
   {at:55,count:2,before:"  const outputRoot = prepareOutputDirectory(root, output ?? 'build/native-audio-game');"},
   {at:119,count:1,before:'    assertCandidateArtPolicy(options.artFeatures);\n    const receipt = await buildNativeAudioGame({ baseMap: paths[0], output: paths[1], ...options });'},
  ],
 },
 'data/presentation/ui_theme.json': {
  current:{sha256:'3064b9786b7747de554e6b03f9d96b3a0b9da36bb5f34f97093fa6ebc7e17c23',gitBlob:'4579798f475ca5a9758f4adddce4221e48af9e9f'},
  previous:changes['data/presentation/ui_theme.json'].current,
  hunks:[{at:1819,count:1,before:'      "bar": { "origin": [-584, 270], "step": 38, "disc": 34, "face": 30, "icon": 24, "count": 12, "tray": [-376, 270, 456, 38], "trayBorder": 1, "more": [10, 0, 56, 40] },'}],
 },
 'tests/helpers/chapter-battle-scene-source.mjs': {
  current:{sha256:'4b99dedda537ad0f729ebb4946b0003fe3dc67e5ed7681323565c630882a95b5',gitBlob:'8b11d26f4918ed0f9f82e1c9eb7052f74a78aebf'},
  previous:changes['tests/helpers/chapter-battle-scene-source.mjs'].current,
  hunks:[{at:907,count:1,before:'  const clearanceIdentity = releaseSource!==source ? releaseEnemyClearanceIdentity(path) : undefined;'}],
 },
 'tests/lua/relic_view_input.lua': {
  current:{sha256:'1e38796d82b0aead7e8da51e1252f061a50f827e0479ddc626b97c14d1cb2c93',gitBlob:'787488f94a1212e8afeb0fca8d9ca715a46c647a'},
  previous:{sha256:'51c3fd87398467523b6216edc7fc481cfbd6ae915a79b94255d89ce2c5e2a79b',gitBlob:'b443bb5e0080870f73629d58b5e6563205f3830e'},
  hunks:[
   {at:18,count:27,before:"local previous,next=bar:GetChild('previous'):GetChild('hit'),bar:GetChild('next'):GetChild('hit')"},
   {at:47,count:2,before:"assert(not tap(previous,1) and h.relicUI.barPage==1,'owned strip must stop at its first page')"},
   {at:50,count:2,before:'local staleSlot={touchId=3}'},
   {at:54,count:2,before:'slot.listeners.up(staleSlot)'},
   {at:59,count:2,before:'assert(tap(slot,7) and opens==1 and h.relicUI.selectedIndex==capacity+1)'},
   {at:75,count:3,before:"print('RELIC_POINTER_PASS next previous close bar')"},
  ],
 },
 'tests/relic-view-input.test.mjs': {
  current:{sha256:'c0e9b337a6e26f074a0a5e1bd196ad0100787933d45b9321726f2094c9792958',gitBlob:'fd87c4a58eccb5fe4310f47dc92edfcadfda445e'},
  previous:{sha256:'3d81f6f567a976437c867e242ef5f3beb03a68ccbfef39647af6f384bce4cf62',gitBlob:'8bf1c9021c1b5088a55ab68aa645e75bbcce7ae8'},
  hunks:[
   {at:5,count:1,before:"import {mkdtempSync,mkdirSync,readdirSync,rmSync} from 'node:fs';"},
   {at:9,count:26,before:''},
   {at:40,count:2,before:'});'},
   {at:60,count:2,before:'});'},
  ],
 },
};

const byrdScaleRetry=Object.freeze({
 "path": "src/lua/abyss_monster_art.lua",
 "current": {
  "sha256": "4bc9ec7743327b9d7f3178184efc53a40cd68858adee68de04d5099a469f019a",
  "gitBlob": "20d7843e2b72299b2f8d4310be195606c3ea2299"
 },
 "previous": {
  "sha256": "1bea2bfbcedc92c59c730cafe86e4696d7751b3c10d09d4231e64605c99190cd",
  "gitBlob": "d3abf4c68d070314d7c363902c076b8da2029e93"
 },
 "hunks": [
  {
   "at": 138,
   "count": 1,
   "before": "  if not self.samples or self.sampleScale~=scale then pool:SetLocalScale(scale,scale,1);self.sampleScale=scale end"
  }
 ]
});
const maskChapterPath='tests/helpers/chapter-battle-scene-source.mjs';
const maskChapter={
 current:{sha256:'057dd66c4cd82a7bbf9c0ce77c40503f651394c34aa67810f1d6e4c8e0591424',gitBlob:'e7505e217027edd1b90312882b0d3df3156e0bda'},
 previous:successorInputs[maskChapterPath].current,
 hunks:[{at:925,count:1,before:'  const expected = clearanceIdentity ?? (bossMaskSource ? bossMapScrollIdentity(path)'}],
};
function beforeMaskChapter(path,raw){
 return path===maskChapterPath?restoreReleaseInput(path,raw,maskChapter):raw;
}
function beforeByrdScaleRetry(path,raw){
 return path===byrdScaleRetry.path?restoreReleaseInput(path,raw,byrdScaleRetry):raw;
}

export function releaseEnemyClearanceIdentity(path,source) {
 if(beforeMaskChapter(path,source)!==source)return maskChapter.current;
 if(beforeByrdScaleRetry(path,source)!==source)return byrdScaleRetry.current;
 const choiceOwner=hotfixChoiceOwnershipIdentity(path,source);
 if(choiceOwner)return choiceOwner;
 const visibility=hotfixDeckVisibilityIdentity(path,source);
 if(visibility)return visibility;
 const reward=hotfixRewardAnimationIdentity(path,source);
 if(reward)return reward;
 const hotfix=hotfixCardChoiceIdentity(path,source)??hotfixDetailReentryIdentity(path,source)??hotfixFeedbackPublicationIdentity(path,source)
  ??hotfixCardReadingIdentity(path,source)??hotfixHandFocusIdentity(path,source);
 if(hotfix)return hotfix;
 const baseline=Object.hasOwn(changes,path)?changes[path].current:undefined;
 const next=Object.hasOwn(successorInputs,path)&&successorInputs[path];
 return next && restoreReleaseInput(path,source,next)!==source ? next.current : baseline;
}

export function releaseEnemyClearanceStage(path,source) {
 source=beforeMaskChapter(path,source);
 source=beforeByrdScaleRetry(path,source);
 source=beforeHotfixChoiceOwnership(path,source);
 source=beforeHotfixDeckVisibility(path,source);
 source=beforeHotfixRewardAnimation(path,source);
 const prior=beforeHotfixDetailReentrySource(path,beforeHotfixCardChoiceSource(path,source));
 source=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,prior)));
 const row=Object.hasOwn(changes,path)&&changes[path];
 if(!row||typeof source!=='string')return undefined;
 const next=Object.hasOwn(successorInputs,path)&&successorInputs[path];
 if(next)source=restoreReleaseInput(path,source,next);
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n'))return undefined;
 if(exactSourceMatches(lf,row.current))return 'current';
 if(exactSourceMatches(lf,row.previous))return 'predecessor';
}

const stsDetailLedger={
 path:'docs/legal/assets.json',
 current:{sha256:'20a4b5307cd582a2fd592d04e78057de39189e643d9bcdb0c70eff247ffbe686',gitBlob:'e7f2cc3ffd76953ec8de677723996be28e32bf15'},
 previous:{sha256:'3802c173fbfc1944b3d3bb2230d6edc905380c8673f2659a1978623c75663cdc',gitBlob:'74945372b37ba6d6800a9a803683b856e08e2703'},
};
const stsDetailOutsideArchive=Object.freeze({
 [stsDetailLedger.path]:stsDetailLedger,
 "tests/defect-actor-boundary.test.mjs":{
 "path": "tests/defect-actor-boundary.test.mjs",
 "current": {
  "sha256": "81122eb0471b51424fc805adff076ffb53aa574cfd66c5852e90eaf75fba1cc3",
  "gitBlob": "8bc3e1e3b77e0859230f3b2f0f006083396ce66e"
 },
 "previous": {
  "sha256": "a73f32bd0a1702a2c4b6461433b173d0f4ac3cb382d1f55807ae480dd64fe3d7",
  "gitBlob": "fe9e70589091324fd406113a57feb18eb684c3c8"
 },
 "hunks": [
  {
   "at": 14,
   "before": "import {beforeCombatEvents,pointerInputPath,retiredControllerPath} from './helpers/input-retirement-source.mjs';\nconst require=createRequire(import.meta.url),luaparse=require('luaparse');",
   "after": "import {beforeCombatEvents,pointerInputPath,retiredControllerPath} from './helpers/input-retirement-source.mjs';\nimport {readStsDetailOwners} from './helpers/release-sts-detail-source.mjs';\nimport {exactSourceMatches} from './helpers/source-fingerprint.mjs';\nconst require=createRequire(import.meta.url),luaparse=require('luaparse');"
  },
  {
   "at": 24,
   "before": "// before materializing that explicit view; never filter arbitrary live modules.\nfunction capabilityPreStyle(raw=discoverSources()){",
   "after": "// before materializing that explicit view; never filter arbitrary live modules.\n// Only the three UI modules admitted by #1080 are absent from the older\n// Actor/Focus graph. Authenticate their complete live bytes before omission.\nconst detailUiOwners=Object.freeze({\n 'src/lua/abyss_card_browse_preview.lua':{sha256:'e0d1d3262f93251bc47681cd25713a4532b2552d11f55cc6e3c2e8297d11c5bb',gitBlob:'54c7d8fb78276b57017e91470f3129be02ad1e29'},\n 'src/lua/abyss_card_keyword_tip.lua':{sha256:'291991d574c7056c675ee90f217d81c3b546da865b56fc71fdaed3cfd60a1a9a',gitBlob:'fae7fb2fe4338beb16ef59180d0db7784e0d2a48'},\n 'src/lua/abyss_node_ui_card_inspection.lua':{sha256:'51cc94804f4a33bdc43be23510a060e1c4acdaa222082e3ecafcc7fa268787ee',gitBlob:'1bcdf13d9ca0f434c23cd9a0a874b5a33953dfb1'},\n});\nfunction beforeDetailUiInventory(paths,read){\n for(const [path,owner] of Object.entries(detailUiOwners)){\n  assert(paths.filter(current=>current===path).length===1,'complete live STS detail UI inventory: '+path);\n  const source=read(path),lf=source.replaceAll('\\r\\n','\\n');\n  assert((source===lf||source===lf.replaceAll('\\n','\\r\\n'))&&exactSourceMatches(source,owner),'fresh STS detail UI owner: '+path);\n }\n return paths.filter(path=>!Object.hasOwn(detailUiOwners,path));\n}\nfunction capabilityPreStyle(raw=discoverSources()){"
  },
  {
   "at": 42,
   "before": " const readLive=path=>Object.hasOwn(live,path)?live[path]:read(path);\n const liveInventory=reviewedStsStyleInventory(Object.keys(live),readLive);\n const readRenamed=reviewedRenamedStsStyleRead(readLive);\n const expected=[...Object.keys(proof.current),...actorFocusAdded,...stasisUpgradeAddedPaths,...deckPagesAdded];",
   "after": " const readLive=path=>Object.hasOwn(live,path)?live[path]:read(path);\n const readBeforeDetails=readStsDetailOwners(readLive);\n const inventory=beforeDetailUiInventory(Object.keys(raw),readLive);\n const liveInventory=reviewedStsStyleInventory([...inventory,config],readBeforeDetails);\n const readRenamed=reviewedRenamedStsStyleRead(readBeforeDetails);\n const expected=[...Object.keys(proof.current),...actorFocusAdded,...stasisUpgradeAddedPaths,...deckPagesAdded];"
  },
  {
   "at": 49,
   "before": " assert.deepEqual(entranceInventory(liveInventory,readRenamed),[...expected.filter(path=>path!==retiredControllerPath),pointerInputPath].sort(),'complete live source inventory before preStyle');\n assertActorFocusInventory(Object.keys(raw),readLive);\n const readPreStyle=actorFocusPreStyleReader(readLive);\n for(const [path,binding]of Object.entries(proof.current)){",
   "after": " assert.deepEqual(entranceInventory(liveInventory,readRenamed),[...expected.filter(path=>path!==retiredControllerPath),pointerInputPath].sort(),'complete live source inventory before preStyle');\n assertActorFocusInventory(inventory,readBeforeDetails);\n const readPreStyle=actorFocusPreStyleReader(readBeforeDetails);\n for(const [path,binding]of Object.entries(proof.current)){"
  },
  {
   "at": 177,
   "before": " assert.throws(()=>capabilityPreStyle(extra),/complete live source inventory/,'preStyle must reject rather than drop unknown live source owners');\n});",
   "after": " assert.throws(()=>capabilityPreStyle(extra),/complete live source inventory/,'preStyle must reject rather than drop unknown live source owners');\n for(const path of Object.keys(detailUiOwners)){\n  const checked=discoverSources();\n  const raw=checked[path];\n  checked[path]=raw.replaceAll('\\n','\\r\\n');\n  assert.equal(beforeDetailUiInventory(Object.keys(checked),p=>checked[p]).includes(path),false,'exact CRLF UI successor: '+path);\n  checked[path]=raw.replace('\\n','\\r\\n');\n  assert.throws(()=>capabilityPreStyle(checked),{message:'fresh STS detail UI owner: '+path},'reject mixed EOL before dropping a named module');\n  checked[path]=raw+'\\n-- drift';\n  assert.throws(()=>capabilityPreStyle(checked),{message:'fresh STS detail UI owner: '+path},'reject drift before dropping a named module');\n  delete checked[path];\n  assert.throws(()=>capabilityPreStyle(checked),{message:'complete live STS detail UI inventory: '+path},'reject absent live owner');\n }\n});"
  }
 ]
},
 ['tests/helpers/menu-red-ci-source.mjs']:{
  path:'tests/helpers/menu-red-ci-source.mjs',
  current:{sha256:'9a6b8c49884d22569429633f6bf26c352637f2dc7e2d3aafa27c95798249391a',gitBlob:'f54bf1ee6a6b22d6628b5839437378e5814b6598'},
  previous:{sha256:'6cef51a2b49f821ab26d6dbd54b84907e2590b98cdf9a8fef1f3f5959950c895',gitBlob:'3484ee3d5678ef7b8f4192cb82f67d7091efe883'},
  at:28,count:20,before:"export function menuRedPriorLua(paths,read=readFileSync){\n paths=integratedPriorInventory(paths,'menu','lua',read);",
 },
 ['tests/official-assets-runtime.test.mjs']:{
  path:'tests/official-assets-runtime.test.mjs',
  current:{sha256:'5d635eb1ba4af30ba8fed85e337ccb6e4ef407d3bcdc767f3b3a36133c9fac5a',gitBlob:'1ec091caa2cb92de96303f99accf89fbbdfcdee1'},
  previous:{sha256:'608f5e266b4b1ab48b762f74088d1e018b7ee8aa0864546a75745356e3a082c7',gitBlob:'12d5666dc00a9a432141e3bc4ad6d8ccc54e23fb'},
  at:69,count:19,before:" const quietRims=[...rims(stage),...templates.flatMap(rims)].filter(rim=>!handRims.includes(rim));",
 },
});
// Keep published current expectations separate from earlier immutable receipts.
const eventPreviewFixtures=Object.freeze({
 "tests/game-ui.test.mjs": {
  "current": {
   "sha256": "d933d7eeb771b4d734e26442d6b9753d294dbce91ba598bd6c14b057730e35fd",
   "gitBlob": "6bc3277ff827023bafbf12c25ea8afd93e2c7b6a"
  },
  "previous": {
   "sha256": "24e4ac5ceaa35a28372b53ab1e7baf4f0442383b96b0218f7457f94f37e49fec",
   "gitBlob": "69aa3d7748b13116293ae97a31347cca31b6d643"
  },
  "path": "tests/game-ui.test.mjs",
  "hunks": [
   {
    "at": 11,
    "before": "  assert.equal(layout.script, 'abyss_ui');\n  assert.deepEqual(layout.controls.map(control => control.name).sort(), ['battlePanel', 'characterPanel', 'choicePanel', 'combatRewards', 'deckEntry', 'deckPanel', 'exitEntry', 'exitPanel', 'mapPanel', 'menuPanel', 'nodePanel', 'officialBattleBackdrop', 'pageReveal', 'potionEntry', 'potionPanel', 'prologuePanel', 'relicBar', 'relicEntry', 'relicPanel', 'runMenu', 'victoryEasterEgg']);\n  for (const control of layout.controls.filter(control => !['menuPanel', 'exitEntry'].includes(control.name))) {",
    "after": "  assert.equal(layout.script, 'abyss_ui');\n  assert.deepEqual(layout.controls.map(control => control.name).sort(), ['battlePanel', 'cardKeywordTip', 'characterPanel', 'choicePanel', 'combatRewards', 'deckEntry', 'deckPanel', 'exitEntry', 'exitPanel', 'mapPanel', 'menuPanel', 'nodePanel', 'officialBattleBackdrop', 'pageReveal', 'potionEntry', 'potionPanel', 'prologuePanel', 'relicBar', 'relicEntry', 'relicPanel', 'runMenu', 'victoryEasterEgg']);\n  for (const control of layout.controls.filter(control => !['menuPanel', 'exitEntry'].includes(control.name))) {"
   },
   {
    "at": 15,
    "before": "  }\n  const backdrop = layout.controls.find(control => control.name === 'officialBattleBackdrop');",
    "after": "  }\n  const keywordTip = layout.controls.find(control => control.name === 'cardKeywordTip');\n  assert.equal(keywordTip.kind, 'container');\n  assert.deepEqual(keywordTip.children.map(control => [control.name, control.kind, control.raycastTarget]),\n    [['border', 'image', false], ['plate', 'image', false], ['copy', 'text', false]],\n    'one display-only keyword tip must not block native card input');\n  assert.equal(keywordTip.children.find(control => control.name === 'copy').text.content, '',\n    'keyword copy starts empty until the runtime supplies a card');\n  const backdrop = layout.controls.find(control => control.name === 'officialBattleBackdrop');"
   }
  ]
 },
 "tests/lightweight-card-layout.test.mjs": {
  "current": {
   "sha256": "a2e679cc1012e49a5bf2eacc61b12961a0caae5d63e7d4ef5d14c9ac3142245c",
   "gitBlob": "8d6135c0bb45500c4ee211ca6c3980a2588186ef"
  },
  "previous": {
   "sha256": "5e26803f7eb8e01823fae5d032d771576133b45a948563a974654ae28a9f8c67",
   "gitBlob": "31844e9128b39ab1fafaa29e74b1b4bd2ca592b1"
  },
  "path": "tests/lightweight-card-layout.test.mjs",
  "hunks": [
   {
    "at": 26,
    "before": " const prior=paths(layout),templateBefore=count(templates[0]);\n const result=compactBoundedCardFaces(layout,templates);\n // #940 adds one standalone face for inspecting a card in the deck browser.\n assert.equal(result.cardHosts,62);assert.equal(before-count(layout),2989);\n assert.equal(templateBefore-count(templates[0]),49);assert.equal(result.removedControls,3038);\n const focusFace=child(child(child(layout,'deckPanel'),'cardFocus'),'face');",
    "after": " const prior=paths(layout),templateBefore=count(templates[0]);\n const previewCard=child(child(child(layout,'nodePanel'),'eventView'),'previewCard'),previewBefore=count(previewCard);\n const result=compactBoundedCardFaces(layout,templates);\n // #940 added deck detail; #1080 adds exactly one passive event preview face.\n assert.equal(previewCard.visible,false);assert.equal(child(previewCard,'hit'),undefined);\n assert.equal(previewBefore-count(previewCard),49);\n for(const group of groups(previewCard))assert.deepEqual(group.children.map(node=>node.name),['flat']);\n assert.equal(result.cardHosts,63);assert.equal(before-count(layout),3038);\n assert.equal(templateBefore-count(templates[0]),49);assert.equal(result.removedControls,3087);\n const focusFace=child(child(child(layout,'deckPanel'),'cardFocus'),'face');"
   }
  ]
 },
 "tests/official-assets.test.mjs": {
  "current": {
   "sha256": "e8332538064a52fbbb4ec7a5e4fb0229102033bbcb53ea1535bd7c46dfe80a58",
   "gitBlob": "28f7f7aba9d5aa5f553889658517187275ca865d"
  },
  "previous": {
   "sha256": "cba2484414c8e71344234dbd7b400ffda451f5db94606d7390c04babcc0e84ef",
   "gitBlob": "f8b23012510de602f341dc200768512c2c8fef91"
  },
  "path": "tests/official-assets.test.mjs",
  "hunks": [
   {
    "at": 86,
    "before": " applyOfficialNeowLayout({children:[{name:'nodePanel',children:[expectedEvent]}]},theme);\n const eventProjection=new Map(paths(expectedEvent,'/SlayTheAbyss/nodePanel'));\n const expectedChoice=experimentalCharacterControls(theme).find(node=>node.name==='choicePanel');",
    "after": " applyOfficialNeowLayout({children:[{name:'nodePanel',children:[expectedEvent]}]},theme);\n const eventFacePath='/SlayTheAbyss/nodePanel/eventView/previewCard';\n const eventProjection=new Map(paths(expectedEvent,'/SlayTheAbyss/nodePanel').filter(([path])=>\n  path!==eventFacePath&&!path.startsWith(eventFacePath+'/')));\n const expectedChoice=experimentalCharacterControls(theme).find(node=>node.name==='choicePanel');"
   },
   {
    "at": 260,
    "before": "   assert.equal(current.get(path),node,path);\n   if(eventProjection.has(path)){",
    "after": "   assert.equal(current.get(path),node,path);\n   if(path==='/SlayTheAbyss/nodePanel/eventView'){\n    const roomOnly=room=>({...room,children:children(room).filter(child=>child.name!=='previewCard')});\n    assert.deepEqual(roomOnly(node),roomOnly(eventProjection.get(path)),path+' shared event projection');continue;\n   }\n   if(eventProjection.has(path)){"
   },
   {
    "at": 320,
    "before": " const focusFacePath='/SlayTheAbyss/deckPanel/cardFocus/face';\n const choiceFacePaths=['/SlayTheAbyss/choicePanel/card1/face','/SlayTheAbyss/choicePanel/card2/face'];",
    "after": " const focusFacePath='/SlayTheAbyss/deckPanel/cardFocus/face';\n const isOriginalHost=path=>path!==focusFacePath&&path!==eventFacePath;\n const choiceFacePaths=['/SlayTheAbyss/choicePanel/card1/face','/SlayTheAbyss/choicePanel/card2/face'];"
   },
   {
    "at": 324,
    "before": " assert.deepEqual(replacedChoiceFaces.map(([path])=>path).sort(),choiceFacePaths,'the shared scroller supersedes the two former static choice hosts');\n const publishedOriginalPaths=nodes.filter(([path,node])=>path!==focusFacePath&&cardHosts.has(node)&&!retiredCards.includes(node)).map(([path])=>path).sort();\n assert.equal(publishedOriginalPaths.length+replacedChoiceFaces.length,38,'account for all 38 reviewed original official card hosts');\n assert.deepEqual(cardPaths.filter(([path])=>path!==focusFacePath).map(([path])=>path).sort(),publishedOriginalPaths,'retain every original active card host path outside the shared scroller');\n assert.equal(cards.length,37);\n const focusFaces=cardPaths.filter(([path])=>path===focusFacePath);",
    "after": " assert.deepEqual(replacedChoiceFaces.map(([path])=>path).sort(),choiceFacePaths,'the shared scroller supersedes the two former static choice hosts');\n const publishedOriginalPaths=nodes.filter(([path,node])=>isOriginalHost(path)&&cardHosts.has(node)&&!retiredCards.includes(node)).map(([path])=>path).sort();\n assert.equal(publishedOriginalPaths.length+replacedChoiceFaces.length,38,'account for all 38 reviewed original official card hosts');\n assert.deepEqual(cardPaths.filter(([path])=>isOriginalHost(path)).map(([path])=>path).sort(),publishedOriginalPaths,'retain every original active card host path outside the shared scroller');\n assert.equal(cards.length,38);\n const eventFaces=cardPaths.filter(([path])=>path===eventFacePath);\n assert.equal(eventFaces.length,1,'exactly one approved read-only event preview face');\n const eventPreview=child(child(child(layout,'nodePanel'),'eventView'),'previewCard');\n assert.strictEqual(eventFaces[0][1],eventPreview);\n assert.equal(eventPreview.visible,false,'event preview starts closed');\n assert(!all(eventPreview).some(node=>node.kind==='cursorArea'),'event preview adds no input receiver');\n const focusFaces=cardPaths.filter(([path])=>path===focusFacePath);"
   }
  ]
 },
 "tests/official-assets-legibility.test.mjs": {
  "current": {
   "sha256": "b42bcbc831e40a952b34c68a79a48d164e9f26ff75fc6f686fbe6366d2394895",
   "gitBlob": "18e454f1619313bd82d2ebe9c328e68e69ce3cf2"
  },
  "previous": {
   "sha256": "0649464990d270f88312779533ac2eeb77507f970d19a8002c7a13f3e9b00bfb",
   "gitBlob": "f5e64d0859d806078369bcd2297052ea3a351fc4"
  },
  "path": "tests/official-assets-legibility.test.mjs",
  "hunks": [
   {
    "at": 132,
    "before": "const focusFacePath='/SlayTheAbyss/deckPanel/cardFocus/face';\nconst retiredChoiceFaces=new Set(['/SlayTheAbyss/choicePanel/card1/face','/SlayTheAbyss/choicePanel/card2/face']);\nfunction assertCardHostPaths(layout,cards){\n const original=cards.map(([path])=>path).filter(path=>path!==focusFacePath).sort();\n assert.equal(original.length+retiredChoiceFaces.size,38,'account for every original official card host');",
    "after": "const focusFacePath='/SlayTheAbyss/deckPanel/cardFocus/face';\nconst eventFacePath='/SlayTheAbyss/nodePanel/eventView/previewCard';\nconst retiredChoiceFaces=new Set(['/SlayTheAbyss/choicePanel/card1/face','/SlayTheAbyss/choicePanel/card2/face']);\nfunction assertCardHostPaths(layout,cards){\n const original=cards.map(([path])=>path).filter(path=>path!==focusFacePath&&path!==eventFacePath).sort();\n const event=cards.filter(([path])=>path===eventFacePath);\n assert.equal(event.length,1,'the approved event preview has exactly one face');\n assert.strictEqual(event[0][1],child(child(child(layout,'nodePanel'),'eventView'),'previewCard'));\n assert.equal(event[0][1].visible,false,'event preview starts closed');\n assert(!all(event[0][1]).some(node=>node.kind==='cursorArea'),'event preview adds no input receiver');\n assert.equal(original.length+retiredChoiceFaces.size,38,'account for every original official card host');"
   }
  ]
 }
});
function beforeStsDetailFixture(path,source){
 const row=Object.hasOwn(eventPreviewFixtures,path)?eventPreviewFixtures[path]:
  Object.hasOwn(stsDetailOutsideArchive,path)&&stsDetailOutsideArchive[path];
 if(!row||!exactSourceMatches(source,row.current))return source;
 const {current,previous,at=277,count=11,before='    "docs/evidence/v2.2.0-battle-clearance/guardian-layout-ab.webp": {'}=row;
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n'))return source;
 const after=lf.split('\n').slice(at,at+count).join('\n');
 const prior=restoreExactFixtureHunks({path,beforeSha256:previous.sha256,afterSha256:current.sha256,
  hunks:row.hunks??[{at,before,after}]},path,lf);
 assert(exactSourceMatches(prior,previous),'exact pre-STS detail fixture: '+path);
 return source===lf?prior:prior.replaceAll('\n','\r\n');
}
export function beforeStsDetailInput(path,raw){
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return raw;
 const prior=beforeStsDetailSource(path,beforeStsDetailFixture(path,source));
 return prior===source?raw:buffered?Buffer.from(prior):prior;
}

function restoreReleaseInput(path,raw,row) {
 if(!row)return raw;
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(!exactSourceMatches(source,row.current)||buffered&&!Buffer.from(source).equals(raw))return raw;
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n'))return raw;
 const lines=lf.split('\n');
 const hunks=row.hunks.map(({at,count,before})=>({at,before,after:lines.slice(at,at+count).join('\n')}));
 const prior=restoreExactFixtureHunks({path,beforeSha256:row.previous.sha256,afterSha256:row.current.sha256,hunks},path,lf);
 assert(exactSourceMatches(prior,row.previous),'exact pre-clearance release source: '+path);
 const restored=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(restored):restored;
}

const portraitFeedbackOwners=new Set([
 'src/lua/abyss_traveler_portraits.lua',
 'src/lua/abyss_monster_art.lua',
 'src/lua/abyss_feedback_actor_painter.lua',
]);
export function assertHotfixPortraitFeedbackCurrent(path,raw){
 const prior=beforeByrdScaleRetry(path,raw);
 if(path===byrdScaleRetry.path)assert.notEqual(prior,raw,'fresh current production owner: '+path);
 if(portraitFeedbackOwners.has(path))
  assert.notEqual(restoreReleaseInput(path,prior,successorInputs[path]),prior,'fresh current production owner: '+path);
 return raw;
}

export function beforeReleaseEnemyClearance(path,raw) {
 raw=beforeMaskChapter(path,raw);
 raw=beforeByrdScaleRetry(path,raw);
 raw=beforeHotfixChoiceOwnership(path,raw);
 raw=beforeHotfixDeckVisibility(path,raw);
 raw=beforeHotfixRewardAnimation(path,raw);
 raw=beforeHotfixDetailReentrySource(path,beforeHotfixCardChoiceSource(path,raw));
 raw=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,raw)));
 if(path==='tests/runtime-ui-hotpaths.test.mjs')raw=beforeStableBattleBackflow(path,raw);
 raw=restoreReleaseInput(path,raw,Object.hasOwn(successorInputs,path)&&successorInputs[path]);
 raw=beforeStsDetailInput(path,raw);
 return restoreReleaseInput(path,raw,Object.hasOwn(changes,path)&&changes[path]);
}

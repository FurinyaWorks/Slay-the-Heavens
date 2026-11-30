import {beforeHotfixChoiceOwnership} from './hotfix-choice-ownership-source.mjs';
import {beforeHotfixDeckVisibility} from './hotfix-deck-visibility-source.mjs';
import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';
import assert from 'node:assert/strict';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {beforeBossMapScroll} from './boss-map-scroll-source.mjs';
import {beforeReleaseEnemyClearance} from './release-enemy-clearance-source.mjs';
import {beforeReleaseCandidateCiSource} from './release-v220-ci-repair-source.mjs';
import {beforeStableBattleBackflow} from './stable-battle-backflow-source.mjs';
import {beforeHotfixRetirementSource} from './hotfix-retirement-source.mjs';

// The detached copy continues to execute its frozen Develop and Map Deck
// helpers; the normal test process uses the current Release readers.
const owners=Object.freeze({
 "tests/helpers/combined-epoch/source-epoch-runtime.mjs": {
  "current": {
   "sha256": "1cf1f1d3c8e13caca6c8480da3c332b9283ce2fa074525359f685109ef6f9494",
   "gitBlob": "7a0803c2201b7d5ff25347708fc40dd5b3b17e88"
  },
  "previous": {
   "sha256": "96e78e422e9135f5d947f21999b7e5476d4ef3fca16e50b91c75330a011552cf",
   "gitBlob": "f04ceba33d70db52f2c845fd66fe8a46dcf0d4ff"
  },
  "hunks": [
   {
    "at": 108,
    "before": "}\n\nexport function createSourceEpochProjector(input,{root=process.cwd(),allowConfigLayout=false,reuseFrozenInput=false}={}){\n // Clone once to prevent the caller changing proof data after validation.",
    "after": "}\n\nexport function readReleaseLayoutOwners(readRawInput){\n if(typeof readRawInput!=='function')return readRawInput;\n  // Track the actual raw owner before applying any inverse. An exact live\n  // successor must not be swapped for its equally projectable predecessor\n  // while a single combined read is in progress.\n  const releaseObservations=new Map();\n  return owner=>{\n   const raw=readRawInput(owner);\n   if(!releaseRuntimeOwner(owner))return raw;\n   const uniform=typeof raw==='string'&&\n    (raw===normalize(raw)||raw===normalize(raw).replaceAll('\\n','\\r\\n'));\n   const observed=uniform?normalize(raw):raw;\n   if(releaseObservations.has(owner))\n    assert(observed===releaseObservations.get(owner),'combined linked owner identity: '+owner+' changed during Release replay');\n   else releaseObservations.set(owner,observed);\n   return beforeReleaseClosureFixture(owner,raw);\n  };\n}\n\nexport function createSourceEpochProjector(input,{root=process.cwd(),allowConfigLayout=false,reuseFrozenInput=false}={}){\n // Clone once to prevent the caller changing proof data after validation."
   },
   {
    "at": 156,
    "before": " function requireTarget(target){assert(Object.hasOwn(proof.targets,target),'unknown source target');return proof.targets[target];}\n function rawReader(reader){return readers.get(reader)?.raw??reader;}\n function preCombinedSource(path,source,{target,readSource=readLive}={}){\n  const destination=requireTarget(target);\n  const liveInput=source;\n  const isLiveReader=liveReaders.has(rawReader(readSource));\n  const readRawInput=rawReader(readSource);\n  // Track the actual raw owner before applying any inverse. An exact live\n  // successor must not be swapped for its equally projectable predecessor\n  // while a single combined read is in progress.\n  const releaseObservations=new Map();\n  const readReleaseOwner=owner=>{\n   const raw=readRawInput(owner);\n   if(!releaseRuntimeOwner(owner))return raw;\n   const uniform=typeof raw==='string'&&\n    (raw===normalize(raw)||raw===normalize(raw).replaceAll('\\n','\\r\\n'));\n   const observed=uniform?normalize(raw):raw;\n   if(releaseObservations.has(owner))\n    assert(observed===releaseObservations.get(owner),'combined linked owner identity: '+owner+' changed during Release replay');\n   else releaseObservations.set(owner,observed);\n   return beforeReleaseClosureFixture(owner,raw);\n  };\n  const projected=entrancePredecessor(path,source,readReleaseOwner,{allowConfigLayout});\n  source=projected.source;readSource=projected.read;\n  const rawInput=source,backflow=beforeDevelopBackflow(path,source,{allowConfigLayout}),rebased=beforeRebasedCi(path,backflow);",
    "after": " function requireTarget(target){assert(Object.hasOwn(proof.targets,target),'unknown source target');return proof.targets[target];}\n function rawReader(reader){return readers.get(reader)?.raw??reader;}\n function preCombinedSource(path,source,{target,readSource=readLive,releaseLayoutsAlreadyProjected=false}={}){\n  const destination=requireTarget(target);\n  const liveInput=source;\n  const isLiveReader=liveReaders.has(rawReader(readSource));\n  const readRawInput=rawReader(readSource);\n  const projected=entrancePredecessor(path,source,\n   releaseLayoutsAlreadyProjected?readRawInput:readReleaseLayoutOwners(readRawInput),{allowConfigLayout});\n  source=projected.source;readSource=projected.read;\n  const rawInput=source,backflow=beforeDevelopBackflow(path,source,{allowConfigLayout}),rebased=beforeRebasedCi(path,backflow);"
   }
  ]
 },
 "tests/helpers/closeout-source-epoch.mjs": {
  "current": {
   "sha256": "193e27b3e02e4afca1d2d6fcf6b78e64d18c3853b11f96d631538c5623e2e35b",
   "gitBlob": "8523062f30c400de9c3e618df45174edb13d78e3"
  },
  "previous": {
   "sha256": "38bc8f4c7353c6af1d312298e01e06281b880fbbd56807c0ad55f3c57903e11d",
   "gitBlob": "95dadcebe0e7ba4ff3df2a79922c3bc96b3872d0"
  },
  "hunks": [
   {
    "at": 5,
    "before": "import {createHash} from 'node:crypto';\nimport {gunzipSync} from 'node:zlib';\nimport {createSourceEpochProjector} from './combined-epoch/source-epoch-runtime.mjs';\nimport {extendStsStyleEpoch} from './sts-style-source-epoch-runtime.mjs';\nimport {stsStylePatch} from './sts-style-source-proof.mjs';",
    "after": "import {createHash} from 'node:crypto';\nimport {gunzipSync} from 'node:zlib';\nimport {createSourceEpochProjector,readReleaseLayoutOwners} from './combined-epoch/source-epoch-runtime.mjs';\nimport {extendStsStyleEpoch} from './sts-style-source-epoch-runtime.mjs';\nimport {stsStylePatch} from './sts-style-source-proof.mjs';"
   },
   {
    "at": 62,
    "before": "// per invocation; neither live reads nor authorization are cached.\nexport function sourceSlice(path,source,target,readSource=p=>readFileSync(p,'utf8')){\n const rewardLayout='src/lua/abyss_battle_reward_layout.lua';\n const readCurrent=readSource;\n readSource=owner=>{\n  const current=readCurrent(owner);\n  return owner===rewardLayout?beforeReleaseClosureFixture(owner,current):current;\n };\n if(path===rewardLayout){\n  const previous=beforeReleaseClosureFixture(path,source);\n  if(previous!==source)assert.equal(readCurrent(path),source,'fresh reward banner layout source');\n  source=previous;\n }",
    "after": "// per invocation; neither live reads nor authorization are cached.\nexport function sourceSlice(path,source,target,readSource=p=>readFileSync(p,'utf8')){\n const releaseLayouts=new Set(['src/lua/abyss_battle_reward_layout.lua','src/lua/abyss_map_ui.lua']);\n const readCurrent=readSource;\n readSource=readReleaseLayoutOwners(readCurrent);\n if(releaseLayouts.has(path)){\n  const previous=beforeReleaseClosureFixture(path,source);\n  if(previous!==source)assert.equal(readCurrent(path),source,'fresh release layout source: '+path);\n  source=previous;\n }"
   },
   {
    "at": 77,
    "before": " // Keep configuration strict here and let the projector authenticate exact Lua continuations.\n if(path==='config/architecture.json'&&hash(source.replaceAll('\\r\\n','\\n'))!==row.sha256)return source;\n const projected=sourceEpoch.preCombinedSource(path,source,{target,readSource});\n if(projected!==source)return projected;\n if(beforeRewardTransitionSource(path,source)===source)return source;",
    "after": " // Keep configuration strict here and let the projector authenticate exact Lua continuations.\n if(path==='config/architecture.json'&&hash(source.replaceAll('\\r\\n','\\n'))!==row.sha256)return source;\n const projected=sourceEpoch.preCombinedSource(path,source,{target,readSource,releaseLayoutsAlreadyProjected:true});\n if(projected!==source)return projected;\n if(beforeRewardTransitionSource(path,source)===source)return source;"
   }
  ]
 },
 "tests/helpers/relic-query-source-inverse.mjs": {
  "current": {
   "sha256": "b727def31d0e68c56d82472d9fa076cebc731f93b44210e7446b4f026d0942f6",
   "gitBlob": "c03bf2d83e1221a7a3b6d5a453d7b41f60dcd84d"
  },
  "previous": {
   "sha256": "ba7525e0fd153e59f59538114ecace70c6475ab65f578dea2f4fc29fb9e71a20",
   "gitBlob": "0afc8b837b67689fc7c077029cb47bfba5a989c9"
  },
  "hunks": [
   {
    "at": 7,
    "before": "const live=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');\nexport function preRelicQuerySource(path,source,{readSource=live}={}){\n readSource=readers.get(readSource)??readSource;\n const replay=currentRewardReplay(path,source,readSource);\n source=replay.source;\n readSource=replay.read;\n const entranceRead=typeof readSource==='function'?owner=>beforeCurrentDeckEntranceOwner(owner,readSource(owner)):readSource;\n const input=beforeCurrentDeckEntranceOwner(path,source);\n const projected=sourceEpoch.preCombinedSource(path,input,{target:'develop',readSource:entranceRead});",
    "after": "import {beforeReleaseClosureFixture} from './release-closure-fixture-source.mjs';\nconst releaseLayoutOwners=new Set(['src/lua/abyss_battle_reward_layout.lua','src/lua/abyss_map_ui.lua']);\nconst beforeReleaseLayout=(path,source)=>releaseLayoutOwners.has(path)?beforeReleaseClosureFixture(path,source):source;\nconst live=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');\nexport function preRelicQuerySource(path,source,{readSource=live}={}){\n readSource=readers.get(readSource)??readSource;\n const replay=currentRewardReplay(path,source,readSource);\n source=replay.source;\n readSource=replay.read;\n const entranceRead=typeof readSource==='function'?owner=>beforeCurrentDeckEntranceOwner(owner,beforeReleaseLayout(owner,readSource(owner))):readSource;\n const input=beforeCurrentDeckEntranceOwner(path,beforeReleaseLayout(path,source));\n const projected=sourceEpoch.preCombinedSource(path,input,{target:'develop',readSource:entranceRead});"
   }
  ]
 },
 "tests/helpers/master-backflow-source.mjs": {
  "current": {
   "sha256": "73b8c380cae30d3dfca7bf91e9272e47ecbaaa5dca3a1abfce35a5c41e9d61cc",
   "gitBlob": "16549e4ba75b8016dadb88ac249698604c0e9685"
  },
  "previous": {
   "sha256": "308c6ef6ac8987b9becc4ead9f3a1efaa2c3c20ea8a697bdf26f6233fa71b8ac",
   "gitBlob": "c0558789e0465672ef86866b3ac1f4a4708f6412"
  },
  "hunks": [{
   "at": 40,
   "before": "  ['src/lua/abyss_game_ui_view.lua', ['b64cc28d1242af7fd219d1ccce46c9a043f42e3f602772e775896f3ea28fdf84', 'd865b4d6b0d4e8b6043b9e84f6a595b2d7f78bc6']],",
   "after": "  ['src/lua/abyss_game_ui_view.lua', ['817eb3428c3fc0bb081a11015212520f445f018368c2028a8c5e4216747eb178', '94addcbe13c7dd643469e0c1bf33062ed27a8a7a']],"
  }, {
   "at": 57,
   "before": "  ['tests/official-assets-legibility.test.mjs', ['ae2dbaa19e903e2e36374ffc92b0aede106bf8e4ce3afc055eedd3b70c7da844', '5a3a3b9b240f86244664b5f9a7b1fe26112c7f59']],",
   "after": "  ['tests/official-assets-legibility.test.mjs', ['0649464990d270f88312779533ac2eeb77507f970d19a8002c7a13f3e9b00bfb', 'f5e64d0859d806078369bcd2297052ea3a351fc4']],"
  }, {
   "at": 143,
   "before": "  if (exactSourceMatches(source, original)) return true;",
   "after": "  if (exactSourceMatches(source, original)) return true;\n  if (path === 'docs/legal/assets.json' && exactSourceMatches(source, {sha256:'a31ebb2c1d348da1fab24af5cbc07ad6c957867a15b3e32caf85c9fbe2e3ac46',gitBlob:'16fe8d2ffd88f40698f7161f7aad8adfe25d0855'})) return true;"
  }]
 },
 "tests/helpers/develop-release-backflow-source.mjs": {
  "current": {
   "sha256": "1ef1001a3f7473408dfe3f4f20933d87797612575179834ea271f2cfec7181f2",
   "gitBlob": "ee4d85d384d36c585216300dbcf4375d90646b17"
  },
  "previous": {
   "sha256": "53304733269a0314ca3e90832bb17b8dee23cc43e081ddbe5c4266da15d50609",
   "gitBlob": "fa82903bc4af3eaa14fee5945484733083f11101"
  },
  "hunks": [
   {
    "at": 16,
    "before": "import {beforeRunHudDeckLabel} from './run-hud-successors.mjs';\nimport {beforeReleaseEntranceOwner,readReleaseEntrancePredecessor} from './release-entrance-owner-source.mjs';\n",
    "after": "import {beforeRunHudDeckLabel} from './run-hud-successors.mjs';\nimport {beforeReleaseDeckPointer} from './release-deck-pointer-source.mjs';\nimport {beforeReleaseEntranceOwner,readReleaseEntrancePredecessor} from './release-entrance-owner-source.mjs';\nimport {hasReviewedStsStyleModules,reviewedStsStyleInventory,reviewedStsStyleRead} from './reviewed-selection-current-source.mjs';\n"
   },
   {
    "at": 183,
    "before": "}\nconst battleActionsPath='src/lua/abyss_battle_actions.lua';",
    "after": "}\nconst checkpointMapPath='src/lua/abyss_map.lua';\nconst checkpointMapCurrent={\n sha256:'f7d1efcab96f768ab5e9251c0c1d92d9d9f5ead058e1cbc9d023312dd6a58f12',\n gitBlob:'9b0a3730466cb5c2a2749f976a2b7271d09a7b83',\n};\n// The #951 checkpoint migration follows the frozen Map Room owner.\nfunction beforeMapRoomCheckpoint(path,source){\n if(path!==checkpointMapPath||!uniformSource(source)||!matches(source,checkpointMapCurrent))return source;\n const prior=source.replaceAll('\\r\\n','\\n')\n  .replace(\"local CheckpointIdentities=require('abyss_checkpoint_identities')\\n\",'')\n  .replace(/^local function migratedSignature\\(source\\)\\n[\\s\\S]*?^end\\n\\n/m,'')\n  .replace(/^    if snapshot\\.sourceSignature ~= map\\.sourceSignature then\\n[\\s\\S]*?(?=^    local jumps=\\{\\}\\n)/m,\n   '    if snapshot.sourceSignature ~= map.sourceSignature then return nil, \"configuration_mismatch\" end\\n');\n assert(matches(prior,roomEntry.files[path].after),'exact Map Room owner before checkpoint migration');\n return source.includes('\\r\\n')?prior.replaceAll('\\n','\\r\\n'):prior;\n}\nconst battleActionsPath='src/lua/abyss_battle_actions.lua';"
   },
   {
    "at": 336,
    "before": "export function beforeDeckPages(path,source,options){\n source=beforeLinkedBackflow(path,beforeBattleInputHistory(path,beforeMapRoomBattleActions(path,source)));",
    "after": "export function beforeDeckPages(path,source,options){\n source=beforeMapRoomCheckpoint(path,source);\n source=beforeLinkedBackflow(path,beforeBattleInputHistory(path,beforeMapRoomBattleActions(path,source)));"
   },
   {
    "at": 354,
    "before": "export function assertDevelopBackflowCurrent(path,source){\n if(path===libraryEventPath){",
    "after": "export function assertDevelopBackflowCurrent(path,source){\n if(path===deckPath)source=beforeReleaseDeckPointer(path,source);\n source=beforeMapRoomCheckpoint(path,source);\n if(path===libraryEventPath){"
   },
   {
    "at": 360,
    "before": " }\n source=beforeLinkedBackflow(path,beforeBattleInputHistory(path,beforeMapRoomBattleActions(path,source)));",
    "after": " }\n if(actorFocusOwners.includes(path))source=beforeVocabularyOwner(path,source);\n source=beforeLinkedBackflow(path,beforeBattleInputHistory(path,beforeMapRoomBattleActions(path,source)));"
   },
   {
    "at": 392,
    "before": "export function assertActorFocusInventory(paths,read=path=>readFileSync(path,'utf8')){\n paths=entranceInventory(paths,read);",
    "after": "export function assertActorFocusInventory(paths,read=path=>readFileSync(path,'utf8')){\n const inventoryError='complete current Actor/Focus Lua module inventory';\n assert.equal(new Set(paths).size,paths.length,inventoryError);\n const releaseInventory=hasReviewedStsStyleModules(paths);\n const readDeck=releaseInventory?reviewedStsStyleRead(read):read;\n if(releaseInventory)paths=reviewedStsStyleInventory(paths,read);\n paths=entranceInventory(paths,read);"
   },
   {
    "at": 400,
    "before": " assert(expected.includes(retiredControllerPath),'exact controller predecessor in Actor/Focus Lua inventory');\n assert.deepEqual([...paths].sort(),[...expected.filter(path=>path!==retiredControllerPath),pointerInputPath].sort(),'complete current Actor/Focus Lua module inventory');\n assertPointerInputSource(read(pointerInputPath));\n for(const path of deckPagesAdded){\n  const source=read(path);\n  assertDevelopBackflowCurrent(path,source);",
    "after": " assert(expected.includes(retiredControllerPath),'exact controller predecessor in Actor/Focus Lua inventory');\n assert.deepEqual([...paths].sort(),[...expected.filter(path=>path!==retiredControllerPath),pointerInputPath].sort(),inventoryError);\n assertPointerInputSource(read(pointerInputPath));\n for(const path of deckPagesAdded){\n  const source=readDeck(path);\n  assertDevelopBackflowCurrent(path,source);"
   },
   {
    "at": 433,
    "before": "export function beforeCurrentDeckEntranceOwner(path,source){\n if(!uiEntranceOwns(path)||!uniformSource(source))return source;",
    "after": "export function beforeCurrentDeckEntranceOwner(path,source){\n if(path===deckPath)source=beforeReleaseDeckPointer(path,source);\n if(!uiEntranceOwns(path)||!uniformSource(source))return source;"
   },
   {
    "at": 444,
    "before": "  const raw=readReleaseEntrancePredecessor(path,read(path),underlyingEntranceReader(read));\n  const source=beforeArchitectureOwner(path,path===deckLayoutPath?beforeRunHudDeckLabel(raw):raw);\n  const vocabulary=releaseVocabularyOwns(path);",
    "after": "  const raw=readReleaseEntrancePredecessor(path,read(path),underlyingEntranceReader(read));\n  const source=beforeArchitectureOwner(path,path===deckLayoutPath?beforeRunHudDeckLabel(raw):\n   path===deckPath?beforeReleaseDeckPointer(path,raw):raw);\n  const vocabulary=releaseVocabularyOwns(path);"
   },
   {
    "at": 514,
    "before": "   // before the linked Develop reader enters its older source epoch.\n   const readLive=beforeResponsiveHand(path,current)!==current?read:readOwner;\n   return authenticateDevelopBackflowWithReaders(path,current,readLive,readOwner,options);",
    "after": "   // before the linked Develop reader enters its older source epoch.\n   const releaseDeck=path===deckPath&&beforeReleaseDeckPointer(path,current)!==current;\n   const readLive=releaseDeck||beforeResponsiveHand(path,current)!==current?read:readOwner;\n   return authenticateDevelopBackflowWithReaders(path,current,readLive,readOwner,options);"
   },
   {
    "at": 520,
    "before": "}\nfunction beforePriorDevelopBackflow(path,source){\n source=beforeVocabularyOwner(path,beforeMatchEventRepair(path,source));\n return layers.reduce((prior,layer)=>predecessor(layer,path,prior),source);\n}",
    "after": "}\nfunction beforePriorLayers(path,source){\n return layers.reduce((prior,layer)=>predecessor(layer,path,prior),source);\n}\nfunction beforePriorDevelopBackflow(path,source){\n return beforePriorLayers(path,beforeVocabularyOwner(path,beforeMatchEventRepair(path,source)));\n}"
   },
   {
    "at": 531,
    "before": " const matchSuccessor=repaired!==source;\n source=repaired;\n const prior=beforePriorDevelopBackflow(path,source);\n if(prior===source)return source;\n const row=layers.find(layer=>Object.hasOwn(layer,path)&&matches(source,layer[path].after))[path];\n const actorOwner=Object.hasOwn(actorFocus.files,path)&&row===actorFocus.files[path];",
    "after": " const matchSuccessor=repaired!==source;\n const vocabularyPrior=beforeVocabularyOwner(path,repaired);\n const prior=beforePriorLayers(path,vocabularyPrior);\n const vocabularySuccessor=vocabularyPrior!==repaired;\n const checkVocabulary=live=>{\n  assert(uniformSource(live)&&live.replaceAll('\\r\\n','\\n')===repaired.replaceAll('\\r\\n','\\n'),\n   'combined linked owner identity: '+path+' changed during Develop vocabulary validation');\n  return beforeVocabularyOwner(path,live);\n };\n if(prior===vocabularyPrior){\n  if(vocabularySuccessor)checkVocabulary(beforeMatchEventRepair(path,readBackflowOwner(read,path)));\n  return vocabularyPrior;\n }\n const row=layers.find(layer=>Object.hasOwn(layer,path)&&matches(vocabularyPrior,layer[path].after))[path];\n const actorOwner=Object.hasOwn(actorFocus.files,path)&&row===actorFocus.files[path];"
   },
   {
    "at": 557,
    "before": "  }\n  const expected=owner===path?row.after:stasisOwner?(priorCurrent(owner)?.after??stasisCurrent[owner]):priorCurrent(owner).after;",
    "after": "  }\n  if(owner===path&&vocabularySuccessor)live=checkVocabulary(live);\n  const expected=owner===path?row.after:stasisOwner?(priorCurrent(owner)?.after??stasisCurrent[owner]):priorCurrent(owner).after;"
   },
   {
    "at": 578,
    "before": "export function beforeDevelopBackflow(path,source,options){\n source=beforeReleaseEntranceOwner(path,source);\n if(path==='src/lua/abyss_potion_discard_ui.lua')source=beforeKnownMasterBackflowSource(path,source);",
    "after": "export function beforeDevelopBackflow(path,source,options){\n if(path===deckPath)source=beforeReleaseDeckPointer(path,source);\n if(path===deckLayoutPath)source=beforeLinkedBackflow(path,beforeRunHudDeckLabel(source));\n source=beforeReleaseEntranceOwner(path,source);\n if(actorFocusOwners.includes(path))source=beforeVocabularyOwner(path,source);\n if(path==='src/lua/abyss_potion_discard_ui.lua')source=beforeKnownMasterBackflowSource(path,source);"
   },
   {
    "at": 605,
    "before": "function authenticateDevelopBackflowWithReaders(path,source,readLive,readLinked,options){\n const libraryPrior=beforeLibraryReadPrompt(path,source);",
    "after": "function authenticateDevelopBackflowWithReaders(path,source,readLive,readLinked,options){\n if(path===deckPath){\n  const prior=beforeReleaseDeckPointer(path,source);\n  if(prior!==source){\n   const live=readBackflowOwner(readLive,path);\n   const lf=value=>value.replaceAll('\\r\\n','\\n');\n   const livePrior=beforeReleaseDeckPointer(path,live);\n   assert(livePrior!==live&&lf(livePrior)===lf(prior),'fresh Release deck pointer owner');\n   source=prior;\n  }\n }\n const rawLive=readLive;\n readLive=owner=>owner===deckPath?beforeReleaseDeckPointer(owner,rawLive(owner)):rawLive(owner);\n if(path===deckPath||path===deckLayoutPath){\n  const deckPrior=(owner,value)=>beforeLinkedBackflow(owner,owner===deckLayoutPath?beforeRunHudDeckLabel(value):value);\n  const prior=deckPrior(path,source);\n  if(prior!==source){\n   const live=readBackflowOwner(readLive,path);\n   assert(uniformSource(live)&&live.replaceAll('\\r\\n','\\n')===source.replaceAll('\\r\\n','\\n'),\n    'combined linked owner identity: '+path+' during deck backflow validation');\n   source=prior;\n   const beforeDeck=readLive;\n   readLive=owner=>owner===path?deckPrior(owner,beforeDeck(owner)):beforeDeck(owner);\n  }\n }\n const libraryPrior=beforeLibraryReadPrompt(path,source);"
   },
   {
    "at": 667,
    "before": " source=deckPrior;\n const roomPrior=predecessor(roomEntry.files,path,source);\n if(roomPrior!==source){\n  let live;\n  try{live=readDeckLive(path);}catch(error){assert.fail('combined linked owner missing: '+path+': '+String(error?.message??error));}\n  assert(matches(live,roomEntry.files[path].after),mapRoomOwnerError(path));\n }\n const read=owner=>predecessor(roomEntry.files,owner,owner===path?readDeckLive(owner):deckPagesPrior(owner,readInputLinked(owner)));\n source=roomPrior;",
    "after": " source=deckPrior;\n const roomSource=beforeMapRoomCheckpoint(path,source);\n const roomPrior=predecessor(roomEntry.files,path,roomSource);\n if(roomPrior!==roomSource){\n  const live=readBackflowOwner(readDeckLive,path);\n  const expected=roomSource===source?roomEntry.files[path].after:checkpointMapCurrent;\n  assert(matches(live,expected)&&(roomSource===source||uniformSource(live)),mapRoomOwnerError(path));\n }\n const read=owner=>predecessor(roomEntry.files,owner,\n  beforeMapRoomCheckpoint(owner,owner===path?readDeckLive(owner):deckPagesPrior(owner,readInputLinked(owner))));\n source=roomPrior;"
   }
  ]
 },
 "tests/helpers/release-map-deck-source.mjs": {
  "current": {
   "sha256": "9086aca76fdf24939d374d94d6150dbebecc33da93bdfc300e4b2196a5936a45",
   "gitBlob": "f7a5e6f10bf5884f12fe039fda7bd350dce7a36e"
  },
  "previous": {
   "sha256": "ddaf9067612caa2e279e4702e6c7bf94a70a4201c0b87b87466060ec7abaf79b",
   "gitBlob": "111ecb276fe90556f7c7702af4c6c4f1d825e013"
  },
  "hunks": [
   {
    "at": 8,
    "before": "import {beforeLoadingRecoverySource} from './loading-recovery-source.mjs';\nimport {beforeHotfixMapDeckHelperSource} from './hotfix-map-deck-helper-source.mjs';\n\nconst hash=(bytes,algorithm='sha256')=>createHash(algorithm).update(bytes).digest('hex');",
    "after": "import {beforeLoadingRecoverySource} from './loading-recovery-source.mjs';\nimport {beforeHotfixMapDeckHelperSource} from './hotfix-map-deck-helper-source.mjs';\nimport {beforeReleaseDeckPointer} from './release-deck-pointer-source.mjs';\n\nconst hash=(bytes,algorithm='sha256')=>createHash(algorithm).update(bytes).digest('hex');"
   },
   {
    "at": 149,
    "before": "    assert(uniformCurrent(live,after),'map deck linked owner identity: '+name);\n  }\n}\n",
    "after": "    assert(uniformCurrent(live,after),'map deck linked owner identity: '+name);\n  }\n  return true;\n}\n"
   },
   {
    "at": 177,
    "before": "\nexport function beforeMapDeckSource(path,source,read){\n  assertProductionMapDeckOwners(path,source,read);\n  const forethoughtPrior=beforeProductionForethought(path,source,read);\n  if(forethoughtPrior!==source)return forethoughtPrior;",
    "after": "\nexport function beforeMapDeckSource(path,source,read){\n const deckPath='src/lua/abyss_deck_ui.lua';\n const rawRead=read;\n source=path===deckPath?beforeReleaseDeckPointer(path,source):source;\n read=(owner,...args)=>owner===deckPath?beforeReleaseDeckPointer(owner,rawRead(owner,...args)):rawRead(owner,...args);\n  if(assertProductionMapDeckOwners(path,source,read)&&path==='src/lua/abyss_map_ui.lua'){\n    const prior=files[path].before.source;\n    return source.includes('\\r\\n')?prior.replaceAll('\\n','\\r\\n'):prior;\n  }\n  const forethoughtPrior=beforeProductionForethought(path,source,read);\n  if(forethoughtPrior!==source)return forethoughtPrior;"
   }
  ]
 },
 "tests/helpers/ui-entrance-source.mjs": {
  "current": {
   "sha256": "134d5b8fa6f23226b47681a424fd7549660e61de033cec0f78cf5e48a6104935",
   "gitBlob": "a042622b88a9db6d4aef0d05b8c08d57fbec3bf4"
  },
  "previous": {
   "sha256": "c8a0b30c0c7013702719c7e13dedcc3d7753118d9f02d473e94f831f877377b7",
   "gitBlob": "3c3c094fbe33e3b783d1602256271e0d2c77dbc1"
  },
  "hunks": [
   {
    "at": 122,
    "before": "  if(sourceConfigLayoutMatches(source,'3924ed90aa88922ca9fc97df398cb67b7cf61892933901213ef911fc3b6f3e52')){\n   source=read(path);\n   assert(currentMatches(path,source,files[path].after),'combined linked owner identity: '+path+' during entrance validation');",
    "after": "  const releaseConfig={sha256:'cec427dcede62ac3efe295bfc976eb58cffb073a69bab7be12da02051de58dbe',\n   gitBlob:'fc35277cdbd7809afbe934cfdb63b6ee0828abe5'};\n  const releaseLayout=sourceConfigLayoutMatches(source,'8b379d37dce76982ae88bd20bca81058510426d6eb2972b48a90ff9c864ad8dc');\n  if(releaseLayout||sourceConfigLayoutMatches(source,'3924ed90aa88922ca9fc97df398cb67b7cf61892933901213ef911fc3b6f3e52')){\n   source=read(path);\n   assert(currentMatches(path,source,files[path].after)&&(!releaseLayout||matches(source,releaseConfig)),\n    'combined linked owner identity: '+path+' during entrance validation');"
   }
  ]
 },
 "tests/helpers/release-ui-restore-source.mjs": {
  "current": {
   "sha256": "9f56948b5d5f76f31c1780a27f6e1993d637a95de3ac2bafd19dacad2cbb0618",
   "gitBlob": "f4ed5ab66931fc3eb1ef758820a5e740716eee57"
  },
  "previous": {
   "sha256": "6e55f1df651dd08072160b73cd41deb46b530f29bd285a21f008fd7f3c8a105a",
   "gitBlob": "3a55a0f43c14a6f1290aebc886d7181ea19cd058"
  },
  "hunks": [
   {
    "at": 5,
    "before": "import {beforeStsFadeCi} from './sts-fade-ci-source.mjs';\nimport {beforeCurrentReplayFixes} from './current-replay-fix-sources.mjs';\nimport {beforeUiEntranceWitness} from './ui-entrance-source.mjs';\nimport assert from 'node:assert/strict';\nimport {createHash} from 'node:crypto';",
    "after": "import {beforeStsFadeCi} from './sts-fade-ci-source.mjs';\nimport {beforeCurrentReplayFixes} from './current-replay-fix-sources.mjs';\nimport {authenticateUiEntrance,beforeUiEntranceWitness} from './ui-entrance-source.mjs';\nimport {beforeReleaseDeckPointer} from './release-deck-pointer-source.mjs';\nimport {beforeKnownMasterBackflowSource} from './master-backflow-source.mjs';\nimport assert from 'node:assert/strict';\nimport {createHash} from 'node:crypto';"
   },
   {
    "at": 87,
    "before": " gitBlob:'82bdb7dda43d8772e1d1d5ffac3a9690509d9dd4',\n};\nconst deckLayoutPath='scripts/deck-ui-layout.mjs';\nconst pileReturnLayout={",
    "after": " gitBlob:'82bdb7dda43d8772e1d1d5ffac3a9690509d9dd4',\n};\nconst releaseOfficialRuntime={\n sha256:'fd43e53300bdb0f7f178a6887a0e8a5a7c329ad5d0075b7a99a5d343c6f390b7',\n gitBlob:'b7b75635e0ead0544e430a94f110315b5e81f2ea',\n};\nconst releaseRecordingSources=new Set([officialRuntimePath,'scripts/v25-map-layout.mjs',\n 'scripts/sts-reward-row-layout.mjs','tests/v25-map-layout.test.mjs']);\nconst deckLayoutPath='scripts/deck-ui-layout.mjs';\nconst pileReturnLayout={"
   },
   {
    "at": 101,
    "before": " // Production owners must remain raw for the entrance cohort's fresh identity check.\n if(path.startsWith('src/')||path==='config/architecture.json')return source;\n source=beforeCurrentReplayFixes(path,beforeUiEntranceWitness(path,source));\n if(path!==officialRuntimePath||!matches(source,currentOfficialRuntime))return source;\n return beforeStsFadeCi(path,inputRetirementStsFixtureSource(path,source));\n}",
    "after": " // Production owners must remain raw for the entrance cohort's fresh identity check.\n if(path.startsWith('src/')||path==='config/architecture.json')return source;\n if(releaseRecordingSources.has(path))source=beforeKnownMasterBackflowSource(path,source);\n source=beforeCurrentReplayFixes(path,beforeUiEntranceWitness(path,source));\n if(path!==officialRuntimePath||!matches(source,currentOfficialRuntime)&&!matches(source,releaseOfficialRuntime))return source;\n return beforeStsFadeCi(path,inputRetirementStsFixtureSource(path,source));\n}"
   },
   {
    "at": 116,
    "before": "}\nexport function beforeAuthenticatedRecordingStage(path,source,read){\n const input=recordingRuntimeInput(path,source);\n if(input!==source){",
    "after": "}\nexport function beforeAuthenticatedRecordingStage(path,source,read){\n if(path==='src/lua/abyss_deck_ui.lua'&&beforeReleaseDeckPointer(path,source)!==source)\n  authenticateUiEntrance(owner=>read(owner,'utf8'));\n const input=recordingRuntimeInput(path,source);\n if(input!==source){"
   }
  ]
 }
});

// The detached map reader first restores the exact pre-ink helper.
const collectorMapDeckHelper=Object.freeze({
 "current": {
  "sha256": "1942cd6f35dc83b27dd97b3b5f17f42bc9be54b110611150386199a08682dd7a",
  "gitBlob": "5469397d9ac31f736b354092ac98b15eeeaf9edf"
 },
 "previous": {
  "sha256": "708f462445b4dfbb7bbe827f783bcff7b0b35f79939f88bf1eadfbac2c03af70",
  "gitBlob": "7c2c418130317de9a8ad39fddf94146a33078a24"
 },
 "hunks": [
  {
   "at": 145,
   "before": "function assertProductionMapDeckOwners(path,source,read){",
   "after": "// #1065 only chooses the Collector throne for its encounter. Keep this exact\n// successor valid as a freshly read map/deck peer without reusing cached bytes.\nconst collectorSceneView=Object.freeze({\n  sha256:'817eb3428c3fc0bb081a11015212520f445f018368c2028a8c5e4216747eb178',\n  gitBlob:'94addcbe13c7dd643469e0c1bf33062ed27a8a7a',\n});\nfunction assertProductionMapDeckOwners(path,source,read){"
  },
  {
   "at": 156,
   "before": "    assert(uniformCurrent(live,after),'map deck linked owner identity: '+name);",
   "after": "    assert(uniformCurrent(live,after)||\n      (name==='src/lua/abyss_game_ui_view.lua'&&uniformCurrent(live,collectorSceneView)),\n      'map deck linked owner identity: '+name);"
  }
 ]
}
);

const bossMapDeckHelper=Object.freeze({
  "current": {
    "sha256": "708f462445b4dfbb7bbe827f783bcff7b0b35f79939f88bf1eadfbac2c03af70",
    "gitBlob": "7c2c418130317de9a8ad39fddf94146a33078a24"
  },
  "previous": {
    "sha256": "9086aca76fdf24939d374d94d6150dbebecc33da93bdfc300e4b2196a5936a45",
    "gitBlob": "f7a5e6f10bf5884f12fe039fda7bd350dce7a36e"
  },
  "hunks": [
    {
      "at": 8,
      "before": "import {beforeLoadingRecoverySource} from './loading-recovery-source.mjs';\nimport {beforeHotfixMapDeckHelperSource} from './hotfix-map-deck-helper-source.mjs';\nimport {beforeReleaseDeckPointer} from './release-deck-pointer-source.mjs';\n",
      "after": "import {beforeLoadingRecoverySource} from './loading-recovery-source.mjs';\nimport {beforeHotfixMapDeckHelperSource} from './hotfix-map-deck-helper-source.mjs';\nimport {beforeReleaseClosureFixture} from './release-closure-fixture-source.mjs';\nimport {beforeReleaseDeckPointer} from './release-deck-pointer-source.mjs';\n"
    },
    {
      "at": 180,
      "before": " const deckPath='src/lua/abyss_deck_ui.lua';\n const rawRead=read;\n source=path===deckPath?beforeReleaseDeckPointer(path,source):source;\n read=(owner,...args)=>owner===deckPath?beforeReleaseDeckPointer(owner,rawRead(owner,...args)):rawRead(owner,...args);\n  if(assertProductionMapDeckOwners(path,source,read)&&path==='src/lua/abyss_map_ui.lua'){\n    const prior=files[path].before.source;",
      "after": " const deckPath='src/lua/abyss_deck_ui.lua';\n const rawRead=read;\n const mapPath='src/lua/abyss_map_ui.lua';\n const beforeOwner=(owner,raw)=>owner===deckPath?beforeReleaseDeckPointer(owner,raw):\n  owner===mapPath?beforeReleaseClosureFixture(owner,raw):raw;\n const liveSource=source;\n source=beforeOwner(path,source);\n if(path===mapPath&&source!==liveSource){\n  const live=rawRead(path,'utf8');\n  assert(typeof live==='string'&&live.replaceAll('\\r\\n','\\n')===liveSource.replaceAll('\\r\\n','\\n')\n   &&beforeOwner(path,live)!==live,'map deck linked owner identity: '+path);\n }\n read=(owner,...args)=>beforeOwner(owner,rawRead(owner,...args));\n  if(assertProductionMapDeckOwners(path,source,read)&&path==='src/lua/abyss_map_ui.lua'){\n    const prior=files[path].before.source;"
    }
  ]
});

// The current detached caller keeps the complete reviewed entrance reader and its inputs.
const detachedInputsBeforeReplayGuard=Object.freeze({
 'tests/helpers/combined-epoch/source-epoch-runtime.mjs':'96e78e422e9135f5d947f21999b7e5476d4ef3fca16e50b91c75330a011552cf',
 'tests/fixtures/develop-release-vocabulary-prior.json.gz':'2b3d606fc142f2c8c5cfaaff386c70f6e1f741f24fbc1879b78399b7c477e914',
 'tests/fixtures/develop-release-vocabulary-source.json.gz':'9377ea3fc9aa22e1e1afed2df671413df0e11403e0862b955b929b06abc33dad',
 'tests/fixtures/selection-portrait-recovery-source.json.gz':'a24db4522db31669259bec007f6ab458419ea8b20abcd8a45dc37c29f3270e79',
 'tests/helpers/develop-release-backflow-source.mjs':'1ef1001a3f7473408dfe3f4f20933d87797612575179834ea271f2cfec7181f2',
 'tests/helpers/develop-release-vocabulary-source.mjs':'39c2ba9ecd776c5a7e3e485639c0d9a2acd1b9a8732e9621735fa99cd0466e56',
 'tests/helpers/master-backflow-source.mjs':'73b8c380cae30d3dfca7bf91e9272e47ecbaaa5dca3a1abfce35a5c41e9d61cc',
 'tests/helpers/release-closure-fixture-source.mjs':'2fc88ea6f7a27cea24e21a234a4ff7474083f5eb3ecea4b7179fc2b8dec08c80',
 'tests/helpers/release-deck-pointer-source.mjs':'a1cfebcea1c53c017315a9762ba2d9509d395218b358a500d7ca22fe565dec38',
 'tests/helpers/release-entrance-owner-source.mjs':'a74c303053062a39fa4731644758808026c8bce5024ff186c6017a016932f97b',
 'tests/helpers/release-metadata-source.mjs':'5897d9d479841a5fa7fe1f86925fa7daedd06a8facdc7277247f2ac376610cf8',
 'tests/helpers/relic-query-source-inverse.mjs':'b727def31d0e68c56d82472d9fa076cebc731f93b44210e7446b4f026d0942f6',
 'tests/helpers/reviewed-selection-current-source.json.gz':'ae2612caad5be7b4589812d9f0580b17bf99e775e53db38c093f79ff46c4cebb',
 'tests/helpers/reviewed-selection-current-source.mjs':'c98fb7605e578f1b909d51822729218fb9cbbf630db1f7b727c86ef5f6d24a64',
 'tests/helpers/run-hud-successors.mjs':'cbf8c1cc66b68d77dd981d7515d99f2fc975760bd9030bfd4a823cdaff71f64e',
 'tests/helpers/shop-deck-purchase-source.mjs':'11505a35f812f9632044724e91f94495455934ee67223f963e1c71c6d688716b',
 'tests/helpers/ui-entrance-source.mjs':'134d5b8fa6f23226b47681a424fd7549660e61de033cec0f78cf5e48a6104935',
 'tests/helpers/ui-selection-current-source.mjs':'2346febff5f5da7303491c41afae0191a797b0878d91e1fb9650589f87c983cf',
 'tests/helpers/visual-selection-source.mjs':'3066522a5ed048b3bff4bac6424c0368676955d2c458076a1093b323761119c1',
});

const sessionMenuClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "289dbb0f64df673d88909d620f3e204cd92a96d448eb62acd6347f91f4e39b23",
 "afterSha256": "b6fa369ae871723e7efbc121958e74f089c9a82a025288d36fe085b71a2c2abe",
 "beforeBlob": "48bea331e9508b49ea8bee42c828fc4260bd6795",
 "afterBlob": "1c5811ace0261743777ec22249e3f18ad8f623e9",
 "hunks": [
  {
   "at": 2256,
   "count": 62,
   "before": "\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n // Current integration authenticates the live delivery owner through its own archive."
  }
 ]
});
function beforeSessionMenuClosureContinuation(path,raw){
 const proof=sessionMenuClosureContinuation;
 if(path!==proof.path)return raw;
 const source=raw.toString('utf8'),lf=source.replaceAll('\r\n','\n');
 if(!raw.equals(Buffer.from(source))||lf.includes('\r')||
  source!==lf&&source!==lf.replaceAll('\n','\r\n')||
  !exactSourceMatches(lf,{sha256:proof.afterSha256,gitBlob:proof.afterBlob}))return raw;
 const lines=lf.split('\n');
 const hunks=proof.hunks.map(({at,count,before})=>({at,before,after:lines.slice(at,at+count).join('\n')}));
 const prior=restoreExactFixtureHunks({...proof,hunks},path,lf);
 assert(exactSourceMatches(prior,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}),
  'exact prior release closure replay');
 return Buffer.from(source===lf?prior:prior.replaceAll('\n','\r\n'));
}

const linux4FixtureRepair=Object.freeze({
 "tests/helpers/release-closure-fixture-source.mjs": {
  "path": "tests/helpers/release-closure-fixture-source.mjs",
  "beforeSha256": "b6fa369ae871723e7efbc121958e74f089c9a82a025288d36fe085b71a2c2abe",
  "afterSha256": "1dba5ce088b8fa64e069fa329cdc07f0d0d3b08aa1d4bc2d008a7299572d871d",
  "beforeBlob": "1c5811ace0261743777ec22249e3f18ad8f623e9",
  "afterBlob": "c55e0da758c388437d6c8fcd13f67777562cf790",
  "hunks": [
   {
    "at": 6,
    "count": 3,
    "before": "import {beforeReleaseEnemyClearance} from './release-enemy-clearance-source.mjs';\n"
   },
   {
    "at": 2298,
    "count": 24,
    "before": "});\nfunction beforeSessionMenuHistoryRepair(path,raw){\n const proof=sessionMenuHistoryRepair;\n if(path!==proof.path)return raw;"
   },
   {
    "at": 2336,
    "count": 3,
    "before": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeSessionMenuHistoryRepair(path,raw);"
   }
  ]
 },
 "tests/helpers/current-replay-fix-sources.mjs": {
  "path": "tests/helpers/current-replay-fix-sources.mjs",
  "beforeSha256": "2e8050508d63ccfeccec116268d56ec6d8dee9b01b82103135310c0f22d70470",
  "afterSha256": "6a50b2110845cbe83890011318174a6c09a219153b76a89c7ac627d41b27c6cc",
  "beforeBlob": "e427ffcab3ec496e7b691314116307eea68d104f",
  "afterBlob": "1463531378f37fd8fb1d854ef9c339d17f57bdf5",
  "hunks": [
   {
    "at": 2788,
    "count": 37,
    "before": "\n// Retain at most one verified byte-for-byte projection per declared path."
   },
   {
    "at": 2826,
    "count": 3,
    "before": "export function beforeCurrentReplayFixes(path, source){\n source=beforeGameUiPortraitTrace(path,source);"
   }
  ]
 }
});
function beforeLinux4FixtureRepair(path,raw){
 const proof=Object.hasOwn(linux4FixtureRepair,path)&&linux4FixtureRepair[path];
 if(!proof)return raw;
 const source=raw.toString('utf8');
 if(!raw.equals(Buffer.from(source)))return raw;
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n')||
  !exactSourceMatches(lf,{sha256:proof.afterSha256,gitBlob:proof.afterBlob}))return raw;
 const lines=lf.split('\n');
 const hunks=proof.hunks.map(({at,count,before})=>({at,before,after:lines.slice(at,at+count).join('\n')}));
 const prior=restoreExactFixtureHunks({...proof,hunks},path,lf);
 if(!exactSourceMatches(prior,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}))throw Error('invalid exact fixture predecessor: '+path);
 const restored=source===lf?prior:prior.replaceAll('\n','\r\n');
 return Buffer.from(restored);
}

const previewLegacyClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "1dba5ce088b8fa64e069fa329cdc07f0d0d3b08aa1d4bc2d008a7299572d871d",
 "afterSha256": "4da37155ec3b05a0d8ce37f776a2055219d922240900e0532f55f5c0028bd1ac",
 "beforeBlob": "c55e0da758c388437d6c8fcd13f67777562cf790",
 "afterBlob": "450b832c0553235390bd1b733c3137dbf92e75c5",
 "hunks": [
  {
   "at": 2336,
   "before": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){",
   "after": "const releasePreviewLegacyConfigFixture=Object.freeze({\n \"path\": \"tests/helpers/pr323-accepted-source-inverse.mjs\",\n \"previous\": {\n  \"sha256\": \"09a393bb0cac34f4f6ea319905486f36ccb3ce39468c712c195bbbfd512b118b\",\n  \"gitBlob\": \"ebaedb48d3128518a3a1654c5990b8dbed8d958c\"\n },\n \"current\": {\n  \"sha256\": \"fec784918feba80f80d9ffed3f0b0f81c97dc08973eb148503ef12e65b111aae\",\n  \"gitBlob\": \"534ced0ae03e0f1119863d5549eb5908dea93b30\"\n },\n \"hunks\": [\n  {\n   \"at\": 136,\n   \"before\": \"export function preAcceptedPr323Source(path,source){\",\n   \"after\": \"// #1080 registers the event reward preview owner in Release architecture.\\nconst releasePreviewArchitecture={\\n sha256:'4a622b868cadc22316cb7396ed31178bbe32ca58e15cbf6596f53cca4c755bf9',\\n gitBlob:'7e5927ec6626673d9c06023bf1999b4ded03723d',\\n};\\nfunction matchesReleasePreviewArchitecture(source){\\n if(typeof source!=='string')return false;\\n const lf=normalize(source);\\n return !lf.includes('\\\\r')&&(source===lf||source===lf.replaceAll('\\\\n','\\\\r\\\\n'))&&\\n  exactSourceMatches(lf,releasePreviewArchitecture);\\n}\\nexport function preAcceptedPr323Source(path,source){\"\n  },\n  {\n   \"at\": 149,\n   \"before\": \" if(path==='config/architecture.json'&&exactSourceMatches(source,releaseArchitecture))return source;\",\n   \"after\": \" if(path==='config/architecture.json'&&\\n  (exactSourceMatches(source,releaseArchitecture)||matchesReleasePreviewArchitecture(source)))return source;\"\n  }\n ]\n});\nfunction beforeReleasePreviewLegacyConfigFixture(path,raw){\n const {path:owner,current,previous,hunks}=releasePreviewLegacyConfigFixture;\n if(path!==owner)return raw;\n const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;\n if(typeof source!=='string'||buffered&&!raw.equals(Buffer.from(source)))return raw;\n const lf=source.replaceAll('\\r\\n','\\n');\n if(lf.includes('\\r')||source!==lf&&source!==lf.replaceAll('\\n','\\r\\n')||\n  !exactSourceMatches(lf,current))return raw;\n const prior=restoreExactFixtureHunks({path,beforeSha256:previous.sha256,afterSha256:current.sha256,hunks},path,lf);\n assert(exactSourceMatches(prior,previous),'exact pre-preview PR323 legacy adapter');\n const restored=source===lf?prior:prior.replaceAll('\\n','\\r\\n');\n return buffered?Buffer.from(restored):restored;\n}\n\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){"
  },
  {
   "at": 2374,
   "before": " if(path==='tests/integration-source-epoch.test.mjs')raw=beforeReleaseCandidateCiSource(path,raw);",
   "after": " raw=beforeReleasePreviewLegacyConfigFixture(path,raw);\n if(path==='tests/integration-source-epoch.test.mjs'||path==='scripts/node-ui-layout.mjs')raw=beforeReleaseCandidateCiSource(path,raw);"
  }
 ]
});
const previewThemeClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "4da37155ec3b05a0d8ce37f776a2055219d922240900e0532f55f5c0028bd1ac",
 "afterSha256": "f33591f11ddf5d04387adf2a89d3c7ec7c4e0cc1cb9894e59461f74372a76a26",
 "beforeBlob": "450b832c0553235390bd1b733c3137dbf92e75c5",
 "afterBlob": "ea69e7c809623f2d705b35ecc46772aad81d9e7f",
 "hunks": [
  {
   "at": 2375,
   "before": " if(path==='tests/integration-source-epoch.test.mjs'||path==='scripts/node-ui-layout.mjs')raw=beforeReleaseCandidateCiSource(path,raw);",
   "after": " if(path==='tests/integration-source-epoch.test.mjs'||path==='scripts/node-ui-layout.mjs'||\n    path==='tests/official-background-build.test.mjs'||path==='tests/native-ui-theme.test.mjs')\n  raw=beforeReleaseCandidateCiSource(path,raw);"
  }
 ]
});
function beforePreviewClosureContinuation(path,raw,proof){
 if(path!==proof.path)return raw;
 const source=raw.toString('utf8'),lf=source.replaceAll('\r\n','\n');
 if(!raw.equals(Buffer.from(source))||lf.includes('\r')||
  source!==lf&&source!==lf.replaceAll('\n','\r\n')||
  !exactSourceMatches(lf,{sha256:proof.afterSha256,gitBlob:proof.afterBlob}))return raw;
 const prior=restoreExactFixtureHunks(proof,path,lf);
 assert(exactSourceMatches(prior,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}),
  'exact pre-preview legacy Release closure');
 return Buffer.from(source===lf?prior:prior.replaceAll('\n','\r\n'));
}

// Current detached callers use the complete reviewed successors. The
// historical copier still restores the original immutable helpers.
const eventPreviewConfigLayoutHelper=Object.freeze({
 "path": "tests/helpers/reward-current-source.mjs",
 "current": {
  "sha256": "4ac944b9dba9301c9c62ad78dd9f2b966876f230456132e76de152763ce57b89",
  "gitBlob": "675dd39496305f29f9ca41f7fce9c9bd347857e1"
 },
 "previous": {
  "sha256": "3b67c5b2cce6c6ab8c76610da98d3ceb3c96e6ccfb8f0c3b58754ac7ea9ff641",
  "gitBlob": "5b3a77a64c6577c2aee3229f34bc06d31e603ec1"
 },
 "hunks": [
  {
   "at": 16,
   "before": "});",
   "after": "});\nconst eventPreviewConfig=Object.freeze({\n sha256:'4a622b868cadc22316cb7396ed31178bbe32ca58e15cbf6596f53cca4c755bf9',\n gitBlob:'7e5927ec6626673d9c06023bf1999b4ded03723d',\n});\nconst eventPreviewConfigTokens='c1ee54706a79c23ccfb712c291282a07203011e7f8c8551f0248aa370b33bbf3';"
  },
  {
   "at": 158,
   "before": " if(path!==config&&!Object.hasOwn(rewardHosts,path))return {source,read};",
   "after": " if(path!==config&&!Object.hasOwn(rewardHosts,path))return {source,read};\n // Format tolerance belongs to the entry input only. Authenticate the live\n // #1080 owner before the combined replay projects it to older snapshots.\n if(path===config&&!exactJoinedRewardOwner(source,eventPreviewConfig)&&\n  sourceConfigLayoutMatches(source,eventPreviewConfigTokens)){\n  assert.equal(typeof read,'function','combined linked owner reader');\n  const raw=freshOwner(read,config);\n  assert(exactJoinedRewardOwner(raw,eventPreviewConfig),'combined linked owner identity: '+config);\n  return {source:raw,read(owner,...args){\n   const current=read(owner,...args);\n   if(owner===config)assert(exactJoinedRewardOwner(current,eventPreviewConfig),'combined linked owner identity: '+config);\n   return current;\n  }};\n }"
  }
 ]
});
const watcherClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "f33591f11ddf5d04387adf2a89d3c7ec7c4e0cc1cb9894e59461f74372a76a26",
 "afterSha256": "ddf1a3081011ede9950d891ca3bd0b01971edc1f8be12e9a1aa41858776ea578",
 "beforeBlob": "ea69e7c809623f2d705b35ecc46772aad81d9e7f",
 "afterBlob": "c742aac182ece3934e3571226971f6c5d7846826",
 "hunks": [
  {
   "at": 2376,
   "before": "    path==='tests/official-background-build.test.mjs'||path==='tests/native-ui-theme.test.mjs')",
   "after": "    path==='tests/official-background-build.test.mjs'||path==='tests/native-ui-theme.test.mjs'||\n    path==='tests/watcher-actor-boundary.test.mjs')"
  }
 ]
});
const defectClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "ddf1a3081011ede9950d891ca3bd0b01971edc1f8be12e9a1aa41858776ea578",
 "afterSha256": "d21eefdc58581cb2f388c51ea0739d025cafd30c2e5d41b9e4983f8996a6d275",
 "beforeBlob": "c742aac182ece3934e3571226971f6c5d7846826",
 "afterBlob": "93fd41e323f02081929d11d51ff359254835247f",
 "hunks": [
  {
   "at": 2377,
   "before": "    path==='tests/watcher-actor-boundary.test.mjs')",
   "after": "    path==='tests/watcher-actor-boundary.test.mjs'||path==='tests/defect-actor-boundary.test.mjs')"
  }
 ]
});
const actorPresenceConfigLayout=Object.freeze({
 "path": "tests/helpers/actor-presence-source-inverse.mjs",
 "beforeSha256": "9f90f6908fe07fffa80dc254723f64e5e64162e4197ef0651c51d21483babb28",
 "beforeBlob": "b69bba93b9f1e8a450212e97a7487afb78f422cc",
 "afterSha256": "c23911ba7de2ff5959b5ba9b83a650288eb11198fe77c476b5c91d267f2bf64e",
 "afterBlob": "ce604a030e09e12d4670039cfa0cfe51826ecbe0",
 "hunks": [
  {
   "at": 4,
   "before": "import {readFileSync} from 'node:fs';",
   "after": "import {readFileSync} from 'node:fs';\nimport assert from 'node:assert/strict';\nimport {exactSourceMatches,sourceConfigLayoutMatches} from './source-fingerprint.mjs';\nconst config='config/architecture.json';\n// Actor Presence admits only primary-input layout for this exact #1080 owner.\nconst releaseConfig=Object.freeze({\n sha256:'4a622b868cadc22316cb7396ed31178bbe32ca58e15cbf6596f53cca4c755bf9',\n gitBlob:'7e5927ec6626673d9c06023bf1999b4ded03723d',\n});\nconst releaseConfigTokens='c1ee54706a79c23ccfb712c291282a07203011e7f8c8551f0248aa370b33bbf3';\nfunction exactReleaseConfig(raw){\n if(!exactSourceMatches(raw,releaseConfig))return false;\n const lf=raw.replaceAll('\\r\\n','\\n');\n return raw===lf||raw===lf.replaceAll('\\n','\\r\\n');\n}"
  },
  {
   "at": 21,
   "before": " readSource=readers.get(readSource)??readSource;",
   "after": " readSource=readers.get(readSource)??readSource;\n if(path===config&&!exactReleaseConfig(source)&&sourceConfigLayoutMatches(source,releaseConfigTokens)){\n  assert.equal(typeof readSource,'function','combined linked owner reader');\n  const read=readSource;\n  readSource=(owner,...args)=>{\n   const raw=read(owner,...args);\n   if(owner===config)assert(exactReleaseConfig(raw),'combined linked owner identity: '+config);\n   return raw;\n  };\n  source=readSource(config);\n }"
  }
 ]
});
const potionCallbackConfigLayout=Object.freeze({
 "path": "tests/helpers/potion-callback-source-inverse.mjs",
 "beforeSha256": "7164f8e40e7a9d014c1eac7759095442b4c4c187bbce62bdd0823100d9a67b4f",
 "beforeBlob": "9be4f6c119845c5115840f8e851882deb69b7a71",
 "afterSha256": "dbe10f2f55ded5f3264b9ef09158b4a9c92b84f620cb6883704965d0f425630f",
 "afterBlob": "f8acedf98c21c525dbcc5d556417c4bb2176079f",
 "hunks": [
  {
   "at": 4,
   "before": "import {readFileSync} from 'node:fs';",
   "after": "import {readFileSync} from 'node:fs';\nimport assert from 'node:assert/strict';\nimport {exactSourceMatches,sourceConfigLayoutMatches} from './source-fingerprint.mjs';\nconst config='config/architecture.json';\n// Potion Callback admits only primary-input layout for this exact #1080 owner.\nconst releaseConfig=Object.freeze({\n sha256:'4a622b868cadc22316cb7396ed31178bbe32ca58e15cbf6596f53cca4c755bf9',\n gitBlob:'7e5927ec6626673d9c06023bf1999b4ded03723d',\n});\nconst releaseConfigTokens='c1ee54706a79c23ccfb712c291282a07203011e7f8c8551f0248aa370b33bbf3';\nfunction exactReleaseConfig(raw){\n if(!exactSourceMatches(raw,releaseConfig))return false;\n const lf=raw.replaceAll('\\r\\n','\\n');\n return raw===lf||raw===lf.replaceAll('\\n','\\r\\n');\n}"
  },
  {
   "at": 21,
   "before": " readSource=readers.get(readSource)??readSource;",
   "after": " readSource=readers.get(readSource)??readSource;\n if(path===config&&!exactReleaseConfig(source)&&sourceConfigLayoutMatches(source,releaseConfigTokens)){\n  assert.equal(typeof readSource,'function','combined linked owner reader');\n  const read=readSource;\n  readSource=(owner,...args)=>{\n   const raw=read(owner,...args);\n   if(owner===config)assert(exactReleaseConfig(raw),'combined linked owner identity: '+config);\n   return raw;\n  };\n  source=readSource(config);\n }"
  }
 ]
});
const formationClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "d21eefdc58581cb2f388c51ea0739d025cafd30c2e5d41b9e4983f8996a6d275",
 "beforeBlob": "93fd41e323f02081929d11d51ff359254835247f",
 "afterSha256": "046e64f919ed5640cab6eb2fe05436796f162994be4ac4b216384e0fbd7ab2c9",
 "afterBlob": "67f01238ca4c231c939c5819db826a614d897524",
 "hunks": [
  {
   "at": 2372,
   "before": "",
   "after": "\nconst formationReplayContinuation=Object.freeze({\n \"path\": \"tests/encounter-formation-source-epoch.test.mjs\",\n \"beforeSha256\": \"b272d2bed86eea32b1db4e0627990b57f2497e940a0094ac65cbd63b29fd5f0d\",\n \"beforeBlob\": \"1680aa396a2188621c444bbdfb3891e9a8555eae\",\n \"afterSha256\": \"c1cccb61e7c3211494d19cdfc45e7c758badb2f6a2a889a7e45e9bda1ad35e5a\",\n \"afterBlob\": \"1379e8453b0e53d39d3462db5eb6695e5e7c5e83\",\n \"hunks\": [\n  {\n   \"at\": 8,\n   \"before\": \"import {exactSourceMatches} from './helpers/source-fingerprint.mjs';\",\n   \"after\": \"import {exactSourceMatches} from './helpers/source-fingerprint.mjs';\\nimport {beforeReleaseEnemyClearance} from './helpers/release-enemy-clearance-source.mjs';\"\n  },\n  {\n   \"at\": 224,\n   \"before\": \"  assert((raw===lf||raw===lf.replaceAll('\\\\n','\\\\r\\\\n'))&&exactSourceMatches(lf,releaseRepairOwners[file]),\",\n   \"after\": \"  const input=beforeReleaseEnemyClearance(file,lf);\\n  assert((raw===lf||raw===lf.replaceAll('\\\\n','\\\\r\\\\n'))&&exactSourceMatches(input,releaseRepairOwners[file]),\"\n  }\n ]\n});\nfunction beforeFormationReplayContinuation(path,raw){\n const row=formationReplayContinuation;\n if(path!==row.path)return raw;\n const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;\n if(typeof source!=='string'||buffered&&!raw.equals(Buffer.from(source)))return raw;\n const lf=source.replaceAll('\\r\\n','\\n');\n if(lf.includes('\\r')||source!==lf&&source!==lf.replaceAll('\\n','\\r\\n')||\n    !exactSourceMatches(lf,{sha256:row.afterSha256,gitBlob:row.afterBlob}))return raw;\n const prior=restoreExactFixtureHunks(row,path,lf);\n assert(exactSourceMatches(prior,{sha256:row.beforeSha256,gitBlob:row.beforeBlob}),'exact pre-clearance Formation test fixture');\n const restored=source===lf?prior:prior.replaceAll('\\n','\\r\\n');\n return buffered?Buffer.from(restored):restored;\n}\n"
  },
  {
   "at": 2406,
   "before": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){",
   "after": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeFormationReplayContinuation(path,raw);"
  }
 ]
});
const releaseDetailInventoryContinuation=Object.freeze([
 {
  "path": "tests/helpers/release-closure-fixture-source.mjs",
  "beforeSha256": "046e64f919ed5640cab6eb2fe05436796f162994be4ac4b216384e0fbd7ab2c9",
  "beforeBlob": "67f01238ca4c231c939c5819db826a614d897524",
  "afterSha256": "2fadd8c9fe24f2371dea80eef9b5d59597cd64df051b7cc19623c77c448e98f4",
  "afterBlob": "c786519985570992c511b47b5dbdf99c334e7a42",
  "hunks": [
   {
    "at": 2405,
    "before": "",
    "after": "\nconst releaseInventoryReplayTests=Object.freeze({\n \"tests/room-ui-source-epoch.test.mjs\": {\n  \"path\": \"tests/room-ui-source-epoch.test.mjs\",\n  \"beforeSha256\": \"feb48d79e83e2bf0f0e3dc3c992b4247bb8f5ec9e626a7a6bfad530c76c7118f\",\n  \"beforeBlob\": \"64bb184b63bda96a35bb9c4fafe2986c3bd80543\",\n  \"afterSha256\": \"9b1541642cea6a63ef09393c2096a6e99c15f941d8d56f02b577acedae7a0e22\",\n  \"afterBlob\": \"dff1058fdcb4b2b579f4ce1e071d5b8759294a61\",\n  \"hunks\": [\n   {\n    \"at\": 78,\n    \"before\": \" assertActorFocusInventory(liveLua,currentRaw);\",\n    \"after\": \" assertActorFocusInventory(liveLua,currentRaw,{releaseDetails:true});\"\n   },\n   {\n    \"at\": 81,\n    \"before\": \" const reviewed=reviewedStsStyleInventory(['config/architecture.json',...liveLua],currentRaw);\",\n    \"after\": \" const reviewed=reviewedStsStyleInventory(['config/architecture.json',...liveLua],currentRaw,{releaseDetails:true});\"\n   }\n  ]\n },\n \"tests/sts-style-source-epoch.test.mjs\": {\n  \"path\": \"tests/sts-style-source-epoch.test.mjs\",\n  \"beforeSha256\": \"c63fff45f811b6c1e9abe11c29503b5cc6eb447abab0da044d07cc914c50841c\",\n  \"beforeBlob\": \"aea9ea1ede0a23d2ddfb8cae38b34aee239206e2\",\n  \"afterSha256\": \"089b8f5c2d6c60b75fbc130fbb8fdbc7bc3ee34aaf7c719f59f69309553bbf2d\",\n  \"afterBlob\": \"70797267a5f96bc3b15b339a1683800dcea936ce\",\n  \"hunks\": [\n   {\n    \"at\": 138,\n    \"before\": \" const inventory=reviewedStsStyleInventory(actual,readProduction);\",\n    \"after\": \" const inventory=reviewedStsStyleInventory(actual,readProduction,{releaseDetails:true});\"\n   },\n   {\n    \"at\": 144,\n    \"before\": \"  assert.throws(()=>reviewedStsStyleInventory(actual.filter(owner=>owner!==path),readProduction),inventoryError);\\n  assert.throws(()=>reviewedStsStyleInventory([...actual,path],readProduction),inventoryError);\",\n    \"after\": \"  assert.throws(()=>reviewedStsStyleInventory(actual.filter(owner=>owner!==path),readProduction,{releaseDetails:true}),inventoryError);\\n  assert.throws(()=>reviewedStsStyleInventory([...actual,path],readProduction,{releaseDetails:true}),inventoryError);\"\n   },\n   {\n    \"at\": 147,\n    \"before\": \"   assert.throws(()=>reviewedStsStyleInventory(actual,owner=>owner===path?invalid:readProduction(owner)),\",\n    \"after\": \"   assert.throws(()=>reviewedStsStyleInventory(actual,owner=>owner===path?invalid:readProduction(owner),{releaseDetails:true}),\"\n   },\n   {\n    \"at\": 151,\n    \"before\": \"  assert.throws(()=>reviewedStsStyleInventory([...actual,retired],readProduction),/legacy StS runtime module must stay absent/);\\n  assert.throws(()=>reviewedStsStyleInventory(actual,owner=>owner===retired?'return {}':readProduction(owner)),/legacy Selection owner must stay absent/);\",\n    \"after\": \"  assert.throws(()=>reviewedStsStyleInventory([...actual,retired],readProduction,{releaseDetails:true}),/legacy StS runtime module must stay absent/);\\n  assert.throws(()=>reviewedStsStyleInventory(actual,owner=>owner===retired?'return {}':readProduction(owner),{releaseDetails:true}),/legacy Selection owner must stay absent/);\"\n   }\n  ]\n }\n});\nfunction beforeReleaseInventoryReplayTest(path,raw){\n const row=Object.hasOwn(releaseInventoryReplayTests,path)&&releaseInventoryReplayTests[path];\n if(!row)return raw;\n const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;\n if(typeof source!=='string'||buffered&&!raw.equals(Buffer.from(source)))return raw;\n const lf=source.replaceAll('\\r\\n','\\n');\n if(lf.includes('\\r')||source!==lf&&source!==lf.replaceAll('\\n','\\r\\n')||\n    !exactSourceMatches(lf,{sha256:row.afterSha256,gitBlob:row.afterBlob}))return raw;\n const prior=restoreExactFixtureHunks(row,path,lf);\n assert(exactSourceMatches(prior,{sha256:row.beforeSha256,gitBlob:row.beforeBlob}),'exact pre-preview release inventory test fixture');\n const restored=source===lf?prior:prior.replaceAll('\\n','\\r\\n');\n return buffered?Buffer.from(restored):restored;\n}\n"
   },
   {
    "at": 2470,
    "before": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){",
    "after": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeReleaseInventoryReplayTest(path,raw);"
   }
  ]
 },
 {
  "path": "tests/helpers/develop-release-backflow-source.mjs",
  "beforeSha256": "11d963b4cec946627dfdcc246901d49b27ac13072151d9371f7bac935ac2a991",
  "beforeBlob": "d0b41dc7108de370d2857c6f62ec6bacf90a15da",
  "afterSha256": "069ad92228337934facf2beeece0d1e15534b44974a2178b23475bd0360ddbb4",
  "afterBlob": "fc5b5f74f89c182b4e169ef14667af11d6902fe0",
  "hunks": [
   {
    "at": 393,
    "before": "export function assertActorFocusInventory(paths,read=path=>readFileSync(path,'utf8')){",
    "after": "export function assertActorFocusInventory(paths,read=path=>readFileSync(path,'utf8'),options){"
   },
   {
    "at": 398,
    "before": " if(releaseInventory)paths=reviewedStsStyleInventory(paths,read);",
    "after": " if(releaseInventory)paths=reviewedStsStyleInventory(paths,read,options);"
   }
  ]
 },
 {
  "path": "tests/helpers/reviewed-selection-current-source.mjs",
  "beforeSha256": "c98fb7605e578f1b909d51822729218fb9cbbf630db1f7b727c86ef5f6d24a64",
  "beforeBlob": "98b039cfedbc21aa14aa6bae22fda7afb756d7c4",
  "afterSha256": "2554762d30b68c49b60288f9866e7f56a9e4562e010fc8b5ef7a3bd90581be81",
  "afterBlob": "1cacad326b3910a334f787796d0956839a9c56f2",
  "hunks": [
   {
    "at": 165,
    "before": "  const lf=typeof current==='string'&&current.replaceAll('\\r\\n','\\n');",
    "after": "  const lf=typeof current==='string'&&current.replaceAll('\\r\\n','\\n');\n  const input=beforeKnownMasterBackflowSource(path,lf);"
   },
   {
    "at": 168,
    "before": "   &&exactSourceMatches(lf,{sha256:deckBrowser.afterSha256,gitBlob:deckBrowser.afterBlob}),",
    "after": "   &&exactSourceMatches(input,{sha256:deckBrowser.afterSha256,gitBlob:deckBrowser.afterBlob}),"
   },
   {
    "at": 170,
    "before": "  const prior=restoreExactFixtureHunks(deckBrowser,path,lf);",
    "after": "  const prior=restoreExactFixtureHunks(deckBrowser,path,input);"
   },
   {
    "at": 179,
    "before": "export function reviewedStsStyleInventory(paths,read=readFileSync){",
    "after": "// The historical combined epoch predates only these three #1080 UI additions.\nconst releaseDetailInventoryOwners=Object.freeze({\n 'src/lua/abyss_card_browse_preview.lua':['e0d1d3262f93251bc47681cd25713a4532b2552d11f55cc6e3c2e8297d11c5bb','54c7d8fb78276b57017e91470f3129be02ad1e29'],\n 'src/lua/abyss_card_keyword_tip.lua':['291991d574c7056c675ee90f217d81c3b546da865b56fc71fdaed3cfd60a1a9a','fae7fb2fe4338beb16ef59180d0db7784e0d2a48'],\n 'src/lua/abyss_node_ui_card_inspection.lua':['51cc94804f4a33bdc43be23510a060e1c4acdaa222082e3ecafcc7fa268787ee','1bcdf13d9ca0f434c23cd9a0a874b5a33953dfb1'],\n});\nexport function reviewedStsStyleInventory(paths,read=readFileSync,{releaseDetails=false}={}){"
   },
   {
    "at": 187,
    "before": " assert.equal(current.size,paths.length,'unique live StS runtime inventory');",
    "after": " assert.equal(current.size,paths.length,'unique live StS runtime inventory');\n if(releaseDetails)for(const [path,[sha256,gitBlob]] of Object.entries(releaseDetailInventoryOwners)){\n  assert(current.delete(path),'missing live StS runtime module: '+path);\n  const source=read(path,'utf8'),lf=typeof source==='string'&&source.replaceAll('\\r\\n','\\n');\n  assert(typeof lf==='string'&&!lf.includes('\\r')&&(source===lf||source===lf.replaceAll('\\n','\\r\\n'))\n   &&exactSourceMatches(lf,{sha256,gitBlob}),'fresh added StS runtime module: '+path);\n }"
   }
  ]
 }
]);
const releaseLuaInventoryClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "2fadd8c9fe24f2371dea80eef9b5d59597cd64df051b7cc19623c77c448e98f4",
 "beforeBlob": "c786519985570992c511b47b5dbdf99c334e7a42",
 "afterSha256": "e559f0beaa5780c0858f034364c3b1d6ee9396471c15f37c5e8569291914076c",
 "afterBlob": "4c7e6e7dbf6e4ccfaa159350235829b1620231ae",
 "hunks": [
  {
   "at": 2456,
   "before": "function beforeReleaseInventoryReplayTest(path,raw){\n const row=Object.hasOwn(releaseInventoryReplayTests,path)&&releaseInventoryReplayTests[path];\n if(!row)return raw;",
   "after": "const releaseLuaInventoryReplayTest=Object.freeze({\n \"path\": \"tests/sts-style-source-epoch.test.mjs\",\n \"beforeSha256\": \"089b8f5c2d6c60b75fbc130fbb8fdbc7bc3ee34aaf7c719f59f69309553bbf2d\",\n \"beforeBlob\": \"70797267a5f96bc3b15b339a1683800dcea936ce\",\n \"afterSha256\": \"2146550fcd64ee2e19bab94e1a5e7d24614097839f914a20a9879783b7fbba37\",\n \"afterBlob\": \"3e086b70aca8ec0ac76f4fe7afcbe8104e2c3eb4\",\n \"hunks\": [\n  {\n   \"at\": 50,\n   \"before\": \" const liveLuaAdditions=['tests/lua/battle_ui_publication.lua','tests/lua/card_body_catalog.lua',\",\n   \"after\": \" const stsDetailLuaAdditions=new Set(['tests/lua/event_option_preview.lua',\\n  'tests/lua/sts_browse_keywords.lua','tests/lua/sts_forge_keywords.lua']);\\n const liveLuaAdditions=[...stsDetailLuaAdditions,'tests/lua/battle_ui_publication.lua','tests/lua/card_body_catalog.lua',\"\n  },\n  {\n   \"at\": 59,\n   \"before\": \"  const prior=beforeShopEntryInventory(paths,'lua',read);\",\n   \"after\": \"  // The live check above requires every added file exactly once and authenticates\\n  // its full source; only the old Shop Entry replay predates these three.\\n  const prior=beforeShopEntryInventory(paths.filter(path=>!stsDetailLuaAdditions.has(path)),'lua',read);\"\n  },\n  {\n   \"at\": 72,\n   \"before\": \"   assert.throws(()=>historicalLua(rawLua,(file,encoding)=>file===path?foreign:readFileSync(file,encoding)),/fresh .*?(?:test|source)/);\",\n   \"after\": \"   assert.throws(()=>historicalLua(rawLua,(file,encoding)=>file===path?foreign:readFileSync(file,encoding)),\\n    stsDetailLuaAdditions.has(path)?{message:'fresh STS detail Lua coverage: '+path}:/fresh .*?(?:test|source)/);\"\n  }\n ]\n});\nfunction beforeReleaseInventoryReplayTest(path,raw,row){\n if(!row||path!==row.path)return raw;"
  },
  {
   "at": 2494,
   "before": " raw=beforeReleaseInventoryReplayTest(path,raw);",
   "after": " raw=beforeReleaseInventoryReplayTest(path,raw,releaseLuaInventoryReplayTest);\n raw=beforeReleaseInventoryReplayTest(path,raw,Object.hasOwn(releaseInventoryReplayTests,path)&&releaseInventoryReplayTests[path]);"
  }
 ]
});
const formationMapClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "e559f0beaa5780c0858f034364c3b1d6ee9396471c15f37c5e8569291914076c",
 "beforeBlob": "4c7e6e7dbf6e4ccfaa159350235829b1620231ae",
 "afterSha256": "790a5eabfa28642ee7f0647f555ba5958934b35fc17b72af6dcb643761e66c0e",
 "afterBlob": "2daa020df035d2475b3b59a89000a242845ec4e8",
 "hunks": [
  {
   "at": 2492,
   "before": "",
   "after": "\nconst formationMapReplayTest=Object.freeze({\n \"path\": \"tests/encounter-formation-source-epoch.test.mjs\",\n \"beforeSha256\": \"c1cccb61e7c3211494d19cdfc45e7c758badb2f6a2a889a7e45e9bda1ad35e5a\",\n \"beforeBlob\": \"1379e8453b0e53d39d3462db5eb6695e5e7c5e83\",\n \"afterSha256\": \"75653c9f3cbbf5738d608b0208151323c2b4d84b23a95c2585bca73a32fe2502\",\n \"afterBlob\": \"996c9383b8467637d64f8b2f68879cf4f4e19be3\",\n \"hunks\": [\n  {\n   \"at\": 9,\n   \"before\": \"import {beforeReleaseEnemyClearance} from './helpers/release-enemy-clearance-source.mjs';\",\n   \"after\": \"import {beforeReleaseEnemyClearance} from './helpers/release-enemy-clearance-source.mjs';\\nimport {beforeMapDeckSource} from './helpers/release-map-deck-source.mjs';\"\n  },\n  {\n   \"at\": 45,\n   \"before\": \"  const readComponent=file=>jointUiSourceAt(file,beforePc13ThenV2UiHudSource(file,readPrior(file),observe),'component');\",\n   \"after\": \"  const mapOwner='src/lua/abyss_map_ui.lua';\\n  const readComponent=file=>{\\n   if(file===mapOwner){\\n    const live=observe(file);\\n    const checked=beforeMapDeckSource(file,live,observe);\\n    assert(exactSourceMatches(checked,{sha256:'fb810b72598b856b1c28b9c9fedd52642fed5052a5670a6aebe84f0d28def11b',gitBlob:'6908675cbbd22c020ea7bdea316c2b600481bc49'}),\\n     'exact checked Map Deck owner before replaying the sealed Component UI input');\\n    return componentUiSourceEpoch.proof.current[file].source;\\n   }\\n   return jointUiSourceAt(file,beforePc13ThenV2UiHudSource(file,readPrior(file),observe),'component');\\n  };\"\n  },\n  {\n   \"at\": 168,\n   \"before\": \"  /fresh Formation raw owner: src\\\\/lua\\\\/abyss_battle_actions.lua/);\",\n   \"after\": \"  /fresh Formation raw owner: src\\\\/lua\\\\/abyss_battle_actions.lua/);\\n rawDrift='src/lua/abyss_map_ui.lua';\\n assert.throws(()=>withFormationRead(()=>assert.fail('drifted raw map authorized the old view')),\\n  /fresh Formation raw owner: src\\\\/lua\\\\/abyss_map_ui.lua/);\"\n  }\n ]\n});"
  },
  {
   "at": 2517,
   "before": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){",
   "after": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeReleaseInventoryReplayTest(path,raw,formationMapReplayTest);"
  }
 ]
});
const coldMediaCheckoutClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "790a5eabfa28642ee7f0647f555ba5958934b35fc17b72af6dcb643761e66c0e",
 "beforeBlob": "2daa020df035d2475b3b59a89000a242845ec4e8",
 "afterSha256": "bc0e03cbbbcbbc9d1201da8f259ebb731f0d03b6b111fa34b654f3b9ed8cccef",
 "afterBlob": "fb957fa84443a825e5b79bf77466144668750206",
 "hunks": [
  {
   "at": 2407,
   "before": " \"tests/room-ui-source-epoch.test.mjs\": {",
   "after": " \"tests/ci-reviewed-lfs.test.mjs\": {\n  \"path\": \"tests/ci-reviewed-lfs.test.mjs\",\n  \"beforeSha256\": \"2a9a520742fc514b7edfad5ae8b636caf5834cfd8e7c8cd49b971ea054a9c119\",\n  \"beforeBlob\": \"0d61e4d967a2a9946cd2adb9d32762064215a73c\",\n  \"afterSha256\": \"f3850d517f008e9e94862b7bf6fca19bc0eb08cec5f546fce091068a0702727a\",\n  \"afterBlob\": \"7cdab5da6e936a557c5a4f6a27e8ffb118be9ce8\",\n  \"hunks\": [\n   {\n    \"at\": 409,\n    \"before\": \" const run=(cwd,args,input,extra={})=>{const result=spawnSync('git',args,{cwd,input,env:{...env,...extra},encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:8*1024*1024});assert.equal(result.status,0,result.stdout+result.stderr);return result.stdout.trim();};\",\n    \"after\": \" const run=(cwd,args,input,extra={})=>{const result=spawnSync('git',args,{cwd,input,env:{...env,...extra},encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:8*1024*1024});assert.ifError(result.error);assert.equal(result.status,0,result.stdout+result.stderr);return result.stdout.trim();};\"\n   },\n   {\n    \"at\": 413,\n    \"before\": \" run(source,['add','--force','.']);\",\n    \"after\": \" // These fixture files are already canonical LFS pointers. Bypass only the host\\n // LFS clean driver for this initial bulk add, not Git's text/attribute rules.\\n run(source,['-c','filter.lfs.process=','-c','filter.lfs.clean=','-c','filter.lfs.required=false','add','--force','.']);\"\n   }\n  ]\n },\n \"tests/room-ui-source-epoch.test.mjs\": {"
  }
 ]
});
const shockwaveTipClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "bc0e03cbbbcbbc9d1201da8f259ebb731f0d03b6b111fa34b654f3b9ed8cccef",
 "beforeBlob": "fb957fa84443a825e5b79bf77466144668750206",
 "afterSha256": "c794efb63b53ed195da824676e2f43fead13a78623ca7ed288d008158315737f",
 "afterBlob": "650f1b3dbb3b253bbc32d14b4c8480b697b7d022",
 "hunks": [
  {
   "at": 2406,
   "before": "const releaseInventoryReplayTests=Object.freeze({\n \"tests/ci-reviewed-lfs.test.mjs\": {",
   "after": "const releaseInventoryReplayTests=Object.freeze({\n \"tests/lua/shockwave_feedback.lua\": {\n  \"path\": \"tests/lua/shockwave_feedback.lua\",\n  \"beforeSha256\": \"4f774854b232d93d42b95a5a341a2c93eeeaa8a790fbdb0a363743c6e2943251\",\n  \"beforeBlob\": \"b9b56573863fd89e765a5e1c857152a86e487975\",\n  \"afterSha256\": \"d121bda4f1e1a9bada7239abfab19c486d53b5affb8e6932ca39e781c97e57c1\",\n  \"afterBlob\": \"f0abbaa6b9e6f6a82a21b556d72d6c010ba51a5d\",\n  \"hunks\": [\n   {\n    \"at\": 21,\n    \"before\": \"        local info=p:GetChild('statusInfo');assert(info.visible)\\n        assert(info:GetChild('name1').text:find('虚弱',1,true))\\n        assert(info:GetChild('name2').text:find('易伤',1,true))\\n        assert(info:GetChild('name3').text:find('消耗',1,true))\\n        event('card1','exit',7)\\n        local first=s.enemies[1]\",\n    \"after\": \"        local info=p:GetChild('statusInfo');assert(info.visible)\\n        local tips=info:GetChild('powerTips');assert(tips.visible)\\n        local expected={'虚弱','易伤','消耗'}\\n        for i,title in ipairs(expected) do\\n            local tip=tips:GetChild('tip'..i);assert(tip.visible)\\n            local copy=tip:GetChild('copy').text\\n            eq(copy:match('^<color=[^>]+>(.-)</color>'),title,'keyword row '..i)\\n            assert(copy:match('</color>\\\\n(.+)'),'keyword explanation '..i)\\n        end\\n        assert(not tips:GetChild('tip4').visible,'exactly three keyword rows')\\n        event('card1','exit',7)\\n        assert(not info.visible,'card hover closes on exit')\\n        local first=s.enemies[1]\"\n   }\n  ]\n },\n \"tests/ci-reviewed-lfs.test.mjs\": {"
  }
 ]
});
const hostedRewardLaneReplayContinuation=Object.freeze({
 "path": "tests/helpers/current-replay-fix-sources.mjs",
 "beforeSha256": "6a50b2110845cbe83890011318174a6c09a219153b76a89c7ac627d41b27c6cc",
 "beforeBlob": "1463531378f37fd8fb1d854ef9c339d17f57bdf5",
 "afterSha256": "871ffd04d0809f56882b92f2f10083cc64304a4f393d96ed58ca978768dd51d3",
 "afterBlob": "6d8fa4e858027b3e5263f300a734055f34930f56",
 "hunks": [
  {
   "at": 2823,
   "before": "\n// Retain at most one verified byte-for-byte projection per declared path.",
   "after": "\nconst hostedRewardLaneFixture=Object.freeze({\n \"path\": \"tests/reward-query-boundary-source.test.mjs\",\n \"beforeSha256\": \"2eacd8d9d134eebb67a15b93e929f9831af0061fdbfe2153ae2ba09efe5663a7\",\n \"beforeBlob\": \"d9d594d52229da3e95b7759c64b040c64cfeaa77\",\n \"afterSha256\": \"c0db3e2c9d0b366e899e13af9f5624f07caaeb5b58f4e337382b6ffd7ef21973\",\n \"afterBlob\": \"a5542dc4357c37441eff79244d98ea5a646227af\",\n \"hunks\": [\n  {\n   \"at\": 196,\n   \"before\": \"  hosts=paths.filter((_,position)=>position%2===index);\\n }else if(process.platform==='win32'&&process.env.GITHUB_ACTIONS==='true'&&process.env.RUNNER_ENVIRONMENT==='github-hosted'\\n  &&availableParallelism()>=2&&!hasTestNameFilter()){\\n  // This case alone used over 35 minutes in Windows job 137628123978.\\n  const outcomes=await Promise.allSettled([0,1].map(index=>runIsolatedTest(import.meta.url,\",\n   \"after\": \"  hosts=paths.filter((_,position)=>position%2===index);\\n }else if((process.platform==='win32'||process.platform==='linux'&&availableParallelism()>=4)\\n  &&process.env.GITHUB_ACTIONS==='true'&&process.env.RUNNER_ENVIRONMENT==='github-hosted'\\n  &&availableParallelism()>=2&&!hasTestNameFilter()){\\n  // Keep coverage and split the four hosts on supported hosted runners.\\n  const outcomes=await Promise.allSettled([0,1].map(index=>runIsolatedTest(import.meta.url,\"\n  }\n ]\n});\n// The Linux executor changes only the live test; historical replay still sees\n// the exact prior test source before applying its existing bound inverse.\nfunction beforeHostedRewardLaneFixture(path,source){\n const proof=hostedRewardLaneFixture;\n if(path!==proof.path||typeof source!=='string')return source;\n const lf=source.replaceAll('\\r\\n','\\n');\n if(lf.includes('\\r')||source!==lf&&source!==lf.replaceAll('\\n','\\r\\n')||\n    !exactSourceMatches(lf,{sha256:proof.afterSha256,gitBlob:proof.afterBlob}))return source;\n const prior=restoreExactFixtureHunks(proof,path,lf);\n if(!exactSourceMatches(prior,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}))\n  throw Error('invalid hosted Reward lane predecessor: '+path);\n return source===lf?prior:prior.replaceAll('\\n','\\r\\n');\n}\n\n// Retain at most one verified byte-for-byte projection per declared path."
  },
  {
   "at": 2854,
   "before": "export function beforeCurrentReplayFixes(path, source){\n source=beforeActorFocusDetailRepair(path,source);",
   "after": "export function beforeCurrentReplayFixes(path, source){\n source=beforeHostedRewardLaneFixture(path,source);\n source=beforeActorFocusDetailRepair(path,source);"
  }
 ]
});
const mapOwnerReplayContinuation=Object.freeze([
 {
  "path": "tests/helpers/master-backflow-source.mjs",
  "beforeSha256": "73b8c380cae30d3dfca7bf91e9272e47ecbaaa5dca3a1abfce35a5c41e9d61cc",
  "beforeBlob": "16549e4ba75b8016dadb88ac249698604c0e9685",
  "afterSha256": "6014caac1014eae826148c7da3c2d7d3d3bb585ea7c168e247d974c5503d7b67",
  "afterBlob": "a8d83792b7dbe0ae780c97469b2882d0114c732a",
  "hunks": [
   {
    "at": 0,
    "before": "import assert from 'node:assert/strict';",
    "after": "import {beforeMapOwnerExtractionConfig} from './boss-map-scroll-source.mjs';\nimport assert from 'node:assert/strict';"
   },
   {
    "at": 150,
    "before": "\nexport function beforeMasterBackflowSource(path, source) {\n  source = beforeReleaseClosureFixture(path, beforeReleaseEntranceOwner(path, source));",
    "after": "\nfunction beforeMapOwnerConfig(path,source) {\n  if (path !== 'config/architecture.json' || !Buffer.isBuffer(source)) return beforeMapOwnerExtractionConfig(path,source);\n  const text=source.toString('utf8');\n  if (!Buffer.from(text).equals(source)) return source;\n  const prior=beforeMapOwnerExtractionConfig(path,text);\n  return prior===text?source:Buffer.from(prior);\n}\n\nexport function beforeMasterBackflowSource(path, source) {\n  source = beforeMapOwnerConfig(path, source);\n  source = beforeReleaseClosureFixture(path, beforeReleaseEntranceOwner(path, source));"
   },
   {
    "at": 178,
    "before": "export function beforeKnownMasterBackflowSource(path, source) {\n  source = beforeReleaseClosureFixture(path, beforeReleaseEntranceOwner(path, source));",
    "after": "export function beforeKnownMasterBackflowSource(path, source) {\n  source = beforeMapOwnerConfig(path, source);\n  source = beforeReleaseClosureFixture(path, beforeReleaseEntranceOwner(path, source));"
   }
  ]
 },
 {
  "path": "tests/helpers/reviewed-selection-current-source.mjs",
  "beforeSha256": "2554762d30b68c49b60288f9866e7f56a9e4562e010fc8b5ef7a3bd90581be81",
  "beforeBlob": "1cacad326b3910a334f787796d0956839a9c56f2",
  "afterSha256": "9a6c53df8e822e3a2b493ecdb109d401b51ff9da97447dfda4c1f3e730c0e389",
  "afterBlob": "8539a965915a22d18c48b27b69dd9c25f66c558d",
  "hunks": [
   {
    "at": 0,
    "before": "import assert from 'node:assert/strict';",
    "after": "import {removeMapOwnerFromHistoricalInventory} from './boss-map-scroll-source.mjs';\nimport assert from 'node:assert/strict';"
   },
   {
    "at": 188,
    "before": " assert.equal(current.size,paths.length,'unique live StS runtime inventory');\n if(releaseDetails)for(const [path,[sha256,gitBlob]] of Object.entries(releaseDetailInventoryOwners)){",
    "after": " assert.equal(current.size,paths.length,'unique live StS runtime inventory');\n removeMapOwnerFromHistoricalInventory(current,read);\n if(releaseDetails)for(const [path,[sha256,gitBlob]] of Object.entries(releaseDetailInventoryOwners)){"
   }
  ]
 }
]);
const bgmResumeReplayContinuation=Object.freeze({
 "path": "tests/helpers/reviewed-selection-current-source.mjs",
 "beforeSha256": "9a6c53df8e822e3a2b493ecdb109d401b51ff9da97447dfda4c1f3e730c0e389",
 "beforeBlob": "8539a965915a22d18c48b27b69dd9c25f66c558d",
 "afterSha256": "6ff6bc9600c34084be053233c76e52de8bbad0bafcb873cf89cd477145dc8219",
 "afterBlob": "48066e75f623853c3235f48c08b4d072b47ac519",
 "hunks": [
  {
   "at": 9,
   "before": "import {beforeShopPurchaseOwner,shopPurchaseOwner} from './shop-deck-purchase-source.mjs';",
   "after": "import {beforeShopPurchaseOwner,shopPurchaseOwner} from './shop-deck-purchase-source.mjs';\nimport {beforeHotfixBgmResume,bgmResumeReceipt} from './hotfix-bgm-resume-source.mjs';"
  },
  {
   "at": 74,
   "before": " const reviewed=(path,encoding='utf8')=>{",
   "after": " const reviewed=(path,encoding='utf8')=>{\n  if(path===bgmResumeReceipt.path){\n   const live=read(path,'utf8');\n   const source=beforeHotfixBgmResume(path,live);\n   assert.notEqual(source,live,'fresh current production owner: '+path);\n   return encoding==='utf8'?source:Buffer.from(source);\n  }"
  }
 ]
});
const pileBookmarkClearanceReplay=Object.freeze({
 "path": "tests/helpers/release-enemy-clearance-source.mjs",
 "beforeSha256": "ddc1d7c1105f4a0067dca3ed09504a17aebf5b0a7ad3d5d2a43ca9d2ca814642",
 "beforeBlob": "0060a5b007e787b16e6b9cc5062383cd5ed240ef",
 "afterSha256": "fcabb441ddda6770c62e12e4b4c09fd0831e93eda67f995c950e43f42543deb3",
 "afterBlob": "7839f87ce03214b88b6d576bfdafbad8efbb8448",
 "hunks": [
  {
   "at": 384,
   "before": "const successorInputs = {\n 'scripts/native-candidate-audit.mjs': {",
   "after": "const successorInputs = {\n 'tests/game-ui.test.mjs': {\n  current:{sha256:'ecbe981a380eba08ee70d944bfd617c07d62de1fb707edad1a11ad18615f2887',gitBlob:'fd45d3ddb09a43d7ea1fdd79b730dd2ccbf401bf'},\n  previous:{sha256:'d933d7eeb771b4d734e26442d6b9753d294dbce91ba598bd6c14b057730e35fd',gitBlob:'6bc3277ff827023bafbf12c25ea8afd93e2c7b6a'},\n  hunks:[\n   {at:7,count:8,before:\"import narrativeCopy from '../data/presentation/narrative.zh-CN.json' with { type: 'json' };\\n\"},\n  ],\n },\n 'scripts/native-candidate-audit.mjs': {"
  },
  {
   "at": 644,
   "before": " if(path==='tests/runtime-ui-hotpaths.test.mjs')raw=beforeStableBattleBackflow(path,raw);\n raw=beforeStsDetailInput(path,raw);\n raw=restoreReleaseInput(path,raw,Object.hasOwn(successorInputs,path)&&successorInputs[path]);\n return restoreReleaseInput(path,raw,Object.hasOwn(changes,path)&&changes[path]);",
   "after": " if(path==='tests/runtime-ui-hotpaths.test.mjs')raw=beforeStableBattleBackflow(path,raw);\n raw=restoreReleaseInput(path,raw,Object.hasOwn(successorInputs,path)&&successorInputs[path]);\n raw=beforeStsDetailInput(path,raw);\n return restoreReleaseInput(path,raw,Object.hasOwn(changes,path)&&changes[path]);"
  }
 ]
});

const portraitFeedbackClearanceReplay=Object.freeze({
 "path": "tests/helpers/release-enemy-clearance-source.mjs",
 "beforeSha256": "fcabb441ddda6770c62e12e4b4c09fd0831e93eda67f995c950e43f42543deb3",
 "beforeBlob": "7839f87ce03214b88b6d576bfdafbad8efbb8448",
 "afterSha256": "c9e81d1441d4258e6c80faf6cfd8755e75ffba20b158675e3b53b89692cd5c73",
 "afterBlob": "dab791af2cef0cc1bdf30b313ce9fc5b49742a44",
 "hunks": [
  {
   "at": 384,
   "before": "const successorInputs = {\n 'tests/game-ui.test.mjs': {",
   "after": "const successorInputs = {\n 'tests/helpers/release-entrance-owner-source.mjs': {\n  current:{sha256:'98b8369fb8724d2a512bf76cafae8a1d32a5a885e5f0262401f9f8193e601154',gitBlob:'c66e54d79372f69798ec463d3801848097931a2f'},\n  previous:{sha256:'a74c303053062a39fa4731644758808026c8bce5024ff186c6017a016932f97b',gitBlob:'3dd525ff967f254417ab79d24638ea79895c0342'},\n  hunks:[\n   {at:6,count:2,before:\"import {beforeStsDetailSource} from './release-sts-detail-source.mjs';\"},\n   {at:108,count:6,before:\"export function beforeReleaseEntranceOwner(path,raw){\"},\n   {at:116,count:1,before:\" const text=beforeStsDetailSource(path,uniformText(raw));\"},\n   {at:132,count:1,before:\"  assert(exactSourceMatches(beforeStsDetailSource(owner,uniformText(sample)),binding.current),\"},\n  ],\n },\n 'src/lua/abyss_traveler_portraits.lua': {\n  current:{sha256:'27fd2bd7c70757324fff61645512e5b9a2d47fb4942458689dc13f7fa97445b0',gitBlob:'11d62f3b7ba8537dff3dd99bbaf466519ac3c759'},\n  previous:{sha256:'f8b14bc57b393cd65c13dba180f3b3cff5c1a519b0b8d613b2b28a1bf7269793',gitBlob:'3dc3d956908dd2da84b049ad4f75fcdd13fe2c50'},\n  hunks:[\n   {at:107,count:1,before:\"    local presenting=false\\n    local unmaskedTemplate\"},\n   {at:288,count:1,before:\"    -- Keep the first broad layers together. The initial base alone is a flat\\n    -- underpaint; the second authored group gives the scene readable structure.\\n    local function hasSelectionImage()\\n        return revealIndex>math.min(2,math.ceil(#data.rows/GROUP_SIZE))\\n    end\\n    function self.present(_,wanted)\"},\n   {at:289,count:1,before:\"        presenting=wanted\\n        if phase~='building' and phase~='ready' then return false end\"},\n   {at:290,count:1,before:\"        local visible=wanted and hasSelectionImage()\"},\n   {at:343,count:1,before:\"        if presenting and hasSelectionImage() and not host.visible then call(token,host,'SetVisible',true)end\\n    end\"},\n   {at:423,count:1,before:\"        local wasWorking=working;working=true;generation=generation+1;phase='released';pending=true;presenting=false\"},\n   {at:576,count:1,before:\"                active=false,restoreOnPause=true,progressive=true}\"},\n   {at:705,count:1,before:\"    local function paintRow(row)\"},\n   {at:707,count:15,before:\"        local visible=presenting(row,state)\"},\n   {at:724,count:1,before:\"            if destroyed then return end\"},\n   {at:727,count:1,before:\"                if destroyed then return end\"},\n   {at:734,count:7,before:\"        if row.name=='selection' and row.active and state.phase=='ready' then clearPortraitPlaceholder()end\"},\n  ],\n },\n 'tests/noncombat-v25-layout.test.mjs': {\n  current:{sha256:'e5facea8a6b1550086391446002db9b012760a65eeeb5fd53b5f14d0e92f0b17',gitBlob:'5891ccf4664921e25ea745963cf8882cac46259b'},\n  previous:{sha256:'c97ed0609e04042432caaaf06c66cc1955cce9a2d9da17417fdf0aab8ca290c9',gitBlob:'22332dafe5fbd4cbbc14aeaef90d833ce10a112a'},\n  hunks:[\n   {at:256,count:3,before:\"local legacy=panel:GetChild('officialBackdropVeil')\"},\n   {at:309,count:14,before:\"for _=1,600 do portraits:tick();if portraits:status().selection.phase=='ready'then break end end\"},\n  ],\n },\n 'tests/v25-portrait-profile.test.mjs': {\n  current:{sha256:'8a7fbea7652885da4fade1cb5852d0c7bce314001bd2a6b92267382f046877d3',gitBlob:'5136de589b07953ead933434c63269c541c55e20'},\n  previous:{sha256:'bbd878eba6f75c900babf2385bc430d79916799e5f2b3f159c627220c9050727',gitBlob:'75843c981e5d2b1b30e2d2e98460972a9f271d58'},\n  hunks:[\n   {at:111,count:1,before:\"test('native page readiness allows staged selection art and ignores the hidden legacy avatar',()=>{\"},\n   {at:122,count:1,before:\"local partial=false\"},\n   {at:127,count:2,before:\" if selectionHost.visible then\\n  assert(state.revealIndex>2,'selection published before its first two complete groups')\\n  partial=true\\n end\"},\n   {at:130,count:2,before:\"assert(partial,'selection waited for all 1600 images before publishing its first groups')\\nassert(a:status().selection.total==1600 and a:status().selection.phase=='ready')\"},\n   {at:257,count:2,before:\"local panel=stage.children.characterPanel\"},\n  ],\n },\n 'src/lua/abyss_monster_art.lua': {\n  current:{sha256:'1bea2bfbcedc92c59c730cafe86e4696d7751b3c10d09d4231e64605c99190cd',gitBlob:'d3abf4c68d070314d7c363902c076b8da2029e93'},\n  previous:{sha256:'7d5ff55a116dbb08f769cb6e5cc302ae653ade8be6e24f5557a88566f9506ff3',gitBlob:'9223e45bcd58c37b861c38d2d5421b1a35151010'},\n  hunks:[\n   {at:5,count:1,before:\"-- Failed writes still have an owner, but never a paintable pose binding.\"},\n   {at:12,count:2,before:\" local key=table.concat({colour.r,colour.g,colour.b,colour.a or 255,alpha},':')\"},\n   {at:22,count:1,before:\"   math.floor(c[3]*colour.b/255),math.floor(c[4]*(colour.a or 255)/255*alpha))\"},\n   {at:25,count:8,before:\"function M.pose(box,x,y,sx,sy,colour,alpha)\"},\n   {at:33,count:1,before:\" local state=bindings[box]\"},\n   {at:35,count:10,before:\" local previous=state.poseState\\n if state.asset.grounded and previous and previous[1]==x and previous[2]==y\\n  and previous[3]==sx and previous[4]==sy and previous[6]==alpha then\\n  previous[5]=colour\\n  tint(state,colour,alpha)\\n  return\"},\n   {at:46,count:18,before:\" state.poseState={x,y,sx,sy,colour,alpha}\\n state.root:SetAnchoredPosition(state.x+x-state.origin[1],state.y+y-state.origin[2])\\n state.root:SetLocalScale(sx,sy,1)\\n state.root:SetVisible(alpha>0)\\n tint(state,colour,alpha)\"},\n   {at:88,count:2,before:\"  if self.box then bindings[self.box]=nil;owners[self.box]=nil end\"},\n   {at:91,count:2,before:\"  self.root,self.samples,self.sampleScale=nil,nil,nil\"},\n   {at:96,count:4,before:\"  if not self.root then return end\"},\n   {at:101,count:1,before:\"   bindings[self.box]=nil;owners[self.box]=nil\\n   self.box:GetChild('portrait'):SetVisible(true)\"},\n   {at:105,count:1,before:\"  self.box,self.asset,self.tone,self.actorId,self.selectedAsset,self.poseState=nil,nil,nil,nil,nil,nil\"},\n   {at:123,count:2,before:\"  if wanted then owners[wanted]=self end\"},\n   {at:128,count:3,before:\"  if box~=self.box then return false end\"},\n   {at:134,count:1,before:\"  if not ok then bindings[box]=nil;self.root:SetVisible(false);return false end\"},\n   {at:139,count:1,before:\"  bindings[box]=self\\n  local pose=self.poseState\\n  if pose then M.pose(box,pose[1],pose[2],pose[3],pose[4],pose[5],pose[6])\\n  else M.pose(box,0,0,1,1,colour,1)end\"},\n  ],\n },\n 'src/lua/abyss_feedback_actor_painter.lua': {\n  current:{sha256:'ae32f051e06c536a6ef4f5b7711b5bfd98d8cb589a1e3f2d6d62cf6254f56338',gitBlob:'f8437d92ec370c575f4142ca11d9efe245ff1dc2'},\n  previous:{sha256:'159b982eba8798bce6791fa1fc5708b8d8b321de25704009429e867fa8cea00e',gitBlob:'a4a487e2b59e6508e2cf67ec2deee41d8f5f0bdb'},\n  hunks:[\n   {at:314,count:1,before:\"    tint(ctx,portrait,tone,alpha)\"},\n  ],\n },\n 'tests/game-ui.test.mjs': {"
  }
 ]
});

const handFocusSelectionReplayContinuation=Object.freeze({
 "path": "tests/helpers/reviewed-selection-current-source.mjs",
 "beforeSha256": "6ff6bc9600c34084be053233c76e52de8bbad0bafcb873cf89cd477145dc8219",
 "beforeBlob": "48066e75f623853c3235f48c08b4d072b47ac519",
 "afterSha256": "13a25eed2f7a13e4ce1fedca82603e3018264d24d63c99d83566b2ac92f95c73",
 "afterBlob": "6b2e3f7b6cbe238ddb1ec2785c9cbdceecdafac3",
 "hunks": [
  {
   "at": 10,
   "before": "import {beforeHotfixBgmResume,bgmResumeReceipt} from './hotfix-bgm-resume-source.mjs';\n",
   "after": "import {beforeHotfixBgmResume,bgmResumeReceipt} from './hotfix-bgm-resume-source.mjs';\nimport {beforeHotfixHandFocusSource,hotfixHandFocusPriorSha256} from './hotfix-hand-focus-source.mjs';\n"
  },
  {
   "at": 66,
   "before": "export function reviewedSelectionRead(read=readFileSync){\n const readMaster=readBeforeMasterBackflowSource(read);\n const readCurrent=(path,encoding)=>{\n  if(path===selectionNodeNoticePath)return beforeSelectionNodeNoticeSource(path,read(path,encoding));\n  if(productionReadingBackflowOwns(path))return read(path,encoding);\n  return readMaster(path,encoding);",
   "after": "export function reviewedSelectionRead(read=readFileSync){\n const readRuntime=(path,...args)=>{\n  const raw=read(path,...args);\n  const source=beforeHotfixHandFocusSource(path,raw);\n  if(hotfixHandFocusPriorSha256(path))assert.notEqual(source,raw,'fresh current production owner: '+path);\n  return source;\n };\n const readMaster=readBeforeMasterBackflowSource(readRuntime);\n const readCurrent=(path,encoding)=>{\n  if(path===selectionNodeNoticePath)return beforeSelectionNodeNoticeSource(path,read(path,encoding));\n  if(productionReadingBackflowOwns(path))return readRuntime(path,encoding);\n  return readMaster(path,encoding);"
  }
 ]
});

const handFocusClearanceReplay=Object.freeze({
 "path": "tests/helpers/release-enemy-clearance-source.mjs",
 "beforeSha256": "c9e81d1441d4258e6c80faf6cfd8755e75ffba20b158675e3b53b89692cd5c73",
 "beforeBlob": "dab791af2cef0cc1bdf30b313ce9fc5b49742a44",
 "afterSha256": "acff5dc73d52bed26a01f00da9fdbb4e03a9dc980ebf15cbd213220c89f94fdf",
 "afterBlob": "b1e9fe22fb0878d9cced85f9f23b7420783abaf8",
 "hunks": [
  {
   "at": 3,
   "before": "import {beforeStsDetailSource} from './release-sts-detail-source.mjs';\nimport {beforeStableBattleBackflow} from './stable-battle-backflow-source.mjs';",
   "after": "import {beforeStsDetailSource} from './release-sts-detail-source.mjs';\nimport {beforeHotfixHandFocusSource,hotfixHandFocusIdentity} from './hotfix-hand-focus-source.mjs';\nimport {beforeStableBattleBackflow} from './stable-battle-backflow-source.mjs';"
  },
  {
   "at": 516,
   "before": "export function releaseEnemyClearanceIdentity(path,source) {\n const baseline=Object.hasOwn(changes,path)?changes[path].current:undefined;",
   "after": "export function releaseEnemyClearanceIdentity(path,source) {\n const handFocus=hotfixHandFocusIdentity(path,source);\n if(handFocus)return handFocus;\n const baseline=Object.hasOwn(changes,path)?changes[path].current:undefined;"
  },
  {
   "at": 524,
   "before": "export function releaseEnemyClearanceStage(path,source) {\n const row=Object.hasOwn(changes,path)&&changes[path];",
   "after": "export function releaseEnemyClearanceStage(path,source) {\n source=beforeHotfixHandFocusSource(path,source);\n const row=Object.hasOwn(changes,path)&&changes[path];"
  },
  {
   "at": 723,
   "before": "export function beforeReleaseEnemyClearance(path,raw) {\n if(path==='tests/runtime-ui-hotpaths.test.mjs')raw=beforeStableBattleBackflow(path,raw);",
   "after": "export function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeHotfixHandFocusSource(path,raw);\n if(path==='tests/runtime-ui-hotpaths.test.mjs')raw=beforeStableBattleBackflow(path,raw);"
  }
 ]
});

const portraitFeedbackFreshnessContinuations=Object.freeze([
 {
  "path": "tests/helpers/release-enemy-clearance-source.mjs",
  "beforeSha256": "acff5dc73d52bed26a01f00da9fdbb4e03a9dc980ebf15cbd213220c89f94fdf",
  "beforeBlob": "b1e9fe22fb0878d9cced85f9f23b7420783abaf8",
  "afterSha256": "61b23c449befef5b41dee55e282eecea4d1992403aa300e0aad8a0e03120ce22",
  "afterBlob": "0b339a595d9f737904c32239de261d29ef7683f8",
  "hunks": [
   {
    "at": 386,
    "before": " 'tests/helpers/release-entrance-owner-source.mjs': {",
    "after": " 'tests/helpers/replay-reviewed-selection.mjs': {\n  current:{sha256:'28df1c87d01c6169666fd9f3f69734bca371c4d15e14b63440f3e3761e049592',gitBlob:'f33fdea7306c7c65e24e23ff9d50f17808352f39'},\n  previous:{sha256:'8e559a827f7b38a40082b5788c46d368497edfbd29dbcbfdc75aa5ba35f2fc35',gitBlob:'9ac20430030fdf2966f8de291c2f01213028f98d'},\n  hunks:[\n   {at:30,count:1,before:\" const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead((path,encoding)=>{\\n  const raw=read(path,encoding);\"},\n  ],\n },\n 'tests/helpers/release-entrance-owner-source.mjs': {"
   },
   {
    "at": 730,
    "before": "export function beforeReleaseEnemyClearance(path,raw) {",
    "after": "const portraitFeedbackOwners=new Set([\n 'src/lua/abyss_traveler_portraits.lua',\n 'src/lua/abyss_monster_art.lua',\n 'src/lua/abyss_feedback_actor_painter.lua',\n]);\nexport function assertHotfixPortraitFeedbackCurrent(path,raw){\n if(portraitFeedbackOwners.has(path))\n  assert.notEqual(restoreReleaseInput(path,raw,successorInputs[path]),raw,'fresh current production owner: '+path);\n return raw;\n}\n\nexport function beforeReleaseEnemyClearance(path,raw) {"
   }
  ]
 },
 {
  "path": "tests/helpers/reviewed-selection-current-source.mjs",
  "beforeSha256": "13a25eed2f7a13e4ce1fedca82603e3018264d24d63c99d83566b2ac92f95c73",
  "beforeBlob": "6b2e3f7b6cbe238ddb1ec2785c9cbdceecdafac3",
  "afterSha256": "8f262ca291330722e85a60ec752046d40ea1a927b15acce5983d438fe9d74373",
  "afterBlob": "e3d0dbcd15b3758f5b5843c6223f3df6dbc11df1",
  "hunks": [
   {
    "at": 11,
    "before": "import {beforeHotfixHandFocusSource,hotfixHandFocusPriorSha256} from './hotfix-hand-focus-source.mjs';",
    "after": "import {assertHotfixPortraitFeedbackCurrent} from './release-enemy-clearance-source.mjs';\nimport {beforeHotfixHandFocusSource,hotfixHandFocusPriorSha256} from './hotfix-hand-focus-source.mjs';"
   },
   {
    "at": 69,
    "before": "  const raw=read(path,...args);",
    "after": "  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,...args));"
   }
  ]
 },
 {
  "path": "tests/helpers/ui-selection-current-source.mjs",
  "beforeSha256": "dc919904de33ee87f71f4029f50fb2620e5e7e59084cfc5261c06a7123f2a163",
  "beforeBlob": "2da1e93fd89766cd2c70e5fa5c4a2b411a781e5d",
  "afterSha256": "3dc4e1efd1e27813958268d087746e4915a61b6bec7ec049d49c64f834e57e0f",
  "afterBlob": "92519e07cda6a423479bc1579265cdc8ec7e383a",
  "hunks": [
   {
    "at": 7,
    "before": "import {beforeReleaseEnemyClearance} from './release-enemy-clearance-source.mjs';",
    "after": "import {assertHotfixPortraitFeedbackCurrent,beforeReleaseEnemyClearance} from './release-enemy-clearance-source.mjs';"
   },
   {
    "at": 793,
    "before": " if(path===returnedReadingReplayPath)source=beforeReceipt(path,beforeReceipt(path,source,selectionRawEntranceReplay),returnedReadingReplay);",
    "after": " if(path===returnedReadingReplayPath)source=beforeReceipt(path,beforeReceipt(path,beforeReleaseEnemyClearance(path,source),selectionRawEntranceReplay),returnedReadingReplay);"
   },
   {
    "at": 814,
    "before": "   const prior=path===selectionLayoutPath?beforeReleaseEnemyClearance(path,source):source;",
    "after": "   const prior=path===selectionLayoutPath||path===returnedReadingReplayPath?beforeReleaseEnemyClearance(path,source):source;"
   },
   {
    "at": 897,
    "before": "export function checkedSelectionEntranceRead(read){",
    "after": "export function checkedSelectionEntranceRead(read,project=(_path,source)=>source){\n const readCurrent=(path,encoding)=>project(path,assertHotfixPortraitFeedbackCurrent(path,read(path,encoding)));"
   },
   {
    "at": 900,
    "before": "  const raw=checkedReleaseEntranceOwner(path,read(path,encoding),read);",
    "after": "  const raw=checkedReleaseEntranceOwner(path,readCurrent(path,encoding),readCurrent);"
   }
  ]
 }
]);

const neowShopClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "0a502e3401912bbd22d59ca3be7a093d254b815c04199ba60377b1a67eadad40",
 "beforeBlob": "0985d60601cd0d54e41ce9fcc1bdfa949d19da24",
 "afterSha256": "824ec05a0c245d9d0999a06022129d3701c7b5a93e93b671a71dc70ed2fa00a3",
 "afterBlob": "c53fad1748f5949e1855e81c0fc80ca95294d01c",
 "hunks": [
  {
   "at": 8,
   "before": "import {beforeStableBattleBackflow} from './stable-battle-backflow-source.mjs';\n",
   "after": "import {beforeStableBattleBackflow} from './stable-battle-backflow-source.mjs';\nimport {beforeHotfixNeowRender} from './hotfix-neow-render-source.mjs';\nimport {beforeHotfixShopHover} from './hotfix-shop-hover-source.mjs';\n"
  },
  {
   "at": 2553,
   "before": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeStableBattleBackflow(path,raw);",
   "after": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixShopHover(path,beforeHotfixNeowRender(path,raw));\n raw=beforeStableBattleBackflow(path,raw);"
  }
 ]
});
const shopHoverReviewContinuation=Object.freeze({
 "path": "tests/helpers/reviewed-selection-current-source.mjs",
 "beforeSha256": "8f262ca291330722e85a60ec752046d40ea1a927b15acce5983d438fe9d74373",
 "beforeBlob": "e3d0dbcd15b3758f5b5843c6223f3df6dbc11df1",
 "afterSha256": "1f49475f914f2a4005fcaeb0300bd28a1e3882b70e798ba81add9e18833288c8",
 "afterBlob": "83f39b5fa3b127c30cc62f5816cda9794e86795f",
 "hunks": [
  {
   "at": 9,
   "before": "import {beforeShopPurchaseOwner,shopPurchaseOwner} from './shop-deck-purchase-source.mjs';\nimport {beforeHotfixBgmResume,bgmResumeReceipt} from './hotfix-bgm-resume-source.mjs';",
   "after": "import {beforeShopPurchaseOwner,shopPurchaseOwner} from './shop-deck-purchase-source.mjs';\nimport {beforeHotfixShopHover} from './hotfix-shop-hover-source.mjs';\nimport {readCurrentNeowSource} from './hotfix-neow-render-source.mjs';\nimport {beforeHotfixBgmResume,bgmResumeReceipt} from './hotfix-bgm-resume-source.mjs';"
  },
  {
   "at": 69,
   "before": "export function reviewedSelectionRead(read=readFileSync){\n const readRuntime=(path,...args)=>{",
   "after": "export function reviewedSelectionRead(read=readFileSync){\n read=readCurrentNeowSource(read);\n const readRuntime=(path,...args)=>{"
  },
  {
   "at": 91,
   "before": "  }\n  if(path===shopPurchaseOwner||path===runCostsPath){\n   const live=read(path,'utf8');\n   const source=path===shopPurchaseOwner?beforeShopPurchaseOwner(path,live):beforeRunCostTriage(live);\n   return encoding==='utf8'?source:Buffer.from(source);",
   "after": "  }\n  if(path===shopPurchaseOwner){\n   const live=read(path,'utf8');\n   const prior=beforeHotfixShopHover(path,live);\n   assert.notEqual(prior,live,'fresh current production owner: '+path);\n   const source=beforeShopPurchaseOwner(path,prior);\n   return encoding==='utf8'?source:Buffer.from(source);\n  }\n  if(path===runCostsPath){\n   const source=beforeRunCostTriage(read(path,'utf8'));\n   return encoding==='utf8'?source:Buffer.from(source);"
  }
 ]
});
const neowProductionReadContinuation=Object.freeze({
 "path": "tests/helpers/replay-reviewed-selection.mjs",
 "beforeSha256": "28df1c87d01c6169666fd9f3f69734bca371c4d15e14b63440f3e3761e049592",
 "beforeBlob": "f33fdea7306c7c65e24e23ff9d50f17808352f39",
 "afterSha256": "52902c9c8e8e52b09bca45791eda6e65f28431705794bd95a71c5533e3dcf9ac",
 "afterBlob": "848b8df682a4f9fb8cbca344796d3834b5f72ee2",
 "hunks": [
  {
   "at": 11,
   "before": "import {reviewedSelectionRead} from './reviewed-selection-current-source.mjs';\nimport {uiEntranceOwns} from './ui-entrance-source.mjs';",
   "after": "import {reviewedSelectionRead} from './reviewed-selection-current-source.mjs';\nimport {readCurrentNeowSource} from './hotfix-neow-render-source.mjs';\nimport {uiEntranceOwns} from './ui-entrance-source.mjs';"
  },
  {
   "at": 30,
   "before": "export function readSelectionProductionOwners(read,readOwner){\n const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead(read,(path,raw)=>{",
   "after": "export function readSelectionProductionOwners(read,readOwner){\n read=readCurrentNeowSource(read);\n const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead(read,(path,raw)=>{"
  }
 ]
});
const neowSelectionReceiptContinuation=Object.freeze({
 "path": "tests/helpers/ui-selection-current-source.mjs",
 "beforeSha256": "3dc4e1efd1e27813958268d087746e4915a61b6bec7ec049d49c64f834e57e0f",
 "beforeBlob": "92519e07cda6a423479bc1579265cdc8ec7e383a",
 "afterSha256": "224b2a25e1acd85aaba9cff9fe7f5964f84dd8021b7f68bdad115ec9aab9910b",
 "afterBlob": "4ca5bf53ad1db7f56374f1c0806a431537b80201",
 "hunks": [
  {
   "at": 6,
   "before": "import {beforeReleaseClosureFixture,rewardTitleSources,selectionRawEntranceReplay} from './release-closure-fixture-source.mjs';\nimport {assertHotfixPortraitFeedbackCurrent,beforeReleaseEnemyClearance} from './release-enemy-clearance-source.mjs';",
   "after": "import {beforeReleaseClosureFixture,rewardTitleSources,selectionRawEntranceReplay} from './release-closure-fixture-source.mjs';\nimport {beforeHotfixNeowRender} from './hotfix-neow-render-source.mjs';\nimport {assertHotfixPortraitFeedbackCurrent,beforeReleaseEnemyClearance} from './release-enemy-clearance-source.mjs';"
  },
  {
   "at": 793,
   "before": " if(path===selectionLayoutPath)source=beforeReceipt(path,source,selectionLayoutCurrent);\n if(path===returnedReadingReplayPath)source=beforeReceipt(path,beforeReceipt(path,beforeReleaseEnemyClearance(path,source),selectionRawEntranceReplay),returnedReadingReplay);\n if(path===copierPath)source=beforeReceipt(path,beforeReceipt(path,source,sharedRuntimeReuseCopier),sharedRuntimeCopier);",
   "after": " if(path===selectionLayoutPath)source=beforeReceipt(path,source,selectionLayoutCurrent);\n if(path===returnedReadingReplayPath)source=beforeReceipt(path,beforeReceipt(path,beforeReleaseEnemyClearance(path,beforeHotfixNeowRender(path,source)),selectionRawEntranceReplay),returnedReadingReplay);\n if(path===copierPath)source=beforeReceipt(path,beforeReceipt(path,source,sharedRuntimeReuseCopier),sharedRuntimeCopier);"
  },
  {
   "at": 814,
   "before": "   const source=decodedSelectionSource(raw);\n   const prior=path===selectionLayoutPath||path===returnedReadingReplayPath?beforeReleaseEnemyClearance(path,source):source;\n   assert(uniformSelectionSource(source)&&exactSourceMatches(prior,binding.current),",
   "after": "   const source=decodedSelectionSource(raw);\n   let prior=source;\n   if(path===returnedReadingReplayPath){\n    prior=beforeHotfixNeowRender(path,source);\n    assert.notEqual(prior,source,'fresh complete integration source: '+path);\n   }\n   if(path===selectionLayoutPath||path===returnedReadingReplayPath)prior=beforeReleaseEnemyClearance(path,prior);\n   assert(uniformSelectionSource(source)&&exactSourceMatches(prior,binding.current),"
  }
 ]
});
const matchTimerClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "824ec05a0c245d9d0999a06022129d3701c7b5a93e93b671a71dc70ed2fa00a3",
 "beforeBlob": "c53fad1748f5949e1855e81c0fc80ca95294d01c",
 "afterSha256": "6fcc85831fdbf9ebc420b45400766f4e649285c9971f1f576962f6573d87c202",
 "afterBlob": "f14f0851296f7c5b8ebf9fb5930695ff7ae2a09c",
 "hunks": [
  {
   "at": 2551,
   "before": " ]\n});\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixShopHover(path,beforeHotfixNeowRender(path,raw));\n raw=beforeStableBattleBackflow(path,raw);",
   "after": " ]\n});\nconst matchTimerBackflow=Object.freeze([\n {\n  \"path\": \"src/lua/abyss_match_event_ui.lua\",\n  \"beforeSha256\": \"8e4c0b53fa6560029e2964801c78e128ba91589dea3469743f770d96a7a67673\",\n  \"beforeBlob\": \"0e22ba852785eb2fd59bf21b59c9839443e5a944\",\n  \"afterSha256\": \"8a6c7a9ffafa96bf0972ac1685f01db38267b111822f6f54d33bc15b1e450f42\",\n  \"afterBlob\": \"740d636c1ebf337e82c4e3b43be82287b48b57c0\",\n  \"hunks\": [\n   {\n    \"at\": 170,\n    \"before\": \"  local clock=ctx.matchClock\\n  if not clock then return end\\n  if not clock.owned()then ctx.matchClock=nil;return end\\n  if type(dt)~='number'or dt~=dt or dt<0 or dt==math.huge then return end\\n  clock.elapsed=clock.elapsed+dt\",\n    \"after\": \"  local clock=ctx.matchClock\\n  if not clock then return end\\n  local owned=clock.owned()\\n  -- Native ownership checks can render a replacement timer.\\n  if ctx.matchClock~=clock then return end\\n  if not owned then ctx.matchClock=nil;return end\\n  if type(dt)~='number'or dt~=dt or dt<0 or dt==math.huge then return end\\n  clock.elapsed=clock.elapsed+dt\"\n   }\n  ]\n },\n {\n  \"path\": \"tests/lua/match_timer_host_ownership.lua\",\n  \"beforeSha256\": \"442541bf0edfbc12eda97390d33a4a5422c548f2e708c9f9df1d9d1013efd4be\",\n  \"beforeBlob\": \"a9485e8e9b46d5fd550a7f172ea83fbdf113d7e6\",\n  \"afterSha256\": \"328d325af6f5804be1e89f055d913f7df9f3991312312342c617222af23b0d3d\",\n  \"afterBlob\": \"f5aecb128032ce6ac13b9d53a39d59a3c5695d7c\",\n  \"hunks\": [\n   {\n    \"at\": 0,\n    \"before\": \"local H=dofile('tests/helpers/act2_event_ui.lua')\\nfor _,variant in ipairs({'host','root','reparent-render','nested-host-swap','host-reparent','host-root-swap','host-panel-reparent'})do\\nlocal r,m=H.fixture('match_game');local ui,get,shown,click,changes,root,host=H.setup(r,m)\\nassert(click('eventView/option1'));assert(click('eventView/option1'))\",\n    \"after\": \"local H=dofile('tests/helpers/act2_event_ui.lua')\\nfor _,variant in ipairs({'host','root','reparent-render','nested-host-swap','host-reparent','host-root-swap','host-panel-reparent','reentrant-render'})do\\nlocal r,m=H.fixture('match_game');local ui,get,shown,click,changes,root,host=H.setup(r,m)\\nassert(click('eventView/option1'));assert(click('eventView/option1'))\"\n   },\n   {\n    \"at\": 7,\n    \"before\": \"local before=H.snapshot(r);local n=#r.deck\\nlocal panel=root:GetChild('pickerView')\\nif variant=='host'then host.children.nodePanel=H.control({name='nodePanel',children={}},host)\\nelseif variant=='root'then ui.root={}\",\n    \"after\": \"local before=H.snapshot(r);local n=#r.deck\\nlocal panel=root:GetChild('pickerView')\\nif variant=='reentrant-render'then\\n local original=root.GetChild\\n local reentered=0\\n root.GetChild=function(owner,name)\\n  local child=original(owner,name)\\n  if name=='pickerView'then\\n   root.GetChild=original;reentered=reentered+1;ui:render()\\n  end\\n  return child\\n end\\n ui:update(2);H.eq(reentered,1);H.same(r,before)\\n ui:update(2);H.eq(#r.deck,n+1);H.eq(r.nodeFlow.event.attemptsLeft,4)\\n ui:update(2);H.eq(#r.deck,n+1);H.eq(r.nodeFlow.event.attemptsLeft,4)\\n goto finished\\nend\\nif variant=='host'then host.children.nodePanel=H.control({name='nodePanel',children={}},host)\\nelseif variant=='root'then ui.root={}\"\n   },\n   {\n    \"at\": 52,\n    \"before\": \"ui:render();ui:update(2);H.eq(#r.deck,n+1);H.eq(r.nodeFlow.event.attemptsLeft,4)\\nui:update(2);H.eq(#r.deck,n+1)\\nend\\nprint('MATCH_TIMER_HOST_PASS')\",\n    \"after\": \"ui:render();ui:update(2);H.eq(#r.deck,n+1);H.eq(r.nodeFlow.event.attemptsLeft,4)\\nui:update(2);H.eq(#r.deck,n+1)\\n::finished::\\nend\\nprint('MATCH_TIMER_HOST_PASS')\"\n   }\n  ]\n }\n]);\nexport function assertCurrentMatchTimerSource(path,raw){\n const row=matchTimerBackflow.find(owner=>owner.path===path);\n if(row)assert.notEqual(beforeReleaseInventoryReplayTest(path,raw,row),raw,'fresh current production owner: '+path);\n}\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n for(const row of matchTimerBackflow)raw=beforeReleaseInventoryReplayTest(path,raw,row);\n raw=beforeHotfixShopHover(path,beforeHotfixNeowRender(path,raw));\n raw=beforeStableBattleBackflow(path,raw);"
  }
 ]
});
const matchTimerSelectionContinuation=Object.freeze({
 "path": "tests/helpers/reviewed-selection-current-source.mjs",
 "beforeSha256": "1f49475f914f2a4005fcaeb0300bd28a1e3882b70e798ba81add9e18833288c8",
 "beforeBlob": "83f39b5fa3b127c30cc62f5816cda9794e86795f",
 "afterSha256": "4d3a3e18cc52afeec9250b605e1767342fbdb3f1018cc1a3dc421b95982cb99d",
 "afterBlob": "aa6e564508eff0fa7ce1291d42eb64ce75de74b9",
 "hunks": [
  {
   "at": 0,
   "before": "import {removeMapOwnerFromHistoricalInventory} from './boss-map-scroll-source.mjs';\nimport assert from 'node:assert/strict';\nimport {readFileSync} from 'node:fs';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';",
   "after": "import {removeMapOwnerFromHistoricalInventory} from './boss-map-scroll-source.mjs';\nimport assert from 'node:assert/strict';\nimport {assertCurrentMatchTimerSource} from './release-closure-fixture-source.mjs';\nimport {readFileSync} from 'node:fs';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';"
  },
  {
   "at": 69,
   "before": "// known current owners here and reread each one whenever that closure asks.\nexport function reviewedSelectionRead(read=readFileSync){\n read=readCurrentNeowSource(read);\n const readRuntime=(path,...args)=>{",
   "after": "// known current owners here and reread each one whenever that closure asks.\nexport function reviewedSelectionRead(read=readFileSync){\n const readOriginal=read;\n read=(path,...args)=>{\n  const raw=readOriginal(path,...args);\n  assertCurrentMatchTimerSource(path,raw);\n  return raw;\n };\n read=readCurrentNeowSource(read);\n const readRuntime=(path,...args)=>{"
  }
 ]
});
const cardReadingReplayContinuations=Object.freeze([
 {
  "path": "tests/helpers/release-enemy-clearance-source.mjs",
  "beforeSha256": "61b23c449befef5b41dee55e282eecea4d1992403aa300e0aad8a0e03120ce22",
  "beforeBlob": "0b339a595d9f737904c32239de261d29ef7683f8",
  "afterSha256": "41172e56cab132ab1674bbc5d2eb22cc9320443a11a5b6345eebefda7c4af025",
  "afterBlob": "ec811ec8e6b5d3f4842db62e5a80412f595a9489",
  "hunks": [
   {
    "at": 4,
    "before": "import {beforeHotfixHandFocusSource,hotfixHandFocusIdentity} from './hotfix-hand-focus-source.mjs';",
    "after": "import {beforeHotfixCardReadingSource,hotfixCardReadingIdentity} from './hotfix-card-reading-source.mjs';\nimport {beforeHotfixHandFocusSource,hotfixHandFocusIdentity} from './hotfix-hand-focus-source.mjs';"
   },
   {
    "at": 525,
    "before": " const handFocus=hotfixHandFocusIdentity(path,source);\n if(handFocus)return handFocus;",
    "after": " const hotfix=hotfixCardReadingIdentity(path,source)??hotfixHandFocusIdentity(path,source);\n if(hotfix)return hotfix;"
   },
   {
    "at": 533,
    "before": " source=beforeHotfixHandFocusSource(path,source);",
    "after": " source=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,source));"
   },
   {
    "at": 743,
    "before": " raw=beforeHotfixHandFocusSource(path,raw);",
    "after": " raw=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,raw));"
   }
  ]
 },
 {
  "path": "tests/helpers/reviewed-selection-current-source.mjs",
  "beforeSha256": "4d3a3e18cc52afeec9250b605e1767342fbdb3f1018cc1a3dc421b95982cb99d",
  "beforeBlob": "aa6e564508eff0fa7ce1291d42eb64ce75de74b9",
  "afterSha256": "0464404dd4fd7ef099e272e8b5bba8683125dd73297db94eee5e60e753b3ffc3",
  "afterBlob": "48dc73946119b14dc5d7710bb3ae0dd01c4af3af",
  "hunks": [
   {
    "at": 15,
    "before": "import {beforeHotfixHandFocusSource,hotfixHandFocusPriorSha256} from './hotfix-hand-focus-source.mjs';",
    "after": "import {beforeHotfixCardReadingSource,hotfixCardReadingOwns} from './hotfix-card-reading-source.mjs';\nimport {beforeHotfixHandFocusSource,hotfixHandFocusPriorSha256} from './hotfix-hand-focus-source.mjs';"
   },
   {
    "at": 81,
    "before": "  const source=beforeHotfixHandFocusSource(path,raw);\n  if(hotfixHandFocusPriorSha256(path))assert.notEqual(source,raw,'fresh current production owner: '+path);",
    "after": "  const reading=beforeHotfixCardReadingSource(path,raw);\n  if(hotfixCardReadingOwns(path))assert.notEqual(reading,raw,'fresh current production owner: '+path);\n  const source=beforeHotfixHandFocusSource(path,reading);\n  if(hotfixHandFocusPriorSha256(path))assert.notEqual(source,reading,'fresh current production owner: '+path);"
   }
  ]
 },
 {
  "path": "tests/helpers/ui-selection-current-source.mjs",
  "beforeSha256": "224b2a25e1acd85aaba9cff9fe7f5964f84dd8021b7f68bdad115ec9aab9910b",
  "beforeBlob": "4ca5bf53ad1db7f56374f1c0806a431537b80201",
  "afterSha256": "1afe10e5b3cb294274ecf795441f95b83b443448e73379d7ecff883614c59b08",
  "afterBlob": "f1ce04cc0653f58323c9c6a14196e08cd7ec2d2f",
  "hunks": [
   {
    "at": 9,
    "before": "",
    "after": "import {assertHotfixCardReadingCurrent} from './hotfix-card-reading-source.mjs';\n"
   },
   {
    "at": 905,
    "before": " const readCurrent=(path,encoding)=>project(path,assertHotfixPortraitFeedbackCurrent(path,read(path,encoding)));",
    "after": " const readCurrent=(path,encoding)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,encoding));\n  return project(path,assertHotfixCardReadingCurrent(path,raw));\n };"
   }
  ]
 }
]);

const shopChoiceOwnershipReplay=Object.freeze({
 "path": "tests/helpers/hotfix-node-destroy-source.mjs",
 "beforeSha256": "0edbab94bd1c76e18a52fda3b828680f6d36ef89cec0f7d5dc03a7a545c9031c",
 "beforeBlob": "599a91be912ab210755df031a5ccd7f5697785e0",
 "afterSha256": "fe3bc0227634455a3e84980b631090702d1d1105087a384a19d15dca2838486b",
 "afterBlob": "aa1f948d2be48de83a65a974b8f72f76ab9e479c",
 "hunks": [
  {
   "at": 546,
   "before": "\nfunction beforeCurrentNodePointer(path,raw){",
   "after": "\n// Prior Node/shop receipts predate the relic backdrop Buy ownership check.\nconst relicBackdropReceipts=Object.freeze({\n \"src/lua/abyss_node_ui_input.lua\": {\n  \"path\": \"src/lua/abyss_node_ui_input.lua\",\n  \"beforeSha256\": \"ca9b9870e822e9b535228d30cc85b39a4b247b5ef5a646537b421e0c7ec74534\",\n  \"beforeBlob\": \"7bc01d57c0cb1c7b87fa3ba711170de98b30d393\",\n  \"afterSha256\": \"1b71b033ef210cffb31ab757dd5e04e9b5ebdfdcdaba7bfbba4293af0af386fc\",\n  \"afterBlob\": \"95d27b85defc472a2533aae11aa4be9d1ea551a1\",\n  \"hunks\": [\n   {\n    \"at\": 147,\n    \"before\": \"            if not ctx.nativeAlive(hit) then return false end\\n            ctx.shopSelection.foregroundClick(event)\",\n    \"after\": \"            if not ctx.nativeAlive(hit) then return false end\\n            if name=='confirm' and ctx.self.shopOpen and ctx.self.mode=='main'\\n                and ctx.options.touchScreen and ctx.options.touchScreen()==true\\n                and ctx.shopSelection.ownsOutsideRelicTouch(event) then return false,'stale_action' end\\n            ctx.shopSelection.foregroundClick(event)\"\n   }\n  ]\n },\n \"src/lua/abyss_shop_selection.lua\": {\n  \"path\": \"src/lua/abyss_shop_selection.lua\",\n  \"beforeSha256\": \"c0d42caa7da2f28dc6b9628d1046f9cdd1a2966f7693306aee6b5d500ccec508\",\n  \"beforeBlob\": \"84eeaa59e3046d0b665ec51bb5b769c345ea01bb\",\n  \"afterSha256\": \"206ea808bf9172fcb6b6bb385ca1bcea1431cdfee40ee9bd445379b18daab9fa\",\n  \"afterBlob\": \"a7dea5a6f1cd155c9651cc7f5e19578f530ef1ea\",\n  \"hunks\": [\n   {\n    \"at\": 9,\n    \"before\": \"    local active,foreground,released,observed={},{},nil,false\\n    local noTouch={}\",\n    \"after\": \"    local active,foreground,released,observed={},{},nil,false\\n    local relicTouches,relicFlow={},nil\\n    local noTouch={}\"\n   },\n   {\n    \"at\": 17,\n    \"before\": \"    local function matches(token,event) return token and token.touch==(event and event.touchId) end\\n    local function cancel(event)\",\n    \"after\": \"    local function matches(token,event) return token and token.touch==(event and event.touchId) end\\n    local function sameRelicShop()\\n        return relicFlow and owner.run and owner.run.nodeFlow==relicFlow and not relicFlow.complete\\n    end\\n    local function cancel(event)\"\n   },\n   {\n    \"at\": 25,\n    \"before\": \"    end\\n    state.resetOutside=function() active,foreground,released={},{},nil end\\n    state.foregroundDown=function(event)\\n        observed=true\\n        foreground[key(event)]=true;cancel(event)\",\n    \"after\": \"    end\\n    state.resetOutside=function()\\n        active,foreground,released={},{},nil\\n        if relicFlow and not sameRelicShop() then relicTouches,relicFlow={},nil end\\n    end\\n    state.ownsOutsideRelicTouch=function(event)\\n        local touch=event and event.touchId\\n        return touch~=nil and sameRelicShop() and relicTouches[touch]==true\\n    end\\n    state.foregroundDown=function(event)\\n        observed=true\\n        relicTouches[key(event)]=nil\\n        foreground[key(event)]=true;cancel(event)\"\n   },\n   {\n    \"at\": 53,\n    \"before\": \"            observed=true\\n            if foreground[key(event)] then return true end\",\n    \"after\": \"            observed=true\\n            relicTouches[key(event)]=nil\\n            if foreground[key(event)] then return true end\"\n   },\n   {\n    \"at\": 57,\n    \"before\": \"            local token={selection=state.selected,touch=event and event.touchId}\\n            if not ready(token) then token.selection=nil end\\n            active[key(event)]=token\",\n    \"after\": \"            local token={selection=state.selected,touch=event and event.touchId}\\n            if not ready(token) then token.selection=nil\\n            elseif token.touch~=nil and token.selection.category=='relics' then\\n                -- Quote changes, cancellation and read-only covers still belong to this shop.\\n                if not sameRelicShop() then relicTouches,relicFlow={},token.selection.flow end\\n                relicTouches[token.touch]=true\\n            end\\n            active[key(event)]=token\"\n   },\n   {\n    \"at\": 175,\n    \"before\": \"            local prior=owner.actions[key]\\n            local invoke,observe=callbacks(key,quote.identity)\\n            action(key,prior.enabled,invoke,prior.reason,prior.poor,prior.observe and observe)\\n        end\",\n    \"after\": \"            local prior=owner.actions[key]\\n            local invoke,ownsQuote=callbacks(key,quote.identity)\\n            action(key,prior.enabled,invoke,prior.reason,prior.poor,prior.observe and ownsQuote)\\n        end\"\n   }\n  ]\n }\n});\nexport function beforeShopRelicBackdrop(path,raw){\n return restoreNodeSource(path,raw,Object.hasOwn(relicBackdropReceipts,path)?relicBackdropReceipts[path]:undefined);\n}\n\nfunction beforeCurrentNodePointer(path,raw){"
  },
  {
   "at": 612,
   "before": " raw=beforeHotfixChoiceOwnership(path,raw);\n const beforePointer=beforeCurrentNodePointer(path,raw);\n const mobile=beforeHotfixMobileShop(path,beforePointer);",
   "after": " raw=beforeHotfixChoiceOwnership(path,raw);\n const beforePointer=beforeCurrentNodePointer(path,beforeShopRelicBackdrop(path,raw));\n const mobile=beforeHotfixMobileShop(path,beforePointer);"
  },
  {
   "at": 621,
   "before": "  if(!path.startsWith('src/lua/'))return raw;\n  const beforePointer=beforeCurrentNodePointer(path,raw);\n  if(Object.hasOwn(pointerReceipts,path))assert.notStrictEqual(beforePointer,raw,'fresh current production owner: '+path+' (reused pointer source)');\n  const current=beforeHotfixMobileShop(path,beforePointer);",
   "after": "  if(!path.startsWith('src/lua/'))return raw;\n  const beforeBackdrop=beforeShopRelicBackdrop(path,raw);\n  if(Object.hasOwn(relicBackdropReceipts,path))assert.notStrictEqual(beforeBackdrop,raw,'fresh current production owner: '+path+' (relic backdrop)');\n  const beforePointer=beforeCurrentNodePointer(path,beforeBackdrop);\n  if(Object.hasOwn(pointerReceipts,path))assert.notStrictEqual(beforePointer,beforeBackdrop,'fresh current production owner: '+path+' (reused pointer source)');\n  const current=beforeHotfixMobileShop(path,beforePointer);"
  }
 ]
});

const relicBackdropReplayContinuation=Object.freeze({
 "path": "tests/helpers/hotfix-node-destroy-source.mjs",
 "beforeSha256": "9732a361a8314ab89b9e88b251e0e984cac521158dea6cdc64a4bc374be3effd",
 "beforeBlob": "cc318f4a829df21ce297569603f3575d36b991ae",
 "afterSha256": "de5ad5b2cc2375723987ca5a056ca6eeb1729a733a0d69277defeb0cb1682533",
 "afterBlob": "b50cb7b8b0a2c2b77610338b71242d355537943c",
 "hunks": [
  {
   "at": 545,
   "before": "\nfunction beforeCurrentNodePointer(path,raw){",
   "after": "\n// Prior Node/shop receipts predate the relic backdrop Buy ownership check.\nconst relicBackdropReceipts=Object.freeze({\n \"src/lua/abyss_node_ui_input.lua\": {\n  \"path\": \"src/lua/abyss_node_ui_input.lua\",\n  \"beforeSha256\": \"ca9b9870e822e9b535228d30cc85b39a4b247b5ef5a646537b421e0c7ec74534\",\n  \"beforeBlob\": \"7bc01d57c0cb1c7b87fa3ba711170de98b30d393\",\n  \"afterSha256\": \"1b71b033ef210cffb31ab757dd5e04e9b5ebdfdcdaba7bfbba4293af0af386fc\",\n  \"afterBlob\": \"95d27b85defc472a2533aae11aa4be9d1ea551a1\",\n  \"hunks\": [\n   {\n    \"at\": 147,\n    \"before\": \"            if not ctx.nativeAlive(hit) then return false end\\n            ctx.shopSelection.foregroundClick(event)\",\n    \"after\": \"            if not ctx.nativeAlive(hit) then return false end\\n            if name=='confirm' and ctx.self.shopOpen and ctx.self.mode=='main'\\n                and ctx.options.touchScreen and ctx.options.touchScreen()==true\\n                and ctx.shopSelection.ownsOutsideRelicTouch(event) then return false,'stale_action' end\\n            ctx.shopSelection.foregroundClick(event)\"\n   }\n  ]\n },\n \"src/lua/abyss_shop_selection.lua\": {\n  \"path\": \"src/lua/abyss_shop_selection.lua\",\n  \"beforeSha256\": \"c0d42caa7da2f28dc6b9628d1046f9cdd1a2966f7693306aee6b5d500ccec508\",\n  \"beforeBlob\": \"84eeaa59e3046d0b665ec51bb5b769c345ea01bb\",\n  \"afterSha256\": \"206ea808bf9172fcb6b6bb385ca1bcea1431cdfee40ee9bd445379b18daab9fa\",\n  \"afterBlob\": \"a7dea5a6f1cd155c9651cc7f5e19578f530ef1ea\",\n  \"hunks\": [\n   {\n    \"at\": 9,\n    \"before\": \"    local active,foreground,released,observed={},{},nil,false\\n    local noTouch={}\",\n    \"after\": \"    local active,foreground,released,observed={},{},nil,false\\n    local relicTouches,relicFlow={},nil\\n    local noTouch={}\"\n   },\n   {\n    \"at\": 17,\n    \"before\": \"    local function matches(token,event) return token and token.touch==(event and event.touchId) end\\n    local function cancel(event)\",\n    \"after\": \"    local function matches(token,event) return token and token.touch==(event and event.touchId) end\\n    local function sameRelicShop()\\n        return relicFlow and owner.run and owner.run.nodeFlow==relicFlow and not relicFlow.complete\\n    end\\n    local function cancel(event)\"\n   },\n   {\n    \"at\": 25,\n    \"before\": \"    end\\n    state.resetOutside=function() active,foreground,released={},{},nil end\\n    state.foregroundDown=function(event)\\n        observed=true\\n        foreground[key(event)]=true;cancel(event)\",\n    \"after\": \"    end\\n    state.resetOutside=function()\\n        active,foreground,released={},{},nil\\n        if relicFlow and not sameRelicShop() then relicTouches,relicFlow={},nil end\\n    end\\n    state.ownsOutsideRelicTouch=function(event)\\n        local touch=event and event.touchId\\n        return touch~=nil and sameRelicShop() and relicTouches[touch]==true\\n    end\\n    state.foregroundDown=function(event)\\n        observed=true\\n        relicTouches[key(event)]=nil\\n        foreground[key(event)]=true;cancel(event)\"\n   },\n   {\n    \"at\": 53,\n    \"before\": \"            observed=true\\n            if foreground[key(event)] then return true end\",\n    \"after\": \"            observed=true\\n            relicTouches[key(event)]=nil\\n            if foreground[key(event)] then return true end\"\n   },\n   {\n    \"at\": 57,\n    \"before\": \"            local token={selection=state.selected,touch=event and event.touchId}\\n            if not ready(token) then token.selection=nil end\\n            active[key(event)]=token\",\n    \"after\": \"            local token={selection=state.selected,touch=event and event.touchId}\\n            if not ready(token) then token.selection=nil\\n            elseif token.touch~=nil and token.selection.category=='relics' then\\n                -- Quote changes, cancellation and read-only covers still belong to this shop.\\n                if not sameRelicShop() then relicTouches,relicFlow={},token.selection.flow end\\n                relicTouches[token.touch]=true\\n            end\\n            active[key(event)]=token\"\n   },\n   {\n    \"at\": 175,\n    \"before\": \"            local prior=owner.actions[key]\\n            local invoke,observe=callbacks(key,quote.identity)\\n            action(key,prior.enabled,invoke,prior.reason,prior.poor,prior.observe and observe)\\n        end\",\n    \"after\": \"            local prior=owner.actions[key]\\n            local invoke,ownsQuote=callbacks(key,quote.identity)\\n            action(key,prior.enabled,invoke,prior.reason,prior.poor,prior.observe and ownsQuote)\\n        end\"\n   }\n  ]\n }\n});\nexport function beforeShopRelicBackdrop(path,raw){\n return restoreNodeSource(path,raw,Object.hasOwn(relicBackdropReceipts,path)?relicBackdropReceipts[path]:undefined);\n}\n\nfunction beforeCurrentNodePointer(path,raw){"
  },
  {
   "at": 610,
   "before": "export function beforeHotfixNodeDestroy(path,raw){\n const beforePointer=beforeCurrentNodePointer(path,raw);\n const mobile=beforeHotfixMobileShop(path,beforePointer);",
   "after": "export function beforeHotfixNodeDestroy(path,raw){\n const beforePointer=beforeCurrentNodePointer(path,beforeShopRelicBackdrop(path,raw));\n const mobile=beforeHotfixMobileShop(path,beforePointer);"
  },
  {
   "at": 619,
   "before": "  if(!path.startsWith('src/lua/'))return raw;\n  const beforePointer=beforeCurrentNodePointer(path,raw);\n  if(Object.hasOwn(pointerReceipts,path))assert.notStrictEqual(beforePointer,raw,'fresh current production owner: '+path+' (reused pointer source)');\n  const current=beforeHotfixMobileShop(path,beforePointer);",
   "after": "  if(!path.startsWith('src/lua/'))return raw;\n  const beforeBackdrop=beforeShopRelicBackdrop(path,raw);\n  if(Object.hasOwn(relicBackdropReceipts,path))assert.notStrictEqual(beforeBackdrop,raw,'fresh current production owner: '+path+' (relic backdrop)');\n  const beforePointer=beforeCurrentNodePointer(path,beforeBackdrop);\n  if(Object.hasOwn(pointerReceipts,path))assert.notStrictEqual(beforePointer,beforeBackdrop,'fresh current production owner: '+path+' (reused pointer source)');\n  const current=beforeHotfixMobileShop(path,beforePointer);"
  }
 ]
});

const nodePointerReplayContinuation=Object.freeze({
 "path": "tests/helpers/hotfix-node-destroy-source.mjs",
 "beforeSha256": "b995818d5e17a0ccb5484b37206c7b75eb5e6ac99ce4ded86910c9798148f2f8",
 "beforeBlob": "b0ee88a4c04b3aa626d8dd4e9d83455cf4a6e4d1",
 "afterSha256": "9732a361a8314ab89b9e88b251e0e984cac521158dea6cdc64a4bc374be3effd",
 "afterBlob": "cc318f4a829df21ce297569603f3575d36b991ae",
 "hunks": [
  {
   "at": 450,
   "before": "\nfunction restoreNodeSource(path,raw,row){",
   "after": "\n// #1154 adds terminal pointer ownership to the existing native teardown.\nconst pointerReceipts=Object.freeze({\n \"src/lua/abyss_node_ui_feedback.lua\": {\n  \"path\": \"src/lua/abyss_node_ui_feedback.lua\",\n  \"beforeSha256\": \"c87986f3b68118e912a6966a8c632b096473fc6dca4003faa9a9cea090ec866f\",\n  \"beforeBlob\": \"e53f5f4dbf55c8904c89477bf7ebd3be76c8d57d\",\n  \"afterSha256\": \"251b4c96ebeed00c3334120cff27598e42953eae5d328dd7778ab42200cf0eed\",\n  \"afterBlob\": \"0b63e6ef3b59d229aebe0d159ebbc02e8aa1fa53\",\n  \"hunks\": [\n   {\n    \"at\": 259,\n    \"before\": \"    local function clearGestures()\\n        ctx.buttonHover,ctx.buttonPress,ctx.swipe,ctx.swallow=nil,nil,nil,nil\\n        ctx.self.inspectPress=nil\\n        for _,input in pairs(ctx.buttonInputs)do input.active,input.released={},nil end\\n    end\",\n    \"after\": \"    local function clearGestures()\\n        ctx.buttonHover,ctx.hoverTouch,ctx.buttonPress,ctx.swipe,ctx.swallow=nil,nil,nil,nil,nil\\n        ctx.self.inspectPress=nil\\n        for _,input in pairs(ctx.buttonInputs)do input.active,input.released,input.enteredTouch={},nil,nil end\\n    end\"\n   },\n   {\n    \"at\": 267,\n    \"before\": \"        buttonLooks={}\\n        ctx.buttonInputs,ctx.actionInputs,ctx.dispatch={},{},{}\\n        ctx.rewardDetail.records,ctx.rewardDetail.held,ctx.rewardDetail.swallow={},nil,nil\",\n    \"after\": \"        buttonLooks={}\\n        ctx.buttonInputs,ctx.actionInputs,ctx.pointerInputs,ctx.dispatch={},{},{},{}\\n        ctx.rewardDetail.records,ctx.rewardDetail.held,ctx.rewardDetail.swallow={},nil,nil\"\n   }\n  ]\n },\n \"src/lua/abyss_node_ui_input.lua\": {\n  \"path\": \"src/lua/abyss_node_ui_input.lua\",\n  \"beforeSha256\": \"de1a4a3ae4acd0ac21f798823ae04a7385670c536f82227cc0a002f15db732a9\",\n  \"beforeBlob\": \"21867371de6e83a46602ba07eb4bf40c1d0b3942\",\n  \"afterSha256\": \"ca9b9870e822e9b535228d30cc85b39a4b247b5ef5a646537b421e0c7ec74534\",\n  \"afterBlob\": \"7bc01d57c0cb1c7b87fa3ba711170de98b30d393\",\n  \"hunks\": [\n   {\n    \"at\": 6,\n    \"before\": \"local M = {}\\n\",\n    \"after\": \"local M = {}\\n\\nlocal noTouch = {} -- hosts without touch IDs still own one pointer sequence\\nlocal function touchKey(event) return event and event.touchId or noTouch end\\n\\nlocal function ownsCrossControlUp(ctx,event)\\n    -- The row can still own the swipe after leaving the source button.\\n    if ctx.swipe and ctx.swipe.touch==(event and event.touchId) then return true end\\n    local touch=touchKey(event)\\n    for _,input in pairs(ctx.buttonInputs) do\\n        if input.active[touch] then return true end\\n    end\\n    return false\\nend\\n\\nlocal function ownsTerminalInput(ctx,hit,kind,event)\\n    if kind~=ctx.cursor.CursorUp and kind~=ctx.cursor.CursorExit then return true end\\n    local input=ctx.pointerInputs[hit]\\n    if not input then return true end\\n    local touch=touchKey(event)\\n    if input.active[touch] then return true end\\n    if kind==ctx.cursor.CursorUp then return ownsCrossControlUp(ctx,event) end\\n    return input.enteredTouch==touch or ctx.buttonHover==input.box and ctx.hoverTouch==touch\\n        or input.released and input.released.touch==(event and event.touchId)\\nend\\n\"\n   },\n   {\n    \"at\": 69,\n    \"before\": \"    ctx.dispatch = setmetatable({}, {__mode='k'})\\n\",\n    \"after\": \"    ctx.dispatch = setmetatable({}, {__mode='k'})\\n    ctx.pointerInputs = setmetatable({}, {__mode='k'})\\n\"\n   },\n   {\n    \"at\": 79,\n    \"before\": \"            hit:AddCursorEventListener(event,function(e)\\n                for _,callback in ipairs(list)do\",\n    \"after\": \"            hit:AddCursorEventListener(event,function(e)\\n                -- Check the owning pointer before reading the reused native controls.\\n                if not ownsTerminalInput(ctx,hit,event,e) then return end\\n                for _,callback in ipairs(list)do\"\n   },\n   {\n    \"at\": 189,\n    \"before\": \"                    -- history of touch IDs. Render/hide and terminal events clear them.\\n                    input = {active={}}\\n                    ctx.buttonInputs[box] = input\\n                    local noTouch = {} -- supports a complete pointer sequence without IDs\\n                    local function touchKey(event) return event and event.touchId or noTouch end\\n                    local function cancelInput(event)\",\n    \"after\": \"                    -- history of touch IDs. Render/hide and terminal events clear them.\\n                    input = {active={},box=box}\\n                    ctx.buttonInputs[box],ctx.pointerInputs[hit] = input,input\\n                    local function cancelInput(event)\"\n   },\n   {\n    \"at\": 223,\n    \"before\": \"                        ctx.buttonPress = nil\\n                        if not available() then ctx.buttonHover = nil end\\n                        ctx.paintButton(box)\\n                    end\\n                    ctx.listen(hit, ctx.cursor.CursorEnter, function()\\n                        if not available() or ctx.buttonPress and ctx.buttonPress.box ~= box then return end\\n                        local previous = ctx.buttonHover\\n                        ctx.buttonHover = box\\n                        if previous and previous ~= box then ctx.paintButton(previous) end\",\n    \"after\": \"                        ctx.buttonPress = nil\\n                        if not available() then ctx.buttonHover,ctx.hoverTouch=nil,nil end\\n                        ctx.paintButton(box)\\n                    end\\n                    ctx.listen(hit, ctx.cursor.CursorEnter, function(event)\\n                        input.enteredTouch=touchKey(event)\\n                        if not available() or ctx.buttonPress and not owned(event) then return end\\n                        local previous = ctx.buttonHover\\n                        ctx.buttonHover,ctx.hoverTouch=box,input.enteredTouch\\n                        if previous and previous ~= box then ctx.paintButton(previous) end\"\n   },\n   {\n    \"at\": 247,\n    \"before\": \"                        cancelInput(event)\\n                        if ctx.buttonPress and not owned(event) then return end\\n                        if ctx.buttonHover == box then ctx.buttonHover = nil end\\n                        if owned(event) then ctx.buttonPress = nil end\",\n    \"after\": \"                        cancelInput(event)\\n                        local touch=touchKey(event)\\n                        if input.enteredTouch==touch then input.enteredTouch=nil end\\n                        if ctx.buttonPress and not owned(event) then return end\\n                        if ctx.buttonHover==box and ctx.hoverTouch==touch then ctx.buttonHover,ctx.hoverTouch=nil,nil end\\n                        if owned(event) then ctx.buttonPress = nil end\"\n   },\n   {\n    \"at\": 265,\n    \"before\": \"                        if not owned(event) then return end\\n                        ctx.buttonPress, ctx.buttonHover = nil, nil\\n                        ctx.paintButton(box)\",\n    \"after\": \"                        if not owned(event) then return end\\n                        ctx.buttonPress,ctx.buttonHover,ctx.hoverTouch,input.enteredTouch=nil,nil,nil,nil\\n                        ctx.paintButton(box)\"\n   }\n  ]\n },\n \"tests/node-ui-layout.test.mjs\": {\n  \"path\": \"tests/node-ui-layout.test.mjs\",\n  \"beforeSha256\": \"40227b706247871db29e9b0b5c77877f3fd2976e096c6218b96c0b150dba4e59\",\n  \"beforeBlob\": \"e1b8934f77b3e64fc6040725e85b8d761fcc0f34\",\n  \"afterSha256\": \"4f66319c9e4e39ce13b19a7d8731c86165b00130718308023e307fe64d5c85f6\",\n  \"afterBlob\": \"86dddeeeccd55a6c259fa80240fc3d8853e62ad9\",\n  \"hunks\": [\n   {\n    \"at\": 12,\n    \"before\": \" assert.match(result.stdout,/AUD15_NODE_REENTRY_PASS/);\\n});\",\n    \"after\": \" assert.match(result.stdout,/AUD15_NODE_REENTRY_PASS/);\\n});\\n\\ntest('reused node controls discard old terminal touches and retain current swipes',()=> {\\n const result=runLua('tests/lua/support/hotfix_aud15_reused_pointer.lua');\\n assert.equal(result.status,0,result.stdout+result.stderr);\\n assert.match(result.stdout,/AUD15_REUSED_NODE_POINTER_PASS/);\\n assert.match(result.stdout,/AUD15_CURRENT_CROSS_CELL_SWIPE_PASS/);\\n});\"\n   }\n  ]\n }\n});\n\nfunction restoreNodeSource(path,raw,row){"
  },
  {
   "at": 545,
   "before": "\nexport function beforeHotfixNodeDestroy(path,raw){\n const mobile=beforeHotfixMobileShop(path,raw);\n return restoreNodeSource(path,mobile,Object.hasOwn(receipts,path)?receipts[path]:undefined);",
   "after": "\nfunction beforeCurrentNodePointer(path,raw){\n return restoreNodeSource(path,raw,Object.hasOwn(pointerReceipts,path)?pointerReceipts[path]:undefined);\n}\n\nexport function beforeHotfixNodeDestroy(path,raw){\n const beforePointer=beforeCurrentNodePointer(path,raw);\n const mobile=beforeHotfixMobileShop(path,beforePointer);\n return restoreNodeSource(path,mobile,Object.hasOwn(receipts,path)?receipts[path]:undefined);"
  },
  {
   "at": 559,
   "before": "  if(!path.startsWith('src/lua/'))return raw;\n  const current=beforeHotfixMobileShop(path,raw);\n  if(Object.hasOwn(mobileShopReceipts,path))\n   assert.notStrictEqual(current,raw,'fresh current production owner: '+path+' (mobile shop)');\n  if(!Object.hasOwn(receipts,path))return current;",
   "after": "  if(!path.startsWith('src/lua/'))return raw;\n  const beforePointer=beforeCurrentNodePointer(path,raw);\n  if(Object.hasOwn(pointerReceipts,path))assert.notStrictEqual(beforePointer,raw,'fresh current production owner: '+path+' (reused pointer source)');\n  const current=beforeHotfixMobileShop(path,beforePointer);\n  if(Object.hasOwn(mobileShopReceipts,path))\n   assert.notStrictEqual(current,beforePointer,'fresh current production owner: '+path+' (mobile shop)');\n  if(!Object.hasOwn(receipts,path))return current;"
  }
 ]
});

const nodeDestroyReplayContinuations=Object.freeze([
 {
  "path": "tests/helpers/release-closure-fixture-source.mjs",
  "beforeSha256": "98be527e12cff440da70614239647b355aa8b93a82d0323c42291286a1dcd7be",
  "beforeBlob": "a965595e3778b89ac8a9bb0e98a00030e7abdfe0",
  "afterSha256": "89e5cfe12596715c911218402fa1ce07548f17534f16e79f9593a5ec6c90198d",
  "afterBlob": "9dda7e50e6771993fdc34d0577d12d84e06b1f50",
  "hunks": [
   {
    "at": 0,
    "before": "import assert from 'node:assert/strict';",
    "after": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport assert from 'node:assert/strict';"
   },
   {
    "at": 2600,
    "before": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixFeedbackPublication(path,raw);",
    "after": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixNodeDestroy(path,raw);\n raw=beforeHotfixFeedbackPublication(path,raw);"
   }
  ]
 },
 {
  "path": "tests/helpers/release-entrance-owner-source.mjs",
  "beforeSha256": "98b8369fb8724d2a512bf76cafae8a1d32a5a885e5f0262401f9f8193e601154",
  "beforeBlob": "c66e54d79372f69798ec463d3801848097931a2f",
  "afterSha256": "dc5728bf11fa0a157aa864d3a29b78bda988024cc13fc6c69b0fec1ebaf7518f",
  "afterBlob": "89e42ef721b65de6a11c3fa1a0a612d354f14e93",
  "hunks": [
   {
    "at": 0,
    "before": "import assert from 'node:assert/strict';",
    "after": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport assert from 'node:assert/strict';"
   },
   {
    "at": 109,
    "before": "function entranceSource(path,raw){\n const text=beforeStsDetailSource(path,uniformText(raw));\n return path==='src/lua/abyss_traveler_portraits.lua'?beforeReleaseEnemyClearance(path,text):text;",
    "after": "function entranceSource(path,raw){\n const text=beforeStsDetailSource(path,uniformText(beforeHotfixNodeDestroy(path,raw)));\n return path==='src/lua/abyss_traveler_portraits.lua'?beforeReleaseEnemyClearance(path,text):text;"
   }
  ]
 },
 {
  "path": "tests/helpers/reviewed-selection-current-source.mjs",
  "beforeSha256": "ad8ec431fdd2bb7682847d2017b84713be998084f5bc7729e93539467071509d",
  "beforeBlob": "031928523289e681dd7f8f6e6ae7f02f89f95516",
  "afterSha256": "45894eaab59735f65157d0e6a29881a21d2ad6603cc471ac1871e1adac5c306d",
  "afterBlob": "4aac2ca34dbfc7ee1647a93dddfdafd4297641a4",
  "hunks": [
   {
    "at": 0,
    "before": "import {removeMapOwnerFromHistoricalInventory} from './boss-map-scroll-source.mjs';",
    "after": "import {readCurrentNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {removeMapOwnerFromHistoricalInventory} from './boss-map-scroll-source.mjs';"
   },
   {
    "at": 74,
    "before": "export function reviewedSelectionRead(read=readFileSync){\n const readOriginal=readCurrentRetirementSource(read);\n read=(path,...args)=>{",
    "after": "export function reviewedSelectionRead(read=readFileSync){\n const readOriginal=readCurrentRetirementSource(readCurrentNodeDestroy(read));\n read=(path,...args)=>{"
   }
  ]
 },
 {
  "path": "tests/helpers/ui-selection-current-source.mjs",
  "beforeSha256": "79cec7a62f06138a36446e7f1e280f16ef63202929c18921035eb4d61d84bb52",
  "beforeBlob": "18cfdae3ce53e9a57b9b6352437363e7d3aa96b3",
  "afterSha256": "e1b7edb6cab517ea15ba0111c1eace5d35addfafc81d25ed6fbc57ddb527a6a4",
  "afterBlob": "0d2ba8d38afb6b08f9154fd120d05da08b629c10",
  "hunks": [
   {
    "at": 0,
    "before": "import assert from 'node:assert/strict';",
    "after": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport assert from 'node:assert/strict';"
   },
   {
    "at": 900,
    "before": " if(path!==selectionNodeNoticePath)return raw;\n const source=beforeHotfixRetirementSource(path,decodedSelectionSource(raw));\n const prior=beforeReceipt(path,source,combinedNodeNotice);",
    "after": " if(path!==selectionNodeNoticePath)return raw;\n const source=beforeHotfixRetirementSource(path,beforeHotfixNodeDestroy(path,decodedSelectionSource(raw)));\n const prior=beforeReceipt(path,source,combinedNodeNotice);"
   }
  ]
 }
]);

const retirementReplayContinuations=Object.freeze([
 {
  "path": "tests/helpers/ui-selection-current-source.mjs",
  "beforeSha256": "1afe10e5b3cb294274ecf795441f95b83b443448e73379d7ecff883614c59b08",
  "beforeBlob": "f1ce04cc0653f58323c9c6a14196e08cd7ec2d2f",
  "afterSha256": "cd5abd75a858ea98e67388951f0d70983e57aa9cc6458894b6e94b4e99f812c9",
  "afterBlob": "e13c08ede6ae772a39404a39d0c2e65b98e444e1",
  "hunks": [
   {
    "at": 4,
    "before": "import {beforeNodeNoticeSource} from './reward-current-source.mjs';\nimport {checkedReleaseEntranceOwner} from './release-entrance-owner-source.mjs';",
    "after": "import {beforeNodeNoticeSource} from './reward-current-source.mjs';\nimport {beforeHotfixRetirementSource} from './hotfix-retirement-source.mjs';\nimport {checkedReleaseEntranceOwner} from './release-entrance-owner-source.mjs';"
   },
   {
    "at": 898,
    "before": " if(path!==selectionNodeNoticePath)return raw;\n const source=decodedSelectionSource(raw);\n const prior=beforeReceipt(path,source,combinedNodeNotice);",
    "after": " if(path!==selectionNodeNoticePath)return raw;\n const source=beforeHotfixRetirementSource(path,decodedSelectionSource(raw));\n const prior=beforeReceipt(path,source,combinedNodeNotice);"
   }
  ]
 },
 {
  "path": "tests/helpers/shop-deck-purchase-source.mjs",
  "beforeSha256": "11505a35f812f9632044724e91f94495455934ee67223f963e1c71c6d688716b",
  "beforeBlob": "576891a75fe8082dcf4f3a6c60c7b69be16159aa",
  "afterSha256": "131ec4d533869ec76ec01d12e819ad97987c7d781d25277e213d406dc16ce3aa",
  "afterBlob": "b015d64364a20c852bf719dad76c18e16aea6295",
  "hunks": [
   {
    "at": 2,
    "before": "import { restoreExactFixtureHunks } from './exact-fixture-hunks.mjs';\n",
    "after": "import { restoreExactFixtureHunks } from './exact-fixture-hunks.mjs';\nimport { beforeHotfixRetirementSource } from './hotfix-retirement-source.mjs';\n"
   },
   {
    "at": 36,
    "before": " if(path!==shopPurchaseOwner)return source;\n const lf=typeof source==='string'&&source.replaceAll('\\r\\n','\\n');",
    "after": " if(path!==shopPurchaseOwner)return source;\n source=beforeHotfixRetirementSource(path,source);\n const lf=typeof source==='string'&&source.replaceAll('\\r\\n','\\n');"
   }
  ]
 },
 {
  "path": "tests/helpers/ui-entrance-source.mjs",
  "beforeSha256": "134d5b8fa6f23226b47681a424fd7549660e61de033cec0f78cf5e48a6104935",
  "beforeBlob": "a042622b88a9db6d4aef0d05b8c08d57fbec3bf4",
  "afterSha256": "1eb2ae165df8b0f475738a887f23163e2fdc14137ba07dc62e3b7e34ff765de7",
  "afterBlob": "7b5cd314c788eb9aa31c9c1ed8cf1e5bbe1fdcd9",
  "hunks": [
   {
    "at": 12,
    "before": "import {beforeReleaseEntranceOwner,readReleaseEntrancePredecessor} from './release-entrance-owner-source.mjs';\n",
    "after": "import {beforeReleaseEntranceOwner,readReleaseEntrancePredecessor} from './release-entrance-owner-source.mjs';\nimport {beforeHotfixRetirementSource} from './hotfix-retirement-source.mjs';\n"
   },
   {
    "at": 48,
    "before": "function currentEntranceSource(path,source,expected){\n source=beforeReleaseEntranceOwner(path,source);",
    "after": "function currentEntranceSource(path,source,expected){\n source=beforeHotfixRetirementSource(path,source);\n source=beforeReleaseEntranceOwner(path,source);"
   }
  ]
 },
 {
  "path": "tests/helpers/reviewed-selection-current-source.mjs",
  "beforeSha256": "0464404dd4fd7ef099e272e8b5bba8683125dd73297db94eee5e60e753b3ffc3",
  "beforeBlob": "48dc73946119b14dc5d7710bb3ae0dd01c4af3af",
  "afterSha256": "68e1c3add9fadde0532743d3ea44a88fff37797dabdad99ca8011cc92ad212b3",
  "afterBlob": "ddff03c2db2be7868d7db7a41724ae76da315195",
  "hunks": [
   {
    "at": 12,
    "before": "import {readCurrentNeowSource} from './hotfix-neow-render-source.mjs';\nimport {beforeHotfixBgmResume,bgmResumeReceipt} from './hotfix-bgm-resume-source.mjs';",
    "after": "import {readCurrentNeowSource} from './hotfix-neow-render-source.mjs';\nimport {readCurrentRetirementSource} from './hotfix-retirement-source.mjs';\nimport {beforeHotfixBgmResume,bgmResumeReceipt} from './hotfix-bgm-resume-source.mjs';"
   },
   {
    "at": 72,
    "before": "export function reviewedSelectionRead(read=readFileSync){\n const readOriginal=read;\n read=(path,...args)=>{",
    "after": "export function reviewedSelectionRead(read=readFileSync){\n const readOriginal=readCurrentRetirementSource(read);\n read=(path,...args)=>{"
   }
  ]
 },
 {
  "path": "tests/helpers/release-closure-fixture-source.mjs",
  "beforeSha256": "6fcc85831fdbf9ebc420b45400766f4e649285c9971f1f576962f6573d87c202",
  "beforeBlob": "f14f0851296f7c5b8ebf9fb5930695ff7ae2a09c",
  "afterSha256": "4b871b848be568d22be0bd8159b3ebcde5834e5bf1ec7879539a913fcd2965dc",
  "afterBlob": "3d0b06ac65e86122969785493f6f7de6fd4f1d14",
  "hunks": [
   {
    "at": 8,
    "before": "import {beforeStableBattleBackflow} from './stable-battle-backflow-source.mjs';\nimport {beforeHotfixNeowRender} from './hotfix-neow-render-source.mjs';",
    "after": "import {beforeStableBattleBackflow} from './stable-battle-backflow-source.mjs';\nimport {beforeHotfixRetirementSource} from './hotfix-retirement-source.mjs';\nimport {beforeHotfixNeowRender} from './hotfix-neow-render-source.mjs';"
   },
   {
    "at": 2598,
    "before": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n for(const row of matchTimerBackflow)raw=beforeReleaseInventoryReplayTest(path,raw,row);\n raw=beforeHotfixShopHover(path,beforeHotfixNeowRender(path,raw));",
    "after": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n for(const row of matchTimerBackflow)if(row.path===path)\n  raw=beforeReleaseInventoryReplayTest(path,beforeHotfixRetirementSource(path,raw),row);\n raw=beforeHotfixShopHover(path,beforeHotfixNeowRender(path,raw));"
   }
  ]
 }
]);

const currentLayoutRuntimeContinuation=Object.freeze({
 "path": "tests/helpers/combined-epoch/source-epoch-runtime.mjs",
 "beforeSha256": "fa5b3a2714d4b6cb6bbbed9d97acd96c2cef18ade3a060ab4daa1ae76f3bf9cb",
 "beforeBlob": "cc0c23f7c8fe27d5a697099b2d43beeb0d57c2d4",
 "afterSha256": "4b02ec6b0d6244bcb5ca4fee518e934a2f032029b5dd44008813b1708af01bee",
 "afterBlob": "8c2310bd544188b7ecc469806b1745eaeb1f4d90",
 "hunks": [
  {
   "at": 0,
   "before": "import {beforeReleaseClosureFixture} from '../release-closure-fixture-source.mjs';",
   "after": "import {beforeKnownMasterBackflowSource} from '../master-backflow-source.mjs';\nimport {beforeReleaseClosureFixture} from '../release-closure-fixture-source.mjs';"
  },
  {
   "at": 56,
   "before": "}\n// Use the shared exact Release inverse only for the linked runtime owners\n// whose v2.2 presentation successors postdate the frozen combined epoch.\nconst releaseRuntimeOwner=path=>path==='src/lua/abyss_battle_reward_layout.lua'||path==='src/lua/abyss_map_ui.lua'||path==='src/lua/abyss_battle_ui.lua';\nconst validPath=p=>p==='config/architecture.json'||/^src\\/lua\\/[A-Za-z0-9_-]+\\.lua$/.test(p);",
   "after": "}\n// These linked owners changed after the frozen combined epoch. Each inverse\n// authenticates its own complete file before returning a predecessor.\nconst releaseRuntimeOwners=new Set([\n 'src/lua/abyss_battle_reward_layout.lua','src/lua/abyss_map_ui.lua','src/lua/abyss_battle_ui.lua',\n 'src/lua/abyss_battle_detail_bindings.lua','src/lua/abyss_battle_details.lua','src/lua/abyss_battle_render_actors.lua',\n 'src/lua/abyss_card_display.lua','src/lua/abyss_card_skin.lua','src/lua/abyss_game_ui_navigation.lua',\n 'src/lua/abyss_node_ui_lifecycle.lua','src/lua/abyss_lowcost_art.lua',\n]);\nconst validPath=p=>p==='config/architecture.json'||/^src\\/lua\\/[A-Za-z0-9_-]+\\.lua$/.test(p);"
  },
  {
   "at": 124,
   "before": "   const raw=readRawInput(owner);\n   if(!releaseRuntimeOwner(owner))return raw;\n   const text=typeof raw==='string'?normalize(raw):undefined;",
   "after": "   const raw=readRawInput(owner);\n   if(!releaseRuntimeOwners.has(owner))return raw;\n   const text=typeof raw==='string'?normalize(raw):undefined;"
  },
  {
   "at": 131,
   "before": "   else releaseObservations.set(owner,observed);\n   return text!==undefined&&!uniform?raw:beforeReleaseClosureFixture(owner,raw);\n  };",
   "after": "   else releaseObservations.set(owner,observed);\n   if(text!==undefined&&!uniform)return raw;\n   if(owner==='src/lua/abyss_lowcost_art.lua')return uniform?beforeKnownMasterBackflowSource(owner,raw):raw;\n   return beforeReleaseClosureFixture(owner,raw);\n  };"
  }
 ]
});

const mapRoomRuntimeContinuation=Object.freeze({
 "path": "tests/helpers/combined-epoch/source-epoch-runtime.mjs",
 "beforeSha256": "93d263928f8b024e6cd7557e7279220237e19aa119629dc1939549902653c49a",
 "afterSha256": "fa5b3a2714d4b6cb6bbbed9d97acd96c2cef18ade3a060ab4daa1ae76f3bf9cb",
 "beforeBlob": "e83935e542ef13de6dfd4802edd6560bb0094d5c",
 "afterBlob": "cc0c23f7c8fe27d5a697099b2d43beeb0d57c2d4",
 "hunks": [
  {
   "at": 57,
   "before": "// whose v2.2 presentation successors postdate the frozen combined epoch.\nconst releaseRuntimeOwner=path=>path==='src/lua/abyss_battle_reward_layout.lua'||path==='src/lua/abyss_map_ui.lua';\nconst validPath=p=>p==='config/architecture.json'||/^src\\/lua\\/[A-Za-z0-9_-]+\\.lua$/.test(p);",
   "after": "// whose v2.2 presentation successors postdate the frozen combined epoch.\nconst releaseRuntimeOwner=path=>path==='src/lua/abyss_battle_reward_layout.lua'||path==='src/lua/abyss_map_ui.lua'||path==='src/lua/abyss_battle_ui.lua';\nconst validPath=p=>p==='config/architecture.json'||/^src\\/lua\\/[A-Za-z0-9_-]+\\.lua$/.test(p);"
  },
  {
   "at": 119,
   "before": "   if(!releaseRuntimeOwner(owner))return raw;\n   const uniform=typeof raw==='string'&&\n    (raw===normalize(raw)||raw===normalize(raw).replaceAll('\\n','\\r\\n'));\n   const observed=uniform?normalize(raw):raw;\n   if(releaseObservations.has(owner))",
   "after": "   if(!releaseRuntimeOwner(owner))return raw;\n   const text=typeof raw==='string'?normalize(raw):undefined;\n   const uniform=text!==undefined&&!text.includes('\\r')&&(raw===text||raw===text.replaceAll('\\n','\\r\\n'));\n   const observed=uniform?text:raw;\n   if(releaseObservations.has(owner))"
  },
  {
   "at": 125,
   "before": "   else releaseObservations.set(owner,observed);\n   return beforeReleaseClosureFixture(owner,raw);\n  };",
   "after": "   else releaseObservations.set(owner,observed);\n   return text!==undefined&&!uniform?raw:beforeReleaseClosureFixture(owner,raw);\n  };"
  }
 ]
});

const feedbackClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "4b871b848be568d22be0bd8159b3ebcde5834e5bf1ec7879539a913fcd2965dc",
 "beforeBlob": "3d0b06ac65e86122969785493f6f7de6fd4f1d14",
 "afterSha256": "98be527e12cff440da70614239647b355aa8b93a82d0323c42291286a1dcd7be",
 "afterBlob": "a965595e3778b89ac8a9bb0e98a00030e7abdfe0",
 "hunks": [
  {
   "at": 0,
   "before": "import assert from 'node:assert/strict';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {exactSourceMatches} from './source-fingerprint.mjs';",
   "after": "import assert from 'node:assert/strict';\nimport {beforeHotfixFeedbackPublication} from './hotfix-feedback-publication-source.mjs';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {exactSourceMatches} from './source-fingerprint.mjs';"
  },
  {
   "at": 2598,
   "before": "}\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n for(const row of matchTimerBackflow)if(row.path===path)\n  raw=beforeReleaseInventoryReplayTest(path,beforeHotfixRetirementSource(path,raw),row);",
   "after": "}\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixFeedbackPublication(path,raw);\n for(const row of matchTimerBackflow)if(row.path===path)\n  raw=beforeReleaseInventoryReplayTest(path,beforeHotfixRetirementSource(path,raw),row);"
  }
 ]
});
const feedbackSelectionContinuation=Object.freeze({
 "path": "tests/helpers/reviewed-selection-current-source.mjs",
 "beforeSha256": "68e1c3add9fadde0532743d3ea44a88fff37797dabdad99ca8011cc92ad212b3",
 "beforeBlob": "ddff03c2db2be7868d7db7a41724ae76da315195",
 "afterSha256": "ad8ec431fdd2bb7682847d2017b84713be998084f5bc7729e93539467071509d",
 "afterBlob": "031928523289e681dd7f8f6e6ae7f02f89f95516",
 "hunks": [
  {
   "at": 0,
   "before": "import {removeMapOwnerFromHistoricalInventory} from './boss-map-scroll-source.mjs';\nimport assert from 'node:assert/strict';\nimport {assertCurrentMatchTimerSource} from './release-closure-fixture-source.mjs';",
   "after": "import {removeMapOwnerFromHistoricalInventory} from './boss-map-scroll-source.mjs';\nimport {beforeCurrentHotfixFeedbackPublication} from './hotfix-feedback-publication-source.mjs';\nimport assert from 'node:assert/strict';\nimport {assertCurrentMatchTimerSource} from './release-closure-fixture-source.mjs';"
  },
  {
   "at": 81,
   "before": " const readRuntime=(path,...args)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,...args));\n  const reading=beforeHotfixCardReadingSource(path,raw);\n  if(hotfixCardReadingOwns(path))assert.notEqual(reading,raw,'fresh current production owner: '+path);\n  const source=beforeHotfixHandFocusSource(path,reading);\n  if(hotfixHandFocusPriorSha256(path))assert.notEqual(source,reading,'fresh current production owner: '+path);",
   "after": " const readRuntime=(path,...args)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,...args));\n  const feedback=beforeCurrentHotfixFeedbackPublication(path,raw);\n  const reading=beforeHotfixCardReadingSource(path,feedback);\n  if(hotfixCardReadingOwns(path))assert.notEqual(reading,feedback,'fresh current production owner: '+path);\n  const source=beforeHotfixHandFocusSource(path,reading);\n  if(hotfixHandFocusPriorSha256(path))assert.notEqual(source,reading,'fresh current production owner: '+path);"
  }
 ]
});
const feedbackClearanceContinuation=Object.freeze({
 "path": "tests/helpers/release-enemy-clearance-source.mjs",
 "beforeSha256": "41172e56cab132ab1674bbc5d2eb22cc9320443a11a5b6345eebefda7c4af025",
 "beforeBlob": "ec811ec8e6b5d3f4842db62e5a80412f595a9489",
 "afterSha256": "613f7c3c3f60de0e224f25757205414f52e5b6244f7fbde7ac88c61a81f86d96",
 "afterBlob": "d22acca9f366189a244fc309398a5e2e887fdc2f",
 "hunks": [
  {
   "at": 0,
   "before": "import assert from 'node:assert/strict';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {exactSourceMatches} from './source-fingerprint.mjs';",
   "after": "import assert from 'node:assert/strict';\nimport {beforeHotfixFeedbackPublication,hotfixFeedbackPublicationIdentity} from './hotfix-feedback-publication-source.mjs';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {exactSourceMatches} from './source-fingerprint.mjs';"
  },
  {
   "at": 524,
   "before": "\nexport function releaseEnemyClearanceIdentity(path,source) {\n const hotfix=hotfixCardReadingIdentity(path,source)??hotfixHandFocusIdentity(path,source);\n if(hotfix)return hotfix;",
   "after": "\nexport function releaseEnemyClearanceIdentity(path,source) {\n const feedback=hotfixFeedbackPublicationIdentity(path,source);\n if(feedback)return feedback;\n const hotfix=hotfixCardReadingIdentity(path,source)??hotfixHandFocusIdentity(path,source);\n if(hotfix)return hotfix;"
  },
  {
   "at": 534,
   "before": "\nexport function releaseEnemyClearanceStage(path,source) {\n source=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,source));\n const row=Object.hasOwn(changes,path)&&changes[path];\n if(!row||typeof source!=='string')return undefined;",
   "after": "\nexport function releaseEnemyClearanceStage(path,source) {\n source=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,source)));\n const row=Object.hasOwn(changes,path)&&changes[path];\n if(!row||typeof source!=='string')return undefined;"
  },
  {
   "at": 744,
   "before": "\nexport function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,raw));\n if(path==='tests/runtime-ui-hotpaths.test.mjs')raw=beforeStableBattleBackflow(path,raw);\n raw=restoreReleaseInput(path,raw,Object.hasOwn(successorInputs,path)&&successorInputs[path]);",
   "after": "\nexport function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,raw)));\n if(path==='tests/runtime-ui-hotpaths.test.mjs')raw=beforeStableBattleBackflow(path,raw);\n raw=restoreReleaseInput(path,raw,Object.hasOwn(successorInputs,path)&&successorInputs[path]);"
  }
 ]
});
const feedbackEntranceContinuation=Object.freeze({
 "path": "tests/helpers/ui-selection-current-source.mjs",
 "beforeSha256": "cd5abd75a858ea98e67388951f0d70983e57aa9cc6458894b6e94b4e99f812c9",
 "beforeBlob": "e13c08ede6ae772a39404a39d0c2e65b98e444e1",
 "afterSha256": "79cec7a62f06138a36446e7f1e280f16ef63202929c18921035eb4d61d84bb52",
 "afterBlob": "18cfdae3ce53e9a57b9b6352437363e7d3aa96b3",
 "hunks": [
  {
   "at": 0,
   "before": "import assert from 'node:assert/strict';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {exactSourceMatches} from './source-fingerprint.mjs';",
   "after": "import assert from 'node:assert/strict';\nimport {beforeCurrentHotfixFeedbackPublication} from './hotfix-feedback-publication-source.mjs';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {exactSourceMatches} from './source-fingerprint.mjs';"
  },
  {
   "at": 907,
   "before": " const readCurrent=(path,encoding)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,encoding));\n  return project(path,assertHotfixCardReadingCurrent(path,raw));\n };\n return (path,encoding)=>{",
   "after": " const readCurrent=(path,encoding)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,encoding));\n  assertHotfixCardReadingCurrent(path,beforeCurrentHotfixFeedbackPublication(path,raw,'fresh current production source: '));\n  return project(path,raw);\n };\n return (path,encoding)=>{"
  }
 ]
});
const feedbackRetirementContinuation=Object.freeze({
 "path": "tests/helpers/hotfix-retirement-source.mjs",
 "beforeSha256": "ef38529681d386dfa98efbfc4e9d4a13ff4f8a9e23d41f8768df17d57bc225e6",
 "beforeBlob": "96bc8aa4591a8ecbcaf3c28d4e3a4e8655820531",
 "afterSha256": "82cd55bcd4a77b2e4d5b979f9623df8e00747f18ea057d52c1658d01410ef111",
 "afterBlob": "2a8836191b313ab689be61a4eca75746c3cfad3e",
 "hunks": [
  {
   "at": 1,
   "before": "import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {exactSourceMatches} from './source-fingerprint.mjs';\n\n// The current retirement owners have different bytes from the reviewed replay.",
   "after": "import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {exactSourceMatches} from './source-fingerprint.mjs';\nimport {beforeCurrentHotfixFeedbackPublication,beforeHotfixFeedbackPublication} from './hotfix-feedback-publication-source.mjs';\n\n// The current retirement owners have different bytes from the reviewed replay."
  },
  {
   "at": 344,
   "before": " const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];\n if(!receipt)return raw;\n const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;\n if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return raw;",
   "after": " const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];\n if(!receipt)return raw;\n raw=beforeHotfixFeedbackPublication(path,raw);\n const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;\n if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return raw;"
  },
  {
   "at": 359,
   "before": " return (path,...args)=>{\n  const raw=read(path,...args);\n  const source=beforeHotfixRetirementSource(path,raw);\n  if(Object.hasOwn(retirementSources,path))assert.notStrictEqual(source,raw,'fresh current production owner: '+path+' (production source)');\n  return source;\n };\n}",
   "after": " return (path,...args)=>{\n  const raw=read(path,...args);\n  if(!Object.hasOwn(retirementSources,path))return raw;\n  const current=beforeCurrentHotfixFeedbackPublication(path,raw,'fresh current production source: ');\n  const source=beforeHotfixRetirementSource(path,current);\n  assert.notStrictEqual(source,current,'fresh current production owner: '+path+' (production source)');\n  // The next reader still needs the raw input when it verifies the newer owner.\n  return current===raw?source:raw;\n };\n}"
  }
 ]
});
const hudDeckReplayContinuations=Object.freeze([
 {
  "path": "tests/helpers/hotfix-retirement-source.mjs",
  "beforeSha256": "82cd55bcd4a77b2e4d5b979f9623df8e00747f18ea057d52c1658d01410ef111",
  "beforeBlob": "2a8836191b313ab689be61a4eca75746c3cfad3e",
  "afterSha256": "ad6462db0574c38bd46fc28df34f791215a2caa3ac48711e88ff729fd38d3ae8",
  "afterBlob": "660cb2afa672f7dcd1d1790f9c285356ee03a498",
  "hunks": [
   {
    "at": 342,
    "before": "\nexport function beforeHotfixRetirementSource(path,raw){\n const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];\n if(!receipt)return raw;\n raw=beforeHotfixFeedbackPublication(path,raw);\n const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;",
    "after": "\n// #1106 owns the deck HUD before the retirement-era bytes enter older proofs.\nconst hudDeckSources=Object.freeze({\n \"src/lua/abyss_game_ui_input.lua\": {\n  \"before\": {\n   \"sha256\": \"54efdf08e2788b4443157844eddf30ca0293804b742cdba6590811c3abad935d\",\n   \"gitBlob\": \"55a26b72eb58fd78956405c96fe4a2f0708ffd30\"\n  },\n  \"after\": {\n   \"sha256\": \"e5f13b298ad22ccba40480affdc92d4397d140660cc1170e29ae16f229e74094\",\n   \"gitBlob\": \"e11a8ed65d9028ac8035630d3547fefadd9c4452\"\n  },\n  \"hunks\": [\n   {\n    \"at\": 5,\n    \"before\": \"local Navigation=require('abyss_game_ui_navigation')\\nlocal M = {}\",\n    \"after\": \"local Navigation=require('abyss_game_ui_navigation')\\nlocal RunHud=require('abyss_run_hud')\\nlocal M = {}\"\n   },\n   {\n    \"at\": 39,\n    \"before\": \"\\nlocal function sameMapReturn(self,token)\\n    if not token then return false end\\n    local current=mapReturnIdentity(self)\\n    for key,value in pairs(current)do if token[key]~=value then return false end end\",\n    \"after\": \"\\nlocal function sameIdentity(token,current)\\n    for key,value in pairs(current)do if token[key]~=value then return false end end\"\n   },\n   {\n    \"at\": 43,\n    \"before\": \"    return true\\nend\",\n    \"after\": \"    return true\\nend\\n\\nlocal function sameMapReturn(self,token)\\n    return token~=nil and sameIdentity(token,mapReturnIdentity(self))\\nend\"\n   },\n   {\n    \"at\": 81,\n    \"before\": \"\\nfunction M.bindCommand(platform,self,canManagePotions,clickEvent,owner)\\n    return function(box, kind, action, enabled, potionSlot)\\n            local hit = kind=='run_dismiss' and box or box:GetChild(\\\"hit\\\")\",\n    \"after\": \"\\nlocal function bindDeckEntry(platform,self,box,clickEvent,owner,action,visible)\\n    local hit=box:GetChild('hit')\\n    local cursor=platform.cursorEvents or {}\\n    local gesture,observedTouch\\n    local function touch(event) return event and event.touchId end\\n    local function available()\\n        return visible() and not self.disabled and not RunHud.blocked(self) and not Pointer.blocked(platform)\\n    end\\n    local function current(token)\\n        return token.context and token.menuGeneration==owner.menuGeneration\\n            and token.choiceGeneration==self.choiceUI.generation\\n            and sameIdentity(token.context,platform.hudInputContext())\\n    end\\n    if cursor.CursorDown and cursor.CursorUp then\\n        hit:AddCursorEventListener(cursor.CursorDown,function(event)\\n            local id=touch(event)\\n            if gesture and not gesture.released and gesture.touch~=id and current(gesture) then return end\\n            observedTouch=observedTouch or id~=nil\\n            -- A missing release must not retain the previous run or room.\\n            gesture={touch=id,menuGeneration=owner.menuGeneration,choiceGeneration=self.choiceUI.generation,\\n                context=available() and setmetatable(platform.hudInputContext(),weakValues)}\\n        end)\\n        hit:AddCursorEventListener(cursor.CursorUp,function(event)\\n            if gesture and gesture.touch==touch(event) then\\n                gesture.released=true\\n                if not available() or not current(gesture) then gesture.context=nil end\\n            end\\n        end)\\n        for _, name in pairs({cursor.CursorExit,cursor.CursorEndDrag}) do\\n            hit:AddCursorEventListener(name,function(event)\\n                if gesture and (not event or gesture.touch==touch(event)) then gesture.context=nil end\\n            end)\\n        end\\n    end\\n    hit:AddCursorEventListener(clickEvent,function(event)\\n        local id=touch(event)\\n        if gesture and gesture.touch==id then\\n            local token=gesture;gesture=nil\\n            if not token.released or not current(token) then return false end\\n        elseif observedTouch and id~=nil then\\n            -- A lone Click after a touch sequence may be a delayed release.\\n            return false\\n        end\\n        if not available() or Pointer.dragged(event,8) then return false end\\n        return action()\\n    end)\\nend\\n\\nfunction M.bindCommand(platform,self,canManagePotions,clickEvent,owner)\\n    local function bind(box, kind, action, enabled, potionSlot)\\n            local hit = kind=='run_dismiss' and box or box:GetChild(\\\"hit\\\")\"\n   },\n   {\n    \"at\": 278,\n    \"before\": \"        end\\nend\",\n    \"after\": \"        end\\n    return function(box,kind,action,enabled,potionSlot)\\n        if kind=='deckHud' then return bindDeckEntry(platform,self,box,clickEvent,owner,action,enabled) end\\n        return bind(box,kind,action,enabled,potionSlot)\\n    end\\nend\"\n   },\n   {\n    \"at\": 285,\n    \"before\": \"function M.installUtilities(self,child,clickEvent,inCombat,exitPanel,runMenu)\\n    child(\\\"deckEntry\\\"):GetChild(\\\"open\\\"):GetChild(\\\"hit\\\"):AddCursorEventListener(clickEvent, function() return self:openDeck() end)\\n    child(\\\"relicEntry\\\"):GetChild(\\\"open\\\"):GetChild(\\\"hit\\\"):AddCursorEventListener(clickEvent, function() return self:openRelics() end)\",\n    \"after\": \"function M.installUtilities(self,child,clickEvent,inCombat,exitPanel,runMenu)\\n    child(\\\"relicEntry\\\"):GetChild(\\\"open\\\"):GetChild(\\\"hit\\\"):AddCursorEventListener(clickEvent, function() return self:openRelics() end)\"\n   },\n   {\n    \"at\": 301,\n    \"before\": \"function M.installMenu(self,child,clickEvent,resourceHint,bindCommand,start,settlement,exitEntry,exitPanel)\\n    for _,entry in ipairs({{'battlePanel','battle'},{'mapPanel','map'}})do\",\n    \"after\": \"function M.installMenu(self,child,clickEvent,resourceHint,bindCommand,start,settlement,exitEntry,exitPanel)\\n    local deckEntry=child('deckEntry')\\n    bindCommand(deckEntry:GetChild('open'),'deckHud',function()return self:openDeck()end,function()return deckEntry.visible end)\\n    for _,entry in ipairs({{'battlePanel','battle'},{'mapPanel','map'}})do\"\n   }\n  ]\n },\n \"tests/game-ui.test.mjs\": {\n  \"before\": {\n   \"sha256\": \"ecbe981a380eba08ee70d944bfd617c07d62de1fb707edad1a11ad18615f2887\",\n   \"gitBlob\": \"fd45d3ddb09a43d7ea1fdd79b730dd2ccbf401bf\"\n  },\n  \"after\": {\n   \"sha256\": \"8f77dde30a7058481e7eb4f792cb9f1160d707b59c66242be99e899895b06369\",\n   \"gitBlob\": \"be6a8cd41834600edf51878a0ee00deae9007292\"\n  },\n  \"hunks\": [\n   {\n    \"at\": 12,\n    \"before\": \"  assert.match(result.stdout, /AUD08_PILE_BOOKMARK_PASS/);\\n});\",\n    \"after\": \"  assert.match(result.stdout, /AUD08_PILE_BOOKMARK_PASS/);\\n});\\n\\ntest('deck HUD rejects stale native touches across ownership changes', () => {\\n  const result = runLua('tests/lua/support/hotfix_aud11_deck_input.lua');\\n  assert.equal(result.status, 0, result.stderr + result.stdout);\\n  assert.match(result.stdout, /AUD11_DECK_INPUT_PASS/);\\n});\"\n   }\n  ]\n }\n});\n\nexport function beforeHotfixHudDeckSource(path,raw){\n return restoreRetirementSource(path,raw,Object.hasOwn(hudDeckSources,path)&&hudDeckSources[path]);\n}\n\nexport function currentHudDeckPredecessor(path,raw){\n const source=beforeHotfixHudDeckSource(path,raw);\n if(Object.hasOwn(hudDeckSources,path))assert.notStrictEqual(source,raw,'fresh current production owner: '+path);\n return source;\n}\n\nfunction restoreRetirementSource(path,raw,receipt){\n if(!receipt)return raw;\n const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;"
   },
   {
    "at": 428,
    "before": "  afterSha256:receipt.after.sha256,hunks:receipt.hunks},path,lf);\n assert(exactSourceMatches(prior,receipt.before),'exact Hotfix retirement predecessor: '+path);\n const restored=source===lf?prior:prior.replaceAll('\\n','\\r\\n');\n return buffered?Buffer.from(restored):restored;\n}",
    "after": "  afterSha256:receipt.after.sha256,hunks:receipt.hunks},path,lf);\n assert(exactSourceMatches(prior,receipt.before),'exact Hotfix source predecessor: '+path);\n const restored=source===lf?prior:prior.replaceAll('\\n','\\r\\n');\n return buffered?Buffer.from(restored):restored;\n}\n\nexport function beforeHotfixRetirementSource(path,raw){\n const source=beforeHotfixHudDeckSource(path,raw);\n const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];\n return receipt?restoreRetirementSource(path,beforeHotfixFeedbackPublication(path,source),receipt):source;\n}"
   },
   {
    "at": 442,
    "before": "  const raw=read(path,...args);\n  if(!Object.hasOwn(retirementSources,path))return raw;\n  const current=beforeCurrentHotfixFeedbackPublication(path,raw,'fresh current production source: ');\n  const source=beforeHotfixRetirementSource(path,current);\n  assert.notStrictEqual(source,current,'fresh current production owner: '+path+' (production source)');\n  // The next reader still needs the raw input when it verifies the newer owner.\n  return current===raw?source:raw;\n };",
    "after": "  const raw=read(path,...args);\n  const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];\n  if(!receipt)return raw;\n  const feedback=beforeCurrentHotfixFeedbackPublication(path,raw,'fresh current production source: ');\n  const current=currentHudDeckPredecessor(path,feedback);\n  const source=restoreRetirementSource(path,current,receipt);\n  assert.notStrictEqual(source,current,'fresh current production owner: '+path+' (production source)');\n  // The next reader still needs the raw input when it verifies the newer owner.\n  return feedback===raw?source:raw;\n };"
   }
  ]
 },
 {
  "path": "tests/helpers/fork-preflight-source.mjs",
  "beforeSha256": "daf617a7412630bbce2388dc060a2a658af32411181138cc2f9538faa9922e49",
  "beforeBlob": "66bdf1166068b11166a1781af62da082bc67f77d",
  "afterSha256": "b16719981aa904c715fe2d38794996dabb772a01115528a051cc4b1916d9258f",
  "afterBlob": "5c6bcb9404a2b1d6bb19dd8ed3232458011fdc0f",
  "hunks": [
   {
    "at": 12,
    "before": "import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {beforeHotfixRetirementSource} from './hotfix-retirement-source.mjs';\nimport {beforeVisualLegibility} from './visual-selection-source.mjs';",
    "after": "import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {beforeHotfixRetirementSource,currentHudDeckPredecessor} from './hotfix-retirement-source.mjs';\nimport {beforeVisualLegibility} from './visual-selection-source.mjs';"
   },
   {
    "at": 1716,
    "before": "  const input=readRaw(path,...args);\n  let raw=input;\n  if(path===reviewedSelectionFixture){",
    "after": "  const input=readRaw(path,...args);\n  let raw=path===prologueRuntimeFixture.path?currentHudDeckPredecessor(path,input):input;\n  if(path===reviewedSelectionFixture){"
   }
  ]
 }
]);

const rebuildFixtureReplay=Object.freeze([
 {
  "path": "tests/helpers/native-fixture-replay-source.mjs",
  "beforeSha256": "4e48534c724b53f5b83d2709bc40308a94c3b52f885df26294ce690f581845e4",
  "beforeBlob": "4d34f00777392e492c5a1ea4047adc79cfb81f0e",
  "afterSha256": "f65097b9901d34ff504e599749b771e7b9ef685841ef5618888ead0e03b970e3",
  "afterBlob": "0511c0d8f192c742999c7abbaa1f9a1238084e12",
  "hunks": [
   {
    "at": 58,
    "before": "\nfunction fixtureMatches(path,source,after,{allowArchived=true}={}){",
    "after": "\nconst rebuildFixturePath='tests/native-candidate-rebuild.test.mjs';\nconst rebuildFixtureCurrent=['e4f1bd2f777376f7dbffe9e2ef12a701f6a863b0b5f9e4d24c8ed06120172229','16da22131e2ac68721347b3243d9a43d17e9ee45'];\n\nfunction fixtureMatches(path,source,after,{allowArchived=true}={}){"
   },
   {
    "at": 65,
    "before": " const normalized=source.replaceAll('\\r\\n','\\n'),archived=normalized===after.source;\n if(allowArchived&&archived)return true;",
    "after": " const normalized=source.replaceAll('\\r\\n','\\n'),archived=normalized===after.source;\n if(path===rebuildFixturePath){\n  if(source!==normalized&&source!==normalized.replaceAll('\\n','\\r\\n'))return false;\n  const [currentSha,currentBlob]=rebuildFixtureCurrent;\n  if(sha256(normalized)===currentSha&&blob(normalized)===currentBlob)return true;\n  if(!allowArchived)return false;\n }\n if(allowArchived&&archived)return true;"
   }
  ]
 },
 {
  "path": "tests/helpers/current-replay-fix-sources.mjs",
  "beforeSha256": "871ffd04d0809f56882b92f2f10083cc64304a4f393d96ed58ca978768dd51d3",
  "beforeBlob": "6d8fa4e858027b3e5263f300a734055f34930f56",
  "afterSha256": "e35b8b54ce1408fad62971b21b0283641f7908289cfca01eb8e86a7e257704e8",
  "afterBlob": "5eb87c6b9188583d7c556a5c044c3f12f4f81f9d",
  "hunks": [
   {
    "at": 2853,
    "before": "const lastVerifiedProjection=new Map();\nexport function beforeCurrentReplayFixes(path, source){\n source=beforeHostedRewardLaneFixture(path,source);",
    "after": "const lastVerifiedProjection=new Map();\nconst nativeRebuildToolchain=Object.freeze({\n \"path\": \"tests/helpers/native-toolchain-fixture.mjs\",\n \"beforeSha256\": \"59a9c6a50e488598acc03e5782a8f4ed6bab8b74cda899f18a0b06ca7b4fdcdc\",\n \"beforeBlob\": \"a5762fb74c71698e81c50ced15e5faf0cca8d299\",\n \"afterSha256\": \"cc6a8fbf8f6f214ff903a0c6d184cdc40af8091814fe68e337dac997eb462a2a\",\n \"afterBlob\": \"e48f15420b80a609b6f8e03a8da3528b298f1787\",\n \"hunks\": [\n  {\n   \"at\": 67,\n   \"before\": \" if(!Object.hasOwn(indices,name))throw Error('Unregistered native template '+name);\\n return {mapPath,templateIndex:indices[name]};\\n}\",\n   \"after\": \" if(!Object.hasOwn(indices,name))throw Error('Unregistered native template '+name);\\n const templateIndex=name==='AbyssBattlePileCard'&&scenario().aliasedDeckTemplate?indices.AbyssMonsterActor:indices[name];\\n return {mapPath,templateIndex};\\n}\"\n  }\n ]\n});\nfunction beforeNativeRebuildToolchain(path,source){\n const row=nativeRebuildToolchain;\n if(path!==row.path||typeof source!=='string')return source;\n const lf=source.replaceAll('\\r\\n','\\n');\n if((source!==lf&&source!==lf.replaceAll('\\n','\\r\\n'))||!exactSourceMatches(lf,{sha256:row.afterSha256,gitBlob:row.afterBlob}))return source;\n const prior=restoreExactFixtureHunks(row,path,lf);\n return source===lf?prior:prior.replaceAll('\\n','\\r\\n');\n}\n\nexport function beforeCurrentReplayFixes(path, source){\n source=beforeNativeRebuildToolchain(path,source);\n source=beforeHostedRewardLaneFixture(path,source);"
   }
  ]
 }
]);

const detailReentryReplayContinuations=Object.freeze([
 {
  "path": "tests/helpers/release-enemy-clearance-source.mjs",
  "beforeSha256": "613f7c3c3f60de0e224f25757205414f52e5b6244f7fbde7ac88c61a81f86d96",
  "beforeBlob": "d22acca9f366189a244fc309398a5e2e887fdc2f",
  "afterSha256": "7373991ff904c780de7d0b7ebf6091f8e8b6795cd782845d5d1ff269930e3d14",
  "afterBlob": "559e42cf87d9a5f3e1fbb72c635afe37f0e34da9",
  "hunks": [
   {
    "at": 6,
    "before": "import {beforeHotfixHandFocusSource,hotfixHandFocusIdentity} from './hotfix-hand-focus-source.mjs';",
    "after": "import {beforeHotfixDetailReentrySource,hotfixDetailReentryIdentity} from './hotfix-detail-reentry-source.mjs';\nimport {beforeHotfixHandFocusSource,hotfixHandFocusIdentity} from './hotfix-hand-focus-source.mjs';"
   },
   {
    "at": 527,
    "before": " const feedback=hotfixFeedbackPublicationIdentity(path,source);\n if(feedback)return feedback;\n const hotfix=hotfixCardReadingIdentity(path,source)??hotfixHandFocusIdentity(path,source);",
    "after": " const hotfix=hotfixDetailReentryIdentity(path,source)??hotfixFeedbackPublicationIdentity(path,source)\n  ??hotfixCardReadingIdentity(path,source)??hotfixHandFocusIdentity(path,source);"
   },
   {
    "at": 536,
    "before": " source=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,source)));",
    "after": " const prior=beforeHotfixDetailReentrySource(path,source);\n source=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,prior)));"
   },
   {
    "at": 747,
    "before": " raw=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,raw)));",
    "after": " raw=beforeHotfixDetailReentrySource(path,raw);\n raw=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,raw)));"
   }
  ]
 },
 {
  "path": "tests/helpers/reviewed-selection-current-source.mjs",
  "beforeSha256": "45894eaab59735f65157d0e6a29881a21d2ad6603cc471ac1871e1adac5c306d",
  "beforeBlob": "4aac2ca34dbfc7ee1647a93dddfdafd4297641a4",
  "afterSha256": "e9f9d1156df5125ec6c7d074d1fd72345ea46f87c1a721784e43012060776f8e",
  "afterBlob": "fe3a8a5b03a0d32fde952c40cecd30198084c770",
  "hunks": [
   {
    "at": 19,
    "before": "import {beforeHotfixHandFocusSource,hotfixHandFocusPriorSha256} from './hotfix-hand-focus-source.mjs';",
    "after": "import {readCurrentDetailReentrySource} from './hotfix-detail-reentry-source.mjs';\nimport {beforeHotfixHandFocusSource,hotfixHandFocusPriorSha256} from './hotfix-hand-focus-source.mjs';"
   },
   {
    "at": 85,
    "before": "  const feedback=beforeCurrentHotfixFeedbackPublication(path,raw);",
    "after": "  const feedback=beforeCurrentHotfixFeedbackPublication(path,readCurrentDetailReentrySource(path,raw));"
   }
  ]
 },
 {
  "path": "tests/helpers/ui-selection-current-source.mjs",
  "beforeSha256": "e1b7edb6cab517ea15ba0111c1eace5d35addfafc81d25ed6fbc57ddb527a6a4",
  "beforeBlob": "0d2ba8d38afb6b08f9154fd120d05da08b629c10",
  "afterSha256": "2f48e063da26d3109685382b17eaa55fb726e8f5b68d3901354e34faf45170e5",
  "afterBlob": "3a59cba22374ff96ae58561de609cdbca561114a",
  "hunks": [
   {
    "at": 13,
    "before": "",
    "after": "import {readCurrentDetailReentrySource} from './hotfix-detail-reentry-source.mjs';\n"
   },
   {
    "at": 799,
    "before": " if(path===returnedReadingReplayPath)source=beforeReceipt(path,beforeReceipt(path,beforeReleaseEnemyClearance(path,beforeHotfixNeowRender(path,source)),selectionRawEntranceReplay),returnedReadingReplay);",
    "after": " if(path===returnedReadingReplayPath){\n  source=beforeHotfixRetirementSource(path,beforeHotfixNodeDestroy(path,source));\n  source=beforeReceipt(path,beforeReceipt(path,beforeReleaseEnemyClearance(path,beforeHotfixNeowRender(path,source)),selectionRawEntranceReplay),returnedReadingReplay);\n }"
   },
   {
    "at": 914,
    "before": "  assertHotfixCardReadingCurrent(path,beforeCurrentHotfixFeedbackPublication(path,raw,'fresh current production source: '));",
    "after": "  const detail=readCurrentDetailReentrySource(path,raw);\n  assertHotfixCardReadingCurrent(path,beforeCurrentHotfixFeedbackPublication(path,detail,'fresh current production source: '));"
   }
  ]
 },
 {
  "path": "tests/helpers/fork-preflight-source.mjs",
  "beforeSha256": "b16719981aa904c715fe2d38794996dabb772a01115528a051cc4b1916d9258f",
  "beforeBlob": "5c6bcb9404a2b1d6bb19dd8ed3232458011fdc0f",
  "afterSha256": "75637efab02643cc97c3cdd5c8e55d2e0d6b978c2521280822a4c2ff48446fa2",
  "afterBlob": "36fd4134c0e41057ca31e440742c749bbb3a6543",
  "hunks": [
   {
    "at": 14,
    "before": "import {beforeVisualLegibility} from './visual-selection-source.mjs';",
    "after": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeVisualLegibility} from './visual-selection-source.mjs';"
   },
   {
    "at": 1720,
    "before": "   raw=beforeHotfixRetirementSource(path,input);\n   assert.notStrictEqual(raw,input,'fresh complete integration source: '+path);",
    "after": "   const prior=beforeHotfixNodeDestroy(path,input);\n   assert.notStrictEqual(prior,input,'fresh complete integration source: '+path);\n   raw=beforeHotfixRetirementSource(path,prior);\n   assert.notStrictEqual(raw,prior,'fresh complete integration source: '+path);"
   }
  ]
 },
 {
  "path": "tests/helpers/hotfix-node-destroy-source.mjs",
  "beforeSha256": "62a330e8325f16175447ad421c6498ef25a1e11512a360620c8a879bb7db8042",
  "beforeBlob": "37984167bee18797a43b23b2a36cdcf8eee0dcdd",
  "afterSha256": "fddb46d4b7a38cd7f3d75e0930dcabe7463fde0e09013de736c8541be6fb8d73",
  "afterBlob": "cbd740671f1a8858447a6efbcc5b628dc80a540d",
  "hunks": [
   {
    "at": 291,
    "before": " }",
    "after": " },\n \"tests/helpers/replay-reviewed-selection.mjs\": {\n  \"path\": \"tests/helpers/replay-reviewed-selection.mjs\",\n  \"beforeSha256\": \"11050a9a7a6e5745e79a47812a5bca202bb72ffb299bcc2513909d7fb1cdca5d\",\n  \"beforeBlob\": \"d1d2fc39ca847a6335c0bfdfe74b8d89c28091b5\",\n  \"afterSha256\": \"feab866888dfc583417e08914d2c2b6b72df2a4204240e887acab9b9e4395950\",\n  \"afterBlob\": \"56132dfd15d96258319c7d0bd51c592a288e2cd7\",\n  \"hunks\": [\n   {\n    \"at\": 0,\n    \"before\": \"import assert from 'node:assert/strict';\",\n    \"after\": \"import {readCurrentNodeDestroy} from './hotfix-node-destroy-source.mjs';\\nimport assert from 'node:assert/strict';\"\n   },\n   {\n    \"at\": 32,\n    \"before\": \"export function readSelectionProductionOwners(read,readOwner){\\n read=readCurrentNeowSource(readCurrentRetirementSource(read));\\n const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead(read,(path,raw)=>{\",\n    \"after\": \"export function readSelectionProductionOwners(read,readOwner){\\n read=readCurrentNeowSource(readCurrentRetirementSource(readCurrentNodeDestroy(read)));\\n const readEntrance=chapterEvidenceCurrentRead(checkedSelectionEntranceRead(read,(path,raw)=>{\"\n   }\n  ]\n }"
   }
  ]
 }
]);

const rewardClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "89e5cfe12596715c911218402fa1ce07548f17534f16e79f9593a5ec6c90198d",
 "beforeBlob": "9dda7e50e6771993fdc34d0577d12d84e06b1f50",
 "afterSha256": "7026361a09f8b262694d9a33b36e7782f6e0c005eefecc76c0aea285428aefc1",
 "afterBlob": "48b8a12593fca77ab55f3ec960d987ee03e6017b",
 "hunks": [
  {
   "at": 0,
   "before": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport assert from 'node:assert/strict';\nimport {beforeHotfixFeedbackPublication} from './hotfix-feedback-publication-source.mjs';",
   "after": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeHotfixRewardAnimation} from './hotfix-reward-animation-source.mjs';\nimport assert from 'node:assert/strict';\nimport {beforeHotfixFeedbackPublication} from './hotfix-feedback-publication-source.mjs';"
  },
  {
   "at": 2600,
   "before": "}\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixNodeDestroy(path,raw);\n raw=beforeHotfixFeedbackPublication(path,raw);",
   "after": "}\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixRewardAnimation(path,raw);\n raw=beforeHotfixNodeDestroy(path,raw);\n raw=beforeHotfixFeedbackPublication(path,raw);"
  }
 ]
});
const rewardSelectionContinuation=Object.freeze({
 "path": "tests/helpers/reviewed-selection-current-source.mjs",
 "beforeSha256": "e9f9d1156df5125ec6c7d074d1fd72345ea46f87c1a721784e43012060776f8e",
 "beforeBlob": "fe3a8a5b03a0d32fde952c40cecd30198084c770",
 "afterSha256": "1fdb8dceded29f78c68e629a450d5369bb4dac64618ea471d69e9692c20703f3",
 "afterBlob": "93a9c0a25db1d3063538ce897967418f8d6eb873",
 "hunks": [
  {
   "at": 0,
   "before": "import {readCurrentNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {removeMapOwnerFromHistoricalInventory} from './boss-map-scroll-source.mjs';\nimport {beforeCurrentHotfixFeedbackPublication} from './hotfix-feedback-publication-source.mjs';",
   "after": "import {readCurrentNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeCurrentHotfixRewardAnimation} from './hotfix-reward-animation-source.mjs';\nimport {removeMapOwnerFromHistoricalInventory} from './boss-map-scroll-source.mjs';\nimport {beforeCurrentHotfixFeedbackPublication} from './hotfix-feedback-publication-source.mjs';"
  },
  {
   "at": 84,
   "before": " const readRuntime=(path,...args)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,...args));\n  const feedback=beforeCurrentHotfixFeedbackPublication(path,readCurrentDetailReentrySource(path,raw));\n  const reading=beforeHotfixCardReadingSource(path,feedback);\n  if(hotfixCardReadingOwns(path))assert.notEqual(reading,feedback,'fresh current production owner: '+path);",
   "after": " const readRuntime=(path,...args)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,...args));\n  const reward=beforeCurrentHotfixRewardAnimation(path,raw);\n  const feedback=beforeCurrentHotfixFeedbackPublication(path,readCurrentDetailReentrySource(path,reward));\n  const reading=beforeHotfixCardReadingSource(path,feedback);\n  if(hotfixCardReadingOwns(path))assert.notEqual(reading,feedback,'fresh current production owner: '+path);"
  }
 ]
});
const rewardClearanceContinuation=Object.freeze({
 "path": "tests/helpers/release-enemy-clearance-source.mjs",
 "beforeSha256": "7373991ff904c780de7d0b7ebf6091f8e8b6795cd782845d5d1ff269930e3d14",
 "beforeBlob": "559e42cf87d9a5f3e1fbb72c635afe37f0e34da9",
 "afterSha256": "f3dc0dcf9f63b00be4534ed11eecb4f66b84c6843a4ba82ef2cb90e157311839",
 "afterBlob": "1e45e7ecc000335d5eb8e95b0c8af6b5063b818d",
 "hunks": [
  {
   "at": 0,
   "before": "import assert from 'node:assert/strict';\nimport {beforeHotfixFeedbackPublication,hotfixFeedbackPublicationIdentity} from './hotfix-feedback-publication-source.mjs';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';",
   "after": "import assert from 'node:assert/strict';\nimport {beforeHotfixRewardAnimation,hotfixRewardAnimationIdentity} from './hotfix-reward-animation-source.mjs';\nimport {beforeHotfixFeedbackPublication,hotfixFeedbackPublicationIdentity} from './hotfix-feedback-publication-source.mjs';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';"
  },
  {
   "at": 526,
   "before": "\nexport function releaseEnemyClearanceIdentity(path,source) {\n const hotfix=hotfixDetailReentryIdentity(path,source)??hotfixFeedbackPublicationIdentity(path,source)\n  ??hotfixCardReadingIdentity(path,source)??hotfixHandFocusIdentity(path,source);",
   "after": "\nexport function releaseEnemyClearanceIdentity(path,source) {\n const reward=hotfixRewardAnimationIdentity(path,source);\n if(reward)return reward;\n const hotfix=hotfixDetailReentryIdentity(path,source)??hotfixFeedbackPublicationIdentity(path,source)\n  ??hotfixCardReadingIdentity(path,source)??hotfixHandFocusIdentity(path,source);"
  },
  {
   "at": 537,
   "before": "\nexport function releaseEnemyClearanceStage(path,source) {\n const prior=beforeHotfixDetailReentrySource(path,source);\n source=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,prior)));",
   "after": "\nexport function releaseEnemyClearanceStage(path,source) {\n source=beforeHotfixRewardAnimation(path,source);\n const prior=beforeHotfixDetailReentrySource(path,source);\n source=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,prior)));"
  },
  {
   "at": 749,
   "before": "\nexport function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeHotfixDetailReentrySource(path,raw);\n raw=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,raw)));",
   "after": "\nexport function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeHotfixRewardAnimation(path,raw);\n raw=beforeHotfixDetailReentrySource(path,raw);\n raw=beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,beforeHotfixFeedbackPublication(path,raw)));"
  }
 ]
});
const rewardEntranceContinuation=Object.freeze({
 "path": "tests/helpers/ui-selection-current-source.mjs",
 "beforeSha256": "2f48e063da26d3109685382b17eaa55fb726e8f5b68d3901354e34faf45170e5",
 "beforeBlob": "3a59cba22374ff96ae58561de609cdbca561114a",
 "afterSha256": "4aeca23dcdd80b149e7f7ee23ff8aa6813d07e42d1f0330c492ce50388022ed9",
 "afterBlob": "03382297d8eed2362c33a8c7a692d2a6fbdf5061",
 "hunks": [
  {
   "at": 0,
   "before": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport assert from 'node:assert/strict';\nimport {beforeCurrentHotfixFeedbackPublication} from './hotfix-feedback-publication-source.mjs';",
   "after": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeCurrentHotfixRewardAnimation} from './hotfix-reward-animation-source.mjs';\nimport assert from 'node:assert/strict';\nimport {beforeCurrentHotfixFeedbackPublication} from './hotfix-feedback-publication-source.mjs';"
  },
  {
   "at": 913,
   "before": " const readCurrent=(path,encoding)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,encoding));\n  const detail=readCurrentDetailReentrySource(path,raw);\n  assertHotfixCardReadingCurrent(path,beforeCurrentHotfixFeedbackPublication(path,detail,'fresh current production source: '));\n  return project(path,raw);",
   "after": " const readCurrent=(path,encoding)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,encoding));\n  const reward=beforeCurrentHotfixRewardAnimation(path,raw,'fresh current production source: ');\n  const detail=readCurrentDetailReentrySource(path,reward);\n  assertHotfixCardReadingCurrent(path,beforeCurrentHotfixFeedbackPublication(path,detail,'fresh current production source: '));\n  return project(path,raw);"
  }
 ]
});
const mobileShopNodeContinuation=Object.freeze({
 "path": "tests/helpers/hotfix-node-destroy-source.mjs",
 "beforeSha256": "fddb46d4b7a38cd7f3d75e0930dcabe7463fde0e09013de736c8541be6fb8d73",
 "beforeBlob": "cbd740671f1a8858447a6efbcc5b628dc80a540d",
 "afterSha256": "b995818d5e17a0ccb5484b37206c7b75eb5e6ac99ce4ded86910c9798148f2f8",
 "afterBlob": "b0ee88a4c04b3aa626d8dd4e9d83455cf4a6e4d1",
 "hunks": [
  {
   "at": 312,
   "before": "\nexport function beforeHotfixNodeDestroy(path,raw){\n const row=Object.hasOwn(receipts,path)?receipts[path]:undefined;\n if(!row)return raw;",
   "after": "\n// The mobile selection-only refresh precedes the Node retirement projection.\nconst mobileShopReceipts=Object.freeze({\n \"src/lua/abyss_node_ui_feedback.lua\": {\n  \"path\": \"src/lua/abyss_node_ui_feedback.lua\",\n  \"beforeSha256\": \"823871e513e0b79ebd178657845fb95cd9e355766a94cabb8d9b0c49e1bc88c3\",\n  \"beforeBlob\": \"3ec56f6f2a1cfeaea040b612381823b39fe9184b\",\n  \"afterSha256\": \"c87986f3b68118e912a6966a8c632b096473fc6dca4003faa9a9cea090ec866f\",\n  \"afterBlob\": \"e53f5f4dbf55c8904c89477bf7ebd3be76c8d57d\",\n  \"hunks\": [\n   {\n    \"at\": 271,\n    \"before\": \"\\n    function ctx.resetButtons()\\n        if not ctx.nativeAlive() then return false end\\n        ctx.rewardDetail:reset()\",\n    \"after\": \"\\n    function ctx.resetButtons(onlyActive)\\n        if not ctx.nativeAlive() then return false end\\n        local hover,press=ctx.buttonHover,ctx.buttonPress\\n        ctx.rewardDetail:reset()\"\n   },\n   {\n    \"at\": 278,\n    \"before\": \"        ctx.cardInspection:reset()\\n        for _, look in pairs(buttonLooks) do ctx.paintButton(look.box) end\\n        return ctx.nativeAlive()\",\n    \"after\": \"        ctx.cardInspection:reset()\\n        if onlyActive then\\n            if hover then ctx.paintButton(hover) end\\n            if press and press.box~=hover then ctx.paintButton(press.box) end\\n        else\\n            for _, look in pairs(buttonLooks) do ctx.paintButton(look.box) end\\n        end\\n        return ctx.nativeAlive()\"\n   }\n  ]\n },\n \"src/lua/abyss_node_ui_shop.lua\": {\n  \"path\": \"src/lua/abyss_node_ui_shop.lua\",\n  \"beforeSha256\": \"26d18670459205f4e56c4d7cd7ddddf8598448e0464e684f876aa35371ae95fd\",\n  \"beforeBlob\": \"29041276293e3aa094acca75ec631d87daeb371e\",\n  \"afterSha256\": \"52c96087e7175caaf7786a707e3d37b1ccb808cbe0878ab5bfe62d4dde3cef13\",\n  \"afterBlob\": \"ab7aed77b426a1593cc76d8d2be923abf61ce1b4\",\n  \"hunks\": [\n   {\n    \"at\": 253,\n    \"before\": \"\\n    ctx.shopSelection = ShopSelection.new(ctx.self, ctx.child('shopView'), ctx.options)\\n    ctx.renderShop,ctx.shopQuoteCurrent,ctx.invalidateShopVisuals,ctx.prepareShop,ctx.shopVisualsReady=ShopUI.new(ctx.self,{\\n        deferHiddenProducts=ctx.options.deferHiddenShopProducts,\",\n    \"after\": \"\\n    local refreshFocus\\n    local function refreshSelection(previous)\\n        local self=ctx.self\\n        local actions=self.actions\\n        if not ctx.resetButtons(true) or self.actions~=actions then return end\\n        if not refreshFocus(previous) then self:render();return end\\n        if not ctx.nativeAlive() or self.actions~=actions then return end\\n        ctx.shopSelection:refresh(ctx.action)\\n        if not ctx.nativeAlive() or self.actions~=actions then return end\\n        ctx.refreshNodeNotice(self.view.node,true,'','shopView')\\n        if not ctx.nativeAlive() or self.actions~=actions then return end\\n        local backLabel,confirmLabel,enabled,buy,_,observe=ctx.shopFooter()\\n        ctx.bindFooter(back,ctx.child('confirm'),backLabel,confirmLabel,enabled)\\n        if not ctx.nativeAlive() or self.actions~=actions then return end\\n        ctx.action('confirm',enabled,buy,nil,nil,observe)\\n        self.failed=false\\n    end\\n\\n    ctx.shopSelection = ShopSelection.new(ctx.self, panel, ctx.options, refreshSelection)\\n    ctx.renderShop,ctx.shopQuoteCurrent,ctx.invalidateShopVisuals,ctx.prepareShop,ctx.shopVisualsReady,refreshFocus=ShopUI.new(ctx.self,{\\n        deferHiddenProducts=ctx.options.deferHiddenShopProducts,\"\n   },\n   {\n    \"at\": 276,\n    \"before\": \"        child = ctx.child, product = ctx.shopControl, reuseCard = ctx.reuseShopFace, show = ctx.show, state = ctx.state, ink = ctx.ink, picture = ctx.picture,relicPicture=ctx.relicPicture,\\n        fillCard = ctx.fillCard, cardName = ctx.cardName, relicName = ctx.relicName, relicText = ctx.relicText,\\n        action = ctx.action, pageArrows = ctx.pageArrows,\",\n    \"after\": \"        child = ctx.child, product = ctx.shopControl, reuseCard = ctx.reuseShopFace, show = ctx.show, state = ctx.state, ink = ctx.ink, picture = ctx.picture,relicPicture=ctx.relicPicture,\\n        fillCard = ctx.fillCard, tint = ctx.tint, live = ctx.nativeAlive, cardName = ctx.cardName, relicName = ctx.relicName, relicText = ctx.relicText,\\n        action = ctx.action, pageArrows = ctx.pageArrows,\"\n   }\n  ]\n },\n \"src/lua/abyss_shop_selection.lua\": {\n  \"path\": \"src/lua/abyss_shop_selection.lua\",\n  \"beforeSha256\": \"6a7bfd7854b7323f0b01dbf3d8c5983756103f6b1d7ff6a57cda61c1774d2d93\",\n  \"beforeBlob\": \"cd00c18d54c5d7e7f4d607ba2974764737e9dfdc\",\n  \"afterSha256\": \"c0d42caa7da2f28dc6b9628d1046f9cdd1a2966f7693306aee6b5d500ccec508\",\n  \"afterBlob\": \"84eeaa59e3046d0b665ec51bb5b769c345ea01bb\",\n  \"hunks\": [\n   {\n    \"at\": 71,\n    \"before\": \"\\nfunction M.new(owner, root, options)\\n    local state = { entries = {}, scales = {}, revision = 0 }\",\n    \"after\": \"\\nfunction M.new(owner, root, options, refreshSelection)\\n    local state = { entries = {}, scales = {}, revision = 0 }\"\n   },\n   {\n    \"at\": 75,\n    \"before\": \"    local function mobile() return options.touchScreen and options.touchScreen() == true end\\n    local function current(q)\",\n    \"after\": \"    local function mobile() return options.touchScreen and options.touchScreen() == true end\\n    local function refresh(previous)\\n        if mobile() and refreshSelection then refreshSelection(previous)\\n        else owner:render() end\\n    end\\n    local function current(q)\"\n   },\n   {\n    \"at\": 131,\n    \"before\": \"            end\\n            if q.category~='potions' and state.selected and state.selected.key==key then\\n                state.selected = nil\",\n    \"after\": \"            end\\n            local previous=state.selected\\n            if q.category~='potions' and previous and previous.key==key then\\n                state.selected = nil\"\n   },\n   {\n    \"at\": 138,\n    \"before\": \"            owner.notice=not q.purchasable and q.reason or ''\\n            owner:render()\\n            return true\",\n    \"after\": \"            owner.notice=not q.purchasable and q.reason or ''\\n            refresh(previous)\\n            return true\"\n   },\n   {\n    \"at\": 150,\n    \"before\": \"        return callbacks(key,identity)\\n    end\",\n    \"after\": \"        return callbacks(key,identity)\\n    end\\n    function state:refresh(action)\\n        if self.resetOutside then self.resetOutside() end\\n        self.revision=self.revision+1\\n        self.focus,self.dirty=nil,true\\n        for key,quote in pairs(self.entries) do\\n            local prior=owner.actions[key]\\n            local invoke,observe=callbacks(key,quote.identity)\\n            action(key,prior.enabled,invoke,prior.reason,prior.poor,prior.observe and observe)\\n        end\\n        self:paint(0)\\n    end\"\n   },\n   {\n    \"at\": 182,\n    \"before\": \"    function state:cancel()\\n        if not self.selected then return false end\\n        self:clear(); owner:render(); return true\\n    end\",\n    \"after\": \"    function state:cancel()\\n        local previous=self.selected\\n        if not previous then return false end\\n        self:clear(); refresh(previous); return true\\n    end\"\n   }\n  ]\n },\n \"src/lua/abyss_shop_ui.lua\": {\n  \"path\": \"src/lua/abyss_shop_ui.lua\",\n  \"beforeSha256\": \"caa2a9e292c671e8caccda3c04905bad9f930b53bb5c52d14491452845b7cb1c\",\n  \"beforeBlob\": \"e7956c45a252b2595fb5af636b56e3a12d4a4581\",\n  \"afterSha256\": \"6249f8a691bdc8268a051e9dd05b54586e73d4357e9c28d0b230438308c42b58\",\n  \"afterBlob\": \"4bc13264602c4a413878efc8a483a830ebb083e8\",\n  \"hunks\": [\n   {\n    \"at\": 5,\n    \"before\": \"local Theme = require(\\\"abyss_theme\\\")\\nlocal number = require(\\\"abyss_numbers\\\").integer\",\n    \"after\": \"local Theme = require(\\\"abyss_theme\\\")\\nlocal CardSkin = require('abyss_card_skin')\\nlocal number = require(\\\"abyss_numbers\\\").integer\"\n   },\n   {\n    \"at\": 112,\n    \"before\": \"\\n    local selectedCards = {}\\n    local function paintCardSlot(box, price, offer, availability, selected)\\n        fillCard(box, offer.id, offer.upgraded==true, { dim = offer.sold or availability.poor or offer.unavailable,\\n            veil = offer.sold, stamp = cardStamp(offer), reason = cardStamp(offer) or availability.poor and '金币不足' or nil,\\n            selected = selected, templateKind = 'attack', shop = true })\\n        if offer.unavailable then writeMissingCard(box, offer) end\",\n    \"after\": \"\\n    local selectedCards,cardFaces = {},{}\\n    local function paintCardSlot(slot, box, price, offer, availability, selected)\\n        local dim=offer.sold or availability.poor or offer.unavailable\\n        local display=self.presentation[offer.id]\\n        local definition=fillCard(box, offer.id, offer.upgraded==true, { dim = dim,\\n            veil = offer.sold, stamp = cardStamp(offer), reason = cardStamp(offer) or availability.poor and '金币不足' or nil,\\n            selected = selected, templateKind = 'attack', shop = true })\\n        cardFaces[slot]={box=box,definition=definition,dim=dim,display=display,nativeArt=display and display.nativeArt}\\n        if offer.unavailable then writeMissingCard(box, offer) end\"\n   },\n   {\n    \"at\": 134,\n    \"before\": \"        if paint then show(box, offer ~= nil);show(price, offer ~= nil) end\\n        if not offer then return end\\n        local availability = offerState(offer)\",\n    \"after\": \"        if paint then show(box, offer ~= nil);show(price, offer ~= nil) end\\n        if not offer then cardFaces[i]=nil;return end\\n        local availability = offerState(offer)\"\n   },\n   {\n    \"at\": 140,\n    \"before\": \"        elseif paint or selectedCards[i] ~= selected then\\n            paintCardSlot(box, price, offer, availability, selected)\\n            selectedCards[i] = selected\",\n    \"after\": \"        elseif paint or selectedCards[i] ~= selected then\\n            paintCardSlot(i, box, price, offer, availability, selected)\\n            selectedCards[i] = selected\"\n   },\n   {\n    \"at\": 346,\n    \"before\": \"        if offer then\\n            paintCardSlot(box,price,offer,offerState(offer),false)\\n        end\",\n    \"after\": \"        if offer then\\n            paintCardSlot(slot,box,price,offer,offerState(offer),false)\\n        end\"\n   },\n   {\n    \"at\": 355,\n    \"before\": \"\\n    local function invalidate()\\n        previousRun, previousNode, previousQuote, bound, warming = nil,nil,nil,nil,nil\\n    end\\n    return render, current, invalidate, prepare, function()return warming==nil end\\nend\",\n    \"after\": \"\\n    local function currentFaces(binding)\\n        local ready=true\\n        for i,offer in ipairs(binding.view.node.cards) do\\n            local box=ui.product('card'..i)\\n            if not ui.live(shop) or bound~=binding then return false end\\n            local face,display=cardFaces[i],self.presentation[offer.id]\\n            if not face or face.box~=box or not ui.live(box)\\n                or face.display~=display or face.nativeArt~=(display and display.nativeArt) then\\n                selectedCards[i],ready=nil,false\\n            end\\n        end\\n        return ready\\n    end\\n\\n    local function paintFocus(binding,q,selected)\\n        if not q or q.category~='cards' then return end\\n        local face=cardFaces[q.slot]\\n        local box,definition=face.box,face.definition\\n        local function current()\\n            return bound==binding and self.actions==binding.actions and ui.live(box)\\n        end\\n        if not CardSkin.paintFocus(box,definition,selected,ui.tint,current) and current() then\\n            local border=box:GetChild('border')\\n            if current() and ui.live(border) then\\n                ui.tint(border,selected and C.goldBright or face.dim and C.line or C.rarity[definition.rarity] or C.line)\\n            end\\n        end\\n        if current() then selectedCards[q.slot]=selected end\\n    end\\n\\n    local function refreshFocus(previous)\\n        if warming or not self.visible or not self.shopOpen or self.mode~='main' or not current() then return false end\\n        local binding=bound\\n        if not currentFaces(binding) then return false end\\n        paintFocus(binding,previous,false)\\n        if ui.live(shop) and bound==binding then paintFocus(binding,selection.selected,true) end\\n        return true\\n    end\\n\\n    local function invalidate()\\n        previousRun, previousNode, previousQuote, bound, warming = nil,nil,nil,nil,nil\\n        cardFaces={}\\n    end\\n    return render, current, invalidate, prepare, function()return warming==nil end, refreshFocus\\nend\"\n   }\n  ]\n },\n \"tests/lua/shop_selection.lua\": {\n  \"path\": \"tests/lua/shop_selection.lua\",\n  \"beforeSha256\": \"b7f8ad7af3fea2589e80df4afa07489ed39e5a54f33e6aeb46b7e9890fbba8bd\",\n  \"beforeBlob\": \"51ef81a9cd20af32642f87f7e0b04016872316df\",\n  \"afterSha256\": \"d9c044005ed74044706293977fc3f9c2d150a3a14330786fe5e26fb266b2892b\",\n  \"afterBlob\": \"a3dd8c6af1eebea10e6ff562ec2730baf753c2cf\",\n  \"hunks\": [\n   {\n    \"at\": 351,\n    \"before\": \"\",\n    \"after\": \"\\nlocal function selectionWork()\\n local ui,get,_,tap=setup(true)\\n local stable=countSameWrites(get,2,7)\\n local project,projectRoom,definition=Nodes.view,Nodes.roomView,Combat.cardDefinition\\n local projects,definitions=0,0\\n Nodes.view=function(...) projects=projects+1;return project(...) end\\n Nodes.roomView=function(...) projects=projects+1;return projectRoom(...) end\\n Combat.cardDefinition=function(...) definitions=definitions+1;return definition(...) end\\n assert(tap('shopView/card1',1))\\n assert(tap('back',2))\\n Nodes.view,Nodes.roomView,Combat.cardDefinition=project,projectRoom,definition\\n assert(not get('confirm').visible and get('back/label').text=='关闭')\\n print(('AUD-05 mobile select + cancel: %d node projections, %d card definitions, unchanged slots %d writes')\\n  :format(projects,definitions,stable.total))\\n return projects+definitions+stable.total\\nend\\n\\n\\ntest('AUD-05 mobile selection and cancellation skip unchanged shelf work',function()\\n assert(selectionWork()==0,'mobile shop interaction repeated unchanged shelf work')\\nend)\\n\\ntest('selection falls back to the shelf renderer after a different offer changes',function()\\n local ui,get,_,tap=setup(true)\\n local run=ui.run\\n local before=ui.actions['shopView/card2'].handler\\n local offer=run.nodeFlow.cards[2]\\n offer.price=offer.price+7\\n assert(tap('shopView/card1',1))\\n assert(get('shopView/price2/value').text==tostring(offer.price))\\n assert(not before(),'previous price is not an actionable quote')\\n assert(tap('shopView/card2',2))\\n assert(get('confirm/label').text=='购买 · '..offer.price)\\n assert(tap('confirm',3));assert(get('shopView/price2/value').text=='已售出')\\nend)\\n\\ntest('replacing the shelf list rebinds confirmation even when every offer is unchanged',function()\\n local ui,_,_,tap=setup(true)\\n local run,flow=ui.run,ui.run.nodeFlow\\n flow.cards={table.unpack(flow.cards)}\\n local gold,price=run.gold,flow.cards[1].price\\n assert(tap('shopView/card1',1))\\n assert(tap('confirm',2),'fresh confirmation must use the current shelf list')\\n assert(run.gold==gold-price and run.nodeFlow.cards[1].sold)\\nend)\\n\\ntest('a native art binding invalidates the selection-only refresh',function()\\n local ui,get,_,tap=setup(true)\\n local cards=require('abyss_card_display')\\n local id=ui.run.nodeFlow.cards[2].id\\n local metadata={cardId=id,runtime=true}\\n local before=ui.presentation[id].nativeArt\\n local write,painted=cards.writeNativeArt,false\\n cards.writeNativeArt=function(box,definition,art,...)\\n  if box==get('shopView/card2') and art==metadata then painted=true end\\n  return write(box,definition,art,...)\\n end\\n cards.bindNativeAssets(ui.presentation,{[id]=metadata})\\n local accepted=tap('shopView/card1',1)\\n cards.writeNativeArt,ui.presentation[id].nativeArt=write,before\\n assert(accepted and painted,'fresh art on an unselected slot must be submitted')\\nend)\\n\\ntest('selection chrome matches a full shelf render and old confirmations stay stale',function()\\n local ui,get,_,tap=setup(true)\\n local border=get('shopView/card1/border')\\n local resting=border.imageColor\\n assert(tap('shopView/card1',1))\\n local focused=border.imageColor\\n assert(focused~=resting and get('shopView/card1/glow').visible)\\n ui:render();same(focused,border.imageColor)\\n local stale=ui.actions.confirm.handler\\n assert(tap('back',2));same(resting,border.imageColor)\\n assert(tap('shopView/card1',3))\\n assert(not stale(),'an old confirmation must not regain its quote after reselecting the same card')\\n assert(tap('back',4))\\nend)\\n\\ntest('mobile focus stops reading a control after the Node UI retires',function()\\n local ui,get,emit=setup(true)\\n local card=get('shopView/card1')\\n emit('shopView/card1','down',71)\\n emit('shopView/card1','up',71)\\n local read=card.GetChild\\n local retired,invalidReads=false,0\\n function card:GetChild(name)\\n   local child=read(self,name)\\n   if name=='border' then\\n     self.GetChild=read\\n     ui:onEngineDestroy()\\n     retired=ui.destroyed and ui.run==nil\\n     self.alive=false\\n     self.GetChild=function()invalidReads=invalidReads+1;error('shop focus native read after retirement')end\\n   end\\n   return child\\n end\\n local ok,why=pcall(emit,'shopView/card1','click',71)\\n assert(retired and invalidReads==0 and ok,'focus paint kept reading after the shop owner retired')\\nend)\\n\\ntest('a fresh mobile touch buys the actual Courier replacement once',function()\\n local ui,get,emit,tap=setup(true);local run=ui.run\\n run.relics[#run.relics+1]='courier';ui:render()\\n local first=run.nodeFlow.cards[1]\\n assert(tap('shopView/card1',1));local stale=ui.actions.confirm.handler\\n emit('confirm','down',2)\\n assert(Nodes.buyCardSlot(run,1))\\n local replacement=run.nodeFlow.cards[1]\\n assert(replacement~=first and not replacement.sold)\\n local gold,deck=run.gold,#run.deck\\n ui:update(.02)\\n emit('confirm','up',2);assert(not emit('confirm','click',2))\\n assert(not stale())\\n assert(run.gold==gold and #run.deck==deck)\\n assert(tap('shopView/card1',3));assert(tap('back',4))\\n assert(run.gold==gold and #run.deck==deck)\\n assert(tap('shopView/card1',5))\\n assert(get('confirm/label').text=='购买 · '..replacement.price)\\n local confirm=ui.actions.confirm.handler\\n assert(tap('confirm',6))\\n assert(run.gold==gold-replacement.price and #run.deck==deck+1)\\n assert(run.deck[#run.deck].cardId==replacement.id)\\n assert(not confirm() and not emit('confirm','click',6))\\n assert(run.gold==gold-replacement.price and #run.deck==deck+1)\\nend)\\n\"\n   }\n  ]\n }\n});\n\nexport function beforeHotfixMobileShop(path,raw){\n return restoreNodeSource(path,raw,Object.hasOwn(mobileShopReceipts,path)?mobileShopReceipts[path]:undefined);\n}\n\nfunction restoreNodeSource(path,raw,row){\n if(!row)return raw;"
  },
  {
   "at": 459,
   "before": " assert(exactSourceMatches(prior,{sha256:row.beforeSha256,gitBlob:row.beforeBlob}),\n  'exact previous native Node owner: '+path);\n const restored=source===lf?prior:prior.replaceAll('\\n','\\r\\n');\n return buffered?Buffer.from(restored):restored;\n}",
   "after": " assert(exactSourceMatches(prior,{sha256:row.beforeSha256,gitBlob:row.beforeBlob}),\n  'exact previous Node or shop source: '+path);\n const restored=source===lf?prior:prior.replaceAll('\\n','\\r\\n');\n return buffered?Buffer.from(restored):restored;\n}\n\nexport function beforeHotfixNodeDestroy(path,raw){\n const mobile=beforeHotfixMobileShop(path,raw);\n return restoreNodeSource(path,mobile,Object.hasOwn(receipts,path)?receipts[path]:undefined);\n}"
  },
  {
   "at": 472,
   "before": "  const raw=read(path,...args);\n  if(!path.startsWith('src/lua/')||!Object.hasOwn(receipts,path))return raw;\n  const prior=beforeHotfixNodeDestroy(path,raw);\n  assert.notStrictEqual(prior,raw,'fresh current production owner: '+path+' (production source)');\n  return prior;",
   "after": "  const raw=read(path,...args);\n  if(!path.startsWith('src/lua/'))return raw;\n  const current=beforeHotfixMobileShop(path,raw);\n  if(Object.hasOwn(mobileShopReceipts,path))\n   assert.notStrictEqual(current,raw,'fresh current production owner: '+path+' (mobile shop)');\n  if(!Object.hasOwn(receipts,path))return current;\n  const prior=restoreNodeSource(path,current,receipts[path]);\n  assert.notStrictEqual(prior,current,'fresh current production owner: '+path+' (production source)');\n  return prior;"
  }
 ]
});

const cardChoiceReplayContinuations=Object.freeze([
 {
  "path": "tests/helpers/release-enemy-clearance-source.mjs",
  "beforeSha256": "f3dc0dcf9f63b00be4534ed11eecb4f66b84c6843a4ba82ef2cb90e157311839",
  "beforeBlob": "1e45e7ecc000335d5eb8e95b0c8af6b5063b818d",
  "afterSha256": "29b26d99a1b4cd13a0119835ab4781d9965690db1c871524eccb6680d0d362d8",
  "afterBlob": "3d7c73d9658916e485b3371d59ad7d0fc0028441",
  "hunks": [
   {
    "at": 8,
    "before": "import {beforeHotfixHandFocusSource,hotfixHandFocusIdentity} from './hotfix-hand-focus-source.mjs';",
    "after": "import {beforeHotfixCardChoiceSource,hotfixCardChoiceIdentity} from './hotfix-card-choice-source.mjs';\nimport {beforeHotfixHandFocusSource,hotfixHandFocusIdentity} from './hotfix-hand-focus-source.mjs';"
   },
   {
    "at": 531,
    "before": " const hotfix=hotfixDetailReentryIdentity(path,source)??hotfixFeedbackPublicationIdentity(path,source)",
    "after": " const hotfix=hotfixCardChoiceIdentity(path,source)??hotfixDetailReentryIdentity(path,source)??hotfixFeedbackPublicationIdentity(path,source)"
   },
   {
    "at": 541,
    "before": " const prior=beforeHotfixDetailReentrySource(path,source);",
    "after": " const prior=beforeHotfixDetailReentrySource(path,beforeHotfixCardChoiceSource(path,source));"
   },
   {
    "at": 753,
    "before": " raw=beforeHotfixDetailReentrySource(path,raw);",
    "after": " raw=beforeHotfixDetailReentrySource(path,beforeHotfixCardChoiceSource(path,raw));"
   }
  ]
 },
 {
  "path": "tests/helpers/reviewed-selection-current-source.mjs",
  "beforeSha256": "1fdb8dceded29f78c68e629a450d5369bb4dac64618ea471d69e9692c20703f3",
  "beforeBlob": "93a9c0a25db1d3063538ce897967418f8d6eb873",
  "afterSha256": "9d76ea87b15a15a9d2fc2d0dd358c923c46a7fb22c5d566c9ffff154c799c7ef",
  "afterBlob": "a7809d5010fd5c95684550a4b514b22ba43d1013",
  "hunks": [
   {
    "at": 21,
    "before": "import {beforeHotfixHandFocusSource,hotfixHandFocusPriorSha256} from './hotfix-hand-focus-source.mjs';",
    "after": "import {readCurrentCardChoiceSource} from './hotfix-card-choice-source.mjs';\nimport {beforeHotfixHandFocusSource,hotfixHandFocusPriorSha256} from './hotfix-hand-focus-source.mjs';"
   },
   {
    "at": 87,
    "before": "  const reward=beforeCurrentHotfixRewardAnimation(path,raw);",
    "after": "  const choice=readCurrentCardChoiceSource(path,raw);\n  const reward=beforeCurrentHotfixRewardAnimation(path,choice);"
   }
  ]
 },
 {
  "path": "tests/helpers/ui-selection-current-source.mjs",
  "beforeSha256": "4aeca23dcdd80b149e7f7ee23ff8aa6813d07e42d1f0330c492ce50388022ed9",
  "beforeBlob": "03382297d8eed2362c33a8c7a692d2a6fbdf5061",
  "afterSha256": "3f5252ff9ca423293bfe7730c5ed7352e5b1f12125ffe8eddaacba90ff7e7252",
  "afterBlob": "6a0f5b6b2bf526ed262076e39ae677f6d2fdb825",
  "hunks": [
   {
    "at": 15,
    "before": "",
    "after": "import {readCurrentCardChoiceSource} from './hotfix-card-choice-source.mjs';\n"
   },
   {
    "at": 916,
    "before": "  const reward=beforeCurrentHotfixRewardAnimation(path,raw,'fresh current production source: ');",
    "after": "  const choice=readCurrentCardChoiceSource(path,raw);\n  const reward=beforeCurrentHotfixRewardAnimation(path,choice,'fresh current production source: ');"
   }
  ]
 }
]);

const choiceClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "7026361a09f8b262694d9a33b36e7782f6e0c005eefecc76c0aea285428aefc1",
 "beforeBlob": "48b8a12593fca77ab55f3ec960d987ee03e6017b",
 "afterSha256": "718da31be1c28e6ea62dd9a3bdee34f14fc9c48e452246946834d45bda4df1da",
 "afterBlob": "bf573b5f1e611629410d6755df0c20eecb747c5d",
 "hunks": [
  {
   "at": 0,
   "before": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeHotfixRewardAnimation} from './hotfix-reward-animation-source.mjs';\nimport assert from 'node:assert/strict';",
   "after": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeHotfixChoiceRetry} from './hotfix-choice-retry-source.mjs';\nimport {beforeHotfixRewardAnimation} from './hotfix-reward-animation-source.mjs';\nimport assert from 'node:assert/strict';"
  },
  {
   "at": 2601,
   "before": "}\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixRewardAnimation(path,raw);\n raw=beforeHotfixNodeDestroy(path,raw);",
   "after": "}\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixChoiceRetry(path,raw);\n raw=beforeHotfixRewardAnimation(path,raw);\n raw=beforeHotfixNodeDestroy(path,raw);"
  }
 ]
});
const choiceSelectionContinuation=Object.freeze({
 "path": "tests/helpers/reviewed-selection-current-source.mjs",
 "beforeSha256": "9d76ea87b15a15a9d2fc2d0dd358c923c46a7fb22c5d566c9ffff154c799c7ef",
 "beforeBlob": "a7809d5010fd5c95684550a4b514b22ba43d1013",
 "afterSha256": "87307991e0093fbf947faea4756654eeb6a7aae81670893ca2843030d48d206c",
 "afterBlob": "86ea23e385a066c08d4f6e1f716b107d25ae3067",
 "hunks": [
  {
   "at": 0,
   "before": "import {readCurrentNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeCurrentHotfixRewardAnimation} from './hotfix-reward-animation-source.mjs';\nimport {removeMapOwnerFromHistoricalInventory} from './boss-map-scroll-source.mjs';",
   "after": "import {readCurrentNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeCurrentHotfixChoiceRetry} from './hotfix-choice-retry-source.mjs';\nimport {beforeCurrentHotfixRewardAnimation} from './hotfix-reward-animation-source.mjs';\nimport {removeMapOwnerFromHistoricalInventory} from './boss-map-scroll-source.mjs';"
  },
  {
   "at": 86,
   "before": " const readRuntime=(path,...args)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,...args));\n  const choice=readCurrentCardChoiceSource(path,raw);\n  const reward=beforeCurrentHotfixRewardAnimation(path,choice);\n  const feedback=beforeCurrentHotfixFeedbackPublication(path,readCurrentDetailReentrySource(path,reward));",
   "after": " const readRuntime=(path,...args)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,...args));\n  const retry=beforeCurrentHotfixChoiceRetry(path,raw);\n  const choice=readCurrentCardChoiceSource(path,retry);\n  const reward=beforeCurrentHotfixRewardAnimation(path,choice);\n  const feedback=beforeCurrentHotfixFeedbackPublication(path,readCurrentDetailReentrySource(path,reward));"
  }
 ]
});
const choiceEntranceContinuation=Object.freeze({
 "path": "tests/helpers/ui-selection-current-source.mjs",
 "beforeSha256": "3f5252ff9ca423293bfe7730c5ed7352e5b1f12125ffe8eddaacba90ff7e7252",
 "beforeBlob": "6a0f5b6b2bf526ed262076e39ae677f6d2fdb825",
 "afterSha256": "7da3e62ad8f19e642a7208fe420f09d6b2dbe4d101f8420aed9267fc3d0159c1",
 "afterBlob": "3a6d54a48383d109f9108bf5a5b5a6ca749f364e",
 "hunks": [
  {
   "at": 0,
   "before": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeCurrentHotfixRewardAnimation} from './hotfix-reward-animation-source.mjs';\nimport assert from 'node:assert/strict';",
   "after": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeCurrentHotfixChoiceRetry} from './hotfix-choice-retry-source.mjs';\nimport {beforeCurrentHotfixRewardAnimation} from './hotfix-reward-animation-source.mjs';\nimport assert from 'node:assert/strict';"
  },
  {
   "at": 915,
   "before": " const readCurrent=(path,encoding)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,encoding));\n  const choice=readCurrentCardChoiceSource(path,raw);\n  const reward=beforeCurrentHotfixRewardAnimation(path,choice,'fresh current production source: ');\n  const detail=readCurrentDetailReentrySource(path,reward);",
   "after": " const readCurrent=(path,encoding)=>{\n  const raw=assertHotfixPortraitFeedbackCurrent(path,read(path,encoding));\n  const retry=beforeCurrentHotfixChoiceRetry(path,raw,'fresh current production source: ');\n  const choice=readCurrentCardChoiceSource(path,retry);\n  const reward=beforeCurrentHotfixRewardAnimation(path,choice,'fresh current production source: ');\n  const detail=readCurrentDetailReentrySource(path,reward);"
  }
 ]
});
const choiceRetirementContinuation=Object.freeze({
 "path": "tests/helpers/hotfix-retirement-source.mjs",
 "beforeSha256": "ad6462db0574c38bd46fc28df34f791215a2caa3ac48711e88ff729fd38d3ae8",
 "beforeBlob": "660cb2afa672f7dcd1d1790f9c285356ee03a498",
 "afterSha256": "6c095bb8820c2c1e340d7c5e6592d9d88a36bae38deb726a6cfe1c6bfddead6a",
 "afterBlob": "2b9faeac9a9a9691cc85752bea157154de58cfd9",
 "hunks": [
  {
   "at": 0,
   "before": "import assert from 'node:assert/strict';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {exactSourceMatches} from './source-fingerprint.mjs';",
   "after": "import assert from 'node:assert/strict';\nimport {beforeCurrentHotfixChoiceRetry,beforeHotfixChoiceRetry} from './hotfix-choice-retry-source.mjs';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\nimport {exactSourceMatches} from './source-fingerprint.mjs';"
  },
  {
   "at": 434,
   "before": "\nexport function beforeHotfixRetirementSource(path,raw){\n const source=beforeHotfixHudDeckSource(path,raw);\n const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];\n return receipt?restoreRetirementSource(path,beforeHotfixFeedbackPublication(path,source),receipt):source;",
   "after": "\nexport function beforeHotfixRetirementSource(path,raw){\n const source=beforeHotfixHudDeckSource(path,beforeHotfixChoiceRetry(path,raw));\n const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];\n return receipt?restoreRetirementSource(path,beforeHotfixFeedbackPublication(path,source),receipt):source;"
  },
  {
   "at": 444,
   "before": "  const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];\n  if(!receipt)return raw;\n  const feedback=beforeCurrentHotfixFeedbackPublication(path,raw,'fresh current production source: ');\n  const current=currentHudDeckPredecessor(path,feedback);\n  const source=restoreRetirementSource(path,current,receipt);",
   "after": "  const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];\n  if(!receipt)return raw;\n  const choice=beforeCurrentHotfixChoiceRetry(path,raw,'fresh current production source: ');\n  const feedback=beforeCurrentHotfixFeedbackPublication(path,choice,'fresh current production source: ');\n  const current=currentHudDeckPredecessor(path,feedback);\n  const source=restoreRetirementSource(path,current,receipt);"
  }
 ]
});
const deckVisibilityReplayContinuations=Object.freeze([
 {
  "path": "tests/helpers/hotfix-retirement-source.mjs",
  "beforeSha256": "6c095bb8820c2c1e340d7c5e6592d9d88a36bae38deb726a6cfe1c6bfddead6a",
  "beforeBlob": "2b9faeac9a9a9691cc85752bea157154de58cfd9",
  "afterSha256": "07d21f41c3092a11b32841eb961aba439c41fe4d99fddf3992cd8abae00ed6d1",
  "afterBlob": "71168acc286e7f37775a8e144ef7817bf65089ca",
  "hunks": [
   {
    "at": 0,
    "before": "import assert from 'node:assert/strict';",
    "after": "import {beforeHotfixDeckVisibility,beforeCurrentDeckVisibility} from './hotfix-deck-visibility-source.mjs';\nimport assert from 'node:assert/strict';"
   },
   {
    "at": 436,
    "before": "export function beforeHotfixRetirementSource(path,raw){\n const source=beforeHotfixHudDeckSource(path,beforeHotfixChoiceRetry(path,raw));",
    "after": "export function beforeHotfixRetirementSource(path,raw){\n raw=beforeHotfixDeckVisibility(path,raw);\n const source=beforeHotfixHudDeckSource(path,beforeHotfixChoiceRetry(path,raw));"
   },
   {
    "at": 444,
    "before": " return (path,...args)=>{\n  const raw=read(path,...args);\n  const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];",
    "after": " return (path,...args)=>{\n  const raw=beforeCurrentDeckVisibility(path,read(path,...args));\n  const receipt=Object.hasOwn(retirementSources,path)&&retirementSources[path];"
   }
  ]
 },
 {
  "path": "tests/helpers/release-closure-fixture-source.mjs",
  "beforeSha256": "718da31be1c28e6ea62dd9a3bdee34f14fc9c48e452246946834d45bda4df1da",
  "beforeBlob": "bf573b5f1e611629410d6755df0c20eecb747c5d",
  "afterSha256": "c88009ffc60525bb6b7d35dad803f27f4556857aa49bda43567665ca0252df25",
  "afterBlob": "1348d5f485a3f3abe40b4c502e12ac13b63e534a",
  "hunks": [
   {
    "at": 0,
    "before": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';",
    "after": "import {beforeHotfixDeckVisibility} from './hotfix-deck-visibility-source.mjs';\nimport {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';"
   },
   {
    "at": 2603,
    "before": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixChoiceRetry(path,raw);",
    "after": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixDeckVisibility(path,raw);\n raw=beforeHotfixChoiceRetry(path,raw);"
   }
  ]
 },
 {
  "path": "tests/helpers/release-enemy-clearance-source.mjs",
  "beforeSha256": "29b26d99a1b4cd13a0119835ab4781d9965690db1c871524eccb6680d0d362d8",
  "beforeBlob": "3d7c73d9658916e485b3371d59ad7d0fc0028441",
  "afterSha256": "1e11f2ed8a5027c0e9ea3a1573ca14971500389cf314b58a7f9fc4c890bb96e2",
  "afterBlob": "697b1ff99a3796b551d7b5fee08a577e3680a6d5",
  "hunks": [
   {
    "at": 0,
    "before": "import assert from 'node:assert/strict';",
    "after": "import {beforeHotfixDeckVisibility,hotfixDeckVisibilityIdentity} from './hotfix-deck-visibility-source.mjs';\nimport assert from 'node:assert/strict';"
   },
   {
    "at": 529,
    "before": "export function releaseEnemyClearanceIdentity(path,source) {\n const reward=hotfixRewardAnimationIdentity(path,source);",
    "after": "export function releaseEnemyClearanceIdentity(path,source) {\n const visibility=hotfixDeckVisibilityIdentity(path,source);\n if(visibility)return visibility;\n const reward=hotfixRewardAnimationIdentity(path,source);"
   },
   {
    "at": 542,
    "before": "export function releaseEnemyClearanceStage(path,source) {\n source=beforeHotfixRewardAnimation(path,source);",
    "after": "export function releaseEnemyClearanceStage(path,source) {\n source=beforeHotfixDeckVisibility(path,source);\n source=beforeHotfixRewardAnimation(path,source);"
   },
   {
    "at": 755,
    "before": "export function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeHotfixRewardAnimation(path,raw);",
    "after": "export function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeHotfixDeckVisibility(path,raw);\n raw=beforeHotfixRewardAnimation(path,raw);"
   }
  ]
 }
]);

const abandonedMatchReplayContinuations=Object.freeze([
 {
  "path": "tests/helpers/hotfix-retirement-source.mjs",
  "beforeSha256": "07d21f41c3092a11b32841eb961aba439c41fe4d99fddf3992cd8abae00ed6d1",
  "beforeBlob": "71168acc286e7f37775a8e144ef7817bf65089ca",
  "afterSha256": "33a3b3525a3e4a4efbf9d7831a60be8d7838ed3036d4885a57615ac483e84206",
  "afterBlob": "e8830b12f3df46483410df2e82ce8a6d3f79d9c6",
  "hunks": [
   {
    "at": 436,
    "before": "export function beforeHotfixRetirementSource(path,raw){",
    "after": "const abandonedMatchSources=Object.freeze({\n \"src/lua/abyss_match_event_ui.lua\": {\n  \"before\": {\n   \"sha256\": \"4da4c26d8eb5c17571ce85602342d7d7ce793d495094cace76a247eafaae016d\",\n   \"gitBlob\": \"61b19f1d977e7269b5cab6307f0acdeff408a3de\"\n  },\n  \"after\": {\n   \"sha256\": \"829d985596f71990e0bd9b7774f09ec5460b0da3d4f932191416d514ef3eba9c\",\n   \"gitBlob\": \"60c04fe914cee4e386d62c0e45620c3f1e73793d\"\n  },\n  \"hunks\": [\n   {\n    \"at\": 28,\n    \"before\": \" local hit=box and box:GetChild('hit')\",\n    \"after\": \" local boxName=box and box.name\\n local hit=box and box:GetChild('hit')\"\n   },\n   {\n    \"at\": 31,\n    \"before\": \" local function hostLinks(owner)\",\n    \"after\": \" local function alive()return ctx.nativeAlive(hit or panel)end\\n local function sameChild(owner,name,child)\\n  return alive()and ctx.nativeAlive(owner)and owner:GetChild(name)==child\\n end\\n local function expectedTree(owner)\\n  if not sameChild(root,'pickerView',panel)then return false end\\n  if grid and not sameChild(panel,'forgeGrid',grid)then return false end\\n  if box and (not sameChild(owner,boxName,box)or not sameChild(box,'hit',hit))then return false end\\n  return not parent or sameChild(parent,'nodePanel',root)\\n end\\n local function hostLinks(owner)\"\n   },\n   {\n    \"at\": 55,\n    \"before\": \"  local attached=root:GetChild('pickerView')==panel\\n  if grid then attached=panel:GetChild('forgeGrid')==grid and attached end\",\n    \"after\": \"  if not self.visible or self.run~=run then retired=true;return false end\"\n   },\n   {\n    \"at\": 57,\n    \"before\": \"  if box then\\n   local actualBox,actualHit=owner:GetChild(box.name),box:GetChild('hit')\\n   attached=actualBox==box and actualHit==hit and attached\\n  end\\n  -- Native reads may reenter. Check the immutable host last, then all captured\\n  -- parent links and mutable owners after that final native call.\\n  local hostAttached=not parent or parent:GetChild('nodePanel')==root\\n  local linked=hostLinks(owner)\\n  local valid=attached and hostAttached and linked and contextValid() and flowValid()\",\n    \"after\": \"  -- Native reads may reenter. Check liveness and ownership again after the last lookup.\\n  local valid=expectedTree(owner)and alive()and hostLinks(owner)and contextValid()and flowValid()\"\n   }\n  ]\n },\n \"tests/lua/match_event_ui.lua\": {\n  \"before\": {\n   \"sha256\": \"b7325016afe3b49d1ce43a8c1e9ba8923ab172247b964a6cebaf020247625c4e\",\n   \"gitBlob\": \"99cefe643462eb5dd65d1e1e8344f04e24634227\"\n  },\n  \"after\": {\n   \"sha256\": \"23ced4df125edb68a6fabb5918bbb39fc1fdc86491112ddcbba307b84d0b7100\",\n   \"gitBlob\": \"bf05a359372c029b81b60667a041dd11b5c07e84\"\n  },\n  \"hunks\": [\n   {\n    \"at\": 3,\n    \"before\": \"local control=dofile('tests/lua/support/game_ui_fixture.lua').control\",\n    \"after\": \"local fixture=dofile('tests/lua/support/game_ui_fixture.lua')\\nlocal control=fixture.control\"\n   },\n   {\n    \"at\": 10,\n    \"before\": \"local Layout=assert(ABYSS_MATCH_LAYOUT or find(require('abyss_ui_layout')),'Match test must use the generated native layout')\",\n    \"after\": \"local function rejectLookup()error('retired Match callback attempted a native lookup',0)end\\nlocal Layout=assert(ABYSS_MATCH_LAYOUT or find(require('abyss_ui_layout')),'Match test must use the generated native layout')\"\n   },\n   {\n    \"at\": 32,\n    \"before\": \" ctx.self.presentation=require('abyss_presentation')\",\n    \"after\": \" -- This isolated Match/Camp installer fixture supplies the NodeUI liveness contract.\\n function ctx.nativeAlive(box)\\n  if self.destroyed or root.alive==false then return false end\\n  while box do\\n   if box.alive==false then return false end\\n   box=box.parent\\n  end\\n  return true\\n end\\n ctx.self.presentation=require('abyss_presentation')\"\n   },\n   {\n    \"at\": 109,\n    \"before\": \"  if kind=='hidden'then ctx.self.visible=false elseif kind=='map'then ctx.self.map={}\",\n    \"after\": \"  local getChild=ctx.root.GetChild\\n  if kind=='hidden'then ctx.self.visible=false elseif kind=='map'then ctx.self.map={}\"\n   },\n   {\n    \"at\": 112,\n    \"before\": \"  eq(action(),false);same(r,before);ctx.self.visible=true;ctx.self.map=map;ctx.self.run=r\",\n    \"after\": \"  if kind=='hidden'or kind=='run'then ctx.root.GetChild=rejectLookup end\\n  eq(action(),false);same(r,before);ctx.self.visible=true;ctx.self.map=map;ctx.self.run=r\"\n   },\n   {\n    \"at\": 116,\n    \"before\": \" end\",\n    \"after\": \"  ctx.root.GetChild=getChild\\n end\"\n   },\n   {\n    \"at\": 118,\n    \"before\": \"end)\",\n    \"after\": \"end)\\ntest('a destroyed but still linked native hit cannot flip a Match card',function()\\n local r=H.play(H.fixture());local ctx,get=setup(r)\\n local path='pickerView/forgeGrid/card1';local box=get(path);local hit=get(path..'/hit')\\n local action=ctx.self.actions[path].handler;local before=H.C.copy(r)\\n -- Use the shared engine fixture to destroy the handle, then simulate a native\\n -- child lookup still returning it without treating that as proof of liveness.\\n fixture.monsterActors().destroy(hit);box.children.hit=hit\\n eq(box:GetChild('hit'),hit);eq(hit.parent,box);eq(hit.alive,false)\\n ctx.root.GetChild=rejectLookup\\n eq(action(),false);same(r,before)\\nend)\\ntest('a lookup which destroys a Match card cannot read its native name',function()\\n local r=H.play(H.fixture());local ctx,get=setup(r)\\n local panel=get('pickerView');local grid=get('pickerView/forgeGrid')\\n local path='pickerView/forgeGrid/card1';local box=get(path)\\n local action=ctx.self.actions[path].handler;local before=H.C.copy(r)\\n local lookup=panel.GetChild\\n local mt={};for key,value in pairs(getmetatable(box))do mt[key]=value end\\n local prior=mt.__index\\n mt.__index=function(control,key)\\n  assert(key~='name','native name read on destroyed Match box')\\n  return prior(control,key)\\n end\\n panel.GetChild=function(control,key)\\n  if key~='forgeGrid'then return lookup(control,key)end\\n  panel.GetChild=lookup\\n  fixture.monsterActors().destroy(box)\\n  rawset(box,'name',nil);setmetatable(box,mt)\\n  return grid\\n end\\n eq(action(),false);eq(box.alive,false);same(r,before)\\n ctx.root.GetChild=rejectLookup\\n eq(action(),false);same(r,before)\\nend)\"\n   }\n  ]\n }\n});\n\nexport function beforeHotfixAbandonedMatchSource(path,raw){\n const receipt=Object.hasOwn(abandonedMatchSources,path)&&abandonedMatchSources[path];\n return receipt?restoreRetirementSource(path,raw,receipt):raw;\n}\n\nexport function beforeHotfixRetirementSource(path,raw){"
   },
   {
    "at": 524,
    "before": " raw=beforeHotfixDeckVisibility(path,raw);",
    "after": " raw=beforeHotfixAbandonedMatchSource(path,raw);\n raw=beforeHotfixDeckVisibility(path,raw);"
   },
   {
    "at": 533,
    "before": "  const raw=beforeCurrentDeckVisibility(path,read(path,...args));",
    "after": "  const live=read(path,...args);\n  const match=beforeHotfixAbandonedMatchSource(path,live);\n  if(Object.hasOwn(abandonedMatchSources,path))\n   assert.notStrictEqual(match,live,'fresh current production owner: '+path);\n  const raw=beforeCurrentDeckVisibility(path,match);"
   }
  ]
 },
 {
  "path": "tests/helpers/release-closure-fixture-source.mjs",
  "beforeSha256": "c88009ffc60525bb6b7d35dad803f27f4556857aa49bda43567665ca0252df25",
  "beforeBlob": "1348d5f485a3f3abe40b4c502e12ac13b63e534a",
  "afterSha256": "0dbf2322b363b77b177f6c2b31fe49c95f71214451f09cc32f04bfd6a307ecb2",
  "afterBlob": "d76a5b0a7f4027b27c178261c6fccdb970a56d1f",
  "hunks": [
   {
    "at": 14,
    "before": "import {beforeHotfixRetirementSource} from './hotfix-retirement-source.mjs';",
    "after": "import {beforeHotfixAbandonedMatchSource,beforeHotfixRetirementSource} from './hotfix-retirement-source.mjs';"
   },
   {
    "at": 2604,
    "before": " raw=beforeHotfixDeckVisibility(path,raw);",
    "after": " raw=beforeHotfixAbandonedMatchSource(path,raw);\n raw=beforeHotfixDeckVisibility(path,raw);"
   }
  ]
 }
]);

const deckModelContinuation=Object.freeze({
 "path": "tests/helpers/hotfix-retirement-source.mjs",
 "beforeSha256": "33a3b3525a3e4a4efbf9d7831a60be8d7838ed3036d4885a57615ac483e84206",
 "beforeBlob": "e8830b12f3df46483410df2e82ce8a6d3f79d9c6",
 "afterSha256": "23943919f715bd83050ba822585d8b706e1c6122ab5f309f3a52fc18c3fd005a",
 "afterBlob": "34f264cfe3452c71d82e0ac2588abc8e3a1b7374",
 "hunks": [
  {
   "at": 522,
   "before": "\nexport function beforeHotfixRetirementSource(path,raw){\n raw=beforeHotfixAbandonedMatchSource(path,raw);",
   "after": "\n// The live browser may cache only validated permanent card models.\nconst deckModelSources=Object.freeze({\n \"src/lua/abyss_deck_browser.lua\": {\n  \"before\": {\n   \"sha256\": \"9a16152461dadcebb22876b7341015c621d37cd80b71576f49ba06a116427f96\",\n   \"gitBlob\": \"0141d9abcdca972e612aff4df6ddc952b82bcefd\"\n  },\n  \"after\": {\n   \"sha256\": \"c9d808fb7ff8f74ebdcd10ecdc6ac48fb74773f597b8675338d282e94cbed1de\",\n   \"gitBlob\": \"bd9e2acafa4c8feb6c57cee71191e86e19e8780a\"\n  },\n  \"hunks\": [\n   {\n    \"at\": 2,\n    \"before\": \"local CardDisplay = require('abyss_card_display')\\nlocal Theme = require('abyss_theme')\",\n    \"after\": \"local CardDisplay = require('abyss_card_display')\\nlocal Combat = require('abyss_combat')\\nlocal Theme = require('abyss_theme')\"\n   },\n   {\n    \"at\": 92,\n    \"before\": \"local function retire(pool,entry)\\n    local ok,removed=pcall(remove,pool,entry,pool.dead)\",\n    \"after\": \"local function retire(pool,entry)\\n    entry.model=nil\\n    local ok,removed=pcall(remove,pool,entry,pool.dead)\"\n   },\n   {\n    \"at\": 179,\n    \"before\": \"\\nlocal function showHit(hit)\",\n    \"after\": \"\\n-- Models compare detached card and definition snapshots, even when a catalog is edited in place.\\nlocal function sameSnapshot(a,b,seen)\\n    if a==b then return true end\\n    if type(a)~='table' or type(b)~='table' then return false end\\n    seen=seen or {}\\n    if seen[a] then return seen[a]==b end\\n    seen[a]=b\\n    for key,value in pairs(a)do if not sameSnapshot(value,b[key],seen)then return false end end\\n    for key in pairs(b)do if a[key]==nil then return false end end\\n    return true\\nend\\n\\nlocal function copyInput(display)\\n    return {display.name,display.text or false,display.upgradeText or false,\\n        display.combatText or false,display.upgradeCombatText or false}\\nend\\n\\nlocal function matchesModel(previous,display,catalogEntry,copy,instance,shell)\\n    return previous and previous.display==display and previous.browserShell==shell\\n        and M.sameLook(previous.copyInput,copy) and sameSnapshot(previous.instance,instance)\\n        and sameSnapshot(previous.printed,catalogEntry)\\nend\\n\\nlocal function modelLook(definition,instance,display,base,pile,text)\\n    return {definition.id,definition.type,definition.rarity or false,definition.color or false,\\n        definition.originalV4 and definition.originalV4.role or false,display.name,not not instance.upgraded,\\n        definition.repeatable and (instance.upgrades or 1) or false,definition.cost,definition.costMode or false,\\n        base or false,not not pile,text}\\nend\\n\\nfunction M.model(deck,presentation,instance,previous,printedField,cardBody)\\n    local battle=deck.pileKind and deck.battle\\n    local permanent=not deck.pileKind and not deck.previewInfo\\n    local display=assert(presentation[instance.cardId],'missing browser presentation')\\n    local printed=deck.catalog.cards[instance.cardId]\\n    local copy=permanent and copyInput(display)\\n    if permanent and matchesModel(previous,display,printed,copy,instance,deck.browserShell) then return previous end\\n    local definition=Combat.cardDefinition(battle or {catalog=deck.catalog},instance)\\n    local base=printedField(printed,instance,'cost')\\n    local text=cardBody(display,definition,instance,battle)\\n    return {definition=definition,display=display,instance=instance,text=text,base=base,\\n        permanent=permanent,printed=permanent and Combat.copy(printed),copyInput=copy,browserShell=deck.browserShell,\\n        look=modelLook(definition,instance,display,base,deck.pileView,text)}\\nend\\n\\nlocal function rememberModel(entry,model)\\n    entry.model=model.permanent and model or nil\\nend\\n\\nlocal function discardModels(entries)\\n    for _,entry in ipairs(entries)do entry.model=nil end\\nend\\n\\nlocal function showHit(hit)\"\n   },\n   {\n    \"at\": 242,\n    \"before\": \"        if i<=#job.cards then\\n            job.models[i]=pool.model(job.cards[i])\\n            job.next=i+1\",\n    \"after\": \"        if i<=#job.cards then\\n            local instance=job.cards[i]\\n            job.models[i]=pool.model(instance,job.priorModels[instance.uid])\\n            job.next=i+1\"\n   },\n   {\n    \"at\": 248,\n    \"before\": \"        match(pool.entries,job.models,job)\\n        job.assigned,job.next=true,1\\n        return\",\n    \"after\": \"        match(pool.entries,job.models,job)\\n        job.assigned,job.next,job.priorModels=true,1,nil\\n        return\"\n   },\n   {\n    \"at\": 271,\n    \"before\": \"    local unchanged=M.sameLook(entry.look,model.look)\\n    entry.look=nil\\n    pool.paint(entry,model,unchanged,function()return live(pool,job) and entryAlive(entry) end)\",\n    \"after\": \"    local unchanged=M.sameLook(entry.look,model.look)\\n    entry.look,entry.model=nil,nil\\n    pool.paint(entry,model,unchanged,function()return live(pool,job) and entryAlive(entry) end)\"\n   },\n   {\n    \"at\": 288,\n    \"before\": \"    end\\n    job.next=i+1\",\n    \"after\": \"    end\\n    rememberModel(entry,model)\\n    job.next=i+1\"\n   },\n   {\n    \"at\": 336,\n    \"before\": \"        end\\n        self.job={cards=cards,models={},slots={},next=1,yielded=false,ready=#cards==0}\\n    end\",\n    \"after\": \"        end\\n        local priorModels={}\\n        for _,entry in ipairs(self.entries)do\\n            local model=entry.model\\n            if model and model.instance.uid~=nil then priorModels[model.instance.uid]=model end\\n        end\\n        self.job={cards=cards,models={},priorModels=priorModels,slots={},next=1,yielded=false,ready=#cards==0}\\n    end\"\n   },\n   {\n    \"at\": 373,\n    \"before\": \"            if not ok then\\n                local revision=self:cancel()\",\n    \"after\": \"            if not ok then\\n                discardModels(self.entries)\\n                job.priorModels=nil\\n                local revision=self:cancel()\"\n   }\n  ]\n },\n \"src/lua/abyss_deck_ui.lua\": {\n  \"before\": {\n   \"sha256\": \"b1899419a940920043ecbab46f6834846687823988a04462ea71a5dc7bc010a6\",\n   \"gitBlob\": \"3c2dbbbb6e7cef3c15bfde3df89cd7f7c109dda8\"\n  },\n  \"after\": {\n   \"sha256\": \"e26ffd0e69a284e4753b49eff091c0687b55d568076838e4b334cad941666a9d\",\n   \"gitBlob\": \"58c6e70429c448a6449b27b404a9a7d2b2957bcf\"\n  },\n  \"hunks\": [\n   {\n    \"at\": 530,\n    \"before\": \"    end\\n    local function browserModel(instance)\\n        local battle=self.pileKind and self.battle\\n        local definition=Combat.cardDefinition(battle or {catalog=self.catalog},instance)\\n        local display=assert(presentation[instance.cardId],'missing browser presentation')\\n        local printed=self.catalog.cards[instance.cardId]\\n        local base=printedField(printed,instance,'cost')\\n        local text=cardBody(display,definition,instance,battle)\\n        return {definition=definition,display=display,instance=instance,text=text,base=base,\\n            look={definition.id,definition.type,definition.rarity or false,definition.color or false,\\n                definition.originalV4 and definition.originalV4.role or false,display.name,not not instance.upgraded,\\n                definition.repeatable and (instance.upgrades or 1) or false,definition.cost,definition.costMode or false,\\n                base or false,not not self.pileView,text}}\\n    end\",\n    \"after\": \"    end\\n    local function browserModel(instance,previous)\\n        return Browser.model(self,presentation,instance,previous,printedField,cardBody)\\n    end\"\n   }\n  ]\n },\n \"tests/lua/support/deck_browser_cases.lua\": {\n  \"before\": {\n   \"sha256\": \"4c2ae368b7c552e50d324d25db01b3bfbf09de516c3d7e64e18b3aa2e1ea8d6b\",\n   \"gitBlob\": \"8824fbdffd65bca7e7306972342881516c1db169\"\n  },\n  \"after\": {\n   \"sha256\": \"d286540913007aceaa37851bc32bef8430fbc237dca7944a05193b1c025e37a8\",\n   \"gitBlob\": \"91724dec421aa067d37140aeaed1897b1e59c18a\"\n  },\n  \"hunks\": [\n   {\n    \"at\": 110,\n    \"before\": \"assert(hitShows==count,'new browser hits were not enabled exactly once')\\nlocal held=shown[1]:GetChild('hit')\",\n    \"after\": \"assert(hitShows==count,'new browser hits were not enabled exactly once')\\n\\nlocal function verifyWarmModels()\\n    local original,definitions=F.Combat.cardDefinition,0\\n    F.Combat.cardDefinition=function(...)\\n        definitions=definitions+1\\n        return original(...)\\n    end\\n    local stale=shown[1]:GetChild('hit')\\n    stale.listeners.down({touchId=30})\\n    for _=1,10 do\\n        assert(host:closeDeck());settle()\\n        assert(host:openDeck());settle()\\n        assert(select(2,cells())==10)\\n    end\\n    assert(definitions==0,'warm permanent pages recomputed card definitions')\\n    stale.listeners.up({touchId=30})\\n    assert(not stale.click({touchId=30}) and not deck.cardDetail)\\n\\n    assert(host:closeDeck());settle()\\n    run.deck[1].upgraded=true\\n    assert(host:openDeck());settle()\\n    assert(definitions==1 and cells()[1]:GetChild('face'):GetChild('name').text:find('＋',1,true))\\n    assert(host:closeDeck());settle()\\n    run.deck[1].upgraded=false\\n    assert(host:openDeck());settle()\\n    assert(definitions==2)\\n    assert(host:closeDeck());settle()\\n    local printed\\n    for _,card in ipairs(run.data.cards.cards)do\\n        if card.id==run.deck[1].cardId then printed=card;break end\\n    end\\n    local cost=printed.cost\\n    printed.cost=cost+1\\n    assert(host:openDeck());settle()\\n    assert(definitions==4 and cells()[1]:GetChild('face'):GetChild('cost').text==tostring(cost+1))\\n    assert(host:closeDeck());settle()\\n    printed.cost=cost\\n    assert(host:openDeck());settle()\\n    assert(definitions==6 and cells()[1]:GetChild('face'):GetChild('cost').text==tostring(cost))\\n    F.Combat.cardDefinition=original\\n    print('DECK_WARM_MODEL_PASS',definitions)\\nend\\nverifyWarmModels()\\n\\nlocal held=shown[1]:GetChild('hit')\"\n   },\n   {\n    \"at\": 168,\n    \"before\": \"rejectedHit=nil\\nassert(host:openDeck());settle()\\nassert(held.visible and held.raycastTarget and hitShows==initialShows+2,'visible browser hits were unnecessarily republished or a hidden hit did not recover')\",\n    \"after\": \"rejectedHit=nil\\nlocal definition,recovered=F.Combat.cardDefinition,0\\nF.Combat.cardDefinition=function(...)\\n    recovered=recovered+1\\n    return definition(...)\\nend\\nassert(host:openDeck());settle()\\nF.Combat.cardDefinition=definition\\nassert(recovered==10,'recovering a failed native page retained its cached models')\\nassert(held.visible and held.raycastTarget and hitShows==initialShows+2,'visible browser hits were unnecessarily republished or a hidden hit did not recover')\"\n   },\n   {\n    \"at\": 215,\n    \"before\": \"run.combat.discard=roster(7)\\nrun.combat.exhaust={}\",\n    \"after\": \"run.combat.discard=roster(7)\\nrun.combat.discard[1].cardId,run.combat.discard[1].costForTurn='body_slam',2\\nrun.combat.player.block=6\\nrun.combat.exhaust={}\"\n   },\n   {\n    \"at\": 235,\n    \"before\": \"assert(page.text=='第 1/1 页 · 7 张' and not nextHit.raycastTarget and not previousHit.raycastTarget)\\nassert(host:closeDeck());settle()\",\n    \"after\": \"assert(page.text=='第 1/1 页 · 7 张' and not nextHit.raycastTarget and not previousHit.raycastTarget)\\nlocal face=cells()[1]:GetChild('face')\\nassert(face:GetChild('cost').text=='2' and face:GetChild('label').text:find('（当前 6 点）',1,true))\\nassert(host:closeDeck());settle()\\nrun.combat.player.block=11\\nrun.combat.discard[1].costForTurn=1\\nassert(host:openDeck('discard'));settle()\\nface=cells()[1]:GetChild('face')\\nassert(face:GetChild('cost').text=='1' and face:GetChild('label').text:find('（当前 11 点）',1,true))\\nassert(host:closeDeck());settle()\"\n   }\n  ]\n }\n});\n\nexport function beforeHotfixDeckModelSource(path,raw){\n return restoreRetirementSource(path,raw,Object.hasOwn(deckModelSources,path)&&deckModelSources[path]);\n}\n\nexport function beforeHotfixRetirementSource(path,raw){\n raw=beforeHotfixDeckModelSource(path,raw);\n raw=beforeHotfixAbandonedMatchSource(path,raw);"
  },
  {
   "at": 647,
   "before": " return (path,...args)=>{\n  const live=read(path,...args);\n  const match=beforeHotfixAbandonedMatchSource(path,live);",
   "after": " return (path,...args)=>{\n  const input=read(path,...args);\n  const live=beforeHotfixDeckModelSource(path,input);\n  if(path.startsWith('src/lua/')&&Object.hasOwn(deckModelSources,path))\n   assert.notStrictEqual(live,input,'fresh current production owner: '+path+' (deck model)');\n  const match=beforeHotfixAbandonedMatchSource(path,live);"
  }
 ]
});

const deckActivationReplayContinuation=Object.freeze({
 "path": "tests/helpers/hotfix-deck-visibility-source.mjs",
 "beforeSha256": "24dfbc009742fde3b15c3631e9d8f46485a4666f34f8953dd234065e355ccea2",
 "beforeBlob": "8cd05306f675e3682ad531f13e01f3674b3c4723",
 "afterSha256": "84107f35285a6f8e9db382bef3d097dd5725ab552e52948185330c68ed59f199",
 "afterBlob": "1159d5b05040fd2a2a3b21d45695576c555ec96d",
 "hunks": [
  {
   "at": 64,
   "before": "\nexport function beforeHotfixDeckVisibility(path,raw){\n const row=receipt(path);\n if(!row)return raw;",
   "after": "\n// #1111 activation ownership extends the exact #1158 visibility reader.\nconst activationReceipts=Object.freeze({\n \"src/lua/abyss_battle_actions.lua\": {\n  \"path\": \"src/lua/abyss_battle_actions.lua\",\n  \"beforeSha256\": \"7a83b3e4574fd9599e6928f67c45ef7a3b8c8414882ea178a3c8b688fefea6f8\",\n  \"beforeBlob\": \"3ea4aaff326c3c57a4b882cfc47632f53032881b\",\n  \"afterSha256\": \"88bdbad7a0a3160d9e3d8a36ba6dde4fffc749d56e12f672942ae8a2e434f923\",\n  \"afterBlob\": \"b93850f4f80635b6226cb0017fab1d200672cf32\",\n  \"hunks\": [\n   {\n    \"at\": 130,\n    \"before\": \"        host.root:SetVisible(active)\\n        if deferRender then return end\\n        if active or self.run or not self.reuseRetiredProjection then\",\n    \"after\": \"        host.root:SetVisible(active)\\n        if deferRender or host.monsterSurfaces.engineDestroyed then return end\\n        if active or self.run or not self.reuseRetiredProjection then\"\n   }\n  ]\n },\n \"src/lua/abyss_game_ui_view.lua\": {\n  \"path\": \"src/lua/abyss_game_ui_view.lua\",\n  \"beforeSha256\": \"226d365a135b911a29966486b3e8ee460bf31e8b1437146a24ab7c83473c6cf5\",\n  \"beforeBlob\": \"9b0c9e3688acef84747b00a9fe4479b85d076f19\",\n  \"afterSha256\": \"d00340c182019d4cfceb9927c0cde357ff9c6db751a0a0a1eb95e9c1d80c6140\",\n  \"afterBlob\": \"3d49108b1c24b5c996b498b4f2dd7faf24e2938b\",\n  \"hunks\": [\n   {\n    \"at\": 310,\n    \"before\": \"\\nlocal function retireSupersededProjection(self,run)\",\n    \"after\": \"\\nlocal function visibilityRunCurrent(self,run,battle)\\n    return not self.disabled and self.run==run and (not run or run.combat==battle)\\nend\\n\\nlocal function retireSupersededProjection(self,run)\"\n   },\n   {\n    \"at\": 320,\n    \"before\": \"    -- Native destruction can reenter the Host or tear down every panel.\\n    return not self.disabled and self.run==run and view.run==run and (not run or run.combat==battle)\\n        and view.rewardRender==revision and self.mode==mode and deck.openSession==session and deck.visible==visible\",\n    \"after\": \"    -- Native destruction can reenter the Host or tear down every panel.\\n    return visibilityRunCurrent(self,run,battle) and view.run==run\\n        and view.rewardRender==revision and self.mode==mode and deck.openSession==session and deck.visible==visible\"\n   },\n   {\n    \"at\": 397,\n    \"before\": \"            menu:SetVisible(inMenu and not self.characterOpen and not self.easterEggOpen)\\n            if visibilityPass~=pass or self.disabled or self.run~=run or (run and run.combat)~=battle then\\n                return nil,nil,false\",\n    \"after\": \"            menu:SetVisible(inMenu and not self.characterOpen and not self.easterEggOpen)\\n            if visibilityPass~=pass or not visibilityRunCurrent(self,run,battle) then\\n                return nil,nil,false\"\n   },\n   {\n    \"at\": 406,\n    \"before\": \"            local coveredPaint=refreshBattleVisibility(run,deckOpen,potionOpen,active,pass,recover)\\n            local onFailure=siblingFailureRecovery(self,deckOpen,recover)\",\n    \"after\": \"            local coveredPaint=refreshBattleVisibility(run,deckOpen,potionOpen,active,pass,recover)\\n            if visibilityPass~=pass or not visibilityRunCurrent(self,run,battle) then return nil,nil,false end\\n            local onFailure=siblingFailureRecovery(self,deckOpen,recover)\"\n   }\n  ]\n },\n \"tests/runtime-ui-hotpaths.test.mjs\": {\n  \"path\": \"tests/runtime-ui-hotpaths.test.mjs\",\n  \"beforeSha256\": \"e1e301e836e93eff89deceb3444eab6c735c803dd0f283a1d618a55280bef757\",\n  \"beforeBlob\": \"b510fa7344862044ae5b08bf86964c65be887998\",\n  \"afterSha256\": \"6dfbdc61b15893dd3f877d5717d22276263eccc1fbcf11ccaeccf4f38df16ee5\",\n  \"afterBlob\": \"0cf0de04095b6acf99318f2d132078c4a463d8f2\",\n  \"hunks\": [\n   {\n    \"at\": 1,\n    \"before\": \"import assert from 'node:assert/strict';\\nimport {readFileSync,writeFileSync,unlinkSync} from 'node:fs';\\nimport {join} from 'node:path';\",\n    \"after\": \"import assert from 'node:assert/strict';\\nimport {readFileSync,writeFileSync,unlinkSync,mkdtempSync,readdirSync,rmSync} from 'node:fs';\\nimport {join} from 'node:path';\"\n   },\n   {\n    \"at\": 6,\n    \"before\": \"import {runLua} from '../scripts/test-lua.mjs';\\nimport {luaString} from '../scripts/build-lua-data.mjs';\\nfor(const name of ['runtime_ui_hotpaths','hand_geometry_cache','potion_drag_hotpath'])test(`runtime UI: ${name}`,()=>{\",\n    \"after\": \"import {runLua} from '../scripts/test-lua.mjs';\\nimport {buildLuaData,luaString} from '../scripts/build-lua-data.mjs';\\nimport {buildUI} from '../scripts/build-ui.mjs';\\nimport {luaTimeoutMs} from '../scripts/ci-timeout-policy.mjs';\\nimport {spawnSync} from 'node:child_process';\\nimport {createRequire} from 'node:module';\\nfor(const name of ['runtime_ui_hotpaths','hand_geometry_cache','potion_drag_hotpath'])test(`runtime UI: ${name}`,()=>{\"\n   },\n   {\n    \"at\": 14,\n    \"before\": \" assert.equal(result.status,0,result.stdout+result.stderr);\\n});\",\n    \"after\": \" assert.equal(result.status,0,result.stdout+result.stderr);\\n});\\ntest('official deck activation stops after native close, cover, or teardown',t=>{\\n const out=mkdtempSync(join(tmpdir(),'deck-cover-activation-'));t.after(()=>rmSync(out,{recursive:true,force:true}));\\n buildLuaData('data',join(out,'abyss_data.lua'));buildUI(out,undefined,{officialAssets:true});\\n const preloads=readdirSync(out).filter(name=>name.endsWith('.lua')).map(name=>\\n  `package.preload[${luaString(name.slice(0,-4))}]=function(...)return assert(loadfile(${luaString(join(out,name).replaceAll('\\\\\\\\','/'))})) (...) end`).join('\\\\n');\\n const body=`package.path='src/lua/?.lua;'..package.path\\\\n${preloads}\\\\ndofile('tests/lua/support/hotfix_deck_cover_activation.lua')`;\\n const require=createRequire(import.meta.url);\\n const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',body],\\n  {encoding:'utf8',timeout:luaTimeoutMs.heavy,maxBuffer:2*1024*1024});\\n assert.ifError(result.error);assert.equal(result.status,0,result.stdout+result.stderr);\\n for(const name of ['activation-close','activation-cover','activation-destroy'])assert.ok(result.stdout.includes('DECK_COVER_ACTIVATION_PASS '+name));\\n});\"\n   }\n  ]\n }\n});\nconst activationReceipt=path=>Object.hasOwn(activationReceipts,path)?activationReceipts[path]:undefined;\n\nfunction restoreDeckVisibility(path,raw,row){\n if(!row)return raw;"
  },
  {
   "at": 150,
   "before": "\nexport function beforeCurrentDeckVisibility(path,raw){\n const previous=beforeHotfixDeckVisibility(path,raw);\n if(path.startsWith('src/lua/')&&receipt(path))\n  assert.notStrictEqual(previous,raw,'fresh current production owner: '+path+' (production source)');\n return previous;",
   "after": "\nexport function beforeHotfixDeckVisibility(path,raw){\n const prior=restoreDeckVisibility(path,raw,activationReceipt(path));\n return restoreDeckVisibility(path,prior,receipt(path));\n}\n\nexport function beforeCurrentDeckVisibility(path,raw){\n const activation=activationReceipt(path);\n const prior=restoreDeckVisibility(path,raw,activation);\n if(path.startsWith('src/lua/')&&activation)\n  assert.notStrictEqual(prior,raw,'fresh current production owner: '+path+' (production source)');\n const previous=restoreDeckVisibility(path,prior,receipt(path));\n if(path.startsWith('src/lua/')&&receipt(path))\n  assert.notStrictEqual(previous,prior,'fresh current production owner: '+path+' (production source)');\n return previous;"
  },
  {
   "at": 167,
   "before": "export function hotfixDeckVisibilityIdentity(path,raw){\n const row=receipt(path);\n if(row&&beforeHotfixDeckVisibility(path,raw)!==raw)return {sha256:row.afterSha256,gitBlob:row.afterBlob};\n}",
   "after": "export function hotfixDeckVisibilityIdentity(path,raw){\n const activation=activationReceipt(path);\n const prior=restoreDeckVisibility(path,raw,activation);\n const row=prior!==raw?activation:receipt(path);\n if(row&&restoreDeckVisibility(path,raw,row)!==raw)return {sha256:row.afterSha256,gitBlob:row.afterBlob};\n}"
  }
 ]
});

const intentVisibilityReplay=Object.freeze([
 {
  "path": "tests/helpers/release-closure-fixture-source.mjs",
  "beforeSha256": "0dbf2322b363b77b177f6c2b31fe49c95f71214451f09cc32f04bfd6a307ecb2",
  "beforeBlob": "d76a5b0a7f4027b27c178261c6fccdb970a56d1f",
  "afterSha256": "ad42445db762ea3067b79baab50a5ee195828c4dc1ea4109a6ffd5cb77cbdc16",
  "afterBlob": "50890e52ed5c50a81653eca8a0e13e639a9ee5b1",
  "hunks": [
   {
    "at": 2602,
    "before": "}\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixAbandonedMatchSource(path,raw);",
    "after": "}\nconst intentVisibilityComparisonBackflow=Object.freeze([\n {\n  \"path\": \"tests/helpers/intent-visibility-vm.mjs\",\n  \"beforeSha256\": \"873779165d8bc25ca5bb2673f76726591931e0ce773f44914b8ce0ba6edf5597\",\n  \"beforeBlob\": \"1fb0be4b656c01c50bb421678b673cdd493983d9\",\n  \"afterSha256\": \"7af31468e561f257c14cd6989f8e423c5d4d060933a60197355f6fb0a86026f5\",\n  \"afterBlob\": \"75774b4947b1a5e7fa23dfbc90da8c8007484a0b\",\n  \"hunks\": [\n   {\n    \"at\": 12,\n    \"before\": \"const execute=source=>{if(lauxlib.luaL_dostring(L,to_luastring(source))!==lua.LUA_OK)throw Error(to_jsstring(lua.lua_tostring(L,-1)));};\\nif(baseline){\",\n    \"after\": \"const execute=source=>{if(lauxlib.luaL_dostring(L,to_luastring(source))!==lua.LUA_OK)throw Error(to_jsstring(lua.lua_tostring(L,-1)));};\\nconst actorPath='src/lua/abyss_battle_render_actors.lua';\\nconst source=readFileSync(actorPath,'utf8');\\nlet sampledSource=source;\\nif(baseline){\"\n   },\n   {\n    \"at\": 18,\n    \"before\": \" if(createHash('sha256').update(before.replaceAll('\\\\r\\\\n','\\\\n')).digest('hex')!=='f535f2d14b15e8af3fe49bf3e3af45900b4cae4fcc8f8ccb29a407cf6fdcc6d9')throw Error('baseline source identity changed');\\n // Keep the immutable pre-cache algorithm, but match the integrated renderer's\\n // exact current art and room dependencies so the workload remains comparable.\\n const sharedDependencies=['local Acts = require(\\\"abyss_acts\\\")',\\\"local LowCostArt=require('abyss_lowcost_art')\\\"];\\n const integrated=readFileSync('src/lua/abyss_battle_render_actors.lua','utf8');\\n for(const dependency of sharedDependencies){\\n  if(integrated.split(dependency).length!==2||before.includes(dependency))throw Error('integrated dependency changed: '+dependency);\\n }\\n const integratedBefore=sharedDependencies.join('\\\\n')+'\\\\n'+before;\\n execute(`package.preload.abyss_battle_render_actors=assert(load(${JSON.stringify(integratedBefore)},'@visibility-before'))`);\\n}\\nconst fixture=readFileSync('tests/lua/support/game_ui_fixture.lua','utf8');\",\n    \"after\": \" if(createHash('sha256').update(before.replaceAll('\\\\r\\\\n','\\\\n')).digest('hex')!=='f535f2d14b15e8af3fe49bf3e3af45900b4cae4fcc8f8ccb29a407cf6fdcc6d9')throw Error('baseline source identity changed');\\n // Both samples need the current actor ports. Disable only the cache hit on the before side.\\n const gate='    if saved and saved.binding==binding and saved.value==value and control.alive~=false then return end';\\n if(source.split(gate).length!==2)throw Error('integrated intent-visibility cache guard changed');\\n sampledSource=source.replace(gate,'    -- Baseline: always submit the native visibility write.');\\n}\\nlua.lua_getglobal(L,to_luastring('package'));\\nlua.lua_getfield(L,-1,to_luastring('preload'));\\nconst bytes=to_luastring(sampledSource);\\nif(lauxlib.luaL_loadbuffer(L,bytes,bytes.length,to_luastring('@'+actorPath))!==lua.LUA_OK)\\n throw Error(to_jsstring(lua.lua_tostring(L,-1)));\\nlua.lua_setfield(L,-2,to_luastring('abyss_battle_render_actors'));\\nlua.lua_pop(L,2);\\nconsole.log('VISIBILITY_SOURCE '+createHash('sha256').update(sampledSource).digest('hex'));\\nconst fixture=readFileSync('tests/lua/support/game_ui_fixture.lua','utf8');\"\n   },\n   {\n    \"at\": 34,\n    \"before\": \"lua.lua_pushstring(L,to_luastring(fixture.replace(needle,'ABYSS_HOST_CONTROL(self); '+needle)));lua.lua_setglobal(L,to_luastring('BASELINE_FIXTURE'));\\nconst rows=[];let previous=[0,0,0,0,0],previousProperties={};\\nlua.lua_pushjsfunction(L,state=>{\\n const current=previous.map((_,i)=>lua.lua_tonumber(state,i+2));\\n const properties={};lua.lua_pushnil(state);\",\n    \"after\": \"lua.lua_pushstring(L,to_luastring(fixture.replace(needle,'ABYSS_HOST_CONTROL(self); '+needle)));lua.lua_setglobal(L,to_luastring('BASELINE_FIXTURE'));\\nconst rows=[];let previous=[0,0,0,0,0],previousProperties={},previousVisibleCalls=0;\\nlua.lua_pushjsfunction(L,state=>{\\n const current=previous.map((_,i)=>lua.lua_tonumber(state,i+2));\\n lua.lua_getfield(state,7,to_luastring('SetVisible'));\\n const visibleCalls=lua.lua_tonumber(state,-1);lua.lua_pop(state,1);\\n const properties={};lua.lua_pushnil(state);\"\n   },\n   {\n    \"at\": 42,\n    \"before\": \" rows.push({phase:to_jsstring(lua.lua_tostring(state,1)),counts:current.map((value,i)=>value-previous[i]),\\n  properties:Object.fromEntries(Object.entries(properties).map(([key,value])=>[key,value-(previousProperties[key]??0)]))});\\n previous=current;previousProperties=properties;return 0;\\n});lua.lua_setglobal(L,to_luastring('BASELINE_MARK'));\",\n    \"after\": \" rows.push({phase:to_jsstring(lua.lua_tostring(state,1)),counts:current.map((value,i)=>value-previous[i]),\\n  visibility:[visibleCalls-previousVisibleCalls,(properties.visible??0)-(previousProperties.visible??0)],\\n  properties:Object.fromEntries(Object.entries(properties).map(([key,value])=>[key,value-(previousProperties[key]??0)]))});\\n previous=current;previousProperties=properties;previousVisibleCalls=visibleCalls;return 0;\\n});lua.lua_setglobal(L,to_luastring('BASELINE_MARK'));\"\n   }\n  ]\n },\n {\n  \"path\": \"tests/intent-visibility-cache.test.mjs\",\n  \"beforeSha256\": \"f06867480117cd768d2eb072af89f3e2faaabfdc395023eab053fa7b08b2cbf1\",\n  \"beforeBlob\": \"acf7d9073e4ec212c498933ed668debc75d2b67a\",\n  \"afterSha256\": \"588d6236310e872b3ba91fad17d47af3ba049938c58cb4af79ff8c661cb59b78\",\n  \"afterBlob\": \"185bd563fbf9fceee214bb70bae733628e2f4b48\",\n  \"hunks\": [\n   {\n    \"at\": 36,\n    \"before\": \"  const counts=r.stdout.split('\\\\n').filter(line=>line.startsWith('VISIBILITY_COUNTS '));assert.equal(counts.length,1);\\n  return {side,graph:graphs[0],counts:JSON.parse(counts[0].slice('VISIBILITY_COUNTS '.length))};\\n });\\n assert.equal(samples[1].graph,samples[0].graph,'complete final Host/run/native graph changed');\\n const idle=samples.map(s=>s.counts.find(row=>row.phase==='idle-300'));\\n // Entrance assertions now require the fixture to mirror each position write\\n // into anchoredPositionX/Y, which are measured separately below.\\n // The enemy name visibility guard saves one setter and property write per idle frame.\\n const anchorMirrors=idle.map(row=>(row.properties.anchoredPositionX??0)+(row.properties.anchoredPositionY??0));\\n assert.deepEqual(anchorMirrors,[1800,1800]);\\n assert.deepEqual(idle.map((row,i)=>row.counts.map((count,index)=>index===3?count-anchorMirrors[i]:count)),\\n  [[900,0,3600,7200,0],[900,0,1500,5100,0]]);\\n for(let i=0;i<samples[0].counts.length;i++)for(const index of [0,1,4])assert.equal(samples[0].counts[i].counts[index],samples[1].counts[i].counts[index],'require/load/snapshot workload changed');\\n mkdirSync('build/intent-visibility',{recursive:true});\\n writeFileSync('build/intent-visibility/equivalence.json',JSON.stringify({\\n  beforeSource:createHash('sha256').update(readFileSync('tests/fixtures/intent-visibility/before.lua')).digest('hex'),\\n  afterSource:createHash('sha256').update(readFileSync('src/lua/abyss_battle_render_actors.lua')).digest('hex'),\\n  graphBytes:Buffer.byteLength(samples[0].graph),graphSha256:createHash('sha256').update(samples[0].graph).digest('hex'),\",\n    \"after\": \"  const counts=r.stdout.split('\\\\n').filter(line=>line.startsWith('VISIBILITY_COUNTS '));assert.equal(counts.length,1);\\n  const source=r.stdout.match(/^VISIBILITY_SOURCE ([a-f0-9]{64})\\\\r?$/m);\\n  assert.ok(source,'missing measured actor source digest');\\n  return {side,source:source[1],graph:graphs[0],counts:JSON.parse(counts[0].slice('VISIBILITY_COUNTS '.length))};\\n });\\n const [before,after]=samples;\\n const actorSource=createHash('sha256').update(readFileSync('src/lua/abyss_battle_render_actors.lua')).digest('hex');\\n assert.equal(after.source,actorSource,'after sample must run exact production actor source');\\n assert.notEqual(before.source,actorSource,'before sample must disable cache hits');\\n assert.equal(after.graph,before.graph,'complete final Host/run/native graph changed');\\n assert.deepEqual(before.counts.map(row=>row.phase),after.counts.map(row=>row.phase));\\n const idle=samples.map(s=>s.counts.find(row=>row.phase==='idle-300'));\\n // The shared fixture mirrors each position write into anchoredPositionX/Y.\\n const anchorMirrors=idle.map(row=>(row.properties.anchoredPositionX??0)+(row.properties.anchoredPositionY??0));\\n assert.deepEqual(anchorMirrors,[1800,1800]);\\n assert.deepEqual(idle.map(row=>row.counts),[[900,0,3300,8700,0],[900,0,1500,6900,0]]);\\n assert.deepEqual(idle.map(row=>row.visibility),[[1800,1800],[0,0]]);\\n for(let i=0;i<before.counts.length;i++){\\n  const a=before.counts[i],b=after.counts[i];\\n  for(const index of [0,1,4])assert.equal(a.counts[index],b.counts[index],'require/load/snapshot workload changed');\\n  assert.equal(a.counts[2]-a.visibility[0],b.counts[2]-b.visibility[0],`${a.phase}: non-visibility native calls changed`);\\n  assert.equal(a.counts[3]-a.visibility[1],b.counts[3]-b.visibility[1],`${a.phase}: non-visibility writes changed`);\\n }\\n mkdirSync('build/intent-visibility',{recursive:true});\\n writeFileSync('build/intent-visibility/equivalence.json',JSON.stringify({\\n  beforeSource:before.source,afterSource:after.source,\\n  historicalBeforeSource:createHash('sha256').update(readFileSync('tests/fixtures/intent-visibility/before.lua')).digest('hex'),\\n  graphBytes:Buffer.byteLength(samples[0].graph),graphSha256:createHash('sha256').update(samples[0].graph).digest('hex'),\"\n   }\n  ]\n },\n {\n  \"path\": \"tests/helpers/integrated-ci-source.mjs\",\n  \"beforeSha256\": \"2f7542fdeebd2b7fa58080883efa3d40f52bfc59199bc5a6f6711c86a6df76b0\",\n  \"beforeBlob\": \"88a42e54559e7fe5c900d0f00439755a9cd57d64\",\n  \"afterSha256\": \"f923c4a636bea1d1da7ea5711e31907bef8d39a15a69646077ea6a468636f209\",\n  \"afterBlob\": \"98d3b98c771512ddd396ab594d9d182b8ca05d32\",\n  \"hunks\": [\n   {\n    \"at\": 58,\n    \"before\": \"const relicCloseoutOwner='tests/helpers/closeout-ci-source.mjs';\\nconst integratedEvidenceSuccessors=Object.freeze({\",\n    \"after\": \"const relicCloseoutOwner='tests/helpers/closeout-ci-source.mjs';\\nconst intentVisibilityVm='tests/helpers/intent-visibility-vm.mjs';\\nconst integratedEvidenceSuccessors=Object.freeze({\"\n   },\n   {\n    \"at\": 105,\n    \"before\": \" 'tests/deck-browser-reveal-reuse.test.mjs':jsInventorySuccessors['tests/deck-browser-reveal-reuse.test.mjs'],\\n 'tests/helpers/intent-visibility-vm.mjs':{\\n  sha256:'873779165d8bc25ca5bb2673f76726591931e0ce773f44914b8ce0ba6edf5597',gitBlob:'1fb0be4b656c01c50bb421678b673cdd493983d9',\\n },\",\n    \"after\": \" 'tests/deck-browser-reveal-reuse.test.mjs':jsInventorySuccessors['tests/deck-browser-reveal-reuse.test.mjs'],\\n [intentVisibilityVm]:{\\n  sha256:'7af31468e561f257c14cd6989f8e423c5d4d060933a60197355f6fb0a86026f5',gitBlob:'75774b4947b1a5e7fa23dfbc90da8c8007484a0b',\\n },\"\n   },\n   {\n    \"at\": 142,\n    \"before\": \" if(!exactSourceMatches(source,binding))return false;\\n if(path!==relicCloseoutOwner&&path!=='.release-please-manifest.json'&&path!=='scripts/verify-delivery.mjs')return true;\\n const lf=norm(source);\",\n    \"after\": \" if(!exactSourceMatches(source,binding))return false;\\n if(path!==relicCloseoutOwner&&path!=='.release-please-manifest.json'&&path!=='scripts/verify-delivery.mjs'\\n   &&path!==intentVisibilityVm)return true;\\n const lf=norm(source);\"\n   },\n   {\n    \"at\": 184,\n    \"before\": \"export function assertIntegratedCurrent(read=readFileSync){\\n const rawRead=assertReleaseBootstrapCiCurrent(read);\",\n    \"after\": \"export function assertIntegratedCurrent(read=readFileSync){\\n const readLive=read;\\n const rawRead=assertReleaseBootstrapCiCurrent(read);\"\n   },\n   {\n    \"at\": 189,\n    \"before\": \"  const binding=integratedEvidenceSuccessors[path];\\n  const raw=binding?rawRead(path,'utf8'):read(path,'utf8');\\n  let source=path==='package.json'?checkedActorAlphaBuildPredecessor(path,raw):raw;\",\n    \"after\": \"  const binding=integratedEvidenceSuccessors[path];\\n  const current=binding?rawRead:read;\\n  const raw=(path===intentVisibilityVm?readLive:current)(path,'utf8');\\n  let source=path==='package.json'?checkedActorAlphaBuildPredecessor(path,raw):raw;\"\n   }\n  ]\n }\n]);\nexport function beforeIntentVisibilityComparison(path,raw){\n const row=intentVisibilityComparisonBackflow.find(owner=>owner.path===path);\n return beforeReleaseInventoryReplayTest(path,raw,row);\n}\n\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeIntentVisibilityComparison(path,raw);\n raw=beforeHotfixAbandonedMatchSource(path,raw);"
   }
  ]
 },
 {
  "path": "tests/helpers/fork-preflight-source.mjs",
  "beforeSha256": "75637efab02643cc97c3cdd5c8e55d2e0d6b978c2521280822a4c2ff48446fa2",
  "beforeBlob": "36fd4134c0e41057ca31e440742c749bbb3a6543",
  "afterSha256": "ed431ceafbb0de48d92bf8cd797cbc017bb1c2d3bd7dead9cca5067918e309ca",
  "afterBlob": "6a04061358af2284175676f53afd8936c5b0d374",
  "hunks": [
   {
    "at": 3,
    "before": "import {beforeKnownMasterBackflowSource,beforeMasterBackflowSource,productionReadingBackflowOwns} from './master-backflow-source.mjs';\nimport {beforeReleaseClosureFixture} from './release-closure-fixture-source.mjs';\nimport {beforePosixDeadlineWorkflow,beforeWindowsDeadlineWorkflow} from './auto-merge-workflow.mjs';",
    "after": "import {beforeKnownMasterBackflowSource,beforeMasterBackflowSource,productionReadingBackflowOwns} from './master-backflow-source.mjs';\nimport {beforeIntentVisibilityComparison,beforeReleaseClosureFixture} from './release-closure-fixture-source.mjs';\nimport {beforePosixDeadlineWorkflow,beforeWindowsDeadlineWorkflow} from './auto-merge-workflow.mjs';"
   },
   {
    "at": 1348,
    "before": "function beforeCalibrationReplayOwner(path,source){\n if(path==='tests/lore-v2.test.mjs'||path==='tests/act1-choice-responsibilities.test.mjs'",
    "after": "function beforeCalibrationReplayOwner(path,source){\n source=beforeIntentVisibilityComparison(path,source);\n if(path==='tests/lore-v2.test.mjs'||path==='tests/act1-choice-responsibilities.test.mjs'"
   },
   {
    "at": 1598,
    "before": "function beforeV25DeadlineIntegrated(path,source){\n if(path!==integratedFixture||!exactCheckoutSource(source,v25DeadlineIntegratedSuccessor))return source;",
    "after": "function beforeV25DeadlineIntegrated(path,source){\n if(path===integratedFixture)source=beforeIntentVisibilityComparison(path,source);\n if(path!==integratedFixture||!exactCheckoutSource(source,v25DeadlineIntegratedSuccessor))return source;"
   }
  ]
 }
]);

const candleSelectionContinuation=Object.freeze({
 path:'tests/helpers/ui-selection-current-source.mjs',
 beforeSha256:choiceEntranceContinuation.afterSha256,
 beforeBlob:choiceEntranceContinuation.afterBlob,
 afterSha256:'b580dd4aa4fa7fd7ef558b2b2ac268775279c08d7f7c40dc22eca4a526d63c81',
 afterBlob:'1187511be19e386e8deda5caae31010c7bfb749d',
 hunks:[
  {at:740,
   before:" ]\n});\nconst starterBrowserThemePath='tests/sts-character-browser.test.mjs';\n// Match only the reviewed generated-theme fixture before continuing the older",
   after:" ]\n});\nconst candleCopierReceipt=Object.freeze({\n current:{sha256:'bdf626ff3d3014338161c8b2fe4a5ccc10281c595adbffc8f7f9e38775994ae9',gitBlob:'e7b13408a49b15cfe111dc84bb7d8cde83ac8833'},\n previous:sharedRuntimeReuseCopier.current,\n hunks:[\n  {at:977,\n   before:\" ]\\n});\\nfunction beforeReleaseReplayReader(path,raw){\\n if(path===runtime)return beforeSharedReleaseRuntimeReplay(path,raw);\",\n   after:\" ]\\n});\\nconst candleReplayReaders=Object.freeze({\\n 'tests/helpers/master-backflow-source.mjs':{\\n  current:{sha256:'300fb3041f0fdcba312af79edc0e43964ee8367a4296399cdba23577687e3ad7',gitBlob:'6fb1cb4821f8d64fc4fbaf87852ea19cf539f5de'},\\n  previous:{sha256:'6014caac1014eae826148c7da3c2d7d3d3bb585ea7c168e247d974c5503d7b67',gitBlob:'a8d83792b7dbe0ae780c97469b2882d0114c732a'},\\n  hunks:[{\\n   at:41,\\n   before:\\\"  ['src/lua/abyss_game_ui_view.lua', ['817eb3428c3fc0bb081a11015212520f445f018368c2028a8c5e4216747eb178', '94addcbe13c7dd643469e0c1bf33062ed27a8a7a']],\\\",\\n   after:\\\"  ['src/lua/abyss_game_ui_view.lua', ['817eb3428c3fc0bb081a11015212520f445f018368c2028a8c5e4216747eb178', '94addcbe13c7dd643469e0c1bf33062ed27a8a7a']],\\\\n  ['src/lua/abyss_lowcost_art.lua', ['db6f8a788780df28d37e4256579660796f72881ccd6c7a6994f2aeaf1ec7fa4f', '5857b7b5842e9013ba42c0c0f5f4776bb1fae197']],\\\",\\n  }],\\n },\\n 'tests/helpers/input-retirement-source.mjs':{\\n  current:{sha256:'a117d223920ac42e574208779e4bd4ad4f86a40befe2298a0bcc19e0476c88db',gitBlob:'3f4a9e4c3a128ab2f5e71147eac7eb9d9d7a63c4'},\\n  previous:{sha256:'e52b313959cd8834b1769546603f0d1212563d4b1c9d8592f970abf6f3afc4ba',gitBlob:'7aeedadf169523e27bc697d9db7aa44821847733'},\\n  hunks:[{\\n   at:290,\\n   before:'}\\\\n\\\\nexport function beforeInputRetirementStsSuite(paths,read,trustSuccessors){',\\n   after:\\\"}\\\\n\\\\nconst relicViewInputPath='tests/relic-view-input.test.mjs';\\\\nconst relicViewInputWithCandle=Object.freeze({\\\\n sha256:'885ca727f1333013e0975b1cb7a4eb6a099436265d6fd588d980f348abf7c607',\\\\n gitBlob:'469a2f02ab8b3611346c06a9bd73fff47eac97ba',\\\\n});\\\\nexport function beforeInputRetirementStsSuite(paths,read,trustSuccessors){\\\",\\n  },{\\n   at:303,\\n   before:\\\"  assert(names.delete(path)&&matches(read(path,'utf8'),identity),'fresh new StS inventory source: '+path);\\\",\\n   after:\\\"  const message='fresh new StS inventory source: '+path;\\\\n  assert(names.delete(path),message);\\\\n  const source=read(path,'utf8');\\\\n  const exact=matches(source,identity)||path===relicViewInputPath&&matches(source,relicViewInputWithCandle);\\\\n  assert(exact,message);\\\",\\n  }],\\n },\\n});\\nfunction beforeExactReplayReader(path,raw,readers){\\n if(!Object.hasOwn(readers,path))return raw;\\n const {current,previous,hunks}=readers[path];\\n const text=integrationClosureBytes(path,raw).toString('utf8');\\n if(!exactSourceMatches(text,current))return raw;\\n const crlf=text.replaceAll('\\\\n','\\\\r\\\\n');\\n assert(raw.equals(Buffer.from(text))||raw.equals(Buffer.from(crlf)),'uniform release replay owner: '+path);\\n const prior=restoreExactFixtureHunks({path,beforeSha256:previous.sha256,afterSha256:current.sha256,hunks},path,text);\\n assert(exactSourceMatches(prior,previous),'exact release replay owner predecessor: '+path);\\n return Buffer.from(prior);\\n}\\nfunction beforeReleaseReplayReader(path,raw){\\n if(path===runtime)return beforeSharedReleaseRuntimeReplay(path,raw);\",\n  },\n  {at:1026,\n   before:\"  }\\n }\\n if(!Object.hasOwn(releaseReplayReaders,path))return raw;\\n const {current,previous,hunks}=releaseReplayReaders[path];\\n const text=integrationClosureBytes(path,raw).toString('utf8');\\n if(!exactSourceMatches(text,current))return raw;\\n const crlf=text.replaceAll('\\\\n','\\\\r\\\\n');\\n assert(raw.equals(Buffer.from(text))||raw.equals(Buffer.from(crlf)),'uniform release replay owner: '+path);\\n const prior=restoreExactFixtureHunks({path,beforeSha256:previous.sha256,afterSha256:current.sha256,hunks},path,text);\\n assert(exactSourceMatches(prior,previous),'exact release replay owner predecessor: '+path);\\n return Buffer.from(prior);\\n}\\nfunction beforeReviewedCopySource(path,raw){\",\n   after:\"  }\\n }\\n return beforeExactReplayReader(path,raw,releaseReplayReaders);\\n}\\nfunction beforeReviewedCopySource(path,raw){\",\n  },\n  {at:1054,\n   before:\"  assert((path.startsWith('tests/helpers/')||path.startsWith('tests/fixtures/'))&&!path.split('/').includes('..'),'fixed helper path');\\n  const source=join(sourceDirectory,path),bytes=readFileSync(source);\\n  const raw=liveSource&&!exactRelease?beforeReleaseReplayReader(path,bytes):bytes;\\n  let prior=raw;\\n  if(exactRelease){\",\n   after:\"  assert((path.startsWith('tests/helpers/')||path.startsWith('tests/fixtures/'))&&!path.split('/').includes('..'),'fixed helper path');\\n  const source=join(sourceDirectory,path),bytes=readFileSync(source);\\n  const bound=liveSource?beforeExactReplayReader(path,bytes,candleReplayReaders):bytes;\\n  const raw=liveSource&&!exactRelease?beforeReleaseReplayReader(path,bound):bound;\\n  let prior=raw;\\n  if(exactRelease){\",\n  },\n ],\n});\nconst starterBrowserThemePath='tests/sts-character-browser.test.mjs';\n// Match only the reviewed generated-theme fixture before continuing the older",
  },
  {at:797,
   before:" if(path===mapRouteIconFixturePath)return rewardTitleSources[path];\n if(path===selectionLayoutPath)return releaseSelectionOverlay;\n if(path===copierPath)return sharedRuntimeReuseCopier;\n if(path===returnedReadingReplayPath)return selectionRawEntranceReplay;\n return combinedReceipt(path)??receipt(path);",
   after:" if(path===mapRouteIconFixturePath)return rewardTitleSources[path];\n if(path===selectionLayoutPath)return releaseSelectionOverlay;\n if(path===copierPath)return candleCopierReceipt;\n if(path===returnedReadingReplayPath)return selectionRawEntranceReplay;\n return combinedReceipt(path)??receipt(path);",
  },
  {at:813,
   before:"}\n\nexport function beforeSelectionReceiptSource(path,source){\n if(path===starterBrowserThemePath)source=beforeReceipt(path,source,starterBrowserThemeReceipt);",
   after:"}\n\nexport function beforeCandleCopier(path,source){\n return path===copierPath?beforeReceipt(path,source,candleCopierReceipt):source;\n}\n\nexport function beforeSelectionReceiptSource(path,source){\n if(path===starterBrowserThemePath)source=beforeReceipt(path,source,starterBrowserThemeReceipt);",
  },
  {at:826,
   before:"  source=beforeReceipt(path,beforeReceipt(path,beforeReleaseEnemyClearance(path,beforeHotfixNeowRender(path,source)),selectionRawEntranceReplay),returnedReadingReplay);\n }\n if(path===copierPath)source=beforeReceipt(path,beforeReceipt(path,source,sharedRuntimeReuseCopier),sharedRuntimeCopier);\n if(path===copierPath)source=beforeReceipt(path,beforeReceipt(path,source,currentDetachedCopier),tinyHouseTraceCopier);\n if(path===copierPath)source=beforeReceipt(path,source,releaseDetachedBackflowCopier);",
   after:"  source=beforeReceipt(path,beforeReceipt(path,beforeReleaseEnemyClearance(path,beforeHotfixNeowRender(path,source)),selectionRawEntranceReplay),returnedReadingReplay);\n }\n if(path===copierPath){\n  source=beforeCandleCopier(path,source);\n  source=beforeReceipt(path,beforeReceipt(path,source,sharedRuntimeReuseCopier),sharedRuntimeCopier);\n }\n if(path===copierPath)source=beforeReceipt(path,beforeReceipt(path,source,currentDetachedCopier),tinyHouseTraceCopier);\n if(path===copierPath)source=beforeReceipt(path,source,releaseDetachedBackflowCopier);",
  },
 ],
});

const deckActorFailureReplay=Object.freeze({
 "path": "tests/helpers/hotfix-deck-visibility-source.mjs",
 "beforeSha256": "84107f35285a6f8e9db382bef3d097dd5725ab552e52948185330c68ed59f199",
 "beforeBlob": "1159d5b05040fd2a2a3b21d45695576c555ec96d",
 "afterSha256": "8acd4a105958cdf0c335b67fab37b2dd5118534a4b2166fc53dbf532ea874e1c",
 "afterBlob": "6c92e70280d789ec81e3ed638c34c3a0e79a312b",
 "hunks": [
  {
   "at": 135,
   "before": "const activationReceipt=path=>Object.hasOwn(activationReceipts,path)?activationReceipts[path]:undefined;\n\nfunction restoreDeckVisibility(path,raw,row){\n if(!row)return raw;",
   "after": "const activationReceipt=path=>Object.hasOwn(activationReceipts,path)?activationReceipts[path]:undefined;\n\n// #1111 native actor failure follows the retained activation proof.\nconst actorFailureReceipt=Object.freeze({\n \"path\": \"src/lua/abyss_battle_render_actors.lua\",\n \"beforeSha256\": \"ec132fafa212b9a57cbaaa7ce340aec31d2a50d6b91a08b5733718ae6d8fb7a2\",\n \"beforeBlob\": \"3f3674458bc5d740a339a2b5314d0dc3e21cb93d\",\n \"afterSha256\": \"4324e743fe30f9633163653918f4a62b6199e93c4e967ac81f37204bea2811d5\",\n \"afterBlob\": \"7ad93b4a5cf6fdb170946a13b5e8d5345202f902\",\n \"hunks\": [\n  {\n   \"at\": 355,\n   \"before\": \"    end\\n    local function suspendEnemies(rows)\\n        local ok,why=pcall(function()\\n            host.monsterSurfaces:select(rows,owner.run.combat)\",\n   \"after\": \"    end\\n    local function suspendEnemies(rows)\\n        local revision=owner.rewardRender\\n        local ok,why=pcall(function()\\n            host.monsterSurfaces:select(rows,owner.run.combat)\"\n  },\n  {\n   \"at\": 365,\n   \"before\": \"        end)\\n        if not ok then\\n            local cleaned,reason=pcall(owner.releaseMonsterSurfaces,owner)\\n            error(tostring(why)..(cleaned and '' or '; cleanup: '..tostring(reason)))\\n        end\\n    end\",\n   \"after\": \"        end)\\n        if not ok then\\n            -- A native callback can synchronously publish a newer render.\\n            if owner.rewardRender==revision or owner.completedRender~=owner.rewardRender then\\n                pcall(owner.releaseMonsterSurfaces,owner)\\n            end\\n            error(why,0)\\n        end\\n    end\"\n  }\n ]\n});\nconst actorFailure=path=>path===actorFailureReceipt.path?actorFailureReceipt:undefined;\n\nfunction restoreDeckVisibility(path,raw,row){\n if(!row)return raw;"
  },
  {
   "at": 172,
   "before": "\nexport function beforeHotfixDeckVisibility(path,raw){\n const prior=restoreDeckVisibility(path,raw,activationReceipt(path));\n return restoreDeckVisibility(path,prior,receipt(path));\n}\n\nexport function beforeCurrentDeckVisibility(path,raw){\n const activation=activationReceipt(path);\n const prior=restoreDeckVisibility(path,raw,activation);\n if(path.startsWith('src/lua/')&&activation)\n  assert.notStrictEqual(prior,raw,'fresh current production owner: '+path+' (production source)');\n const previous=restoreDeckVisibility(path,prior,receipt(path));\n if(path.startsWith('src/lua/')&&receipt(path))",
   "after": "\nexport function beforeHotfixDeckVisibility(path,raw){\n const actor=restoreDeckVisibility(path,raw,actorFailure(path));\n const prior=restoreDeckVisibility(path,actor,activationReceipt(path));\n return restoreDeckVisibility(path,prior,receipt(path));\n}\n\nexport function beforeCurrentDeckVisibility(path,raw){\n const actor=restoreDeckVisibility(path,raw,actorFailure(path));\n if(actorFailure(path))\n  assert.notStrictEqual(actor,raw,'fresh current production owner: '+path+' (production source)');\n const activation=activationReceipt(path);\n const prior=restoreDeckVisibility(path,actor,activation);\n if(path.startsWith('src/lua/')&&activation)\n  assert.notStrictEqual(prior,actor,'fresh current production owner: '+path+' (production source)');\n const previous=restoreDeckVisibility(path,prior,receipt(path));\n if(path.startsWith('src/lua/')&&receipt(path))"
  },
  {
   "at": 192,
   "before": "\nexport function hotfixDeckVisibilityIdentity(path,raw){\n const activation=activationReceipt(path);\n const prior=restoreDeckVisibility(path,raw,activation);",
   "after": "\nexport function hotfixDeckVisibilityIdentity(path,raw){\n const actor=actorFailure(path);\n if(actor&&restoreDeckVisibility(path,raw,actor)!==raw)return {sha256:actor.afterSha256,gitBlob:actor.afterBlob};\n const activation=activationReceipt(path);\n const prior=restoreDeckVisibility(path,raw,activation);"
  }
 ]
});
const intentVisibilityIntegrationReplay=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "ad42445db762ea3067b79baab50a5ee195828c4dc1ea4109a6ffd5cb77cbdc16",
 "beforeBlob": "50890e52ed5c50a81653eca8a0e13e639a9ee5b1",
 "afterSha256": "8ab229504fef07a7c313655fb51363987d29d83725f3bfc87ee873b8aa628760",
 "afterBlob": "768ed76c5ef2fa4036befb88e00aa985245363ed",
 "hunks": [
  {
   "at": 2680,
   "before": " }\n]);\nexport function beforeIntentVisibilityComparison(path,raw){\n const row=intentVisibilityComparisonBackflow.find(owner=>owner.path===path);\n return beforeReleaseInventoryReplayTest(path,raw,row);",
   "after": " }\n]);\nconst intentVisibilityIntegratedInputContinuation=Object.freeze({\n \"path\": \"tests/helpers/integrated-ci-source.mjs\",\n \"beforeSha256\": \"f923c4a636bea1d1da7ea5711e31907bef8d39a15a69646077ea6a468636f209\",\n \"beforeBlob\": \"98d3b98c771512ddd396ab594d9d182b8ca05d32\",\n \"afterSha256\": \"7cbfa460bd749d564678cf192532326cf70398cba8de5e050c67142ba337609a\",\n \"afterBlob\": \"b23cdea72c9671a2ddd4c97b57f0b471da1f0e6e\",\n \"hunks\": [\n  {\n   \"at\": 58,\n   \"before\": \"const relicCloseoutOwner='tests/helpers/closeout-ci-source.mjs';\\nconst intentVisibilityVm='tests/helpers/intent-visibility-vm.mjs';\\nconst integratedEvidenceSuccessors=Object.freeze({\\n // #1047 replaced the legacy artifact handoff with the unified GIL workflow.\",\n   \"after\": \"const relicCloseoutOwner='tests/helpers/closeout-ci-source.mjs';\\nconst intentVisibilityVm='tests/helpers/intent-visibility-vm.mjs';\\nconst priorIntentVisibilityVm=Object.freeze({\\n sha256:'873779165d8bc25ca5bb2673f76726591931e0ce773f44914b8ce0ba6edf5597',gitBlob:'1fb0be4b656c01c50bb421678b673cdd493983d9',\\n});\\nconst integratedEvidenceSuccessors=Object.freeze({\\n // #1047 replaced the legacy artifact handoff with the unified GIL workflow.\"\n  },\n  {\n   \"at\": 152,\n   \"before\": \" const binding=Object.hasOwn(integratedEvidenceSuccessors,path)?integratedEvidenceSuccessors[path]\\n  :Object.hasOwn(luaFixtureSuccessors,path)?luaFixtureSuccessors[path]:undefined;\\n if(!binding||!matchesIntegratedEvidence(path,source,binding))return source;\\n const prior=integratedCiProof.files[path].current.source;\\n return source.includes('\\\\r\\\\n')?prior.replaceAll('\\\\n','\\\\r\\\\n'):prior;\",\n   \"after\": \" const binding=Object.hasOwn(integratedEvidenceSuccessors,path)?integratedEvidenceSuccessors[path]\\n  :Object.hasOwn(luaFixtureSuccessors,path)?luaFixtureSuccessors[path]:undefined;\\n if(!binding||!matchesIntegratedEvidence(path,source,binding)&&\\n    (path!==intentVisibilityVm||!matchesIntegratedEvidence(path,source,priorIntentVisibilityVm)))return source;\\n const prior=integratedCiProof.files[path].current.source;\\n return source.includes('\\\\r\\\\n')?prior.replaceAll('\\\\n','\\\\r\\\\n'):prior;\"\n  }\n ]\n});\nexport function beforeIntentVisibilityComparison(path,raw){\n raw=beforeReleaseInventoryReplayTest(path,raw,intentVisibilityIntegratedInputContinuation);\n const row=intentVisibilityComparisonBackflow.find(owner=>owner.path===path);\n return beforeReleaseInventoryReplayTest(path,raw,row);"
  }
 ]
});
const coveredHandHelperReplay={
 "path": "tests/helpers/hotfix-deck-visibility-source.mjs",
 "beforeSha256": "8acd4a105958cdf0c335b67fab37b2dd5118534a4b2166fc53dbf532ea874e1c",
 "beforeBlob": "6c92e70280d789ec81e3ed638c34c3a0e79a312b",
 "afterSha256": "5bf31048c09b45375c6e46c417f069158f9a3a1b945ba9dee437ae3b9b7e42aa",
 "afterBlob": "6421e9c0d38eb49984b804347abab6df67c6482d",
 "hunks": [
  {
   "at": 173,
   "before": "export function beforeHotfixDeckVisibility(path,raw){",
   "after": "const coveredHandReplay=Object.freeze([\n {\n  \"path\": \"src/lua/abyss_battle_card_glow.lua\",\n  \"beforeSha256\": \"7da4b18179429741a680bf8ad3277f77857127817ff7138c1faf0cd59bbe9097\",\n  \"beforeBlob\": \"dc793fd0b7a67b693dcaa67cdc6fc2bfe2a63cc9\",\n  \"afterSha256\": \"a98ca07fabe1f86061c98376f71bb63d0e73ce0bb0ac9bbcfface125a6dc711e\",\n  \"afterBlob\": \"1b9e630f56ca572c73e24f7e9580ef541ad2f3ea\",\n  \"hunks\": [\n   {\n    \"at\": 24,\n    \"before\": \"function M.clear(box)\",\n    \"after\": \"local function clearCurrent(current)return not current or current()end\\nlocal function hideClearedPart(control,current)\\n    if not clearCurrent(current) then return false end\\n    if not control or control.alive==false then return true end\\n    local accepted=control:SetVisible(false)\\n    return clearCurrent(current) and (not current or accepted~=false)\\nend\\nfunction M.clear(box,current)\\n    if not clearCurrent(current) then return false end\"\n   },\n   {\n    \"at\": 34,\n    \"before\": \"    if not state then return end\",\n    \"after\": \"    if not state then return true end\"\n   },\n   {\n    \"at\": 38,\n    \"before\": \"    if box.alive==false then return end\",\n    \"after\": \"    if not clearCurrent(current) then return false end\\n    if box.alive==false then return end\"\n   },\n   {\n    \"at\": 41,\n    \"before\": \"    if not rim or rim.alive==false then return end\",\n    \"after\": \"    if not clearCurrent(current) then return false end\\n    if not rim or rim.alive==false then return end\"\n   },\n   {\n    \"at\": 44,\n    \"before\": \"    if soft and soft.alive~=false then soft:SetVisible(false)end\",\n    \"after\": \"    if not hideClearedPart(soft,current) then return false end\"\n   },\n   {\n    \"at\": 47,\n    \"before\": \"        if pulse and pulse.alive~=false then pulse:SetVisible(false)end\",\n    \"after\": \"        if not hideClearedPart(pulse,current) then return false end\"\n   },\n   {\n    \"at\": 49,\n    \"before\": \"end\",\n    \"after\": \"    return true\\nend\"\n   }\n  ]\n },\n {\n  \"path\": \"src/lua/abyss_battle_card_view.lua\",\n  \"beforeSha256\": \"3f988c7bd597c7b8fe73d870ee478c0b82a7baf019b83574288bfa93c9ac583b\",\n  \"beforeBlob\": \"88efabc14be85370cf5b5b8cf1f186c806623619\",\n  \"afterSha256\": \"de29fb6d9d681ad30a72581452b81b3dc0d53e1595a5b6ca42496c8f6f702bbb\",\n  \"afterBlob\": \"226d423b6436bce3afdea628a82e1d08ce717e78\",\n  \"hunks\": [\n   {\n    \"at\": 296,\n    \"before\": \"local function releaseCoveredHand(child)\",\n    \"after\": \"local function releaseCoveredHand(child,current)\"\n   },\n   {\n    \"at\": 299,\n    \"before\": \"        local box=child('card'..i)\",\n    \"after\": \"        if not current() then return false end\\n        local box=child('card'..i)\"\n   },\n   {\n    \"at\": 301,\n    \"before\": \"        CardGlow.clear(box)\\n        local hidden=box:GetChild('nativePlayableRim'):SetVisible(false)~=false\\n        local _,released=CardDisplay.clearNativeArt(box)\\n        cleared=hidden and released and cleared\",\n    \"after\": \"        if not current() then return false end\\n        local glow=CardGlow.clear(box,current)\\n        if not current() then return false end\\n        local rim=box:GetChild('nativePlayableRim')\\n        if not current() then return false end\\n        local hidden=rim:SetVisible(false)~=false\\n        if not current() then return false end\\n        local _,released=CardDisplay.clearNativeArt(box,nil,current)\\n        if not current() then return false end\\n        cleared=glow~=false and hidden and released and cleared\"\n   },\n   {\n    \"at\": 533,\n    \"before\": \"    local function suspendHand()\",\n    \"after\": \"    local function suspendHand(current)\"\n   },\n   {\n    \"at\": 536,\n    \"before\": \"        if not handSuspended then handSuspended=releaseCoveredHand(child) end\",\n    \"after\": \"        local paint=handPaint\\n        local function valid()return handPaint==paint and (not current or current())end\\n        if not handSuspended then\\n            local accepted=releaseCoveredHand(child,valid)\\n            if not valid() then return false end\\n            if current then assert(accepted,'suspended hand retirement rejected') end\\n            handSuspended=accepted\\n        end\\n        return valid()\"\n   }\n  ]\n },\n {\n  \"path\": \"src/lua/abyss_battle_render.lua\",\n  \"beforeSha256\": \"4835fda2fdb55457425ef71c3daad8f0f7074495f998a37949e8042b8c61b5ba\",\n  \"beforeBlob\": \"8f6b02d0c1a4137bce08297e566e8a714086c462\",\n  \"afterSha256\": \"cb36425b617c63837877c6fba1c7fc30a59cba82b1ef5beef0aa64ba8f04dfd3\",\n  \"afterBlob\": \"0b72b395883206f8074069da880c432e4fb65cfa\",\n  \"hunks\": [\n   {\n    \"at\": 53,\n    \"before\": \"            host.cardView.suspendHand()\",\n    \"after\": \"            local function current()\\n                return self.rewardRender==revision and self.run==run and run.combat==frame.battle\\n                    and run.phase=='combat' and not self.active and self.suspendedBattle==frame.battle\\n                    and not host.monsterSurfaces.engineDestroyed\\n            end\\n            if not current() or not host.cardView.suspendHand(current) then return end\"\n   }\n  ]\n },\n {\n  \"path\": \"src/lua/abyss_card_display.lua\",\n  \"beforeSha256\": \"0632a0de96a618aebe803efa099d08011460ae283fddd6ebb290da125171cdc4\",\n  \"beforeBlob\": \"eb83a38755daa39bf9676b5740b901d0a16762b8\",\n  \"afterSha256\": \"9f9033cc8ff6f8b5cdf9d1d48cc295b787e4f0131407e5b3b40d30d75f4979fe\",\n  \"afterBlob\": \"39de4f668f2a0c8ab3dc73c851894ae5b0005d4e\",\n  \"hunks\": [\n   {\n    \"at\": 100,\n    \"before\": \"function M.clearNativeArt(box,fallback)\",\n    \"after\": \"local function clearAppliedArt(box,pool,intent,current)\\n    if not intent then hideNative(pool)end\\n    if current and not current() then return false end\\n    local previous=appliedArt[pool]\\n    if previous then\\n        local clean=true\\n        for _,control in ipairs(previous.controls)do\\n            if not hideNative(control)then clean=false end\\n            if current and not current() then return false end\\n            if intent and not NativeArtRuntime.owns(intent)then\\n                invalidateStatic(box,pool,previous.controls);return false\\n            end\\n        end\\n        if not clean then invalidateStatic(box,pool,previous.controls);return false end\\n    end\\n    appliedArt[pool]=nil\\n    return true\\nend\\nfunction M.clearNativeArt(box,fallback,current)\\n    if current and not current() then return nil,false end\"\n   },\n   {\n    \"at\": 121,\n    \"before\": \"    local intent=NativeArtRuntime.release(box,fallback,pool)\",\n    \"after\": \"    if current and not current() then return nil,false end\\n    local intent=NativeArtRuntime.release(box,fallback,pool)\"\n   },\n   {\n    \"at\": 123,\n    \"before\": \"    if box.alive==false or intent and not NativeArtRuntime.owns(intent) then return intent,false end\",\n    \"after\": \"    if current and not current() then return intent,false end\\n    if box.alive==false or intent and not NativeArtRuntime.owns(intent) then return intent,false end\"\n   },\n   {\n    \"at\": 125,\n    \"before\": \"    if pool then\\n        if not intent then hideNative(pool)end\\n        local previous=appliedArt[pool]\\n        if previous then\\n            local clean=true\\n            for _,control in ipairs(previous.controls)do\\n                if not hideNative(control)then clean=false end\\n                if intent and not NativeArtRuntime.owns(intent)then\\n                    invalidateStatic(box,pool,previous.controls);return intent,false\\n                end\\n            end\\n            if not clean then invalidateStatic(box,pool,previous.controls);return intent,false end\\n        end\\n        appliedArt[pool]=nil\\n    end\",\n    \"after\": \"    if pool and not clearAppliedArt(box,pool,intent,current) then return intent,false end\"\n   }\n  ]\n },\n {\n  \"path\": \"tests/deck-browser-reveal-reuse.test.mjs\",\n  \"beforeSha256\": \"973b72c3b2c05beb5cbce0aa8bbda5b8c6036fcd629f62f6b62ff4c527dd568a\",\n  \"beforeBlob\": \"8c14778f76559328546bdb4a19c4c9ea8b5e4ee7\",\n  \"afterSha256\": \"8d05cbcb9cbf6c5c23b6b18c9c1f2f65fecb92f1fd762a9270a5fd29e268e888\",\n  \"afterBlob\": \"c3ef7bdc334334d59f90afc262969cc828a69a8e\",\n  \"hunks\": [\n   {\n    \"at\": 2,\n    \"before\": \"import {mkdtempSync,mkdirSync,readdirSync,rmSync,writeFileSync} from 'node:fs';\",\n    \"after\": \"import {mkdtempSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';\"\n   },\n   {\n    \"at\": 14,\n    \"before\": \"test('post-paint fast publication is limited to existing deck content and Neow text, and never trusts pre-paint readiness',()=>{\",\n    \"after\": \"test('official deck cover cannot retire a newer hand glow or native art lease',async t=>{\\n const base=resolve('.artifacts/test-tmp');mkdirSync(base,{recursive:true});const out=mkdtempSync(join(base,'deck-covered-hand-'));\\n t.after(()=>rmSync(out,{recursive:true,force:true}));\\n buildLuaData('data',join(out,'abyss_data.lua'));buildUI(out,undefined,{officialAssets:true});\\n const preloads=readdirSync(out).filter(name=>name.endsWith('.lua')).map(name=>\\n  `package.preload[${luaString(name.slice(0,-4))}]=assert(loadfile(${luaString(join(out,name).replaceAll('\\\\\\\\','/'))}))`).join('\\\\n');\\n const body=(name,prelude='')=>`package.path='src/lua/?.lua;'..package.path\\n${preloads}\\n${prelude}\\nABYSS_COVER_CASE=${luaString(name)};dofile('tests/lua/support/hotfix_deck_covered_hand.lua')`;\\n for(const name of ['reentry-read','reentry-glow','reentry-art','reentry-hand','reject-hand'])\\n  await t.test(name,()=>lua(body(name)));\\n const mutants=[\\n  ['abyss_battle_card_view','local function valid()return handPaint==paint and (not current or current())end',\\n   'local function valid()return true end','reentry-glow',/old hand cleanup hid the newer playable glow/],\\n  ['abyss_card_display',\\\"    if current and not current() then return nil,false end\\\\n    local intent=NativeArtRuntime.release\\\",\\n   '    local intent=NativeArtRuntime.release','reentry-art',/old covered cleanup destroyed the new active art lease/],\\n ];\\n for(const [name,anchor,replacement,scenario,failure]of mutants)await t.test(`rejects ${scenario} without its ownership check`,()=>{\\n  const source=readFileSync(`src/lua/${name}.lua`,'utf8').replaceAll('\\\\r\\\\n','\\\\n');\\n  assert.equal(source.split(anchor).length,2);\\n  const prelude=`package.preload[${luaString(name)}]=assert(load(${luaString(source.replace(anchor,replacement))},'@cover-mutant'))`;\\n  const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',body(scenario,prelude)],\\n   {encoding:'utf8',timeout:60000,maxBuffer:2*1024*1024});\\n  assert.ifError(result.error);assert.notEqual(result.status,0,'mutant survived');assert.match(result.stdout+result.stderr,failure);\\n });\\n});\\ntest('post-paint fast publication is limited to existing deck content and Neow text, and never trusts pre-paint readiness',()=>{\"\n   }\n  ]\n }\n]);\nconst coveredHandReceipt=path=>coveredHandReplay.find(row=>row.path===path);\n\nexport function beforeHotfixCoveredHandSource(path,raw){\n return restoreDeckVisibility(path,raw,coveredHandReceipt(path));\n}\n\nexport function beforeHotfixDeckVisibility(path,raw){"
  },
  {
   "at": 322,
   "before": " const actor=restoreDeckVisibility(path,raw,actorFailure(path));",
   "after": " raw=beforeHotfixCoveredHandSource(path,raw);\n const actor=restoreDeckVisibility(path,raw,actorFailure(path));"
  },
  {
   "at": 329,
   "before": " const actor=restoreDeckVisibility(path,raw,actorFailure(path));",
   "after": " const covered=beforeHotfixCoveredHandSource(path,raw);\n if(path.startsWith('src/lua/')&&coveredHandReceipt(path))\n  assert.notStrictEqual(covered,raw,'fresh current production owner: '+path+' (covered hand)');\n raw=covered;\n const actor=restoreDeckVisibility(path,raw,actorFailure(path));"
  },
  {
   "at": 347,
   "before": " const actor=actorFailure(path);",
   "after": " const hand=coveredHandReceipt(path);\n if(hand&&beforeHotfixCoveredHandSource(path,raw)!==raw)return {sha256:hand.afterSha256,gitBlob:hand.afterBlob};\n const actor=actorFailure(path);"
  }
 ]
};

const rewardPublicationReplay=Object.freeze({
 "path": "tests/helpers/hotfix-choice-retry-source.mjs",
 "beforeSha256": "e6d9f58824cb9ad99764f0e9eeb7a3ee63cab41efd945e1d39f53b8220750330",
 "beforeBlob": "4f6a82d8a5e03c1b9ba3f445a16d952f91bbd847",
 "afterSha256": "7daa3d963dab3c86a447020236af4824a76c70201b2ca1f6b382971c557e0b97",
 "afterBlob": "06b36be0f6b4f8c01d5c452671fabf9bf79b01a9",
 "hunks": [
  {
   "at": 96,
   "before": " }\n];\nconst bindings=new Map(rows.map(row=>[row.path,row]));\nfunction choiceRetryBinding(path,raw){\n const proof=bindings.get(path);\n if(!proof)return;\n const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;",
   "after": " }\n];\nconst rewardPublication=Object.freeze({\n \"path\": \"src/lua/abyss_page_reveal.lua\",\n \"beforeSha256\": \"efe6c8601f2c29e1476a7087d1192aef72e8734bfd4ba85d9ec920fdde3f5da7\",\n \"beforeBlob\": \"fe525ca1d398f1c66d44fa37cc23a989e66a953a\",\n \"afterSha256\": \"f903f2f28df430154ddf9d4ed6ce8a10841a94fbbc543c46d63e70f09ed0612d\",\n \"afterBlob\": \"bb951abcb4c808e2777d7c0d063a31c1b65faeab\",\n \"hunks\": [\n  {\n   \"at\": 16,\n   \"before\": \"    local before=ticket.intent\\n    if same(before,intent) then return true end\\n    if not roomPainted or not ticket.fast or before.page~='nodePanel'\\n        or before.nodeType~='event' or not before.event then return false end\\n    local painted={}\\n    for key,value in pairs(before)do painted[key]=value end\",\n   \"after\": \"    local before=ticket.intent\\n    if same(before,intent) then return true end\\n    if not roomPainted or not ticket.fast then return false end\\n    -- A reward paint can initialize the list on the battle already on screen.\\n    if before.page=='battlePanel' and before.battle and before.phase=='reward' and before.rewards==nil\\n        and intent.rewards=='list' and same(before,intent,'rewards') then\\n        ticket.changed=true\\n        return true\\n    end\\n    if before.page~='nodePanel' or before.nodeType~='event' or not before.event then return false end\\n    local painted={}\\n    for key,value in pairs(before)do painted[key]=value end\"\n  }\n ]\n});\nconst bindings=new Map(rows.map(row=>[row.path,row]));\nfunction choiceRetryBinding(raw,proof){\n if(!proof)return;\n const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;"
  },
  {
   "at": 118,
   "before": " if(source!==lf&&source!==lf.replaceAll('\\n','\\r\\n'))return;\n const identity={sha256:proof.afterSha256,gitBlob:proof.afterBlob};\n if(exactSourceMatches(lf,identity))return {proof,lf,source,buffered};\n}\nexport function beforeHotfixChoiceRetry(path,raw){\n const binding=choiceRetryBinding(path,raw);\n if(!binding)return raw;\n const {proof,lf,source,buffered}=binding;\n const restored=restoreExactFixtureHunks(proof,path,lf);\n assert(exactSourceMatches(restored,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}),\n  'complete mandatory choice recovery predecessor: '+path);\n const output=source===lf?restored:restored.replaceAll('\\n','\\r\\n');\n return buffered?Buffer.from(output):output;\n}\n\nexport function beforeCurrentHotfixChoiceRetry(path,raw,message='fresh current production owner: '){\n const prior=beforeHotfixChoiceRetry(path,raw);\n if(bindings.has(path))assert.notEqual(prior,raw,message+path);\n return prior;\n}",
   "after": " if(source!==lf&&source!==lf.replaceAll('\\n','\\r\\n'))return;\n const identity={sha256:proof.afterSha256,gitBlob:proof.afterBlob};\n if(exactSourceMatches(lf,identity))return {lf,source,buffered};\n}\nfunction restoreChoiceRetry(path,raw,proof){\n const binding=choiceRetryBinding(raw,proof);\n if(!binding)return raw;\n const {lf,source,buffered}=binding;\n const restored=restoreExactFixtureHunks(proof,path,lf);\n assert(exactSourceMatches(restored,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}),\n  'complete choice recovery or reward publication predecessor: '+path);\n const output=source===lf?restored:restored.replaceAll('\\n','\\r\\n');\n return buffered?Buffer.from(output):output;\n}\n\nfunction beforeRewardPublication(path,raw){\n return path===rewardPublication.path?restoreChoiceRetry(path,raw,rewardPublication):raw;\n}\n\nexport function beforeHotfixChoiceRetry(path,raw){\n return restoreChoiceRetry(path,beforeRewardPublication(path,raw),bindings.get(path));\n}\n\nexport function beforeCurrentHotfixChoiceRetry(path,raw,message='fresh current production owner: '){\n const published=beforeRewardPublication(path,raw);\n if(path===rewardPublication.path)assert.notEqual(published,raw,message+path);\n const prior=restoreChoiceRetry(path,published,bindings.get(path));\n if(bindings.has(path))assert.notEqual(prior,published,message+path);\n return prior;\n}"
  }
 ]
});
const rewardHostPublicationReplay=Object.freeze({
 "path": "tests/helpers/hotfix-deck-visibility-source.mjs",
 "beforeSha256": "5bf31048c09b45375c6e46c417f069158f9a3a1b945ba9dee437ae3b9b7e42aa",
 "beforeBlob": "6421e9c0d38eb49984b804347abab6df67c6482d",
 "afterSha256": "44af639312a2d1fe2dca550cafa4f2778d67078cdde9ac7c9abe53153d1de72c",
 "afterBlob": "06bfbc30c37e0d0b41c143244001d017354a47e5",
 "hunks": [
  {
   "at": 319,
   "before": "}\n\nexport function beforeHotfixDeckVisibility(path,raw){\n raw=beforeHotfixCoveredHandSource(path,raw);\n const actor=restoreDeckVisibility(path,raw,actorFailure(path));",
   "after": "}\n\nconst rewardPublication=Object.freeze({\n \"path\": \"src/lua/abyss_game_ui_view.lua\",\n \"beforeSha256\": \"d00340c182019d4cfceb9927c0cde357ff9c6db751a0a0a1eb95e9c1d80c6140\",\n \"beforeBlob\": \"3d49108b1c24b5c996b498b4f2dd7faf24e2938b\",\n \"afterSha256\": \"066ce107c0338db3dfbabb21f6a865000233f1caa164b3855441a0c1bea2d1a8\",\n \"afterBlob\": \"6a9e97935ca3da97eda076a06a3050ac105d4b32\",\n \"hunks\": [\n  {\n   \"at\": 712,\n   \"before\": \"end\\nlocal function finishReveal(self,platform,roomPainted)\\n    local intent=PageReveal.intent(self)\\n    PageReveal.registerSource(platform,intent.page)\\n    if self.pageReveal then\\n        self.pageReveal:finish(intent,roomPainted)\\n        if not self.selectionMotion and self.pageReveal.localOnly and self.pageReveal:covered()then\\n            CharacterView.render(self.root:GetChild('characterPanel'),self.characterSelection,platform,false)\\n        end\\n    end\\nend\\nlocal function publishCharacter(self,platform,syncPortraits,retained)\",\n   \"after\": \"end\\nlocal function finishReveal(self,platform,roomPainted)\\n    if self.disabled then return false end\\n    local intent=PageReveal.intent(self)\\n    PageReveal.registerSource(platform,intent.page)\\n    if self.pageReveal then\\n        self.pageReveal:finish(intent,roomPainted)\\n        if self.disabled then return false end\\n        if not self.selectionMotion and self.pageReveal.localOnly and self.pageReveal:covered()then\\n            CharacterView.render(self.root:GetChild('characterPanel'),self.characterSelection,platform,false)\\n        end\\n    end\\nend\\nlocal function revealPainted(self,run,battle,render)\\n    if self.mode~='battle' then return self.nodeUI.visible and not self.nodeUI.pendingOwner end\\n    local view=self.battleUI\\n    return battle and visibilityRunCurrent(self,run,battle) and run.phase=='reward'\\n        and view.active and view.viewRun==run and view.viewBattle==battle and view.rewardScreen=='list'\\n        and view.rewardRender==render and view.completedRender==render\\nend\\nlocal function publishCharacter(self,platform,syncPortraits,retained)\"\n  },\n  {\n   \"at\": 839,\n   \"before\": \"            local coveredPaint,recoverBattle,current=refreshPageVisibility(run,inMenu,deckOpen,potionOpen,blocked)\\n            if current==false then return end\\n            renderCurrentPage(run,deckOpen,potionOpen,blocked,covering,coveredPaint,recoverBattle)\\n            bgm:update(self.settlementRequested and \\\"stop\\\" or Bgm.scene(self.mode, run, self.battleUI.busy, bgm.cue))\",\n   \"after\": \"            local coveredPaint,recoverBattle,current=refreshPageVisibility(run,inMenu,deckOpen,potionOpen,blocked)\\n            if current==false then return end\\n            local battle,render=run and run.combat,(self.battleUI.rewardRender or 0)+1\\n            renderCurrentPage(run,deckOpen,potionOpen,blocked,covering,coveredPaint,recoverBattle)\\n            bgm:update(self.settlementRequested and \\\"stop\\\" or Bgm.scene(self.mode, run, self.battleUI.busy, bgm.cue))\"\n  },\n  {\n   \"at\": 847,\n   \"before\": \"            local retained=syncPortraits()\\n            CardSkin.endFrame(surfaceFrame,surfaceScopes(self))\\n            finishReveal(self,platform,self.nodeUI.visible and not self.nodeUI.pendingOwner)\\n            publishCharacter(self,platform,syncPortraits,retained)\\n            paintReveal(self)\",\n   \"after\": \"            local retained=syncPortraits()\\n            CardSkin.endFrame(surfaceFrame,surfaceScopes(self))\\n            if finishReveal(self,platform,revealPainted(self,run,battle,render))==false then return end\\n            publishCharacter(self,platform,syncPortraits,retained)\\n            paintReveal(self)\"\n  }\n ]\n});\nconst rewardPublicationReceipt=path=>path===rewardPublication.path?rewardPublication:undefined;\n\nexport function beforeHotfixDeckVisibility(path,raw){\n raw=restoreDeckVisibility(path,raw,rewardPublicationReceipt(path));\n raw=beforeHotfixCoveredHandSource(path,raw);\n const actor=restoreDeckVisibility(path,raw,actorFailure(path));"
  },
  {
   "at": 354,
   "before": "\nexport function beforeCurrentDeckVisibility(path,raw){\n const covered=beforeHotfixCoveredHandSource(path,raw);\n if(path.startsWith('src/lua/')&&coveredHandReceipt(path))",
   "after": "\nexport function beforeCurrentDeckVisibility(path,raw){\n const reward=restoreDeckVisibility(path,raw,rewardPublicationReceipt(path));\n if(rewardPublicationReceipt(path))\n  assert.notStrictEqual(reward,raw,'fresh current production owner: '+path+' (production source)');\n raw=reward;\n const covered=beforeHotfixCoveredHandSource(path,raw);\n if(path.startsWith('src/lua/')&&coveredHandReceipt(path))"
  },
  {
   "at": 376,
   "before": "\nexport function hotfixDeckVisibilityIdentity(path,raw){\n const hand=coveredHandReceipt(path);\n if(hand&&beforeHotfixCoveredHandSource(path,raw)!==raw)return {sha256:hand.afterSha256,gitBlob:hand.afterBlob};",
   "after": "\nexport function hotfixDeckVisibilityIdentity(path,raw){\n const reward=rewardPublicationReceipt(path);\n if(reward&&restoreDeckVisibility(path,raw,reward)!==raw)return {sha256:reward.afterSha256,gitBlob:reward.afterBlob};\n const hand=coveredHandReceipt(path);\n if(hand&&beforeHotfixCoveredHandSource(path,raw)!==raw)return {sha256:hand.afterSha256,gitBlob:hand.afterBlob};"
  }
 ]
});
const choiceOwnershipReplayContinuations=Object.freeze([
 {
  "path": "tests/helpers/hotfix-node-destroy-source.mjs",
  "beforeSha256": "9732a361a8314ab89b9e88b251e0e984cac521158dea6cdc64a4bc374be3effd",
  "beforeBlob": "cc318f4a829df21ce297569603f3575d36b991ae",
  "afterSha256": "0edbab94bd1c76e18a52fda3b828680f6d36ef89cec0f7d5dc03a7a545c9031c",
  "afterBlob": "599a91be912ab210755df031a5ccd7f5697785e0",
  "hunks": [
   {
    "at": 0,
    "before": "import assert from 'node:assert/strict';",
    "after": "import {beforeHotfixChoiceOwnership,beforeCurrentChoiceOwnership} from './hotfix-choice-ownership-source.mjs';\nimport assert from 'node:assert/strict';"
   },
   {
    "at": 551,
    "before": "export function beforeHotfixNodeDestroy(path,raw){\n const beforePointer=beforeCurrentNodePointer(path,raw);",
    "after": "export function beforeHotfixNodeDestroy(path,raw){\n raw=beforeHotfixChoiceOwnership(path,raw);\n const beforePointer=beforeCurrentNodePointer(path,raw);"
   },
   {
    "at": 559,
    "before": " return (path,...args)=>{\n  const raw=read(path,...args);\n  if(!path.startsWith('src/lua/'))return raw;",
    "after": " return (path,...args)=>{\n  const raw=beforeCurrentChoiceOwnership(path,read(path,...args));\n  if(!path.startsWith('src/lua/'))return raw;"
   }
  ]
 },
 {
  "path": "tests/helpers/release-closure-fixture-source.mjs",
  "beforeSha256": "8ab229504fef07a7c313655fb51363987d29d83725f3bfc87ee873b8aa628760",
  "beforeBlob": "768ed76c5ef2fa4036befb88e00aa985245363ed",
  "afterSha256": "b73e09b8a481e87994acd0454894a2fcfb7565a30d403751c28681753b1ce336",
  "afterBlob": "ef60699207a517fd4ef0477b0e5761b1fd8f38e7",
  "hunks": [
   {
    "at": 0,
    "before": "import {beforeHotfixDeckVisibility} from './hotfix-deck-visibility-source.mjs';",
    "after": "import {beforeHotfixChoiceOwnership} from './hotfix-choice-ownership-source.mjs';\nimport {beforeHotfixDeckVisibility} from './hotfix-deck-visibility-source.mjs';"
   },
   {
    "at": 2708,
    "before": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeIntentVisibilityComparison(path,raw);",
    "after": "export function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixChoiceOwnership(path,raw);\n raw=beforeIntentVisibilityComparison(path,raw);"
   }
  ]
 },
 {
  "path": "tests/helpers/release-enemy-clearance-source.mjs",
  "beforeSha256": "1e11f2ed8a5027c0e9ea3a1573ca14971500389cf314b58a7f9fc4c890bb96e2",
  "beforeBlob": "697b1ff99a3796b551d7b5fee08a577e3680a6d5",
  "afterSha256": "6e142f244e270b6c90c68afb3ded5f8d492685cf4ec1c10f946c2f90f2799c66",
  "afterBlob": "c91d395b826bb23528ce7d92283b1fdcea5e6ac6",
  "hunks": [
   {
    "at": 0,
    "before": "import {beforeHotfixDeckVisibility,hotfixDeckVisibilityIdentity} from './hotfix-deck-visibility-source.mjs';",
    "after": "import {beforeHotfixChoiceOwnership,hotfixChoiceOwnershipIdentity} from './hotfix-choice-ownership-source.mjs';\nimport {beforeHotfixDeckVisibility,hotfixDeckVisibilityIdentity} from './hotfix-deck-visibility-source.mjs';"
   },
   {
    "at": 530,
    "before": "export function releaseEnemyClearanceIdentity(path,source) {\n const visibility=hotfixDeckVisibilityIdentity(path,source);",
    "after": "export function releaseEnemyClearanceIdentity(path,source) {\n const choiceOwner=hotfixChoiceOwnershipIdentity(path,source);\n if(choiceOwner)return choiceOwner;\n const visibility=hotfixDeckVisibilityIdentity(path,source);"
   },
   {
    "at": 545,
    "before": "export function releaseEnemyClearanceStage(path,source) {\n source=beforeHotfixDeckVisibility(path,source);",
    "after": "export function releaseEnemyClearanceStage(path,source) {\n source=beforeHotfixChoiceOwnership(path,source);\n source=beforeHotfixDeckVisibility(path,source);"
   },
   {
    "at": 759,
    "before": "export function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeHotfixDeckVisibility(path,raw);",
    "after": "export function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeHotfixChoiceOwnership(path,raw);\n raw=beforeHotfixDeckVisibility(path,raw);"
   }
  ]
 }
]);

const legacySourceReaderFixtureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "b73e09b8a481e87994acd0454894a2fcfb7565a30d403751c28681753b1ce336",
 "beforeBlob": "ef60699207a517fd4ef0477b0e5761b1fd8f38e7",
 "afterSha256": "3777afacde0253880efdaa70e4a3392928aa0244726804e6ec326dc5ec3ad373",
 "afterBlob": "3bc07c87f573771890ea51b0f989c25014a2eac8",
 "hunks": [
  {
   "at": 2707,
   "before": "\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeHotfixChoiceOwnership(path,raw);",
   "after": "\nconst legacySourceReaderContinuations=Object.freeze([\n {\n  \"path\": \"tests/menu-red-source-proof.cases.mjs\",\n  \"beforeSha256\": \"a0b255cfc44d8cfc0925d54f4d1f8aa41b0134b0ec9d1281421365bfa942e3a6\",\n  \"beforeBlob\": \"8e7afe826a4a9445f61e7e0d8b404a73f606381d\",\n  \"afterSha256\": \"5d340407695a5469d701010f388775f7d165efd4448ce450b4d47dadb3d44728\",\n  \"afterBlob\": \"9b2dc668e630ca466cf571ff1e17f1946bf6a043\",\n  \"hunks\": [\n   {\n    \"at\": 14,\n    \"before\": \"import {assertMenuRedCiCurrent,preMenuRedCiSource,menuRedCiProof,renderMenuRedCiBinding} from './helpers/menu-red-ci-source.mjs';\\nconst readCurrent=readSelectionProductionOwners(readFileSync,reviewedSelectionRead());\\nconst raw=path=>{\\n const source=readCurrent(path,'utf8');\\n const history=uiEntranceOwns(path)?beforeBattlePeriphery(path,beforeChapterBattleScene(path,source)):source;\",\n    \"after\": \"import {assertMenuRedCiCurrent,preMenuRedCiSource,menuRedCiProof,renderMenuRedCiBinding} from './helpers/menu-red-ci-source.mjs';\\nimport {productionReadingBackflowOwns} from './helpers/master-backflow-source.mjs';\\nconst reviewed=reviewedSelectionRead();\\nconst readCurrent=readSelectionProductionOwners(readFileSync,reviewed);\\nconst raw=path=>{\\n const source=(productionReadingBackflowOwns(path)?reviewed:readCurrent)(path,'utf8');\\n const history=uiEntranceOwns(path)?beforeBattlePeriphery(path,beforeChapterBattleScene(path,source)):source;\"\n   }\n  ]\n },\n {\n  \"path\": \"tests/integration-source-epoch.test.mjs\",\n  \"beforeSha256\": \"414ac94797e5fd35e8fa1e18dc0973c8d475d92809022e30c218a11e047131ce\",\n  \"beforeBlob\": \"8f977698ebd95509371abade3aeb47138ff8b2e0\",\n  \"afterSha256\": \"d6133316dde3a6f225ca8590664eabcd953fe6025c914e547bf770aac2cfd0a3\",\n  \"afterBlob\": \"056b899f8f56776ed9c254710c7e3b1574593447\",\n  \"hunks\": [\n   {\n    \"at\": 6,\n    \"before\": \"import {beforePc13RewardCover,pc13RewardCoverSourcePaths} from './helpers/pc13-reward-cover-source.mjs';\\nimport {authorizeReleaseUiRestore,beforeAuthenticatedReleaseUiRestore,beforeReleaseControlsGuideRemoval,releaseControlsGuideRemovalSourcePaths} from './helpers/release-ui-restore-source.mjs';\",\n    \"after\": \"import {beforePc13RewardCover,pc13RewardCoverSourcePaths} from './helpers/pc13-reward-cover-source.mjs';\\nimport {readCurrentNodeDestroy} from './helpers/hotfix-node-destroy-source.mjs';\\nimport {readCurrentRetirementSource} from './helpers/hotfix-retirement-source.mjs';\\nimport {authorizeReleaseUiRestore,beforeAuthenticatedReleaseUiRestore,beforeReleaseControlsGuideRemoval,releaseControlsGuideRemovalSourcePaths} from './helpers/release-ui-restore-source.mjs';\"\n   },\n   {\n    \"at\": 392,\n    \"before\": \" const live=readSelectionProductionOwners(disk,reviewed);\\n const read=beforeInputRetirementReader(readBeforeMasterBackflowSource(disk));\\n const readMapPrior=owner=>beforeSts1MapSource(owner,beforeRebasedCi(owner,read(owner)));\",\n    \"after\": \" const live=readSelectionProductionOwners(disk,reviewed);\\n const lifecycle='src/lua/abyss_node_ui_lifecycle.lua';\\n const readLifecycle=readCurrentRetirementSource(readCurrentNodeDestroy(disk));\\n const readPc13=path=>path===lifecycle?readLifecycle(path):disk(path);\\n const read=beforeInputRetirementReader(readBeforeMasterBackflowSource(readPc13));\\n const readMapPrior=owner=>beforeSts1MapSource(owner,beforeRebasedCi(owner,read(owner)));\"\n   }\n  ]\n }\n]);\n\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n for(const row of legacySourceReaderContinuations)raw=beforeReleaseInventoryReplayTest(path,raw,row);\n raw=beforeHotfixChoiceOwnership(path,raw);"
  }
 ]
});

const gameUiRetirementContinuations=Object.freeze([
 {
  "path": "tests/helpers/release-closure-fixture-source.mjs",
  "beforeSha256": "3777afacde0253880efdaa70e4a3392928aa0244726804e6ec326dc5ec3ad373",
  "beforeBlob": "3bc07c87f573771890ea51b0f989c25014a2eac8",
  "afterSha256": "03a5fb722631aa4c0ddeb4eae7da2cb10d172c9d25d13ddaf6e71656aa775682",
  "afterBlob": "e6226b389e5c4e3b21480d4c8a721aa4a7e9c493",
  "hunks": [
   {
    "at": 2743,
    "before": "\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n for(const row of legacySourceReaderContinuations)raw=beforeReleaseInventoryReplayTest(path,raw,row);",
    "after": "\nconst gameUiAtomicRetirementTest=Object.freeze({\n \"path\": \"tests/game-ui-extraction-source-inverse.test.mjs\",\n \"beforeSha256\": \"1f34a6ccb4daed6a6da58aa8b2aa9384d11d1ebeb5c0c3ce713ad82c03aaf97e\",\n \"beforeBlob\": \"5ce98641788d97fed5a2662888053cb8ddb4d096\",\n \"afterSha256\": \"dc0ce6719ebd6840485e46750d138d888f9c635413825ed835531f52eb21440c\",\n \"afterBlob\": \"a20073c0d95acc692b99681c19e7085e1b79d5bb\",\n \"hunks\": [\n  {\n   \"at\": 279,\n   \"before\": \"\\ntest('combined retirement freshly authenticates every changed source owner and refuses hard-link aliases',t=>{\",\n   \"after\": \"\\ntest('retirement refuses a disappeared prepared destination without deleting any remaining module',t=>{\\n const root=mkdtempSync(join(tmpdir(),'game-ui-prepared-missing-'));\\n t.after(()=>rmSync(root,{recursive:true,force:true}));\\n for(const path of added){\\n  const target=join(root,path),accepted=sourceEpoch.proof.targets.develop.files[path];\\n  assert.equal(accepted.sha256,proof.files[path].afterSha256,'reviewed retirement fixture: '+path);\\n  mkdirSync(dirname(target),{recursive:true});writeFileSync(target,accepted.source);\\n }\\n const cleanup=prepare(root),missing=added[0];rmSync(join(root,missing));\\n assert.throws(cleanup,/retirement module missing after preparation/);\\n for(const path of added.slice(1))assert.doesNotThrow(()=>readFileSync(join(root,path)),'no partial retirement after a prepared destination disappears');\\n // An independently prepared absent destination remains a legitimate scope.\\n prepare(root)();for(const path of added)assert.throws(()=>readFileSync(join(root,path)),/ENOENT/);\\n});\\n\\ntest('combined retirement freshly authenticates every changed source owner and refuses hard-link aliases',t=>{\"\n  }\n ]\n});\n\nexport function beforeReleaseClosureFixture(path,raw,{reviewedBuild=false}={}){\n raw=beforeReleaseInventoryReplayTest(path,raw,gameUiAtomicRetirementTest);\n for(const row of legacySourceReaderContinuations)raw=beforeReleaseInventoryReplayTest(path,raw,row);"
   }
  ]
 },
 {
  "path": "tests/helpers/game-ui-extraction-source-inverse.mjs",
  "beforeSha256": "2289fc74eb6d0948182080709e12d0e1f497a9c7b845dcbdeb704b6bd191be1a",
  "beforeBlob": "c79a4718c24d72ad776d5f7b637ddddc4d8526bb",
  "afterSha256": "86c86904b62d28cdd3f98de2f392d475df262721fb5834d1bc092e2b2c1ad6fa",
  "afterBlob": "aaa9e06d2d9aed05d456dd7d0e8d8a1bf20b2176",
  "hunks": [
   {
    "at": 70,
    "before": "  for(const path of gameUiExtractionAddedPaths){\n   const target=join(directory,path);if(!existsSync(target))continue;\n   const actual=realpathSync.native(target),info=statSync(actual);",
    "after": "  for(const path of gameUiExtractionAddedPaths){\n   const target=join(directory,path);\n   if(!existsSync(target)){\n    assert(preparing||!initial.has(path),'GameUI extraction retirement module missing after preparation: '+path);\n    continue;\n   }\n   const actual=realpathSync.native(target),info=statSync(actual);"
   }
  ]
 }
]);

const byrdScaleReceiptReplay=Object.freeze({
 "path": "tests/helpers/release-enemy-clearance-source.mjs",
 "beforeSha256": "6e142f244e270b6c90c68afb3ded5f8d492685cf4ec1c10f946c2f90f2799c66",
 "beforeBlob": "c91d395b826bb23528ce7d92283b1fdcea5e6ac6",
 "afterSha256": "639e23e4ec52595d0aacdfb126612cc7f5818982e934642a9beb360314d0af57",
 "afterBlob": "aab1663fc357fed3fddde758d4f79d4a939f2f72",
 "hunks": [
  {
   "at": 528,
   "before": "};\n\nexport function releaseEnemyClearanceIdentity(path,source) {\n const choiceOwner=hotfixChoiceOwnershipIdentity(path,source);\n if(choiceOwner)return choiceOwner;",
   "after": "};\n\nconst byrdScaleRetry=Object.freeze({\n \"path\": \"src/lua/abyss_monster_art.lua\",\n \"current\": {\n  \"sha256\": \"4bc9ec7743327b9d7f3178184efc53a40cd68858adee68de04d5099a469f019a\",\n  \"gitBlob\": \"20d7843e2b72299b2f8d4310be195606c3ea2299\"\n },\n \"previous\": {\n  \"sha256\": \"1bea2bfbcedc92c59c730cafe86e4696d7751b3c10d09d4231e64605c99190cd\",\n  \"gitBlob\": \"d3abf4c68d070314d7c363902c076b8da2029e93\"\n },\n \"hunks\": [\n  {\n   \"at\": 138,\n   \"count\": 1,\n   \"before\": \"  if not self.samples or self.sampleScale~=scale then pool:SetLocalScale(scale,scale,1);self.sampleScale=scale end\"\n  }\n ]\n});\nfunction beforeByrdScaleRetry(path,raw){\n return path===byrdScaleRetry.path?restoreReleaseInput(path,raw,byrdScaleRetry):raw;\n}\n\nexport function releaseEnemyClearanceIdentity(path,source) {\n if(beforeByrdScaleRetry(path,source)!==source)return byrdScaleRetry.current;\n const choiceOwner=hotfixChoiceOwnershipIdentity(path,source);\n if(choiceOwner)return choiceOwner;"
  },
  {
   "at": 567,
   "before": "\nexport function releaseEnemyClearanceStage(path,source) {\n source=beforeHotfixChoiceOwnership(path,source);\n source=beforeHotfixDeckVisibility(path,source);",
   "after": "\nexport function releaseEnemyClearanceStage(path,source) {\n source=beforeByrdScaleRetry(path,source);\n source=beforeHotfixChoiceOwnership(path,source);\n source=beforeHotfixDeckVisibility(path,source);"
  },
  {
   "at": 776,
   "before": "]);\nexport function assertHotfixPortraitFeedbackCurrent(path,raw){\n if(portraitFeedbackOwners.has(path))\n  assert.notEqual(restoreReleaseInput(path,raw,successorInputs[path]),raw,'fresh current production owner: '+path);\n return raw;\n}\n\nexport function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeHotfixChoiceOwnership(path,raw);\n raw=beforeHotfixDeckVisibility(path,raw);",
   "after": "]);\nexport function assertHotfixPortraitFeedbackCurrent(path,raw){\n const prior=beforeByrdScaleRetry(path,raw);\n if(path===byrdScaleRetry.path)assert.notEqual(prior,raw,'fresh current production owner: '+path);\n if(portraitFeedbackOwners.has(path))\n  assert.notEqual(restoreReleaseInput(path,prior,successorInputs[path]),prior,'fresh current production owner: '+path);\n return raw;\n}\n\nexport function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeByrdScaleRetry(path,raw);\n raw=beforeHotfixChoiceOwnership(path,raw);\n raw=beforeHotfixDeckVisibility(path,raw);"
  }
 ]
});
const deckOpeningContinuations=Object.freeze([
 {
  "path": "tests/helpers/hotfix-choice-retry-source.mjs",
  "beforeSha256": "7daa3d963dab3c86a447020236af4824a76c70201b2ca1f6b382971c557e0b97",
  "beforeBlob": "06b36be0f6b4f8c01d5c452671fabf9bf79b01a9",
  "afterSha256": "fc0aa519519095fb048ded8bb8d1bbcfc970e045227e5b1343fc24776fd54d0b",
  "afterBlob": "29e5fff50dac2898814f771236b15be6bb639b28",
  "hunks": [
   {
    "at": 132,
    "before": "\nfunction beforeRewardPublication(path,raw){",
    "after": "\nconst deckOpeningSources=Object.freeze({\n \"src/lua/abyss_page_reveal.lua\": {\n  \"path\": \"src/lua/abyss_page_reveal.lua\",\n  \"beforeSha256\": \"f903f2f28df430154ddf9d4ed6ce8a10841a94fbbc543c46d63e70f09ed0612d\",\n  \"beforeBlob\": \"bb951abcb4c808e2777d7c0d063a31c1b65faeab\",\n  \"afterSha256\": \"4701fddd1a25feffb3d95c45858fb8f1669b3e7fad7f9944ebd06894048f2414\",\n  \"afterBlob\": \"40fe53b62d9cc2d18f51df590780fff157e4469f\",\n  \"hunks\": [\n   {\n    \"at\": 390,\n    \"before\": \"    end\\n    local function enableEntry(intent)\\n        local entry=gate.entry;gate.entry=nil\\n        trace(entry,'input_enabled',intent.page)\\n        return true,not entry\\n    end\",\n    \"after\": \"    end\\n    local function enableEntry(intent,preparedOpening)\\n        local entry=gate.entry;gate.entry=nil\\n        trace(entry,'input_enabled',intent.page)\\n        return true,not (entry or preparedOpening)\\n    end\"\n   },\n   {\n    \"at\": 612,\n    \"before\": \"    end\\n    local function publishReadyPage(intent,ticket,narrating)\",\n    \"after\": \"    end\\n    local function preparedDeckOpening(intent)\\n        local previous=gate.published\\n        -- Uncover the prepared deck without repainting its already current base.\\n        return intent.deckPaged and gate.localFrame~=nil and previous and previous.page~=intent.page\\n            and previous.phase==intent.phase and sameBase(intent,previous)\\n    end\\n    local function publishReadyPage(intent,ticket,narrating)\"\n   },\n   {\n    \"at\": 625,\n    \"before\": \"        local immediateMap=isMapOverlayChange(gate.published,intent)\\n        gate.published=intent;gate.roomEntry=nil;gate.armed=nil;gate.error=nil\",\n    \"after\": \"        local immediateMap=isMapOverlayChange(gate.published,intent)\\n        local preparedOpening=preparedDeckOpening(intent)\\n        gate.published=intent;gate.roomEntry=nil;gate.armed=nil;gate.error=nil\"\n   },\n   {\n    \"at\": 634,\n    \"before\": \"        if ticket~=gate.epoch then return false end\\n        if gate.state=='visible' then logVisible(intent,ticket);return enableEntry(intent)end\\n        return true,not gate.entry\",\n    \"after\": \"        if ticket~=gate.epoch then return false end\\n        if gate.state=='visible' then logVisible(intent,ticket);return enableEntry(intent,preparedOpening)end\\n        return true,not gate.entry\"\n   }\n  ]\n },\n \"tests/lua/support/deck_browser_cases.lua\": {\n  \"path\": \"tests/lua/support/deck_browser_cases.lua\",\n  \"beforeSha256\": \"d286540913007aceaa37851bc32bef8430fbc237dca7944a05193b1c025e37a8\",\n  \"beforeBlob\": \"91724dec421aa067d37140aeaed1897b1e59c18a\",\n  \"afterSha256\": \"9ace7b7ce90bb55a6176bb14ee4fa60daf61d63360b28db5519e6befd455fd62\",\n  \"afterBlob\": \"bdc39149e8ff8b4b05fe77faa7703d7590a9f65c\",\n  \"hunks\": [\n   {\n    \"at\": 111,\n    \"before\": \"\\nlocal function verifyWarmModels()\\n    local original,definitions=F.Combat.cardDefinition,0\",\n    \"after\": \"\\nlocal function trackHostRefresh()\\n    local refresh,count=host.refresh,0\\n    function host:refresh(...)\\n        count=count+1\\n        return refresh(self,...)\\n    end\\n    return function()\\n        host.refresh=refresh\\n        return count\\n    end\\nend\\n\\nlocal function verifyWarmModels()\\n    local openRefreshes=trackHostRefresh()\\n    local original,definitions=F.Combat.cardDefinition,0\"\n   },\n   {\n    \"at\": 138,\n    \"before\": \"    assert(definitions==0,'warm permanent pages recomputed card definitions')\\n    stale.listeners.up({touchId=30})\",\n    \"after\": \"    assert(definitions==0,'warm permanent pages recomputed card definitions')\\n    assert(openRefreshes()==20,'uncovering a prepared deck repainted the Host')\\n    stale.listeners.up({touchId=30})\"\n   },\n   {\n    \"at\": 233,\n    \"before\": \"host:refresh();settle()\\nassert(host:openDeck('draw'));settle()\\nassert(deck.cards[1].uid==1020 and run.combat.draw[1].uid==1001)\",\n    \"after\": \"host:refresh();settle()\\nlocal drawOpenRefreshes=trackHostRefresh()\\nassert(host:openDeck('draw'));settle()\\nassert(drawOpenRefreshes()==1,'uncovering a prepared combat pile repainted the Host')\\nassert(deck.cards[1].uid==1020 and run.combat.draw[1].uid==1001)\"\n   }\n  ]\n }\n});\n\nexport function beforeHotfixDeckOpeningPublication(path,raw){\n return restoreChoiceRetry(path,raw,Object.hasOwn(deckOpeningSources,path)?deckOpeningSources[path]:undefined);\n}\n\nfunction beforeRewardPublication(path,raw){"
   },
   {
    "at": 197,
    "before": "export function beforeHotfixChoiceRetry(path,raw){\n return restoreChoiceRetry(path,beforeRewardPublication(path,raw),bindings.get(path));\n}",
    "after": "export function beforeHotfixChoiceRetry(path,raw){\n return restoreChoiceRetry(path,beforeRewardPublication(path,beforeHotfixDeckOpeningPublication(path,raw)),bindings.get(path));\n}"
   },
   {
    "at": 201,
    "before": "export function beforeCurrentHotfixChoiceRetry(path,raw,message='fresh current production owner: '){\n const published=beforeRewardPublication(path,raw);\n if(path===rewardPublication.path)assert.notEqual(published,raw,message+path);\n const prior=restoreChoiceRetry(path,published,bindings.get(path));",
    "after": "export function beforeCurrentHotfixChoiceRetry(path,raw,message='fresh current production owner: '){\n const opening=beforeHotfixDeckOpeningPublication(path,raw);\n if(path===rewardPublication.path)assert.notEqual(opening,raw,message+path);\n const published=beforeRewardPublication(path,opening);\n if(path===rewardPublication.path)assert.notEqual(published,opening,message+path);\n const prior=restoreChoiceRetry(path,published,bindings.get(path));"
   }
  ]
 },
 {
  "path": "tests/helpers/hotfix-retirement-source.mjs",
  "beforeSha256": "23943919f715bd83050ba822585d8b706e1c6122ab5f309f3a52fc18c3fd005a",
  "beforeBlob": "34f264cfe3452c71d82e0ac2588abc8e3a1b7374",
  "afterSha256": "31fecad9e8245b5bb4a646d08e888dc74828b3b9dd5d4774204e78249cba92ae",
  "afterBlob": "ea9896e26e8565efbfe9f9a34aa264476d311178",
  "hunks": [
   {
    "at": 1,
    "before": "import assert from 'node:assert/strict';\nimport {beforeCurrentHotfixChoiceRetry,beforeHotfixChoiceRetry} from './hotfix-choice-retry-source.mjs';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';",
    "after": "import assert from 'node:assert/strict';\nimport {beforeCurrentHotfixChoiceRetry,beforeHotfixChoiceRetry,beforeHotfixDeckOpeningPublication} from './hotfix-choice-retry-source.mjs';\nimport {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';"
   },
   {
    "at": 633,
    "before": "export function beforeHotfixDeckModelSource(path,raw){\n return restoreRetirementSource(path,raw,Object.hasOwn(deckModelSources,path)&&deckModelSources[path]);",
    "after": "export function beforeHotfixDeckModelSource(path,raw){\n if(path==='tests/lua/support/deck_browser_cases.lua')raw=beforeHotfixDeckOpeningPublication(path,raw);\n return restoreRetirementSource(path,raw,Object.hasOwn(deckModelSources,path)&&deckModelSources[path]);"
   }
  ]
 }
]);

const storagePreflightContinuation=Object.freeze({
 "path": "tests/helpers/fork-preflight-source.mjs",
 "beforeSha256": "6e8fc33f760fc622446fc67527190cabb17b6fbc06ba34581f78d43d814c981b",
 "beforeBlob": "d6622d6d58b9b469a451b8cf13c54e8eb658bcba",
 "afterSha256": "9c12181c2a1703ad70004adb117295363a69b18a6047f7019a2047d4cc913de1",
 "afterBlob": "2a17b685438557f58b383f728b513e350a0e0258",
 "hunks": [
  {
   "at": 0,
   "before": "import {beforeCombinedDetailInventory,beforeDetachedReleaseBackflow,beforeSharedReleaseRuntimeReplay,isStsDetailRuntimeCurrent,isStsDetailCloseoutCurrent} from './release-detached-backflow-source.mjs';\nimport {beforeBossMapScroll,beforeMapOwnerExtractionConfig} from './boss-map-scroll-source.mjs';",
   "after": "import {beforeCombinedDetailInventory,beforeDetachedReleaseBackflow,beforeNativeUiStorageBackflow,beforeSharedReleaseRuntimeReplay,isStsDetailRuntimeCurrent,isStsDetailCloseoutCurrent} from './release-detached-backflow-source.mjs';\nimport {beforeBossMapScroll,beforeMapOwnerExtractionConfig} from './boss-map-scroll-source.mjs';"
  },
  {
   "at": 1722,
   "before": " read=(path,...args)=>{\n  const input=readRaw(path,...args);\n  let raw=path===prologueRuntimeFixture.path?currentHudDeckPredecessor(path,input):input;",
   "after": " read=(path,...args)=>{\n  const live=readRaw(path,...args);\n  const input=path===replayAssetLedger?beforeNativeUiStorageBackflow(path,live):live;\n  if(path===replayAssetLedger)assert.notStrictEqual(input,live,'fresh complete integration source: '+path);\n  let raw=path===prologueRuntimeFixture.path?currentHudDeckPredecessor(path,input):input;"
  }
 ]
});

const storageSelectionContinuation=Object.freeze({
 "path": "tests/helpers/ui-selection-current-source.mjs",
 "beforeSha256": "b580dd4aa4fa7fd7ef558b2b2ac268775279c08d7f7c40dc22eca4a526d63c81",
 "beforeBlob": "1187511be19e386e8deda5caae31010c7bfb749d",
 "afterSha256": "59ba272a748d6a10ec805f09384aa03644d12f296ddd1e6f641c87f492057557",
 "afterBlob": "0d415fe3c23410bdd443e441d093e2e425da491f",
 "hunks": [
  {
   "at": 741,
   "before": "});\nconst candleCopierReceipt=Object.freeze({",
   "after": "});\nconst nativeUiStorageCopier=Object.freeze({\n \"current\": {\n  \"sha256\": \"bfd7f8f3f8678f54c919932748d5ae6087e35b80b9602ba43167f262ab856f45\",\n  \"gitBlob\": \"8eea1f842c644a57b745c231705f90f8fcf03ac0\"\n },\n \"previous\": {\n  \"sha256\": \"bdf626ff3d3014338161c8b2fe4a5ccc10281c595adbffc8f7f9e38775994ae9\",\n  \"gitBlob\": \"e7b13408a49b15cfe111dc84bb7d8cde83ac8833\"\n },\n \"hunks\": [\n  {\n   \"at\": 2,\n   \"before\": \"import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\\nimport {beforeDetachedReleaseBackflow,beforeSharedReleaseRuntimeReplay,currentDetachedInputs} from './release-detached-backflow-source.mjs';\\n// Copies only immutable test helper dependencies; production owners remain explicit fixtures.\",\n   \"after\": \"import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';\\nimport {beforeDetachedReleaseBackflow,beforeNativeUiStorageBackflow,beforeSharedReleaseRuntimeReplay,currentDetachedInputs} from './release-detached-backflow-source.mjs';\\n// Copies only immutable test helper dependencies; production owners remain explicit fixtures.\"\n  },\n  {\n   \"at\": 1055,\n   \"before\": \"  const source=join(sourceDirectory,path),bytes=readFileSync(source);\\n  const bound=liveSource?beforeExactReplayReader(path,bytes,candleReplayReaders):bytes;\\n  const raw=liveSource&&!exactRelease?beforeReleaseReplayReader(path,bound):bound;\",\n   \"after\": \"  const source=join(sourceDirectory,path),bytes=readFileSync(source);\\n  const bound=liveSource?beforeExactReplayReader(path,beforeNativeUiStorageBackflow(path,bytes),candleReplayReaders):bytes;\\n  const raw=liveSource&&!exactRelease?beforeReleaseReplayReader(path,bound):bound;\"\n  }\n ]\n});\nconst candleCopierReceipt=Object.freeze({"
  },
  {
   "at": 820,
   "before": " if(path===selectionLayoutPath)return releaseSelectionOverlay;\n if(path===copierPath)return candleCopierReceipt;\n if(path===returnedReadingReplayPath)return selectionRawEntranceReplay;",
   "after": " if(path===selectionLayoutPath)return releaseSelectionOverlay;\n if(path===copierPath)return nativeUiStorageCopier;\n if(path===returnedReadingReplayPath)return selectionRawEntranceReplay;"
  },
  {
   "at": 837,
   "before": "export function beforeCandleCopier(path,source){\n return path===copierPath?beforeReceipt(path,source,candleCopierReceipt):source;\n}",
   "after": "export function beforeCandleCopier(path,source){\n if(path!==copierPath)return source;\n return beforeReceipt(path,beforeReceipt(path,source,nativeUiStorageCopier),candleCopierReceipt);\n}"
  }
 ]
});

const candidatePackagePreflightContinuation=Object.freeze({
 "path": "tests/helpers/fork-preflight-source.mjs",
 "beforeSha256": "488f36eab31b04b51c245d919419563f08727cb9b961f89d7bf97cc1c7e05127",
 "beforeBlob": "9d1dede7a01573b9bc658de306ca998c120b636d",
 "afterSha256": "856989d051c7d377d28fa68ad54e50039887b89311750edde1f1ece2465c6a27",
 "afterBlob": "4278416b6b87f08be77f10ab377ea3db26086787",
 "hunks": [
  {
   "at": 1661,
   "before": "   source=selection?live:beforeMasterBackflowSource(path,live);",
   "after": "   const prior=path==='package.json'?beforeIntegrationPrTargets(path,text):text;\n   const masterInput=prior===text?live:Buffer.isBuffer(live)?Buffer.from(prior):prior;\n   source=selection?live:beforeMasterBackflowSource(path,masterInput);"
  }
 ]
});

const prTargetPreflightContinuation=Object.freeze({
 "path": "tests/helpers/fork-preflight-source.mjs",
 "beforeSha256": "ed431ceafbb0de48d92bf8cd797cbc017bb1c2d3bd7dead9cca5067918e309ca",
 "beforeBlob": "6a04061358af2284175676f53afd8936c5b0d374",
 "afterSha256": "6e8fc33f760fc622446fc67527190cabb17b6fbc06ba34581f78d43d814c981b",
 "afterBlob": "d6622d6d58b9b469a451b8cf13c54e8eb658bcba",
 "hunks": [
  {
   "at": 14,
   "before": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeVisualLegibility} from './visual-selection-source.mjs';",
   "after": "import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeIntegrationPrTargets} from './integration-pr-targets-source.mjs';\nimport {beforeVisualLegibility} from './visual-selection-source.mjs';"
  },
  {
   "at": 120,
   "before": "export function beforeForkPush(path,source){\n source=prePosix16ReceiptSource(path,source);",
   "after": "export function beforeForkPush(path,source){\n source=beforeIntegrationPrTargets(path,source);\n source=prePosix16ReceiptSource(path,source);"
  },
  {
   "at": 151,
   "before": " if(path!==linuxCloseoutForecast.path||typeof source!=='string')return source;\n const lf=normalize(source);",
   "after": " if(path!==linuxCloseoutForecast.path||typeof source!=='string')return source;\n source=beforeIntegrationPrTargets(path,source);\n const lf=normalize(source);"
  },
  {
   "at": 873,
   "before": "  assert.equal(count,1,'single added Release test: '+path);\n  const live=beforePerformanceBackflow(path,read(path,'utf8'));\n  if(kind==='lua'&&exactCurrentReleaseLuaFixture(path,live))continue;",
   "after": "  assert.equal(count,1,'single added Release test: '+path);\n  const live=beforePerformanceBackflow(path,beforeIntegrationPrTargets(path,read(path,'utf8')));\n  if(kind==='lua'&&exactCurrentReleaseLuaFixture(path,live))continue;"
  },
  {
   "at": 909,
   "before": " read=(path,...args)=>{\n  const source=currentPerformancePredecessor(path,readCurrent(path,...args));\n  if(Object.hasOwn(unifiedReleaseTestCurrent,path))",
   "after": " read=(path,...args)=>{\n  const source=currentPerformancePredecessor(path,beforeIntegrationPrTargets(path,readCurrent(path,...args)));\n  if(Object.hasOwn(unifiedReleaseTestCurrent,path))"
  },
  {
   "at": 1567,
   "before": " if(path==='scripts/official-assets-campaign.lua'||path==='scripts/verify-delivery.mjs')\n  source=beforeReleaseClosureFixture(path,source,{reviewedBuild:true});\n source=beforeForkPush(path,source);",
   "after": " if(path==='scripts/official-assets-campaign.lua'||path==='scripts/verify-delivery.mjs')\n  source=beforeReleaseClosureFixture(path,beforeIntegrationPrTargets(path,source),{reviewedBuild:true});\n source=beforeForkPush(path,source);"
  },
  {
   "at": 1601,
   "before": "function beforeV25DeadlineIntegrated(path,source){\n if(path===integratedFixture)source=beforeIntentVisibilityComparison(path,source);\n if(path!==integratedFixture||!exactCheckoutSource(source,v25DeadlineIntegratedSuccessor))return source;\n const owner=\"sha256:'c2406175c4de2016e35de7fa87bef7f91316fba7b2d0747af8a6f95ee9e64407',gitBlob:'dc140e606011c4e4b0948544373f113deb7b6d8b',\";",
   "after": "function beforeV25DeadlineIntegrated(path,source){\n if(path!==integratedFixture)return source;\n source=beforeIntentVisibilityComparison(path,beforeIntegrationPrTargets(path,source));\n if(!exactCheckoutSource(source,v25DeadlineIntegratedSuccessor))return source;\n const owner=\"sha256:'c2406175c4de2016e35de7fa87bef7f91316fba7b2d0747af8a6f95ee9e64407',gitBlob:'dc140e606011c4e4b0948544373f113deb7b6d8b',\";"
  }
 ]
});

const sessionMenuMapClosureContinuation=Object.freeze({
 "path": "tests/helpers/release-closure-fixture-source.mjs",
 "beforeSha256": "03a5fb722631aa4c0ddeb4eae7da2cb10d172c9d25d13ddaf6e71656aa775682",
 "beforeBlob": "e6226b389e5c4e3b21480d4c8a721aa4a7e9c493",
 "afterSha256": "f3b51d0cc6ed0056751c5e74da345422bf127c78d692b66676cb329ec9829eab",
 "afterBlob": "03d4c50b7de3018e1338ed028670f8a4cca88e5d",
 "hunks": [
  {
   "at": 2328,
   "before": "});\nfunction beforeSessionMenuHistoryRepair(path,raw){\n const proof=path===sevenRefactorMapRepair.path?sevenRefactorMapRepair:sessionMenuHistoryRepair;",
   "after": "});\nconst sessionMenuMapGuardContinuation=Object.freeze({\n \"path\": \"tests/session-menu-navigation.test.mjs\",\n \"beforeSha256\": \"04e16eea6d55b385c811060c4941ea7c36d210d7708705123779405a16842a9b\",\n \"beforeBlob\": \"dcc17499e85983eb0f8d59c5c7db0875163fae03\",\n \"afterSha256\": \"a5a3c93a5b00438325d168dbd659474246d87bf4c12b72194c0e0b1180631d61\",\n \"afterBlob\": \"2bf29991ac741d3287329b860993b1d391c8cdef\",\n \"hunks\": [\n  {\n   \"at\": 3,\n   \"before\": \"import {beforeBossMapScroll} from './helpers/boss-map-scroll-source.mjs';\\nimport {readStsDetailOwners} from './helpers/release-sts-detail-source.mjs';\",\n   \"after\": \"import {beforeBossMapScroll} from './helpers/boss-map-scroll-source.mjs';\\nimport {beforeHotfixRetirementSource} from './helpers/hotfix-retirement-source.mjs';\\nimport {readStsDetailOwners} from './helpers/release-sts-detail-source.mjs';\"\n  },\n  {\n   \"at\": 225,\n   \"before\": \" assert.equal(readHistoricalMenu(mapPath),sourceEpoch.proof.current[mapPath].source);\\n for(const bad of [null,raw+'\\\\n',raw+'\\\\r\\\\n',beforeBossMapScroll(mapPath,raw)]){\\n  assert.throws(()=>sourceSlice(mapPath,raw,'v2RunMenuPrior',path=>path===mapPath?bad:readLive(path)),/fresh release layout source/);\",\n   \"after\": \" assert.equal(readHistoricalMenu(mapPath),sourceEpoch.proof.current[mapPath].source);\\n const beforeScroll=beforeBossMapScroll(mapPath,beforeHotfixRetirementSource(mapPath,raw));\\n assert.notEqual(beforeScroll,raw,'the pre-scroll map is a distinct historical owner');\\n for(const bad of [null,raw+'\\\\n',raw+'\\\\r\\\\n',beforeScroll]){\\n  assert.throws(()=>sourceSlice(mapPath,raw,'v2RunMenuPrior',path=>path===mapPath?bad:readLive(path)),/fresh release layout source/);\"\n  }\n ]\n});\nfunction beforeSessionMenuHistoryRepair(path,raw){\n raw=beforeReleaseInventoryReplayTest(path,raw,sessionMenuMapGuardContinuation);\n const proof=path===sevenRefactorMapRepair.path?sevenRefactorMapRepair:sessionMenuHistoryRepair;"
  }
 ]
});

const nodeLifecycleEntranceContinuation=Object.freeze({
 "path": "tests/helpers/ui-entrance-source.mjs",
 "beforeSha256": "1eb2ae165df8b0f475738a887f23163e2fdc14137ba07dc62e3b7e34ff765de7",
 "beforeBlob": "7b5cd314c788eb9aa31c9c1ed8cf1e5bbe1fdcd9",
 "afterSha256": "2794e02eb539a8ba5d9aa4f9045eac5c2b89e955da58a57f5924db5a27c4f769",
 "afterBlob": "e98a1b631181fc10f16837b557de0b33d683acdc",
 "hunks": [
  {
   "at": 12,
   "before": "import {beforeReleaseEntranceOwner,readReleaseEntrancePredecessor} from './release-entrance-owner-source.mjs';\nimport {beforeHotfixRetirementSource} from './hotfix-retirement-source.mjs';",
   "after": "import {beforeReleaseEntranceOwner,readReleaseEntrancePredecessor} from './release-entrance-owner-source.mjs';\nimport {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';\nimport {beforeHotfixRetirementSource} from './hotfix-retirement-source.mjs';"
  },
  {
   "at": 49,
   "before": "function currentEntranceSource(path,source,expected){\n source=beforeHotfixRetirementSource(path,source);",
   "after": "function currentEntranceSource(path,source,expected){\n if(path==='src/lua/abyss_node_ui_lifecycle.lua')source=beforeHotfixNodeDestroy(path,source);\n source=beforeHotfixRetirementSource(path,source);"
  }
 ]
});

// Closeout now samples the same raw linked owners at both entrance checks.
const closeoutOwnerSamplingContinuation=Object.freeze({
 "path": "tests/helpers/closeout-source-epoch.mjs",
 "beforeSha256": "5622c6d85e9c80ed51a12a5c1cdadf0f00e2dfb33c2558e33c065bcc6b847688",
 "beforeBlob": "805676db8c919f667e5102fb48b9497a1aaba4a8",
 "afterSha256": "acea2a71736fc0f5faf62a64d2f0c36197c9c22ee27613c8078662676d829cb0",
 "afterBlob": "0617de39c6876d2ba9aa5d5c3426d0022b167729",
 "hunks": [
  {
   "at": 0,
   "before": "import {beforeReleaseClosureFixture} from './release-closure-fixture-source.mjs';\nimport { entrancePredecessor, underlyingEntranceReader } from './ui-entrance-source.mjs';",
   "after": "import { entrancePredecessor, underlyingEntranceReader } from './ui-entrance-source.mjs';"
  },
  {
   "at": 62,
   "before": "export function sourceSlice(path,source,target,readSource=p=>readFileSync(p,'utf8')){\n const releaseLayouts=new Set(['src/lua/abyss_battle_reward_layout.lua','src/lua/abyss_map_ui.lua']);\n const readCurrent=readSource;\n readSource=readReleaseLayoutOwners(readCurrent);\n if(releaseLayouts.has(path)){\n  const previous=beforeReleaseClosureFixture(path,source);\n  if(previous!==source)assert.equal(readCurrent(path),source,'fresh release layout source: '+path);\n  source=previous;\n }\n const entrance=entrancePredecessor(path,source,readSource);",
   "after": "export function sourceSlice(path,source,target,readSource=p=>readFileSync(p,'utf8')){\n const liveRead=readSource;\n const previous=readReleaseLayoutOwners(()=>source)(path);\n if(previous!==source){\n  const lf=source.replaceAll('\\r\\n','\\n');\n  let first=true;\n  readSource=readReleaseLayoutOwners(owner=>{\n   const raw=liveRead(owner);\n   if(first){\n    assert(raw===lf||raw===lf.replaceAll('\\n','\\r\\n'),'fresh release layout source: '+path);\n    first=false;\n   }\n   return raw;\n  });\n  // Register the raw primary in the observer before the linked owner reads begin.\n  readSource(path);\n  source=previous;\n }else readSource=readReleaseLayoutOwners(liveRead);\n const entrance=entrancePredecessor(path,source,readSource);"
  }
 ]
});

const relicMatchRuntimeContinuation=Object.freeze({
 "path": "tests/helpers/combined-epoch/source-epoch-runtime.mjs",
 "beforeSha256": "4b02ec6b0d6244bcb5ca4fee518e934a2f032029b5dd44008813b1708af01bee",
 "beforeBlob": "8c2310bd544188b7ecc469806b1745eaeb1f4d90",
 "afterSha256": "548182beb977db4cd4359cf0f9d5d183ece4ebd25dbdc6e34883e345932e7ee9",
 "afterBlob": "10969388b4fcc0bd02afaeb5e4be35e476110566",
 "hunks": [
  {
   "at": 1,
   "before": "import {beforeReleaseClosureFixture} from '../release-closure-fixture-source.mjs';",
   "after": "import {beforeReleaseClosureFixture} from '../release-closure-fixture-source.mjs';\nimport {restoreExactFixtureHunks} from '../exact-fixture-hunks.mjs';\nimport {exactSourceMatches} from '../source-fingerprint.mjs';"
  },
  {
   "at": 58,
   "before": "}",
   "after": "}\nconst matchOwnerCurrent=Object.freeze({\"sha256\":\"829d985596f71990e0bd9b7774f09ec5460b0da3d4f932191416d514ef3eba9c\",\"gitBlob\":\"60c04fe914cee4e386d62c0e45620c3f1e73793d\"});\nconst matchOwnerPredecessor=Object.freeze({\n \"path\": \"src/lua/abyss_match_event_ui.lua\",\n \"beforeSha256\": \"0bd0aa80c86aab562b84b2283c4ea90716ae486f0577e8bafd38c7c3d2d9606b\",\n \"beforeBlob\": \"bd84ffdc4e39f8ea46cd4cb664f3ec921eef8e76\",\n \"afterSha256\": \"ed6d64443461af411acfcb2cf0137511f06ac55ff165c09bd23da19f66a83ec8\",\n \"afterBlob\": \"1d4102f454843e0d81daa39c9d81a359e54e0483\",\n \"hunks\": [\n  {\n   \"at\": 108,\n   \"before\": \"  for _,name in ipairs({'previous','next','before','after','target','arrow','empty','forgePrevious','forgeNext'})do ctx.show(panel:GetChild(name),false)end\",\n   \"after\": \"  for _,name in ipairs({'previous','next','before','after','target','arrow','empty'})do ctx.show(panel:GetChild(name),false)end\"\n  }\n ]\n});\n\nfunction beforeReleaseMatchOwner(path,raw,lf){\n if(!exactSourceMatches(lf,matchOwnerCurrent))return raw;\n const proof=matchOwnerPredecessor;\n // The Release repairs and Develop backflow restore the reviewed #820 source.\n const reviewed=beforeDevelopBackflow(path,beforeReleaseClosureFixture(path,lf));\n assert(exactSourceMatches(reviewed,{sha256:proof.afterSha256,gitBlob:proof.afterBlob}),'exact Match replay input');\n const prior=restoreExactFixtureHunks(proof,path,reviewed);\n assert(exactSourceMatches(prior,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}),'exact Match replay predecessor');\n return raw===lf?prior:prior.replaceAll('\\n','\\r\\n');\n}\n"
  },
  {
   "at": 92,
   "before": " 'src/lua/abyss_node_ui_lifecycle.lua','src/lua/abyss_lowcost_art.lua',",
   "after": " 'src/lua/abyss_node_ui_lifecycle.lua','src/lua/abyss_lowcost_art.lua',matchOwnerPredecessor.path,"
  },
  {
   "at": 162,
   "before": "   if(owner==='src/lua/abyss_lowcost_art.lua')return uniform?beforeKnownMasterBackflowSource(owner,raw):raw;",
   "after": "   if(owner==='src/lua/abyss_lowcost_art.lua')return uniform?beforeKnownMasterBackflowSource(owner,raw):raw;\n   if(owner===matchOwnerPredecessor.path)return uniform?beforeReleaseMatchOwner(owner,raw,text):raw;"
  },
  {
   "at": 201,
   "before": "  const readRawInput=readStsDetailOwners(rawReader(readSource));",
   "after": "  const readInput=rawReader(readSource);\n  // Authenticate the actual Match checkout before STS detail projects it to #1198.\n  const readMatch=readReleaseLayoutOwners(readInput);\n  const readRawInput=readStsDetailOwners(owner=>owner===matchOwnerPredecessor.path?readMatch(owner):readInput(owner));"
  }
 ]
});

// Keep the live Dispatch readers in current detached copies. Reconstruct their prior bytes for historical copies.
const dispatchReaderContinuations=Object.freeze([
 {
  "path": "tests/helpers/visual-selection-source.mjs",
  "beforeSha256": "3066522a5ed048b3bff4bac6424c0368676955d2c458076a1093b323761119c1",
  "beforeBlob": "42be9d984b7c4f6590354ee183f2e6d5dc1302cc",
  "afterSha256": "12d49f20ccc3194d82372c3fd39ae38950aa63188aaeaebed219d3b1f6c21636",
  "afterBlob": "2077a464297fa86bbe97e41561c59c4344d4088c",
  "hunks": [
   {
    "at": 42,
    "before": "",
    "after": "\n// The current Dispatch reads the same admission slot through Reactions.\nconst dispatch={\n path:'src/lua/abyss_combat_effect_dispatch.lua',\n beforeSha256:'2bcec906d17bd6d1de1e3477dd3dced38ed4dc85656d7ecc3a7c27c89692c3e3',\n afterSha256:'385db4d3288c93629bd91b17da798cb3a7858188902bcd3a7df5e9d784f909dd',\n beforeBlob:'4b30bdedb3c54b79cfbacdf7306616f69bbe5dd6',\n afterBlob:'6de6e5ecb7d3ce2b1352af3673853962fe89eaf2',\n hunks:[\n  {at:5,before:\"local CardActions=require('abyss_card_actions')\",after:\"local Reactions=require('abyss_combat_reactions')\"},\n  {at:43,before:'        return true,PlatedArmor.apply(M,state,action.effect,CardActions.enqueueReaction)',\n   after:'        return true,PlatedArmor.apply(M,state,action.effect,Reactions.enqueueReaction)'},\n ],\n};\n"
   },
   {
    "at": 80,
    "before": " return crlf?prior.replaceAll('\\n','\\r\\n'):prior;",
    "after": " return crlf?prior.replaceAll('\\n','\\r\\n'):prior;\n}\n\nexport const reactionDispatchPath=dispatch.path;\nexport function beforeReactionDispatch(path,source){\n return beforeVisualFixture(dispatch,path,source);"
   },
   {
    "at": 114,
    "before": "  if(path===actorMotion||path===viewport.path){",
    "after": "  if(path===dispatch.path){\n   source=beforeReactionDispatch(path,raw);\n   assert.notEqual(source,raw,'fresh reviewed Selection production owner: '+path);\n  }else if(path===actorMotion||path===viewport.path){"
   }
  ]
 },
 {
  "path": "tests/helpers/develop-release-backflow-source.mjs",
  "beforeSha256": "069ad92228337934facf2beeece0d1e15534b44974a2178b23475bd0360ddbb4",
  "beforeBlob": "fc5b5f74f89c182b4e169ef14667af11d6902fe0",
  "afterSha256": "c65e40623d82477174556596c1bb3e4b2970ce46c6b183e8b4dcf2a0ce5a5cfd",
  "afterBlob": "dfa2e46801d2d25de6310faf924a36925ec00cdc",
  "hunks": [
   {
    "at": 0,
    "before": "import {beforeCardReadingScope,beforeChapterBattleScene,beforeResponsiveHand,chapterBattleSceneReader} from './chapter-battle-scene-source.mjs';",
    "after": "import {beforeReactionDispatch,reactionDispatchPath} from './visual-selection-source.mjs';\nimport {beforeCardReadingScope,beforeChapterBattleScene,beforeResponsiveHand,chapterBattleSceneReader} from './chapter-battle-scene-source.mjs';"
   },
   {
    "at": 433,
    "before": " return beforeReleaseVocabulary(path,beforeKnownMasterBackflowSource(path,source));",
    "after": " return beforeReleaseVocabulary(path,beforeKnownMasterBackflowSource(path,beforeReactionDispatch(path,source)));"
   },
   {
    "at": 446,
    "before": "  const raw=readReleaseEntrancePredecessor(path,read(path),underlyingEntranceReader(read));",
    "after": "  let raw=readReleaseEntrancePredecessor(path,read(path),underlyingEntranceReader(read));\n  const frozen=historicalOwners?.[path]?.source;\n  if(path===reactionDispatchPath && !(typeof frozen==='string'&&(raw===frozen||raw===frozen.replaceAll('\\n','\\r\\n')))\n    && !(uniformSource(raw)&&isReleaseVocabularyPredecessor(path,raw))){\n   // Authenticate before the architecture inverse can turn the superseded import into a valid older vocabulary.\n   const prior=beforeReactionDispatch(path,raw);\n   assert.notEqual(prior,raw,'combined linked owner identity: '+path+' changed during Develop backflow validation');\n   raw=prior;\n  }"
   },
   {
    "at": 458,
    "before": "  if(!uiEntranceOwns(path)&&!vocabulary&&path!==battleActionsPath&&!Object.hasOwn(battleInputHistory,path)&&!Object.hasOwn(linkedBackflow,path))return source;\n  const frozen=historicalOwners?.[path]?.source;",
    "after": "  if(!uiEntranceOwns(path)&&!vocabulary&&path!==battleActionsPath&&!Object.hasOwn(battleInputHistory,path)&&!Object.hasOwn(linkedBackflow,path))return source;"
   }
  ]
 }
]);

// The current encoder imports the relocated mask. Archived readers retain their exact imports.
const maskReaderContinuations=Object.freeze([
 {
  "path": "tests/helpers/boss-map-scroll-source.mjs",
  "beforeSha256": "750d9b0064adcad8b4f82bb23874a921406bbda3f88612c8291caf78563075af",
  "beforeBlob": "957d484dac5422291626e3e0d6366b66023cb930",
  "afterSha256": "2225922e7d38eed1269ce4515e13a4e413ad1534f428fadb8994e29676b315cb",
  "afterBlob": "130b260423e58e610bb41040059a40ee1677a45a",
  "hunks": [
   {
    "at": 349,
    "before": "export function bossMapScrollIdentity(path) {\n return Object.hasOwn(changes,path) ? changes[path].current : undefined;",
    "after": "// Only the two production imports and the isolated encoder adapter change\n// when the six-line mask module moves. Keep the existing Boss receipts intact.\nconst originalMaskImport=\"import {isNativeRectMask} from './native-image-mask.mjs';\";\nconst movedMaskImport=\"import {isNativeRectMask} from './art/native-image-mask.mjs';\";\nconst maskMove={\n 'scripts/build-ui.mjs':{\n  sha256:'696218578e95a3a01b8fab52d6c4d65380825cc411eb4577fce447e919913aa0',gitBlob:'69c389be9b55aa23419b159bc14202267f1e56e1',\n  at:39,before:originalMaskImport,after:movedMaskImport,\n },\n 'scripts/native-ui-encoder.mjs':{\n  sha256:'ce77c37031fadbdf6bdf788db0aa80b99b223277a37544bcd725ef9602217484',gitBlob:'d05dd1f660e86ba98054eec1b4a479659f4f751d',\n  at:6,before:originalMaskImport,after:movedMaskImport,\n },\n 'tests/native-client-check.test.mjs':{\n  sha256:'d519e9cc5772c266fe2df285c3e22fa35810e035294d568dd2dbd4f1c4763411',gitBlob:'25a9a8fc7f5d361ff79dcbae1249301feb5be199',\n  at:144,before:\" writeFileSync(join(adapter,'native-image-mask.mjs'),readFileSync(new URL('../scripts/native-image-mask.mjs',import.meta.url)));\",\n  after:\" mkdirSync(join(adapter,'art'));\\n writeFileSync(join(adapter,'art','native-image-mask.mjs'),readFileSync(new URL('../scripts/art/native-image-mask.mjs',import.meta.url)));\",\n },\n};\n\nexport function bossMapScrollIdentity(path,source) {\n if(!Object.hasOwn(changes,path))return undefined;\n const current=changes[path].current;\n if(source===undefined)return current;\n if(typeof source!=='string')return undefined;\n const lf=source.replaceAll('\\r\\n','\\n');\n if(lf.includes('\\r')||source!==lf&&source!==lf.replaceAll('\\n','\\r\\n'))return undefined;\n if(exactSourceMatches(lf,current))return current;\n const moved=Object.hasOwn(maskMove,path)&&maskMove[path];\n if(moved&&exactSourceMatches(lf,moved))return {sha256:moved.sha256,gitBlob:moved.gitBlob};\n}\n\nfunction beforeMaskMove(path,source) {\n const moved=Object.hasOwn(maskMove,path)&&maskMove[path];\n if(!moved||!exactSourceMatches(source,moved))return source;\n const current=changes[path].current;\n const prior=restoreExactFixtureHunks({path,beforeSha256:current.sha256,afterSha256:moved.sha256,hunks:[moved]},path,source);\n assert(exactSourceMatches(prior,current),'exact pre-move native mask consumer: '+path);\n return prior;"
   },
   {
    "at": 452,
    "before": " const owner=beforeNativeCenterPivotFixture(path,beforeMapOwnerSplit(path,lf));",
    "after": " const owner=beforeMaskMove(path,beforeNativeCenterPivotFixture(path,beforeMapOwnerSplit(path,lf)));"
   }
  ]
 },
 {
  "path": "tests/helpers/chapter-battle-scene-source.mjs",
  "beforeSha256": "4b99dedda537ad0f729ebb4946b0003fe3dc67e5ed7681323565c630882a95b5",
  "beforeBlob": "8b11d26f4918ed0f9f82e1c9eb7052f74a78aebf",
  "afterSha256": "057dd66c4cd82a7bbf9c0ce77c40503f651394c34aa67810f1d6e4c8e0591424",
  "afterBlob": "e7505e217027edd1b90312882b0d3df3156e0bda",
  "hunks": [
   {
    "at": 925,
    "before": "  const expected = clearanceIdentity ?? (bossMaskSource ? bossMapScrollIdentity(path)",
    "after": "  const expected = clearanceIdentity ?? (bossMaskSource ? bossMapScrollIdentity(path,source)"
   }
  ]
 },
 {
  "path": "tests/helpers/release-enemy-clearance-source.mjs",
  "beforeSha256": "639e23e4ec52595d0aacdfb126612cc7f5818982e934642a9beb360314d0af57",
  "beforeBlob": "aab1663fc357fed3fddde758d4f79d4a939f2f72",
  "afterSha256": "66cedaa19ed69aba0f73e2c27172c33fe4dc77b784258d28b2c837b3e226486e",
  "afterBlob": "94af83eda74dfbad8d3a2abfcd1c4bf710b8ab31",
  "hunks": [
   {
    "at": 547,
    "before": "});",
    "after": "});\nconst maskChapterPath='tests/helpers/chapter-battle-scene-source.mjs';\nconst maskChapter={\n current:{sha256:'057dd66c4cd82a7bbf9c0ce77c40503f651394c34aa67810f1d6e4c8e0591424',gitBlob:'e7505e217027edd1b90312882b0d3df3156e0bda'},\n previous:successorInputs[maskChapterPath].current,\n hunks:[{at:925,count:1,before:'  const expected = clearanceIdentity ?? (bossMaskSource ? bossMapScrollIdentity(path)'}],\n};\nfunction beforeMaskChapter(path,raw){\n return path===maskChapterPath?restoreReleaseInput(path,raw,maskChapter):raw;\n}"
   },
   {
    "at": 561,
    "before": "export function releaseEnemyClearanceIdentity(path,source) {",
    "after": "export function releaseEnemyClearanceIdentity(path,source) {\n if(beforeMaskChapter(path,source)!==source)return maskChapter.current;"
   },
   {
    "at": 578,
    "before": "export function releaseEnemyClearanceStage(path,source) {",
    "after": "export function releaseEnemyClearanceStage(path,source) {\n source=beforeMaskChapter(path,source);"
   },
   {
    "at": 796,
    "before": "export function beforeReleaseEnemyClearance(path,raw) {",
    "after": "export function beforeReleaseEnemyClearance(path,raw) {\n raw=beforeMaskChapter(path,raw);"
   }
  ]
 }
]);

export const currentDetachedInputs=Object.freeze({
 [potionCallbackConfigLayout.path]:potionCallbackConfigLayout.afterSha256,
 [actorPresenceConfigLayout.path]:actorPresenceConfigLayout.afterSha256,
 ...detachedInputsBeforeReplayGuard,
 'tests/helpers/release-entrance-owner-source.mjs':'98b8369fb8724d2a512bf76cafae8a1d32a5a885e5f0262401f9f8193e601154',
 [eventPreviewConfigLayoutHelper.path]:eventPreviewConfigLayoutHelper.current.sha256,
 'tests/helpers/develop-release-backflow-source.mjs':'11d963b4cec946627dfdcc246901d49b27ac13072151d9371f7bac935ac2a991',
 'tests/helpers/power-shop-source-inverse.mjs':'bcf4358902fff59dfb345420541b6c4ac1a71e99fda18adb500c9f7496f19424',
 'tests/helpers/chapter-battle-scene-source.mjs':'4b99dedda537ad0f729ebb4946b0003fe3dc67e5ed7681323565c630882a95b5',
 'tests/helpers/boss-map-scroll-source.mjs':'750d9b0064adcad8b4f82bb23874a921406bbda3f88612c8291caf78563075af',
 'tests/fixtures/release-map-owner-before.lua.gz':'70dced3447a73e5e40ef8237463456e567b2c84156af5b63207003334df80335',
 [currentLayoutRuntimeContinuation.path]:currentLayoutRuntimeContinuation.afterSha256,
 'tests/helpers/release-sts-detail-source.mjs':'39a2240262415938573b2553de026c7d3ed1984f19cd60b5b602e02d2bfabec0',
 'tests/fixtures/release-sts-detail-source.json.gz':'8f755b932e94da02b8ed36d85b52a7c663a7fb896e1a55670d1504dbb8b07bf8',
 [closeoutOwnerSamplingContinuation.path]:closeoutOwnerSamplingContinuation.afterSha256,
 [defectClosureContinuation.path]:defectClosureContinuation.afterSha256,
 [formationClosureContinuation.path]:formationClosureContinuation.afterSha256,
 ...Object.fromEntries(releaseDetailInventoryContinuation.map(row=>[row.path,row.afterSha256])),
 ...Object.fromEntries(mapOwnerReplayContinuation.map(row=>[row.path,row.afterSha256])),
 'tests/helpers/hotfix-bgm-resume-source.mjs':'5e195c1e32e73e89ea109915e0cb1b16a3e85d655073db8f2bbabb0538ac586d',
 'tests/helpers/hotfix-hand-focus-source.mjs':'ab2f975382168eebee8f979ef8b4a18a066f4d8b77fe14ca8ccb7799c928a119',
 [releaseLuaInventoryClosureContinuation.path]:releaseLuaInventoryClosureContinuation.afterSha256,
 [shockwaveTipClosureContinuation.path]:shockwaveTipClosureContinuation.afterSha256,
 [hostedRewardLaneReplayContinuation.path]:hostedRewardLaneReplayContinuation.afterSha256,
 'tests/helpers/release-v220-ci-repair-source.mjs':'ba50f87c06bcca059d5b3024e96dc0f15b3ec323e5f6fff993f54a9018430ab2',
 // The current isolated replay loads the same authenticated backflow readers.
 'tests/helpers/release-closure-fixture-source.mjs':'0a502e3401912bbd22d59ca3be7a093d254b815c04199ba60377b1a67eadad40',
 'tests/helpers/stable-battle-backflow-source.mjs':'27a4fe0ab557aee1afabcf0555a5a38b23041ee580ceb7bfd6eee3db1389e406',
 ...Object.fromEntries(portraitFeedbackFreshnessContinuations.map(row=>[row.path,row.afterSha256])),
 [matchTimerClosureContinuation.path]:matchTimerClosureContinuation.afterSha256,
 [matchTimerSelectionContinuation.path]:matchTimerSelectionContinuation.afterSha256,
 [neowProductionReadContinuation.path]:neowProductionReadContinuation.afterSha256,
 [neowSelectionReceiptContinuation.path]:neowSelectionReceiptContinuation.afterSha256,
 'tests/helpers/hotfix-neow-render-source.mjs':'060775383807cb8ec1f1433cb1509acccf6c8fb3ea4b7b96edc91f484beb901b',
 'tests/helpers/hotfix-shop-hover-source.mjs':'b46b7ae825dd005ed858bf6b3fa8dbeda4072319bbe900e8f53d7b937cf2c809',
 'tests/helpers/hotfix-card-reading-source.mjs':'4562f347faafef8a4eca5a471f373a12b891e71bf7d816038349f48168f89393',
 ...Object.fromEntries(cardReadingReplayContinuations.map(row=>[row.path,row.afterSha256])),
 ...Object.fromEntries(retirementReplayContinuations.map(row=>[row.path,row.afterSha256])),
 ...Object.fromEntries(hudDeckReplayContinuations.map(row=>[row.path,row.afterSha256])),
 'tests/helpers/replay-reviewed-selection.mjs':'feab866888dfc583417e08914d2c2b6b72df2a4204240e887acab9b9e4395950',
 [feedbackClosureContinuation.path]:feedbackClosureContinuation.afterSha256,
 [feedbackSelectionContinuation.path]:feedbackSelectionContinuation.afterSha256,
 [feedbackClearanceContinuation.path]:feedbackClearanceContinuation.afterSha256,
 [feedbackEntranceContinuation.path]:feedbackEntranceContinuation.afterSha256,
 'tests/helpers/hotfix-feedback-publication-source.mjs':'81422fdfa0283434b243c6431cf56d62fab2993a794de6908fa13986c1ea513d',
 ...Object.fromEntries(nodeDestroyReplayContinuations.map(row=>[row.path,row.afterSha256])),
 ...Object.fromEntries(rebuildFixtureReplay.map(row=>[row.path,row.afterSha256])),
 'tests/helpers/hotfix-detail-reentry-source.mjs':'888ba407eee10be02022fee4cc0213427527b63d1e99823ad8fbeda8e2d26035',
 ...Object.fromEntries(detailReentryReplayContinuations.map(row=>[row.path,row.afterSha256])),
 [choiceClosureContinuation.path]:choiceClosureContinuation.afterSha256,
 [rewardSelectionContinuation.path]:rewardSelectionContinuation.afterSha256,
 [rewardClearanceContinuation.path]:rewardClearanceContinuation.afterSha256,
 [rewardEntranceContinuation.path]:rewardEntranceContinuation.afterSha256,
 'tests/helpers/hotfix-reward-animation-source.mjs':'d952a6ad5120990f20a1d4e5c2924f3c098311260a2a4867ba304f29f5ee2df2',
 'tests/helpers/hotfix-card-choice-source.mjs':'77a0ef474a8bd90f5b37ff0be1b9cbfe1c95b95eb66a42bb3baacdb3f5cf75cf',
 ...Object.fromEntries(cardChoiceReplayContinuations.map(row=>[row.path,row.afterSha256])),
 [choiceSelectionContinuation.path]:choiceSelectionContinuation.afterSha256,
 [choiceEntranceContinuation.path]:choiceEntranceContinuation.afterSha256,
 [choiceRetirementContinuation.path]:choiceRetirementContinuation.afterSha256,
 [rewardPublicationReplay.path]:rewardPublicationReplay.afterSha256,
 ...Object.fromEntries(deckVisibilityReplayContinuations.map(row=>[row.path,row.afterSha256])),
 ...Object.fromEntries(abandonedMatchReplayContinuations.map(row=>[row.path,row.afterSha256])),
 [deckModelContinuation.path]:deckModelContinuation.afterSha256,
 [deckActorFailureReplay.path]:deckActorFailureReplay.afterSha256,
 ...Object.fromEntries(intentVisibilityReplay.map(row=>[row.path,row.afterSha256])),
 [candleSelectionContinuation.path]:candleSelectionContinuation.afterSha256,
 [intentVisibilityIntegrationReplay.path]:intentVisibilityIntegrationReplay.afterSha256,
 [rewardHostPublicationReplay.path]:rewardHostPublicationReplay.afterSha256,
 ...Object.fromEntries(choiceOwnershipReplayContinuations.map(row=>[row.path,row.afterSha256])),
 [shopChoiceOwnershipReplay.path]:shopChoiceOwnershipReplay.afterSha256,
 [legacySourceReaderFixtureContinuation.path]:legacySourceReaderFixtureContinuation.afterSha256,
 ...Object.fromEntries(gameUiRetirementContinuations.map(row=>[row.path,row.afterSha256])),
 'tests/helpers/hotfix-choice-ownership-source.mjs':'5dd5032eaf8fcccb3d28dd72886aa2de575d59ef3ee16c677aaf1903f128e3f6',
 [byrdScaleReceiptReplay.path]:byrdScaleReceiptReplay.afterSha256,
 ...Object.fromEntries(deckOpeningContinuations.map(row=>[row.path,row.afterSha256])),
 [sessionMenuMapClosureContinuation.path]:sessionMenuMapClosureContinuation.afterSha256,
 [nodeLifecycleEntranceContinuation.path]:nodeLifecycleEntranceContinuation.afterSha256,
 [storageSelectionContinuation.path]:storageSelectionContinuation.afterSha256,
 [candidatePackagePreflightContinuation.path]:candidatePackagePreflightContinuation.afterSha256,
 'tests/helpers/integration-pr-targets-source.mjs':'d47cab2454cb7fe6a71891c1db10622614a6b895d40c689fefd88714978e8589',
 'tests/helpers/integration-pr-targets-source.json':'c92ee471031e7d8eda3eba60a277fb81289bc42ea4293b9629f7150d51082b2b',
 'tests/helpers/master-backflow-source.mjs':'92f6987749b750400f794bee5708d81e18becffa4cc87dedd9242ed2eaa470cc',
 [relicMatchRuntimeContinuation.path]:relicMatchRuntimeContinuation.afterSha256,
 ...Object.fromEntries(dispatchReaderContinuations.map(row=>[row.path,row.afterSha256])),
 ...Object.fromEntries(maskReaderContinuations.map(row=>[row.path,row.afterSha256])),
});

const stsDetailRuntime=Object.freeze({
 current:{sha256:'93d263928f8b024e6cd7557e7279220237e19aa119629dc1939549902653c49a',gitBlob:'e83935e542ef13de6dfd4802edd6560bb0094d5c'},
 previous:{sha256:'1cf1f1d3c8e13caca6c8480da3c332b9283ce2fa074525359f685109ef6f9494',gitBlob:'7a0803c2201b7d5ff25347708fc40dd5b3b17e88'},
});
function beforeStsDetailRuntime(path,raw){
 if(path!=='tests/helpers/combined-epoch/source-epoch-runtime.mjs')return raw;
 const source=raw.toString('utf8'),lf=source.replaceAll('\r\n','\n');
 const {current,previous}=stsDetailRuntime;
 if(!raw.equals(Buffer.from(source))||lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n')||!exactSourceMatches(lf,current))return raw;
 const hunks=[
  {at:0,before:"import {beforeReleaseClosureFixture} from '../release-closure-fixture-source.mjs';",
   after:"import {beforeReleaseClosureFixture} from '../release-closure-fixture-source.mjs';\nimport {beforeStsDetailSource,readStsDetailOwners} from '../release-sts-detail-source.mjs';"},
  {at:163,before:'  const readRawInput=rawReader(readSource);\n  const projected=entrancePredecessor(path,source,',
   after:'  const readRawInput=readStsDetailOwners(rawReader(readSource));\n  const projected=entrancePredecessor(path,beforeStsDetailSource(path,source),'},
 ];
 const prior=restoreExactFixtureHunks({path,beforeSha256:previous.sha256,afterSha256:current.sha256,hunks},path,lf);
 assert(exactSourceMatches(prior,previous),'exact pre-STS detail combined runtime');
 return Buffer.from(source===lf?prior:prior.replaceAll('\n','\r\n'));
}

export function isStsDetailRuntimeCurrent(source){
 if(typeof source!=='string')return false;
 const lf=source.replaceAll('\r\n','\n');
 if(!lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'))&&
  exactSourceMatches(lf,{sha256:relicMatchRuntimeContinuation.afterSha256,gitBlob:relicMatchRuntimeContinuation.afterBlob}))return true;
 const {afterSha256,afterBlob}=currentLayoutRuntimeContinuation;
 return !lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'))&&
  exactSourceMatches(lf,{sha256:afterSha256,gitBlob:afterBlob});
}

const stsDetailCloseout=Object.freeze({
 "path": "tests/helpers/closeout-source-epoch.mjs",
 "beforeSha256": "193e27b3e02e4afca1d2d6fcf6b78e64d18c3853b11f96d631538c5623e2e35b",
 "afterSha256": "5622c6d85e9c80ed51a12a5c1cdadf0f00e2dfb33c2558e33c065bcc6b847688",
 "beforeBlob": "8523062f30c400de9c3e618df45174edb13d78e3",
 "afterBlob": "805676db8c919f667e5102fb48b9497a1aaba4a8",
 "hunks": [
  {
   "at": 1,
   "before": "import { entrancePredecessor } from './ui-entrance-source.mjs';",
   "after": "import { entrancePredecessor, underlyingEntranceReader } from './ui-entrance-source.mjs';"
  },
  {
   "at": 79,
   "before": " const projected=sourceEpoch.preCombinedSource(path,source,{target,readSource,releaseLayoutsAlreadyProjected:true});",
   "after": " // The Combined projector runs its own entrance admission. Its #1080 owner\n // wrapper needs the raw entrance reader, not an already projected cohort.\n const projected=sourceEpoch.preCombinedSource(path,source,{target,\n  readSource:underlyingEntranceReader(readSource),releaseLayoutsAlreadyProjected:true});"
  }
 ]
});
export function isStsDetailCloseoutCurrent(source){
 if(typeof source!=='string')return false;
 const lf=source.replaceAll('\r\n','\n');
 const {afterSha256:sha256,afterBlob:gitBlob}=closeoutOwnerSamplingContinuation;
 return !lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'))&&exactSourceMatches(lf,{sha256,gitBlob});
}

const powerShopFacade = Object.freeze({
 "path": "tests/helpers/power-shop-source-inverse.mjs",
 "beforeSha256": "c6035aeea5b3f563160a582753b7357a9c4e0c2326c5302221788e6c0180678d",
 "beforeBlob": "91f9507ba5c965c81b7075720a5631306c7bd2c2",
 "afterSha256": "bcf4358902fff59dfb345420541b6c4ac1a71e99fda18adb500c9f7496f19424",
 "afterBlob": "807e7affad44fafe48127ac3e5308eaa05701d19",
 "hunks": [
  {
   "at": 4,
   "before": "import {readFileSync} from 'node:fs';\nconst live=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');\nexport function prePowerShopSource(path,source,{readSource=live}={}){\n const projected=sourceEpoch.preCombinedSource(path,source,{target:'powerShop',readSource});\n return original(path,projected,{readSource:(typeof readSource==='function'?sourceEpoch.combinedReader(readSource,'powerShop'):readSource)});\n}",
   "after": "import {readFileSync} from 'node:fs';\nimport {beforeStsDetailSource} from './release-sts-detail-source.mjs';\nimport {configSourceTokens,sourceConfigLayoutMatches} from './source-fingerprint.mjs';\nimport {createHash} from 'node:crypto';\nconst live=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');\nconst configPath='config/architecture.json';\nfunction normalizePrimaryConfig(path,source){\n // The original Power Shop contract admits config whitespace in a primary\n // input only. Anchor that token stream to the exact #1080 successor first.\n if(path!==configPath||typeof source!=='string'||beforeStsDetailSource(path,source)!==source)return source;\n const lf=source.replaceAll('\\r\\n','\\n');\n if(lf.includes('\\r')||source!==lf&&source!==lf.replaceAll('\\n','\\r\\n'))return source;\n const raw=live(configPath);\n if(beforeStsDetailSource(configPath,raw)===raw)return source;\n const tokens=createHash('sha256').update(configSourceTokens(raw)).digest('hex');\n return sourceConfigLayoutMatches(source,tokens)?raw:source;\n}\nexport function prePowerShopSource(path,source,{readSource=live}={}){\n const projected=sourceEpoch.preCombinedSource(path,normalizePrimaryConfig(path,source),{target:'powerShop',readSource});\n return original(path,projected,{readSource:(typeof readSource==='function'?sourceEpoch.combinedReader(readSource,'powerShop'):readSource)});\n}"
  }
 ]
});
function beforePowerShopFacade(path,raw){
 if(path!==powerShopFacade.path)return raw;
 const source=raw.toString('utf8'),lf=source.replaceAll('\r\n','\n');
 if(!raw.equals(Buffer.from(source))||lf.includes('\r')||
  source!==lf&&source!==lf.replaceAll('\n','\r\n')||
  !exactSourceMatches(lf,{sha256:powerShopFacade.afterSha256,gitBlob:powerShopFacade.afterBlob}))return raw;
 const prior=restoreExactFixtureHunks(powerShopFacade,path,lf);
 assert(exactSourceMatches(prior,{sha256:powerShopFacade.beforeSha256,gitBlob:powerShopFacade.beforeBlob}),
  'exact pre-STS Power Shop facade');
 return Buffer.from(source===lf?prior:prior.replaceAll('\n','\r\n'));
}

const colorlessFacade=Object.freeze({
 "path": "tests/helpers/colorless-catalog-source-inverse.mjs",
 "beforeSha256": "ca654dba3b490f2d5f857933931992d1b72b346df246165499631cca7f6f717d",
 "beforeBlob": "94c5af24ef7e9e76b53116e97fc55d25d353f482",
 "afterSha256": "b62d81b75333473aa9ffdef355389be0a6b8f332247c704a4f6ae210c94f3365",
 "afterBlob": "748bf85187b272846bff8e70cf195317dc31002d",
 "hunks": [
  {
   "at": 5,
   "before": "import {readFileSync} from 'node:fs';\nconst live=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');\nconst descriptionPath='src/lua/abyss_colorless_cards.lua';\nexport function preColorlessCatalogSource(path,source,{readSource=live}={}){\n if(!Object.hasOwn(colorlessCatalogSourceProof.files[path]??{},'beforeSource'))return source;\n readSource=readers.get(readSource)??readSource;\n const projected=sourceEpoch.preCombinedSource(path,source,{target:'colorless',readSource});",
   "after": "import {readFileSync} from 'node:fs';\nimport assert from 'node:assert/strict';\nimport {beforeStsDetailSource} from './release-sts-detail-source.mjs';\nimport {architectureSourceFormat} from './architecture-source-format.mjs';\nconst live=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');\nconst architecturePath='config/architecture.json';\nfunction normalizePrimaryConfig(path,source){\n // Preserve the original token-only primary-input allowance for the exact\n // #1080 release successor. Linked reads still authenticate raw owner bytes.\n if(path!==architecturePath||typeof source!=='string'||beforeStsDetailSource(path,source)!==source)return source;\n const lf=source.replaceAll('\\r\\n','\\n');\n if(lf.includes('\\r')||source!==lf&&source!==lf.replaceAll('\\n','\\r\\n'))return source;\n try{\n  const input=architectureSourceFormat(path,source);\n  if(!input.tokensEqual)return source;\n  const raw=live(path);\n  if(beforeStsDetailSource(path,raw)===raw)return source;\n  const custody=architectureSourceFormat(path,raw);\n  return custody.tokensEqual&&input.formatted===custody.formatted?raw:source;\n }catch{return source;}\n}\nconst descriptionPath='src/lua/abyss_colorless_cards.lua';\nexport function preColorlessCatalogSource(path,source,{readSource=live}={}){\n if(!Object.hasOwn(colorlessCatalogSourceProof.files[path]??{},'beforeSource'))return source;\n readSource=readers.get(readSource)??readSource;\n const input=normalizePrimaryConfig(path,source);\n if(input!==source&&typeof readSource==='function'){\n  const raw=readSource,current=input.replaceAll('\\r\\n','\\n');\n  const strictRead=owner=>{\n   const value=raw(owner);\n   if(owner===architecturePath)\n    assert(value===current||value===current.replaceAll('\\n','\\r\\n'),\n     'Colorless catalog linked owner identity: '+owner);\n   return value;\n  };\n  // Establish freshness even if a legacy reader does not request this path,\n  // and keep enforcing the same raw identity on every downstream reread.\n  strictRead(path);readSource=strictRead;\n }\n const projected=sourceEpoch.preCombinedSource(path,input,{target:'colorless',readSource});"
  }
 ]
});
function beforeColorlessFacade(path,raw){
 if(path!==colorlessFacade.path)return raw;
 const source=raw.toString('utf8'),lf=source.replaceAll('\r\n','\n');
 if(!raw.equals(Buffer.from(source))||lf.includes('\r')||
  source!==lf&&source!==lf.replaceAll('\n','\r\n')||
  !exactSourceMatches(lf,{sha256:colorlessFacade.afterSha256,gitBlob:colorlessFacade.afterBlob}))return raw;
 const prior=restoreExactFixtureHunks(colorlessFacade,path,lf);
 assert(exactSourceMatches(prior,{sha256:colorlessFacade.beforeSha256,gitBlob:colorlessFacade.beforeBlob}),
  'exact pre-STS Colorless facade');
 return Buffer.from(source===lf?prior:prior.replaceAll('\n','\r\n'));
}

const recordingReplay=Object.freeze({
 "path": "tests/helpers/release-ui-restore-source.mjs",
 "beforeSha256": "9f56948b5d5f76f31c1780a27f6e1993d637a95de3ac2bafd19dacad2cbb0618",
 "beforeBlob": "f4ed5ab66931fc3eb1ef758820a5e740716eee57",
 "afterSha256": "1567578ede7a5fca035e02f5fe25f4b375abf272b58afcac5ee92ce64c759fcf",
 "afterBlob": "153fda488337abd41b54374c6fbe13d3fc706e6d",
 "hunks": [
  {
   "at": 8,
   "before": "import {beforeReleaseDeckPointer} from './release-deck-pointer-source.mjs';",
   "after": "import {beforeReleaseDeckPointer} from './release-deck-pointer-source.mjs';\nimport {beforeStsDetailSource} from './release-sts-detail-source.mjs';"
  },
  {
   "at": 119,
   "before": " if(path==='src/lua/abyss_deck_ui.lua'&&beforeReleaseDeckPointer(path,source)!==source)\n  authenticateUiEntrance(owner=>read(owner,'utf8'));",
   "after": " const deckPath='src/lua/abyss_deck_ui.lua';\n const deck=path===deckPath?beforeStsDetailSource(path,source):source;\n const releasedDeck=path===deckPath&&beforeReleaseDeckPointer(path,deck)!==deck;\n const rawRead=read,observed=new Map();\n let entranceAuthenticated=false;\n // Keep raw reads stable across both cohort admission and legacy projection.\n const uniform=raw=>{\n  if(typeof raw!=='string')return false;\n  const lf=raw.replaceAll('\\r\\n','\\n');\n  return !lf.includes('\\r')&&(raw===lf||raw===lf.replaceAll('\\n','\\r\\n'));\n };\n const rawOwner=(owner,encoding)=>{\n  const raw=rawRead(owner,encoding);\n  if(typeof raw!=='string'||(!owner.startsWith('src/')&&owner!=='config/architecture.json'))return raw;\n  const stable=uniform(raw)?raw.replaceAll('\\r\\n','\\n'):raw;\n  if(observed.has(owner))assert.equal(stable,observed.get(owner),'recording UI linked owner changed: '+owner);\n  else observed.set(owner,stable);\n  return raw;\n };\n const authenticate=()=>{\n  if(entranceAuthenticated)return;\n  authenticateUiEntrance(owner=>{\n   const raw=rawOwner(owner,'utf8');\n   assert(uniform(raw),'recording UI linked owner identity: '+owner);\n   return raw;\n  });\n  entranceAuthenticated=true;\n };\n // Peel #1080 only for this deck owner, and only after checking the live\n // entrance cohort against unprojected reads.\n if(releasedDeck)authenticate();\n read=(owner,encoding)=>{\n  const raw=rawOwner(owner,encoding);\n  if(owner!==deckPath)return raw;\n  if(releasedDeck)assert(uniform(raw)&&\n   raw.replaceAll('\\r\\n','\\n')===source.replaceAll('\\r\\n','\\n'),'recording UI linked owner changed: '+owner);\n  if(beforeStsDetailSource(owner,raw)!==raw)authenticate();\n  // Map-deck owns this conversion; retain raw custody until its linked check.\n  return raw;\n };\n if(releasedDeck)read(path,'utf8');"
  }
 ]
});
function beforeRecordingReplay(path,raw){
 if(path!==recordingReplay.path)return raw;
 const source=raw.toString('utf8'),lf=source.replaceAll('\r\n','\n');
 if(!raw.equals(Buffer.from(source))||lf.includes('\r')||
  source!==lf&&source!==lf.replaceAll('\n','\r\n')||
  !exactSourceMatches(lf,{sha256:recordingReplay.afterSha256,gitBlob:recordingReplay.afterBlob}))return raw;
 const prior=restoreExactFixtureHunks(recordingReplay,path,lf);
 assert(exactSourceMatches(prior,{sha256:recordingReplay.beforeSha256,gitBlob:recordingReplay.beforeBlob}),
  'exact pre-recording replay helper');
 return Buffer.from(source===lf?prior:prior.replaceAll('\n','\r\n'));
}

const mapDeckDetailReplay=Object.freeze({
 "path": "tests/helpers/release-map-deck-source.mjs",
 "beforeSha256": "1942cd6f35dc83b27dd97b3b5f17f42bc9be54b110611150386199a08682dd7a",
 "beforeBlob": "5469397d9ac31f736b354092ac98b15eeeaf9edf",
 "afterSha256": "5380e5c41fe2aa8fe7f5c882ef168bd85bb2415216c906a6443455c5ee0d6e40",
 "afterBlob": "f3bbd0e8bb9ffa165e050c0b0d7463c8dc69cf99",
 "hunks": [
  {
   "at": 11,
   "before": "import {beforeReleaseDeckPointer} from './release-deck-pointer-source.mjs';",
   "after": "import {beforeReleaseDeckPointer} from './release-deck-pointer-source.mjs';\nimport {beforeStsDetailSource} from './release-sts-detail-source.mjs';"
  },
  {
   "at": 192,
   "before": " const beforeOwner=(owner,raw)=>owner===deckPath?beforeReleaseDeckPointer(owner,raw):",
   "after": " const beforeOwner=(owner,raw)=>owner===deckPath?beforeReleaseDeckPointer(owner,beforeStsDetailSource(owner,raw)):"
  },
  {
   "at": 193,
   "before": "  owner===mapPath?beforeReleaseClosureFixture(owner,raw):raw;",
   "after": "  owner===mapPath?beforeReleaseClosureFixture(owner,raw):raw;\n // Remember exact linked deck samples before either inverse. The reviewed\n // successor and its immediate predecessor must never be interchangeable reads.\n let deckObserved;"
  },
  {
   "at": 198,
   "before": " source=beforeOwner(path,source);",
   "after": " source=beforeOwner(path,source);\n const productionPrimary=Object.hasOwn(productionMapDeckSources,path)&&\n  uniformCurrent(source,productionMapDeckSources[path].after);\n const sampleOwner=(owner,...args)=>{\n  const raw=rawRead(owner,...args);\n  if(owner!==deckPath)return raw;\n  const lf=typeof raw==='string'?normalize(raw):raw;\n  const observation=typeof lf==='string'&&!lf.includes('\\r')&&\n   (raw===lf||raw===lf.replaceAll('\\n','\\r\\n'))?lf:raw;\n  if(deckObserved!==undefined)assert.equal(observation,deckObserved,'map deck linked owner identity: '+owner);\n  else deckObserved=observation;\n  // The unchanged card skin, view and map also occur in earlier complete\n  // inputs. A raw #1080 architecture distinguishes this live cohort.\n  if(productionPrimary&&beforeStsDetailSource(owner,raw)===raw&&\n   uniformCurrent(beforeReleaseDeckPointer(owner,raw),productionMapDeckSources[owner].after)){\n   const configPath='config/architecture.json';\n   const config=rawRead(configPath,'utf8');\n   assert(beforeStsDetailSource(configPath,config)===config,'map deck linked owner identity: '+owner);\n  }\n  return raw;\n };\n if(path===deckPath&&source!==liveSource){\n  const live=sampleOwner(path,'utf8');\n  assert(typeof live==='string'&&normalize(live)===normalize(liveSource)&&\n   (live===normalize(live)||live===normalize(live).replaceAll('\\n','\\r\\n')),\n   'map deck linked owner identity: '+path);\n }"
  },
  {
   "at": 230,
   "before": " read=(owner,...args)=>beforeOwner(owner,rawRead(owner,...args));",
   "after": " read=(owner,...args)=>beforeOwner(owner,sampleOwner(owner,...args));"
  }
 ]
});
function beforeMapDeckDetailReplay(path,raw){
 if(path!==mapDeckDetailReplay.path)return raw;
 const source=raw.toString('utf8'),lf=source.replaceAll('\r\n','\n');
 if(!raw.equals(Buffer.from(source))||lf.includes('\r')||
  source!==lf&&source!==lf.replaceAll('\n','\r\n')||
  !exactSourceMatches(lf,{sha256:mapDeckDetailReplay.afterSha256,gitBlob:mapDeckDetailReplay.afterBlob}))return raw;
 const prior=restoreExactFixtureHunks(mapDeckDetailReplay,path,lf);
 assert(exactSourceMatches(prior,{sha256:mapDeckDetailReplay.beforeSha256,gitBlob:mapDeckDetailReplay.beforeBlob}),
  'exact pre-STS map deck replay helper');
 return Buffer.from(source===lf?prior:prior.replaceAll('\n','\r\n'));
}

const combinedDetailInventory=Object.freeze({
 "path": "tests/integration-source-epoch.test.mjs",
 "beforeSha256": "c01c05a38b05b9a405f009da808c1af295f48bf3653d70fbeb8346ec1d8feaf2",
 "beforeBlob": "95629736179479ea8c9319150c6beafc95360037",
 "afterSha256": "414ac94797e5fd35e8fa1e18dc0973c8d475d92809022e30c218a11e047131ce",
 "afterBlob": "8f977698ebd95509371abade3aeb47138ff8b2e0",
 "hunks": [
  {
   "at": 265,
   "before": " }\n});\ntest('combined epoch authenticates the complete current production tree',()=>{\n const live=['config/architecture.json',...readdirSync('src/lua').filter(p=>p.endsWith('.lua')).map(p=>'src/lua/'+p)].sort();\n const files=reviewedStsStyleInventory(live);\n const recorded=Object.keys(proof.current).filter(path=>path!==retiredControllerPath&&proof.current[path]!==null).sort();\n const {current:read,entrance,readOwner}=integrationProductionReaders();",
   "after": " }\n});\n// The historical combined epoch predates only these three #1080 UI additions.\nconst releaseDetailInventoryOwners=Object.freeze({\n 'src/lua/abyss_card_browse_preview.lua':['e0d1d3262f93251bc47681cd25713a4532b2552d11f55cc6e3c2e8297d11c5bb','54c7d8fb78276b57017e91470f3129be02ad1e29'],\n 'src/lua/abyss_card_keyword_tip.lua':['291991d574c7056c675ee90f217d81c3b546da865b56fc71fdaed3cfd60a1a9a','fae7fb2fe4338beb16ef59180d0db7784e0d2a48'],\n 'src/lua/abyss_node_ui_card_inspection.lua':['51cc94804f4a33bdc43be23510a060e1c4acdaa222082e3ecafcc7fa268787ee','1bcdf13d9ca0f434c23cd9a0a874b5a33953dfb1'],\n});\nfunction beforeReleaseDetailInventory(paths,read=path=>readFileSync(path,'utf8')){\n for(const [path,[sha256,blob]] of Object.entries(releaseDetailInventoryOwners)){\n  assert.equal(paths.filter(owner=>owner===path).length,1,'complete Release detail UI inventory: '+path);\n  const text=read(path),lf=typeof text==='string'&&text.replaceAll('\\r\\n','\\n');\n  assert(typeof lf==='string'&&!lf.includes('\\r')&&(text===lf||text===lf.replaceAll('\\n','\\r\\n'))\n   &&digest(lf)===sha256&&createHash('sha1').update(`blob ${Buffer.byteLength(lf)}\\0`).update(lf).digest('hex')===blob,\n   'fresh Release detail UI inventory owner: '+path);\n }\n return paths.filter(owner=>!Object.hasOwn(releaseDetailInventoryOwners,owner));\n}\ntest('combined epoch authenticates the complete current production tree',()=>{\n const live=['config/architecture.json',...readdirSync('src/lua').filter(p=>p.endsWith('.lua')).map(p=>'src/lua/'+p)].sort();\n const preDetail=beforeReleaseDetailInventory(live);\n const files=reviewedStsStyleInventory(preDetail);\n const recorded=Object.keys(proof.current).filter(path=>path!==retiredControllerPath&&proof.current[path]!==null).sort();\n const {current:read,entrance,readOwner}=integrationProductionReaders();"
  },
  {
   "at": 322,
   "before": "   assert.throws(()=>beforeCurrentProductionSource(path,latest,changed),/fresh .*source|(?:combined|map deck) linked owner identity/,path);\n  }\n }\n});",
   "after": "   assert.throws(()=>beforeCurrentProductionSource(path,latest,changed),/fresh .*source|(?:combined|map deck) linked owner identity/,path);\n  }\n }\n});\ntest('Release detail inventory rejects missing, duplicate, and tampered current additions',()=>{\n const names=Object.keys(releaseDetailInventoryOwners);\n const foreign='src/lua/unknown_owner.lua';\n const live=[...names,foreign];\n const read=path=>readFileSync(path,'utf8');\n assert.deepEqual(beforeReleaseDetailInventory(live),[foreign],'unregistered owners remain visible to the original full inventory');\n for(const path of names){\n  assert.throws(()=>beforeReleaseDetailInventory(live.filter(owner=>owner!==path)),/complete Release detail UI inventory/);\n  assert.throws(()=>beforeReleaseDetailInventory([...live,path]),/complete Release detail UI inventory/);\n  const source=read(path).replaceAll('\\r\\n','\\n');\n  assert.deepEqual(beforeReleaseDetailInventory(live,owner=>owner===path?source.replaceAll('\\n','\\r\\n'):read(owner)),[foreign]);\n  for(const drift of [source+'\\n',source.replace('\\n','\\r\\n'),null])assert.throws(()=>beforeReleaseDetailInventory(live,owner=>owner===path?drift:read(owner)),{message:'fresh Release detail UI inventory owner: '+path});\n }\n});"
  }
 ]
});
export function beforeCombinedDetailInventory(path,source){
 if(path!==combinedDetailInventory.path||typeof source!=='string')return source;
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n')||
  !exactSourceMatches(lf,{sha256:combinedDetailInventory.afterSha256,gitBlob:combinedDetailInventory.afterBlob}))return source;
 const prior=restoreExactFixtureHunks(combinedDetailInventory,path,lf);
 assert(exactSourceMatches(prior,{sha256:combinedDetailInventory.beforeSha256,gitBlob:combinedDetailInventory.beforeBlob}),
  'exact pre-detail combined inventory test');
 return source===lf?prior:prior.replaceAll('\n','\r\n');
}

const approvedEntranceMemoFixture=Object.freeze({
 "path": "tests/helpers/ui-entrance-approved-sources.mjs",
 "beforeSha256": "484c3a3e4f2aeb96fc84bbfc45a890576f6d615311a0c823bc63728bb7055d43",
 "beforeBlob": "b3ec751c07b240729b8454f05e19962060b6d3ce",
 "afterSha256": "2c466a0d8380eb38467923e60dba66f9f4a64b636bff70e2128a1288b55a5332",
 "afterBlob": "6014d6aa0850e055476da8ffad559d3a606eacda",
 "hunks": [
  {
   "at": 12,
   "before": "const bindings=new Map(owners.map(row=>[row.path,row]));",
   "after": "const bindings=new Map(owners.map(row=>[row.path,row]));\n// Reuse byte-for-byte inverse work only after the caller has freshly read\n// the owner. Keys are exact strings, scoped to the private reviewed binding;\n// raw readers and linked-owner validation never enter this bounded cache.\nconst restoredByPath=new Map(),restoreLimit=2*1024*1024;\nlet retainedRestoreChars=0;"
  },
  {
   "at": 22,
   "before": " if(!row)return source;",
   "after": " if(!row)return source;\n const cached=restoredByPath.get(path);\n if(cached&&cached.source===source)return cached.result;"
  },
  {
   "at": 25,
   "before": " const prior=restoreExactFixtureHunks(row,path,source);\n return prior!==source&&source.includes('\\r\\n')?prior.replaceAll('\\n','\\r\\n'):prior;",
   "after": " const prior=restoreExactFixtureHunks(row,path,source);\n const result=prior!==source&&source.includes('\\r\\n')?prior.replaceAll('\\n','\\r\\n'):prior;\n if(prior!==source){\n  const weight=source.length+result.length;\n  if(weight<=restoreLimit){\n   if(cached){retainedRestoreChars-=cached.weight;restoredByPath.delete(path);}\n   while(retainedRestoreChars+weight>restoreLimit){\n    const first=restoredByPath.keys().next().value;\n    retainedRestoreChars-=restoredByPath.get(first).weight;restoredByPath.delete(first);\n   }\n   retainedRestoreChars+=weight;\n   restoredByPath.set(path,{source,result,weight});\n  }\n }\n return result;"
  }
 ]
});
function beforeApprovedEntranceMemoFixture(path,raw){
 const proof=approvedEntranceMemoFixture;
 if(path!==proof.path)return raw;
 const source=raw.toString('utf8'),lf=source.replaceAll('\r\n','\n');
 if(!raw.equals(Buffer.from(source))||lf.includes('\r')||
  source!==lf&&source!==lf.replaceAll('\n','\r\n')||
  !exactSourceMatches(lf,{sha256:proof.afterSha256,gitBlob:proof.afterBlob}))return raw;
 const prior=restoreExactFixtureHunks(proof,path,lf);
 assert(exactSourceMatches(prior,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}),
  'exact pre-memoization approved entrance helper');
 return Buffer.from(source===lf?prior:prior.replaceAll('\n','\r\n'));
}

const storageBackflowContinuation=Object.freeze({
 "path": "tests/helpers/master-backflow-source.mjs",
 "beforeSha256": "300fb3041f0fdcba312af79edc0e43964ee8367a4296399cdba23577687e3ad7",
 "beforeBlob": "6fb1cb4821f8d64fc4fbaf87852ea19cf539f5de",
 "afterSha256": "92f6987749b750400f794bee5708d81e18becffa4cc87dedd9242ed2eaa470cc",
 "afterBlob": "805269589118f6f35acf89c70a71fa1d4fe6585e",
 "hunks": [
  {
   "at": 143,
   "before": "\nfunction matchesSuccessor(path, source, original) {\n  if (exactSourceMatches(source, original)) return true;",
   "after": "\n// The storage-only migration also admits the original published backflow sources.\nconst nativeUiStorageSuccessors = new Map([\n  ['.gitattributes', {sha256:'d72d52c8765bb4e3133fa12630f6af149cb59e2eb42afcea961cb60428919ec1',gitBlob:'b601e2fd0605397ab910307762fa36888abc3bbe'}],\n  ['config/ci-media-lfs.json', {sha256:'ab0b40141201fef8b4137a12d2c96b32bd85021b19e164d8f3572e6381d268c0',gitBlob:'20e4568900a25bff95391c7eecc9d73533711290'}],\n  ['docs/legal/assets.json', {sha256:'4645b6d8c46cd32e632ef778523f538a036f59c37033d5a77a20bac5055ef540',gitBlob:'1dc2175ee582821716fe950e37968c94751e2520'}],\n  ['scripts/ci-media-lfs.mjs', {sha256:'f583fc8acf578976ca9c0f6f5d6e07c8f47da48db1962d6cc3242a08baaffcaa',gitBlob:'5fe593972def88f6ecae535351fb226ec3496bac'}],\n  ['tests/ci-reviewed-lfs.test.mjs', {sha256:'16bf7f9ba203c480e2c5793799551a624231e1e53c0cbb7cd50c3f713e3524d9',gitBlob:'867bd3d34f5924e5eb2c66ca82e919dfbc0acbd2'}],\n]);\n\nfunction matchesSuccessor(path, source, original) {\n  const storageSuccessor = nativeUiStorageSuccessors.get(path);\n  if (storageSuccessor && exactSourceMatches(source, storageSuccessor)) return true;\n  if (exactSourceMatches(source, original)) return true;"
  }
 ]
});

const storageLedgerContinuation=Object.freeze({
 "path": "docs/legal/assets.json",
 "beforeSha256": "20a4b5307cd582a2fd592d04e78057de39189e643d9bcdb0c70eff247ffbe686",
 "beforeBlob": "e7f2cc3ffd76953ec8de677723996be28e32bf15",
 "afterSha256": "4645b6d8c46cd32e632ef778523f538a036f59c37033d5a77a20bac5055ef540",
 "afterBlob": "1dc2175ee582821716fe950e37968c94751e2520",
 "hunks": [
  {
   "at": 11135,
   "before": "      \"sourceCommit\": \"d96c9f0d7958148ec1bb027f14a3214da81d06b4\"\n    }",
   "after": "      \"sourceCommit\": \"d96c9f0d7958148ec1bb027f14a3214da81d06b4\"\n    },\n    \"docs/evidence/native-ui-ab-20261111/sdk-A.json.gz\": {\n      \"category\": \"project-ci-history-evidence\",\n      \"sha256\": \"9bf541289af8c8143a3c607725d60bb36ef330a1793731687725e4015588189c\",\n      \"bytes\": 921267,\n      \"lfs\": true,\n      \"storage\": \"ci-media-lfs-v1\",\n      \"sourceCommit\": \"3a061a76b5eb917ac0f4213c01a9cbafd28d1824\"\n    },\n    \"docs/evidence/native-ui-ab-20261111/sdk-diff.json.gz\": {\n      \"category\": \"project-ci-history-evidence\",\n      \"sha256\": \"609e6a500e7099fb12b8cd5ccc8a07fa868907113fb09a6a932cf8aedb3c103c\",\n      \"bytes\": 921257,\n      \"lfs\": true,\n      \"storage\": \"ci-media-lfs-v1\",\n      \"sourceCommit\": \"3a061a76b5eb917ac0f4213c01a9cbafd28d1824\"\n    },\n    \"docs/evidence/native-ui-ab-20261111/sdk-tween.json.gz\": {\n      \"category\": \"project-ci-history-evidence\",\n      \"sha256\": \"bcc45e726426f3ab5f857d28be6aebcd90843c4bebabe02cec26395afc0f76c3\",\n      \"bytes\": 1131891,\n      \"lfs\": true,\n      \"storage\": \"ci-media-lfs-v1\",\n      \"sourceCommit\": \"3a061a76b5eb917ac0f4213c01a9cbafd28d1824\"\n    }"
  }
 ]
});
// Both detached copier modes authenticate the HpLoss adapter before restoring older readers.
const relicHpLossAdapterContinuation=Object.freeze({
 "path": "tests/helpers/current-replay-fix-sources.mjs",
 "beforeSha256": "e35b8b54ce1408fad62971b21b0283641f7908289cfca01eb8e86a7e257704e8",
 "beforeBlob": "5eb87c6b9188583d7c556a5c044c3f12f4f81f9d",
 "afterSha256": "d1712fbe4be38b6597ff07f700173a50cdf8581a588ffd07f2ad3235946544db",
 "afterBlob": "73ddc4b2509025fd6d439afc328cae0ea450500f",
 "hunks": [
  {
   "at": 2877,
   "before": "export function beforeCurrentReplayFixes(path, source){",
   "after": "const relicHpLossReplayFixture=Object.freeze({\n \"path\": \"tests/relic-query-source-inverse.test.mjs\",\n \"beforeSha256\": \"430f1438280e0cf993815e7e690b0cba3d8349494e04355ad7771704c96aa859\",\n \"beforeBlob\": \"f98816aa85b6e5e6de58af602c8b54d3f7a1d019\",\n \"afterSha256\": \"38dbe9ba5852d318b426b4db800c2071f23517f8d623dcdca710e8759489eb64\",\n \"afterBlob\": \"cbc015ac65e95ed5eae93aaf16179b19f741d059\",\n \"hunks\": [\n  {\n   \"at\": 1,\n   \"before\": \"import assert from 'node:assert/strict';\",\n   \"after\": \"import assert from 'node:assert/strict';\\nimport {execFileSync} from 'node:child_process';\"\n  },\n  {\n   \"at\": 165,\n   \"before\": \"\",\n   \"after\": \"\\nfunction checkoutBlob(path,expectedHead=process.env.GITHUB_SHA){\\n const head=execFileSync('git',['--no-replace-objects','rev-parse','--verify','HEAD^{commit}'],{encoding:'utf8'}).trim();\\n if(expectedHead!==undefined)assert.equal(head,expectedHead,'reviewed checkout HEAD mismatch');\\n return execFileSync('git',['--no-replace-objects','cat-file','blob',head+':'+path]);\\n}\\n\\nfunction assertCheckoutBytes(path,expected){\\n const bytes=readFileSync(path);\\n const crlf=Buffer.from(expected.toString('utf8').replaceAll('\\\\n','\\\\r\\\\n'));\\n assert(bytes.equals(expected)||bytes.equals(crlf),'reviewed checkout bytes changed: '+path);\\n return bytes;\\n}\\n\"\n  },\n  {\n   \"at\": 179,\n   \"before\": \"test('the isolated current relic facade reads all owners per entry and rejects real filesystem drift',async()=>{\",\n   \"after\": \"test('the isolated current relic facade reads all owners per entry and rejects real filesystem drift',async()=>{\\n const hpLoss='src/lua/abyss_hp_loss.lua';\\n const committed=checkoutBlob(hpLoss);\\n assert.throws(()=>checkoutBlob(hpLoss,'0'.repeat(40)),/reviewed checkout HEAD mismatch/);\\n assertCheckoutBytes(hpLoss,committed);\"\n  },\n  {\n   \"at\": 186,\n   \"before\": \"  const raw=copyCurrentSourceFixture(directory);\",\n   \"after\": \"  const raw=copyCurrentSourceFixture(directory);\\n  const hpLossCopy=join(directory,hpLoss);\\n  const copied=assertCheckoutBytes(hpLossCopy,committed);\\n  writeFileSync(hpLossCopy,Buffer.concat([copied,Buffer.from('\\\\n-- unexpected owner bytes\\\\n')]));\\n  assert.throws(()=>assertCheckoutBytes(hpLossCopy,committed),/reviewed checkout bytes changed/);\\n  rmSync(hpLossCopy);\\n  assert.throws(()=>assertCheckoutBytes(hpLossCopy,committed),{code:'ENOENT'});\\n  // The checkout check above uses the current Git object. This detached\\n  // historical inverse still receives the independently sealed N35 input.\\n  const historicalHpLoss=read(hpLoss);\\n  assert.equal(hash(historicalHpLoss),epoch.relicQuerySourceProof.files[hpLoss].afterSha256);\\n  writeFileSync(hpLossCopy,historicalHpLoss);\"\n  },\n  {\n   \"at\": 201,\n   \"before\": \"  const currentOwners=detachedEpoch.proof.owners;\",\n   \"after\": \"  const currentOwners=[...new Set([...detachedEpoch.proof.owners,hpLoss])];\"\n  }\n ]\n});\n\n// Authenticate the live HpLoss test successor before entering its unchanged N35 replay.\nfunction beforeRelicHpLossReplayFixture(path,source){\n const proof=relicHpLossReplayFixture;\n if(path!==proof.path||typeof source!=='string')return source;\n const lf=source.replaceAll('\\r\\n','\\n');\n if(lf.includes('\\r')||(source!==lf&&source!==lf.replaceAll('\\n','\\r\\n'))||\n    !exactSourceMatches(lf,{sha256:proof.afterSha256,gitBlob:proof.afterBlob}))return source;\n const prior=restoreExactFixtureHunks(proof,path,lf);\n if(!exactSourceMatches(prior,{sha256:proof.beforeSha256,gitBlob:proof.beforeBlob}))\n  throw Error('invalid HpLoss replay test predecessor: '+path);\n return source===lf?prior:prior.replaceAll('\\n','\\r\\n');\n}\n\nexport function beforeCurrentReplayFixes(path, source){\n source=beforeRelicHpLossReplayFixture(path,source);"
  }
 ]
});
const masterCopierSelectionContinuation=Object.freeze({
 "path": "tests/helpers/ui-selection-current-source.mjs",
 "beforeSha256": "59ba272a748d6a10ec805f09384aa03644d12f296ddd1e6f641c87f492057557",
 "beforeBlob": "0d415fe3c23410bdd443e441d093e2e425da491f",
 "afterSha256": "b1c78e43174e9e7f7cc61a0fe12e0892e2176f59f972c569f030fa83fdbeb31d",
 "afterBlob": "38ed234d4681ba788fd6433f36df7a01aa89c8d1",
 "hunks": [
  {
   "at": 816,
   "before": "});",
   "after": "});\nconst currentMasterCopier=Object.freeze({\n current:{\"sha256\":\"9e4d41cb48ef7dc3e3de5a818f5b405dc30a26c4b4bef48bc4b73a12b03a62c2\",\"gitBlob\":\"a0641fdf9ff7313e5fe209bf5ffb75dfdc9f7a2b\"},\n previous:nativeUiStorageCopier.current,\n hunks:[\n {\n  \"at\": 1056,\n  \"before\": \"  const bound=liveSource?beforeExactReplayReader(path,beforeNativeUiStorageBackflow(path,bytes),candleReplayReaders):bytes;\",\n  \"after\": \"  // Current runtime needs the reviewed Blue Candle owner reader.\\n  const currentMaster=exactRelease&&path==='tests/helpers/master-backflow-source.mjs';\\n  const bound=liveSource&&!currentMaster?beforeExactReplayReader(path,beforeNativeUiStorageBackflow(path,bytes),candleReplayReaders):bytes;\"\n }\n]\n});"
  },
  {
   "at": 832,
   "before": " if(path===copierPath)return nativeUiStorageCopier;",
   "after": " if(path===copierPath)return currentMasterCopier;"
  },
  {
   "at": 850,
   "before": " return beforeReceipt(path,beforeReceipt(path,source,nativeUiStorageCopier),candleCopierReceipt);",
   "after": " const prior=beforeReceipt(path,source,currentMasterCopier);\n return beforeReceipt(path,beforeReceipt(path,prior,nativeUiStorageCopier),candleCopierReceipt);"
  }
 ]
});
export function beforeNativeUiStorageBackflow(path,raw){
 const row=path===storageBackflowContinuation.path?storageBackflowContinuation:
  path===storageLedgerContinuation.path?storageLedgerContinuation:
  path===relicHpLossAdapterContinuation.path?relicHpLossAdapterContinuation:
  path===masterCopierSelectionContinuation.path?masterCopierSelectionContinuation:undefined;
 if(!row)return raw;
 const text=typeof raw==='string';
 if(!text&&!Buffer.isBuffer(raw))return raw;
 const input=text?Buffer.from(raw):raw;
 const prior=beforePreviewClosureContinuation(path,input,row);
 return prior===input?raw:text?prior.toString('utf8'):prior;
}

// #1219 extends the exact reader consumed by the stable battle backflow.
const deckOwnerSamplingContinuation=Object.freeze({
 "path": "tests/helpers/release-map-deck-source.mjs",
 "beforeSha256": "a1f5fc33b69fd6820c21600bb0ddaca16474c8326573a96f0679d6ee33229e8a",
 "beforeBlob": "d2f9bad56ec1a78e429958d207f365e545e91ba6",
 "afterSha256": "f5d4c02e052136d2ba4dfb0f6692b759271bc80d133ce2486bbfa0e3ced1053b",
 "afterBlob": "0f5b3a555b693fe7d93efd14c7b20e145393a67e",
 "hunks": [
  {
   "at": 13,
   "before": "import {beforeStsDetailSource} from './release-sts-detail-source.mjs';\n",
   "after": "import {beforeStsDetailSource} from './release-sts-detail-source.mjs';\nimport {beforeHotfixDetailReentrySource} from './hotfix-detail-reentry-source.mjs';\nimport {beforeHotfixChoiceOwnership} from './hotfix-choice-ownership-source.mjs';\n"
  },
  {
   "at": 158,
   "before": "    let live;\n    try{live=read(name,'utf8');}catch{assert.fail('map deck linked owner missing: '+name);}\n    assert(uniformCurrent(live,after)||",
   "after": "    let live;\n    try{live=read(name,'utf8');}catch(error){\n      if(error?.message==='map deck linked owner identity: '+name)throw error;\n      assert.fail('map deck linked owner missing: '+name);\n    }\n    assert(uniformCurrent(live,after)||"
  },
  {
   "at": 198,
   "before": " const viewPath='src/lua/abyss_game_ui_view.lua';\n const beforeOwner=(owner,raw)=>owner===deckPath?beforeReleaseDeckPointer(owner,beforeStsDetailSource(owner,raw)):\n  owner===mapPath?beforeReleaseClosureFixture(owner,raw):beforeStableBattleBackflow(owner,raw);\n // Remember exact linked deck samples before either inverse. The reviewed\n // successor and its immediate predecessor must never be interchangeable reads.\n let deckObserved;\n let viewObserved;",
   "after": " const viewPath='src/lua/abyss_game_ui_view.lua';\n const skinPath='src/lua/abyss_card_skin.lua';\n if(path===skinPath&&typeof source==='string'&&source.includes('\\r\\r\\n'))return source;\n const beforeOwner=(owner,raw)=>owner===deckPath?beforeReleaseDeckPointer(owner,beforeStsDetailSource(owner,raw)):\n  owner===mapPath?beforeReleaseClosureFixture(owner,raw):\n  owner===skinPath&&typeof raw==='string'&&!raw.includes('\\r\\r\\n')?\n   beforeHotfixDetailReentrySource(owner,beforeHotfixChoiceOwnership(owner,raw)):\n  beforeStableBattleBackflow(owner,raw);\n // Remember exact linked deck and card-skin samples before either inverse. The reviewed\n // successor and its immediate predecessor must never be interchangeable reads.\n const deckOwnerSamples=new Map();\n let viewObserved;"
  },
  {
   "at": 219,
   "before": "  }\n  if(owner!==deckPath)return raw;\n  const lf=typeof raw==='string'?normalize(raw):raw;",
   "after": "  }\n  if(owner!==deckPath&&owner!==skinPath)return raw;\n  const lf=typeof raw==='string'?normalize(raw):raw;"
  },
  {
   "at": 223,
   "before": "   (raw===lf||raw===lf.replaceAll('\\n','\\r\\n'))?lf:raw;\n  if(deckObserved!==undefined)assert.equal(observation,deckObserved,'map deck linked owner identity: '+owner);\n  else deckObserved=observation;\n  // The unchanged card skin, view and map also occur in earlier complete",
   "after": "   (raw===lf||raw===lf.replaceAll('\\n','\\r\\n'))?lf:raw;\n  if(deckOwnerSamples.has(owner))assert(observation===deckOwnerSamples.get(owner),'map deck linked owner identity: '+owner);\n  else deckOwnerSamples.set(owner,observation);\n  if(owner===skinPath)return raw;\n  // The unchanged card skin, view and map also occur in earlier complete"
  },
  {
   "at": 246,
   "before": "   &&beforeOwner(path,live)!==live,'map deck linked owner identity: '+path);\n }",
   "after": "   &&beforeOwner(path,live)!==live,'map deck linked owner identity: '+path);\n }\n if(path===skinPath&&source!==liveSource){\n  const live=sampleOwner(path,'utf8');\n  assert(typeof live==='string'&&normalize(live)===normalize(liveSource)\n   &&(live===normalize(live)||live===normalize(live).replaceAll('\\n','\\r\\n')),'map deck linked owner identity: '+path);\n }"
  }
 ]
});

export function beforeDetachedReleaseBackflow(path,raw){
 for(const row of dispatchReaderContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 for(const row of maskReaderContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,relicMatchRuntimeContinuation);
 raw=beforePreviewClosureContinuation(path,raw,masterCopierSelectionContinuation);
 raw=beforePreviewClosureContinuation(path,raw,sessionMenuMapClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,nodeLifecycleEntranceContinuation);
 raw=beforeNativeUiStorageBackflow(path,raw);
 raw=beforePreviewClosureContinuation(path,raw,storageSelectionContinuation);
 raw=beforePreviewClosureContinuation(path,raw,candidatePackagePreflightContinuation);
 raw=beforePreviewClosureContinuation(path,raw,storagePreflightContinuation);
 raw=beforePreviewClosureContinuation(path,raw,prTargetPreflightContinuation);
 for(const row of deckOpeningContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,byrdScaleReceiptReplay);
 for(const row of gameUiRetirementContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,legacySourceReaderFixtureContinuation);
 raw=beforeHotfixChoiceOwnership(path,raw);
 raw=beforePreviewClosureContinuation(path,raw,shopChoiceOwnershipReplay);
 for(const row of choiceOwnershipReplayContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,rewardPublicationReplay);
 raw=beforePreviewClosureContinuation(path,raw,rewardHostPublicationReplay);
 raw=beforePreviewClosureContinuation(path,raw,candleSelectionContinuation);
 raw=beforePreviewClosureContinuation(path,raw,coveredHandHelperReplay);
 raw=beforePreviewClosureContinuation(path,raw,intentVisibilityIntegrationReplay);
 raw=beforePreviewClosureContinuation(path,raw,deckActorFailureReplay);
 for(const row of intentVisibilityReplay)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,deckActivationReplayContinuation);
 raw=beforePreviewClosureContinuation(path,raw,deckModelContinuation);
 for(const row of abandonedMatchReplayContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforeHotfixDeckVisibility(path,raw);
 for(const row of deckVisibilityReplayContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,choiceClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,choiceSelectionContinuation);
 raw=beforePreviewClosureContinuation(path,raw,choiceEntranceContinuation);
 raw=beforePreviewClosureContinuation(path,raw,choiceRetirementContinuation);
 for(const row of cardChoiceReplayContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,relicBackdropReplayContinuation);
 raw=beforePreviewClosureContinuation(path,raw,nodePointerReplayContinuation);
 raw=beforePreviewClosureContinuation(path,raw,mobileShopNodeContinuation);
 raw=beforePreviewClosureContinuation(path,raw,rewardClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,rewardSelectionContinuation);
 raw=beforePreviewClosureContinuation(path,raw,rewardClearanceContinuation);
 raw=beforePreviewClosureContinuation(path,raw,rewardEntranceContinuation);
 for(const row of detailReentryReplayContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 for(const row of rebuildFixtureReplay)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforeHotfixNodeDestroy(path,raw);
 for(const row of nodeDestroyReplayContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 for(const row of hudDeckReplayContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,feedbackClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,feedbackSelectionContinuation);
 raw=beforePreviewClosureContinuation(path,raw,feedbackClearanceContinuation);
 raw=beforePreviewClosureContinuation(path,raw,feedbackEntranceContinuation);
 raw=beforePreviewClosureContinuation(path,raw,feedbackRetirementContinuation);
 raw=beforeHotfixRetirementSource(path,raw);
 for(const row of retirementReplayContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,currentLayoutRuntimeContinuation);
 raw=beforePreviewClosureContinuation(path,raw,mapRoomRuntimeContinuation);
 for(const row of cardReadingReplayContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,matchTimerClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,matchTimerSelectionContinuation);
 raw=beforePreviewClosureContinuation(path,raw,neowShopClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,shopHoverReviewContinuation);
 raw=beforePreviewClosureContinuation(path,raw,neowProductionReadContinuation);
 raw=beforePreviewClosureContinuation(path,raw,neowSelectionReceiptContinuation);
 for(const row of portraitFeedbackFreshnessContinuations)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,handFocusClearanceReplay);
 raw=beforePreviewClosureContinuation(path,raw,handFocusSelectionReplayContinuation);
 raw=beforePreviewClosureContinuation(path,raw,bgmResumeReplayContinuation);
 raw=beforePreviewClosureContinuation(path,raw,portraitFeedbackClearanceReplay);
 raw=beforePreviewClosureContinuation(path,raw,pileBookmarkClearanceReplay);
 raw=beforePreviewClosureContinuation(path,raw,deckOwnerSamplingContinuation);
 raw=beforeStableBattleBackflow(path,raw);
 for(const row of mapOwnerReplayContinuation)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,hostedRewardLaneReplayContinuation);
 raw=beforePreviewClosureContinuation(path,raw,shockwaveTipClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,coldMediaCheckoutClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,formationMapClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,releaseLuaInventoryClosureContinuation);
 for(const row of releaseDetailInventoryContinuation)raw=beforePreviewClosureContinuation(path,raw,row);
 raw=beforePreviewClosureContinuation(path,raw,actorPresenceConfigLayout);
 raw=beforePreviewClosureContinuation(path,raw,potionCallbackConfigLayout);
 if(path===eventPreviewConfigLayoutHelper.path){
  const source=raw.toString('utf8'),lf=source.replaceAll('\r\n','\n');
  const {current,previous,hunks}=eventPreviewConfigLayoutHelper;
  if(exactSourceMatches(lf,current)){
   assert(raw.equals(Buffer.from(source))&&!lf.includes('\r')&&
    (source===lf||source===lf.replaceAll('\n','\r\n')),'uniform detached event preview config layout helper');
   const prior=restoreExactFixtureHunks({path,beforeSha256:previous.sha256,afterSha256:current.sha256,hunks},path,lf);
   assert(exactSourceMatches(prior,previous),'exact detached pre-event-preview config layout helper');
   raw=Buffer.from(prior);
  }
 }
 if(path==='tests/helpers/develop-release-backflow-source.mjs')raw=beforeReleaseCandidateCiSource(path,raw);
 raw=beforePreviewClosureContinuation(path,raw,formationClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,defectClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,watcherClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,previewThemeClosureContinuation);
 raw=beforePreviewClosureContinuation(path,raw,previewLegacyClosureContinuation);
 raw=beforeSessionMenuClosureContinuation(path,beforeLinux4FixtureRepair(path,beforeApprovedEntranceMemoFixture(path,raw)));
 if(path===combinedDetailInventory.path){
  const source=raw.toString('utf8');
  if(!raw.equals(Buffer.from(source)))return raw;
  return Buffer.from(beforeCombinedDetailInventory(path,source));
 }
 raw=beforeColorlessFacade(path,beforeMapDeckDetailReplay(path,raw));
 raw=beforePowerShopFacade(path,beforeRecordingReplay(path,raw));
 raw=beforePreviewClosureContinuation(path,raw,closeoutOwnerSamplingContinuation);
 raw=beforePreviewClosureContinuation(path,beforeStsDetailRuntime(path,beforeReleaseEnemyClearance(path,raw)),stsDetailCloseout);
 if(path==='tests/helpers/chapter-battle-scene-source.mjs')return beforeBossMapScroll(path,raw);
 if(!Object.hasOwn(owners,path))return raw;
 let source=raw.toString('utf8'),lf=source.replaceAll('\r\n','\n');
 if(path==='tests/helpers/release-map-deck-source.mjs'&&exactSourceMatches(lf,collectorMapDeckHelper.current)){
  assert(raw.equals(Buffer.from(source))&&(source===lf||source===lf.replaceAll('\n','\r\n')),
   'uniform detached Collector map owner');
  const {current,previous,hunks}=collectorMapDeckHelper;
  const prior=restoreExactFixtureHunks({path,beforeSha256:previous.sha256,afterSha256:current.sha256,hunks},path,lf);
  assert(exactSourceMatches(prior,previous),'exact pre-Collector detached map deck helper');
  raw=Buffer.from(prior);source=lf=prior;
 }
 if(path==='tests/helpers/release-map-deck-source.mjs'&&exactSourceMatches(lf,bossMapDeckHelper.current)){
  assert(raw.equals(Buffer.from(source))&&(source===lf||source===lf.replaceAll('\n','\r\n')),
   'uniform detached Boss map owner');
  const {current,previous,hunks}=bossMapDeckHelper;
  const prior=restoreExactFixtureHunks({path,beforeSha256:previous.sha256,afterSha256:current.sha256,hunks},path,lf);
  assert(exactSourceMatches(prior,previous),'exact pre-ink detached map deck helper');
  raw=Buffer.from(prior);source=lf=prior;
 }
 const {current,previous,hunks}=owners[path];
 if(!exactSourceMatches(lf,current))return raw;
 assert(raw.equals(Buffer.from(source))&&(source===lf||source===lf.replaceAll('\n','\r\n')),
  'uniform detached Release backflow owner: '+path);
 const prior=restoreExactFixtureHunks({path,beforeSha256:previous.sha256,afterSha256:current.sha256,hunks},path,lf);
 assert(exactSourceMatches(prior,previous),'exact detached Release backflow predecessor: '+path);
 return Buffer.from(prior);
}

const sharedRuntimePath='tests/helpers/combined-epoch/source-epoch-runtime.mjs';
const sharedRuntimeReplay=Object.freeze({
  "current": {
   "sha256": "96e78e422e9135f5d947f21999b7e5476d4ef3fca16e50b91c75330a011552cf",
   "gitBlob": "f04ceba33d70db52f2c845fd66fe8a46dcf0d4ff"
  },
  "previous": {
   "sha256": "e4d3f37edd23a2040290b1091540d17776fe6f7f7a129f4c31e48e71a8f9a0c0",
   "gitBlob": "24d1f5ce20b53e3b657abf0e1a2eb568abb108a1"
  },
  "hunks": [
   {
    "at": 0,
    "before": "import { entrancePredecessor } from '../ui-entrance-source.mjs';",
    "after": "import {beforeReleaseClosureFixture} from '../release-closure-fixture-source.mjs';\nimport { entrancePredecessor } from '../ui-entrance-source.mjs';"
   },
   {
    "at": 55,
    "before": "const validPath=p=>p==='config/architecture.json'||/^src\\/lua\\/[A-Za-z0-9_-]+\\.lua$/.test(p);",
    "after": "// Use the shared exact Release inverse only for the linked runtime owners\n// whose v2.2 presentation successors postdate the frozen combined epoch.\nconst releaseRuntimeOwner=path=>path==='src/lua/abyss_battle_reward_layout.lua'||path==='src/lua/abyss_map_ui.lua';\nconst validPath=p=>p==='config/architecture.json'||/^src\\/lua\\/[A-Za-z0-9_-]+\\.lua$/.test(p);"
   },
   {
    "at": 143,
    "before": "  const projected=entrancePredecessor(path,source,rawReader(readSource),{allowConfigLayout});",
    "after": "  const readRawInput=rawReader(readSource);\n  // Track the actual raw owner before applying any inverse. An exact live\n  // successor must not be swapped for its equally projectable predecessor\n  // while a single combined read is in progress.\n  const releaseObservations=new Map();\n  const readReleaseOwner=owner=>{\n   const raw=readRawInput(owner);\n   if(!releaseRuntimeOwner(owner))return raw;\n   const uniform=typeof raw==='string'&&\n    (raw===normalize(raw)||raw===normalize(raw).replaceAll('\\n','\\r\\n'));\n   const observed=uniform?normalize(raw):raw;\n   if(releaseObservations.has(owner))\n    assert(observed===releaseObservations.get(owner),'combined linked owner identity: '+owner+' changed during Release replay');\n   else releaseObservations.set(owner,observed);\n   return beforeReleaseClosureFixture(owner,raw);\n  };\n  const projected=entrancePredecessor(path,source,readReleaseOwner,{allowConfigLayout});"
   }
  ]
 });

// Detached helper copies and the integrated live cohort consume the same
// exact runtime predecessors, without importing one another's proof graph.
export function beforeSharedReleaseRuntimeReplay(path,raw){
 if(path!==sharedRuntimePath)return raw;
 const buffer=Buffer.isBuffer(raw),source=buffer?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffer&&!Buffer.from(source).equals(raw))return raw;
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||(source!==lf&&source!==lf.replaceAll('\n','\r\n')))return raw;
 const current=beforeDetachedReleaseBackflow(path,Buffer.from(lf)).toString('utf8');
 const {current:binding,previous,hunks}=sharedRuntimeReplay;
 if(!exactSourceMatches(current,binding))return raw;
 const prior=restoreExactFixtureHunks({path,beforeSha256:previous.sha256,afterSha256:binding.sha256,hunks},path,current);
 assert(exactSourceMatches(prior,previous),'exact shared runtime helper predecessor');
 const restored=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffer?Buffer.from(restored):restored;
}

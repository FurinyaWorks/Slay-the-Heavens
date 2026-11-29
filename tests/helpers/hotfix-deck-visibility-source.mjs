import assert from 'node:assert/strict';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const receipts=Object.freeze({
 "src/lua/abyss_battle_actions.lua": {
  "path": "src/lua/abyss_battle_actions.lua",
  "beforeSha256": "2c24b1764835ccf870c005980dbb508380e2b0518d290ce8f16616e95cc6d645",
  "beforeBlob": "adf59c50ddb38ca7c36401ec7ce9a1983dc3b091",
  "afterSha256": "7a83b3e4574fd9599e6928f67c45ef7a3b8c8414882ea178a3c8b688fefea6f8",
  "afterBlob": "3ea4aaff326c3c57a4b882cfc47632f53032881b",
  "hunks": [
   {
    "at": 108,
    "before": "        if not nested and owner.rewardRender==expected and hiddenProjectionUnowned(owner,host) then revision=expected end\n    end",
    "after": "        if not nested and owner.rewardRender==expected and hiddenProjectionUnowned(owner,host) then revision=expected end\n    end\n    local failedRetirement\n    function owner:retireSupersededActors(run)\n        local surfaces=host.monsterSurfaces\n        if surfaces.battle then\n            if self.viewRun==run and surfaces.battle==(run and run.combat) then return end\n        elseif surfaces.generation~=failedRetirement then return end\n        -- A rejected native destroy may retain handles after detaching the\n        -- projection. Only retry the failed clear of that same generation.\n        failedRetirement=nil\n        local ok,reason=pcall(surfaces.clear,surfaces)\n        if not ok then failedRetirement=surfaces.generation;error(reason,0) end\n        return true\n    end"
   }
  ]
 },
 "src/lua/abyss_game_ui_view.lua": {
  "path": "src/lua/abyss_game_ui_view.lua",
  "beforeSha256": "e1e116f9f72205d423911dfdf5e3c7229f644ced1dfff2d7ab92ed3be4145514",
  "beforeBlob": "2b50fd56b3f63f4d03a56644013f132360fba3ed",
  "afterSha256": "226d365a135b911a29966486b3e8ee460bf31e8b1437146a24ab7c83473c6cf5",
  "afterBlob": "9b0c9e3688acef84747b00a9fe4479b85d076f19",
  "hunks": [
   {
    "at": 310,
    "before": "\nlocal function recoverBattleVisibility(recover,callback,...)",
    "after": "\nlocal function retireSupersededProjection(self,run)\n    local view,deck=self.battleUI,self.deckUI\n    local battle,revision=run and run.combat,view.rewardRender\n    local mode,session,visible=self.mode,deck.openSession,deck.visible\n    if not view:retireSupersededActors(run) then return true end\n    -- Native destruction can reenter the Host or tear down every panel.\n    return not self.disabled and self.run==run and view.run==run and (not run or run.combat==battle)\n        and view.rewardRender==revision and self.mode==mode and deck.openSession==session and deck.visible==visible\nend\n\nlocal function siblingFailureRecovery(self,deckOpen,recover)\n    if deckOpen and self.mode=='battle' then\n        -- The native setter can replace the Run or encounter before throwing.\n        return function()self.battleUI:retireSupersededActors(self.run)end\n    end\n    return recover\nend\n\nlocal function recoverBattleVisibility(recover,callback,...)"
   },
   {
    "at": 390,
    "before": "            visibilityPass=visibilityPass+1\n            local pass=visibilityPass\n            if syncNative then syncNative(run) end\n            menu:SetVisible(inMenu and not self.characterOpen and not self.easterEggOpen)\n            local active=self.mode=='battle' and not deckOpen and not potionOpen and not blocked",
    "after": "            visibilityPass=visibilityPass+1\n            local pass,battle=visibilityPass,run and run.combat\n            if syncNative then syncNative(run) end\n            menu:SetVisible(inMenu and not self.characterOpen and not self.easterEggOpen)\n            if visibilityPass~=pass or self.disabled or self.run~=run or (run and run.combat)~=battle then\n                return nil,nil,false\n            end\n            if not retireSupersededProjection(self,run) or visibilityPass~=pass then return nil,nil,false end\n            local active=self.mode=='battle' and not deckOpen and not potionOpen and not blocked"
   },
   {
    "at": 402,
    "before": "            local coveredPaint=refreshBattleVisibility(run,deckOpen,potionOpen,active,pass,recover)\n            recoverBattleVisibility(recover,refreshSiblingVisibility,run,deckOpen,potionOpen,blocked)\n            return coveredPaint,recover",
    "after": "            local coveredPaint=refreshBattleVisibility(run,deckOpen,potionOpen,active,pass,recover)\n            local onFailure=siblingFailureRecovery(self,deckOpen,recover)\n            recoverBattleVisibility(onFailure,refreshSiblingVisibility,run,deckOpen,potionOpen,blocked)\n            return coveredPaint,recover"
   },
   {
    "at": 824,
    "before": "            refreshUtilities(run,inMenu,deckOpen,potionOpen,blocked,returnAvailable)\n            local coveredPaint,recoverBattle=refreshPageVisibility(run,inMenu,deckOpen,potionOpen,blocked)\n            renderCurrentPage(run,deckOpen,potionOpen,blocked,covering,coveredPaint,recoverBattle)",
    "after": "            refreshUtilities(run,inMenu,deckOpen,potionOpen,blocked,returnAvailable)\n            local coveredPaint,recoverBattle,current=refreshPageVisibility(run,inMenu,deckOpen,potionOpen,blocked)\n            if current==false then return end\n            renderCurrentPage(run,deckOpen,potionOpen,blocked,covering,coveredPaint,recoverBattle)"
   }
  ]
 },
 "tests/runtime-ui-hotpaths.test.mjs": {
  "path": "tests/runtime-ui-hotpaths.test.mjs",
  "beforeSha256": "8a10dd3b1c9bc8dc309051b9eacfec90e8007dc295f6bd4833524dfdb7347308",
  "beforeBlob": "52bef37063e25bb1105665a523e8fbe09e557de7",
  "afterSha256": "e1e301e836e93eff89deceb3444eab6c735c803dd0f283a1d618a55280bef757",
  "afterBlob": "b510fa7344862044ae5b08bf86964c65be887998",
  "hunks": [
   {
    "at": 10,
    "before": " assert.equal(result.status,0,result.stdout+result.stderr);\n});",
    "after": " assert.equal(result.status,0,result.stdout+result.stderr);\n});\ntest('deck visibility failures retire superseded native actors and preserve current projections',()=>{\n const result=runLua('tests/lua/support/hotfix_deck_visibility_retirement.lua');\n assert.equal(result.status,0,result.stdout+result.stderr);\n assert.match(result.stdout,/DECK_VISIBILITY_RETIREMENT_PASS/);\n});"
   }
  ]
 }
});
const receipt=path=>Object.hasOwn(receipts,path)?receipts[path]:undefined;

// #1111 activation ownership extends the exact #1158 visibility reader.
const activationReceipts=Object.freeze({
 "src/lua/abyss_battle_actions.lua": {
  "path": "src/lua/abyss_battle_actions.lua",
  "beforeSha256": "7a83b3e4574fd9599e6928f67c45ef7a3b8c8414882ea178a3c8b688fefea6f8",
  "beforeBlob": "3ea4aaff326c3c57a4b882cfc47632f53032881b",
  "afterSha256": "88bdbad7a0a3160d9e3d8a36ba6dde4fffc749d56e12f672942ae8a2e434f923",
  "afterBlob": "b93850f4f80635b6226cb0017fab1d200672cf32",
  "hunks": [
   {
    "at": 130,
    "before": "        host.root:SetVisible(active)\n        if deferRender then return end\n        if active or self.run or not self.reuseRetiredProjection then",
    "after": "        host.root:SetVisible(active)\n        if deferRender or host.monsterSurfaces.engineDestroyed then return end\n        if active or self.run or not self.reuseRetiredProjection then"
   }
  ]
 },
 "src/lua/abyss_game_ui_view.lua": {
  "path": "src/lua/abyss_game_ui_view.lua",
  "beforeSha256": "226d365a135b911a29966486b3e8ee460bf31e8b1437146a24ab7c83473c6cf5",
  "beforeBlob": "9b0c9e3688acef84747b00a9fe4479b85d076f19",
  "afterSha256": "d00340c182019d4cfceb9927c0cde357ff9c6db751a0a0a1eb95e9c1d80c6140",
  "afterBlob": "3d49108b1c24b5c996b498b4f2dd7faf24e2938b",
  "hunks": [
   {
    "at": 310,
    "before": "\nlocal function retireSupersededProjection(self,run)",
    "after": "\nlocal function visibilityRunCurrent(self,run,battle)\n    return not self.disabled and self.run==run and (not run or run.combat==battle)\nend\n\nlocal function retireSupersededProjection(self,run)"
   },
   {
    "at": 320,
    "before": "    -- Native destruction can reenter the Host or tear down every panel.\n    return not self.disabled and self.run==run and view.run==run and (not run or run.combat==battle)\n        and view.rewardRender==revision and self.mode==mode and deck.openSession==session and deck.visible==visible",
    "after": "    -- Native destruction can reenter the Host or tear down every panel.\n    return visibilityRunCurrent(self,run,battle) and view.run==run\n        and view.rewardRender==revision and self.mode==mode and deck.openSession==session and deck.visible==visible"
   },
   {
    "at": 397,
    "before": "            menu:SetVisible(inMenu and not self.characterOpen and not self.easterEggOpen)\n            if visibilityPass~=pass or self.disabled or self.run~=run or (run and run.combat)~=battle then\n                return nil,nil,false",
    "after": "            menu:SetVisible(inMenu and not self.characterOpen and not self.easterEggOpen)\n            if visibilityPass~=pass or not visibilityRunCurrent(self,run,battle) then\n                return nil,nil,false"
   },
   {
    "at": 406,
    "before": "            local coveredPaint=refreshBattleVisibility(run,deckOpen,potionOpen,active,pass,recover)\n            local onFailure=siblingFailureRecovery(self,deckOpen,recover)",
    "after": "            local coveredPaint=refreshBattleVisibility(run,deckOpen,potionOpen,active,pass,recover)\n            if visibilityPass~=pass or not visibilityRunCurrent(self,run,battle) then return nil,nil,false end\n            local onFailure=siblingFailureRecovery(self,deckOpen,recover)"
   }
  ]
 },
 "tests/runtime-ui-hotpaths.test.mjs": {
  "path": "tests/runtime-ui-hotpaths.test.mjs",
  "beforeSha256": "e1e301e836e93eff89deceb3444eab6c735c803dd0f283a1d618a55280bef757",
  "beforeBlob": "b510fa7344862044ae5b08bf86964c65be887998",
  "afterSha256": "6dfbdc61b15893dd3f877d5717d22276263eccc1fbcf11ccaeccf4f38df16ee5",
  "afterBlob": "0cf0de04095b6acf99318f2d132078c4a463d8f2",
  "hunks": [
   {
    "at": 1,
    "before": "import assert from 'node:assert/strict';\nimport {readFileSync,writeFileSync,unlinkSync} from 'node:fs';\nimport {join} from 'node:path';",
    "after": "import assert from 'node:assert/strict';\nimport {readFileSync,writeFileSync,unlinkSync,mkdtempSync,readdirSync,rmSync} from 'node:fs';\nimport {join} from 'node:path';"
   },
   {
    "at": 6,
    "before": "import {runLua} from '../scripts/test-lua.mjs';\nimport {luaString} from '../scripts/build-lua-data.mjs';\nfor(const name of ['runtime_ui_hotpaths','hand_geometry_cache','potion_drag_hotpath'])test(`runtime UI: ${name}`,()=>{",
    "after": "import {runLua} from '../scripts/test-lua.mjs';\nimport {buildLuaData,luaString} from '../scripts/build-lua-data.mjs';\nimport {buildUI} from '../scripts/build-ui.mjs';\nimport {luaTimeoutMs} from '../scripts/ci-timeout-policy.mjs';\nimport {spawnSync} from 'node:child_process';\nimport {createRequire} from 'node:module';\nfor(const name of ['runtime_ui_hotpaths','hand_geometry_cache','potion_drag_hotpath'])test(`runtime UI: ${name}`,()=>{"
   },
   {
    "at": 14,
    "before": " assert.equal(result.status,0,result.stdout+result.stderr);\n});",
    "after": " assert.equal(result.status,0,result.stdout+result.stderr);\n});\ntest('official deck activation stops after native close, cover, or teardown',t=>{\n const out=mkdtempSync(join(tmpdir(),'deck-cover-activation-'));t.after(()=>rmSync(out,{recursive:true,force:true}));\n buildLuaData('data',join(out,'abyss_data.lua'));buildUI(out,undefined,{officialAssets:true});\n const preloads=readdirSync(out).filter(name=>name.endsWith('.lua')).map(name=>\n  `package.preload[${luaString(name.slice(0,-4))}]=function(...)return assert(loadfile(${luaString(join(out,name).replaceAll('\\\\','/'))})) (...) end`).join('\\n');\n const body=`package.path='src/lua/?.lua;'..package.path\\n${preloads}\\ndofile('tests/lua/support/hotfix_deck_cover_activation.lua')`;\n const require=createRequire(import.meta.url);\n const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',body],\n  {encoding:'utf8',timeout:luaTimeoutMs.heavy,maxBuffer:2*1024*1024});\n assert.ifError(result.error);assert.equal(result.status,0,result.stdout+result.stderr);\n for(const name of ['activation-close','activation-cover','activation-destroy'])assert.ok(result.stdout.includes('DECK_COVER_ACTIVATION_PASS '+name));\n});"
   }
  ]
 }
});
const activationReceipt=path=>Object.hasOwn(activationReceipts,path)?activationReceipts[path]:undefined;

// #1111 native actor failure follows the retained activation proof.
const actorFailureReceipt=Object.freeze({
 "path": "src/lua/abyss_battle_render_actors.lua",
 "beforeSha256": "ec132fafa212b9a57cbaaa7ce340aec31d2a50d6b91a08b5733718ae6d8fb7a2",
 "beforeBlob": "3f3674458bc5d740a339a2b5314d0dc3e21cb93d",
 "afterSha256": "4324e743fe30f9633163653918f4a62b6199e93c4e967ac81f37204bea2811d5",
 "afterBlob": "7ad93b4a5cf6fdb170946a13b5e8d5345202f902",
 "hunks": [
  {
   "at": 355,
   "before": "    end\n    local function suspendEnemies(rows)\n        local ok,why=pcall(function()\n            host.monsterSurfaces:select(rows,owner.run.combat)",
   "after": "    end\n    local function suspendEnemies(rows)\n        local revision=owner.rewardRender\n        local ok,why=pcall(function()\n            host.monsterSurfaces:select(rows,owner.run.combat)"
  },
  {
   "at": 365,
   "before": "        end)\n        if not ok then\n            local cleaned,reason=pcall(owner.releaseMonsterSurfaces,owner)\n            error(tostring(why)..(cleaned and '' or '; cleanup: '..tostring(reason)))\n        end\n    end",
   "after": "        end)\n        if not ok then\n            -- A native callback can synchronously publish a newer render.\n            if owner.rewardRender==revision or owner.completedRender~=owner.rewardRender then\n                pcall(owner.releaseMonsterSurfaces,owner)\n            end\n            error(why,0)\n        end\n    end"
  }
 ]
});
const actorFailure=path=>path===actorFailureReceipt.path?actorFailureReceipt:undefined;

function restoreDeckVisibility(path,raw,row){
 if(!row)return raw;
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return raw;
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n'))return raw;
 if(!exactSourceMatches(lf,{sha256:row.afterSha256,gitBlob:row.afterBlob}))return raw;
 const prior=restoreExactFixtureHunks(row,path,lf);
 assert(exactSourceMatches(prior,{sha256:row.beforeSha256,gitBlob:row.beforeBlob}),
  'exact previous deck visibility source: '+path);
 const restored=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(restored):restored;
}

const coveredHandReplay=Object.freeze([
 {
  "path": "src/lua/abyss_battle_card_glow.lua",
  "beforeSha256": "7da4b18179429741a680bf8ad3277f77857127817ff7138c1faf0cd59bbe9097",
  "beforeBlob": "dc793fd0b7a67b693dcaa67cdc6fc2bfe2a63cc9",
  "afterSha256": "a98ca07fabe1f86061c98376f71bb63d0e73ce0bb0ac9bbcfface125a6dc711e",
  "afterBlob": "1b9e630f56ca572c73e24f7e9580ef541ad2f3ea",
  "hunks": [
   {
    "at": 24,
    "before": "function M.clear(box)",
    "after": "local function clearCurrent(current)return not current or current()end\nlocal function hideClearedPart(control,current)\n    if not clearCurrent(current) then return false end\n    if not control or control.alive==false then return true end\n    local accepted=control:SetVisible(false)\n    return clearCurrent(current) and (not current or accepted~=false)\nend\nfunction M.clear(box,current)\n    if not clearCurrent(current) then return false end"
   },
   {
    "at": 34,
    "before": "    if not state then return end",
    "after": "    if not state then return true end"
   },
   {
    "at": 38,
    "before": "    if box.alive==false then return end",
    "after": "    if not clearCurrent(current) then return false end\n    if box.alive==false then return end"
   },
   {
    "at": 41,
    "before": "    if not rim or rim.alive==false then return end",
    "after": "    if not clearCurrent(current) then return false end\n    if not rim or rim.alive==false then return end"
   },
   {
    "at": 44,
    "before": "    if soft and soft.alive~=false then soft:SetVisible(false)end",
    "after": "    if not hideClearedPart(soft,current) then return false end"
   },
   {
    "at": 47,
    "before": "        if pulse and pulse.alive~=false then pulse:SetVisible(false)end",
    "after": "        if not hideClearedPart(pulse,current) then return false end"
   },
   {
    "at": 49,
    "before": "end",
    "after": "    return true\nend"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_card_view.lua",
  "beforeSha256": "3f988c7bd597c7b8fe73d870ee478c0b82a7baf019b83574288bfa93c9ac583b",
  "beforeBlob": "88efabc14be85370cf5b5b8cf1f186c806623619",
  "afterSha256": "de29fb6d9d681ad30a72581452b81b3dc0d53e1595a5b6ca42496c8f6f702bbb",
  "afterBlob": "226d423b6436bce3afdea628a82e1d08ce717e78",
  "hunks": [
   {
    "at": 296,
    "before": "local function releaseCoveredHand(child)",
    "after": "local function releaseCoveredHand(child,current)"
   },
   {
    "at": 299,
    "before": "        local box=child('card'..i)",
    "after": "        if not current() then return false end\n        local box=child('card'..i)"
   },
   {
    "at": 301,
    "before": "        CardGlow.clear(box)\n        local hidden=box:GetChild('nativePlayableRim'):SetVisible(false)~=false\n        local _,released=CardDisplay.clearNativeArt(box)\n        cleared=hidden and released and cleared",
    "after": "        if not current() then return false end\n        local glow=CardGlow.clear(box,current)\n        if not current() then return false end\n        local rim=box:GetChild('nativePlayableRim')\n        if not current() then return false end\n        local hidden=rim:SetVisible(false)~=false\n        if not current() then return false end\n        local _,released=CardDisplay.clearNativeArt(box,nil,current)\n        if not current() then return false end\n        cleared=glow~=false and hidden and released and cleared"
   },
   {
    "at": 533,
    "before": "    local function suspendHand()",
    "after": "    local function suspendHand(current)"
   },
   {
    "at": 536,
    "before": "        if not handSuspended then handSuspended=releaseCoveredHand(child) end",
    "after": "        local paint=handPaint\n        local function valid()return handPaint==paint and (not current or current())end\n        if not handSuspended then\n            local accepted=releaseCoveredHand(child,valid)\n            if not valid() then return false end\n            if current then assert(accepted,'suspended hand retirement rejected') end\n            handSuspended=accepted\n        end\n        return valid()"
   }
  ]
 },
 {
  "path": "src/lua/abyss_battle_render.lua",
  "beforeSha256": "4835fda2fdb55457425ef71c3daad8f0f7074495f998a37949e8042b8c61b5ba",
  "beforeBlob": "8f6b02d0c1a4137bce08297e566e8a714086c462",
  "afterSha256": "cb36425b617c63837877c6fba1c7fc30a59cba82b1ef5beef0aa64ba8f04dfd3",
  "afterBlob": "0b72b395883206f8074069da880c432e4fb65cfa",
  "hunks": [
   {
    "at": 53,
    "before": "            host.cardView.suspendHand()",
    "after": "            local function current()\n                return self.rewardRender==revision and self.run==run and run.combat==frame.battle\n                    and run.phase=='combat' and not self.active and self.suspendedBattle==frame.battle\n                    and not host.monsterSurfaces.engineDestroyed\n            end\n            if not current() or not host.cardView.suspendHand(current) then return end"
   }
  ]
 },
 {
  "path": "src/lua/abyss_card_display.lua",
  "beforeSha256": "0632a0de96a618aebe803efa099d08011460ae283fddd6ebb290da125171cdc4",
  "beforeBlob": "eb83a38755daa39bf9676b5740b901d0a16762b8",
  "afterSha256": "9f9033cc8ff6f8b5cdf9d1d48cc295b787e4f0131407e5b3b40d30d75f4979fe",
  "afterBlob": "39de4f668f2a0c8ab3dc73c851894ae5b0005d4e",
  "hunks": [
   {
    "at": 100,
    "before": "function M.clearNativeArt(box,fallback)",
    "after": "local function clearAppliedArt(box,pool,intent,current)\n    if not intent then hideNative(pool)end\n    if current and not current() then return false end\n    local previous=appliedArt[pool]\n    if previous then\n        local clean=true\n        for _,control in ipairs(previous.controls)do\n            if not hideNative(control)then clean=false end\n            if current and not current() then return false end\n            if intent and not NativeArtRuntime.owns(intent)then\n                invalidateStatic(box,pool,previous.controls);return false\n            end\n        end\n        if not clean then invalidateStatic(box,pool,previous.controls);return false end\n    end\n    appliedArt[pool]=nil\n    return true\nend\nfunction M.clearNativeArt(box,fallback,current)\n    if current and not current() then return nil,false end"
   },
   {
    "at": 121,
    "before": "    local intent=NativeArtRuntime.release(box,fallback,pool)",
    "after": "    if current and not current() then return nil,false end\n    local intent=NativeArtRuntime.release(box,fallback,pool)"
   },
   {
    "at": 123,
    "before": "    if box.alive==false or intent and not NativeArtRuntime.owns(intent) then return intent,false end",
    "after": "    if current and not current() then return intent,false end\n    if box.alive==false or intent and not NativeArtRuntime.owns(intent) then return intent,false end"
   },
   {
    "at": 125,
    "before": "    if pool then\n        if not intent then hideNative(pool)end\n        local previous=appliedArt[pool]\n        if previous then\n            local clean=true\n            for _,control in ipairs(previous.controls)do\n                if not hideNative(control)then clean=false end\n                if intent and not NativeArtRuntime.owns(intent)then\n                    invalidateStatic(box,pool,previous.controls);return intent,false\n                end\n            end\n            if not clean then invalidateStatic(box,pool,previous.controls);return intent,false end\n        end\n        appliedArt[pool]=nil\n    end",
    "after": "    if pool and not clearAppliedArt(box,pool,intent,current) then return intent,false end"
   }
  ]
 },
 {
  "path": "tests/deck-browser-reveal-reuse.test.mjs",
  "beforeSha256": "973b72c3b2c05beb5cbce0aa8bbda5b8c6036fcd629f62f6b62ff4c527dd568a",
  "beforeBlob": "8c14778f76559328546bdb4a19c4c9ea8b5e4ee7",
  "afterSha256": "8d05cbcb9cbf6c5c23b6b18c9c1f2f65fecb92f1fd762a9270a5fd29e268e888",
  "afterBlob": "c3ef7bdc334334d59f90afc262969cc828a69a8e",
  "hunks": [
   {
    "at": 2,
    "before": "import {mkdtempSync,mkdirSync,readdirSync,rmSync,writeFileSync} from 'node:fs';",
    "after": "import {mkdtempSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';"
   },
   {
    "at": 14,
    "before": "test('post-paint fast publication is limited to existing deck content and Neow text, and never trusts pre-paint readiness',()=>{",
    "after": "test('official deck cover cannot retire a newer hand glow or native art lease',async t=>{\n const base=resolve('.artifacts/test-tmp');mkdirSync(base,{recursive:true});const out=mkdtempSync(join(base,'deck-covered-hand-'));\n t.after(()=>rmSync(out,{recursive:true,force:true}));\n buildLuaData('data',join(out,'abyss_data.lua'));buildUI(out,undefined,{officialAssets:true});\n const preloads=readdirSync(out).filter(name=>name.endsWith('.lua')).map(name=>\n  `package.preload[${luaString(name.slice(0,-4))}]=assert(loadfile(${luaString(join(out,name).replaceAll('\\\\','/'))}))`).join('\\n');\n const body=(name,prelude='')=>`package.path='src/lua/?.lua;'..package.path\n${preloads}\n${prelude}\nABYSS_COVER_CASE=${luaString(name)};dofile('tests/lua/support/hotfix_deck_covered_hand.lua')`;\n for(const name of ['reentry-read','reentry-glow','reentry-art','reentry-hand','reject-hand'])\n  await t.test(name,()=>lua(body(name)));\n const mutants=[\n  ['abyss_battle_card_view','local function valid()return handPaint==paint and (not current or current())end',\n   'local function valid()return true end','reentry-glow',/old hand cleanup hid the newer playable glow/],\n  ['abyss_card_display',\"    if current and not current() then return nil,false end\\n    local intent=NativeArtRuntime.release\",\n   '    local intent=NativeArtRuntime.release','reentry-art',/old covered cleanup destroyed the new active art lease/],\n ];\n for(const [name,anchor,replacement,scenario,failure]of mutants)await t.test(`rejects ${scenario} without its ownership check`,()=>{\n  const source=readFileSync(`src/lua/${name}.lua`,'utf8').replaceAll('\\r\\n','\\n');\n  assert.equal(source.split(anchor).length,2);\n  const prelude=`package.preload[${luaString(name)}]=assert(load(${luaString(source.replace(anchor,replacement))},'@cover-mutant'))`;\n  const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',body(scenario,prelude)],\n   {encoding:'utf8',timeout:60000,maxBuffer:2*1024*1024});\n  assert.ifError(result.error);assert.notEqual(result.status,0,'mutant survived');assert.match(result.stdout+result.stderr,failure);\n });\n});\ntest('post-paint fast publication is limited to existing deck content and Neow text, and never trusts pre-paint readiness',()=>{"
   }
  ]
 }
]);
const coveredHandReceipt=path=>coveredHandReplay.find(row=>row.path===path);

export function beforeHotfixCoveredHandSource(path,raw){
 return restoreDeckVisibility(path,raw,coveredHandReceipt(path));
}

const rewardPublication=Object.freeze({
 "path": "src/lua/abyss_game_ui_view.lua",
 "beforeSha256": "d00340c182019d4cfceb9927c0cde357ff9c6db751a0a0a1eb95e9c1d80c6140",
 "beforeBlob": "3d49108b1c24b5c996b498b4f2dd7faf24e2938b",
 "afterSha256": "066ce107c0338db3dfbabb21f6a865000233f1caa164b3855441a0c1bea2d1a8",
 "afterBlob": "6a9e97935ca3da97eda076a06a3050ac105d4b32",
 "hunks": [
  {
   "at": 712,
   "before": "end\nlocal function finishReveal(self,platform,roomPainted)\n    local intent=PageReveal.intent(self)\n    PageReveal.registerSource(platform,intent.page)\n    if self.pageReveal then\n        self.pageReveal:finish(intent,roomPainted)\n        if not self.selectionMotion and self.pageReveal.localOnly and self.pageReveal:covered()then\n            CharacterView.render(self.root:GetChild('characterPanel'),self.characterSelection,platform,false)\n        end\n    end\nend\nlocal function publishCharacter(self,platform,syncPortraits,retained)",
   "after": "end\nlocal function finishReveal(self,platform,roomPainted)\n    if self.disabled then return false end\n    local intent=PageReveal.intent(self)\n    PageReveal.registerSource(platform,intent.page)\n    if self.pageReveal then\n        self.pageReveal:finish(intent,roomPainted)\n        if self.disabled then return false end\n        if not self.selectionMotion and self.pageReveal.localOnly and self.pageReveal:covered()then\n            CharacterView.render(self.root:GetChild('characterPanel'),self.characterSelection,platform,false)\n        end\n    end\nend\nlocal function revealPainted(self,run,battle,render)\n    if self.mode~='battle' then return self.nodeUI.visible and not self.nodeUI.pendingOwner end\n    local view=self.battleUI\n    return battle and visibilityRunCurrent(self,run,battle) and run.phase=='reward'\n        and view.active and view.viewRun==run and view.viewBattle==battle and view.rewardScreen=='list'\n        and view.rewardRender==render and view.completedRender==render\nend\nlocal function publishCharacter(self,platform,syncPortraits,retained)"
  },
  {
   "at": 839,
   "before": "            local coveredPaint,recoverBattle,current=refreshPageVisibility(run,inMenu,deckOpen,potionOpen,blocked)\n            if current==false then return end\n            renderCurrentPage(run,deckOpen,potionOpen,blocked,covering,coveredPaint,recoverBattle)\n            bgm:update(self.settlementRequested and \"stop\" or Bgm.scene(self.mode, run, self.battleUI.busy, bgm.cue))",
   "after": "            local coveredPaint,recoverBattle,current=refreshPageVisibility(run,inMenu,deckOpen,potionOpen,blocked)\n            if current==false then return end\n            local battle,render=run and run.combat,(self.battleUI.rewardRender or 0)+1\n            renderCurrentPage(run,deckOpen,potionOpen,blocked,covering,coveredPaint,recoverBattle)\n            bgm:update(self.settlementRequested and \"stop\" or Bgm.scene(self.mode, run, self.battleUI.busy, bgm.cue))"
  },
  {
   "at": 847,
   "before": "            local retained=syncPortraits()\n            CardSkin.endFrame(surfaceFrame,surfaceScopes(self))\n            finishReveal(self,platform,self.nodeUI.visible and not self.nodeUI.pendingOwner)\n            publishCharacter(self,platform,syncPortraits,retained)\n            paintReveal(self)",
   "after": "            local retained=syncPortraits()\n            CardSkin.endFrame(surfaceFrame,surfaceScopes(self))\n            if finishReveal(self,platform,revealPainted(self,run,battle,render))==false then return end\n            publishCharacter(self,platform,syncPortraits,retained)\n            paintReveal(self)"
  }
 ]
});
const rewardPublicationReceipt=path=>path===rewardPublication.path?rewardPublication:undefined;

export function beforeHotfixDeckVisibility(path,raw){
 raw=restoreDeckVisibility(path,raw,rewardPublicationReceipt(path));
 raw=beforeHotfixCoveredHandSource(path,raw);
 const actor=restoreDeckVisibility(path,raw,actorFailure(path));
 const prior=restoreDeckVisibility(path,actor,activationReceipt(path));
 return restoreDeckVisibility(path,prior,receipt(path));
}

export function beforeCurrentDeckVisibility(path,raw){
 const reward=restoreDeckVisibility(path,raw,rewardPublicationReceipt(path));
 if(rewardPublicationReceipt(path))
  assert.notStrictEqual(reward,raw,'fresh current production owner: '+path+' (production source)');
 raw=reward;
 const covered=beforeHotfixCoveredHandSource(path,raw);
 if(path.startsWith('src/lua/')&&coveredHandReceipt(path))
  assert.notStrictEqual(covered,raw,'fresh current production owner: '+path+' (covered hand)');
 raw=covered;
 const actor=restoreDeckVisibility(path,raw,actorFailure(path));
 if(actorFailure(path))
  assert.notStrictEqual(actor,raw,'fresh current production owner: '+path+' (production source)');
 const activation=activationReceipt(path);
 const prior=restoreDeckVisibility(path,actor,activation);
 if(path.startsWith('src/lua/')&&activation)
  assert.notStrictEqual(prior,actor,'fresh current production owner: '+path+' (production source)');
 const previous=restoreDeckVisibility(path,prior,receipt(path));
 if(path.startsWith('src/lua/')&&receipt(path))
  assert.notStrictEqual(previous,prior,'fresh current production owner: '+path+' (production source)');
 return previous;
}

export function hotfixDeckVisibilityIdentity(path,raw){
 const reward=rewardPublicationReceipt(path);
 if(reward&&restoreDeckVisibility(path,raw,reward)!==raw)return {sha256:reward.afterSha256,gitBlob:reward.afterBlob};
 const hand=coveredHandReceipt(path);
 if(hand&&beforeHotfixCoveredHandSource(path,raw)!==raw)return {sha256:hand.afterSha256,gitBlob:hand.afterBlob};
 const actor=actorFailure(path);
 if(actor&&restoreDeckVisibility(path,raw,actor)!==raw)return {sha256:actor.afterSha256,gitBlob:actor.afterBlob};
 const activation=activationReceipt(path);
 const prior=restoreDeckVisibility(path,raw,activation);
 const row=prior!==raw?activation:receipt(path);
 if(row&&restoreDeckVisibility(path,raw,row)!==raw)return {sha256:row.afterSha256,gitBlob:row.afterBlob};
}

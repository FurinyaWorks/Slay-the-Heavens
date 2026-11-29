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

export function beforeHotfixDeckVisibility(path,raw){
 const row=receipt(path);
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

export function beforeCurrentDeckVisibility(path,raw){
 const previous=beforeHotfixDeckVisibility(path,raw);
 if(path.startsWith('src/lua/')&&receipt(path))
  assert.notStrictEqual(previous,raw,'fresh current production owner: '+path+' (production source)');
 return previous;
}

export function hotfixDeckVisibilityIdentity(path,raw){
 const row=receipt(path);
 if(row&&beforeHotfixDeckVisibility(path,raw)!==raw)return {sha256:row.afterSha256,gitBlob:row.afterBlob};
}

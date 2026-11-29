local Lifecycle=require('abyss_game_ui_lifecycle')
local materialNames={'title','relic','power','reward'}

local function scenario(failing,throws)
    local seen={}
    local function mark(name)
        return function()
            seen[name]=(seen[name] or 0)+1
            if name==failing and seen[name]==1 then
                if throws then error('native destroy threw') end
                return false
            end
            return true
        end
    end
    local host={
        mapUI={cancelReturnReveal=mark('cancelReveal'),setVisible=mark('map')},
        nodeUI={setVisible=mark('node')},
        battleUI={active=true,feedback={cancel=mark('feedback')},releaseMonsterSurfaces=mark('monsters')},
        deckUI={close=mark('deck'),releaseBrowser=mark('browser')},
        choiceUI={close=mark('choice')},potionUI={close=mark('potion')},
    }
    local disable=Lifecycle.disable(host,{
        titleMaterial={release=mark('title')},relicShapes={release=mark('relic')},
        powerTipMaterial={setPage=mark('power')},rewardMaterial={release=mark('reward')},
    },nil,{exitGeneration=0,menuGeneration=0})
    local ok,why=pcall(disable)
    assert(not ok and tostring(why):find(throws and 'native destroy threw' or 'retirement failed',1,true),tostring(why))
    for _,name in ipairs(materialNames)do assert(seen[name]==1,name..' was not attempted') end
    for _,name in ipairs({'map','node','feedback','monsters','deck','browser','choice','potion'})do
        assert(seen[name]==1,name..' was not cleaned')
    end
    assert(host.disabled and not host.battleUI.active)
    assert(disable()==false and seen[failing]==2 and seen.monsters==1)
end

for _,name in ipairs(materialNames)do
    scenario(name,false)
    scenario(name,true)
end
print('QUALITY_TEARDOWN_PASS')

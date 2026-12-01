-- STS1 PC A0 chapter coordinates. Behavior ledger: docs/rules/CROSS_ACT.md.
-- Global floors describe the run; local rows describe one chapter's map only.
local Seed = require('abyss_run_seed')
local M = {MAX_ASCENSION=14}
local definitions = {
    {id='Exordium',name='第一幕',first=1,last=17,rows=15,boss=16,treasure=9,camp=15,terminal='boss_treasure',seedOffset=1,upgradeChance=0},
    {id='TheCity',name='第二幕',first=18,last=34,rows=15,boss=33,treasure=26,camp=32,terminal='boss_treasure',seedOffset=200,upgradeChance=.25},
    {id='TheBeyond',name='第三幕',first=35,last=51,rows=15,boss=50,treasure=43,camp=49,terminal='ending',seedOffset=600,upgradeChance=.5},
    {id='TheEnding',name='隐藏第四幕',first=52,last=55,rows=0,boss=55,camp=52,terminal='true_victory',seedOffset=1200,upgradeChance=.5},
}
-- Explicit competition boundary; omitted/full-source retains future chapter fixtures.
function M.isCompetition(run)return run.campaignProfile=='competition-two-act'end
function M.get(act)
    assert(type(act)=='number' and act%1==0 and definitions[act],'invalid act')
    local result={act=act}
    for k,v in pairs(definitions[act]) do result[k]=v end
    return result
end
function M.forFloor(floor)
    assert(type(floor)=='number' and floor%1==0 and floor>=1 and floor<=55,'invalid global floor')
    for act,d in ipairs(definitions) do if floor<=d.last then return act,floor-d.first+1 end end
end
function M.globalFloor(act,row)
    local d=M.get(act)
    assert(type(row)=='number' and row%1==0 and row>=1 and row<=d.last-d.first+1,'invalid local floor')
    return d.first+row-1
end
function M.mapSeed(seed,act) return Seed.add(seed,M.get(act).seedOffset) end

function M.ascensionLevel(level)
    if level==nil then return 0 end
    assert(type(level)=='number' and level%1==0,'ascension must be an integer')
    return math.max(0,math.min(M.MAX_ASCENSION,level))
end

function M.runSeed(seed,playerSeed)
    if playerSeed==nil then return Seed.normalize(seed),'generated' end
    assert(type(playerSeed)=='string','player seed must be text')
    local code=playerSeed:match('^%s*(.-)%s*$'):upper()
    assert(#code>0 and #code<=32 and code:match('^[A-Z0-9]+$'),'invalid player seed')
    -- Two 24-bit residues preserve exact arithmetic on the Lua hosts.
    local left,right=0,1
    for i=1,#code do
        local byte=code:byte(i)
        left=(left*131+byte)%16777213
        right=(right*137+byte)%16777199
    end
    return string.format('%.0f',left*16777216.0+right),'player',code
end

function M.startingHp(maxHp,role,level)
    if level>=14 then maxHp=maxHp-(role=='ironclad' and 5 or 4) end
    local hp=level>=6 and math.floor(maxHp*.9+.5) or maxHp
    return hp,maxHp
end

function M.bossHealing(run)
    if (run.ascension or 0)<5 then return run.maxHp end
    return math.floor((run.maxHp-run.hp)*.75+.5)
end

function M.rewardUpgradeChance(act,level)
    local chance=M.get(act).upgradeChance
    if (level or 0)>=12 and (act==2 or act==3) then return chance*.5 end
    return chance
end

function M.bossGold(gold,level)
    if (level or 0)>=13 then return math.floor(gold*.75+.5) end
    return gold
end

function M.eliteRatio(level)
    return (level or 0)>=1 and 1.6 or 1
end
return M

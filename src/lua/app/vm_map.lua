-- Pure read-only ViewModel for Act 1-3 Map.
-- Projects domain.run map graph (nodes, edges, reachable/visited/current states, boss icon)
-- and top-bar run HUD (HP/gold/relics/potions/deck count/ascension/floor/achievements).
-- Never mutates session or domain state. Zero lazy require() calls.

local Session = require("app.session")
local Run = require("domain.run")
local Potions = require("domain.potions")

local DataRules = require("content.data_rules")

local VmMap = {}

local MAX_POTIONS = 3

local DEFAULT_ACT_TITLES = {
    [1] = "第一幕 · 塔底",
    [2] = "第二幕 · 城市",
    [3] = "第三幕 · 深处",
}

local DEFAULT_BOSS_BY_ACT = {
    [1] = { id = "guardian", name = "石门守卫", mapBossKey = "The Guardian", iconId = 112046 },
    [2] = { id = "champ", name = "冠军骑士", mapBossKey = "Champ", iconId = 112018 },
    [3] = { id = "collector", name = "深处主宰", mapBossKey = "Collector", iconId = 112022 },
}

local NODE_TYPE_LABELS = {
    combat = "战斗",
    elite = "精英",
    camp = "营地",
    shop = "商店",
    event = "事件",
    treasure = "宝箱",
    boss = "首领",
}

local DEFAULT_NODE_ICONS = {
    combat = 102044,
    elite = 102034,
    camp = 102002,
    shop = 102025,
    event = 100114,
    treasure = 102028,
    boss = 102033,
}

local function resolveNodeIcon(nodeType)
    local icons = DataRules and DataRules.theme and DataRules.theme.icon and DataRules.theme.icon.node
    if icons and type(icons[nodeType]) == "number" then
        return icons[nodeType]
    end
    return DEFAULT_NODE_ICONS[nodeType] or 102044
end

local function resolveActTitle(act)
    local acts = DataRules and DataRules.acts
    if type(acts) == "table" then
        for i = 1, #acts do
            local entry = acts[i]
            if entry and entry.act == act then
                local prefix = (Run.ACTS[act] and Run.ACTS[act].name) or ("第 " .. tostring(act) .. " 幕")
                if entry.name and #entry.name > 0 then
                    return prefix .. " · " .. entry.name
                end
                return prefix
            end
        end
    end
    return DEFAULT_ACT_TITLES[act] or ("第 " .. tostring(act) .. " 幕")
end

local function resolveBossInfo(run, act)
    local fallback = DEFAULT_BOSS_BY_ACT[act] or DEFAULT_BOSS_BY_ACT[1]
    local bossName = (run and run.bossName) or fallback.name
    local bossId = (run and run.bossId) or fallback.id
    local mapBossIcons = DataRules and DataRules.theme and DataRules.theme.icon and DataRules.theme.icon.mapBoss
    local iconId = fallback.iconId
    if type(mapBossIcons) == "table" then
        iconId = mapBossIcons[bossName] or mapBossIcons[fallback.mapBossKey] or iconId
    end
    local actInfo = Run.ACTS[act] or Run.ACTS[1]
    return {
        id = bossId,
        name = bossName,
        iconId = iconId,
        floor = actInfo.boss or 16,
    }
end

local function buildPotionsHud(run)
    local rawPotions = (run and run.potions) or {}
    local potionCatalog = run and run.potionCatalog or nil
    local maxSlots = (run and run.potionSlots) or MAX_POTIONS
    local out = {}
    for i = 1, MAX_POTIONS do
        local pid = rawPotions[i]
        if pid then
            local idStr = type(pid) == "table" and pid.id or pid
            local pdef = Potions.lookup(potionCatalog, idStr)
            out[i] = {
                index = i,
                empty = false,
                locked = i > maxSlots,
                id = idStr,
                name = (pdef and pdef.name) or tostring(idStr),
                description = (pdef and pdef.description) or "",
            }
        else
            out[i] = {
                index = i,
                empty = true,
                locked = i > maxSlots,
                id = nil,
                name = "",
                description = "",
            }
        end
    end
    return out
end

local function nodePosition(lane, localFloor, scrollOffset)
    local x = ((lane or 4) - 4) * 104
    local y = -240 + ((localFloor or 1) - 1) * 58 - (scrollOffset or 0)
    return x, y
end

function VmMap.build(session)
    assert(type(session) == "table", "VmMap.build requires session")
    local run = session.run
    local rawChar = (run and (run.character or run.characterId)) or session.selectedCharacter or "geo_traveler"
    local charId = Session.fromDomainCharacter(rawChar)
    local charSpec = Session.CHARACTERS[charId] or Session.CHARACTERS.geo_traveler
    local act = (run and run.act) or 1
    local floorNum = (run and run.floor) or 1
    local ascension = (run and run.ascension) or session.ascension or 0
    local scrollOffset = session.mapScroll or 0

    local toast = session.achievements and session.achievements.activeToast
    local activeToast = toast and {
        id = toast.id,
        name = toast.name,
        description = toast.description,
    } or nil

    local hud = {
        characterId = charId,
        heroName = charSpec.name,
        hp = (run and run.hp) or charSpec.maxHp,
        maxHp = (run and run.maxHp) or charSpec.maxHp,
        gold = (run and run.gold) or 0,
        act = act,
        floor = floorNum,
        ascension = ascension,
        deckCount = (run and run.deck) and #run.deck or 0,
        relicCount = (run and run.relics) and #run.relics or 0,
        potions = buildPotionsHud(run),
        activeToast = activeToast,
    }

    local boss = resolveBossInfo(run, act)

    if not run or not run.map then
        return {
            version = session.version,
            active = session.screen == "map",
            act = act,
            actId = (Run.ACTS[act] and Run.ACTS[act].id) or "Exordium",
            actTitle = resolveActTitle(act),
            floor = floorNum,
            firstFloor = 1,
            terminalFloor = 17,
            ascension = ascension,
            scrollOffset = scrollOffset,
            boss = boss,
            hud = hud,
            nodes = {},
            edges = {},
            reachableCount = 0,
            canAdvanceAct = false,
            controls = {
                canScrollUp = false,
                canScrollDown = false,
                canOpenDeck = false,
                canOpenRelics = false,
                canPause = session.settlementState == "idle",
            },
        }
    end

    local map = run.map
    local inputOpen = (session.screen == "map")
        and (not session.pauseOpen)
        and (not session.exitOpen)
        and (not session.relicsOpen)
        and (session.settlementState == "idle")

    -- Index visited path and reachable nodes without mutating run.map
    local visitedSet = {}
    local takenEdgeSet = {}
    local path = map.path or {}
    for i = 1, #path do
        visitedSet[path[i]] = true
        if i > 1 then
            takenEdgeSet[path[i - 1] .. "->" .. path[i]] = true
        end
    end

    local reachableSet = {}
    local available = (type(run.availableNodes) == "function") and run:availableNodes() or {}
    for i = 1, #available do
        reachableSet[available[i].id] = true
    end

    local currentId = map.currentNodeId
    local rawNodes = map.nodes or {}
    local nodes = {}
    local posById = {}

    for i = 1, #rawNodes do
        local n = rawNodes[i]
        local x, y = nodePosition(n.lane, n.localFloor, scrollOffset)
        posById[n.id] = { x = x, y = y }

        local state = "locked"
        if n.id == currentId then
            state = "current"
        elseif visitedSet[n.id] then
            state = "visited"
        elseif reachableSet[n.id] then
            state = "reachable"
        end

        nodes[i] = {
            index = i,
            id = n.id,
            floor = n.floor,
            localFloor = n.localFloor,
            lane = n.lane,
            type = n.type,
            typeLabel = NODE_TYPE_LABELS[n.type] or tostring(n.type),
            x = x,
            y = y,
            inView = (y >= -290 and y <= 290),
            state = state,
            clickable = inputOpen and not session.mapReturnScreen and (state == "reachable"),
            iconId = n.type == "boss" and boss.iconId or resolveNodeIcon(n.type),
        }
    end

    local edges = {}
    for i = 1, #rawNodes do
        local src = rawNodes[i]
        local p1 = posById[src.id]
        local nextIds = src.nextIds or {}
        for j = 1, #nextIds do
            local dstId = nextIds[j]
            local p2 = posById[dstId]
            if p1 and p2 then
                local dx = p2.x - p1.x
                local dy = p2.y - p1.y
                local len = math.sqrt(dx * dx + dy * dy)
                local angleDeg = math.atan(dy, dx) * (180 / math.pi)
                local edgeKey = src.id .. "->" .. dstId
                local edgeState = "locked"
                if takenEdgeSet[edgeKey] then
                    edgeState = "taken"
                elseif src.id == currentId and reachableSet[dstId] then
                    edgeState = "available"
                end
                local midY = (p1.y + p2.y) * 0.5
                edges[#edges + 1] = {
                    id = edgeKey,
                    fromId = src.id,
                    toId = dstId,
                    midX = (p1.x + p2.x) * 0.5,
                    midY = midY,
                    length = len,
                    angleDeg = angleDeg,
                    inView = (midY >= -310 and midY <= 310),
                    state = edgeState,
                }
            end
        end
    end

    local previewReturn = session.mapReturnScreen ~= nil
    local atTerminal = (map.floor or 0) >= (map.terminalFloor or 17)
    local canAdvanceAct = inputOpen and not previewReturn and atTerminal and act < Run.MAX_ACT

    return {
        version = session.version,
        active = session.screen == "map",
        previewReturn = previewReturn,
        returnToBattle = session.mapReturnScreen == "battle",
        act = act,
        actId = map.chapterId or (Run.ACTS[act] and Run.ACTS[act].id) or "Exordium",
        actTitle = resolveActTitle(act),
        floor = floorNum,
        firstFloor = map.firstFloor or 1,
        terminalFloor = map.terminalFloor or 17,
        ascension = ascension,
        scrollOffset = scrollOffset,
        boss = boss,
        hud = hud,
        nodes = nodes,
        edges = edges,
        reachableCount = #available,
        canAdvanceAct = canAdvanceAct,
        controls = {
            canScrollUp = inputOpen and scrollOffset < 840,
            canScrollDown = inputOpen and scrollOffset > 0,
            canOpenDeck = not session.pauseOpen and not session.exitOpen,
            canOpenRelics = not session.pauseOpen and not session.exitOpen,
            canPause = session.settlementState == "idle",
        },
    }
end

return VmMap

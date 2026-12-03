-- STS1 SecretPortal (TheBeyond). Nodes owns the room transaction and armed portal flag.
local M = {}

local function row(choice, title, description, enabled)
    return { choice = choice, title = title, description = description, enabled = enabled ~= false }
end

function M.prepare(run, event)
    assert(run.act == 3 and event.id == 'secret_portal', 'Secret Portal requires the third act')
    assert(type(run.floor) == 'number' and run.floor % 1 == 0 and run.floor >= 0, 'invalid Secret Portal floor')
    event.stage = 'intro'
    event.body = '一面微光流转的传送门出现在石壁之上。它似乎能将你直接送往本幕首领所在之处。'
end

function M.options(run, event)
    if event.stage == 'intro' then
        local canPortal = (run.floor or 0) < 50
        return {
            row('portal', '进入传送门', canPortal and '立即前往本幕首领所在之处。' or '你已在首领层或之后，无法使用传送门。', canPortal),
            row('leave', '离开', '继续沿当前路线前进。', true),
        }
    end
    if event.stage == 'accept' then
        return {
            row('enter_boss', '前往首领', '穿过传送门，在地图上直接挑战本幕首领。', true),
        }
    end
    if event.stage == 'leave' then
        return {
            row('leave', '离开', '返回路线。', true),
        }
    end
    return {}
end

function M.choose(run, flow, choice, uid)
    local event = flow.event
    if event.id ~= 'secret_portal' or run.act ~= 3 or uid ~= nil then
        return false, 'invalid_event_choice'
    end
    if event.stage == 'intro' then
        if choice == 'portal' then
            if (run.floor or 0) >= 50 then return false, 'event_condition_unmet' end
            event.stage = 'accept'
            event.body = '你迈向传送门。微光在四周聚拢，通往本幕首领的捷径已经打开。'
            return true, 'pending'
        elseif choice == 'leave' then
            event.stage = 'leave'
            event.body = '你转身离开传送门，继续沿原本的路线前行。'
            return true, 'pending'
        end
        return false, 'invalid_event_choice'
    elseif event.stage == 'accept' then
        if choice == 'enter_boss' then
            if (run.floor or 0) >= 50 then return false, 'event_condition_unmet' end
            event.stage = 'portal'
            event.portalTaken = true
            event.body = '传送门将你引向高塔深处的首领之室。'
            return true, 'secret_portal'
        end
        return false, 'invalid_event_choice'
    elseif event.stage == 'leave' then
        if choice == 'leave' then return true, 'complete' end
        return false, 'invalid_event_choice'
    end
    return false, 'invalid_event_choice'
end

return M

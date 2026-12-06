-- Unified TOP/BOTTOM combat action queue with pendingChoice suspension & resume.
-- Mirrors STS GameActionManager single-queue execution without re-entrant recursion.

local ActionQueue = {}
ActionQueue.__index = ActionQueue

local MAX_DRAIN_STEPS = 10000

function ActionQueue.new()
    return setmetatable({
        items = {},
        pendingChoice = nil,
        _draining = false,
    }, ActionQueue)
end

-- Append action to the tail (FIFO bottom of queue).
function ActionQueue:pushBottom(action)
    assert(type(action) == "table", "action must be a table")
    self.items[#self.items + 1] = action
    return action
end

-- Prepend action to the head (LIFO top of queue — executes next).
function ActionQueue:pushTop(action)
    assert(type(action) == "table", "action must be a table")
    table.insert(self.items, 1, action)
    return action
end

-- Prepend a batch of actions preserving their relative order at the top of the queue.
function ActionQueue:pushTopBatch(actions)
    for i = #actions, 1, -1 do
        self:pushTop(actions[i])
    end
end

function ActionQueue:isEmpty()
    return #self.items == 0
end

function ActionQueue:size()
    return #self.items
end

function ActionQueue:peek()
    return self.items[1]
end

function ActionQueue:clear()
    self.items = {}
    self.pendingChoice = nil
end

-- Remove queued actions matching predicate (e.g. clearPostCombatActions on victory).
function ActionQueue:clearWhere(predicate)
    local kept = {}
    for i = 1, #self.items do
        local action = self.items[i]
        if not predicate(action) then
            kept[#kept + 1] = action
        end
    end
    self.items = kept
end

-- Suspend queue execution until resolveChoice(selection, ...) is called.
function ActionQueue:suspendForChoice(choiceSpec)
    assert(type(choiceSpec) == "table", "choiceSpec must be a table")
    assert(self.pendingChoice == nil, "cannot suspend when a choice is already pending")
    self.pendingChoice = choiceSpec
    return choiceSpec
end

function ActionQueue:isSuspended()
    return self.pendingChoice ~= nil
end

function ActionQueue:isDraining()
    return self._draining
end

function ActionQueue:getPendingChoice()
    return self.pendingChoice
end

-- Drain queued actions until empty, suspended for choice, or shouldStop() returns true.
function ActionQueue:drain(executor, shouldStop)
    assert(type(executor) == "function", "executor must be a function")
    if self._draining then
        return 0
    end
    self._draining = true
    local executed = 0
    local ok, err = pcall(function()
        while #self.items > 0 and self.pendingChoice == nil do
            if shouldStop and shouldStop() then
                break
            end
            executed = executed + 1
            assert(executed <= MAX_DRAIN_STEPS, "action queue exceeded max drain steps")
            local action = table.remove(self.items, 1)
            executor(action)
        end
    end)
    self._draining = false
    if not ok then
        error(err, 0)
    end
    return executed
end

-- Resolve the active pendingChoice and immediately resume draining remaining actions.
function ActionQueue:resolveChoice(selection, resolver, executor, shouldStop)
    local choice = self.pendingChoice
    if not choice then
        return false, "no_pending_choice"
    end
    assert(type(resolver) == "function", "resolver must be a function")
    -- Keep pendingChoice cleared only if resolver succeeds (rollback on validation rejection).
    self.pendingChoice = nil
    local ok, errOrReason = resolver(choice, selection)
    if ok == false then
        self.pendingChoice = choice
        return false, errOrReason or "invalid_choice"
    end
    if executor then
        self:drain(executor, shouldStop)
    end
    return true
end

return ActionQueue

-- Exact #949/55d6396c names for comparing frozen source expectations with the
-- current runtime. Callers keep live state and rollback comparisons unmodified.
local M={}
local relics={['Gambling Chip']='Tactical Badge',SlaversCollar='ArenaCollar'}
local potions={GamblersBrew='SwapBrew',SteroidPotion='SurgePotion'}
function M.relic(id)return relics[id] or id end
function M.potion(id)return potions[id] or id end
function M.relicIds(ids)
 local out={};for key,id in pairs(ids)do out[key]=M.relic(id)end;return out
end
function M.relicQueues(queues)
 local out={};for tier,ids in pairs(queues)do out[tier]=M.relicIds(ids)end;return out
end
function M.relicTrace(trace)
 local out={}
 for i,row in pairs(trace)do
  local copy={};for key,value in pairs(row)do copy[key]=key=='id' and M.relic(value) or value end
  out[i]=copy
 end
 return out
end
return M

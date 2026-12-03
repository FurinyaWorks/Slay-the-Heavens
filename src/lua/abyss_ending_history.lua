-- Independent source _WIN ownership. Never consume Neow's _SPIRITS history.
local M={}
local Acts=require('abyss_acts')
local roles={ironclad=true,silent=true,defect=true}
local function plain(value)return type(value)=='table'and getmetatable(value)==nil end
local function copyWins(wins)
 local result={};for role,value in pairs(wins)do result[role]=value end;return result
end
local function validSnapshot(value)
 if not plain(value)or value.version~=1 or not plain(value.wins)then return false end
 for key in pairs(value)do if key~='version'and key~='wins'then return false end end
 for role in pairs(value.wins)do if not roles[role]then return false end end
 for role in pairs(roles)do if type(value.wins[role])~='boolean'then return false end end
 return true
end
local function readProvider(owner)
 if owner.loaded then return end;owner.loaded=true
 if type(owner.reader)~='function'then return end
 local called,value=pcall(owner.reader)
 if not called then owner.readStatus='read_failed';return end
 if not validSnapshot(value)then owner.readStatus='invalid_data';return end
 owner.wins,owner.readStatus=copyWins(value.wins),'loaded'
 owner.persistence=type(owner.writer)=='function'and 'not_written'or 'read_only'
end
function M.new(provider)
 provider=plain(provider)and provider or {}
 return {wins={},ascension={},runs=setmetatable({},{__mode='k'}),reader=provider.read,writer=provider.write,
  loaded=false,readStatus='unavailable',persistence='unavailable',sessionWon=false}
end
function M.unlockedAscension(owner,role)
 return owner.ascension[role] or 0
end
function M.read(owner)
 readProvider(owner)
 local known,unlocked=true,true
 for role in pairs(roles)do
  if owner.wins[role]==nil then known=false end
  if owner.wins[role]~=true then unlocked=false end
 end
 local source=owner.readStatus=='loaded'and 'platform-history'or 'unknown'
 if owner.sessionWon then source=source=='unknown'and 'session-completed-run'or 'platform-and-session'end
 return {known=known,unlocked=unlocked,wins=copyWins(owner.wins),source=source,
  readStatus=owner.readStatus,persistence=owner.persistence}
end
local function identity(run)
 local role,data=run.character,run.data
 if type(data)=='table'then
  if data.originalV4Role~=nil or data.originalV4Rules~=nil then return nil end
  -- Historical Profile.prepare -> Run.new keeps its canonical pair in data,
  -- without run.character. Missing or conflicting metadata is not a traveler.
  local selected=data.experimentalCharacter
  if selected~=nil or data.characterId~=nil then
   if selected~=data.characterId or role~=nil and role~=selected then return nil end
   role=selected
  end
 end
 if role==nil then role='ironclad'end
 if not roles[role]then return nil end
 local profile=run.characterProfile
 if profile~=nil then
  if not plain(profile)or profile.originalV4~=nil and profile.originalV4~=false then return nil end
  if profile.id~=nil and profile.id~=role then return nil end
 end
 return role
end
local function flags(context)
 return plain(context)and type(context.seedSet)=='boolean'and type(context.isDailyRun)=='boolean'
  and type(context.isTrial)=='boolean'
end
local function standardSeed(run,context)
 return run.seedSource~='player' and not context.seedSet
end
local disabledSources={['competition-two-act']='competition-disabled'}
local function disabledState(run)
 local source=disabledSources[run.campaignProfile]
 if source then
  return {known=false,unlocked=false,wins={},source=source,
   readStatus='disabled',persistence='disabled'}
 end
end
local function register(owner,run,standard)
 owner.runs[run]={role=identity(run),character=run.character,seed=run.runSeed,
  ascension=run.ascension or 0,standard=standard}
end
function M.begin(owner,run,context)
 if not plain(run)then return nil,'invalid_ending_run'end
 local disabled=disabledState(run)
 if disabled then return disabled end
 if owner.runs[run]then return nil,'ending_run_already_registered'end
 local state=M.read(owner)
 local valid=flags(context)
 local standard=valid and standardSeed(run,context) and not context.isDailyRun and not context.isTrial
  and run.campaign==true and run.act==1 and run.phase=='map'and run.floor==1
 register(owner,run,standard)
 run.endingWinEligible=standard
 -- Existing _WIN permits seeded final-act access; only recording that win is
 -- forbidden. Daily/trial (or unknown mode flags) cannot enable the ending.
 -- release-three-act unlocks Ascension A0-A14 and records clears while keeping Act 4 locked.
 if not valid or context.isDailyRun or context.isTrial or run.campaignProfile=='release-three-act' then
  state.unlocked=false
 end
 return state
end
function M.resume(owner,run)
 if not plain(run)or run.campaign~=true or run.phase~='map'then return nil,'invalid_ending_run'end
 local disabled=disabledState(run)
 if disabled then return disabled end
 if owner.runs[run]then return nil,'ending_run_already_registered'end
 local state=M.read(owner)
 -- Older V1 saves carry no launch eligibility. Keep the run's frozen ending
 -- access while requiring recorded eligibility for a new permanent win.
 register(owner,run,run.endingWinEligible==true and run.seedSource~='player')
 state.unlocked=run.endingUnlocked==true and run.campaignProfile~='release-three-act'
 return state
end
local function terminalIdentity(run,entry)
 return run.campaign==true and run.act==3 and run.floor==51 and run.runSeed==entry.seed
  and run.character==entry.character and identity(run)==entry.role and entry.role
end
local function terminalFlow(flow,phase)
 local expected=phase=='act_transition' and 'ending_door' or 'normal_victory'
 return plain(flow)and flow.type=='event'and flow.roomKind=='ending'and flow.complete==true
  and flow.result==expected and flow.floor==51 and type(flow.id)=='string'
end
local function terminalResult(run,result)
 return run.encounterTier=='boss'and type(run.encounterId)=='string'and plain(result)
  and result.outcome=='victory'and result.encounterId==run.encounterId and not result.allEnemiesEscaped
end
local function terminalMap(map,flow,entry)
 return plain(map)and map.act==3 and map.floor==51 and map.runSeed==entry.seed
  and type(map.sourceSignature)=='string'and map.sourceSignature~=''and flow.mapSignature==map.sourceSignature
  and flow.mapSeed==entry.seed and map.currentNodeId==flow.id and plain(map.path)
  and map.path[#map.path]==flow.id and plain(map.nodes)
end
local function terminal(run,map,entry)
 local flow,result=run.nodeFlow,run.lastResult
 if not terminalIdentity(run,entry)then return false end
 if not terminalFlow(flow,run.phase)then return false end
 if not terminalResult(run,result)then return false end
 if not terminalMap(map,flow,entry)then return false end
 local matches=0
 for _,node in ipairs(map.nodes)do
  if not plain(node)then return false end
  if node.id==flow.id then
   if node.floor~=51 or node.type~='event'or node.roomKind~='ending'then return false end
   matches=matches+1
  end
 end
 return matches==1
end

local function persist(owner,role)
 if type(owner.writer)~='function'then return end
 local called,accepted=pcall(owner.writer,{version=1,wins={[role]=true}})
 owner.persistence=called and accepted==true and 'acknowledged'or 'write_failed'
end
local function advanceAscension(owner,entry)
 local role,level=entry.role,entry.ascension
 if (role=='ironclad' or role=='defect') and level<Acts.MAX_ASCENSION and level==M.unlockedAscension(owner,role) then
  owner.ascension[role]=level+1
 end
end
function M.finish(owner,run,map)
 local entry=type(run)=='table'and owner.runs[run]
 if not entry or entry.finished then return false,'unregistered_or_finished_run'end
 if run.phase~='victory' and run.phase~='act_transition'then
  if run.phase=='defeat'then entry.finished=true end
  return false,'not_victory'
 end
 if not entry.standard or run.seedSource=='player' or (run.ascension or 0)~=entry.ascension then
  return false,'ineligible_ending_win'
 end
 if not terminal(run,map,entry)then return false,'ineligible_ending_win'end
 entry.finished=true
 advanceAscension(owner,entry)
 if run.phase=='act_transition'then return true,'act3_cleared'end
 if owner.wins[entry.role]==true then return true,'already_won'end
 owner.wins[entry.role],owner.sessionWon=true,true
 persist(owner,entry.role)
 return true,owner.persistence
end
return M

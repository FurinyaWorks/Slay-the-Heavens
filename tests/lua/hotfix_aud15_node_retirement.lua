local H=dofile('tests/helpers/act2_event_ui.lua')
local function owner()
    local run,map=H.fixture('duplicator')
    local ui,get,_,_,_,panel=H.setup(run,map)
    return ui,get,panel,setmetatable({run=run,map=map,flow=run.nodeFlow},{__mode='v'})
end
local function invalid(control)
    control.alive=false
    for _,key in ipairs({'GetChild','SetVisible','SetLocalScale','GetChildren'})do
        control[key]=function()error(key..' on invalid object')end
    end
end
local raised={}
local stale={}
for round=1,10 do
    local ui,get,root,old=owner()
    local eventView=root:GetChild('eventView')
    local box=get('eventView/option1')
    local hit=box:GetChild('hit')
    local replay=ui.actions['eventView/option1'].handler
    stale[round]={replay,hit,old}
    hit:emit('down',round)
    invalid(eventView);invalid(box);invalid(hit)
    for _,name in ipairs({'up','exit','click'})do
        local ok,result=pcall(hit.emit,hit,name,round)
        if not ok then raised[#raised+1]=name..': '..tostring(result) end
        assert(not ok or not result,'dead native gesture committed')
    end
    local ok,result=pcall(replay)
    if not ok then raised[#raised+1]='action: '..tostring(result) end
    assert(not ok or not result,'dead native action committed')
    invalid(root)
    if ui.onEngineDestroy then ui:onEngineDestroy() end
end
assert(#raised==0,table.concat(raised,'\n'))
if pcall(collectgarbage,'collect') then
    collectgarbage('collect')
    for _,entry in ipairs(stale) do
        local old=entry[3]
        assert(not old.run and not old.map and not old.flow,'destroyed node action retained retired owner')
    end
end
for round,entry in ipairs(stale) do
    local replay,hit=entry[1],entry[2]
    assert(not replay())
    assert(pcall(hit.emit,hit,'up',round))
    assert(pcall(hit.emit,hit,'exit',round))
    assert(not hit:emit('click',round))
end
print('AUD15_NODE_RETIREMENT_PASS native destruction=10')

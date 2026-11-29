local H=dofile('tests/helpers/act2_event_ui.lua')
local function retireDuringReset(method,...)
 local run,map=H.fixture('duplicator')
 local ui,get,_,_,_,root=H.setup(run,map)
 local normal=get('eventView/option1'):GetChild('normal')
 local original=normal.SetVisible
 local callbacks,invalidReads=0,0
 function normal:SetVisible(visible)
  self.SetVisible=original
  original(self,visible)
  callbacks=callbacks+1
  root.alive=false
  root.GetChild=function()invalidReads=invalidReads+1;error('GetChild on destroyed root')end
  root.SetVisible=function()error('SetVisible on destroyed root')end
  ui:onEngineDestroy()
 end
 local ok,why=pcall(ui[method],ui,...)
 assert(callbacks==1 and not ui.run and not ui.map,method..': destroy callback did not run')
 assert(ok,why)
 assert(invalidReads==0,method..': read a retired native surface')
end
retireDuringReset('render')
retireDuringReset('resize',1920,1080)
retireDuringReset('setVisible',false)
print('NODE_RETIREMENT_ENTRYPOINTS_PASS')

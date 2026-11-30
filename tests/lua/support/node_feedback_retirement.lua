local H=dofile('tests/helpers/act2_event_ui.lua')
local nativeControl=H.control
H.control=function(...)
 local control=nativeControl(...)
 function control:GetChildren()
  if self.alive==false then error('GetChildren on invalid object') end
  local children={};for _,child in pairs(self.children)do children[#children+1]=child end;return children
 end
 return control
end
local function owner()
    local run,map=H.fixture('duplicator')
    local ui,get,_,_,_,panel=H.setup(run,map)
    return ui,get,panel,setmetatable({run=run,map=map,flow=run.nodeFlow},{__mode='v'})
end
local function invalid(control)
    rawset(control,'alive',false)
    for _,key in ipairs({'GetChild','SetVisible','SetLocalScale','GetChildren'})do
        control[key]=function()error(key..' on invalid object')end
    end
end


local failures=0
local function exercise(label,hook)
 local ui,get,root=owner();local box=get('eventView/option1');local hit=box:GetChild('hit')
 hit:emit('enter',1)
 local fired=false
 local function destroy(extra)
  fired=true;invalid(root);invalid(box);invalid(hit)
  if extra then invalid(extra) end
  if ui.onEngineDestroy then ui:onEngineDestroy() end
 end
 hook(box,destroy)
 local ok,why=pcall(hit.emit,hit,'exit',1)
 print('NODE_RETIREMENT '..label..' fired='..tostring(fired)..' ok='..tostring(ok)..' why='..tostring(why))
 assert(fired,'native hook did not execute: '..label)
 if not ok then failures=failures+1 end
end
exercise('frame-imageColor',function(box,destroy)
 local hover=box:GetChild('hover')
 rawset(hover,'imageColor',nil)
 setmetatable(hover,{__newindex=function(control,key,value)
  rawset(control,key,value)
  if key=='imageColor' then destroy(control) end
 end})
end)
exercise('referenceChrome-GetChild',function(box,destroy)
 local native,count=box.GetChild,0
 box.GetChild=function(control,name)
  local found=native(control,name)
  if name=='hover' then count=count+1;if count==3 then destroy(found) end end
  return found
 end
end)
exercise('neowChrome-SetVisible',function(box,destroy)
 local chrome=assert(box:GetChild('stsNeowChrome'));local show=chrome.SetVisible
 chrome.SetVisible=function(control,value)show(control,value);destroy(control)end
end)
exercise('rounded-GetChildren',function(box,destroy)
 local chrome=assert(box:GetChild('roundedButton'));local rim=assert(chrome:GetChild('rim'));local children=rim.GetChildren
 rim.GetChildren=function(control)
  local parts=children(control)
  destroy(chrome);invalid(control)
  for _,part in ipairs(parts)do
   invalid(part);rawset(part,'imageColor',nil)
   setmetatable(part,{__newindex=function(owner,key,value)
    if owner.alive==false then error(key..' on invalid object')end
    rawset(owner,key,value)
   end})
  end
  return parts
 end
end)
assert(failures==0,'late node paints wrote retired official controls: '..failures)
print('NODE_FEEDBACK_RETIREMENT_PASS')

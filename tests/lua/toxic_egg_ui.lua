local F=dofile('tests/lua/support/toxic_egg_fixture.lua')
local U=dofile('tests/lua/support/game_ui_fixture.lua');local UI=require('abyss_node_ui')
local advanceShop=dofile('tests/lua/support/shop_timeline.lua')
local function spec(list,name)for _,v in ipairs(list)do if v.name==name then return v end;local found=v.children and spec(v.children,name);if found then return found end end end
local function bind(r,m)
 local root=U.control(spec(U.Layout,'nodePanel'));local p=require('abyss_character_presentation').prepare(U.Presentation,r.data)
 local ui=UI.new(root,r,m,p,'click',nil,{cursorEvents={CursorEnter='enter',CursorExit='exit',CursorDown='down',CursorUp='up',CursorEndDrag='endDrag'},color=function(...)return{...}end,imageSource='static'})
 local function get(path)local v=root;for k in path:gmatch('[^/]+')do v=assert(v:GetChild(k),path)end;return v end
 ui:setVisible(true);return ui,get,p
end
local Display=require('abyss_card_display')
local CLOSING_PUNCT={['，']=true,['。']=true,['、']=true,['；']=true,['：']=true,['）']=true,['」']=true,['！']=true,['？']=true,['》']=true,['』']=true,['】']=true,['”']=true,['’']=true,['％']=true,['↑']=true,['↓']=true,[',']=true,['.']=true,[')']=true,[';']=true,[':']=true,['!']=true,['?']=true,['%']=true}
local OPENING_PUNCT={['（']=true,['「']=true,['《']=true,['『']=true,['【']=true,['“']=true,['‘']=true,['(']=true}
local function richChars(s)
 local out,color,i,n={},'',1,#s
 while i<=n do
  if s:byte(i)==60 then
   local stop=s:find('>',i,true)
   if stop then
    local tag=s:sub(i,stop)
    if tag=='</color>' then color='' elseif tag:find('^<color=') then color=tag end
    i=stop+1
   else out[#out+1]={'<',color};i=i+1 end
  else local ch=s:match('[%z\1-\127\194-\244][\128-\191]*',i);out[#out+1]={ch,color};i=i+#ch end
 end
 return out
end
local function assertWrappedBody(controlNode,expected,tag)
 local actual=controlNode.text
 assert(not actual:find('<[^>]*\n[^>]*>'),tag..': broken rich tag across newline')
 local opens,closes=0,0
 for _ in actual:gmatch('<color=#[0-9A-Fa-f]+>') do opens=opens+1 end
 for _ in actual:gmatch('</color>') do closes=closes+1 end
 assert(opens==closes,tag..': mismatched color tags')
 for span in actual:gmatch('<color=#[0-9A-Fa-f]+>.-</color>') do assert(not span:find('\n',1,true),tag..': newline inside color span') end
 local plain,lines,start=actual:gsub('<[^>]+>',''),{},1
 while true do
  local nl=plain:find('\n',start,true)
  lines[#lines+1]=nl and plain:sub(start,nl-1) or plain:sub(start)
  if not nl then break end
  start=nl+1
 end
 for idx,ln in ipairs(lines) do
  assert(not ln:find('^ ') and not ln:find(' $'),tag..': leading/trailing space on line '..idx)
  local first,last
  for ch in ln:gmatch('[%z\1-\127\194-\244][\128-\191]*') do if not first then first=ch end;last=ch end
  if idx>1 and first then assert(not CLOSING_PUNCT[first],tag..': orphan line-start punctuation '..first) end
  if idx<#lines and last then assert(not OPENING_PUNCT[last],tag..': trailing opening punctuation '..last) end
 end
 local a,e,ai,ei=richChars(actual),richChars(expected),1,1
 while ei<=#e do
  local ec=e[ei][1]
  if ec=='\n' then assert(ai<=#a and a[ai][1]=='\n',tag..': missing explicit newline');ai,ei=ai+1,ei+1
  elseif ec==' ' then
   while ei<#e and e[ei+1][1]==' ' do ei=ei+1 end
   if ai==1 or a[ai-1][1]=='\n' or ei==#e or e[ei+1][1]=='\n' then ei=ei+1
   else assert(ai<=#a and (a[ai][1]==' ' or a[ai][1]=='\n'),tag..': dropped inline space');ai,ei=ai+1,ei+1 end
  elseif ai<=#a and a[ai][1]=='\n' and ai>1 and a[ai-1][1]~='\n' then ai=ai+1
  else assert(ai<=#a and a[ai][1]==ec and a[ai][2]==e[ei][2],tag..': body mutated');ai,ei=ai+1,ei+1 end
 end
 assert(ai==#a+1,tag..': trailing characters in wrapped body')
 F.eq(actual,Display.wrapBody(expected,controlNode.sizeDeltaX,controlNode.fontSize))
end
do
 local r=F.Run.new(F.D,42);assert(F.Run.obtainRelic(r,'Toxic Egg 2'));F.Run.gainGold(r,1000);local m=F.enter(r,'shop');local ui,get,p=bind(r,m)
 assert(ui:press('merchant/talk'));advanceShop(ui)
 local c=r.nodeFlow.cards[3];assert(c.upgraded);assert(get('shopView/card3/name').text:find('＋',1,true))
 local def=F.definition(r,c.id);F.eq(get('shopView/card3/cost').text,tostring(def.upgrade.cost or def.cost))
 local body=Display.permanentText(p[c.id],def,c);assertWrappedBody(get('shopView/card3/description'),body,'toxic_egg_shop_card3')
 assert(ui.actions['shopView/card3'].enabled);local old=ui.actions['shopView/card3'].handler;ui:render();local before=F.C.copy(r);F.eq(old(),false);F.same(r,before)
end
do
 local r=F.Run.new(F.D,42);assert(F.Run.obtainRelic(r,'Toxic Egg 2'));assert(F.Run.obtainRelic(r,'Dream Catcher'));local m=F.enter(r,'camp');local ui,get=bind(r,m)
 assert(ui:press('campView/rest'));local reward=r.nodeFlow.restReward;local slot
 for i,id in ipairs(reward.cards)do if F.definition(r,id).type=='skill'then slot=i end end;assert(slot)
 assert(get('pickerView/card'..slot..'/name').text:find('＋',1,true));assert(ui:press('pickerView/card'..slot));assert(ui:press('confirm'))
 F.eq(r.deck[#r.deck].upgraded,true)
end
print('TOXIC_EGG_UI_PASS real NodeUI shop/rest titles cost rules, real picker acquire and stale shelf callback')

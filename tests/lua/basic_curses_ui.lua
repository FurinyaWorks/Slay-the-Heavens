package.path='src/lua/?.lua;build/lua/?.lua;'..package.path
local H=dofile('tests/lua/support/battle_action_fixture.lua')
local ids={'regret','injury','doubt','pain','decay','shame','writhe','clumsy','normality','parasite'}
local host,ui,panel,emit,tap,drain,_,root=H.setup(ids,{'raven_adept'})
local C=H.F.Combat
local s=host.run.combat
C.draw(s,10);host:refresh()
assert(#s.hand==10)
local Display=require('abyss_card_display')
local CLOSING_PUNCT={['，']=true,['。']=true,['、']=true,['；']=true,['：']=true,['）']=true,['」']=true,['！']=true,['？']=true,['》']=true,['』']=true,['】']=true,['”']=true,['’']=true,['％']=true,['↑']=true,['↓']=true,[',']=true,['.']=true,[')']=true,[';']=true,[':']=true,['!']=true,['?']=true,['%']=true}
local OPENING_PUNCT={['（']=true,['「']=true,['《']=true,['『']=true,['【']=true,['“']=true,['‘']=true,['(']=true}
local function richChars(text)
 local out,color,i,n={},'',1,#text
 while i<=n do
  if text:byte(i)==60 then
   local stop=text:find('>',i,true)
   if stop then
    local tag=text:sub(i,stop)
    if tag=='</color>' then color='' elseif tag:find('^<color=') then color=tag end
    i=stop+1
   else out[#out+1]={'<',color};i=i+1 end
  else local ch=text:match('[%z\1-\127\194-\244][\128-\191]*',i);out[#out+1]={ch,color};i=i+#ch end
 end
 return out
end
local function assertWrappedBody(actual,expected,width,font,tag)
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
 assert(actual==Display.wrapBody(expected,width,font),tag..': wrapped body diverges from Display.wrapBody')
end
for i,c in ipairs(s.hand)do
 local box=panel:GetChild('card'..i);local d=s.catalog.cards[c.cardId]
 assert(box:GetChild('name').text==d.name,c.cardId..' name')
 assert(box:GetChild('type').text=='诅咒',c.cardId..' type')
 assert(box:GetChild('cost').text=='',c.cardId..' blank cost')
 local label=box:GetChild('label')
 assertWrappedBody(label.text,d.text,label.sizeDeltaX,label.fontSize,c.cardId..' rendered text')
 local hp,energy=s.player.hp,s.energy
 tap('card'..i,1);tap('card'..i,2);drain()
 assert(s.player.hp==hp and s.energy==energy and #s.hand==10,c.cardId..' unplayable')
end
print('BASIC_CURSES_UI_PASS 10 Chinese card faces, text, type, blank costs and unplayability')

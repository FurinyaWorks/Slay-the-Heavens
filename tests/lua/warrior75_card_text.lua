-- Conservative layout budgets, not native screenshot certification.
package.path='src/lua/?.lua;build/lua/?.lua;'..package.path
local D,C,T=require('abyss_card_display'),require('abyss_combat'),require('abyss_theme')
local data,P=require('abyss_data'),require('abyss_presentation')
local s=C.new(data,{deck={},enemies={'raven_adept'},seed=1})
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
local function assertWrappedBody(actual,expected,tag)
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
  else assert(ai<=#a and a[ai][1]==ec and a[ai][2]==e[ei][2],tag..': body was truncated or mutated');ai,ei=ai+1,ei+1 end
 end
 assert(ai==#a+1,tag..': trailing characters in wrapped body')
end
local n=0
for _,definition in ipairs(data.cards.cards)do
 for _,up in ipairs({false,true})do
  local display=P[definition.id]
  local title,font,fits=D.title(display.name,up)
  assert(fits,'title does not fit: '..definition.id)
  assert(title:gsub('\n',' ')==display.name..(up and '＋' or ''),'title lost or renamed characters')
  assert(font>=T.font.minimum and font<=T.font.cardName)
  for _,buff in ipairs({0,999})do
   local c={uid=1,cardId=definition.id,upgraded=up};s.hand={c};s.player.block=999
   s.player.statuses={strength=buff,dexterity=buff,weak=buff>0 and 1 or nil,frail=buff>0 and 1 or nil}
   local card=C.cardDefinition(s,c);local live=up and display.upgradeCombatText or display.combatText
   local text=up and display.upgradeText or display.text
   if live then text=D.format(live,card,C.cardPreview(s,c,1),T.color)end
   if definition.id=='body_slam' then text=text..'（当前 1498 点）' end
   local body={};assert(D.writeBody(body,text),'body does not fit: '..definition.id..(up and '+' or '')..' '..text)
   assertWrappedBody(body.text,text,definition.id..(up and '+' or ''));assert(body.fontSize>=T.font.minimum)
  end
  n=n+1
 end
end
-- The validated catalog owns the roster, including newly registered curses.
-- Every current definition above is checked in both upgrade states.
assert(n>0 and n==2*#data.cards.cards)
print('Card text: '..n..' class/status/curse variants retain full names and text at approved font bounds; native visual verification still required.')

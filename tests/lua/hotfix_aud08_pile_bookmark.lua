local F=dofile('tests/lua/support/game_ui_fixture.lua')
local factory=F.deckBrowser()
local create=factory.create
local faces=0
function factory.create(parent,part)
    if not part then faces=faces+1 end
    return create(parent,part)
end
local host,root=F.fixture(nil,nil,nil,nil,nil,nil,nil,nil,factory)
assert(F.start(host))
assert(host.mapUI:choose(F.Nodes.available(host.run,host.map)[1].id))
local deck=host.deckUI
local function ready()
    for _=1,40 do
        if not deck.pendingGrid then return end
        host:update(1/60)
    end
    error('pile preparation stalled')
end
local function openPile()
    assert(root:GetChild('battlePanel'):GetChild('drawIcon'):GetChild('hit').click())
    ready()
end
local old=setmetatable({host.run.combat},{__mode='v'})
for i=1,75 do old[1].draw[i]={cardId='defend',uid=100+i} end
openPile()
assert(deck:stepPage(1))
ready()
local firstFaces=faces
for _=1,3 do
    assert(host:closeDeck())
    openPile()
    assert(deck.pageIndex==2,'same battle failed to restore its page')
    assert(deck:stepPage(1));ready()
    assert(deck:stepPage(-1));ready()
end
assert(firstFaces>0 and faces==firstFaces,'75-card reopen or page turn allocated another face')
assert(host:closeDeck())
host.run.combat=F.Combat.new(F.Data,{deck={'defend'},enemies={'raven_adept'}})
host:refresh()
-- Native Lua can directly observe collection. The portable suite also checks
-- the visible bookmark behavior and the native-control budget on each runtime.
if pcall(collectgarbage,'collect') then
    collectgarbage('collect')
    print('AUD08 previous battle reachable '..tostring(old[1]~=nil))
    assert(not old[1],'closed pile retained the previous battle')
else
    local bookmark=deck.savedPage
    local mode=bookmark and getmetatable(bookmark)
    assert(not bookmark or bookmark.battle~=old[1] or mode and mode.__mode:find('v'),
        'closed pile has a strong bookmark reference to the previous battle')
end
openPile()
assert(deck.pageIndex==1,'new battle inherited the old page')
print('AUD08_PILE_BOOKMARK_PASS faces='..faces..' repeatedNewFaces='..(faces-firstFaces))

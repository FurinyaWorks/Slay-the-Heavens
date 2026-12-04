-- Force the long-text fallback after a partial native material allocation.
local Host=dofile('tests/helpers/act2_event_ui.lua')
local CardDisplay=require('abyss_card_display')
local Materials=require('abyss_node_ui_materials')
local Theme=require('abyss_theme')
local fallbackText='备用卡面全文'
local defaultFitter=CardDisplay.newTextFitter
function CardDisplay.newTextFitter()
    local fit=defaultFitter()
    return function(text,font,width,height,...)
        if text==fallbackText then return font,height>Theme.layout.card.longTextBox[2] end
        return fit(text,font,width,height,...)
    end
end
function CardDisplay.permanentText() return fallbackText end

local created,destroyed=0,0
local parts={{role='stsReferenceBack'},{role='stsReferenceChrome'}}
local run,map=Host.fixture('match_game')
local ui,get,shown,click=Host.setup(run,map,{
    nodeCardMaterials=function(released)
        return Materials.new({
            readOnlyParts=function() return 'A',parts end,
            createReadOnlyPart=function(parent,part)
                if part.role=='stsReferenceChrome' then return nil end
                local native=Host.control({name='partialMaterial'},parent)
                parent.children[native.name]=native
                created=created+1
                return native
            end,
            destroy=function(native)
                native.parent.children[native.name]=nil
                native.alive=false
                destroyed=destroyed+1
            end,
        },released)
    end,
})
assert(click('eventView/option1'))
assert(click('eventView/option1'))
local card='pickerView/forgeGrid/card1'
assert(shown(card..'/matchBack') and created==0)
assert(click(card))
assert(created>0 and created==destroyed)
assert(not shown(card..'/matchBack'))
assert(get(card..'/name').text~='')
assert(get(card..'/description').text==fallbackText)
assert(get(card..'/description').size[2]>Theme.layout.card.longTextBox[2])
local attack=get(card..'/skin/attack')
assert(attack.visible==false and attack.y~=nil)
ui:setVisible(false)
assert(#get(card..'/stsReferenceBack'):GetChildren()==0)
assert(#get(card..'/stsReferenceChrome'):GetChildren()==0)
print('MATCH_QUALITY_FALLBACK_PASS')

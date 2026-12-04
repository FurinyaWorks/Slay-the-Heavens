local NavigationView=require('abyss_game_ui_navigation_view')
local M={}
function M.new(self,platform,runMenu,canViewRoute,official)
    local materials=platform.runMenuMaterial
    local function wanted()return self.exitOpen==true and self.menuOpen==true end
    if materials then
        local covered=platform.pointerBlocked
        platform.pointerBlocked=function()
            return materials:blocked(wanted()) or covered and covered()
        end
    end
    local function paint()
        NavigationView.runMenu(self,runMenu,canViewRoute(),self.visualQuality)
    end
    local function canDismiss()
        return wanted() and (runMenu.visible or materials and materials:blocked())
    end
    local backKey=official and platform.keyEvents and platform.keyEvents.KeyboardCraftspersonKey42Down
    local menuKeyListener=backKey and runMenu.AddKeyEventListener
    if menuKeyListener then
        runMenu:AddKeyEventListener(backKey,function()
            return not self.disabled and canDismiss() and self:closeExit() or false
        end)
    end
    return function()
        local show=wanted()
        if materials then
            if materials:present(show,paint)==false then return false end
        else
            runMenu:SetVisible(show)
            paint()
        end
        if materials and self.disabled then return false end
        if menuKeyListener and runMenu.disableKeyEventPassthrough~=canDismiss() then
            runMenu.disableKeyEventPassthrough=canDismiss() or false
        end
        if runMenu.visible then runMenu:SetAsLastSibling() end
    end
end
return M

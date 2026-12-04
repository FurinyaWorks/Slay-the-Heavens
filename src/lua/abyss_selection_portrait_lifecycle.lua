local M={}
local retrySeconds=.25
local selectionRows={selection=true,avatar=true,cardFan=true,selectScene=true}

function M.new(rows,theme,current,hasPending)
    local self={confirmDestroy=theme.presentationProfile=='official-assets-first' and theme.qualityMaterials==true}
    local retireAfter,battleIntent,selectionIntent,selectionAfter

    local function available(token)
        return current(token) and not hasPending()
    end

    local function superseded(row,token)
        if not current(token) then return true end
        if not hasPending() then return false end
        -- A queued refresh for the same role must still publish the selected artwork.
        row.active=false;self.active=nil
        row.adapter:pause()
        return true
    end

    local function show(row,token)
        row.active=true
        local phase=row.adapter:status().phase
        if phase=='failed' or phase=='release_failed' then
            local released=row.adapter:release()
            if superseded(row,token) then return end
            if not released then
                row.active,self.active=false,nil
                return false
            end
        end
        if row.adapter:begin(true) and not superseded(row,token) then row.adapter:present(true) end
    end

    local function select(wanted,token)
        local previous=self.active
        if wanted==previous then return end
        self.active=nil
        if previous then
            previous.active=false
            previous.adapter:pause()
        end
        if not wanted or not available(token) then return end
        if theme.qualityMaterials and self.resident and self.resident~=wanted then
            local released=self.resident.adapter:release()
            if not available(token) then return end
            if not released then return false end
        end
        self.resident,self.active=wanted,wanted
        return show(wanted,token)
    end

    local function retire(token)
        local clean=true
        for _,row in ipairs(rows)do
            if not available(token) then return end
            if selectionRows[row.name] and row.adapter:status().owned>0 then
                clean=row.adapter:release() and clean
            end
        end
        if not available(token) then return end
        if clean then self.resident,retireAfter=nil,false
        else retireAfter=retrySeconds end
    end

    function self.prepare(wanted,wantsBattle,token,...)
        local selected=select(wanted,token)
        selectionIntent=nil
        if self.confirmDestroy and selected==false and available(token) then
            selectionIntent,selectionAfter={...},retrySeconds
        end
        battleIntent=nil
        if self.confirmDestroy and wantsBattle then
            if not available(token) then return false end
            -- The projection runs behind the opaque departure cover. Its previous
            -- selection page can still be published until battle preparation ends.
            if retireAfter==nil then retire(token) end
            if retireAfter~=false then
                if available(token) then battleIntent={...} end
                return false
            end
        end
        return current(token)
    end

    function self.retireWhenHidden(mode,characterOpen,retainedCharacter,wantsBattle,token)
        if not theme.qualityMaterials or self.confirmDestroy and wantsBattle then return end
        if mode=='menu' or characterOpen or retainedCharacter then retireAfter=nil
        elseif retireAfter==nil then retire(token) end
    end

    function self.waitingForBattle(mode)
        return mode=='battle' and battleIntent~=nil
    end

    function self.advance(dt,token)
        if type(dt)~='number' or dt<=0 then return end
        if retireAfter then
            retireAfter=retireAfter-dt
            if retireAfter<=0 then retire(token) end
            if retireAfter==false and available(token) then
                local intent=battleIntent
                battleIntent=nil
                if intent then return intent end
            end
        end
        if selectionIntent then
            selectionAfter=selectionAfter-dt
            if selectionAfter<=0 and available(token) then
                local intent=selectionIntent
                selectionIntent=nil
                return intent
            end
        end
    end

    function self.stop()
        self.active,retireAfter,battleIntent,selectionIntent=nil,nil,nil,nil
    end

    return self
end
return M

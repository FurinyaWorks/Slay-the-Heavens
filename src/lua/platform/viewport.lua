-- Clean safe-area & aspect scaling for Project Reborn (1280x720 reference, PC & mobile).
-- Pure math module; zero external dependencies, zero lazy require().

local Viewport = {}

Viewport.REF_WIDTH = 1280
Viewport.REF_HEIGHT = 720
Viewport.MOBILE_SAFE_X = 44
Viewport.MOBILE_SAFE_Y = 24
Viewport.PC_SAFE_X = 16
Viewport.PC_SAFE_Y = 16
Viewport.MOBILE_BLEED_X = 96

local function isFinite(n)
    return type(n) == "number" and n == n and math.abs(n) < math.huge
end

function Viewport.scale(width, height)
    assert(isFinite(width) and width > 0, "invalid canvas width")
    assert(isFinite(height) and height > 0, "invalid canvas height")
    return math.min(width / Viewport.REF_WIDTH, height / Viewport.REF_HEIGHT)
end

function Viewport.measure(width, height, isMobile)
    local scale = Viewport.scale(width, height)
    local logicalW = width / scale
    local logicalH = height / scale
    local mobile = isMobile == true
    local safeX = mobile and Viewport.MOBILE_SAFE_X or Viewport.PC_SAFE_X
    local safeY = mobile and Viewport.MOBILE_SAFE_Y or Viewport.PC_SAFE_Y
    local aspect = width / height
    local refAspect = Viewport.REF_WIDTH / Viewport.REF_HEIGHT
    local bleed = (mobile and aspect >= refAspect - 1e-6) and (Viewport.MOBILE_BLEED_X / scale) or 0

    return {
        scale = scale,
        width = width,
        height = height,
        logicalW = logicalW,
        logicalH = logicalH,
        isMobile = mobile,
        safeLeft = safeX,
        safeRight = safeX,
        safeTop = safeY,
        safeBottom = safeY,
        inputRect = { 0, 0, logicalW, logicalH },
        visualRect = { 0, 0, logicalW + bleed, logicalH },
    }
end

-- Converts lower-left canvas pointer coordinates into centered 1280x720 stage space.
function Viewport.toStage(x, y, width, height)
    local validX = isFinite(x)
    local validY = isFinite(y)
    local scale = Viewport.scale(width, height)
    local sx = validX and ((x - width / 2) / scale) or nil
    local sy = validY and ((y - height / 2) / scale) or nil
    return sx, sy
end

function Viewport.apply(root, width, height, isMobile, projector)
    assert(root ~= nil, "Viewport.apply requires root control")
    local frame = Viewport.measure(width, height, isMobile)
    local stage = projector and projector:child(root, "stage") or root:GetChild("stage")
    assert(stage ~= nil, "missing stage control")

    if projector then
        projector:setScale(stage, frame.scale, frame.scale, 1)
        projector:setSize(stage, frame.logicalW, frame.logicalH)
    else
        stage:SetLocalScale(frame.scale, frame.scale, 1)
        stage:SetSizeDelta(frame.logicalW, frame.logicalH)
    end
    return stage, frame
end

return Viewport

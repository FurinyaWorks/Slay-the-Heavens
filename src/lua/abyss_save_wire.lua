-- Canonical, length-prefixed records. Non-printable bytes are escaped for transport
-- through native text slots, including control bytes and UTF-8.
local M = {}
local function number(value)
    assert(value == value and math.abs(value) < math.huge)
    return string.format('%.17g', value)
end

local function keys(value)
    assert(getmetatable(value) == nil)
    local ordered = {}
    for key in pairs(value) do
        assert(type(key) == 'string' or type(key) == 'number')
        ordered[#ordered + 1] = key
    end
    table.sort(ordered, function(a, b)
        if type(a) == type(b) then return a < b end
        return type(a) < type(b)
    end)
    return ordered
end

local function encode(value, out, depth)
    assert(depth <= 24)
    local kind = type(value)
    if kind == 'table' then
        local ordered = keys(value)
        out[#out + 1] = 't' .. #ordered .. ':'
        for _, key in ipairs(ordered) do
            encode(key, out, depth + 1)
            encode(value[key], out, depth + 1)
        end
        return
    end
    if kind == 'boolean' then
        out[#out + 1] = value and 'y' or 'n'
        return
    end
    assert(kind == 'string' or kind == 'number')
    local body
    if kind == 'number' then
        body = number(value)
        kind = 'd'
    else
        body = value:gsub('.', function(c)
            if c ~= '%' and c:byte() >= 32 and c:byte() <= 126 then return c end
            return string.format('%%%02x', c:byte())
        end)
        kind = 's'
    end
    out[#out + 1] = kind .. #body .. ':' .. body
end

function M.encode(value)
    local out = {}
    encode(value, out, 0)
    return table.concat(out)
end

local function read(body, pos, depth)
    assert(depth <= 24)
    local tag = body:sub(pos, pos)
    if tag == 'y' or tag == 'n' then return tag == 'y', pos + 1 end
    local first, last, digits = body:find('^(%d+):', pos + 1)
    assert(first and #digits <= 6)
    local size = tonumber(digits)
    pos = last + 1
    assert(size <= #body - pos + 1)
    if tag == 't' then
        local value = {}
        for _ = 1, size do
            local key
            key, pos = read(body, pos, depth + 1)
            assert(type(key) == 'string' or type(key) == 'number')
            assert(value[key] == nil)
            value[key], pos = read(body, pos, depth + 1)
        end
        return value, pos
    end
    local raw = body:sub(pos, pos + size - 1)
    if tag == 's' then
        return (raw:gsub('%%(%x%x)', function(hex) return string.char(tonumber(hex, 16)) end)), pos + size
    end
    assert(tag == 'd')
    local value = tonumber(raw)
    assert(value and number(value) == raw)
    return value, pos + size
end

function M.decode(body)
    assert(type(body) == 'string' and #body <= 262144)
    local value, pos = read(body, 1, 0)
    assert(pos == #body + 1 and M.encode(value) == body)
    return value
end

function M.checksum(body)
    -- FNV-1a with 16-bit limbs, exact on Fengari and native Lua.
    local hi, lo = 33052, 40389
    for i = 1, #body do
        lo = lo ~ body:byte(i)
        local product = lo * 403
        hi = (hi * 403 + lo * 256 + math.floor(product / 65536)) % 65536
        lo = product % 65536
    end
    return string.format('%04x%04x', hi, lo)
end

return M

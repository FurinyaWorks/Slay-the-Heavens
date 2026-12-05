-- Exact STS1 XorShift128+ (libGDX RandomXS128 + STS Random wrapper)
-- Bit-for-bit parity with baseline abyss_randomxs128.lua & abyss_sts_random.lua.
-- Pure Lua 5.3 limb arithmetic (4x16-bit limbs): safe across Fengari & native Lua.

local Rng = {}
Rng.__index = Rng

local floor = math.floor
local B = 65536.0
local MIN_INT32 = -2147483648.0
local MAX_INT32 = 2147483647.0
local MAX_FLOAT = (2.0 - 2.0 ^ -23) * 2.0 ^ 127

local function word(a, b, c, d)
    return { a or 0, b or 0, c or 0, d or 0 }
end

local function copyWord(a)
    return { a[1], a[2], a[3], a[4] }
end

local function add64(a, b)
    local r, c = word(), 0
    for i = 1, 4 do
        local n = a[i] + b[i] + c
        r[i] = n % B
        c = floor(n / B)
    end
    return r
end

local function mul64(a, b)
    local r, c = word(), 0.0
    for i = 1, 4 do
        local n = c
        for j = 1, i do
            n = n + (a[j] / 1.0) * b[i - j + 1]
        end
        r[i] = n % B
        c = floor(n / B)
    end
    return r
end

local function xor16(x, y)
    local n, p = 0, 1
    for _ = 1, 16 do
        if x % 2 ~= y % 2 then
            n = n + p
        end
        x = floor(x / 2)
        y = floor(y / 2)
        p = p * 2
    end
    return n
end

local function xor64(a, b)
    return {
        xor16(a[1], b[1]),
        xor16(a[2], b[2]),
        xor16(a[3], b[3]),
        xor16(a[4], b[4]),
    }
end

local function shift64(a, k, left)
    local r = word()
    local q = floor(k / 16)
    local p = 2.0 ^ (k % 16)
    for i = 1, 4 do
        if left then
            local j = i - q
            if j >= 1 then
                r[i] = ((a[j] * p) % B) + (j > 1 and floor(a[j - 1] * p / B) or 0)
            end
        else
            local j = i + q
            if j <= 4 then
                r[i] = floor(a[j] / p) + (j < 4 and (a[j + 1] % p) * (B / p) or 0)
            end
        end
    end
    return r
end

local function toHex(a)
    return string.format("%04x%04x%04x%04x", a[4], a[3], a[2], a[1])
end

local function parseHex(h)
    assert(type(h) == "string" and #h == 16 and h:match("^[0-9a-f]+$"), "invalid uint64 hex")
    local a = word()
    for i = 1, 4 do
        a[i] = tonumber(h:sub(17 - i * 4, 20 - i * 4), 16)
    end
    return a
end

local MIX_C1 = parseHex("ff51afd7ed558ccd")
local MIX_C2 = parseHex("c4ceb9fe1a85ec53")

local function murmurHash3(a)
    a = mul64(xor64(a, shift64(a, 33, false)), MIX_C1)
    a = mul64(xor64(a, shift64(a, 33, false)), MIX_C2)
    return xor64(a, shift64(a, 33, false))
end

local function isInt32(n)
    return type(n) == "number" and n >= MIN_INT32 and n <= MAX_INT32 and n == floor(n)
end

-- IEEE-754 binary32 rounding (nearest/even), matching abyss_sts_random.lua.
function Rng.float32(value)
    if value == 0 then
        return value / 1.0
    end
    local sign = value < 0 and -1.0 or 1.0
    local absolute = value * sign
    local significand, unit
    if absolute < 2.0 ^ -126 then
        significand = absolute * 2.0 ^ 149
        unit = 2.0 ^ -149
    else
        local scaled, power = absolute, 1.0
        while scaled >= 2.0 do
            scaled = scaled / 2.0
            power = power * 2.0
        end
        while scaled < 1.0 do
            scaled = scaled * 2.0
            power = power / 2.0
        end
        significand = scaled * 8388608.0
        unit = power / 8388608.0
    end
    local rounded = floor(significand)
    local remainder = significand - rounded
    if remainder > 0.5 or (remainder == 0.5 and rounded % 2 ~= 0) then
        rounded = rounded + 1
    end
    local result = rounded * unit
    if result > MAX_FLOAT then
        return sign * math.huge
    end
    return sign * result
end

-- Normalize a safe integer or signed64 decimal string into canonical signed64 string.
function Rng.normalizeSeed(seed)
    if seed == nil then
        seed = 1
    end
    if type(seed) == "number" then
        assert(seed == seed and math.abs(seed) <= 9007199254740991 and seed % 1 == 0,
            "seed must be a finite safe integer or signed64 string")
        seed = seed == 0 and "0" or string.format("%.0f", seed)
    end
    assert(type(seed) == "string" and #seed <= 20, "seed must be a signed decimal string")
    local negative = seed:sub(1, 1) == "-"
    local digits = negative and seed:sub(2) or seed
    assert(digits == "0" or digits:match("^[1-9][0-9]*$"), "noncanonical seed")
    assert(not (negative and digits == "0"), "noncanonical negative zero")
    local limit = negative and "9223372036854775808" or "9223372036854775807"
    assert(#digits < #limit or (#digits == #limit and digits <= limit), "seed outside signed64")
    return seed
end

-- Convert alphanumeric player seed text to canonical decimal seed.
function Rng.playerSeed(raw)
    assert(type(raw) == "string", "player seed must be text")
    local code = raw:match("^%s*(.-)%s*$"):upper()
    assert(#code > 0 and #code <= 32 and code:match("^[A-Z0-9]+$"), "invalid player seed")
    local left, right = 0, 1
    for i = 1, #code do
        local byte = code:byte(i)
        left = (left * 131 + byte) % 16777213
        right = (right * 137 + byte) % 16777199
    end
    return string.format("%.0f", left * 16777216.0 + right), code
end

local function incrementSeedString(seed)
    if seed == "9223372036854775807" then
        return "-9223372036854775808"
    end
    local negative = seed:sub(1, 1) == "-"
    local digits = negative and seed:sub(2) or seed
    local result, carry = {}, 1
    for i = #digits, 1, -1 do
        local value = tonumber(digits:sub(i, i)) + (negative and -carry or carry)
        if value < 0 then
            value, carry = 9, 1
        elseif value > 9 then
            value, carry = 0, 1
        else
            carry = 0
        end
        result[i] = tostring(value)
    end
    local value = table.concat(result)
    if not negative and carry == 1 then
        value = "1" .. value
    end
    value = value:gsub("^0+", "")
    if value == "" then
        return "0"
    end
    return negative and ("-" .. value) or value
end

-- Exact signed64 addition (Java long wrap semantics) for floor/act offsets.
function Rng.seedAdd(seed, offset)
    assert(type(offset) == "number" and offset % 1 == 0 and offset >= 0 and offset <= 1200, "invalid seed offset")
    local current = Rng.normalizeSeed(seed)
    for _ = 1, offset do
        current = incrementSeedString(current)
    end
    return current
end

local function seedToInitialWords(seed)
    local normalized = Rng.normalizeSeed(seed)
    local negative = normalized:sub(1, 1) == "-"
    local digits = negative and normalized:sub(2) or normalized
    local a = word()
    for i = 1, #digits do
        a = add64(mul64(a, word(10)), word(tonumber(digits:sub(i, i))))
    end
    if negative then
        for i = 1, 4 do
            a[i] = 65535 - a[i]
        end
        a = add64(a, word(1))
    end
    if digits == "0" then
        a = word(0, 0, 0, 32768)
    end
    local s0 = murmurHash3(a)
    local s1 = murmurHash3(s0)
    return s0, s1, normalized
end

local function advanceCounter(s)
    if s.counter == MAX_INT32 then
        s.counter = MIN_INT32
    else
        s.counter = s.counter + 1
    end
end

local function nextRaw64(s)
    local old = copyWord(s.b)
    local t = xor64(s.a, shift64(s.a, 23, true))
    local nextWord = xor64(xor64(t, old), xor64(shift64(t, 17, false), shift64(old, 26, false)))
    local result = add64(nextWord, old)
    s.a = old
    s.b = nextWord
    return result
end

local function nextIntUnchecked(s, bound)
    assert(type(bound) == "number" and bound >= 1 and bound <= MAX_INT32 and bound == floor(bound), "invalid bound")
    while true do
        local bits = shift64(nextRaw64(s), 1, false)
        local value = 0.0
        for i = 4, 1, -1 do
            value = (value * B + bits[i]) % bound
        end
        local extra = bound - 1 - value
        local sum = add64(bits, word(extra % B, floor(extra / B)))
        if sum[4] < 32768 then
            return value
        end
    end
end

local function nextFloatUnchecked(s)
    local n = nextRaw64(s)
    local uint24 = n[4] * 256 + floor(n[3] / 256)
    return uint24 / 16777216.0
end

function Rng.new(seed, counter)
    local s0, s1, normalized = seedToInitialWords(seed)
    local instance = setmetatable({
        seed = normalized,
        a = s0,
        b = s1,
        counter = 0,
    }, Rng)
    if counter ~= nil then
        assert(isInt32(counter) and counter >= 0 and counter <= 100000, "invalid replay counter")
        for _ = 1, counter do
            instance:randomInt(999)
        end
    end
    return instance
end

Rng.fromSeed = Rng.new

function Rng.atCounter(seed, counter)
    return Rng.new(seed, counter)
end

function Rng.snapshot(s)
    return {
        words = { toHex(s.a), toHex(s.b) },
        counter = s.counter,
        seed = s.seed,
    }
end

function Rng.restore(snap)
    assert(type(snap) == "table" and type(snap.words) == "table", "invalid rng snapshot")
    assert(isInt32(snap.counter), "invalid signed32 counter")
    return setmetatable({
        seed = snap.seed,
        a = parseHex(snap.words[1]),
        b = parseHex(snap.words[2]),
        counter = snap.counter,
    }, Rng)
end

function Rng.clone(s)
    return setmetatable({
        seed = s.seed,
        a = copyWord(s.a),
        b = copyWord(s.b),
        counter = s.counter,
    }, Rng)
end

-- Legacy 16-bit LCG adapter matching baseline abyss_enemy_random.lua for explicit replay battles.
function Rng.newLegacy(seed)
    local n = tonumber(seed) or 1
    return setmetatable({
        _legacy = true,
        seed = floor(n) % 65536,
        counter = 0,
    }, Rng)
end

local function legacyNext(s, maximum)
    assert(type(maximum) == "number" and maximum >= 1 and maximum % 1 == 0, "invalid random range")
    s.counter = s.counter + 1
    s.seed = (s.seed * 25173 + 13849) % 65536
    return s.seed % maximum + 1
end

-- Raw RandomXS128.nextInt(bound) without advancing STS wrapper counter (used by map room pool shuffle).
function Rng.nextIntRaw(s, bound)
    if s._legacy then
        return legacyNext(s, bound) - 1
    end
    return nextIntUnchecked(s, bound)
end

-- Exact 64-bit randomLong as 16-char lowercase hex string (matches abyss_sts_random.randomLongHex).
function Rng.randomLong(s)
    advanceCounter(s)
    return toHex(nextRaw64(s))
end

Rng.randomLongHex = Rng.randomLong

-- Inclusive [0, maximum] matching STS Random.random(int range).
function Rng.randomInt(s, maximum)
    assert(isInt32(maximum) and maximum >= 0 and maximum < MAX_INT32, "invalid randomInt bound")
    if s._legacy then
        return legacyNext(s, maximum + 1) - 1
    end
    advanceCounter(s)
    return nextIntUnchecked(s, maximum + 1)
end

-- Inclusive [minimum, maximum] matching STS Random.random(int start, int end).
function Rng.randomIntBetween(s, minimum, maximum)
    assert(isInt32(minimum) and isInt32(maximum), "invalid randomIntBetween bounds")
    local span = maximum / 1.0 - minimum
    assert(span >= 0 and span < MAX_INT32, "invalid randomIntBetween span")
    if s._legacy then
        return minimum / 1.0 + legacyNext(s, span + 1) - 1
    end
    advanceCounter(s)
    return minimum / 1.0 + nextIntUnchecked(s, span + 1)
end

-- Polymorphic STS Random.random():
--   random()           -> float in [0, 1)
--   random(max)        -> int in [0, max]
--   random(min, max)   -> int in [min, max]
function Rng.random(s, a, b)
    if a == nil then
        return Rng.randomFloat(s)
    elseif b == nil then
        return Rng.randomInt(s, a)
    else
        return Rng.randomIntBetween(s, a, b)
    end
end

-- Boolean draw: without chance uses nextLong LSB; with chance uses nextFloat < chance.
function Rng.randomBoolean(s, chance)
    if s._legacy then
        if chance == nil then
            return legacyNext(s, 2) == 2
        end
        assert(type(chance) == "number" and chance >= 0 and chance <= 1, "invalid probability")
        return ((legacyNext(s, 65536) - 1) / 65536) < chance
    end
    advanceCounter(s)
    if chance == nil then
        local hex = toHex(nextRaw64(s))
        return tonumber(hex:sub(16, 16), 16) % 2 == 1
    end
    assert(type(chance) == "number" and chance >= 0 and chance <= 1, "invalid probability")
    return nextFloatUnchecked(s) < chance
end

-- Float draw:
--   randomFloat()            -> [0, 1)
--   randomFloat(range)       -> float32(nextFloat * range)
--   randomFloat(min, max)    -> float32(min + float32(nextFloat * float32(max - min)))
function Rng.randomFloat(s, a, b)
    if s._legacy then
        local u = (legacyNext(s, 65536) - 1) / 65536
        if a == nil then
            return u
        elseif b == nil then
            return u * a
        else
            return a + u * (b - a)
        end
    end
    advanceCounter(s)
    local u = nextFloatUnchecked(s)
    if a == nil then
        return u
    elseif b == nil then
        return Rng.float32(u * a)
    else
        local span = Rng.float32(b / 1.0 - a)
        return Rng.float32(a / 1.0 + Rng.float32(u * span))
    end
end

-- java.util.Random 48-bit LCG + Collections.shuffle seeded by randomLong().
function Rng.shuffle(s, list)
    local h = Rng.randomLong(s)
    local limbs = {
        tonumber(h:sub(13, 16), 16),
        tonumber(h:sub(9, 12), 16),
        tonumber(h:sub(5, 8), 16),
    }
    local multiplier = { 58989, 57068, 5 } -- 0x0005deece66d
    for i = 1, 3 do
        limbs[i] = xor16(limbs[i], multiplier[i])
    end
    local function bits31()
        local nextLimbs, carry = {}, 11.0
        for i = 1, 3 do
            local value = carry
            for j = 1, i do
                value = value + (limbs[j] / 1.0) * multiplier[i - j + 1]
            end
            nextLimbs[i] = value % 65536
            carry = floor(value / 65536)
        end
        limbs = nextLimbs
        return floor((limbs[3] * 4294967296.0 + limbs[2] * 65536.0 + limbs[1]) / 131072.0)
    end
    local function index(bound)
        assert(bound >= 1 and bound <= 65536, "unsupported shuffle size")
        local power = bound
        while power > 1 and power % 2 == 0 do
            power = power / 2
        end
        if power == 1 then
            return floor((bound / 1.0) * bits31() / 2147483648.0)
        end
        while true do
            local bits = bits31()
            local value = bits % bound
            if bits - value + (bound - 1) < 2147483648.0 then
                return value
            end
        end
    end
    for i = #list, 2, -1 do
        local j = index(i) + 1
        list[i], list[j] = list[j], list[i]
    end
    return list
end

-- Fork independent STS1 RNG streams from a run seed (optionally offset by floor).
function Rng.forkStreams(seed, floorOffset)
    local base = Rng.normalizeSeed(seed)
    local floorSeed = floorOffset and Rng.seedAdd(base, floorOffset) or base
    return {
        seed = base,
        floorSeed = floorSeed,
        monsterRng = Rng.new(base),
        mapRng = Rng.new(base),
        eventRng = Rng.new(base),
        merchantRng = Rng.new(base),
        cardRng = Rng.new(base),
        treasureRng = Rng.new(base),
        relicRng = Rng.new(base),
        potionRng = Rng.new(base),
        monsterHpRng = Rng.new(floorSeed),
        aiRng = Rng.new(floorSeed),
        shuffleRng = Rng.new(floorSeed),
        cardRandomRng = Rng.new(floorSeed),
        miscRng = Rng.new(floorSeed),
    }
end

return Rng

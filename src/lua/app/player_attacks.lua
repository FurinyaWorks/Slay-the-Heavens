-- The presented family follows the resolved card instance or damage producer.
-- Every authored attack has an explicit entry, including class-neutral cards.
local Attacks = {}
local families = {
    strike = "slash", anger = "slash", clash = "slash", wild_strike = "slash", sever_soul = "slash",
    bash = "heavy", heavy_blade = "heavy", carnage = "heavy", bludgeon = "heavy", perfected_strike = "heavy",
    body_slam = "blunt", clothesline = "blunt", headbutt = "blunt", pommel_strike = "blunt",
    dropkick = "blunt", pummel = "blunt", uppercut = "blunt",
    cleave = "geo", iron_wave = "geo", rampage = "geo",
    blood_for_blood = "pierce", reckless_charge = "pierce", hemokinesis = "projectile",
    sword_boomerang = "crescent", twin_strike = "crescent",
    thunderclap = "burst", searing_blow = "burst", fiend_fire = "burst",
    whirlwind = "wide", immolate = "wide", reaper = "bite", feed = "bite",
    swift_strike = "slash", flash_of_steel = "pierce", dramatic_entrance = "wide",
    mind_blast = "projectile", hand_of_greed = "blunt", bite = "bite", ritual_dagger = "pierce",
-- @FEATURE_START:ineffaCharacter
    strike_blue = "pierce", cold_snap = "frost", ball_lightning = "lightning", sweeping_beam = "wide",
    beam_cell = "projectile", barrage = "projectile", compile_driver = "lightning",
    go_for_the_eyes = "pierce", core_surge = "lightning", hyperbeam = "wide", ftl = "pierce",
    claw = "slash", streamline = "pierce", blizzard = "frost", doom_and_gloom = "dark",
    lock_on = "projectile", melter = "burst", rip_and_tear = "crescent", sunder = "heavy",
    meteor_strike = "burst", thunder_strike = "lightning", rebound = "projectile",
    scrape = "slash", all_for_one = "lightning",
-- @FEATURE_END:ineffaCharacter
}
local triggers = {
    fire_potion = "burst", explosive_potion = "wide",
    thorns = "pierce", flame_barrier = "burst", combust = "wide", poison = "dark",
    fire_breathing = "wide", sadistic_nature = "dark", juggernaut = "blunt",
    letter_opener = "pierce", mercury_hourglass = "burst", stone_calendar = "geo", charons_ashes = "burst",
}
local sounds = { slash = "hit_slash", crescent = "hit_crescent", heavy = "hit_heavy", bite = "hit_bite",
    geo = "hit_geo", blunt = "hit_blunt", pierce = "hit_pierce", projectile = "hit_projectile",
    burst = "hit_area", wide = "hit_area", lightning = "hit_lightning", chain = "hit_lightning",
    frost = "hit_frost", dark = "hit_dark" }

function Attacks.classify(event)
    local kind
    if event.reason == "lightning_orb" then kind = event.hitAll and "chain" or "lightning"
    elseif event.reason == "dark_orb" then kind = "dark"
    else kind = triggers[event.reason] or families[event.cardId] end
    if not kind then kind = event.fixed and "burst" or "slash" end
    return kind, sounds[kind]
end

Attacks.families = families
return Attacks

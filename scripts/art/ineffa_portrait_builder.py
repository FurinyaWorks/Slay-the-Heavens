#!/usr/bin/env python3
"""CP2 Ineffa (伊涅芙 / Defect) Golden Hero Portrait & Layered Battle Figure.

Uses ONLY native BeyondSimulator primitives (100001 rect, 100002 ellipse,
100003 triangle, 106057 soft glow) with ZERO fragment noise — matching CP1 Lumine's
semantic anime-native craftsmanship while cutting ~96% controls vs pixel-packed drafts!

1. Ineffa Electro/Arc Hero Portrait (target 85–120 native primitives):
   - Sleek silver-blue / pale cyan hair with sculpted bangs, twin mechanical hairpins,
     and dark navy maid-headband & ribbon accents.
   - Expressive luminous cyan-blue mechanical/anime eyes with crisp double specular
     highlights, cyan lower iris crescent, and calm poised expression.
   - Crisp white-and-navy Nod-Krai mechanical maid-automaton collar & apron bodice
     with glowing cyan Electro/arc core reactor at chest.
   - Floating luminous Electro-cyan arc orb & subtle halo behind her shoulder.

2. Ineffa Layered Battle Figure (target 75–95 native primitives, 4 animation groups):
   - `BackHairAndCloak`: silver-blue hair tails, navy cloak/ribbon streamers (sway)
   - `BodyAndArmor`: automaton combat stance, navy/white maid apron dress, dark
     metallic gauntlets & greaves with cyan seams (breathe)
   - `HeadAndFace`: 3/4 right-facing anime face, cyan mechanical eyes, headband & pins (bob)
   - `WeaponAndArcOrb`: sleek electro-blade / lance arm + floating luminous cyan arc orb (hover)

Outputs JSON exports & real BeyondSimulator PNG sheets under D:\\ai-cache\\sth-cp2-cp3\\.
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

OUT_DIR = Path(r"D:\ai-cache\sth-cp2-cp3")
REPO_ROOT = Path(__file__).resolve().parents[2]
GOLDEN_SCENES_PATH = REPO_ROOT / "data" / "art" / "chapter-battle-scenes-golden.json"


def n_img(
    name: str,
    x: float,
    y: float,
    w: float,
    h: float,
    color: str,
    image_id: int = 100002,
    rot: float = 0.0,
    opacity: float = 1.0,
    scale: list[float] | None = None,
) -> dict:
    """Create a center-origin local Simulator image primitive (+x right, +y UP, +rot CCW)."""
    node = {
        "kind": "image",
        "name": name,
        "coordMode": "center",
        "x": round(x, 2),
        "y": round(y, 2),
        "w": round(w, 2),
        "h": round(h, 2),
        "color": color,
        "opacity": round(opacity, 3),
        "imageId": image_id,
        "rotation": round(rot, 2),
    }
    if scale is not None:
        node["scale"] = scale
    return node


def build_ineffa_portrait_layers(cx: float = 0.0, cy: float = 0.0, s: float = 1.0) -> list[dict]:
    """Build Ineffa Golden Hero Portrait (~108 native primitives) in local [-220..220] x [-280..280]."""
    def P(name, x, y, w, h, color, img=100002, rot=0.0, op=1.0):
        return n_img(name, cx + x * s, cy + y * s, w * s, h * s, color, img, rot, op)

    # Nod-Krai Silver-Blue Automaton Palette
    HAIR_DARK = "#5E7C99"
    HAIR_MID = "#8FB2CE"
    HAIR_BASE = "#C2DDF0"
    HAIR_LIGHT = "#E8F6FF"
    SKIN_BASE = "#F8ECEA"
    SKIN_SHADE = "#DFC7CA"
    SKIN_BLUSH = "#ECAAB6"
    EYE_LASH = "#1B263B"
    EYE_IRIS_TOP = "#16466E"
    EYE_IRIS_MID = "#2892CC"
    EYE_IRIS_LOW = "#78F2FF"
    NAVY_DEEP = "#1D2438"
    NAVY_MID = "#2E3B59"
    STEEL_MID = "#6D7E9A"
    STEEL_LIGHT = "#A8B8CE"
    WHITE_CRISP = "#F2F5FA"
    WHITE_SHADE = "#CFD9E8"
    ARC_CYAN = "#5CF2FF"
    ARC_CORE = "#E2FFFF"
    BRASS_TRIM = "#D4B87A"

    L = [
        # === 1. Subtle Electro-Cyan Aura & Floating Arc Orb Behind Shoulder (9) ===
        P("ArcAuraBack", 0, 12, 390, 440, "#38B8E0", 106057, 0, 0.24),
        P("ArcAuraInner", 14, 38, 220, 220, "#68E8FF", 106057, 0, 0.22),
        P("ShoulderOrbGlow", 150, 78, 126, 126, "#46E4FF", 106057, 0, 0.48),
        P("ShoulderOrbRingOuter", 150, 78, 74, 24, ARC_CYAN, 100002, -24, 0.65),
        P("ShoulderOrbRingInner", 150, 78, 58, 16, "#162238", 100002, -24, 0.72),
        P("ShoulderOrbShell", 150, 78, 32, 32, NAVY_MID, 100002, 0),
        P("ShoulderOrbCore", 150, 78, 18, 18, ARC_CYAN, 100002, 0),
        P("ShoulderOrbSpark", 146, 82, 7, 7, ARC_CORE, 100002, 0),
        P("ArcSparkNodeL", -144, 88, 16, 26, ARC_CYAN, 100003, 18, 0.78),

        # === 2. Flowing Back Silver-Blue Hair & Dark Navy Ribbon Streamers (15) ===
        P("RibbonBackL", -92, -62, 120, 32, NAVY_DEEP, 100002, 26),
        P("RibbonBackLTrim", -104, -68, 92, 7, ARC_CYAN, 100001, 26, 0.72),
        P("RibbonBackR", 94, -74, 114, 30, NAVY_DEEP, 100002, -24),
        P("RibbonBackRTrim", 104, -80, 84, 7, ARC_CYAN, 100001, -24, 0.68),
        P("BackHairCrown", -2, 74, 210, 204, HAIR_DARK, 100002, 0),
        P("BackHairWaveL1", -88, 26, 76, 122, HAIR_MID, 100002, 18),
        P("BackHairWaveL2", -104, -36, 62, 72, HAIR_BASE, 100003, 158),
        P("BackHairWaveL3", -68, -44, 58, 94, HAIR_DARK, 100002, 12),
        P("BackHairWaveR1", 88, 22, 76, 122, HAIR_MID, 100002, -18),
        P("BackHairWaveR2", 104, -38, 60, 72, HAIR_BASE, 100003, -158),
        P("BackHairWaveR3", 68, -44, 58, 94, HAIR_DARK, 100002, -12),
        P("BackHairTailL", -86, -86, 44, 76, HAIR_MID, 100003, 166),
        P("BackHairTailR", 86, -86, 44, 76, HAIR_MID, 100003, -166),
        P("BackHairBottomShade", 0, -28, 152, 76, HAIR_DARK, 100002, 0),
        P("MaidRibbonTailL", -78, 34, 42, 16, NAVY_MID, 100003, 148),

        # === 3. Neck, Mechanical Maid-Automaton Collar, Apron & Electro Core (25) ===
        P("NeckShadow", 2, -40, 40, 46, SKIN_SHADE, 100002, 0),
        P("NeckBase", 2, -46, 36, 44, SKIN_BASE, 100002, 0),
        P("NeckJointRing", 2, -62, 42, 10, STEEL_MID, 100001, 0),
        P("ShoulderPlateL", -62, -104, 68, 48, NAVY_DEEP, 100002, 22),
        P("ShoulderPlateR", 66, -104, 68, 48, NAVY_DEEP, 100002, -22),
        P("ShoulderWhitePuffL", -68, -112, 54, 40, WHITE_CRISP, 100002, 18),
        P("ShoulderWhitePuffR", 72, -112, 54, 40, WHITE_SHADE, 100002, -18),
        P("UpperChestNavy", 2, -102, 106, 62, NAVY_DEEP, 100002, 0),
        # Crisp white scalloped maid collar & bowtie
        P("CollarWhiteL", -26, -82, 46, 26, WHITE_CRISP, 100003, 142),
        P("CollarWhiteR", 30, -82, 46, 26, WHITE_CRISP, 100003, -142),
        P("CollarNavyBowL", -16, -84, 24, 14, NAVY_MID, 100003, 96),
        P("CollarNavyBowR", 20, -84, 24, 14, NAVY_MID, 100003, -96),
        P("CollarBowCenter", 2, -84, 12, 12, BRASS_TRIM, 100002, 0),
        # Bodice & crisp white Nod-Krai maid apron with Electro/arc core
        P("BodiceNavyBase", 2, -172, 134, 114, NAVY_DEEP, 100002, 0),
        P("ApronWhiteBib", 2, -158, 92, 98, WHITE_CRISP, 100002, 0),
        P("ApronStrapL", -36, -124, 16, 64, WHITE_CRISP, 100001, -10),
        P("ApronStrapR", 40, -124, 16, 64, WHITE_SHADE, 100001, 10),
        P("ArcCoreGlow", 2, -146, 72, 72, ARC_CYAN, 106057, 0, 0.56),
        P("ArcCoreFrame", 2, -146, 38, 38, STEEL_MID, 100001, 45),
        P("ArcCoreRim", 2, -146, 28, 28, NAVY_DEEP, 100001, 45),
        P("ArcCoreDiamond", 2, -146, 20, 20, ARC_CYAN, 100001, 45),
        P("ArcCoreSpark", 2, -146, 9, 9, ARC_CORE, 100002, 0),
        # Sleek dark metallic automaton gauntlets / arms framing lower bust
        P("GauntletArmL", -80, -170, 42, 108, NAVY_MID, 100002, -14),
        P("GauntletTrimL", -78, -146, 38, 7, ARC_CYAN, 100001, 16, 0.80),
        P("GauntletArmR", 84, -170, 42, 108, NAVY_DEEP, 100002, 14),
        P("SkirtFlareL", -48, -222, 110, 94, NAVY_MID, 100003, -10),
        P("SkirtFlareR", 52, -222, 110, 94, NAVY_DEEP, 100003, 10),
        P("ApronLowerWhite", 2, -224, 82, 76, WHITE_SHADE, 100003, 0),

        # === 4. Crisp Porcelain Anime Face Silhouette (8) ===
        P("EarL", -65, 20, 18, 28, SKIN_SHADE, 100002, 10),
        P("EarR", 69, 20, 18, 28, SKIN_SHADE, 100002, -10),
        P("FaceUpperOval", 2, 40, 132, 132, SKIN_BASE, 100002, 0),
        P("FaceChinTaper", 2, -10, 92, 60, SKIN_BASE, 100003, 180),
        P("FaceJawBlend", 2, 14, 118, 90, SKIN_BASE, 100002, 0),
        P("ForeheadHairShade", 2, 74, 116, 34, SKIN_SHADE, 100002, 0, 0.34),
        P("BlushL", -38, 6, 26, 12, SKIN_BLUSH, 100002, -6, 0.28),
        P("BlushR", 42, 6, 26, 12, SKIN_BLUSH, 100002, 6, 0.28),

        # === 5. Luminous Cyan Mechanical-Anime Eyes, Brows, Nose & Calm Expression (26) ===
        # Left Eye (viewer's left)
        P("EyeScleraL", -31, 26, 36, 26, "#FCFDFE", 100002, -4),
        P("EyeUpperShadeL", -31, 34, 34, 11, "#C8D2E2", 100002, -4, 0.56),
        P("EyeIrisOuterL", -30, 25, 24, 26, EYE_IRIS_TOP, 100002, -2),
        P("EyeIrisMidL", -30, 24, 20, 21, EYE_IRIS_MID, 100002, -2),
        P("EyeMechRingL", -30, 24, 15, 15, ARC_CYAN, 100002, 0, 0.72),
        P("EyeIrisGlowL", -30, 18, 15, 9, EYE_IRIS_LOW, 100002, -2),
        P("EyePupilL", -30, 25, 9.5, 11, EYE_LASH, 100002, 0),
        P("EyeSpecBigL", -36, 30, 7.5, 7.5, "#FFFFFF", 100002, 0),
        P("EyeSpecSmallL", -24, 19, 3.8, 3.8, ARC_CORE, 100002, 0),
        P("EyeLashMainL", -32, 38, 42, 8.5, EYE_LASH, 100002, -7),
        P("EyeLashWingL", -50, 38, 14, 5.5, EYE_LASH, 100003, 52),
        P("EyeBrowL", -33, 55, 34, 3.8, HAIR_DARK, 100002, -4),

        # Right Eye (viewer's right)
        P("EyeScleraR", 35, 26, 36, 26, "#FCFDFE", 100002, 4),
        P("EyeUpperShadeR", 35, 34, 34, 11, "#C8D2E2", 100002, 4, 0.56),
        P("EyeIrisOuterR", 34, 25, 24, 26, EYE_IRIS_TOP, 100002, 2),
        P("EyeIrisMidR", 34, 24, 20, 21, EYE_IRIS_MID, 100002, 2),
        P("EyeMechRingR", 34, 24, 15, 15, ARC_CYAN, 100002, 0, 0.72),
        P("EyeIrisGlowR", 34, 18, 15, 9, EYE_IRIS_LOW, 100002, 2),
        P("EyePupilR", 34, 25, 9.5, 11, EYE_LASH, 100002, 0),
        P("EyeSpecBigR", 28, 30, 7.5, 7.5, "#FFFFFF", 100002, 0),
        P("EyeSpecSmallR", 40, 19, 3.8, 3.8, ARC_CORE, 100002, 0),
        P("EyeLashMainR", 36, 38, 42, 8.5, EYE_LASH, 100002, 7),
        P("EyeLashWingR", 54, 38, 14, 5.5, EYE_LASH, 100003, -52),
        P("EyeBrowR", 37, 55, 34, 3.8, HAIR_DARK, 100002, 4),

        # Delicate Nose & Calm Poised Expression
        P("NoseShade", 3, 6, 4.0, 7.0, "#C4A0A8", 100003, 180, 0.68),
        P("MouthPoised", 2, -13, 16, 3.0, "#B07C84", 100002, 0, 0.88),

        # === 6. Sleek Silver-Blue Front Hair, Sculpted Bangs & Sheen (18) ===
        P("HairTopCrown", 2, 108, 174, 96, HAIR_BASE, 100002, 0),
        P("HairCrownGlow", 10, 126, 134, 46, HAIR_LIGHT, 100002, -3, 0.86),
        P("HairSideLockL1", -68, 40, 38, 124, HAIR_BASE, 100002, 10),
        P("HairSideLockL2", -74, -22, 30, 78, HAIR_MID, 100003, 170),
        P("HairSideLockR1", 72, 40, 38, 124, HAIR_BASE, 100002, -10),
        P("HairSideLockR2", 78, -22, 30, 78, HAIR_MID, 100003, -170),
        # Sleek precision-cut automaton bangs framing eyes cleanly!
        P("BangCenterMain", 2, 68, 30, 64, HAIR_BASE, 100003, 180),
        P("BangCenterShade", 5, 66, 20, 52, HAIR_MID, 100003, 180, 0.50),
        P("BangMidL", -26, 76, 34, 58, HAIR_BASE, 100003, 168),
        P("BangMidR", 30, 76, 34, 58, HAIR_BASE, 100003, -168),
        P("BangOuterL", -52, 72, 32, 68, HAIR_MID, 100003, 154),
        P("BangOuterR", 56, 72, 32, 68, HAIR_MID, 100003, -154),
        P("BangWispShine", -2, 54, 12, 38, HAIR_LIGHT, 100003, 182),
        # Cool metallic-silver hair highlight sheen arcs
        P("HairHaloShineL", -30, 104, 42, 10, HAIR_LIGHT, 100002, 18, 0.88),
        P("HairHaloShineC", 14, 110, 48, 10, "#F5FBFF", 100002, -10, 0.90),
        P("HairHaloShineR", 56, 94, 34, 8, HAIR_LIGHT, 100002, -28, 0.80),
        P("HairAhogeTip", 18, 154, 18, 28, HAIR_BASE, 100003, -22),
        P("HairSideFlickL", -96, 54, 34, 18, HAIR_BASE, 100003, 44),

        # === 7. Nod-Krai Maid Headband & Twin Mechanical Hairpins (13) ===
        # White & Navy mechanical maid headdress arch
        P("HeadbandWhiteArch", 2, 144, 134, 34, WHITE_CRISP, 100002, 0),
        P("HeadbandNavyBand", 2, 136, 136, 22, NAVY_DEEP, 100002, 0),
        P("HeadbandCenterNode", 2, 142, 24, 16, STEEL_LIGHT, 100001, 0),
        P("HeadbandCenterCyan", 2, 142, 10, 10, ARC_CYAN, 100001, 45),
        # Left Mechanical Hairpin (angled fin + metallic bar + cyan LED)
        P("MechPinBaseL", -56, 94, 36, 12, NAVY_DEEP, 100001, 24),
        P("MechPinPlateL", -56, 94, 28, 6, STEEL_LIGHT, 100001, 24),
        P("MechPinFinL", -72, 104, 16, 22, NAVY_MID, 100003, 48),
        P("MechPinLedL", -48, 91, 7, 7, ARC_CYAN, 100002, 0),
        # Right Mechanical Hairpin (matching symmetric fin + metallic bar + cyan LED)
        P("MechPinBaseR", 60, 94, 36, 12, NAVY_DEEP, 100001, -24),
        P("MechPinPlateR", 60, 94, 28, 6, STEEL_LIGHT, 100001, -24),
        P("MechPinFinR", 76, 104, 16, 22, NAVY_MID, 100003, -48),
        P("MechPinLedR", 52, 91, 7, 7, ARC_CYAN, 100002, 0),
    ]
    return L


def build_ineffa_battle_figure_groups(cx: float = 0.0, cy: float = 0.0, s: float = 1.0) -> list[dict]:
    """Build layered Ineffa Battle Figure (~88 native image controls) split into
    4 animation-ready semantic containers matching CP2 Lua rigging specs."""
    def P(name, x, y, w, h, color, img=100002, rot=0.0, op=1.0):
        return n_img(name, x * s, y * s, w * s, h * s, color, img, rot, op)

    HAIR_DARK = "#5E7C99"
    HAIR_MID = "#8FB2CE"
    HAIR_BASE = "#C2DDF0"
    HAIR_LIGHT = "#E8F6FF"
    SKIN_BASE = "#F8ECEA"
    SKIN_SHADE = "#DFC7CA"
    EYE_LASH = "#1B263B"
    EYE_IRIS = "#2892CC"
    NAVY_DEEP = "#1D2438"
    NAVY_MID = "#2E3B59"
    STEEL_MID = "#6D7E9A"
    STEEL_LIGHT = "#A8B8CE"
    WHITE_CRISP = "#F2F5FA"
    WHITE_SHADE = "#CFD9E8"
    ARC_CYAN = "#5CF2FF"
    ARC_CORE = "#E2FFFF"
    BRASS_TRIM = "#D4B87A"

    # Group 1: BackHairAndCloak (12 controls) — gentle wind sway
    g_cloak = {
        "kind": "container",
        "name": "BackHairAndCloak",
        "coordMode": "center",
        "x": round(cx, 2),
        "y": round(cy, 2),
        "w": round(360 * s, 2),
        "h": round(480 * s, 2),
        "children": [
            P("GroundContactShadow", 4, -216, 188, 28, "#080B16", 100002, 0, 0.56),
            P("CloakUpperNavy", -74, 48, 128, 30, NAVY_DEEP, 100002, -16),
            P("CloakUpperTrim", -96, 56, 98, 7, ARC_CYAN, 100001, -18, 0.72),
            P("CloakLowerNavy", -78, -14, 140, 44, NAVY_MID, 100003, 52),
            P("CloakLowerDark", -72, -36, 118, 36, NAVY_DEEP, 100003, 44),
            P("CloakWhiteLining", -94, -18, 36, 14, WHITE_CRISP, 100001, 46),
            P("CloakArcEmblem", -104, -24, 16, 16, ARC_CYAN, 100001, 45),
            P("BackHairMass", -8, 128, 106, 104, HAIR_DARK, 100002, 6),
            P("BackHairWaveL", -56, 100, 56, 38, HAIR_MID, 100003, 66),
            P("BackHairWaveTail", -76, 82, 46, 22, HAIR_BASE, 100003, 74),
            P("RibbonStreamer1", -52, 84, 44, 10, NAVY_DEEP, 100001, 34),
            P("RibbonStreamer2", -64, 72, 36, 6, ARC_CYAN, 100001, 34, 0.70),
        ],
    }

    # Group 2: BodyAndArmor (32 controls) — subtle breathing & combat poise
    g_body = {
        "kind": "container",
        "name": "BodyAndArmor",
        "coordMode": "center",
        "x": round(cx, 2),
        "y": round(cy, 2),
        "w": round(360 * s, 2),
        "h": round(480 * s, 2),
        "children": [
            # Back / Right Mechanical Leg & Greave
            P("LegRThigh", 42, -92, 30, 74, NAVY_DEEP, 100002, 28),
            P("LegRGreave", 74, -148, 26, 88, NAVY_MID, 100002, 26),
            P("LegRJointCyan", 60, -114, 14, 14, ARC_CYAN, 100001, 45),
            P("BootR", 102, -196, 42, 22, NAVY_DEEP, 100002, -8),
            P("BootRSteelToe", 116, -198, 18, 12, STEEL_LIGHT, 100002, -6),
            # Front / Left Mechanical Leg & Greave
            P("LegLThigh", -24, -96, 32, 76, NAVY_MID, 100002, -14),
            P("LegLGreave", -44, -156, 28, 90, NAVY_DEEP, 100002, -18),
            P("LegLJointCyan", -32, -120, 15, 15, ARC_CYAN, 100001, 45),
            P("BootL", -56, -204, 42, 24, NAVY_MID, 100002, 4),
            P("BootLSteelToe", -44, -206, 18, 12, STEEL_LIGHT, 100002, 2),
            # Back / Right Automaton Arm + Dark Metallic Gauntlet
            P("ArmRUpper", 52, 36, 22, 60, WHITE_SHADE, 100002, 38),
            P("ArmRGauntlet", 76, 2, 24, 58, NAVY_DEEP, 100002, 46),
            P("ArmRCyanSeam", 78, 0, 18, 5, ARC_CYAN, 100001, 46),
            # Maid-Automaton Layered Skirt & Crisp White Apron
            P("SkirtBackDark", -8, -56, 134, 88, NAVY_DEEP, 100003, 6),
            P("SkirtMainL", -36, -44, 92, 106, NAVY_MID, 100003, -16),
            P("SkirtMainR", 38, -48, 72, 90, NAVY_DEEP, 100003, 22),
            P("SkirtWhiteApronC", 8, -36, 72, 92, WHITE_CRISP, 100003, 6),
            P("SkirtApronHemL", -44, -80, 44, 7, WHITE_CRISP, 100001, 24),
            P("SkirtApronHemR", 24, -74, 38, 7, ARC_CYAN, 100001, -18, 0.80),
            P("SkirtCenterTab", 12, -26, 26, 70, WHITE_SHADE, 100003, 174),
            # Torso, Nod-Krai Collar & Glowing Chest Arc Core
            P("TorsoNavyWaist", 4, 18, 56, 56, NAVY_DEEP, 100002, -6),
            P("TorsoWhiteApron", 10, 44, 54, 52, WHITE_CRISP, 100002, -8),
            P("TorsoArcCoreGlow", 16, 38, 36, 36, ARC_CYAN, 106057, 0, 0.60),
            P("TorsoArcCore", 16, 38, 16, 16, ARC_CYAN, 100001, 45),
            P("TorsoArcSpark", 16, 38, 7, 7, ARC_CORE, 100002, 0),
            P("NeckCollarSkin", 4, 84, 32, 22, SKIN_BASE, 100002, -6),
            P("CollarWhiteWrap", 6, 76, 46, 15, WHITE_CRISP, 100002, -10),
            P("CollarBowBrass", 16, 72, 10, 10, BRASS_TRIM, 100002, 0),
            # Front / Left Arm with Sleek Dark Metallic Gauntlet
            P("ArmLShoulder", -24, 56, 30, 34, WHITE_CRISP, 100002, 16),
            P("ArmLGauntlet", -32, 16, 28, 68, NAVY_DEEP, 100002, 12),
            P("ArmLCuffSteel", -30, 38, 28, 7, STEEL_LIGHT, 100001, -12),
            P("ArmLCyanAccent", -28, -4, 24, 6, ARC_CYAN, 100001, 10),
        ],
    }

    # Group 3: HeadAndFace (29 controls) — expressive 3/4 right-facing gaze
    g_head = {
        "kind": "container",
        "name": "HeadAndFace",
        "coordMode": "center",
        "x": round(cx, 2),
        "y": round(cy, 2),
        "w": round(360 * s, 2),
        "h": round(480 * s, 2),
        "children": [
            P("HeadOval", 14, 126, 74, 76, SKIN_BASE, 100002, -4),
            P("HeadChin", 20, 96, 50, 34, SKIN_BASE, 100003, 174),
            P("HeadBlush", 14, 110, 18, 9, "#ECAAB6", 100002, 0, 0.28),
            # Front Eye (viewer left)
            P("FigEyeScleraL", 14, 122, 18, 14, "#FCFDFE", 100002, -4),
            P("FigEyeIrisL", 16, 122, 12, 13, EYE_IRIS, 100002, 0),
            P("FigEyeGlowL", 16, 119, 9, 5, ARC_CYAN, 100002, 0),
            P("FigEyePupilL", 16, 122, 5.5, 6.5, EYE_LASH, 100002, 0),
            P("FigEyeSpecL", 13, 125, 4, 4, "#FFFFFF", 100002, 0),
            P("FigEyeLashL", 14, 129, 21, 4.5, EYE_LASH, 100002, -6),
            # Far Eye (viewer right)
            P("FigEyeScleraR", 41, 121, 13, 13, "#FCFDFE", 100002, 4),
            P("FigEyeIrisR", 42, 121, 9, 12, EYE_IRIS, 100002, 0),
            P("FigEyePupilR", 42, 121, 4.5, 5.5, EYE_LASH, 100002, 0),
            P("FigEyeSpecR", 40, 124, 3.2, 3.2, "#FFFFFF", 100002, 0),
            P("FigEyeLashR", 41, 128, 15, 4, EYE_LASH, 100002, 6),
            # Brows & calm mouth
            P("FigBrowL", 14, 138, 18, 2.5, HAIR_DARK, 100002, -6),
            P("FigMouth", 28, 103, 9, 2.2, "#B07C84", 100002, 0),
            # Silver-blue Hair Silhouette + Bangs
            P("FigHairCrown", 4, 158, 96, 60, HAIR_BASE, 100002, 4),
            P("FigHairHighlight", 12, 168, 64, 20, HAIR_LIGHT, 100002, -4, 0.86),
            P("FigHairSideL", -26, 124, 26, 68, HAIR_BASE, 100002, 14),
            P("FigHairSideLTip", -32, 88, 20, 40, HAIR_MID, 100003, 166),
            P("FigHairSideR", 52, 126, 16, 54, HAIR_MID, 100002, -10),
            P("FigBangC", 26, 144, 17, 34, HAIR_BASE, 100003, 174),
            P("FigBangL", 6, 146, 20, 32, HAIR_BASE, 100003, 164),
            P("FigBangR", 42, 144, 15, 30, HAIR_MID, 100003, -168),
            # Nod-Krai Maid Headband & Mechanical Hairpin (fitted snugly onto hair crown)
            P("FigHeadbandWhite", 2, 175, 74, 18, WHITE_CRISP, 100002, 4),
            P("FigHeadbandNavy", 2, 170, 74, 10, NAVY_DEEP, 100002, 4),
            P("FigMechPinBar", -24, 154, 24, 7, NAVY_DEEP, 100001, 22),
            P("FigMechPinFin", -34, 162, 12, 16, STEEL_LIGHT, 100003, 46),
            P("FigMechPinLed", -18, 152, 5.5, 5.5, ARC_CYAN, 100002, 0),
        ],
    }

    # Group 4: WeaponAndArcOrb (15 controls) — floating Electro-cyan arc orb + sleek energy lance
    g_weapon = {
        "kind": "container",
        "name": "WeaponAndArcOrb",
        "coordMode": "center",
        "x": round(cx, 2),
        "y": round(cy, 2),
        "w": round(360 * s, 2),
        "h": round(480 * s, 2),
        "children": [
            # Sleek Nod-Krai Electro Polearm / Mechanical Lance across diagonal poise (-28 deg)
            P("LancePommel", -64, -4, 14, 14, STEEL_LIGHT, 100001, 45),
            P("LanceShaft", 24, -52, 196, 8, NAVY_DEEP, 100001, -28),
            P("LanceCyanLine", 28, -54, 172, 3, ARC_CYAN, 100001, -28, 0.88),
            P("LanceCollar", 108, -97, 22, 22, STEEL_MID, 100001, 17),
            P("LanceBladeCore", 136, -112, 22, 56, "#D8F4FF", 100003, -118),
            P("LanceBladeEdge", 138, -113, 12, 44, ARC_CYAN, 100003, -118, 0.85),
            P("LanceHandClasp", -22, -24, 24, 20, NAVY_DEEP, 100002, -16),
            # Floating Luminous Electro-Cyan Orb & Concentric Halo near shoulder
            P("ArcOrbGlow", 104, 96, 114, 114, "#44E6FF", 106057, 0, 0.50),
            P("ArcOrbHaloOuter", 104, 96, 68, 22, ARC_CYAN, 100002, -22, 0.65),
            P("ArcOrbHaloCut", 104, 96, 52, 14, "#152038", 100002, -22, 0.72),
            P("ArcOrbHaloCross", 104, 96, 54, 16, "#9B7AFF", 100002, 38, 0.45),
            P("ArcOrbShell", 104, 96, 26, 26, NAVY_MID, 100002, 0),
            P("ArcOrbCore", 104, 96, 16, 16, ARC_CYAN, 100002, 0),
            P("ArcOrbSpark", 100, 100, 7, 7, ARC_CORE, 100002, 0, 0.96),
            P("ArcOrbSatellite", 136, 118, 10, 10, ARC_CYAN, 100001, 45, 0.85),
        ],
    }

    return [g_cloak, g_body, g_head, g_weapon]


def count_images(nodes: list[dict]) -> int:
    total = 0
    for n in nodes:
        if n.get("kind") == "image":
            total += 1
        if "children" in n:
            total += count_images(n["children"])
    return total


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Portrait Spec: Left = Display Size (1.0x), Right = 200% Face Zoom Inspection
    portrait_display = build_ineffa_portrait_layers(cx=-355, cy=-15, s=1.18)
    portrait_zoom_all = build_ineffa_portrait_layers(cx=340, cy=-115, s=2.36)
    face_exclude = (
        "Bodice", "Apron", "ArcCore", "Gauntlet", "Skirt", "RibbonBack",
        "ShoulderPlate", "ShoulderWhite", "UpperChest", "ShoulderOrb", "ArcSparkNode",
    )
    portrait_face_zoom = [n for n in portrait_zoom_all if not n["name"].startswith(face_exclude)]
    portrait_count = count_images(portrait_display)

    if not (85 <= portrait_count <= 120):
        raise ValueError(f"Ineffa portrait primitive count {portrait_count} outside 85-120 budget!")

    portrait_spec = {
        "name": f"CP2 Ineffa Golden Portrait ({portrait_count} primitives) + 200% Face Zoom",
        "canvasId": "pc-16-9",
        "coordMode": "center",
        "backgroundColor": "#111626",
        "layers": [
            n_img("DisplayFrame", -355, -15, 540, 684, "#2A3D5C", 100001),
            n_img("DisplayBorder", -355, -15, 532, 676, "#161E30", 100001),
            *portrait_display,
            n_img("ZoomPanelFrame", 340, -15, 628, 684, "#315274", 100001),
            n_img("ZoomPanelBg", 340, -15, 620, 676, "#161E30", 100001),
            *portrait_face_zoom,
            # Clean matte frame bars masking any halo overflow around the two panels
            n_img("MaskCenterBar", -28, 0, 114, 900, "#111626", 100001),
            n_img("MaskTopBar", 0, 392, 1620, 128, "#111626", 100001),
            n_img("MaskBotBar", 0, -405, 1620, 102, "#111626", 100001),
            n_img("MaskLeftBar", -715, 0, 180, 900, "#111626", 100001),
            n_img("MaskRightBar", 730, 0, 152, 900, "#111626", 100001),
            {
                "kind": "textbox", "name": "TitleL", "coordMode": "center",
                "x": -355, "y": 392, "w": 680, "h": 48, "fontSize": 21, "color": "#C6ECFF",
                "text": f"CP2 Ineffa (伊涅芙) Portrait — Display ({portrait_count} native prims)",
            },
            {
                "kind": "textbox", "name": "TitleR", "coordMode": "center",
                "x": 340, "y": 392, "w": 680, "h": 48, "fontSize": 21, "color": "#7AF4FF",
                "text": "200% Face Zoom Inspection (-97% vs 3,618-rect pixel pack)",
            },
        ],
    }

    # Export standalone portrait JSON
    portrait_export = {
        "name": "CP2 Ineffa Electro-Arc Golden Hero Portrait",
        "characterId": "ineffa",
        "primitiveCount": portrait_count,
        "layers": build_ineffa_portrait_layers(0, 0, 1.0),
    }
    (OUT_DIR / "cp2_ineffa_portrait.json").write_text(json.dumps(portrait_export, indent=2), encoding="utf8")

    # 2. Battle Figure Spec (standalone + 4 animation-ready groups)
    fig_groups = build_ineffa_battle_figure_groups(cx=0, cy=-10, s=1.35)
    fig_count = count_images(fig_groups)
    fig_group_counts = {g["name"]: count_images(g["children"]) for g in fig_groups}

    if not (75 <= fig_count <= 95):
        raise ValueError(f"Ineffa battle figure primitive count {fig_count} outside 75-95 budget!")

    fig_export = {
        "name": "CP2 Ineffa Layered Battle Figure",
        "characterId": "ineffa",
        "primitiveCount": fig_count,
        "animationGroups": fig_group_counts,
        "groups": build_ineffa_battle_figure_groups(0, 0, 1.0),
    }
    (OUT_DIR / "cp2_ineffa_battle_figure.json").write_text(json.dumps(fig_export, indent=2), encoding="utf8")

    fig_showcase_spec = {
        "name": f"CP2 Ineffa Battle Figure ({fig_count} primitives, 4 animation groups)",
        "canvasId": "pc-16-9",
        "coordMode": "center",
        "backgroundColor": "#121728",
        "layers": [
            n_img("StageGlow", 0, -20, 560, 560, "#3894C4", 106057, 0, 0.28),
            *fig_groups,
            {
                "kind": "textbox", "name": "FigTitle", "coordMode": "center",
                "x": 0, "y": 395, "w": 1520, "h": 48, "fontSize": 20, "color": "#B8F0FF",
                "text": f"CP2 Ineffa Battle Figure ({fig_count} native prims) | "
                        + " · ".join(f"{k}:{v}" for k, v in fig_group_counts.items()),
            },
        ],
    }

    # 3. Battle Integration Preview: Ineffa standing ON Golden Act 3 Abyssal Obsidian Ley-Line Cavern!
    golden_scenes = json.loads(GOLDEN_SCENES_PATH.read_text(encoding="utf8"))
    act3_scene = golden_scenes["scenes"]["act3"]
    hero_in_act3 = build_ineffa_battle_figure_groups(cx=-390, cy=-82, s=0.92)
    act3_preview_spec = {
        "name": "CP2 Act 3 Abyssal Obsidian Ley-Line Cavern + Ineffa Battle Figure",
        "canvasId": "pc-16-9",
        "coordMode": "center",
        "backgroundColor": "#090a18",
        "layers": [
            *act3_scene["layers"],
            *hero_in_act3,
            {
                "kind": "textbox", "name": "Banner", "coordMode": "center",
                "x": 0, "y": 405, "w": 1340, "h": 44, "fontSize": 22, "color": "#B6F4FF",
                "text": f"CP2 Battle Integration: Act 3 Ley-Line Cavern ({act3_scene['primitiveCount']} prims) + Ineffa Figure ({fig_count} prims) = {act3_scene['primitiveCount'] + fig_count} total!",
            },
        ],
    }

    jobs = [
        {
            "specPath": str(OUT_DIR / "cp2_ineffa_portrait_sheet.spec.json"),
            "savePath": str(OUT_DIR / "cp2_ineffa_portrait_sheet.save.json"),
            "pngPath": str(OUT_DIR / "cp2_ineffa_portrait_sheet.png"),
        },
        {
            "specPath": str(OUT_DIR / "cp2_ineffa_battle_figure.spec.json"),
            "savePath": str(OUT_DIR / "cp2_ineffa_battle_figure.save.json"),
            "pngPath": str(OUT_DIR / "cp2_ineffa_battle_figure.png"),
        },
        {
            "specPath": str(OUT_DIR / "cp2_ineffa_act3_preview.spec.json"),
            "savePath": str(OUT_DIR / "cp2_ineffa_act3_preview.save.json"),
            "pngPath": str(OUT_DIR / "cp2_ineffa_act3_preview.png"),
        },
    ]
    Path(jobs[0]["specPath"]).write_text(json.dumps(portrait_spec, indent=2), encoding="utf8")
    Path(jobs[1]["specPath"]).write_text(json.dumps(fig_showcase_spec, indent=2), encoding="utf8")
    Path(jobs[2]["specPath"]).write_text(json.dumps(act3_preview_spec, indent=2), encoding="utf8")

    batch_path = OUT_DIR / "ineffa_render_batch.json"
    batch_path.write_text(json.dumps(jobs, indent=2), encoding="utf8")

    res = subprocess.run(
        ["node", str(REPO_ROOT / "scripts/art/simulator_render_helper.mjs"), "--batch", str(batch_path)],
        capture_output=True, text=True, check=True, cwd=str(REPO_ROOT),
    )
    print(res.stdout)
    print(f"Ineffa Portrait primitives: {portrait_count} | Battle Figure primitives: {fig_count} ({fig_group_counts})")


if __name__ == "__main__":
    main()

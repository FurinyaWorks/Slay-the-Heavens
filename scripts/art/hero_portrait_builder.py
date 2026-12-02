#!/usr/bin/env python3
"""CP1 Hero Portrait & Layered Battle Figure Golden Implementations (Lumine · Geo).

Uses ONLY native BeyondSimulator primitives (100001 rect, 100002 ellipse,
100003 triangle, 106057 soft glow) with ZERO fragment noise:

1. Lumine Geo Hero Portrait (~108 native image controls):
   - Crisp anime face, luminous dual-tone golden-amber eyes with double specular
     highlights, curved upper lashes, brows, subtle nose/lip & warm blush.
   - Multi-layered golden-blonde hair silhouette + front bangs + cream hair shine.
   - Iconic white Cecilia flower with gold stamen & pale-blue twin ribbons.
   - White/gold/navy Traveler bodice, collar, Geo diamond brooch & warm aura.

2. Lumine Geo Battle Figure (~86 native image controls, 4 animation-ready groups):
   - `BackHairAndScarf`: flowing hair tails & twin white/blue Geo scarves (sway)
   - `BodyAndDress`: combat stance legs/boots, pleated dress, bodice, arms (breathe)
   - `HeadAndFace`: crisp anime face, eyes, bangs, Cecilia flower (head bob)
   - `SwordAndGeoOrb`: gleaming Traveler sword + floating golden Geo crystal orb (hover)

Outputs Simulator specs and renders real BeyondSimulator PNGs under
D:\\ai-cache\\sth-cp1-abc\\.
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

OUT_DIR = Path(r"D:\ai-cache\sth-cp1-abc")
REPO_ROOT = Path(__file__).resolve().parents[2]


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


def build_lumine_portrait_layers(cx: float = 0.0, cy: float = 0.0, s: float = 1.0) -> list[dict]:
    """Build Lumine Geo Hero Portrait (~108 native primitives) in local [-220..220] x [-280..280]."""
    def P(name, x, y, w, h, color, img=100002, rot=0.0, op=1.0):
        return n_img(name, cx + x * s, cy + y * s, w * s, h * s, color, img, rot, op)

    # Palette (harmonized with lumine_geo_portrait.png & official-landscape-v1)
    HAIR_DARK = "#C69D58"
    HAIR_MID = "#E9C77E"
    HAIR_BASE = "#F7DF9F"
    HAIR_LIGHT = "#FFF2C8"
    SKIN_BASE = "#FCE6D6"
    SKIN_SHADE = "#EABBA2"
    SKIN_BLUSH = "#F2A59B"
    EYE_LASH = "#43281E"
    EYE_IRIS_TOP = "#8C5420"
    EYE_IRIS_MID = "#D18E30"
    EYE_IRIS_LOW = "#F6CA64"
    DRESS_WHITE = "#F4F5F8"
    DRESS_SHADE = "#D2D9E6"
    DRESS_BLUE = "#5D7BA6"
    DRESS_NAVY = "#2A3248"
    GOLD_DARK = "#A87C38"
    GOLD_BRIGHT = "#F1CA72"
    PETAL_WHITE = "#FAF7FC"
    PETAL_SHADE = "#D9D4EC"
    RIBBON_CYAN = "#A6D6E8"

    L = [
        # === 1. Subtle Geo Portrait Backdrop Halo & Floating Rocks (7) ===
        P("GeoAuraBack", 0, 10, 380, 440, "#F0C368", 106057, 0, 0.24),
        P("GeoAuraInner", 12, 42, 230, 230, "#FFE49B", 106057, 0, 0.28),
        P("BgRockL", -142, 130, 56, 92, "#5B545A", 100003, 14, 0.55),
        P("BgRockR", 148, 145, 44, 78, "#6E656A", 100003, -18, 0.50),
        P("GeoDiamondBgL", -125, -45, 22, 34, "#F5CB69", 100003, 16, 0.80),
        P("GeoDiamondBgL2", -129, -73, 22, 28, "#C78E38", 100003, 196, 0.80),
        P("GeoDiamondBgR", 136, -20, 18, 28, "#F8D982", 100003, -14, 0.78),

        # === 2. Flowing Back Hair & Twin Scarves Behind Shoulders (15) ===
        P("ScarfBackL", -96, -78, 128, 38, DRESS_BLUE, 100002, 22),
        P("ScarfBackLWhite", -114, -104, 132, 34, DRESS_WHITE, 100002, 16),
        P("ScarfBackGoldTrim", -120, -104, 34, 12, GOLD_BRIGHT, 100001, 16),
        P("ScarfBackR", 98, -110, 118, 30, DRESS_BLUE, 100002, -26),
        P("BackHairCrown", -4, 72, 214, 206, HAIR_DARK, 100002, 4),
        P("BackHairWaveL1", -88, 28, 86, 114, HAIR_MID, 100002, 24),
        P("BackHairWaveL2", -114, -22, 74, 52, HAIR_BASE, 100003, 76),
        P("BackHairWaveL3", -68, -28, 66, 94, HAIR_DARK, 100002, 18),
        P("BackHairWaveR1", 88, 18, 76, 118, HAIR_MID, 100002, -18),
        P("BackHairWaveR2", 110, -34, 62, 46, HAIR_BASE, 100003, -68),
        P("BackHairTailL", -86, -68, 52, 84, HAIR_BASE, 100003, 152),
        P("BackHairTailR", 82, -70, 48, 82, HAIR_MID, 100003, -154),
        P("BackHairBottomShade", 0, -28, 154, 74, HAIR_DARK, 100002, 0),
        P("RibbonTailCyanL", -78, 20, 48, 16, RIBBON_CYAN, 100003, 148),
        P("RibbonTailCyanR", -52, -2, 44, 14, DRESS_BLUE, 100003, 132),

        # === 3. Shoulders, Neck & Traveler White-Gold-Navy Dress Bust (22) ===
        P("NeckShadow", 2, -40, 42, 46, SKIN_SHADE, 100002, 0),
        P("NeckBase", 2, -46, 38, 44, SKIN_BASE, 100002, 0),
        P("ShoulderL", -46, -98, 72, 54, SKIN_BASE, 100002, 22),
        P("ShoulderR", 52, -98, 72, 54, SKIN_SHADE, 100002, -22),
        P("UpperChestSkin", 2, -96, 86, 52, SKIN_BASE, 100002, 0),
        P("CollarboneShade", 2, -88, 44, 10, SKIN_SHADE, 100002, 0, 0.55),
        P("CollarNavyBand", 2, -74, 58, 18, DRESS_NAVY, 100002, 0),
        P("CollarWhiteWingL", -18, -80, 38, 22, DRESS_WHITE, 100003, 145),
        P("CollarWhiteWingR", 22, -80, 38, 22, DRESS_WHITE, 100003, -145),
        P("CollarGoldGem", 2, -78, 14, 18, GOLD_BRIGHT, 100002, 0),
        P("BodiceNavyCorset", 2, -168, 118, 98, DRESS_NAVY, 100002, 0),
        P("BodiceWhiteCenter", 2, -146, 128, 86, DRESS_WHITE, 100002, 0),
        P("BodiceBlueTrimL", -38, -124, 54, 8, DRESS_BLUE, 100001, -24),
        P("BodiceBlueTrimR", 42, -124, 54, 8, DRESS_BLUE, 100001, 24),
        P("ChestGoldEmblemBase", 2, -152, 42, 42, GOLD_DARK, 100001, 45),
        P("ChestGoldEmblemCore", 2, -152, 26, 26, GOLD_BRIGHT, 100001, 45),
        P("ChestGoldGemCenter", 2, -152, 12, 12, "#FFF4C2", 100002, 0),
        P("SleeveL", -80, -164, 52, 114, DRESS_WHITE, 100002, -14),
        P("SleeveLShade", -86, -172, 24, 96, DRESS_SHADE, 100002, -14),
        P("SleeveGoldCuffL", -68, -128, 46, 10, GOLD_BRIGHT, 100001, 18),
        P("SleeveR", 84, -164, 50, 112, DRESS_SHADE, 100002, 14),
        P("SkirtPleatL", -46, -214, 112, 102, DRESS_WHITE, 100003, -12),
        P("SkirtPleatR", 48, -214, 112, 102, DRESS_SHADE, 100003, 12),

        # === 4. Crisp Anime Face Silhouette & Cheek Shading (8) ===
        P("EarL", -66, 20, 20, 30, SKIN_SHADE, 100002, 12),
        P("EarR", 70, 20, 18, 28, SKIN_SHADE, 100002, -12),
        P("FaceUpperOval", 2, 40, 134, 134, SKIN_BASE, 100002, 0),
        P("FaceChinTaper", 2, -10, 96, 62, SKIN_BASE, 100003, 180),
        P("FaceJawBlend", 2, 14, 122, 92, SKIN_BASE, 100002, 0),
        P("ForeheadHairShade", 2, 74, 118, 34, SKIN_SHADE, 100002, 0, 0.35),
        P("BlushL", -38, 6, 28, 14, SKIN_BLUSH, 100002, -8, 0.36),
        P("BlushR", 42, 6, 28, 14, SKIN_BLUSH, 100002, 8, 0.36),

        # === 5. Expressive Anime Eyes, Brows, Nose & Mouth (24) ===
        # Left Eye (viewer's left, x = -32, y = 28)
        P("EyeScleraL", -32, 26, 36, 28, "#FFFDFB", 100002, -5),
        P("EyeUpperShadeL", -32, 34, 34, 12, "#D8D0DC", 100002, -5, 0.55),
        P("EyeIrisOuterL", -30, 25, 24, 27, EYE_IRIS_TOP, 100002, -2),
        P("EyeIrisMidL", -30, 23, 20, 21, EYE_IRIS_MID, 100002, -2),
        P("EyeIrisGlowL", -30, 18, 16, 10, EYE_IRIS_LOW, 100002, -2),
        P("EyePupilL", -30, 25, 10, 12, EYE_LASH, 100002, 0),
        P("EyeSpecBigL", -36, 30, 7.5, 7.5, "#FFFFFF", 100002, 0),
        P("EyeSpecSmallL", -24, 19, 4.0, 4.0, "#FFFDF2", 100002, 0),
        P("EyeLashMainL", -33, 39, 42, 9, EYE_LASH, 100002, -8),
        P("EyeLashWingL", -50, 39, 14, 6, EYE_LASH, 100003, 55),
        P("EyeBrowL", -34, 56, 36, 4.2, "#9A7442", 100002, -6),

        # Right Eye (viewer's right, x = +36, y = 28)
        P("EyeScleraR", 36, 26, 36, 28, "#FFFDFB", 100002, 5),
        P("EyeUpperShadeR", 36, 34, 34, 12, "#D8D0DC", 100002, 5, 0.55),
        P("EyeIrisOuterR", 34, 25, 24, 27, EYE_IRIS_TOP, 100002, 2),
        P("EyeIrisMidR", 34, 23, 20, 21, EYE_IRIS_MID, 100002, 2),
        P("EyeIrisGlowR", 34, 18, 16, 10, EYE_IRIS_LOW, 100002, 2),
        P("EyePupilR", 34, 25, 10, 12, EYE_LASH, 100002, 0),
        P("EyeSpecBigR", 28, 30, 7.5, 7.5, "#FFFFFF", 100002, 0),
        P("EyeSpecSmallR", 40, 19, 4.0, 4.0, "#FFFDF2", 100002, 0),
        P("EyeLashMainR", 37, 39, 42, 9, EYE_LASH, 100002, 8),
        P("EyeLashWingR", 54, 39, 14, 6, EYE_LASH, 100003, -55),
        P("EyeBrowR", 38, 56, 36, 4.2, "#9A7442", 100002, 6),

        # Delicate Nose & Gentle Confident Smile
        P("NoseShade", 3, 6, 4.5, 7.5, "#C99680", 100003, 180, 0.72),
        P("MouthSmile", 2, -13, 18, 3.6, "#BA7568", 100002, 0, 0.90),

        # === 6. Layered Front Blonde Hair, Side Locks & Specular Shine (18) ===
        P("HairTopCrown", 2, 108, 174, 98, HAIR_BASE, 100002, 0),
        P("HairCrownGlow", 14, 126, 134, 48, HAIR_LIGHT, 100002, -4, 0.85),
        P("HairSideLockL1", -70, 42, 42, 122, HAIR_BASE, 100002, 12),
        P("HairSideLockL2", -76, -16, 32, 74, HAIR_MID, 100003, 168),
        P("HairSideLockR1", 74, 40, 42, 120, HAIR_BASE, 100002, -12),
        P("HairSideLockR2", 78, -16, 32, 74, HAIR_MID, 100003, -168),
        # Layered sculpted front bangs framing eyes without occluding them!
        P("BangCenterMain", 2, 68, 34, 68, HAIR_BASE, 100003, 178),
        P("BangCenterShade", 6, 66, 22, 56, HAIR_MID, 100003, 178, 0.55),
        P("BangMidL", -26, 76, 36, 62, HAIR_BASE, 100003, 166),
        P("BangMidR", 30, 76, 36, 62, HAIR_BASE, 100003, -166),
        P("BangOuterL", -54, 72, 34, 70, HAIR_MID, 100003, 152),
        P("BangOuterR", 58, 72, 34, 70, HAIR_MID, 100003, -152),
        P("BangCenterWisp", -4, 52, 14, 42, HAIR_LIGHT, 100003, 184),
        # Anime hair highlight sheen arcs
        P("HairHaloShineL", -28, 106, 44, 11, HAIR_LIGHT, 100002, 18, 0.85),
        P("HairHaloShineC", 16, 112, 48, 11, "#FFF9E0", 100002, -12, 0.88),
        P("HairHaloShineR", 58, 94, 34, 9, HAIR_LIGHT, 100002, -32, 0.78),
        P("HairAhogeTip", 22, 154, 24, 30, HAIR_BASE, 100003, -28),
        P("HairSideFlickR", 102, 64, 42, 22, HAIR_BASE, 100003, -46),

        # === 7. Iconic White Cecilia Flower & Cyan Ribbon Accent (11) ===
        P("CeciliaLeafL", -78, 86, 26, 44, RIBBON_CYAN, 100002, 48),
        P("CeciliaLeafB", -68, 66, 22, 38, "#8AC4DA", 100002, 18),
        P("CeciliaPetal1", -52, 128, 26, 48, PETAL_WHITE, 100002, -14),
        P("CeciliaPetal2", -28, 112, 26, 46, PETAL_WHITE, 100002, -68),
        P("CeciliaPetal3", -36, 86, 24, 44, PETAL_SHADE, 100002, -130),
        P("CeciliaPetal4", -66, 84, 24, 44, PETAL_SHADE, 100002, 142),
        P("CeciliaPetal5", -82, 106, 26, 46, PETAL_WHITE, 100002, 82),
        P("CeciliaPetal6", -68, 128, 22, 42, PETAL_WHITE, 100002, 28),
        P("CeciliaCoreRing", -55, 106, 20, 20, "#EBD286", 100002, 0),
        P("CeciliaStamen", -55, 106, 11, 11, "#D28A32", 100002, 0),
        P("CeciliaSpark", -57, 108, 4.5, 4.5, "#FFFDF5", 100002, 0),
    ]
    return L


def build_lumine_battle_figure_groups(cx: float = 0.0, cy: float = 0.0, s: float = 1.0) -> list[dict]:
    """Build layered Lumine Geo Battle Figure (~86 native image controls) split into
    4 semantic container groups ready for lightweight Lua idle animation."""
    def P(name, x, y, w, h, color, img=100002, rot=0.0, op=1.0):
        return n_img(name, x * s, y * s, w * s, h * s, color, img, rot, op)

    HAIR_DARK = "#C69D58"
    HAIR_MID = "#E8C67C"
    HAIR_BASE = "#F7DF9F"
    HAIR_LIGHT = "#FFF2C8"
    SKIN_BASE = "#FCE6D6"
    SKIN_SHADE = "#EABBA2"
    EYE_LASH = "#43281E"
    EYE_IRIS = "#D89634"
    DRESS_WHITE = "#F4F5F8"
    DRESS_SHADE = "#CDD6E6"
    DRESS_BLUE = "#5C7BA8"
    DRESS_NAVY = "#2A334A"
    GOLD_DARK = "#A87C38"
    GOLD_BRIGHT = "#F3CB74"
    RIBBON_CYAN = "#A6D6E8"

    # Group 1: BackHairAndScarf (12 controls) — gentle wind sway
    g_scarf = {
        "kind": "container",
        "name": "BackHairAndScarf",
        "coordMode": "center",
        "x": round(cx, 2),
        "y": round(cy, 2),
        "w": round(360 * s, 2),
        "h": round(480 * s, 2),
        "children": [
            P("GroundContactShadow", 4, -216, 186, 28, "#0D101B", 100002, 0, 0.52),
            P("ScarfUpperBlue", -76, 56, 134, 28, DRESS_BLUE, 100002, -16),
            P("ScarfUpperWhite", -104, 70, 118, 26, DRESS_WHITE, 100002, -22),
            P("ScarfUpperGold", -114, 74, 24, 14, GOLD_BRIGHT, 100001, -22),
            P("ScarfLowerBlue", -72, 16, 140, 26, DRESS_BLUE, 100002, 14),
            P("ScarfLowerWhite", -96, -24, 144, 44, DRESS_WHITE, 100003, 56),
            P("ScarfLowerShade", -86, -42, 112, 34, DRESS_SHADE, 100003, 46),
            P("ScarfLowerDiamond", -104, -26, 22, 22, GOLD_BRIGHT, 100001, 45),
            P("BackHairMass", -8, 128, 108, 104, HAIR_DARK, 100002, 8),
            P("BackHairSwayL", -56, 102, 58, 36, HAIR_MID, 100003, 66),
            P("BackHairSwayTail", -78, 86, 48, 22, HAIR_BASE, 100003, 74),
            P("HairRibbonTail", -48, 96, 36, 12, RIBBON_CYAN, 100003, 52),
        ],
    }

    # Group 2: BodyAndDress (32 controls) — subtle breathing cycle
    g_body = {
        "kind": "container",
        "name": "BodyAndDress",
        "coordMode": "center",
        "x": round(cx, 2),
        "y": round(cy, 2),
        "w": round(360 * s, 2),
        "h": round(480 * s, 2),
        "children": [
            # Back / Right Leg (striding forward-right)
            P("LegRThigh", 44, -92, 32, 74, SKIN_SHADE, 100002, 30),
            P("LegRStocking", 76, -148, 26, 86, DRESS_SHADE, 100002, 28),
            P("LegRGoldKnee", 62, -114, 16, 16, GOLD_BRIGHT, 100001, 45),
            P("BootR", 104, -196, 42, 22, DRESS_SHADE, 100002, -8),
            P("BootRGoldToe", 118, -198, 18, 14, GOLD_DARK, 100002, -6),
            # Front / Left Leg (planted strong)
            P("LegLThigh", -24, -96, 34, 76, SKIN_BASE, 100002, -14),
            P("LegLStocking", -44, -156, 28, 90, DRESS_WHITE, 100002, -18),
            P("LegLGoldKnee", -32, -120, 18, 18, GOLD_BRIGHT, 100001, 45),
            P("BootL", -56, -204, 42, 24, DRESS_WHITE, 100002, 4),
            P("BootLGoldToe", -44, -206, 20, 14, GOLD_BRIGHT, 100002, 2),
            # Back Arm (reaching forward-right in combat poise)
            P("ArmRUpper", 52, 36, 22, 62, SKIN_SHADE, 100002, 38),
            P("ArmRSleeve", 74, 2, 22, 54, DRESS_SHADE, 100002, 46),
            P("ArmRGlove", 96, -24, 24, 16, DRESS_NAVY, 100002, -32),
            # Layered Pleated Traveler Dress Skirt
            P("SkirtBackBlue", -10, -56, 128, 86, DRESS_BLUE, 100003, 6),
            P("SkirtMainL", -36, -42, 92, 108, DRESS_WHITE, 100003, -16),
            P("SkirtMainC", 6, -34, 82, 96, DRESS_WHITE, 100003, 6),
            P("SkirtMainR", 40, -48, 66, 86, DRESS_SHADE, 100003, 22),
            P("SkirtGoldHemL", -46, -78, 44, 8, GOLD_BRIGHT, 100001, 24),
            P("SkirtGoldHemC", 16, -68, 36, 8, GOLD_BRIGHT, 100001, -18),
            P("SkirtCenterTab", 12, -26, 28, 74, DRESS_WHITE, 100003, 174),
            P("SkirtTabGoldEdge", 12, -36, 12, 16, GOLD_BRIGHT, 100001, 45),
            # Torso, Bodice & Collar
            P("TorsoNavyWaist", 4, 18, 56, 56, DRESS_NAVY, 100002, -6),
            P("TorsoWhiteChest", 10, 48, 62, 54, DRESS_WHITE, 100002, -8),
            P("TorsoBlueStripe", 12, 62, 54, 7, DRESS_BLUE, 100001, -10),
            P("TorsoGoldBrooch", 18, 36, 20, 20, GOLD_BRIGHT, 100001, 45),
            P("NeckCollar", 4, 84, 34, 22, SKIN_BASE, 100002, -6),
            P("CollarWrap", 6, 76, 44, 14, DRESS_WHITE, 100002, -10),
            # Front Arm (holding sword hilt cleanly across waist)
            P("ArmLShoulder", -24, 58, 28, 36, SKIN_BASE, 100002, 18),
            P("ArmLSleeve", -32, 20, 28, 66, DRESS_WHITE, 100002, 12),
            P("ArmLSleeveGold", -30, 42, 28, 8, GOLD_BRIGHT, 100001, -14),
            P("ArmLCuffGold", -26, -8, 24, 10, GOLD_BRIGHT, 100001, 10),
            P("ArmLGloveHand", -22, -24, 24, 20, DRESS_NAVY, 100002, -16),
        ],
    }

    # Group 3: HeadAndFace (29 controls) — expressive head bob
    g_head = {
        "kind": "container",
        "name": "HeadAndFace",
        "coordMode": "center",
        "x": round(cx, 2),
        "y": round(cy, 2),
        "w": round(360 * s, 2),
        "h": round(480 * s, 2),
        "children": [
            # Face base (3/4 right-facing combat gaze!)
            P("HeadOval", 14, 126, 74, 76, SKIN_BASE, 100002, -4),
            P("HeadChin", 20, 96, 52, 34, SKIN_BASE, 100003, 174),
            P("HeadCheekBlush", 14, 110, 20, 10, "#F2A59B", 100002, 0, 0.35),
            # Front Eye (left viewer side, x=14, y=124)
            P("FigEyeScleraL", 14, 122, 18, 14, "#FFFDFB", 100002, -4),
            P("FigEyeIrisL", 16, 122, 12, 13, EYE_IRIS, 100002, 0),
            P("FigEyePupilL", 16, 122, 6, 7, EYE_LASH, 100002, 0),
            P("FigEyeSpecL", 13, 125, 4, 4, "#FFFFFF", 100002, 0),
            P("FigEyeLashL", 14, 129, 21, 4.5, EYE_LASH, 100002, -6),
            # Far Eye (right viewer side, x=41, y=121)
            P("FigEyeScleraR", 41, 121, 13, 13, "#FFFDFB", 100002, 4),
            P("FigEyeIrisR", 42, 121, 9, 12, EYE_IRIS, 100002, 0),
            P("FigEyePupilR", 42, 121, 5, 6, EYE_LASH, 100002, 0),
            P("FigEyeSpecR", 40, 124, 3.2, 3.2, "#FFFFFF", 100002, 0),
            P("FigEyeLashR", 41, 128, 15, 4, EYE_LASH, 100002, 6),
            # Brows & determined mouth
            P("FigBrowL", 14, 138, 18, 2.5, "#9A7442", 100002, -8),
            P("FigMouth", 28, 103, 10, 2.4, "#B87266", 100002, 0),
            # Blonde Hair Silhouette + Bangs
            P("FigHairCrown", 4, 158, 96, 62, HAIR_BASE, 100002, 4),
            P("FigHairHighlight", 12, 168, 66, 22, HAIR_LIGHT, 100002, -4, 0.85),
            P("FigHairSideL", -26, 124, 28, 68, HAIR_BASE, 100002, 16),
            P("FigHairSideLTip", -32, 88, 22, 40, HAIR_MID, 100003, 164),
            P("FigHairSideR", 52, 126, 17, 54, HAIR_MID, 100002, -10),
            P("FigBangC", 26, 144, 18, 36, HAIR_BASE, 100003, 174),
            P("FigBangL", 6, 146, 22, 34, HAIR_BASE, 100003, 162),
            P("FigBangR", 42, 144, 16, 32, HAIR_MID, 100003, -168),
            # Iconic Cecilia Flower on hair
            P("FigCeciliaLeaf", -36, 148, 16, 26, RIBBON_CYAN, 100002, 44),
            P("FigCeciliaP1", -24, 170, 14, 26, "#FAF7FC", 100002, -16),
            P("FigCeciliaP2", -12, 158, 14, 24, "#FAF7FC", 100002, -72),
            P("FigCeciliaP3", -22, 144, 14, 24, "#D9D4EC", 100002, -148),
            P("FigCeciliaP4", -38, 158, 14, 24, "#FAF7FC", 100002, 74),
            P("FigCeciliaCore", -24, 158, 10, 10, "#DDA040", 100002, 0),
        ],
    }

    # Group 4: SwordAndGeoOrb (13 controls) — independent floating Geo orb + sword shimmer
    g_weapon = {
        "kind": "container",
        "name": "SwordAndGeoOrb",
        "coordMode": "center",
        "x": round(cx, 2),
        "y": round(cy, 2),
        "w": round(360 * s, 2),
        "h": round(480 * s, 2),
        "children": [
            # Traveler's Sword (diagonal slash pose across front-right)
            P("SwordPommel", -52, -10, 14, 14, GOLD_BRIGHT, 100001, 45),
            P("SwordGrip", -34, -20, 38, 9, DRESS_NAVY, 100001, -28),
            P("SwordCrossguard", -6, -35, 34, 34, GOLD_DARK, 100001, 17),
            P("SwordGuardCore", -6, -35, 22, 22, GOLD_BRIGHT, 100001, 17),
            P("SwordGuardGem", -6, -35, 9, 9, "#4B689C", 100002, 0),
            P("SwordBladeEdge", 68, -74, 158, 16, "#E8EEF8", 100001, -28),
            P("SwordBladeSpine", 68, -74, 152, 6, "#5C6E8F", 100001, -28),
            P("SwordBladeTip", 142, -114, 18, 34, "#F5F8FF", 100003, -118),
            # Floating Golden Geo Diamond Orb hovering near shoulder
            P("GeoOrbGlow", 102, 92, 96, 96, "#F7C85C", 106057, 0, 0.45),
            P("GeoOrbRing", 102, 92, 54, 16, "#FFE28E", 100002, -22, 0.55),
            P("GeoOrbTop", 102, 104, 24, 26, "#F8D574", 100003, 0),
            P("GeoOrbBot", 102, 80, 24, 26, "#C78B2E", 100003, 180),
            P("GeoOrbSpark", 98, 98, 8, 8, "#FFFDF2", 100002, 0, 0.95),
        ],
    }

    return [g_scarf, g_body, g_head, g_weapon]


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

    # 1. Portrait Spec: Left = Display Size (1.0x), Right = 200% Face Zoom Showcase!
    portrait_display = build_lumine_portrait_layers(cx=-355, cy=-15, s=1.18)
    # Keep head/face/collar layers only for the 200% Face Zoom so torso never bleeds outside the zoom panel
    portrait_face_zoom_all = build_lumine_portrait_layers(cx=340, cy=-110, s=2.36)
    face_exclude = ("Bodice", "Chest", "Sleeve", "Skirt", "ScarfBack", "GeoDiamondBg")
    portrait_face_zoom = [n for n in portrait_face_zoom_all if not n["name"].startswith(face_exclude)]
    portrait_count = count_images(portrait_display)

    portrait_spec = {
        "name": f"CP1 Lumine Geo Portrait ({portrait_count} primitives) + 200% Face Zoom",
        "canvasId": "pc-16-9",
        "coordMode": "center",
        "backgroundColor": "#151B2B",
        "layers": [
            # Left panel: Display portrait
            n_img("DisplayFrame", -355, -15, 540, 684, "#2B3552", 100001),
            n_img("DisplayBorder", -355, -15, 532, 676, "#1B2235", 100001),
            *portrait_display,
            # Right panel: 200% face zoom cleanly framed
            n_img("ZoomPanelFrame", 340, -15, 628, 684, "#2F4562", 100001),
            n_img("ZoomPanelBg", 340, -15, 620, 676, "#1B2235", 100001),
            *portrait_face_zoom,
            # Clean matte frame bars masking any halo overflow around the two panels
            n_img("MaskCenterBar", -28, 0, 114, 900, "#151B2B", 100001),
            n_img("MaskTopBar", 0, 392, 1620, 128, "#151B2B", 100001),
            n_img("MaskBotBar", 0, -405, 1620, 102, "#151B2B", 100001),
            n_img("MaskLeftBar", -715, 0, 180, 900, "#151B2B", 100001),
            n_img("MaskRightBar", 730, 0, 152, 900, "#151B2B", 100001),
            {
                "kind": "textbox", "name": "TitleL", "coordMode": "center",
                "x": -355, "y": 392, "w": 680, "h": 48, "fontSize": 21, "color": "#F3DFB2",
                "text": f"CP1 Lumine Geo Portrait — Display ({portrait_count} native prims)",
            },
            {
                "kind": "textbox", "name": "TitleR", "coordMode": "center",
                "x": 340, "y": 392, "w": 680, "h": 48, "fontSize": 21, "color": "#9BEBE0",
                "text": "200% Face Zoom Inspection (Zero Fragment Noise)",
            },
        ],
    }

    # 2. Standalone Lumine Portrait JSON (clean single-actor export for game integration)
    portrait_export = {
        "name": "CP1 Lumine Geo Hero Portrait",
        "primitiveCount": portrait_count,
        "layers": build_lumine_portrait_layers(0, 0, 1.0),
    }
    (OUT_DIR / "cp1_lumine_portrait.json").write_text(json.dumps(portrait_export, indent=2), encoding="utf8")

    # 3. Battle Figure Spec (standalone + group breakdown)
    fig_groups = build_lumine_battle_figure_groups(cx=0, cy=-10, s=1.35)
    fig_count = count_images(fig_groups)
    fig_group_counts = {g["name"]: count_images(g["children"]) for g in fig_groups}

    fig_export = {
        "name": "CP1 Lumine Geo Layered Battle Figure",
        "primitiveCount": fig_count,
        "animationGroups": fig_group_counts,
        "groups": build_lumine_battle_figure_groups(0, 0, 1.0),
    }
    (OUT_DIR / "cp1_lumine_battle_figure.json").write_text(json.dumps(fig_export, indent=2), encoding="utf8")

    fig_showcase_spec = {
        "name": f"CP1 Lumine Geo Battle Figure ({fig_count} primitives, 4 animation groups)",
        "canvasId": "pc-16-9",
        "coordMode": "center",
        "backgroundColor": "#171D2E",
        "layers": [
            n_img("StageGlow", 0, -20, 560, 560, "#4E689A", 106057, 0, 0.25),
            *fig_groups,
            {
                "kind": "textbox", "name": "FigTitle", "coordMode": "center",
                "x": 0, "y": 395, "w": 1520, "h": 48, "fontSize": 20, "color": "#F3DFB2",
                "text": f"CP1 Lumine Geo Battle Figure ({fig_count} native prims) | "
                        + " · ".join(f"{k}:{v}" for k, v in fig_group_counts.items()),
            },
        ],
    }

    # 4. Integration Preview: Lumine Battle Figure standing ON our CP1 Act 1 Battle Scene!
    act1_spec = json.loads((OUT_DIR / "cp1_act1_scene.spec.json").read_text(encoding="utf8"))
    hero_in_scene = build_lumine_battle_figure_groups(cx=-390, cy=-82, s=0.92)
    integration_spec = {
        "name": "CP1 Act 1 Twilight Stormterror Ruins + Lumine Geo Battle Figure",
        "canvasId": "pc-16-9",
        "coordMode": "center",
        "backgroundColor": "#0c1022",
        "layers": [
            *act1_spec["layers"],
            *hero_in_scene,
            {
                "kind": "textbox", "name": "Banner", "coordMode": "center",
                "x": 0, "y": 405, "w": 1200, "h": 44, "fontSize": 22, "color": "#F2DFB4",
                "text": f"CP1 Integration Preview: Act 1 Scene ({len(act1_spec['layers'])} prims) + Lumine Figure ({fig_count} prims) = {len(act1_spec['layers']) + fig_count} total!",
            },
        ],
    }

    # Save specs & render all 3 via simulator_render_helper.mjs in one batch!
    jobs = [
        {
            "specPath": str(OUT_DIR / "cp1_lumine_portrait_sheet.spec.json"),
            "savePath": str(OUT_DIR / "cp1_lumine_portrait_sheet.save.json"),
            "pngPath": str(OUT_DIR / "cp1_lumine_portrait_sheet.png"),
        },
        {
            "specPath": str(OUT_DIR / "cp1_lumine_battle_figure.spec.json"),
            "savePath": str(OUT_DIR / "cp1_lumine_battle_figure.save.json"),
            "pngPath": str(OUT_DIR / "cp1_lumine_battle_figure.png"),
        },
        {
            "specPath": str(OUT_DIR / "cp1_battle_integration_preview.spec.json"),
            "savePath": str(OUT_DIR / "cp1_battle_integration_preview.save.json"),
            "pngPath": str(OUT_DIR / "cp1_battle_integration_preview.png"),
        },
    ]
    Path(jobs[0]["specPath"]).write_text(json.dumps(portrait_spec, indent=2), encoding="utf8")
    Path(jobs[1]["specPath"]).write_text(json.dumps(fig_showcase_spec, indent=2), encoding="utf8")
    Path(jobs[2]["specPath"]).write_text(json.dumps(integration_spec, indent=2), encoding="utf8")

    batch_path = OUT_DIR / "hero_render_batch.json"
    batch_path.write_text(json.dumps(jobs, indent=2), encoding="utf8")

    res = subprocess.run(
        ["node", str(REPO_ROOT / "scripts/art/simulator_render_helper.mjs"), "--batch", str(batch_path)],
        capture_output=True, text=True, check=True, cwd=str(REPO_ROOT),
    )
    print(res.stdout)
    print(f"Portrait primitives: {portrait_count} | Battle Figure primitives: {fig_count} ({fig_group_counts})")


if __name__ == "__main__":
    main()

"""Build 75 bespoke 120x82 transparent foreground Genshin-style card icons for Ineffa (Defect).

Pipeline:
1. Author declarative 2D vector foreground icons -> art/cards/defect-ineffa-transparent/source-icons.json
2. Compile polygons (ear-clipping -> native-triangle-placement.py single-axis solve + exact masked=1
   right-triangle fallback), rectangles (100001), ellipses (100002), and triangles (100003) into
   21-column native runtime rows -> art/cards/defect-ineffa-transparent/native-icons-120x82.json
3. Rasterize directly from the final 21-column runtime rows using the exact 3D projection formula
   of scripts/art/transparent-card-icons.mjs to produce 120x82 and 60x41 visual review sheets.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import runpy
import statistics
import tempfile
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "art/cards/defect-ineffa-transparent"
SOURCE_PATH = OUT_DIR / "source-icons.json"
NATIVE_PATH = OUT_DIR / "native-icons-120x82.json"
DEFAULT_REVIEW_DIR = Path(
    os.environ.get("STH_ART_REVIEW_DIR", str(Path(tempfile.gettempdir()) / "sth-defect-icons-review"))
)

SOLVE = runpy.run_path(str(ROOT / "scripts/art/native-triangle-placement.py"))["solve"]

CANVAS_W = 120
CANVAS_H = 82
HALF_W = CANVAS_W / 2.0
HALF_H = CANVAS_H / 2.0
SAFE_X = 58.2
SAFE_Y = 39.2
MAX_CONTROLS = 60

SOURCE_REPO = "FurinyaWorks/Slay-the-Heavens"
SOURCE_COMMIT = "wave2-ineffa-icons-v1"
RENDER_PROFILE = "transparent-icons-120x82-v1"

# Nod-Krai Electro Automaton (Ineffa) multi-tone Genshin skill-icon palette
P = {
    # Deep structural shadows / bevels
    "abyss": "#1E2530",
    "slate_k": "#2E3947",
    "navy": "#1B2E4E",
    "indigo": "#2A2458",
    "slate_d": "#354C68",
    "teal_d": "#184F70",
    "void_d": "#3D2673",
    "amethyst_d": "#4A3E68",
    "amethyst": "#8E70D4",
    "crimson_d": "#78242C",
    "bronze_d": "#6E4622",
    "copper_d": "#6B533E",
    "copper": "#A88460",
    # Metallic automaton alloy
    "steel_m": "#566C82",
    "steel_d": "#5C7894",
    "steel": "#94B2CA",
    "ice_steel": "#C2D8E8",
    "steel_l": "#D8EAF6",
    "silver": "#EEF6FC",
    # Electro cyan family (signature)
    "cyan_m": "#2E8CB2",
    "cyan_d": "#1882B8",
    "cyan": "#28B8E8",
    "cyan_b": "#5CE6FF",
    "cyan_l": "#A8F4FF",
    # Frost / cryo family
    "frost_d": "#3B8EC4",
    "frost": "#7DD8F8",
    "frost_l": "#C8F3FF",
    # Dark / void violet family
    "void": "#6E4AC8",
    "void_b": "#9D78FF",
    "void_l": "#CEBAFF",
    # Energy gold / Nod-Krai brass
    "gold_d": "#B5721E",
    "gold": "#E09832",
    "gold_b": "#F7C95C",
    "gold_l": "#FFF0B3",
    # Plasma / overheat orange-red
    "plasma_d": "#C43C2B",
    "plasma": "#FF6B4A",
    "plasma_b": "#FFA84C",
    "plasma_l": "#FFD8B8",
    # Bio-tech / hologram emerald
    "mint_d": "#1E8A74",
    "mint": "#4CE0B3",
    "mint_l": "#B8FCE6",
    # Pure highlights
    "white": "#F7FCFF",
    # Wave 2 dark titanium & restrained midtone grounding swatches (S <= 0.44)
    "obsidian": "#18202B",
    "titanium_d": "#25303D",
    "titanium": "#415266",
    "steel_teal": "#4E7B8C",
    "steel_cyan": "#74AFC4",
    "frost_m": "#8AC4DF",
    "lavender_m": "#9E89CC",
    "lavender_l": "#C8B8EE",
    "mint_m": "#62A899",
    "crimson_m": "#9E363E",
}

DEFECT_STARTERS = [
    ("strike_blue", "attack"),
    ("defend_blue", "skill"),
    ("zap", "skill"),
    ("dualcast", "skill"),
]


def load_defect_roster() -> dict[str, str]:
    src = (ROOT / "src/lua/abyss_class_card_pools.lua").read_text(encoding="utf-8")
    m = re.search(r"\bdefect\s*=\s*\{([\s\S]*?)\n\s*\},", src)
    if not m:
        raise RuntimeError("Missing defect pool in abyss_class_card_pools.lua")
    roster = dict(DEFECT_STARTERS)
    for raw in m.group(1).splitlines():
        line = raw.strip()
        if not line or line.startswith("--"):
            continue
        rm = re.match(
            r'^\{"([a-z0-9_]+)","[^"]+","[^"]+","(?:common|uncommon|rare)","(attack|skill|power)",(?:true|false)\},?$',
            line,
        )
        if not rm:
            raise RuntimeError(f"Unexpected defect pool row: {line}")
        roster[rm.group(1)] = rm.group(2)
    if len(roster) != 75:
        raise RuntimeError(f"Expected 75 defect cards, found {len(roster)}")
    return roster


def hex_to_rgba(col: str) -> tuple[int, int, int, int]:
    h = P.get(col, col).lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def col_hex(col: str) -> str:
    return P.get(col, col).upper()


def clean_num(v: float) -> int | float:
    r = round(float(v), 6)
    if abs(r) < 1e-9:
        return 0
    if abs(r - round(r)) < 1e-7:
        return int(round(r))
    return r


def norm_angle(deg: float) -> float:
    a = (deg + 180.0) % 360.0 - 180.0
    if a <= -180.0:
        a = 180.0
    return a


def pt_rot(x: float, y: float, deg: float, cx: float = 0.0, cy: float = 0.0) -> list[float]:
    r = math.radians(deg)
    c, s = math.cos(r), math.sin(r)
    dx, dy = x - cx, y - cy
    return [clean_num(cx + dx * c - dy * s), clean_num(cy + dx * s + dy * c)]


def poly_rot(pts: list[tuple[float, float]], deg: float, cx: float = 0.0, cy: float = 0.0) -> list[list[float]]:
    return [pt_rot(x, y, deg, cx, cy) for x, y in pts]


def poly_shift(pts: list[tuple[float, float]], dx: float, dy: float) -> list[list[float]]:
    return [[clean_num(x + dx), clean_num(y + dy)] for x, y in pts]


def poly_scale(pts: list[tuple[float, float]], sx: float, sy: float, cx: float = 0.0, cy: float = 0.0) -> list[list[float]]:
    return [[clean_num(cx + (x - cx) * sx), clean_num(cy + (y - cy) * sy)] for x, y in pts]


class Canvas:
    """Declarative 2D vector shape collector for one 120x82 transparent card icon."""

    def __init__(self) -> None:
        self.shapes: list[dict[str, Any]] = []

    def rect(self, x: float, y: float, w: float, h: float, color: str, rot: float = 0.0) -> None:
        self.shapes.append({
            "kind": "rect",
            "x": clean_num(x), "y": clean_num(y),
            "w": clean_num(w), "h": clean_num(h),
            "rot": clean_num(norm_angle(rot)),
            "color": col_hex(color),
        })

    def ellipse(self, x: float, y: float, w: float, h: float, color: str, rot: float = 0.0) -> None:
        self.shapes.append({
            "kind": "ellipse",
            "x": clean_num(x), "y": clean_num(y),
            "w": clean_num(w), "h": clean_num(h),
            "rot": clean_num(norm_angle(rot)),
            "color": col_hex(color),
        })

    def circle(self, x: float, y: float, r: float, color: str) -> None:
        self.ellipse(x, y, r * 2.0, r * 2.0, color, 0.0)

    def iso(self, x: float, y: float, w: float, h: float, color: str, rot: float = 0.0) -> None:
        self.shapes.append({
            "kind": "iso",
            "x": clean_num(x), "y": clean_num(y),
            "w": clean_num(w), "h": clean_num(h),
            "rot": clean_num(norm_angle(rot)),
            "color": col_hex(color),
        })

    def tri(self, p0: tuple[float, float], p1: tuple[float, float], p2: tuple[float, float], color: str) -> None:
        self.shapes.append({
            "kind": "tri",
            "pts": [[clean_num(p0[0]), clean_num(p0[1])],
                    [clean_num(p1[0]), clean_num(p1[1])],
                    [clean_num(p2[0]), clean_num(p2[1])]],
            "color": col_hex(color),
        })

    def poly(self, pts: list[tuple[float, float] | list[float]], color: str) -> None:
        self.shapes.append({
            "kind": "poly",
            "pts": [[clean_num(p[0]), clean_num(p[1])] for p in pts],
            "color": col_hex(color),
        })

    def line(self, x0: float, y0: float, x1: float, y1: float, thickness: float, color: str) -> None:
        dx, dy = x1 - x0, y1 - y0
        length = math.hypot(dx, dy)
        if length < 0.05:
            return
        ang = math.degrees(math.atan2(dy, dx))
        self.rect((x0 + x1) / 2.0, (y0 + y1) / 2.0, length, thickness, color, ang)

    def diamond(self, x: float, y: float, rx: float, ry: float, color: str, rot: float = 0.0) -> None:
        pts = [(x, y + ry), (x + rx, y), (x, y - ry), (x - rx, y)]
        if abs(rot) > 1e-4:
            pts = [tuple(p) for p in poly_rot(pts, rot, x, y)]
        self.poly(pts, color)

    def hex_poly(self, x: float, y: float, rx: float, ry: float, color: str, rot: float = 90.0) -> None:
        pts = []
        for i in range(6):
            a = math.radians(rot + i * 60.0)
            pts.append((x + rx * math.cos(a), y + ry * math.sin(a)))
        self.poly(pts, color)

    def reg_poly(self, x: float, y: float, r: float, n: int, color: str, rot: float = 90.0) -> None:
        pts = []
        for i in range(n):
            a = math.radians(rot + i * 360.0 / n)
            pts.append((x + r * math.cos(a), y + r * math.sin(a)))
        self.poly(pts, color)

    def spark(self, x: float, y: float, r: float, color: str, rot: float = 0.0) -> None:
        """Crisp 4-point Genshin star glint in just 2 controls."""
        self.diamond(x, y, r * 0.28, r, color, rot)
        self.diamond(x, y, r, r * 0.28, color, rot)

    def orb(
        self, x: float, y: float, r: float,
        rim: str, body: str, bright: str, core: str = "white",
        highlight: bool = True,
    ) -> None:
        """Luminous layered orb in 4-5 native ellipse controls."""
        self.circle(x, y, r, rim)
        self.circle(x, y, r * 0.84, body)
        self.ellipse(x - r * 0.14, y + r * 0.14, r * 1.15, r * 1.05, bright, -25)
        if highlight:
            self.ellipse(x - r * 0.28, y + r * 0.28, r * 0.56, r * 0.42, core, -32)

    def ring_arc(
        self, cx: float, cy: float, r: float, thickness: float,
        a0: float, a1: float, segs: int, color: str,
        rx_scale: float = 1.0, ry_scale: float = 1.0, tilt: float = 0.0,
    ) -> None:
        """Smooth curved orbital arc built from clean rotated rectangle segments."""
        pts = []
        for i in range(segs + 1):
            a = math.radians(a0 + (a1 - a0) * i / segs)
            px = r * rx_scale * math.cos(a)
            py = r * ry_scale * math.sin(a)
            if abs(tilt) > 1e-4:
                rt = math.radians(tilt)
                px, py = px * math.cos(rt) - py * math.sin(rt), px * math.sin(rt) + py * math.cos(rt)
            pts.append((cx + px, cy + py))
        for i in range(segs):
            x0, y0 = pts[i]
            x1, y1 = pts[i + 1]
            dx, dy = x1 - x0, y1 - y0
            seg_len = math.hypot(dx, dy) + thickness * 0.35
            ang = math.degrees(math.atan2(dy, dx))
            self.rect((x0 + x1) / 2.0, (y0 + y1) / 2.0, seg_len, thickness, color, ang)

    def arrow_head(self, x: float, y: float, size: float, angle_deg: float, color: str) -> None:
        """Pointed arrowhead centered near (x,y) pointing along angle_deg (0 = +X)."""
        self.iso(x, y, size * 1.15, size * 1.25, color, angle_deg - 90.0)

    def chevron(self, x: float, y: float, span: float, depth: float, thick: float, angle_deg: float, color: str) -> None:
        """Bold directional chevron (2 controls), pointing along angle_deg (0 = +X)."""
        r = math.radians(angle_deg)
        ca, sa = math.cos(r), math.sin(r)
        def tx(lx: float, ly: float) -> tuple[float, float]:
            return (x + lx * ca - ly * sa, y + lx * sa + ly * ca)
        tip = tx(depth * 0.5, 0)
        up = tx(-depth * 0.5, span * 0.5)
        dn = tx(-depth * 0.5, -span * 0.5)
        self.line(up[0], up[1], tip[0], tip[1], thick, color)
        self.line(dn[0], dn[1], tip[0], tip[1], thick, color)

    def bolt(self, pts: list[tuple[float, float]], widths: list[float], color: str) -> None:
        """Tapered multi-segment jagged lightning bolt (1 quad/tri per segment)."""
        for i in range(len(pts) - 1):
            x0, y0 = pts[i]
            x1, y1 = pts[i + 1]
            dx, dy = x1 - x0, y1 - y0
            ln = math.hypot(dx, dy)
            if ln < 0.05:
                continue
            nx, ny = -dy / ln, dx / ln
            w0, w1 = widths[i] * 0.5, widths[i + 1] * 0.5
            if w1 < 0.2:
                self.tri((x0 + nx * w0, y0 + ny * w0), (x0 - nx * w0, y0 - ny * w0), (x1, y1), color)
            elif w0 < 0.2:
                self.tri((x0, y0), (x1 - nx * w1, y1 - ny * w1), (x1 + nx * w1, y1 + ny * w1), color)
            else:
                self.poly([
                    (x0 + nx * w0, y0 + ny * w0),
                    (x1 + nx * w1, y1 + ny * w1),
                    (x1 - nx * w1, y1 - ny * w1),
                    (x0 - nx * w0, y0 - ny * w0),
                ], color)

    def card_plate(self, x: float, y: float, w: float, h: float, rot: float, rim: str, body: str, gem: str) -> None:
        """Compact stylized card icon (4 controls)."""
        self.rect(x, y, w, h, rim, rot)
        self.rect(x, y, w - 3.6, h - 3.6, body, rot)
        self.diamond(x, y + 1.0, w * 0.22, h * 0.19, gem, rot)
        # tiny top-left accent dot
        p = pt_rot(x - w * 0.28, y + h * 0.30, rot, x, y)
        self.circle(p[0], p[1], 1.7, "gold_b")

    def crescent(self, cx: float, cy: float, r: float, thick: float, a0: float, a1: float, segs: int, color: str) -> None:
        """Tapered slash crescent (thin ends, thick middle)."""
        pts = []
        for i in range(segs + 1):
            t = i / segs
            a = math.radians(a0 + (a1 - a0) * t)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        ws = [max(0.1, thick * math.sin(math.pi * (i / segs))) for i in range(segs + 1)]
        self.bolt(pts, ws, color)

    def scale_shapes(self, sx: float, sy: float | None = None, dx: float = 0.0, dy: float = 0.0) -> None:
        """Uniformly scale and optionally recenter all shapes on this canvas (exact silhouette preserve)."""
        if sy is None:
            sy = sx
        for sh in self.shapes:
            kind = sh["kind"]
            if kind in ("rect", "ellipse", "iso"):
                sh["x"] = clean_num(sh["x"] * sx + dx)
                sh["y"] = clean_num(sh["y"] * sy + dy)
                sh["w"] = clean_num(sh["w"] * sx)
                sh["h"] = clean_num(sh["h"] * sy)
            elif kind in ("tri", "poly"):
                sh["pts"] = [[clean_num(px * sx + dx), clean_num(py * sy + dy)] for px, py in sh["pts"]]


# =============================================================================
# 75 BESPOKE DEFECT (INEFFA) CARD ICON DEFINITIONS
# =============================================================================

def icon_strike_blue(c: Canvas) -> None:
    # Diagonal Nod-Krai electro polearm lance lunge + electric arc slash
    c.crescent(-2, -3, 33, 6.5, -135, 25, 6, "cyan_d")
    c.crescent(-1, -2, 31, 3.6, -125, 20, 5, "cyan_b")
    # Spear shaft (dark backing + silver shaft + gold collar)
    c.line(-44, -26, 20, 14, 7.2, "navy")
    c.line(-43, -25.4, 19, 13.4, 4.0, "steel")
    c.line(-41, -24.2, 16, 11.6, 1.6, "silver")
    # Decorative Nod-Krai crossguard collar
    c.rect(6, 5.2, 6.5, 16, "gold_d", -32)
    c.rect(6, 5.2, 4.0, 14, "gold_b", -32)
    # Spearhead (layered diamond blade)
    tip = [(48, 32), (16, 20), (8, 6.5), (26, 10)]
    c.poly(poly_shift(tip, 1.5, -1.5), "navy")
    c.poly(tip, "cyan_b")
    c.poly([(46, 30.8), (19, 18), (13, 9.5), (26, 12.5)], "white")
    # Trailing spark bursts
    c.spark(-16, 18, 8.5, "cyan_b")
    c.spark(24, -14, 6.5, "gold_b")
    c.diamond(-34, -20, 4.5, 4.5, "gold_b", 32)
    c.scale_shapes(0.87, 0.87, -1.0, -1.0)


def icon_defend_blue(c: Canvas) -> None:
    # Compact Basic Defend: beveled dark-titanium & brushed-steel hexagonal armor shield with
    # focused cool-cyan core emblem (tightened ~12%, eBr=0%, crisp V~0.55 pop vs dark artwell).
    # 1. Compact dark-titanium side stabilizer brackets
    for s in (-1, 1):
        c.poly([(s * 26, 8), (s * 36, 4), (s * 34, -6), (s * 25, -4)], "obsidian")
        c.poly([(s * 27, 6.2), (s * 33.5, 3.2), (s * 32, -4.5), (s * 26, -3)], "steel")
        c.rect(s * 30.5, 0, 2.4, 7.5, "cyan_b", s * 10)
    # 2. Machined dark-titanium beveled hexagonal armor chassis (cleanly inside |y|<=31)
    c.hex_poly(0, -0.5, 28.5, 29.5, "obsidian", 90)
    c.hex_poly(0, 0, 25.0, 26.0, "steel", 90)
    # Upper-left specular titanium armor bevel
    c.poly([(0, 26), (-21.6, 13), (-21.6, -2), (0, 6)], "ice_steel")
    c.poly([(0, 26), (-21.6, 13), (0, 12)], "white")
    # Recessed dark armored inner hex plate
    c.hex_poly(0, 0, 19.5, 20.5, "obsidian", 90)
    c.hex_poly(0, 0, 16.5, 17.5, "steel_teal", 90)
    c.poly([(0, 17.5), (-14.2, 8.8), (0, 2)], "steel_cyan")
    # 3. Focused cool-cyan core diamond emblem
    c.diamond(0, 0, 9.4, 12.2, "obsidian")
    c.diamond(0, 0, 7.0, 9.4, "cyan_b")
    c.diamond(0, 1.0, 3.6, 5.0, "white")
    c.diamond(0, 25.5, 3.6, 3.6, "white")


def icon_zap(c: Canvas) -> None:
    # Iconic bold jagged thunderbolt surging from an electro core orb
    c.orb(-30, -14, 15.5, "indigo", "cyan_d", "cyan_b", "white")
    # Main bold Z-shaped lightning bolt spanning the full canvas
    c.poly([(-20, -10), (4, 24), (-6, 22), (34, 36), (6, -2), (18, 0), (-14, -30)], "navy")
    c.poly([(-18, -9), (6, 21), (-3, 20), (31, 34), (4, 1), (14, 2), (-12, -26)], "cyan_b")
    c.poly([(-12, -5), (7, 18), (1, 17), (25, 29), (4, 4), (10, 5), (-7, -18)], "white")
    # Crackling gold & cyan fork arcs
    c.bolt([(18, 16), (34, 20), (46, 10)], [4.6, 3.2, 0.2], "gold_b")
    c.bolt([(-30, 8), (-42, 22), (-26, 31)], [4.0, 2.8, 0.2], "cyan_b")
    c.spark(38, -14, 8.0, "gold_b")
    c.spark(-42, -24, 5.5, "cyan_b")


def icon_dualcast(c: Canvas) -> None:
    # Single radiant orb emitting TWO unmistakable sequential discharge shockwave crescents
    # Metallic automaton half-cradle framing the single frontmost orb
    c.ring_arc(-28, 0, 20.5, 4.6, 118, 242, 4, "navy")
    c.ring_arc(-28, 0, 20.5, 2.2, 124, 236, 4, "steel_l")
    # Single glowing electro orb (frontmost orb)
    c.orb(-28, 0, 14.5, "indigo", "cyan_d", "cyan_b", "white")
    c.circle(-26.5, 0.5, 5.8, "white")
    # 1st evoke discharge shockwave crescent (inner bright electro wave)
    c.ring_arc(-28, 0, 34.0, 6.2, -48, 48, 5, "navy", rx_scale=1.18, ry_scale=0.88)
    c.ring_arc(-28, 0, 34.0, 3.6, -46, 46, 5, "cyan_b", rx_scale=1.18, ry_scale=0.88)
    c.ring_arc(-28, 0, 34.0, 1.6, -40, 40, 3, "white", rx_scale=1.18, ry_scale=0.88)
    # 2nd evoke discharge shockwave crescent (outer amplified echo wave)
    c.ring_arc(-28, 0, 52.0, 6.4, -38, 38, 5, "teal_d", rx_scale=1.24, ry_scale=0.88)
    c.ring_arc(-28, 0, 52.0, 3.8, -36, 36, 5, "gold_b", rx_scale=1.24, ry_scale=0.88)
    c.ring_arc(-28, 0, 52.0, 1.7, -30, 30, 3, "white", rx_scale=1.24, ry_scale=0.88)
    # Twin synchronized forward discharge rays surging from the same single orb through both waves
    c.bolt([(-12, 6.5), (14, 14.5), (46, 21.5)], [3.6, 2.5, 0.2], "cyan_b")
    c.bolt([(-12, -6.5), (14, -14.5), (46, -21.5)], [3.6, 2.5, 0.2], "gold_b")
    # Crisp leading pulse spark at the double-evoke crest
    c.spark(48, 0, 9.2, "cyan_d")
    c.spark(48, 0, 6.2, "white")


def icon_ball_lightning(c: Canvas) -> None:
    # High-contrast surging Nod-Krai electro-projectile orb grounded by dark gunmetal
    # stabilizer collar & sleek steel slipstream (~39 prims, controlled saturation).
    # 1. Aerodynamic gunmetal-and-steel slipstream tail (left-to-right kinetic wedges)
    c.tri((-52, 13.5), (-8, 16.5), (-13, 8.5), "abyss")
    c.tri((-45, 13.0), (-11, 14.2), (-14, 10.5), "steel")
    c.tri((-54, 0), (-9, 5.2), (-9, -5.2), "abyss")
    c.tri((-48, 0), (-11, 2.7), (-11, -2.7), "ice_steel")
    c.tri((-49, -13.5), (-8, -16.5), (-13, -8.5), "abyss")
    c.tri((-42, -13.0), (-11, -14.2), (-14, -10.5), "steel")

    # 2. Gunmetal automaton containment collar cradling rear half of the sphere
    c.ring_arc(14, 0, 22.8, 6.4, 104, 256, 3, "abyss")
    c.ring_arc(14, 0, 22.8, 3.2, 108, 252, 3, "steel_m")
    c.ring_arc(14, 0, 23.6, 1.5, 118, 206, 2, "ice_steel")

    # 3. Tightly focused layered plasma-lightning sphere (clear gunmetal -> cyan -> white core)
    c.circle(15, 0, 20.2, "abyss")
    c.circle(15, 0, 17.0, "slate_k")
    c.circle(15, 0, 14.0, "cyan_m")
    c.ellipse(13.8, 1.4, 20.5, 18.8, "cyan_b", -22)
    c.circle(14.0, 1.8, 7.2, "white")

    # Rear metallic emitter mount node anchoring the mechanical silhouette
    c.rect(-8, 0, 7.8, 12.6, "abyss")
    c.rect(-8, 0, 4.6, 9.6, "ice_steel")
    c.rect(-8, 0, 2.2, 4.8, "copper")

    # 4. Crisp jagged directional lightning arcs (kept inside x<=52 for 0% bright edge bleed!)
    c.line(8, 19, 20, 31, 3.4, "gold_b")
    c.line(20, 31, 33, 24, 2.8, "gold_b")
    c.bolt([(33, 24), (45, 31)], [2.6, 0.2], "gold_b")

    c.line(33, 6, 44, 11, 3.2, "cyan_b")
    c.bolt([(44, 11), (52, 1)], [3.0, 0.2], "cyan_b")

    c.line(7, -18, 20, -30, 3.4, "cyan_b")
    c.line(20, -30, 34, -23, 2.8, "cyan_b")
    c.bolt([(34, -23), (46, -30)], [2.6, 0.2], "cyan_b")

    c.bolt([(31, -2), (43, 1), (50, -5)], [2.2, 1.5, 0.2], "white")
    c.spark(44, -13, 5.4, "gold_b")


def icon_tempest(c: Canvas) -> None:
    # Dark thundercloud crown over swirling cyclone funnel + cascading bolts
    # Storm cloud puffs
    c.ellipse(-18, 22, 34, 20, "indigo")
    c.ellipse(18, 21, 36, 20, "indigo")
    c.ellipse(0, 26, 44, 22, "slate_d")
    c.ellipse(-12, 25, 24, 13, "steel_d")
    c.ellipse(12, 26, 26, 12, "steel")
    # Swirling funnel tiers
    c.ellipse(0, 5, 42, 10, "cyan_d", -5)
    c.ellipse(2, -7, 30, 8.5, "cyan", 6)
    c.ellipse(-1, -18, 20, 7.0, "cyan_b", -6)
    c.ellipse(0, -28, 11, 5.0, "white", 4)
    # Cascading lightning bolts out of cloud
    c.bolt([(-22, 14), (-32, -2), (-22, -4), (-34, -26)], [5.2, 3.8, 3.2, 0.2], "gold_b")
    c.bolt([(24, 14), (34, 0), (24, -2), (36, -24)], [5.2, 3.8, 3.2, 0.2], "cyan_b")
    c.bolt([(0, 16), (-6, 0), (6, -4), (-2, -32)], [5.0, 3.8, 3.0, 0.2], "white")
    c.scale_shapes(0.87, 0.87, 0.0, -1.2)


def icon_thunder_strike(c: Canvas) -> None:
    # Single monumental converging white-cyan mega-thunderbolt shattering a dark-slate impact base
    # (breaks tempest triple-bolt duplication & zero Rare-gold clash, eBrt=0%).
    # 1. Shattered dark-slate impact crater slabs tilting outward at bottom
    c.ellipse(0, -25.5, 76, 13.5, "obsidian")
    c.ellipse(0, -25.0, 56, 9.0, "titanium")
    c.poly([(-42, -26), (-26, -15), (-10, -20), (-18, -31)], "abyss")
    c.poly([(-38, -25), (-26, -17.5), (-14, -21), (-20, -28.5)], "steel_m")
    c.poly([(-36, -24), (-26, -18), (-18, -21)], "ice_steel")
    c.poly([(42, -26), (26, -15), (10, -20), (18, -31)], "abyss")
    c.poly([(38, -25), (26, -17.5), (14, -21), (20, -28.5)], "steel_m")
    c.poly([(36, -24), (26, -18), (18, -21)], "ice_steel")
    # Secondary flying dark-slate splinters
    c.tri((-36, -10), (-26, -14), (-30, -4), "titanium_d")
    c.tri((36, -10), (26, -14), (30, -4), "titanium_d")
    # 2. Converging high-voltage side feed arcs pouring INTO the single monumental bolt
    c.bolt([(-30, 24), (-16, 14), (-6, 11)], [3.2, 2.2, 0.2], "steel_cyan")
    c.bolt([(32, 22), (17, 13), (6, 8)], [3.2, 2.2, 0.2], "steel_cyan")
    # 3. Single monumental jagged mega-thunderbolt (dark gunmetal rim -> cyan -> pure white core)
    c.bolt([(8, 30.5), (-13, 7.5), (10, 4.5), (-2, -23)], [15.0, 11.5, 10.5, 1.8], "abyss")
    c.bolt([(8, 30.0), (-12, 8.0), (9.5, 5.0), (-1.5, -22.5)], [10.6, 8.2, 7.2, 1.0], "cyan_b")
    c.bolt([(7.5, 29.2), (-9.5, 9.0), (7.5, 6.0), (-1.0, -20.5)], [5.0, 3.8, 3.4, 0.4], "white")
    # 4. Crisp impact shock flash at the shattered base
    c.ellipse(0, -22.5, 34, 6.5, "cyan_b")
    c.spark(-1, -21.5, 11.5, "white")
    c.diamond(-26, -4, 3.8, 6.0, "ice_steel", 32)
    c.diamond(26, -4, 3.8, 6.0, "ice_steel", -32)


def icon_storm(c: Canvas) -> None:
    # Dynamic swirling dark-slate thunderhead vortex discharging radial electric-cyan arcs
    # cleanly inside the Uncommon Power circle (eBr=0%, ~46 prims, zero chestplate confusion!).
    # 1. Swirling asymmetric dark-slate thunderhead spiral arms (curling clockwise inside r<=29)
    c.crescent(0, 0, 23.0, 12.0, 15, 185, 4, "obsidian")
    c.crescent(0, 0, 23.0, 12.0, 195, 365, 4, "obsidian")
    c.ring_arc(0, 0, 22.0, 6.8, 28, 170, 4, "titanium")
    c.ring_arc(0, 0, 22.0, 6.8, 208, 350, 4, "titanium")
    c.ring_arc(0, 0, 23.2, 2.8, 42, 150, 3, "steel")
    c.ring_arc(0, 0, 23.2, 2.8, 222, 330, 3, "steel_m")
    # Inner cyclonic shear rings tightening around the storm eye
    c.ring_arc(0, 0, 14.5, 3.2, 72, 212, 3, "steel_cyan")
    c.ring_arc(0, 0, 14.5, 3.2, 252, 392, 3, "ice_steel")
    # 2. Churning bright electro-cyclone eye at center
    c.orb(0, 0, 11.2, "obsidian", "steel_teal", "cyan_b", "white")
    c.spark(0, 0, 12.0, "white")
    # 3. 3 asymmetric radial electric-cyan discharge bolts bursting cleanly inside Power circle (r<=30)
    c.bolt([(8, 7), (18, 18), (25, 27)], [4.2, 2.8, 0.2], "cyan_b")
    c.bolt([(-9, 5), (-20, 13), (-28, 20)], [4.0, 2.6, 0.2], "ice_steel")
    c.bolt([(2, -9), (-5, -20), (-2, -29)], [4.2, 2.8, 0.2], "cyan_b")
    c.diamond(24, -14, 3.6, 3.6, "gold_b")
    c.diamond(-22, -16, 3.2, 3.2, "cyan_b")


def icon_static_discharge(c: Canvas) -> None:
    # Armored chevron plate discharging symmetric radial lightning arcs upon impact
    # Central metallic armor plate (angled diamond shield)
    c.poly([(0, 26), (22, 6), (14, -26), (0, -32), (-14, -26), (-22, 6)], "navy")
    c.poly([(0, 22), (18, 5), (11, -23), (0, -28), (-11, -23), (-18, 5)], "steel")
    c.poly([(0, 22), (-18, 5), (-11, -23), (0, -28)], "steel_l")
    # Impact fracture scar at center
    c.diamond(0, 0, 8, 10, "gold_b")
    c.diamond(0, 0, 4.2, 5.5, "white")
    # Left & right crackling static discharge arcs
    for s in (-1, 1):
        c.bolt([(s * 14, 14), (s * 28, 24), (s * 36, 14), (s * 50, 22)], [4.6, 3.4, 2.8, 0.2], "cyan_b")
        c.bolt([(s * 16, 0), (s * 30, 5), (s * 38, -6), (s * 52, -2)], [5.0, 3.6, 3.0, 0.2], "gold_b")
        c.bolt([(s * 14, -14), (s * 28, -24), (s * 38, -16), (s * 48, -26)], [4.4, 3.2, 2.6, 0.2], "cyan_b")
    c.spark(0, 32, 5.5, "cyan_b")


def icon_electrodynamics(c: Canvas) -> None:
    # Dual-pole Tesla coils bridging multi-node cyan-white plasma arcs through a central
    # sphere, grounded cleanly inside the circular Rare gold frame with gunmetal steel
    # pylons and brushed bronze-copper coil rings (zero gold-frame collision).
    # 1. Grounded stepped gunmetal steel plinth (well inside the circular Rare frame)
    c.rect(0, -28.5, 72, 9.2, "abyss")
    c.rect(0, -27.4, 66, 5.4, "steel_m")
    c.rect(0, -25.2, 58, 2.0, "ice_steel")
    # 2. Twin sculpted gunmetal steel Tesla coil pylons
    for s in (-1, 1):
        tx = s * 28.5
        c.rect(tx, -4, 12.2, 42, "abyss")
        c.rect(tx, -4, 8.0, 40, "steel_m")
        c.rect(tx - 1.8, -4, 2.6, 38, "ice_steel")
        # 3 crisp machined brushed-bronze insulator rings (separated from Rare champagne-gold!)
        for ry in (-16, -5, 6):
            c.rect(tx, ry, 16.6, 4.8, "abyss")
            c.rect(tx, ry + 0.3, 14.2, 2.6, "copper")
        # Top steel-slate insulator dome node
        c.orb(tx, 19.5, 8.2, "abyss", "steel_m", "ice_steel", "white")
    # 3. Central floating multi-node electro sphere
    c.orb(0, 12.5, 10.8, "abyss", "teal_d", "cyan_m", "white")
    c.circle(-1.0, 13.5, 5.4, "cyan_b")
    c.circle(-1.5, 14.0, 2.8, "white")
    # 4. Multi-node bridging & AoE branching plasma arcs (crisp 1-control line segments)
    c.line(-22, 20, -12, 26, 3.6, "cyan_b")
    c.line(-12, 26, -6, 17, 3.2, "cyan_b")
    c.line(22, 20, 12, 26, 3.6, "cyan_b")
    c.line(12, 26, 6, 17, 3.2, "cyan_b")
    c.line(-22, 11, -12, 4.5, 2.6, "white")
    c.line(-12, 4.5, -6, 10.5, 2.4, "white")
    c.line(22, 11, 12, 4.5, 2.6, "white")
    c.line(12, 4.5, 6, 10.5, 2.4, "white")
    # Twin compact outward AoE arc prongs staying well inside the circular Rare frame
    c.bolt([(-35, 22), (-42, 15)], [2.8, 0.2], "cyan_b")
    c.bolt([(35, 22), (42, 15)], [2.8, 0.2], "cyan_b")
    # Cool cyan-white upper focus glint (nudged down ~2px for crisp clearance below Rare title banner)
    c.spark(0, 27.3, 5.4, "cyan_b")
    c.rect(0, 27.3, 2.4, 2.4, "white", 45)


def icon_chaos(c: Canvas) -> None:
    # Four-element chaotic swirling nexus (Lightning cyan, Frost pale, Dark violet, Plasma orange)
    # Swirling asymmetric rings
    c.ring_arc(0, 0, 26, 4.2, 10, 95, 4, "cyan_b")
    c.ring_arc(0, 0, 26, 4.2, 100, 185, 4, "frost_l")
    c.ring_arc(0, 0, 26, 4.2, 190, 275, 4, "void_b")
    c.ring_arc(0, 0, 26, 4.2, 280, 365, 4, "plasma")
    # Central fractured vortex core
    c.circle(0, 0, 13, "indigo")
    c.poly([(-10, 4), (0, 12), (10, 2), (2, -11), (-8, -7)], "steel_l")
    c.diamond(0, 0, 6.5, 6.5, "white", 22)
    # 4 distinct elemental satellite motes
    c.orb(-30, 18, 9.5, "navy", "cyan", "cyan_b", "white")       # Lightning
    c.diamond(30, 18, 10, 11.5, "frost_l", 15)                   # Frost shard
    c.diamond(30, 18, 5, 6, "white", 15)
    c.orb(-30, -18, 9.5, "indigo", "void_d", "void_b", "void_l") # Dark
    c.orb(30, -18, 9.5, "crimson_d", "plasma", "plasma_b", "gold_l")  # Plasma


def icon_cold_snap(c: Canvas) -> None:
    # Sharp diagonal glacial lance thrusting through bursting ice splinters (grounded dark-steel shadow)
    # Outer shadow + main glacial blade
    blade = [(-44, -26), (14, 18), (48, 30), (24, 2), (-30, -32)]
    c.poly(poly_shift(blade, 2, -2), "abyss")
    c.poly(blade, "steel_teal")
    # Crisp upper faceted ice edge
    c.poly([(-42, -25), (14, 17), (47, 29), (4, 0)], "frost_m")
    c.poly([(-20, -12), (14, 15), (44, 28), (16, 8)], "white")
    # Bursting frost shards along slash
    c.diamond(-14, 18, 5.5, 11, "steel_m", -30)
    c.diamond(4, 25, 4.5, 8.5, "ice_steel", -18)
    c.diamond(28, -14, 6, 12, "titanium", 42)
    c.diamond(12, -22, 4.5, 8.5, "frost_m", 25)
    c.diamond(-34, 4, 4.5, 8, "cyan_b", -48)
    # Cross frost ring around thrust point
    c.ring_arc(12, 8, 16, 2.8, -50, 75, 4, "ice_steel")
    c.spark(42.5, 26.5, 6.2, "white")


def icon_coolheaded(c: Canvas) -> None:
    # Serene geometric frost prism inside a calm eye-halo + rising card-draw motes
    # Outer serene eye-halo arcs
    c.ring_arc(0, -2, 34, 4.0, 22, 158, 7, "teal_d", rx_scale=1.25, ry_scale=0.82)
    c.ring_arc(0, -2, 34, 4.0, 202, 338, 7, "teal_d", rx_scale=1.25, ry_scale=0.82)
    c.ring_arc(0, -2, 32, 2.4, 28, 152, 6, "frost", rx_scale=1.25, ry_scale=0.82)
    c.ring_arc(0, -2, 32, 2.4, 208, 332, 6, "frost", rx_scale=1.25, ry_scale=0.82)
    # Central frost crystal orb/prism
    c.hex_poly(0, -2, 19, 19, "teal_d", 90)
    c.hex_poly(0, -2, 16, 16, "frost", 90)
    c.poly([(0, 14), (-13.5, 6), (0, -2)], "frost_l")
    c.poly([(0, 14), (13.5, 6), (0, -2)], "white")
    c.diamond(0, -2, 5.5, 7.5, "cyan_b")
    # Rising crisp draw-crystal motes
    c.diamond(-34, 16, 5.5, 8.5, "frost_l")
    c.diamond(34, 16, 5.5, 8.5, "frost_l")
    c.spark(0, 29, 6.5, "white")


def icon_glacier(c: Canvas) -> None:
    # Twin towering jagged glacial mountain peaks behind a wide faceted ice wall
    # Rear secondary ice peak (left)
    c.poly([(-48, -28), (-22, 28), (4, -28)], "teal_d")
    c.poly([(-44, -28), (-22, 24), (-14, -28)], "frost")
    c.poly([(-22, 24), (-14, -28), (-4, -28)], "frost_d")
    # Hero towering right-center glacier peak
    c.poly([(-18, -28), (12, 36), (48, -28)], "navy")
    c.poly([(-14, -28), (12, 33), (14, -28)], "frost_l")
    c.poly([(12, 33), (14, -28), (44, -28)], "frost_d")
    c.poly([(-4, -28), (12, 31), (12, 2)], "white")
    # Foreground low crystalline barrier shelf
    c.poly([(-50, -32), (-34, -10), (-14, -16), (4, -6), (26, -15), (42, -9), (50, -32)], "teal_d")
    c.poly([(-46, -32), (-33, -13), (-14, -19), (4, -10), (24, -18), (40, -13), (46, -32)], "cyan_b")
    c.poly([(-14, -19), (4, -10), (14, -32), (-18, -32)], "frost_l")
    c.spark(12, 34, 6.0, "white")
    c.spark(-22, 28, 4.5, "frost_l")


def icon_chill(c: Canvas) -> None:
    # Iconic 6-pointed Nod-Krai mechanical snowflake / cryo-star
    # Dark backing halo
    c.hex_poly(0, 0, 20, 20, "teal_d", 90)
    # 3 crossing crystal axes (6 arms)
    for ang in (0, 60, 120):
        c.rect(0, 0, 66, 6.8, "teal_d", ang)
        c.rect(0, 0, 62, 4.2, "frost", ang)
        c.rect(0, 0, 58, 1.8, "white", ang)
    # 6 sharp arrowhead tips + side barbs
    for i in range(6):
        a = i * 60.0
        r = math.radians(a)
        tx, ty = 32 * math.cos(r), 32 * math.sin(r)
        c.diamond(tx, ty, 4.5, 7.5, "frost_l", a - 90)
        bx, by = 22 * math.cos(r), 22 * math.sin(r)
        c.chevron(bx, by, 13, 6.5, 2.8, a, "cyan_b")
    # Inner crystal hex core
    c.hex_poly(0, 0, 12, 12, "cyan_d", 90)
    c.hex_poly(0, 0, 9.5, 9.5, "frost_l", 90)
    c.diamond(0, 0, 4.8, 4.8, "white")


def icon_blizzard(c: Canvas) -> None:
    # Fierce diagonal howling snowstorm: sweeping wind ribbons + driven frost shards
    c.crescent(-10, 6, 44, 7.2, 145, 250, 4, "teal_d")
    c.crescent(-6, 8, 42, 4.0, 150, 245, 3, "frost")
    c.crescent(10, -8, 42, 7.2, -35, 70, 4, "teal_d")
    c.crescent(6, -10, 40, 4.0, -30, 65, 3, "frost_l")
    # Central spinning cryo-star vortex
    for ang in (20, 80, 140):
        c.rect(0, 0, 42, 3.6, "white", ang)
    c.orb(0, 0, 10, "teal_d", "cyan", "frost_l", "white")
    # Driving sharp icicle barrage flying top-right -> bottom-left
    shards = [(-38, 22, 11), (-16, 28, 9), (26, 24, 12), (-36, -12, 10), (36, -18, 11), (14, -27, 9)]
    for sx, sy, sz in shards:
        c.diamond(sx, sy, sz * 0.44, sz, "frost_l", -52)
        c.iso(sx + 1, sy + 1, sz * 0.4, sz * 0.85, "white", -52)
    c.scale_shapes(0.86, 0.86, 0.0, 0.0)


def icon_darkness(c: Canvas) -> None:
    # Gravitating dark orb singularity encircled by luminous violet accretion spirals (grounded obsidian core)
    c.crescent(0, 0, 30.5, 7.5, 20, 175, 4, "abyss")
    c.crescent(0, 0, 30.5, 7.5, 200, 355, 4, "abyss")
    c.crescent(0, 0, 28.5, 4.4, 30, 165, 4, "lavender_m")
    c.crescent(0, 0, 28.5, 4.4, 210, 345, 4, "lavender_m")
    # Inner tilted bright accretion ring
    c.ring_arc(0, 0, 24, 3.6, -160, 20, 5, "lavender_l", rx_scale=1.25, ry_scale=0.52, tilt=-22)
    # Central dark singularity sphere with radiant violet corona rim
    c.circle(0, 0, 19.5, "lavender_l")
    c.circle(0, 0, 17.5, "amethyst")
    c.circle(0, 0, 14.2, "titanium_d")
    c.circle(0, 0, 10.8, "obsidian")
    c.ellipse(-5, 5, 8.5, 4.8, "white", -35)
    # Orbiting void crystal shards
    c.diamond(-39, 14, 5.5, 8.5, "lavender_m", -25)
    c.diamond(39, -14, 5.5, 8.5, "lavender_m", -25)
    c.spark(26, 22, 6.2, "lavender_l")
    c.spark(-26, -22, 6.2, "lavender_l")


def icon_doom_and_gloom(c: Canvas) -> None:
    # Sweeping curved void-scythe slashing boldly across the frame, dragging a heavy dark orb
    # Sweeping razor-sharp scythe energy arc
    c.crescent(-6, -14, 46, 13.5, 18, 152, 5, "void_d")
    c.crescent(-6, -13, 45, 9.2, 22, 148, 5, "void_b")
    c.crescent(-6, -12, 44, 4.4, 28, 142, 4, "void_l")
    # Metallic scythe blade collar & angled shaft anchored at upper-right
    c.line(18, 22, 48, -28, 6.5, "navy")
    c.line(18, 22, 48, -28, 3.8, "steel_l")
    c.poly([(14, 26), (34, 18), (44, 0), (26, 12)], "silver")
    c.diamond(28, 15, 5.5, 5.5, "gold_b", 25)
    # Heavy luminous-rimmed dark orb dragged beneath the scythe arc
    c.circle(-12, -12, 17.5, "void_l")
    c.circle(-12, -12, 15.2, "void_b")
    c.circle(-12, -12, 12.0, "void_d")
    c.circle(-12, -12, 8.5, "indigo")
    c.ellipse(-16, -8, 7.2, 4.2, "white", -30)
    # Ominous shadow splinters
    c.diamond(-42, -18, 5.5, 8.5, "void_b", 35)
    c.diamond(14, -26, 5.0, 8.0, "void_b", -30)
    c.spark(44, 22, 6.5, "void_l")
    c.scale_shapes(0.86, 0.86, 0.0, -2.2)


def icon_recursion(c: Canvas) -> None:
    # Infinity / Mobius dual-loop orbit cycling an orb back into itself (dark gunmetal grounding)
    # Left & right loops
    c.ring_arc(-20, 0, 18, 5.2, 35, 325, 9, "abyss")
    c.ring_arc(20, 0, 18, 5.2, -145, 145, 9, "abyss")
    c.ring_arc(-20, 0, 18, 2.8, 45, 315, 8, "steel_cyan")
    c.ring_arc(20, 0, 18, 2.8, -135, 135, 8, "lavender_m")
    # Crossing infinity center bridge
    c.line(-10, -10, 10, 10, 5.2, "cyan_b")
    c.line(-10, 10, 10, -10, 5.2, "amethyst")
    # Directional arrowheads on each loop
    c.arrow_head(-18, 18, 9.5, 5, "white")
    c.arrow_head(18, -18, 9.5, 185, "lavender_l")
    # Glowing recursive orb at center intersection
    c.orb(0, 0, 9.5, "abyss", "copper", "gold_b", "white")


def icon_lock_on(c: Canvas) -> None:
    # Precision optical targeting reticle with 4 inward amber-crimson lock chevrons
    for a0 in (18, 108, 198, 288):
        c.ring_arc(0, 0, 30, 4.4, a0, a0 + 54, 3, "steel_d")
        c.ring_arc(0, 0, 30, 2.4, a0 + 3, a0 + 51, 2, "cyan_b")
    for a0 in (0, 90, 180, 270):
        c.ring_arc(0, 0, 16, 2.6, a0 + 14, a0 + 76, 2, "void_b")
    for ang in (0, 90, 180, 270):
        r = math.radians(ang)
        c.rect(28 * math.cos(r), 28 * math.sin(r), 14, 4.4, "plasma", ang)
        c.rect(26 * math.cos(r), 26 * math.sin(r), 10, 2.0, "gold_l", ang)
    c.orb(0, 0, 7.5, "crimson_d", "plasma", "plasma_b", "white")
    for sx in (-1, 1):
        for sy in (-1, 1):
            c.rect(sx * 36, sy * 26, 4.8, 4.8, "gold_b", 45)


def icon_reprogram(c: Canvas) -> None:
    # Split hexagon shifting polarity: dark-titanium/cyan circuit half vs copper-crimson physical half
    # Left half (electro cyan fading)
    c.poly([(-4, 28), (-28, 14), (-28, -14), (-4, -28)], "abyss")
    c.poly([(-6, 24), (-24, 12), (-24, -12), (-6, -24)], "titanium")
    c.rect(-15, 6, 11, 3.2, "steel_cyan")
    c.rect(-17, -4, 9, 3.2, "cyan_b")
    c.rect(-13, -13, 10, 3.2, "ice_steel")
    # Right half (crimson-copper surging up!)
    c.poly([(4, 28), (28, 14), (28, -14), (4, -28)], "abyss")
    c.poly([(6, 24), (24, 12), (24, -12), (6, -24)], "copper_d")
    c.poly([(6, 24), (24, 12), (24, 0), (6, 4)], "copper")
    # Vertical opposing swap arrows flanking the split
    c.line(-40, 14, -40, -14, 4.5, "amethyst_d")
    c.arrow_head(-40, -18, 9.5, -90, "lavender_l")
    c.line(40, -14, 40, 14, 4.5, "copper")
    c.arrow_head(40, 18, 9.5, 90, "gold_b")
    # Center glitch fracture line
    c.bolt([(0, 32), (-3, 10), (3, -10), (0, -32)], [3.2, 2.8, 2.8, 2.2], "white")


def icon_fusion(c: Canvas) -> None:
    # Blazing solar plasma core locked inside twin tilted magnetic gimbal rings
    # Back gimbal arcs
    c.ring_arc(0, 0, 32, 4.4, 20, 200, 7, "steel_d", rx_scale=1.22, ry_scale=0.52, tilt=28)
    c.ring_arc(0, 0, 32, 4.4, -20, 160, 7, "steel_d", rx_scale=1.22, ry_scale=0.52, tilt=-28)
    # Blazing solar plasma sphere
    c.circle(0, 0, 20.5, "crimson_d")
    c.circle(0, 0, 17.5, "plasma")
    c.circle(0, 0, 13.5, "plasma_b")
    c.circle(-2, 2, 9.2, "gold_l")
    c.circle(-3, 3, 5.2, "white")
    # Front gimbal arcs crossing in front
    c.ring_arc(0, 0, 32, 3.4, 200, 380, 7, "gold_b", rx_scale=1.22, ry_scale=0.52, tilt=28)
    c.ring_arc(0, 0, 32, 3.4, 160, 340, 7, "steel_l", rx_scale=1.22, ry_scale=0.52, tilt=-28)
    # Cardinal solar flare points
    c.spark(0, 31, 6.5, "gold_l")
    c.spark(0, -31, 6.5, "plasma_b")
    c.spark(-44, 0, 5.5, "gold_b")
    c.spark(44, 0, 5.5, "gold_b")


def icon_meteor_strike(c: Canvas) -> None:
    # Scorched dark-iron-slate faceted meteor plunging diagonally with controlled plasma-amber
    # comet tail, pulled inward ~12% for crisp margins and eBrt=0%.
    # 1. Controlled tapered atmospheric entry wake (outer smoke/iron -> crimson-amber -> hot inner spine)
    c.poly([(-46, 29), (10, 14), (22, -2), (-15, 31)], "abyss")
    c.poly([(-42, 26), (14, 10), (-2, -7), (-37, 13)], "copper_d")
    c.poly([(-35, 22), (16, 5), (4, -7), (-27, 13)], "crimson_m")
    c.poly([(-25, 16), (16, 1), (9, -6), (-17, 10)], "plasma")
    c.poly([(-14, 10), (16, -2), (12, -7), (-9, 6)], "gold_b")
    # 2. Heavy scorched dark-iron-slate faceted meteor boulder (lower-right focal mass, bold value planes!)
    c.poly([(2, 3), (22, 9), (37, -4), (33, -22), (13, -28), (-2, -14)], "obsidian")
    c.poly([(5, 1), (21, 6), (33, -5), (29, -19), (13, -24), (2, -12)], "titanium")
    # Lit upper-left iron-slate rocky facets so boulder volume reads unmistakably at 60x41 & 24x24
    c.poly([(5, 1), (21, 6), (18, -7), (2, -12)], "steel_m")
    c.poly([(6, 1), (19, 5), (14, -4), (4, -8)], "steel")
    c.poly([(8, 1), (17, 4), (12, -2)], "ice_steel")
    # Glowing magma fissures & incandescent atmospheric bow-shock on leading lower-right edge
    c.line(8, -5, 25, -13, 3.0, "plasma")
    c.line(18, -15, 27, -6, 2.4, "gold_b")
    c.crescent(18, -10, 20.5, 4.8, -118, 18, 4, "plasma")
    c.crescent(18, -10, 19.6, 2.5, -104, 8, 3, "gold_l")
    c.circle(23, -13, 3.8, "white")
    # 3. Trailing iron-slate & amber debris fragments (strictly inside safe margins)
    c.diamond(-10, -21, 4.8, 6.2, "steel_m", -35)
    c.diamond(33, 15, 4.2, 5.8, "copper", 25)
    c.diamond(-33, -5, 4.0, 5.5, "steel", -45)
    c.spark(28, -18, 6.2, "white")


def icon_turbo(c: Canvas) -> None:
    # Spinning turbocharger turbine wheel + blazing boost chevrons
    # Outer turbine housing ring
    c.circle(-12, 0, 27, "navy")
    c.circle(-12, 0, 23, "steel_d")
    c.circle(-12, 0, 19, "indigo")
    # 6 swept turbine blades
    for i in range(6):
        a = i * 60.0 + 15.0
        r = math.radians(a)
        c.iso(-12 + 11 * math.cos(r), 11 * math.sin(r), 9.5, 16, "cyan_b" if i % 2 == 0 else "steel_l", a - 62)
    # Central rotor hub
    c.orb(-12, 0, 8.5, "bronze_d", "gold", "gold_b", "white")
    # Rightward triple boost chevrons (speed / energy surge!)
    c.chevron(22, 0, 34, 15, 5.2, 0, "plasma")
    c.chevron(34, 0, 28, 13, 4.6, 0, "gold_b")
    c.chevron(45, 0, 22, 11, 3.8, 0, "gold_l")
    # Exhaust speed lines
    c.rect(32, 22, 26, 2.8, "cyan_b")
    c.rect(34, -22, 22, 2.8, "cyan_b")


def icon_double_energy(c: Canvas) -> None:
    # Twin spaced golden-amber energy cells linked by an electric surge bridge & tall upward energy arrow
    for sx in (-26, 26):
        c.rect(sx, -8, 24, 42, "navy")
        c.rect(sx, 16, 12, 6, "steel_l")
        c.rect(sx, -8, 19, 36, "bronze_d")
        for cy_bar, col in [(-19, "gold"), (-8, "gold_b"), (3, "gold_l")]:
            c.rect(sx, cy_bar, 14, 7.5, col)
    # Glowing cyan bridge & central tall upward energy surge arrow
    c.rect(0, -8, 28, 6.5, "cyan_b")
    c.rect(0, -8, 28, 2.6, "white")
    c.rect(0, 6, 7.2, 26, "cyan_b")
    c.arrow_head(0, 24, 14, 90, "cyan_b")
    c.arrow_head(0, 25, 8.5, 90, "white")
    c.spark(-46, 16, 6.5, "gold_b")
    c.spark(46, 16, 6.5, "gold_b")


def icon_aggregate(c: Canvas) -> None:
    # 4 outer data prisms channeling converging rays into a central golden accumulator (grounded shadows)
    corners = [(-38, 22), (38, 22), (-38, -22), (38, -22)]
    for cx, cy in corners:
        # Inward tractor beam
        c.line(cx * 0.72, cy * 0.72, 0, 0, 4.6, "titanium_d")
        c.line(cx * 0.68, cy * 0.68, 0, 0, 2.2, "steel_cyan")
        # Outer crystal node
        c.diamond(cx, cy, 10, 10, "abyss", 15)
        c.diamond(cx, cy, 7.2, 7.2, "steel", 15)
        c.diamond(cx, cy, 4.0, 4.0, "ice_steel", 15)
    # Central blazing accumulator diamond
    c.diamond(0, 0, 20, 24, "abyss")
    c.diamond(0, 0, 16, 19.5, "copper")
    c.diamond(0, 0, 11, 13.5, "gold_b")
    c.diamond(0, 1, 6, 7.5, "white")
    c.spark(0, 28.5, 5.0, "gold_l")
    c.spark(0, -28.5, 5.0, "gold_l")


def icon_overclock(c: Canvas) -> None:
    # Red-hot analog frequency gauge pushed past redline with venting heat sparks
    # Semi-circular dark metallic gauge face
    c.ring_arc(0, -12, 34, 9.5, 0, 180, 10, "navy")
    c.ring_arc(0, -12, 34, 6.2, 75, 175, 5, "cyan")
    c.ring_arc(0, -12, 34, 6.6, 35, 75, 3, "gold_b")
    c.ring_arc(0, -12, 34, 7.5, 0, 38, 3, "plasma")
    # Gauge inner ticks
    for a in (150, 120, 90, 60, 30):
        r = math.radians(a)
        c.rect(24 * math.cos(r), -12 + 24 * math.sin(r), 7, 2.4, "steel_l", a)
    # Base housing bar
    c.rect(0, -17, 74, 8, "steel_d")
    c.rect(0, -17, 68, 4, "steel")
    # Pegged needle pointing hard into redline (~18 deg)
    c.poly([(-4, -10), (38, 8), (34, -2), (-2, -16)], "crimson_d")
    c.poly([(-2, -11), (36, 6), (33, 0), (-1, -14)], "gold_l")
    # Pivot hub
    c.orb(0, -12, 8.5, "navy", "steel", "silver", "white")
    # Overheat vent sparks bursting off the redline!
    c.spark(44, 16, 8.0, "plasma")
    c.spark(36, 27, 6.0, "gold_b")
    c.diamond(48, -2, 4.5, 7, "plasma_b", -40)


def icon_hyperbeam(c: Canvas) -> None:
    # Sleek dark-titanium Nod-Krai rail-emitter firing a focused tapered energy beam into a
    # crisp plasma impact flare cleanly inside safe margins (eBrt=0%, grounded dk~30%).
    # 1. Left angled dark-titanium twin-rail emitter housing
    c.poly([(-48, 20), (-18, 15), (-14, -15), (-48, -20)], "obsidian")
    c.poly([(-45, 17), (-20, 13), (-18, 4), (-45, 7)], "titanium")
    c.poly([(-45, -17), (-20, -13), (-18, -4), (-45, -7)], "titanium_d")
    c.poly([(-43, 15.5), (-22, 12), (-22, 9.2), (-43, 12.2)], "ice_steel")
    # Recessed brushed-copper accelerator coils & cyan core aperture
    c.rect(-34, 0, 18, 8.5, "abyss")
    c.rect(-38, 0, 4.2, 11.5, "copper")
    c.rect(-29, 0, 4.2, 11.5, "copper")
    c.rect(-22, 0, 5.5, 9.5, "cyan_b")
    # 2. Crisp muzzle containment ring & focus lens
    c.ellipse(-13, 0, 9.5, 36, "abyss")
    c.ellipse(-12.5, 0, 6.2, 31, "steel_cyan")
    c.ellipse(-11.5, 0, 3.2, 22, "white")
    # 3. Focused tapered super-beam terminating cleanly at x=41 (zero edge bleed!)
    c.poly([(-12, 12.5), (37, 6.8), (44, 0), (37, -6.8), (-12, -12.5)], "abyss")
    c.poly([(-12, 9.6), (37, 5.2), (43, 0), (37, -5.2), (-12, -9.6)], "steel_teal")
    c.poly([(-11, 6.2), (37, 3.2), (42, 0), (37, -3.2), (-11, -6.2)], "cyan_b")
    c.poly([(-10, 2.8), (37, 1.4), (41, 0), (37, -1.4), (-10, -2.8)], "white")
    # 4. Mid-beam shock collar & clean plasma impact flare strictly inside safe zone (x<=51)
    c.ellipse(12, 0, 5.8, 23, "ice_steel")
    c.ellipse(12, 0, 2.8, 15, "white")
    c.circle(38.5, 0, 10.5, "crimson_m")
    c.circle(38.5, 0, 7.2, "plasma")
    c.spark(38.5, 0, 12.5, "gold_l")
    c.spark(38.5, 0, 7.8, "white")
    # Controlled upper/lower ionized shear streaks (well inside |y|<=24)
    c.bolt([(-6, 17), (16, 22), (33, 15)], [2.8, 2.0, 0.2], "steel_cyan")
    c.bolt([(-6, -17), (16, -22), (33, -15)], [2.8, 2.0, 0.2], "steel_cyan")


def icon_biased_cognition(c: Canvas) -> None:
    # Fractured dark-titanium neural prism with focused electric-violet power halo & clean
    # crimson-amber decay fissure cleanly inside the Rare Power circle (eBrt=0%).
    # 1. Outer neural halo ring (bold machined violet on left, fracturing crimson on right)
    c.ring_arc(-1, 0, 27.0, 6.6, 96, 264, 5, "obsidian")
    c.ring_arc(-1, 0, 27.0, 3.8, 100, 260, 5, "amethyst")
    c.ring_arc(-1, 0, 27.8, 1.8, 118, 225, 3, "lavender_l")
    # Fracturing right halo arcs (sheared outward with crimson-amber decay)
    c.ring_arc(2.5, 2.0, 27.0, 6.0, 16, 76, 3, "obsidian")
    c.ring_arc(2.5, 2.0, 27.0, 3.4, 19, 73, 3, "plasma")
    c.ring_arc(2.5, -2.0, 27.0, 6.0, -76, -16, 3, "obsidian")
    c.ring_arc(2.5, -2.0, 27.0, 3.4, -73, -19, 3, "lavender_m")
    # 2. Central fractured dark-titanium neural prism (bold high-contrast left vs sheared right)
    # Left intact prism half
    c.poly([(-1.5, 25), (-21.5, 2), (-1.5, -25)], "obsidian")
    c.poly([(-2.0, 21.5), (-17.5, 2), (-2.0, -21.5)], "steel_m")
    c.poly([(-2.5, 20.5), (-16.5, 2), (-2.5, 2)], "ice_steel")
    c.poly([(-3.0, 12.5), (-10.5, 1.5), (-3.0, -10.5)], "lavender_l")
    # Right fractured prism half (sheared slightly right & down)
    c.poly([(2.5, 23), (22, -1), (2.5, -25.5)], "obsidian")
    c.poly([(3.0, 19.5), (18, -1), (3.0, -22)], "titanium_d")
    c.poly([(3.5, 14.5), (14, -1), (3.5, -15.5)], "amethyst_d")
    c.poly([(3.5, 9), (10.5, -1), (3.5, -10)], "crimson_m")
    # 3. Clean glowing crimson-amber decay fissure slicing down the fracture seam
    c.bolt([(1, 29), (-2, 9), (3, -8), (0, -29)], [4.6, 3.8, 3.6, 2.0], "plasma")
    c.bolt([(1, 27), (-1.5, 9), (2.5, -8), (0, -26)], [2.2, 1.8, 1.8, 0.9], "gold_l")
    c.spark(0, 1, 10.5, "white")
    # Crisp detached decay shards cleanly inside the Power circle
    c.tri((22, 12), (30, 16), (26, 6), "plasma")
    c.tri((23, -10), (30, -15), (25, -18), "lavender_l")


def icon_multi_cast(c: Canvas) -> None:
    # Distinct cascading crystalline prism-emitter projecting 3 staggered multi-echo orb rings
    # (distinct from dualcast, grounded dark titanium, <= 52 prims, bold cov ~25%, eBrt=0%).
    # 1. Cascading staggered multi-echo elliptical orb rings (4 segs each -> 30 prims total)
    for ex, ey, rx, ry, col_rim, col_hi in [
        (31, 5, 10.5, 25.5, "ice_steel", "white"),
        (15, 0.5, 9.6, 21.5, "lavender_l", "white"),
        (-1, -4, 8.6, 17.0, "cyan_b", "white"),
    ]:
        c.ring_arc(ex, ey, 1.0, 6.4, -76, 76, 4, "abyss", rx_scale=rx, ry_scale=ry)
        c.ring_arc(ex, ey, 1.0, 3.8, -72, 72, 4, col_rim, rx_scale=rx, ry_scale=ry)
        c.ring_arc(ex, ey, 1.0, 1.8, -42, 42, 2, col_hi, rx_scale=rx, ry_scale=ry)
    # 2. Central refracted multi-echo focal beam piercing through all 3 rings
    c.line(-22, -6, 44, 8.5, 5.2, "abyss")
    c.line(-22, -6, 44, 8.5, 2.8, "cyan_b")
    c.line(-20, -6, 42, 8.0, 1.3, "white")
    # 3. Left faceted dark-titanium crystalline prism-emitter (bold diamond chassis!)
    c.poly([(-48, -6), (-29, 17), (-11, -6), (-29, -27)], "obsidian")
    c.poly([(-43.5, -6), (-29, 13.0), (-15.5, -6), (-29, -23.0)], "steel_m")
    c.poly([(-42.5, -6), (-29, 12.5), (-29, -6)], "ice_steel")
    c.diamond(-28, -6, 8.2, 11.0, "steel_teal")
    c.diamond(-28, -6, 4.8, 6.8, "white")
    # 4. Crisp staggered echo motes & leading diamond flare inside safe margin
    c.diamond(45, 8.5, 6.2, 6.2, "cyan_b")
    c.diamond(45, 8.5, 3.2, 3.2, "white")
    c.diamond(17, 24, 4.0, 5.4, "lavender_l")
    c.diamond(34, -20, 4.0, 5.4, "ice_steel")


def icon_amplify(c: Canvas) -> None:
    # Parabolic signal amplifier dish projecting nested resonance waves upward-right
    # (scaled in for eBrt=0%, toned top-right yellow wave rim vs Rare gold header)
    # Amplifier emitter dish (bottom-left)
    c.poly([(-46, -24), (-20, 4), (-10, -6), (-36, -34)], "abyss")
    c.poly([(-42, -23), (-21, -1), (-13, -8), (-34, -30)], "steel_l")
    c.orb(-24, -14, 8, "abyss", "copper", "gold_b", "white")
    # Nested expanding resonance wave arcs (toned away from Rare gold header collision)
    c.ring_arc(-22, -12, 24, 4.4, -15, 85, 5, "cyan_b")
    c.ring_arc(-22, -12, 38, 4.8, -12, 82, 6, "steel_cyan")
    c.ring_arc(-22, -12, 52, 4.4, -8, 78, 6, "ice_steel")
    # Twin boost diamond motif in upper-right
    c.diamond(30, 20, 8.5, 11, "cyan_b")
    c.diamond(30, 20, 4.5, 6, "white")
    c.spark(44, 4, 6.0, "ice_steel")
    c.scale_shapes(0.84, 0.84, -1.5, -2.5)


def icon_fission(c: Canvas) -> None:
    # Dynamic diagonal orb-splitting trajectory: dark-metal armored hemispheres shearing apart
    # along a 35-deg diagonal rupture with crisp core fragments erupting outward (eBr=0%, distinct from reprogram).
    # 1. Diagonal fission shockwave trail behind the separating halves
    c.line(-34, 21, 34, -21, 5.0, "abyss")
    c.line(-32, 20, 32, -20, 2.2, "steel_cyan")
    # 2. Upper-left cleaved dark-titanium orb hemisphere recoiling up-left
    ul_outer = [(-29, 25), (-11, 27), (-2, 15), (-14, 1), (-28, -3), (-37, 11)]
    ul_body = [(-27, 22), (-12, 24), (-5, 14), (-15, 4), (-26, 1), (-33, 12)]
    c.poly(ul_outer, "obsidian")
    c.poly(ul_body, "steel_m")
    c.poly([(-27, 22), (-12, 24), (-18, 12), (-33, 12)], "ice_steel")
    # Glowing exposed cyan reactor cross-section on inner cleaved face
    c.poly([(-5, 14), (-15, 4), (-21, 9), (-11, 18)], "cyan_b")
    c.poly([(-7, 13), (-14, 6), (-17, 9)], "white")
    # 3. Lower-right cleaved dark-titanium orb hemisphere recoiling down-right
    lr_outer = [(29, -25), (11, -27), (2, -15), (14, -1), (28, 3), (37, -11)]
    lr_body = [(27, -22), (12, -24), (5, -14), (15, -4), (26, -1), (33, -12)]
    c.poly(lr_outer, "obsidian")
    c.poly(lr_body, "titanium")
    c.poly([(27, -22), (33, -12), (22, -10), (14, -19)], "copper")
    # Glowing exposed plasma-amber reactor cross-section on inner cleaved face
    c.poly([(5, -14), (15, -4), (21, -9), (11, -18)], "plasma")
    c.poly([(7, -13), (14, -6), (17, -9)], "gold_l")
    # 4. Blazing perpendicular diagonal energy rift bursting through the split seam!
    c.diamond(0, 0, 5.5, 29.0, "abyss", -36)
    c.diamond(0, 0, 3.8, 25.0, "cyan_b", -36)
    c.diamond(0, 0, 2.0, 19.0, "white", -36)
    c.spark(0, 0, 11.5, "white")
    # 5. Crisp dark-metal & energized core fragments erupting cleanly inside safe margins
    for vx, vy, col_o, col_i, rot in [
        (-42, -8, "obsidian", "cyan_b", 24),
        (42, 8, "obsidian", "plasma", 24),
        (16, 23, "obsidian", "ice_steel", -30),
        (-16, -23, "obsidian", "gold_b", -30),
    ]:
        c.diamond(vx, vy, 5.6, 4.2, col_o, rot)
        c.diamond(vx, vy, 3.4, 2.4, col_i, rot)


def icon_rainbow(c: Canvas) -> None:
    # Optical glass triangular prism refracting white beam into electro-cyan, frost-blue, and void-violet/gold rays
    # Incoming white beam from left
    c.line(-54, -4, -10, 0, 5.2, "steel_l")
    c.line(-54, -4, -10, 0, 2.6, "white")
    # Outgoing 3 elemental refracted rays + mini orbs on right!
    c.poly([(6, 6), (52, 26), (52, 15), (9, 2)], "cyan_b")
    c.poly([(9, 2), (52, 5), (52, -5), (9, -2)], "frost_l")
    c.poly([(9, -2), (52, -15), (52, -26), (6, -6)], "void_b")
    # 3 tiny elemental orbs at right ends
    c.orb(48, 20, 6.2, "navy", "cyan", "cyan_b", "white", highlight=False)
    c.orb(48, 0, 6.2, "teal_d", "frost", "frost_l", "white", highlight=False)
    c.orb(48, -20, 6.2, "indigo", "void_d", "void_b", "void_l", highlight=False)
    # Central glass prism triangle
    c.iso(-4, -2, 40, 46, "navy")
    c.iso(-4, -2, 34, 39, "steel")
    c.iso(-4, -1, 26, 30, "frost_l")
    c.poly([(-4, 13), (-15, -14), (-3, -14)], "white")
    c.spark(-4, 26, 6.0, "gold_l")
    c.scale_shapes(0.87, 0.87, 0.0, 0.0)


def icon_claw(c: Canvas) -> None:
    # Three bold, cleanly separated parallel curved claw-slash gouges tearing diagonally across center
    slashes = [
        (-28, 12, -16, 22, 6, 30, 24, 24, 6.2, "cyan_b"),
        (-36, -4, -14, 8, 12, 12, 36, 2, 8.6, "cyan"),
        (-24, -22, -4, -10, 18, -8, 40, -18, 6.2, "cyan_b"),
    ]
    for x0, y0, x1, y1, x2, y2, x3, y3, w, col in slashes:
        pts = [(x0, y0), (x1, y1), (x2, y2), (x3, y3)]
        c.bolt(pts, [0.4, w * 1.15, w * 0.95, 0.3], "indigo")
        c.bolt([(px, py + 0.6) for px, py in pts], [0.2, w * 0.78, w * 0.66, 0.2], col)
        c.bolt([(px, py + 0.8) for px, py in pts], [0.1, w * 0.34, w * 0.28, 0.1], "white")
    # Razor-bright slash flares
    c.spark(36, 2, 7.5, "white")
    c.spark(24, 24, 6.0, "cyan_b")
    c.spark(-34, -22, 6.5, "gold_b")


def icon_go_for_the_eyes(c: Canvas) -> None:
    # Stylized geometric mechanical eye pierced by a high-speed cyan-gold needle strike
    # Eye almond frame
    c.poly([(-42, 0), (-16, 22), (16, 22), (42, 0), (16, -22), (-16, -22)], "navy")
    c.poly([(-36, 0), (-14, 18), (14, 18), (36, 0), (14, -18), (-14, -18)], "steel_l")
    c.poly([(-28, 0), (-11, 13), (11, 13), (28, 0), (11, -13), (-11, -13)], "indigo")
    # Iris & pupil
    c.orb(0, 0, 12.5, "void_d", "void", "void_b", "void_l")
    c.diamond(0, 0, 4.5, 9.5, "navy")
    # High-speed diagonal piercing needle bolt across the eye!
    c.poly([(-50, -28), (48, 28), (44, 18), (-42, -32)], "gold_d")
    c.poly([(-48, -26), (48, 28), (42, 21), (-44, -29)], "gold_b")
    c.line(-46, -26, 46, 26, 2.6, "white")
    # Impact stun sparks at eye center
    c.spark(0, 0, 11, "cyan_b")
    c.spark(36, 22, 6, "gold_l")


def icon_streamline(c: Canvas) -> None:
    # Sleek aerodynamic dart/wing-blade slicing horizontally right with slipstream speedlines
    # Trailing aerodynamic slipstream lines
    c.rect(-34, 18, 36, 3.2, "cyan_d")
    c.rect(-28, 10, 44, 3.6, "cyan_b")
    c.rect(-32, -10, 40, 3.6, "cyan_b")
    c.rect(-38, -18, 32, 3.2, "cyan_d")
    # Main sleek delta wing-blade dart pointing right
    c.poly([(-34, 0), (-14, 24), (52, 0), (-14, -24), (-4, 0)], "navy")
    c.poly([(-26, 0), (-10, 19), (47, 0), (-10, -19), (-2, 0)], "steel")
    # Upper lit wing facet & luminous nose core
    c.poly([(-22, 0), (-9, 17), (45, 0), (0, 0)], "steel_l")
    c.poly([(-4, 5), (38, 0), (-4, -5), (4, 0)], "cyan_b")
    c.poly([(8, 2.5), (44, 0), (8, -2.5)], "white")
    # Down-cost golden indicator chevron beneath
    c.spark(48, 0, 7.0, "gold_l")


def icon_sweeping_beam(c: Canvas) -> None:
    # Wide fan-shaped sweeping laser arc pivoting from a bottom-left turret emitter (grounded dark-titanium)
    # Sweeping wide laser cone
    c.poly([(-38, -22), (48, 34), (52, -26)], "titanium_d")
    c.poly([(-36, -21), (48, 24), (50, -14)], "steel_teal")
    c.poly([(-36, -21), (48, 10), (48, -4)], "cyan_b")
    c.poly([(-36, -21), (48, 3), (48, -1)], "white")
    # Sweeping arc wavefront on right edge
    c.ring_arc(-38, -22, 86, 4.5, -4, 38, 6, "ice_steel")
    # Corner turret emitter
    c.orb(-38, -22, 13, "abyss", "titanium", "ice_steel", "white")
    c.rect(-30, -18, 12, 7, "copper", 22)
    c.spark(44, 24, 6.0, "white")
    c.spark(46, -18, 5.5, "steel_cyan")


def icon_beam_cell(c: Canvas) -> None:
    # Compact emitter lens firing a tight piercing crimson-gold vulnerability beam into a cracked diamond
    c.rect(-42, 0, 20, 30, "navy")
    c.rect(-42, 0, 14, 24, "steel")
    c.rect(-45, 7, 8, 4, "cyan_b")
    c.rect(-45, -7, 8, 4, "cyan_b")
    c.rect(-32, 0, 7, 20, "gold_b")
    c.ellipse(-28, 0, 7, 18, "cyan_b")
    c.ellipse(-27, 0, 4, 12, "white")
    # Tight intense laser beam + muzzle shock ring
    c.ellipse(-16, 0, 6, 22, "plasma_b")
    c.rect(0, 0, 56, 10.5, "crimson_d")
    c.rect(0, 0, 56, 6.2, "plasma")
    c.rect(0, 0, 56, 2.8, "gold_l")
    # Right cracked target vulnerability diamond
    c.poly([(32, 24), (48, 4), (32, -24), (20, 0)], "navy")
    c.poly([(32, 20), (44, 4), (32, -20), (24, 0)], "void_b")
    c.poly([(32, 13), (39, 4), (32, -13), (27, 0)], "void_l")
    c.spark(26, 0, 12, "white")
    c.iso(38, 22, 6, 10, "plasma_b", -30)
    c.iso(38, -22, 6, 10, "plasma_b", 30)


def icon_barrage(c: Canvas) -> None:
    # Coordinated volley of 5 staggered glowing orb-darts streaking diagonally upward-right
    darts = [(-26, 18, "cyan_b"), (-2, 20, "gold_b"), (-24, -4, "frost_l"), (4, -2, "cyan_b"), (16, -20, "gold_b")]
    for dx, dy, col in darts:
        # Tail streak
        c.line(dx - 22, dy - 13, dx + 6, dy + 3.5, 4.6, "navy")
        c.line(dx - 20, dy - 12, dx + 6, dy + 3.5, 2.6, col)
        # Dart warhead
        c.iso(dx + 12, dy + 7, 9.5, 14, col, -59)
        c.circle(dx + 9, dy + 5.2, 3.0, "white")
    c.spark(44, 24, 6.5, "white")
    c.spark(36, -6, 5.5, "cyan_b")


def icon_sunder(c: Canvas) -> None:
    # Heavy vertical energy cleaver splitting a dark armored monolith into two tilting halves
    # Left & right cleaved monolith halves tilting outward
    c.poly([(-42, -26), (-36, 18), (-10, 20), (-6, -26)], "navy")
    c.poly([(-38, -23), (-33, 14), (-12, 16), (-9, -23)], "steel_d")
    c.poly([(-34, -20), (-30, 11), (-20, 12), (-22, -20)], "steel")
    c.poly([(42, -26), (36, 18), (10, 20), (6, -26)], "navy")
    c.poly([(38, -23), (33, 14), (12, 16), (9, -23)], "steel_d")
    c.poly([(22, -20), (20, 12), (30, 11), (34, -20)], "steel")
    # Blazing vertical energy cleaver blade slicing right down the middle!
    c.poly([(0, 37), (10, 18), (6, -26), (0, -35), (-6, -26), (-10, 18)], "gold_d")
    c.poly([(0, 35), (7, 17), (3.5, -24), (0, -32), (-3.5, -24), (-7, 17)], "gold_b")
    c.poly([(0, 32), (3.2, 14), (1.5, -24), (0, -29), (-1.5, -24), (-3.2, 14)], "white")
    # Cleave sparks flying from the fissure
    c.spark(0, 0, 11, "cyan_b")
    c.iso(-18, 28, 6, 10, "gold_b", 35)
    c.iso(18, 28, 6, 10, "gold_b", -35)


def icon_ftl(c: Canvas) -> None:
    # Hyper-velocity arrowhead dart breaking through twin elliptical warp-rings (grounded dark gunmetal)
    # Twin tilted warp rings
    c.ring_arc(-14, 0, 26, 3.6, 0, 360, 10, "titanium", rx_scale=0.38, ry_scale=1.0)
    c.ring_arc(12, 0, 32, 4.2, 0, 360, 10, "steel_cyan", rx_scale=0.38, ry_scale=1.0)
    # Trailing afterimage chevrons
    c.chevron(-36, 0, 24, 12, 4.2, 0, "amethyst_d")
    c.chevron(-20, 0, 28, 14, 4.8, 0, "steel_teal")
    # Blazing hyper-velocity nose dart punching through on right
    c.poly([(-4, 14), (52, 0), (-4, -14), (8, 0)], "abyss")
    c.poly([(0, 10.5), (49, 0), (0, -10.5), (10, 0)], "gold_b")
    c.poly([(10, 5.5), (46, 0), (10, -5.5), (16, 0)], "white")
    # Warp streaks
    c.rect(-24, 24, 34, 2.4, "steel_m")
    c.rect(-24, -24, 34, 2.4, "steel_m")


def icon_rip_and_tear(c: Canvas) -> None:
    # Savage X-shaped crossed dual claw slashes rending outward with violet-cyan splinters
    # Slash 1 (top-left -> bottom-right)
    c.poly([(-46, 26), (-32, 32), (46, -24), (34, -32)], "indigo")
    c.poly([(-44, 26), (-34, 30), (44, -24), (36, -30)], "cyan_b")
    c.poly([(-38, 23), (-33, 26), (38, -22), (34, -26)], "white")
    # Slash 2 (bottom-left -> top-right)
    c.poly([(-46, -24), (-34, -32), (46, 26), (32, 32)], "void_d")
    c.poly([(-44, -24), (-36, -30), (44, 26), (34, 30)], "void_b")
    c.poly([(-38, -22), (-34, -26), (38, 23), (33, 26)], "white")
    # Parallel secondary tear arcs
    c.line(-38, 8, 26, -32, 3.2, "plasma")
    c.line(-26, 32, 38, -8, 3.2, "cyan")
    # Central explosive X-cross flash
    c.spark(0, 0, 14, "gold_l")
    c.diamond(0, 30, 4.5, 7, "cyan_b")
    c.diamond(0, -30, 4.5, 7, "void_l")
    c.scale_shapes(0.89, 0.89, 0.0, 0.0)


def icon_scrape(c: Canvas) -> None:
    # Serrated mechanical gear-talon raking right through fanned data cards with golden sparks
    c.card_plate(-28, -10, 20, 28, 14, "navy", "steel_d", "cyan")
    c.card_plate(-8, -12, 20, 28, 0, "navy", "steel", "cyan_b")
    c.card_plate(12, -14, 20, 28, -14, "navy", "steel_l", "gold_b")
    # Curved serrated scraping blade sweeping right across the cards
    c.crescent(6, -18, 36, 10.5, 28, 158, 5, "navy")
    c.crescent(6, -17, 35, 6.8, 32, 154, 5, "steel_l")
    # 5 sharp serrated gear teeth biting along outer arc
    for a in (44, 70, 96, 122, 148):
        r = math.radians(a)
        c.iso(6 + 41 * math.cos(r), -17 + 41 * math.sin(r), 8.0, 11, "cyan_b", a - 90)
    # Mechanical pivot hub on right
    c.orb(34, -10, 10.5, "navy", "gold", "gold_b", "white")
    c.spark(-34, 14, 8.0, "gold_b")
    c.spark(-16, 26, 6.0, "white")


def icon_all_for_one(c: Canvas) -> None:
    # Sweeping dark-steel magnetic strike arc pulling 3 glowing zero-cost card chevrons inward
    # straight into the right-side impact point (breaks aggregate twin, grounded dk~28%, eBrt=0%).
    # 1. Sweeping asymmetric dark-titanium kinetic strike arc (left-bottom sweeping into right impact!)
    c.crescent(-2, -14, 42, 13.0, 2, 136, 5, "obsidian")
    c.crescent(-2, -13, 41, 8.2, 6, 132, 5, "steel_m")
    c.crescent(-2, -12, 41, 3.6, 10, 122, 4, "ice_steel")
    # 2. Converging magnetic pull streams drawing 3 zero-cost cards into the impact focus (22, -4)
    cards = [(-36, 16, -24), (-38, -10, 14), (-14, -23, 38)]
    for cx, cy, rot in cards:
        c.line(cx + 6, cy, 22, -4, 3.6, "titanium_d")
        c.line(cx + 6, cy, 22, -4, 1.8, "cyan_b")
        # Compact angled zero-cost card chevron plate (crisp silver-ice face for 24x24 pop)
        c.rect(cx, cy, 14.0, 18.0, "abyss", rot)
        c.rect(cx, cy, 10.2, 14.2, "ice_steel", rot)
        c.circle(cx, cy, 3.2, "abyss")
        c.circle(cx, cy, 1.9, "cyan_b")
    # 3. Forward kinetic impact spearhead & focal magnetic convergence burst on the right
    c.poly([(10, 14), (48, -4), (10, -20), (18, -4)], "obsidian")
    c.poly([(14, 10), (44, -4), (14, -16), (21, -4)], "steel_m")
    c.poly([(17, 7.5), (42, -4), (21, -4)], "ice_steel")
    c.circle(23, -4, 9.2, "abyss")
    c.circle(23, -4, 6.6, "cyan_b")
    c.spark(23, -4, 15.0, "white")
    c.diamond(43, -4, 5.4, 3.4, "gold_b")


def icon_compile_driver(c: Canvas) -> None:
    # Stepped mechanical piston-spear driving rightward through 3 glowing orbiting elemental dots
    # Horizontal drive shaft & stepped pistons
    c.rect(-24, 0, 48, 14, "navy")
    c.rect(-24, 0, 44, 9.5, "steel")
    c.rect(-38, 0, 10, 22, "steel_d")
    c.rect(-22, 0, 9, 26, "steel_l")
    c.rect(-8, 0, 8, 20, "gold_b")
    # Heavy pointed compiler spearhead on right
    c.poly([(0, 18), (50, 0), (0, -18), (8, 0)], "navy")
    c.poly([(4, 13.5), (46, 0), (4, -13.5), (11, 0)], "cyan_b")
    c.poly([(12, 7), (43, 0), (12, -7), (16, 0)], "white")
    # 3 distinct orb-synergy nodes orbiting above & below
    c.orb(-16, 26, 6.5, "navy", "cyan", "cyan_b", "white", highlight=False)
    c.orb(12, 26, 6.5, "teal_d", "frost", "frost_l", "white", highlight=False)
    c.orb(-4, -26, 6.5, "indigo", "void_d", "void_b", "void_l", highlight=False)


def icon_rebound(c: Canvas) -> None:
    # Sharp V-shaped glowing ricochet trajectory bouncing off a right-side deflector shield wall
    # Right-side angled metallic deflector wall with bracket mounts
    c.poly([(30, 32), (46, 28), (42, -28), (26, -32)], "navy")
    c.rect(35, 0, 7.5, 56, "steel", -8)
    c.rect(33.5, 0, 3.6, 52, "steel_l", -8)
    c.rect(31.5, 0, 2.6, 46, "cyan_b", -8)
    c.diamond(39, 24, 4, 4, "gold_b")
    c.diamond(33, -24, 4, 4, "gold_b")
    # Incoming lower trajectory (left -> wall)
    c.line(-44, -24, 28, 0, 7.6, "navy")
    c.line(-44, -24, 28, 0, 4.4, "cyan")
    c.line(-44, -24, 28, 0, 2.0, "cyan_b")
    # Outgoing ricochet return trajectory (wall -> top-left)
    c.line(28, 0, -34, 24, 8.2, "bronze_d")
    c.line(28, 0, -34, 24, 4.6, "gold_b")
    c.line(28, 0, -30, 22, 2.2, "white")
    c.arrow_head(-40, 26, 14, 158, "gold_b")
    c.arrow_head(-38, 25, 8.5, 158, "white")
    # Bright impact shockwave & flash on wall
    c.ring_arc(28, 0, 13, 2.8, 110, 250, 4, "cyan_b")
    c.spark(28, 0, 14, "white")


def icon_melter(c: Canvas) -> None:
    # Searing orange-gold thermal lance piercing straight through a broad melting frost-blue shield
    # Broad chunkier shield on right cleaved into melting upper & lower halves
    c.poly([(8, 28), (38, 24), (44, 6), (10, 6)], "teal_d")
    c.poly([(12, 24), (34, 20), (39, 7), (14, 7)], "frost")
    c.poly([(12, 24), (26, 21), (26, 8), (14, 8)], "frost_l")
    c.rect(26, 6.5, 28, 3.2, "plasma")
    c.poly([(10, -6), (44, -6), (36, -24), (16, -32)], "teal_d")
    c.poly([(14, -7), (39, -7), (32, -21), (18, -28)], "frost")
    c.rect(26, -6.5, 28, 3.2, "plasma")
    # Molten dripping beads falling from melted gap
    c.ellipse(26, -30, 6.5, 9.5, "plasma_b")
    c.ellipse(39, -24, 5.5, 8.0, "frost_l")
    # Searing thermal lance blasting left -> right through shield
    c.poly([(-52, 8), (48, 3.5), (54, 0), (48, -3.5), (-52, -8)], "crimson_d")
    c.poly([(-50, 5.5), (46, 2.2), (52, 0), (46, -2.2), (-50, -5.5)], "plasma")
    c.poly([(-48, 2.6), (46, 1.0), (46, -1.0), (-48, -2.6)], "gold_l")
    # Thermal flare at breach point
    c.spark(18, 0, 14, "white")
    c.spark(-42, 0, 8, "plasma_b")


def icon_core_surge(c: Canvas) -> None:
    # Dark-titanium armored reactor core bursting outward with sharp electric-cyan discharge spears
    # (replaces flat neon S>.45=96% blotch with crisp Nod-Krai armor contrast & eBrt=0%).
    # 1. 4 heavy dark-titanium armored blast petals opening diagonally outward from the core
    for ang in (45, 135, 225, 315):
        r = math.radians(ang)
        ca, sa = math.cos(r), math.sin(r)
        tx, ty = -sa, ca
        # Outer dark titanium petal polygon (2 tris) + lit silver-steel inner bevel (1 tri)
        p_in = (13.0 * ca, 11.5 * sa)
        p_out_l = (32.0 * ca + 10.0 * tx, 27.0 * sa + 9.0 * ty)
        p_out_m = (37.0 * ca, 31.0 * sa)
        p_out_r = (32.0 * ca - 10.0 * tx, 27.0 * sa - 9.0 * ty)
        c.poly([p_in, p_out_l, p_out_m, p_out_r], "obsidian")
        c.poly([
            (15.5 * ca, 13.5 * sa),
            (30.0 * ca + 7.2 * tx, 25.0 * sa + 6.4 * ty),
            (33.5 * ca, 28.0 * sa),
            (30.0 * ca - 7.2 * tx, 25.0 * sa - 6.4 * ty),
        ], "steel_m")
        c.tri(
            (16.5 * ca, 14.5 * sa),
            (29.0 * ca + 6.0 * tx, 24.0 * sa + 5.2 * ty),
            (32.5 * ca, 27.0 * sa),
            "ice_steel",
        )
    # 2. 4 sharp cardinal electric-cyan discharge spears piercing outward inside safe zone
    c.diamond(0, 0, 50, 9.8, "abyss")
    c.diamond(0, 0, 9.8, 32.5, "abyss")
    c.diamond(0, 0, 46, 6.6, "cyan_b")
    c.diamond(0, 0, 6.6, 30.0, "cyan_b")
    c.diamond(0, 0, 38, 3.0, "white")
    c.diamond(0, 0, 3.0, 24.0, "white")
    # 3. Heavy machined hexagonal dark-titanium reactor bezel & overloaded focal heart
    c.hex_poly(0, 0, 18.0, 18.0, "obsidian", 90)
    c.hex_poly(0, 0, 14.5, 14.5, "steel", 90)
    c.hex_poly(0, 0, 11.2, 11.2, "abyss", 90)
    c.orb(0, 0, 9.0, "steel_teal", "cyan_b", "ice_steel", "white")
    c.diamond(0, 0, 5.0, 5.0, "white")


def icon_leap(c: Canvas) -> None:
    # Bold unified upward-arching thruster jump: armored wing-chevron launching on a luminous booster arc
    # Sweeping thick cyan trajectory boost ribbon
    c.crescent(-6, -24, 48, 11.5, 32, 148, 5, "navy")
    c.crescent(-6, -23, 48, 7.6, 36, 144, 5, "cyan_b")
    c.crescent(-6, -22, 48, 3.6, 44, 136, 4, "white")
    # Hot booster thruster jet cone blasting from launch pad bottom-left
    c.poly([(-46, -28), (-20, -2), (-8, -14), (-34, -32)], "crimson_d")
    c.poly([(-42, -26), (-18, -4), (-11, -12), (-32, -29)], "plasma")
    c.poly([(-34, -22), (-16, -6), (-13, -10), (-28, -24)], "gold_l")
    # Thruster shock ring
    c.ellipse(-26, -15, 20, 7, "cyan_b", -42)
    # Vaulting bold armored automaton wing-chevron soaring upper-right!
    c.poly([(14, 32), (46, 6), (30, -6), (12, 12), (-12, -2), (-20, 14)], "navy")
    c.poly([(14, 27), (41, 6), (29, -1), (12, 15), (-7, 3), (-14, 13)], "steel_l")
    c.poly([(14, 24), (34, 8), (12, 17), (-4, 8)], "white")
    c.diamond(14, 18, 5.5, 5.5, "gold_b")
    c.spark(14, 33, 6.5, "gold_l")
    c.spark(46, -12, 6.0, "cyan_b")


def icon_steam_barrier(c: Canvas) -> None:
    # Rounded pressurized bronze-silver valve shield billowing pale steam clouds
    for sx, sy, rx, ry, col in [
        (-34, 10, 28, 22, "steel_d"), (34, 10, 28, 22, "steel_d"),
        (-32, 8, 24, 19, "steel"), (32, 8, 24, 19, "steel"),
        (-28, -14, 24, 18, "steel_l"), (28, -14, 24, 18, "steel_l"),
        (0, 22, 36, 19, "frost_l"), (-22, 18, 22, 16, "white"), (22, 18, 22, 16, "white"),
        (-38, -2, 14, 12, "frost_l"), (38, -2, 14, 12, "frost_l"),
    ]:
        c.ellipse(sx, sy, rx, ry, col)
    # Central pressurized metallic valve-shield disc
    c.circle(0, -3, 24, "navy")
    c.circle(0, -3, 20.5, "steel_d")
    c.circle(0, -3, 16.5, "bronze_d")
    c.circle(0, -3, 13.5, "gold")
    # Cross valve wheel bars + rivets
    c.rect(0, -3, 26, 4.6, "silver", 45)
    c.rect(0, -3, 26, 4.6, "silver", -45)
    for ang in (0, 90, 180, 270):
        r = math.radians(ang)
        c.circle(18.5 * math.cos(r), -3 + 18.5 * math.sin(r), 2.2, "gold_b")
    c.orb(0, -3, 6.5, "navy", "cyan", "cyan_b", "white")


def icon_charge_battery(c: Canvas) -> None:
    # Angled futuristic energy battery cylinder with glowing charge bars & lightning bolt
    rot = -22.0
    # Outer metallic casing
    c.rect(0, 0, 62, 36, "navy", rot)
    c.rect(0, 0, 56, 30, "steel_d", rot)
    # Positive terminal cap on upper-right
    cap = pt_rot(33, 0, rot)
    c.rect(cap[0], cap[1], 8, 16, "gold_b", rot)
    # 3 glowing charge segments inside
    for lx, col in [(-16, "cyan"), (0, "cyan_b"), (16, "gold_b")]:
        p = pt_rot(lx, 0, rot)
        c.rect(p[0], p[1], 11, 21, col, rot)
    # Crisp central lightning bolt emblem across battery
    c.bolt([(-6, 18), (6, 2), (-2, 0), (10, -18)], [5.2, 4.0, 3.8, 0.5], "navy")
    c.bolt([(-6, 18), (6, 2), (-2, 0), (10, -18)], [3.2, 2.5, 2.3, 0.3], "white")
    c.spark(36, 14, 6.5, "gold_l")
    c.spark(-36, -14, 5.5, "cyan_b")


def icon_stack(c: Canvas) -> None:
    # Staggered isometric tower of 4 beveled armor plates with crisp dark-slate undersides
    # (shrunk ~18% inside margins for eBr=0% and unmistakable stepped "Stack" silhouette).
    layers = [
        (-4.0, -17.5, "steel_m", "obsidian", "titanium_d"),
        (4.5, -7.0, "steel", "obsidian", "titanium_d"),
        (-3.5, 3.5, "ice_steel", "obsidian", "titanium"),
        (3.5, 14.0, "steel_cyan", "abyss", "steel_teal"),
    ]
    w = 30.0
    h_top = 8.4
    thick = 5.4
    for ox, y, col_top, col_left, col_right in layers:
        # Left shaded & right mid-dark underside bevel slabs (2 crisp 4-pt quads = 4 tris per plate)
        c.poly([(ox - w, y), (ox, y - h_top), (ox, y - h_top - thick), (ox - w, y - thick)], col_left)
        c.poly([(ox, y - h_top), (ox + w, y), (ox + w, y - thick), (ox, y - h_top - thick)], col_right)
        # Beveled isometric diamond top face
        c.poly([(ox, y + h_top), (ox + w, y), (ox, y - h_top), (ox - w, y)], col_top)
    # Topmost crisp cyan-white highlight plate glint
    ox_top, y_top = 3.5, 14.0
    c.poly([(ox_top, y_top + 6.2), (ox_top + 19, y_top), (ox_top, y_top - 6.2), (ox_top - 19, y_top)], "cyan_b")
    c.diamond(ox_top, y_top, 9.0, 3.4, "white")
    # Compact ascending stack indicators cleanly inside safe margins
    c.chevron(-37, 12, 11, 5.5, 2.6, 90, "steel_cyan")
    c.chevron(39, 12, 11, 5.5, 2.6, 90, "gold_b")


def icon_auto_shields(c: Canvas) -> None:
    # Twin autonomous wing-shields deploying symmetrically around a central sensor eye (grounded titanium)
    # Central sensor drone eye
    c.hex_poly(0, 0, 14, 14, "abyss", 90)
    c.orb(0, 0, 9.5, "abyss", "steel_teal", "cyan_b", "white")
    # Projector beams to twin wing-shields
    c.line(-13, 0, -28, 0, 4.0, "steel_cyan")
    c.line(13, 0, 28, 0, 4.0, "steel_cyan")
    # Left & right curved armored wing-shields
    for s in (-1, 1):
        c.poly([(s * 24, 24), (s * 44, 14), (s * 48, 0), (s * 44, -14), (s * 24, -24), (s * 31, 0)], "abyss")
        c.poly([(s * 28, 20), (s * 41, 12), (s * 44, 0), (s * 41, -12), (s * 28, -20), (s * 34, 0)], "titanium")
        c.poly([(s * 31, 14), (s * 39, 8), (s * 41, 0), (s * 39, -8), (s * 31, -14), (s * 35, 0)], "ice_steel")
    c.spark(0, 28, 6.0, "gold_b")
    c.spark(0, -28, 6.0, "gold_b")


def icon_reinforced_body(c: Canvas) -> None:
    # Heavy interlocking mech-chest armor plating with shoulder pauldrons & glowing sternum core
    # Heavy shoulder pauldrons
    for s in (-1, 1):
        c.poly([(s * 16, 26), (s * 46, 18), (s * 50, -4), (s * 34, -14), (s * 16, 4)], "navy")
        c.poly([(s * 18, 22), (s * 42, 15), (s * 45, -2), (s * 33, -10), (s * 18, 5)], "steel")
        c.poly([(s * 20, 19), (s * 40, 13), (s * 32, 4), (s * 20, 8)], "steel_l")
    # Central armored torso carapace
    c.poly([(-22, 24), (22, 24), (28, -6), (14, -32), (-14, -32), (-28, -6)], "navy")
    c.poly([(-18, 20), (18, 20), (23, -5), (11, -28), (-11, -28), (-23, -5)], "steel_d")
    c.poly([(-14, 17), (14, 17), (17, -2), (0, -22), (-17, -2)], "steel_l")
    # Glowing gold-cyan chest reactor core & conduits
    c.hex_poly(0, 2, 11.5, 11.5, "bronze_d", 90)
    c.hex_poly(0, 2, 8.5, 8.5, "gold_b", 90)
    c.diamond(0, 2, 4.2, 5.5, "white")
    c.rect(0, -18, 12, 4.2, "cyan_b")


def icon_force_field(c: Canvas) -> None:
    # Sleek translucent-ribbed hexagonal geodesic energy-arc over a compact dark-titanium
    # emitter base (open hollow ribcage — NOT a filled cyan cupcake! eBr=0%).
    # 1. Subtle apex geodesic shimmer veil (translucent dark-teal suggestion ONLY at top crest)
    c.poly([(-22, 10), (0, 25), (22, 10), (0, 4)], "titanium_d")
    c.poly([(-12, 14), (0, 24), (12, 14), (0, 9)], "steel_teal")
    # 2. Outer open hexagonal geodesic energy-arc dome skeleton (centered at (0, -14), top y<=28)
    c.ring_arc(0, -14, 38.5, 6.2, 8, 172, 6, "obsidian", rx_scale=1.06, ry_scale=1.04)
    c.ring_arc(0, -14, 38.5, 3.2, 10, 170, 6, "cyan_b", rx_scale=1.06, ry_scale=1.04)
    c.ring_arc(0, -14, 39.2, 1.4, 42, 138, 3, "white", rx_scale=1.06, ry_scale=1.04)
    # 3. Inner geodesic hex-strut lattice ribs (open negative space between ribs!)
    c.line(-34, 4, 34, 4, 2.8, "steel_cyan")
    c.line(-20, 21, 20, 21, 2.2, "ice_steel")
    c.line(-18, -17, -14, 4, 2.6, "steel_cyan")
    c.line(-14, 4, 0, 24, 2.6, "ice_steel")
    c.line(18, -17, 14, 4, 2.6, "steel_cyan")
    c.line(14, 4, 0, 24, 2.6, "ice_steel")
    # Crisp geodesic junction nodes
    for nx, ny, col in [(0, 26, "white"), (-14, 4, "cyan_b"), (14, 4, "cyan_b"), (-35, 4, "ice_steel"), (35, 4, "ice_steel")]:
        c.diamond(nx, ny, 3.4, 3.4, col)
    # 4. Compact dark-titanium emitter pedestal anchoring the bottom of the energy-arc
    c.poly([(-34, -18), (34, -18), (26, -29), (-26, -29)], "obsidian")
    c.rect(0, -21.5, 52, 5.2, "steel_m")
    c.rect(0, -19.5, 42, 2.2, "ice_steel")
    # Central glowing upward projector core on pedestal
    c.orb(0, -17.5, 6.5, "abyss", "steel_teal", "cyan_b", "white")
    c.spark(0, 27.5, 5.8, "white")


def icon_equilibrium(c: Canvas) -> None:
    # Precision mechanical balance scale holding glowing cyan & gold diamond weights
    # Central fulcrum pedestal & pillar
    c.poly([(-18, -32), (18, -32), (10, -24), (-10, -24)], "navy")
    c.rect(0, -27, 26, 4.5, "gold_b")
    c.rect(0, -2, 6.5, 48, "steel")
    c.diamond(0, 24, 9, 9, "gold_b")
    c.diamond(0, 24, 4.5, 4.5, "white")
    # Horizontal balance beam
    c.rect(0, 20, 74, 5.5, "navy")
    c.rect(0, 20, 70, 3.2, "steel_l")
    # Left & right suspended pans with cyan & gold weights
    for sx, col_main, col_hi in [(-32, "cyan", "cyan_b"), (32, "gold", "gold_l")]:
        c.line(sx, 19, sx - 10, -6, 2.2, "steel")
        c.line(sx, 19, sx + 10, -6, 2.2, "steel")
        c.poly([(sx - 14, -6), (sx + 14, -6), (sx + 9, -13), (sx - 9, -13)], "navy")
        c.rect(sx, -8, 24, 3.2, "steel_l")
        c.diamond(sx, 1, 7.5, 9.5, col_main)
        c.diamond(sx, 2, 4.0, 5.2, col_hi)


def icon_genetic_algorithm(c: Canvas) -> None:
    # Intertwining double-helix DNA spiral with true 3D depth shading (dark titanium-slate rear strand
    # vs luminous front emerald-cyan strand for crisp grayscale 3D separation, 0 added primitives!).
    # Base-pair rungs connecting the two sinusoidal strands
    ys = [-26, -16, -6, 4, 14, 24]
    for i, y in enumerate(ys):
        t = (y + 30) / 60.0 * math.pi * 2.0
        amp = 15 + i * 2.4  # grows wider/stronger upward!
        x1 = amp * math.sin(t)
        x2 = -x1
        if abs(x1 - x2) > 5:
            c.line(x1, y, x2, y, 3.4, "titanium" if i % 2 == 0 else "copper")
    # Strand A (luminous foreground helix) & Strand B (dark titanium-slate rear helix)
    pts_a, pts_b = [], []
    for i in range(11):
        y = -30 + i * 6.0
        t = i / 10.0 * math.pi * 2.0
        amp = 15 + i * 1.4
        pts_a.append((amp * math.sin(t), y))
        pts_b.append((-amp * math.sin(t), y))
    for i in range(len(pts_a) - 1):
        t_mid = (i + 0.5) / 10.0 * math.pi * 2.0
        depth = math.cos(t_mid)
        # Rear strand shaded deep titanium-slate for unmistakable 3D depth in grayscale!
        col_b = "abyss" if depth >= -0.1 else "titanium"
        col_a = "mint_m" if depth < 0.0 else "ice_steel"
        if i in (1, 2, 7, 8):
            col_a = "cyan_b" if depth > 0 else "steel_teal"
        c.line(pts_b[i][0], pts_b[i][1], pts_b[i + 1][0], pts_b[i + 1][1], 4.6, col_b)
        c.line(pts_a[i][0], pts_a[i][1], pts_a[i + 1][0], pts_a[i + 1][1], 4.6, col_a)
    # Glowing node pearls at crossover peaks
    for px, py, col in [(-18, -14, "titanium_d"), (22, 6, "mint_l"), (-25, 24, "cyan_b"), (25, 24, "gold_b")]:
        c.circle(px, py, 4.5, col)
    c.spark(0, 30.0, 4.8, "white")


def icon_hologram(c: Canvas) -> None:
    # Compact dark-titanium projector emitter casting tilted, segmented scanline holographic
    # card-echoes upward (unmistakable card-projection Skill — zero shield/dome overlap! eBr=0%).
    # 1. Thin translucent holographic projection beams fanning diagonally from bottom-left emitter
    c.line(-24, -18, -12, 16, 2.4, "steel_teal")
    c.line(-22, -19, 32, -8, 2.4, "steel_teal")
    c.line(-23, -18, 12, 10, 2.0, "mint_m")
    # 2. Rear ghost holographic card echo (tilted -14 deg, properly rotated scanlines!)
    c.rect(-2, 7, 23, 30, "abyss", -14)
    c.rect(-2, 7, 19, 26, "titanium_d", -14)
    for dy in (7.0, 0.0, -7.0):
        p = pt_rot(-2, 7 + dy, -14, -2, 7)
        c.rect(p[0], p[1], 14, 2.2, "mint_m", -14)
    # 3. Front hero floating segmented-scanline holographic card (tilted -14 deg, bright pop!)
    c.rect(18, 9, 26.5, 35.5, "obsidian", -14)
    c.rect(18, 9, 22.0, 31.0, "steel_m", -14)
    c.rect(18, 9, 19.6, 28.4, "titanium", -14)
    # Crisp segmented horizontal holographic scanline stripes across the projected card!
    for dy, w_bar, col in [(10.5, 16.5, "white"), (5.0, 15.0, "cyan_b"), (-0.5, 17.0, "mint"), (-6.0, 13.5, "cyan_b"), (-11.0, 15.5, "mint_m")]:
        p = pt_rot(18, 9 + dy, -14, 18, 9)
        c.rect(p[0], p[1], w_bar, 2.8, col, -14)
    # Central luminous holographic card emblem diamond
    c.diamond(18, 9, 5.5, 7.2, "white", -14)
    # 4. Compact dark-titanium projector emitter pod anchored bottom-left
    c.poly([(-42, -26), (-12, -26), (-16, -18), (-38, -18)], "obsidian")
    c.rect(-27, -23, 24, 4.8, "steel_m")
    c.ellipse(-25, -18.5, 16, 5.5, "mint")
    c.ellipse(-25, -18.5, 9, 3.0, "white")
    # Crisp holographic projection motes
    c.spark(36, 23, 5.5, "mint_l")
    c.diamond(-14, 24, 3.4, 3.4, "cyan_b")


def icon_boot_sequence(c: Canvas) -> None:
    # Classic split power-on emblem flanked by ascending sequential status bars (grounded titanium)
    # Left & right ascending boot status bars
    for i, h in enumerate([12, 22, 32]):
        x = -46 + i * 8
        c.rect(x, -16 + h / 2, 5.2, h, ("titanium_d", "steel_teal", "cyan_b")[i])
        x2 = 30 + i * 8
        c.rect(x2, -16 + (32 - i * 10) / 2, 5.2, 32 - i * 10, ("copper", "steel_m", "titanium_d")[i])
    # Central power-button split ring (open at top)
    c.ring_arc(0, -2, 22, 6.5, 130, 410, 10, "abyss")
    c.ring_arc(0, -2, 22, 4.0, 132, 408, 10, "steel_cyan")
    # Vertical power stem at top
    c.rect(0, 16, 8.2, 28, "abyss")
    c.rect(0, 16, 4.8, 25, "gold_b")
    c.rect(0, 18, 2.4, 20, "white")
    c.spark(0, 30.5, 4.2, "white")


def icon_seek(c: Canvas) -> None:
    # Crisp silver-titanium optical scanner lens casting a focused cyan-gold search beam onto
    # 2 bright floating target card silhouettes (replaces muddy V=0.48 radar, eBrt=0%).
    # 1. Volumetric cyan-steel optical searchlight cone projecting from lens toward right
    c.poly([(-20, -4), (44, 30), (46, -24), (-18, -10)], "titanium_d")
    c.poly([(-18, -5), (42, 24), (44, -18), (-16, -9)], "steel_teal")
    c.poly([(-16, -6), (40, 15), (42, -10), (-15, -8)], "steel_cyan")
    # 2. Two bright floating target card silhouettes illuminated inside the search beam!
    # Rear card (upper-center-right)
    c.rect(14, 13, 18, 24, "abyss", -10)
    c.rect(14, 13, 14, 20, "steel", -10)
    c.rect(14, 19, 11, 3.2, "ice_steel", -10)
    c.diamond(14, 10, 4.5, 5.5, "cyan_b", -10)
    # Front locked-on hero target card (lower-right, brighter with warm gold lock gem)
    c.rect(34, -5, 20, 26, "obsidian", 8)
    c.rect(34, -5, 15.5, 21.5, "ice_steel", 8)
    c.rect(33.5, 2.5, 12, 3.4, "white", 8)
    c.diamond(34, -7, 5.4, 6.8, "gold_b", 8)
    c.diamond(34, -7, 2.6, 3.4, "white", 8)
    # Crisp targeting lock-on tick & glint on hero target card
    c.spark(44, 9, 6.2, "white")
    # 3. Left precision silver-titanium optical scanner lens assembly
    # Angled scanner handle/mount bar
    c.line(-44, -27, -28, -13, 7.6, "obsidian")
    c.line(-43, -26, -28, -13, 4.0, "steel_m")
    # Machined optical monocle bezel
    c.circle(-23, -7, 17.5, "obsidian")
    c.circle(-23, -7, 14.5, "steel")
    c.ring_arc(-23, -7, 14.5, 2.6, 80, 210, 4, "white")
    c.circle(-23, -7, 10.6, "abyss")
    c.orb(-23, -7, 8.6, "steel_teal", "cyan_b", "ice_steel", "white")
    # Focused gold-white optical crosshair spark at lens aperture
    c.spark(-16, -2, 5.0, "gold_l")


def icon_skim(c: Canvas) -> None:
    # Fanned hand of 3 sleek angled data-cards riffled swiftly by a bright cyan motion-arc
    # 3 fanned cards (back-left, mid, front-right)
    c.card_plate(-22, -4, 24, 34, 20, "navy", "steel_d", "cyan")
    c.card_plate(0, 0, 26, 36, 2, "navy", "steel", "cyan_b")
    c.card_plate(22, -2, 26, 36, -18, "navy", "steel_l", "gold_b")
    # Bright sweeping motion-arc swoosh across the top
    c.crescent(0, -14, 44, 6.2, 42, 142, 6, "cyan_b")
    c.crescent(0, -13, 44, 2.8, 52, 134, 5, "white")
    c.arrow_head(38, 16, 10, -28, "white")
    c.spark(-38, 18, 6.0, "gold_b")


def icon_recycle(c: Canvas) -> None:
    # Crisp triangular 3-arrow recycling loop in silver-cyan encircling a gleaming golden energy diamond
    pts = [(0, 30), (30, -20), (-30, -20)]
    for i in range(3):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % 3]
        dx, dy = x1 - x0, y1 - y0
        ang = math.degrees(math.atan2(dy, dx))
        sx0, sy0 = x0 + dx * 0.14, y0 + dy * 0.14
        sx1, sy1 = x0 + dx * 0.78, y0 + dy * 0.78
        c.line(sx0, sy0, sx1, sy1, 8.8, "navy")
        c.line(sx0, sy0, sx1, sy1, 5.4, "cyan_b" if i != 2 else "mint")
        c.line(sx0, sy0, sx1, sy1, 2.0, "white")
        c.arrow_head(sx1, sy1, 11.5, ang, "navy")
        c.arrow_head(sx1, sy1, 9.0, ang, "white" if i == 0 else "cyan_l")
    # Central golden energy gem recovered from recycling
    c.diamond(0, -3, 12, 15, "bronze_d")
    c.diamond(0, -3, 9, 11.5, "gold_b")
    c.diamond(0, -2, 4.8, 6.2, "white")
    c.spark(0, 33, 5.0, "gold_l")
    c.spark(-36, -20, 4.5, "mint_l")
    c.spark(36, -20, 4.5, "cyan_b")


def icon_reboot(c: Canvas) -> None:
    # Bold twin circular restart arrows chasing each other around a central bright reset spark
    c.ring_arc(0, 0, 26, 7.6, 25, 155, 6, "navy")
    c.ring_arc(0, 0, 26, 7.6, 205, 335, 6, "navy")
    c.ring_arc(0, 0, 26, 4.8, 28, 152, 6, "cyan_b")
    c.ring_arc(0, 0, 26, 4.8, 208, 332, 6, "gold_b")
    # Bold arrowheads at leading ends (clockwise)
    c.arrow_head(24, 12, 13, -62, "cyan_l")
    c.arrow_head(-24, -12, 13, 118, "gold_l")
    # Central reboot core spark
    c.orb(0, 0, 9.5, "indigo", "cyan", "cyan_b", "white")
    c.spark(0, 0, 15, "white")


def icon_white_noise(c: Canvas) -> None:
    # Jagged oscilloscope / audio spectrum wave fluctuating wildly between twin signal rails (grounded)
    # Upper & lower subtle signal rails
    c.rect(0, 26, 98, 3.2, "titanium_d")
    c.rect(0, -26, 98, 3.2, "titanium_d")
    c.rect(0, 0, 102, 2.0, "abyss")
    # Wild jagged spectrum waveform (dark shadow + restrained cyan/lavender + white center peak)
    wave = [(-50, 0), (-40, 14), (-32, -20), (-22, 24), (-12, -12), (-2, 29), (8, -26), (18, 20), (28, -16), (38, 12), (50, 0)]
    for i in range(len(wave) - 1):
        col = "lavender_m" if i % 3 == 1 else ("steel_cyan" if i % 3 == 0 else "ice_steel")
        if i in (4, 5):
            col = "cyan_b"
        c.line(wave[i][0], wave[i][1], wave[i + 1][0], wave[i + 1][1], 6.4, "abyss")
        c.line(wave[i][0], wave[i][1], wave[i + 1][0], wave[i + 1][1], 3.6, col)
    # Bright static noise pixel glints (pulled cleanly inside |y|<=31 for eBrt=0%)
    for px, py, col in [(-22, 27.5, "white"), (-2, 30.5, "gold_l"), (8, -29.5, "steel_cyan"), (32, 20, "lavender_l"), (-36, -24, "steel_cyan")]:
        c.diamond(px, py, 3.2, 3.2, col)


def icon_hello_world(c: Canvas) -> None:
    # Compact brushed-titanium terminal visor framed cleanly inside the Uncommon Power circle
    # (shrunk ~18% inside Power safe radius, bright steel bezel, crisp high-contrast `>_`, eBr=0%).
    # 1. Machined dark-titanium outer chassis & bright brushed-titanium bezel (corners r<=28.5!)
    c.rect(-2, -1, 49, 37, "obsidian")
    c.rect(-2, -1, 44.5, 32.5, "steel")
    # Bright top brushed-steel highlight strip for strong grayscale & 60x41 bezel separation
    c.rect(-2, 13.8, 44.5, 3.0, "ice_steel")
    # Recessed dark obsidian terminal display screen
    c.rect(-2, -2.5, 37.5, 24.5, "obsidian")
    # 2. Compact title bar with 3 crisp status pips
    c.rect(-2, 10.5, 37.5, 4.6, "titanium")
    c.circle(-16.5, 10.5, 1.7, "plasma")
    c.circle(-11.5, 10.5, 1.7, "gold_b")
    c.circle(-6.5, 10.5, 1.7, "mint")
    # 3. Bold high-contrast `>_` command prompt glyph (reads unmistakably at 60x41 & grayscale!)
    c.chevron(-9.5, -3.5, 13.5, 8.5, 4.2, 0, "cyan_b")
    c.chevron(-9.5, -3.5, 10.5, 6.5, 1.8, 0, "white")
    c.rect(5.5, -9.0, 13.5, 4.0, "gold_b")
    c.rect(5.5, -9.0, 10.5, 1.6, "gold_l")
    # 4. Compact greeting signal arcs cleanly inside Power circle (max r<=30)
    c.ring_arc(22, 4, 7.5, 2.8, -42, 42, 2, "cyan_b")
    c.ring_arc(22, 4, 12.5, 2.4, -38, 38, 2, "ice_steel")
    c.spark(-24, 19, 4.8, "white")


def icon_self_repair(c: Canvas) -> None:
    # Precision repair wrench crossed with a luminous emerald-cyan restoration cross inside circular housing
    # Subtle segmented outer housing ring
    c.ring_arc(0, 0, 31, 4.0, 20, 160, 6, "steel_d")
    c.ring_arc(0, 0, 31, 4.0, 200, 340, 6, "steel_d")
    # Angled silver automaton wrench (top-left -> bottom-right)
    c.line(-24, 22, 24, -22, 9.0, "navy")
    c.line(-24, 22, 24, -22, 5.6, "steel_l")
    # Wrench C-jaw at top-left
    c.circle(-25, 23, 10, "navy")
    c.circle(-25, 23, 7.5, "steel_l")
    c.rect(-29, 27, 8, 6.5, "indigo", 45)
    # Wrench ring-end at bottom-right
    c.circle(25, -23, 8.5, "navy")
    c.circle(25, -23, 6.0, "steel")
    c.circle(25, -23, 2.8, "indigo")
    # Luminous emerald-mint restoration plus/cross centered in front!
    c.rect(0, 0, 28, 11, "mint_d")
    c.rect(0, 0, 11, 28, "mint_d")
    c.rect(0, 0, 24, 7.5, "mint")
    c.rect(0, 0, 7.5, 24, "mint")
    c.diamond(0, 0, 5.0, 5.0, "white")
    c.spark(26, 22, 6.0, "mint_l")


def icon_consume(c: Canvas) -> None:
    # Golden v2 polish: balanced solid tapered inward-pointing triangular compression wedges/clamps
    # (pale-silver lit facet + mid-slate shadow facet), thicker/brighter lavender-slate outer
    # orb-slot arc segments with clean fractured gap, enlarged central Focus star (<= 44 rows, cov ~28%).
    # 1. Outer orb-slot ring: 3 thicker, brighter lavender-slate intact arcs (12 rows)
    for a0 in (110, 200, 290):
        c.ring_arc(0, 0, 29.5, 6.4, a0, a0 + 50, 2, "abyss")
        c.ring_arc(0, 0, 29.5, 3.8, a0 + 2, a0 + 48, 2, "lavender_l")
    # Crisp sacrificed/fractured orb-slot gap in upper-right quadrant (clean snapped stubs, 4 rows)
    c.ring_arc(2.0, 1.4, 30.4, 5.2, 16, 32, 1, "abyss")
    c.ring_arc(2.0, 1.4, 30.4, 2.8, 17, 31, 1, "lavender_m")
    c.ring_arc(1.4, 2.0, 30.4, 5.2, 58, 74, 1, "abyss")
    c.ring_arc(1.4, 2.0, 30.4, 2.8, 59, 73, 1, "lavender_m")

    # 2. 4 balanced solid tapered inward-pointing triangular compression wedges/clamps (12 rows)
    # Radially balanced around the orb-slot ring (no oversized horizontal bowtie!), sharp tip aimed at core.
    wedge_specs = [
        (0, 37.5, 16.5, 8.8),     # right clamp
        (90, 32.8, 14.5, 8.5),    # top clamp (kept inside y<=34.4 for eBrt=0%)
        (180, 37.5, 16.5, 8.8),   # left clamp
        (270, 32.8, 14.5, 8.5),   # bottom clamp (kept inside y>=-34.4)
    ]
    for ang, r_out, r_in, hw in wedge_specs:
        r = math.radians(ang)
        ca, sa = math.cos(r), math.sin(r)
        tx, ty = -sa, ca
        # Dark gunmetal backing wedge
        c.tri(
            ((r_out + 1.6) * ca + (hw + 1.6) * tx, (r_out + 1.6) * sa + (hw + 1.6) * ty),
            ((r_out + 1.6) * ca - (hw + 1.6) * tx, (r_out + 1.6) * sa - (hw + 1.6) * ty),
            ((r_in - 1.5) * ca, (r_in - 1.5) * sa),
            "abyss",
        )
        # Lit pale-silver facet (upper/left half) + mid-slate shadow facet (lower/right half)
        tip = (r_in * ca, r_in * sa)
        mid_base = (r_out * ca, r_out * sa)
        b_plus = (r_out * ca + hw * tx, r_out * sa + hw * ty)
        b_minus = (r_out * ca - hw * tx, r_out * sa - hw * ty)
        c.tri(b_plus, mid_base, tip, "steel_l" if ang in (0, 90) else "steel_m")
        c.tri(b_minus, mid_base, tip, "steel_m" if ang in (0, 90) else "steel_l")

    # 3. Enlarged central radiant Focus star (~16% larger, crisp warm-gold facets + white core, 14 rows)
    c.circle(0, 0, 16.0, "abyss")
    c.circle(0, 0, 13.4, "amethyst_d")
    c.circle(0, 0, 11.0, "gold_d")
    c.spark(0, 0, 19.2, "gold")
    c.spark(0, 0, 14.8, "gold_b")
    c.diamond(0, 0, 6.2, 6.2, "gold_l")
    c.circle(0, 0, 4.4, "white")


def icon_capacitor(c: Canvas) -> None:
    # Circular orbital halo studded with 5 glowing orb-socket nodes connected by clean circuit arcs
    # Main orbital ring
    c.ring_arc(0, -1, 26, 5.2, 0, 360, 14, "navy")
    c.ring_arc(0, -1, 26, 2.6, 0, 360, 14, "cyan")
    # 5 evenly-spaced glowing orb-socket nodes around the ring
    for i in range(5):
        a = math.radians(90 + i * 72.0)
        nx, ny = 26 * math.cos(a), -1 + 26 * math.sin(a)
        c.circle(nx, ny, 8.8, "navy")
        c.circle(nx, ny, 6.8, "steel_l")
        c.circle(nx, ny, 4.6, "cyan_b" if i % 2 == 0 else "gold_b")
        c.circle(nx - 1.2, ny + 1.2, 1.8, "white")
    # Central `+` capacity core emblem
    c.rect(0, -1, 14, 4.2, "gold_b")
    c.rect(0, -1, 4.2, 14, "gold_b")


def icon_defragment(c: Canvas) -> None:
    # Scattered fragmented blocks on left snapping into a tightly aligned glowing 3x3 crystal grid on right
    frags = [(-44, 20, 18, "steel_d"), (-36, 4, -22, "cyan_d"), (-46, -14, 30, "steel"), (-26, -22, -14, "void_b"), (-24, 18, 12, "cyan")]
    for fx, fy, rot, col in frags:
        c.rect(fx, fy, 11.5, 11.5, "navy", rot)
        c.rect(fx, fy, 8.5, 8.5, col, rot)
    # Center alignment arrow & stream
    c.rect(-17, 0, 14, 4.2, "gold")
    c.arrow_head(-8, 0, 11, 0, "gold_b")
    # Right tightly aligned glowing 3x3 crystal grid with bezel
    c.rect(24, 0, 48, 48, "steel")
    c.rect(24, 0, 44, 44, "navy")
    for gx in (-1, 0, 1):
        for gy in (-1, 0, 1):
            col = "white" if (gx == 0 and gy == 0) else ("gold_b" if (gx + gy) % 2 == 0 else "cyan_b")
            c.rect(24 + gx * 12.5, gy * 12.5, 10.2, 10.2, col)
    c.spark(24, 0, 7.5, "gold_l")


def icon_loop(c: Canvas) -> None:
    # Unbroken circular orbit track with a speeding electro-pearl comet trailing a luminous wake
    c.ring_arc(0, 0, 26, 5.4, 0, 360, 12, "navy")
    c.ring_arc(0, 0, 26, 2.6, 0, 360, 12, "steel")
    c.crescent(0, 0, 26, 7.2, 15, 195, 5, "cyan_b")
    c.crescent(0, 0, 26, 3.6, 20, 130, 4, "white")
    hx, hy = 26 * math.cos(math.radians(20)), 26 * math.sin(math.radians(20))
    c.orb(hx, hy, 10.5, "bronze_d", "gold", "gold_b", "white")
    c.arrow_head(0, -26, 9.5, 0, "cyan_b")
    c.spark(hx + 8, hy + 10, 6.0, "gold_l")


def icon_heat_sinks(c: Canvas) -> None:
    # Perspective finned metallic heatsink array rising from a hot copper base with cooling cyan chevrons
    # Hot copper thermal base plate
    c.rect(0, -24, 84, 12, "crimson_d")
    c.rect(0, -23, 78, 7.5, "plasma")
    c.rect(0, -21, 70, 3.2, "gold_b")
    # 5 tall parallel brushed-steel cooling fins
    for i in range(5):
        fx = -32 + i * 16
        c.rect(fx, 4, 10.5, 44, "navy")
        c.rect(fx, 4, 7.2, 40, "steel")
        c.rect(fx - 1.5, 5, 2.4, 38, "steel_l")
    # Rising cool cyan dissipation chevrons above fins
    c.chevron(-20, 31, 16, 7, 3.2, 90, "cyan_b")
    c.chevron(0, 33, 18, 8, 3.6, 90, "frost_l")
    c.chevron(20, 31, 16, 7, 3.2, 90, "cyan_b")
    c.scale_shapes(0.87, 0.87, 0.0, -2.0)


def icon_creative_ai(c: Canvas) -> None:
    # Sleek dark-titanium neural-halo core manifesting a crisp glowing Power-card diamond
    # cleanly inside the Rare Power circle (eBrt=0%, grounded dk~28%, crisp V~0.55 pop).
    # 1. Machined titanium-steel segmented neural-halo ring (well inside r<=32)
    for a0 in (18, 108, 198, 288):
        c.ring_arc(0, 0, 27.2, 6.4, a0, a0 + 54, 2, "obsidian")
        c.ring_arc(0, 0, 27.2, 3.6, a0 + 3, a0 + 51, 2, "steel")
    # 4 cardinal neural circuit socket nodes anchoring the halo
    for ang in (0, 90, 180, 270):
        r = math.radians(ang)
        nx, ny = 27.2 * math.cos(r), 27.2 * math.sin(r)
        c.diamond(nx, ny, 5.0, 5.0, "abyss")
        c.diamond(nx, ny, 3.0, 3.0, "cyan_b" if ang in (90, 270) else "ice_steel")
    # 2. Inner dark-titanium neural cradle hexagon
    c.hex_poly(0, 0, 21.0, 21.0, "titanium", 90)
    # 3. Crisp manifested Power-card hovering at center (brightened steel face for clear 24x24 silhouette!)
    c.rect(0, 0, 25.0, 31.0, "obsidian")
    c.rect(0, 0, 20.4, 26.4, "steel_m")
    c.rect(0, 10.0, 16.8, 3.8, "white")
    c.rect(0, -10.2, 13.5, 2.6, "ice_steel")
    # 4. Radiant glowing Power-card diamond star bursting from the manifested card
    c.diamond(0, -0.5, 10.8, 12.2, "abyss")
    c.diamond(0, -0.5, 8.6, 10.0, "cyan_b")
    c.spark(0, -0.5, 15.0, "white")
    # Twin subtle ascending neural synthesis sparks inside the halo
    c.diamond(-17, 15, 3.6, 3.6, "lavender_l")
    c.diamond(17, 15, 3.6, 3.6, "cyan_b")


def icon_echo_form(c: Canvas) -> None:
    # Twin overlapping Nod-Krai automaton diamond-crowned echo profiles (rear spectral violet-cyan, front crisp silver-gold)
    def silhouette(ox: float, oy: float, outer: str, mid: str, core: str, crown: str) -> None:
        # Head/visor diamond + sweeping shoulders/cloak
        c.poly([(ox, oy + 26), (ox + 13, oy + 12), (ox, oy - 2), (ox - 13, oy + 12)], outer)
        c.poly([(ox, oy + 22), (ox + 9.5, oy + 12), (ox, oy + 2), (ox - 9.5, oy + 12)], mid)
        c.poly([(ox - 26, oy - 26), (ox - 14, oy - 2), (ox + 14, oy - 2), (ox + 26, oy - 26), (ox, oy - 18)], outer)
        c.poly([(ox - 20, oy - 24), (ox - 10, oy - 4), (ox + 10, oy - 4), (ox + 20, oy - 24), (ox, oy - 16)], mid)
        c.diamond(ox, oy + 12, 4.2, 5.5, core)
        c.iso(ox, oy + 31, 9, 8, crown)
    # Rear spectral echo (offset left-up)
    silhouette(-15, 2, "void_d", "void_b", "cyan_b", "void_l")
    # Front physical automaton form (offset right-down)
    silhouette(14, -4, "navy", "steel_l", "gold_b", "gold_b")
    # Resonant echo connecting arcs
    c.ring_arc(0, 6, 36, 2.8, 135, 215, 4, "cyan_b")
    c.ring_arc(0, -4, 36, 2.8, -35, 45, 4, "gold_l")


def icon_machine_learning(c: Canvas) -> None:
    # Central square dark-titanium silicon microchip with brushed-copper pins & glowing cyan neural wave
    # Brushed-copper pins on all 4 edges (3 per side = 12 pins; separated from Rare champagne-gold ring!)
    for k in (-14, 0, 14):
        c.rect(k, 28, 4.4, 12, "copper")
        c.rect(k, -28, 4.4, 12, "copper")
        c.rect(-30, k, 12, 4.4, "copper")
        c.rect(30, k, 12, 4.4, "copper")
    # Deepened dark-titanium microchip die housing
    c.rect(0, 0, 48, 46, "obsidian")
    c.rect(0, 0, 42, 40, "titanium")
    c.rect(0, 0, 34, 32, "abyss")
    # Bright glowing cyan neural pulse wave across chip face
    pts = [(-15, -2), (-8, -2), (-4, 11), (3, -11), (8, 5), (15, 5)]
    for i in range(len(pts) - 1):
        c.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 3.8, "cyan_b" if i in (1, 2) else "steel_cyan")
    c.circle(-4, 11, 2.8, "white")
    c.circle(3, -11, 2.8, "gold_l")


def icon_buffer(c: Canvas) -> None:
    # Angled dark-titanium/cyan hexagonal barrier plane crisply shattering an incoming amber bolt
    # cleanly inside the Rare Power circle (NOT a concentric bullseye! eBrt=0%).
    # 1. Angled 3D-foreshortened hexagonal barrier plane tilted cleanly left-of-center
    hx_outer = [(-12, 29), (10, 21), (16, -2), (4, -27), (-18, -20), (-24, 3)]
    hx_mid = [(-11, 25), (7.5, 18), (12.5, -2), (2.5, -23), (-15.5, -17), (-20.5, 3)]
    hx_inner = [(-10, 20), (4.5, 14.5), (8.5, -1.5), (1.0, -18.5), (-12.5, -13.5), (-16.5, 2.5)]
    c.poly(hx_outer, "obsidian")
    c.poly(hx_mid, "titanium")
    c.poly(hx_inner, "steel_teal")
    # Crisp upper-left crystalline cyan-silver lit barrier facets
    c.poly([(-10, 20), (4.5, 14.5), (-3, 1.5), (-16.5, 2.5)], "steel_cyan")
    c.poly([(-10, 20), (4.5, 14.5), (-3, 1.5)], "ice_steel")
    # Top & bottom machined titanium emitter clamps anchoring the hex plane
    c.rect(-12, 27.5, 11.5, 4.8, "steel_m", -20)
    c.rect(4, -25.5, 11.5, 4.8, "steel_m", -20)
    # 2. Bright cyan deflection ripple running down the right impact face of the hex plane
    c.line(7.5, 18, 12.5, -2, 3.8, "cyan_b")
    c.line(8.2, 16, 12.2, 0, 1.8, "white")
    # 3. Incoming plasma-amber threat bolt from upper-right striking & shattering on the barrier!
    c.bolt([(34, 18), (22, 13), (12, 9)], [7.0, 5.2, 2.6], "abyss")
    c.bolt([(33, 17.5), (22, 13), (12, 9)], [4.6, 3.4, 1.6], "plasma")
    c.bolt([(32, 17), (22, 13), (13, 9.5)], [2.2, 1.6, 0.8], "gold_l")
    # Crisp impact flash & shattered deflected amber shards bouncing away inside the Power circle
    c.spark(11, 8.5, 11.5, "white")
    c.tri((18, 22), (25, 26), (22, 18), "gold_b")
    c.tri((22, 2), (31, -1), (24, -6), "plasma")
    c.tri((15, -11), (22, -16), (16, -18), "copper")
    c.diamond(-5, 1, 4.2, 5.8, "white", -18)
    c.scale_shapes(0.98, 0.98, 1.8, -0.5)


# Map every single Defect card_id -> builder function
CARD_BUILDERS: dict[str, Any] = {
    # 4 starters
    "strike_blue": icon_strike_blue,
    "defend_blue": icon_defend_blue,
    "zap": icon_zap,
    "dualcast": icon_dualcast,
    # Lightning / storm / chaos
    "ball_lightning": icon_ball_lightning,
    "tempest": icon_tempest,
    "thunder_strike": icon_thunder_strike,
    "storm": icon_storm,
    "static_discharge": icon_static_discharge,
    "electrodynamics": icon_electrodynamics,
    "chaos": icon_chaos,
    # Frost / cryo
    "cold_snap": icon_cold_snap,
    "coolheaded": icon_coolheaded,
    "glacier": icon_glacier,
    "chill": icon_chill,
    "blizzard": icon_blizzard,
    # Dark / void
    "darkness": icon_darkness,
    "doom_and_gloom": icon_doom_and_gloom,
    "recursion": icon_recursion,
    "lock_on": icon_lock_on,
    "reprogram": icon_reprogram,
    # Plasma / energy / orb engine
    "fusion": icon_fusion,
    "meteor_strike": icon_meteor_strike,
    "turbo": icon_turbo,
    "double_energy": icon_double_energy,
    "aggregate": icon_aggregate,
    "overclock": icon_overclock,
    "hyperbeam": icon_hyperbeam,
    "biased_cognition": icon_biased_cognition,
    "multi_cast": icon_multi_cast,
    "amplify": icon_amplify,
    "fission": icon_fission,
    "rainbow": icon_rainbow,
    # Attacks / claws / beams / kinetic
    "claw": icon_claw,
    "go_for_the_eyes": icon_go_for_the_eyes,
    "streamline": icon_streamline,
    "sweeping_beam": icon_sweeping_beam,
    "beam_cell": icon_beam_cell,
    "barrage": icon_barrage,
    "sunder": icon_sunder,
    "ftl": icon_ftl,
    "rip_and_tear": icon_rip_and_tear,
    "scrape": icon_scrape,
    "all_for_one": icon_all_for_one,
    "compile_driver": icon_compile_driver,
    "rebound": icon_rebound,
    "melter": icon_melter,
    "core_surge": icon_core_surge,
    # Defense / mechanical / utility / powers
    "leap": icon_leap,
    "steam_barrier": icon_steam_barrier,
    "charge_battery": icon_charge_battery,
    "stack": icon_stack,
    "auto_shields": icon_auto_shields,
    "reinforced_body": icon_reinforced_body,
    "force_field": icon_force_field,
    "equilibrium": icon_equilibrium,
    "genetic_algorithm": icon_genetic_algorithm,
    "hologram": icon_hologram,
    "boot_sequence": icon_boot_sequence,
    "seek": icon_seek,
    "skim": icon_skim,
    "recycle": icon_recycle,
    "reboot": icon_reboot,
    "white_noise": icon_white_noise,
    "hello_world": icon_hello_world,
    "self_repair": icon_self_repair,
    "consume": icon_consume,
    "capacitor": icon_capacitor,
    "defragment": icon_defragment,
    "loop": icon_loop,
    "heat_sinks": icon_heat_sinks,
    "creative_ai": icon_creative_ai,
    "echo_form": icon_echo_form,
    "machine_learning": icon_machine_learning,
    "buffer": icon_buffer,
}


# =============================================================================
# GEOMETRY COMPILER (EAR-CLIPPING + NATIVE SINGLE-AXIS SOLVE + HALF-TRI FALLBACK)
# =============================================================================

def projected_vertices(row: list[int | float]) -> list[tuple[float, float]]:
    """Exact mirror of scripts/art/transparent-card-icons.mjs projectedVertices(row)."""
    image, x, y, w, h, p, q, _, _, _, _, sx, sy, z, _, _, _, _, rx, ry, masked = row
    rad = math.pi / 180.0
    A, B, C = rx * rad, ry * rad, z * rad
    ax, bx = math.cos(A), math.sin(A)
    ay, by = math.cos(B), math.sin(B)
    az, bz = math.cos(C), math.sin(C)
    m = ay * az + by * bx * bz
    n = -ay * bz + by * bx * az
    o = ax * bz
    p2 = ax * az
    if masked:
        pts = [(w / 2.0, 0.0), (w, 0.0), (w / 2.0, h)]
    elif image == 100003:
        pts = [(0.0, 0.0), (w, 0.0), (w / 2.0, h)]
    else:
        pts = [(0.0, 0.0), (w, 0.0), (w, h), (0.0, h)]
    out = []
    for a, b in pts:
        ux, uy = (a - p * w) * sx, (b - q * h) * sy
        out.append((x + m * ux + n * uy, y + o * ux + p2 * uy))
    return out


def signed_area(pts: list[tuple[float, float]]) -> float:
    s = 0.0
    n = len(pts)
    for i in range(n):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % n]
        s += x0 * y1 - x1 * y0
    return 0.5 * s


def point_in_tri(p: tuple[float, float], a: tuple[float, float], b: tuple[float, float], c: tuple[float, float]) -> bool:
    def cross(u, v, w):
        return (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])
    d1, d2, d3 = cross(a, b, p), cross(b, c, p), cross(c, a, p)
    return d1 >= -1e-7 and d2 >= -1e-7 and d3 >= -1e-7


def earclip(pts_in: list[list[float] | tuple[float, float]]) -> list[tuple[tuple[float, float], tuple[float, float], tuple[float, float]]]:
    pts = [(float(p[0]), float(p[1])) for p in pts_in]
    # Deduplicate consecutive coincident vertices
    cleaned: list[tuple[float, float]] = []
    for p in pts:
        if not cleaned or math.hypot(p[0] - cleaned[-1][0], p[1] - cleaned[-1][1]) > 1e-4:
            cleaned.append(p)
    if len(cleaned) > 1 and math.hypot(cleaned[0][0] - cleaned[-1][0], cleaned[0][1] - cleaned[-1][1]) < 1e-4:
        cleaned.pop()
    if len(cleaned) < 3:
        return []
    if signed_area(cleaned) < 0:
        cleaned.reverse()

    verts = list(cleaned)
    tris = []
    guard = 0
    while len(verts) > 3 and guard < 1000:
        guard += 1
        ear_found = False
        n = len(verts)
        for i in range(n):
            a = verts[(i - 1) % n]
            b = verts[i]
            c = verts[(i + 1) % n]
            cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if cr <= 1e-6:
                continue
            blocked = False
            for j in range(n):
                if j in ((i - 1) % n, i, (i + 1) % n):
                    continue
                if point_in_tri(verts[j], a, b, c):
                    blocked = True
                    break
            if not blocked:
                tris.append((a, b, c))
                verts.pop(i)
                ear_found = True
                break
        if not ear_found:
            # Degenerate/collinear fallback: fan from vertex 0
            for i in range(1, len(verts) - 1):
                tris.append((verts[0], verts[i], verts[i + 1]))
            return tris
    if len(verts) == 3:
        tris.append((verts[0], verts[1], verts[2]))
    return tris


def make_row(
    image: int, x: float, y: float, w: float, h: float,
    px: float, py: float, sx: int, sy: int, rz: float,
    rgba: tuple[int, int, int, int], rx: float = 0.0, ry: float = 0.0, masked: int = 0,
) -> list[int | float]:
    return [
        int(image), clean_num(x), clean_num(y), clean_num(w), clean_num(h),
        clean_num(px), clean_num(py), 0.5, 0.5, 0.5, 0.5,
        int(sx), int(sy), clean_num(norm_angle(rz)),
        int(rgba[0]), int(rgba[1]), int(rgba[2]), int(rgba[3]),
        clean_num(rx), clean_num(ry), int(masked),
    ]


def compile_triangle(
    p0: tuple[float, float], p1: tuple[float, float], p2: tuple[float, float],
    rgba: tuple[int, int, int, int],
) -> list[list[int | float]]:
    pts = np.array([p0, p1, p2], dtype=float)
    u, v = pts[1] - pts[0], pts[2] - pts[0]
    area2 = abs(float(u[0] * v[1] - u[1] * v[0]))
    if area2 < 0.04:
        return []

    # 1. Try single-axis solve() from native-triangle-placement.py (1 control!)
    best = None
    for a in range(3):
        for flip in (False, True):
            order = [a, (a + 1) % 3, (a + 2) % 3]
            if flip:
                order[1], order[2] = order[2], order[1]
            res = SOLVE(pts[order[0]], pts[order[1]], pts[order[2]])
            if res is None:
                continue
            tilt = max(abs(res["rx"]), abs(res["ry"]))
            if tilt > 74.0 or res["w"] <= 0.05 or res["h"] <= 0.05 or res["w"] > 192.0 or res["h"] > 152.0:
                continue
            row = make_row(
                100003, res["cx"], res["cy"], res["w"], res["h"],
                0.5, 0.5, 1, 1, res["rz"], rgba, res["rx"], res["ry"], 0,
            )
            pv = np.array(projected_vertices(row))
            target = np.array([pts[order[1]], pts[order[2]], pts[order[0]]])
            err = float(np.max(np.linalg.norm(pv - target, axis=1)))
            if err < 0.02 and (best is None or tilt < best[0]):
                best = (tilt, row)
    if best is not None:
        return [best[1]]

    # 2. Exact masked=1 altitude split into 1 or 2 zero-tilt right triangles
    d0 = float(np.sum((pts[1] - pts[2]) ** 2))
    d1 = float(np.sum((pts[2] - pts[0]) ** 2))
    d2 = float(np.sum((pts[0] - pts[1]) ** 2))
    apex_idx = int(np.argmax([d0, d1, d2]))
    A = pts[apex_idx]
    B = pts[(apex_idx + 1) % 3]
    C = pts[(apex_idx + 2) % 3]
    BC = C - B
    bc_len = float(np.linalg.norm(BC))
    u_vec = BC / bc_len
    t = float(np.dot(A - B, u_vec))
    H = B + t * u_vec
    h_vec = A - H
    hh = float(np.linalg.norm(h_vec))
    if hh <= 0.03:
        return []
    rz = math.degrees(math.atan2(u_vec[1], u_vec[0]))
    cross = float(u_vec[0] * h_vec[1] - u_vec[1] * h_vec[0])
    sy = 1 if cross >= 0 else -1

    out = []
    len_hc = bc_len - t
    if len_hc > 0.03 and 2.0 * len_hc <= 198.0:
        out.append(make_row(100003, H[0], H[1], 2.0 * len_hc, hh, 0.5, 0.0, 1, sy, rz, rgba, 0.0, 0.0, 1))
    if t > 0.03 and 2.0 * t <= 198.0:
        out.append(make_row(100003, H[0], H[1], 2.0 * t, hh, 0.5, 0.0, -1, sy, rz, rgba, 0.0, 0.0, 1))
    return out


def compile_shape(shape: dict[str, Any]) -> list[list[int | float]]:
    kind = shape["kind"]
    rgba = hex_to_rgba(shape["color"])
    if kind == "rect":
        return [make_row(100001, shape["x"], shape["y"], shape["w"], shape["h"], 0.5, 0.5, 1, 1, shape.get("rot", 0.0), rgba)]
    if kind == "ellipse":
        return [make_row(100002, shape["x"], shape["y"], shape["w"], shape["h"], 0.5, 0.5, 1, 1, shape.get("rot", 0.0), rgba)]
    if kind == "iso":
        return [make_row(100003, shape["x"], shape["y"], shape["w"], shape["h"], 0.5, 0.5, 1, 1, shape.get("rot", 0.0), rgba)]
    if kind == "tri":
        p0, p1, p2 = shape["pts"]
        return compile_triangle((p0[0], p0[1]), (p1[0], p1[1]), (p2[0], p2[1]), rgba)
    if kind == "poly":
        rows = []
        for a, b, c in earclip(shape["pts"]):
            rows.extend(compile_triangle(a, b, c, rgba))
        return rows
    raise ValueError(f"Unknown shape kind: {kind}")


def fit_shapes_within_safe_bounds(shapes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Ensure compiled projected vertices fit strictly inside [-SAFE_X, SAFE_X] x [-SAFE_Y, SAFE_Y]."""
    rows = []
    for sh in shapes:
        rows.extend(compile_shape(sh))
    max_x = max(abs(vx) for r in rows for vx, _ in projected_vertices(r))
    max_y = max(abs(vy) for r in rows for _, vy in projected_vertices(r))
    if max_x <= SAFE_X and max_y <= SAFE_Y:
        return shapes
    scale = min(SAFE_X / max(max_x, 1e-6), SAFE_Y / max(max_y, 1e-6)) * 0.992
    out = []
    for sh in shapes:
        ns = dict(sh)
        if sh["kind"] in ("rect", "ellipse", "iso"):
            ns["x"] = clean_num(sh["x"] * scale)
            ns["y"] = clean_num(sh["y"] * scale)
            ns["w"] = clean_num(sh["w"] * scale)
            ns["h"] = clean_num(sh["h"] * scale)
        else:
            ns["pts"] = [[clean_num(p[0] * scale), clean_num(p[1] * scale)] for p in sh["pts"]]
        out.append(ns)
    return out


def validate_row_strict(row: list[int | float], card_id: str, idx: int) -> None:
    if len(row) != 21:
        raise ValueError(f"{card_id}[{idx}]: row len != 21")
    image, x, y, w, h, px, py, ax0, ay0, ax1, ay1, sx, sy, rz, r, g, b, a, rx, ry, masked = row
    if image not in (100001, 100002, 100003):
        raise ValueError(f"{card_id}[{idx}]: invalid image {image}")
    if not (0.02 < w <= 200 and 0.02 < h <= 160):
        raise ValueError(f"{card_id}[{idx}]: size out of bounds {w}x{h}")
    if abs(rz) > 180 or abs(rx) > 78 or abs(ry) > 78 or rx * ry != 0:
        raise ValueError(f"{card_id}[{idx}]: invalid rotation {rx},{ry},{rz}")
    if a < 245 or any(not (0 <= c <= 255) for c in (r, g, b, a)):
        raise ValueError(f"{card_id}[{idx}]: invalid rgba")
    if image == 100001 and w >= HALF_W * 1.9 and h >= HALF_H * 1.9:
        raise ValueError(f"{card_id}[{idx}]: forbidden backing plate")
    for vx, vy in projected_vertices(row):
        if abs(vx) > HALF_W or abs(vy) > HALF_H:
            raise ValueError(f"{card_id}[{idx}]: vertex ({vx:.2f},{vy:.2f}) out of 120x82 bounds")


# =============================================================================
# EXACT 3D-PROJECTION RASTERIZER FOR VISUAL REVIEW SHEETS
# =============================================================================

def rasterize_card(rows: list[list[int | float]], bg: tuple[int, int, int] = (30, 40, 56), ss: int = 4) -> Image.Image:
    W, H = CANVAS_W * ss, CANVAS_H * ss
    img = Image.new("RGB", (W, H), bg)
    draw = ImageDraw.Draw(img)
    for row in rows:
        image, x, y, w, h, p, q, _, _, _, _, sx, sy, z, r, g, b, a, rx, ry, masked = row
        col = (int(r), int(g), int(b))
        if image == 100002:
            rad = math.pi / 180.0
            A, B, C = rx * rad, ry * rad, z * rad
            ax, bx = math.cos(A), math.sin(A)
            ay, by = math.cos(B), math.sin(B)
            az, bz = math.cos(C), math.sin(C)
            m = ay * az + by * bx * bz
            n = -ay * bz + by * bx * az
            o = ax * bz
            p2 = ax * az
            poly = []
            for k in range(40):
                t = 2.0 * math.pi * k / 40.0
                la = w * 0.5 * (1.0 + math.cos(t))
                lb = h * 0.5 * (1.0 + math.sin(t))
                ux, uy = (la - p * w) * sx, (lb - q * h) * sy
                px_w = x + m * ux + n * uy
                py_w = y + o * ux + p2 * uy
                poly.append(((HALF_W + px_w) * ss, (HALF_H - py_w) * ss))
            draw.polygon(poly, fill=col)
        else:
            verts = projected_vertices(row)
            spts = [((HALF_W + vx) * ss, (HALF_H - vy) * ss) for vx, vy in verts]
            draw.polygon(spts, fill=col)
    return img.resize((CANVAS_W, CANVAS_H), Image.Resampling.LANCZOS)


def render_contact_sheets(pack: dict[str, Any], review_dir: Path) -> tuple[Path, Path]:
    review_dir.mkdir(parents=True, exist_ok=True)
    ids = sorted(pack["cards"].keys())
    cols, rows_n = 10, 8
    type_border = {
        "attack": (175, 86, 72),
        "skill": (68, 152, 188),
        "power": (152, 114, 198),
    }

    # 1. Full 120x82 sheet
    pad_x, pad_y, label_h = 10, 10, 18
    cell_w, cell_h = CANVAS_W + pad_x, CANVAS_H + label_h + pad_y
    sheet120 = Image.new("RGB", (cols * cell_w + pad_x, rows_n * cell_h + pad_y), (16, 22, 32))
    d120 = ImageDraw.Draw(sheet120)

    # 2. Half 60x41 hand-thumbnail sheet
    hw, hh = 60, 41
    hpad_x, hpad_y, hlabel_h = 8, 8, 14
    hcell_w, hcell_h = hw + hpad_x + 26, hh + hlabel_h + hpad_y
    sheet60 = Image.new("RGB", (cols * hcell_w + hpad_x, rows_n * hcell_h + hpad_y), (16, 22, 32))
    d60 = ImageDraw.Draw(sheet60)

    for idx, cid in enumerate(ids):
        entry = pack["cards"][cid]
        c_idx, r_idx = idx % cols, idx // cols
        card_img = rasterize_card(entry["rows"], bg=(30, 40, 56), ss=4)
        border = type_border.get(entry["type"], (90, 105, 125))

        x0 = pad_x + c_idx * cell_w
        y0 = pad_y + r_idx * cell_h
        sheet120.paste(card_img, (x0, y0))
        d120.rectangle([x0 - 1, y0 - 1, x0 + CANVAS_W, y0 + CANVAS_H], outline=border)
        d120.text((x0 + 1, y0 + CANVAS_H + 3), f"{cid} ({len(entry['rows'])})", fill=(215, 228, 242))

        hx0 = hpad_x + c_idx * hcell_w + 13
        hy0 = hpad_y + r_idx * hcell_h
        thumb = card_img.resize((hw, hh), Image.Resampling.LANCZOS)
        sheet60.paste(thumb, (hx0, hy0))
        d60.rectangle([hx0 - 1, hy0 - 1, hx0 + hw, hy0 + hh], outline=border)
        d60.text((hx0 - 10, hy0 + hh + 2), cid[:14], fill=(200, 214, 230))

    p120 = review_dir / "ineffa-cards-120x82.png"
    p60 = review_dir / "ineffa-cards-60x41.png"
    sheet120.save(p120)
    sheet60.save(p60)
    return p120, p60


def build(review_dir: Path) -> None:
    roster = load_defect_roster()
    missing = set(roster) - set(CARD_BUILDERS)
    extra = set(CARD_BUILDERS) - set(roster)
    if missing or extra:
        raise RuntimeError(f"Card builder roster mismatch: missing={missing}, extra={extra}")

    source_cards: dict[str, Any] = {}
    native_cards: dict[str, Any] = {}
    seen_geom: dict[str, str] = {}
    counts: list[int] = []
    total_masked = 0

    for cid in sorted(roster.keys()):
        canvas = Canvas()
        CARD_BUILDERS[cid](canvas)
        shapes = fit_shapes_within_safe_bounds(canvas.shapes)

        src_entry = {
            "cardId": cid,
            "type": roster[cid],
            "canvas": [CANVAS_W, CANVAS_H],
            "shapes": shapes,
        }
        source_cards[cid] = src_entry
        src_sha = hashlib.sha256(
            json.dumps(src_entry, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        ).hexdigest()

        rows: list[list[int | float]] = []
        for sh in shapes:
            rows.extend(compile_shape(sh))

        if not (1 <= len(rows) <= MAX_CONTROLS):
            raise RuntimeError(f"{cid}: control count {len(rows)} exceeds [1, {MAX_CONTROLS}]")
        for idx, row in enumerate(rows):
            validate_row_strict(row, cid, idx)

        masked_count = sum(int(r[20]) for r in rows)
        total_masked += masked_count
        geom_json = json.dumps(rows, separators=(",", ":"))
        geom_sha = hashlib.sha256(geom_json.encode("utf-8")).hexdigest()
        if geom_sha in seen_geom:
            raise RuntimeError(f"Duplicate geometry hash: {cid} == {seen_geom[geom_sha]}")
        seen_geom[geom_sha] = cid

        native_cards[cid] = {
            "cardId": cid,
            "type": roster[cid],
            "sourceAssetSha256": src_sha,
            "geometrySha256": geom_sha,
            "maskedCount": masked_count,
            "rows": rows,
        }
        counts.append(len(rows))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    source_pack = {
        "schemaVersion": 1,
        "renderProfile": RENDER_PROFILE,
        "sourceRepo": SOURCE_REPO,
        "sourceCommit": SOURCE_COMMIT,
        "canvas": [CANVAS_W, CANVAS_H],
        "transparentForeground": True,
        "cardCount": len(source_cards),
        "cards": source_cards,
    }
    native_pack = {
        "schemaVersion": 1,
        "renderProfile": RENDER_PROFILE,
        "sourceRepo": SOURCE_REPO,
        "sourceCommit": SOURCE_COMMIT,
        "sourcePath": "art/cards/defect-ineffa-transparent/source-icons.json",
        "canvas": [CANVAS_W, CANVAS_H],
        "transparentForeground": True,
        "cardCount": len(native_cards),
        "cards": native_cards,
    }

    def dump_compact_pack(pack: dict[str, Any], row_key: str) -> str:
        header_items = [(k, v) for k, v in pack.items() if k != "cards"]
        lines = ["{"]
        for k, v in header_items:
            lines.append(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},')
        lines.append('  "cards": {')
        cids = list(pack["cards"].keys())
        for ci, cid in enumerate(cids):
            entry = pack["cards"][cid]
            lines.append(f'    {json.dumps(cid)}: {{')
            ekeys = [k for k in entry.keys() if k != row_key]
            for ek in ekeys:
                lines.append(f'      {json.dumps(ek)}: {json.dumps(entry[ek], ensure_ascii=False)},')
            items = entry[row_key]
            lines.append(f'      {json.dumps(row_key)}: [')
            for ri, item in enumerate(items):
                comma = "," if ri + 1 < len(items) else ""
                lines.append(f'        {json.dumps(item, separators=(",", ":"), ensure_ascii=False)}{comma}')
            lines.append("      ]")
            ccomma = "," if ci + 1 < len(cids) else ""
            lines.append(f"    }}{ccomma}")
        lines.append("  }")
        lines.append("}")
        return "\n".join(lines) + "\n"

    SOURCE_PATH.write_text(dump_compact_pack(source_pack, "shapes"), encoding="utf-8")
    NATIVE_PATH.write_text(dump_compact_pack(native_pack, "rows"), encoding="utf-8")

    p120, p60 = render_contact_sheets(native_pack, review_dir)
    print(f"Built {len(native_cards)} Defect transparent card icons:")
    print(f"  Controls min/median/max/total: {min(counts)} / {statistics.median(counts)} / {max(counts)} / {sum(counts)}")
    print(f"  Masked half-triangles total:   {total_masked}")
    print(f"  Source JSON: {SOURCE_PATH} ({SOURCE_PATH.stat().st_size} bytes)")
    print(f"  Native JSON: {NATIVE_PATH} ({NATIVE_PATH.stat().st_size} bytes)")
    print(f"  Review 120x82: {p120}")
    print(f"  Review 60x41:  {p60}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--review-dir", type=Path, default=DEFAULT_REVIEW_DIR)
    args = parser.parse_args()
    build(args.review_dir)


if __name__ == "__main__":
    main()
